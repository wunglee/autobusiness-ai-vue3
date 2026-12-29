import { describe, test, expect, beforeEach, vi } from 'vitest'

vi.mock('@/storage/index.js', async () => {
  const { createMemoryDriverModule } = await import('../helpers/memoryDriver.js')
  return createMemoryDriverModule()
})

const storage = await import('@/storage/index.js')
const { taskApi } = await import('@/api/taskApi.js')

beforeEach(() => storage.__seed())

describe('taskApi.listByWorkspace 任务按工作区隔离', () => {
  test('工作区 1 有 5 个种子任务,工作区 2 为空', async () => {
    expect(await taskApi.listByWorkspace(1)).toHaveLength(5)
    expect(await taskApi.listByWorkspace(2)).toHaveLength(0)
  })

  test('数字与字符串 workspaceId 等价', async () => {
    expect(await taskApi.listByWorkspace('1')).toHaveLength(5)
  })
})

describe('taskApi.create 树形字段计算', () => {
  test('根任务:level=0,path=自身 id', async () => {
    const task = await taskApi.create({ title: '根任务', workspaceId: 1, parentId: null })
    expect(task.level).toBe(0)
    expect(task.path).toBe(task.id)
    expect(task.hasChildren).toBe(false)
  })

  test('子任务:level=父+1,path=父path.自身id,并回写父 hasChildren', async () => {
    // 种子任务 5(用户登录功能,level 1,path '1.5')无子任务
    const child = await taskApi.create({ title: '子任务', workspaceId: 1, parentId: '5' })
    expect(child.level).toBe(2)
    expect(child.path).toBe(`1.5.${child.id}`)

    const parent = (await taskApi.listByWorkspace(1)).find(t => t.id === '5')
    expect(parent.hasChildren).toBe(true)
  })

  test('父任务不存在时按根任务处理', async () => {
    const task = await taskApi.create({ title: '孤儿', workspaceId: 1, parentId: 'not-exist' })
    expect(task.level).toBe(0)
    expect(task.path).toBe(task.id)
  })
})

describe('taskApi.changeStatus 状态流转', () => {
  test('按合法转换流转到终态时进度自动 100%', async () => {
    // 任务 1 类型 1;类型 1 的规则链: pending→analyzing→designing→reviewing→completed
    await taskApi.update('1', { status: 'reviewing', progress: 80 })
    const updated = await taskApi.changeStatus('1', 'completed')
    expect(updated.progress).toBe(100)
    expect(updated.status).toBe('completed')
    // changeStatus 刷新 updatedAt
    expect(updated.updatedAt >= updated.createdAt).toBe(true)
    expect(typeof updated.updatedAt).toBe('string')
  })

  test('create 写入类型初始状态,新任务可沿 transitions 流转', async () => {
    // 回归:create 不写 status 时,带 transitions 的类型下 changeStatus 永久锁死
    const task = await taskApi.create({ title: '新需求', workspaceId: 1, parentId: null, typeId: '1' })
    expect(task.status).toBe('pending') // 类型 1 的 initial 状态
    const moved = await taskApi.changeStatus(task.id, 'analyzing')
    expect(moved.status).toBe('analyzing')
  })

  test('类型不存在时 create 不写 status(保持 undefined)', async () => {
    const task = await taskApi.create({ title: '无类型', workspaceId: 1, parentId: null, typeId: 'ghost' })
    expect(task.status).toBeUndefined()
  })

  test('allowedChildTypes 引擎级强制:范围外的子类型被拒', async () => {
    // 类型 1(需求任务)allowedChildTypes=['1','2','3'],类型 '9' 不在范围 → ILLEGAL_CHILD_TYPE
    await expect(taskApi.create({
      title: '幽灵子任务', workspaceId: 1, parentId: '1', typeId: '9'
    })).rejects.toThrow('ILLEGAL_CHILD_TYPE')

    // 范围内的类型('3')放行
    const ok = await taskApi.create({ title: '合法子任务', workspaceId: 1, parentId: '1', typeId: '3' })
    expect(ok.level).toBe(1)
  })

  test('parentId 指向的任务类型不存在时,不校验直接放行', async () => {
    // 先造一个父任务,其 typeId 指向不存在的类型(旧数据场景)
    const orphanParent = await taskApi.create({ title: '孤儿父', workspaceId: 1, parentId: null, typeId: 'type-gone' })
    // 父类型不存在 → 不校验,放行
    const child = await taskApi.create({ title: '兼容子任务', workspaceId: 1, parentId: orphanParent.id, typeId: '9' })
    expect(child.level).toBe(1)
  })

  test('终态判定看 type=final,不看名字(类型 2 的 approved)', async () => {
    // 类型 2 的规则链: draft→designing→review→approved
    await taskApi.update('3', { status: 'review', progress: 40 })
    const updated = await taskApi.changeStatus('3', 'approved')
    expect(updated.progress).toBe(100)
  })

  test('流转到普通状态进度不变', async () => {
    const updated = await taskApi.changeStatus('1', 'designing')
    expect(updated.progress).toBe(25)
  })

  test('画不出来的转换被拒绝:INVALID_TRANSITION', async () => {
    // 任务 1 当前 analyzing,无 analyzing→completed 的转换
    await expect(taskApi.changeStatus('1', 'completed')).rejects.toThrow('INVALID_TRANSITION')
    // 状态与进度未被改动
    const task = (await taskApi.listByWorkspace(1)).find(t => t.id === '1')
    expect(task.status).toBe('analyzing')
    expect(task.progress).toBe(25)
  })

  test('终态不能直接作为起点:completed→pending 被拒绝', async () => {
    await taskApi.update('2', { status: 'completed', progress: 100 })
    await expect(taskApi.changeStatus('2', 'pending')).rejects.toThrow('INVALID_TRANSITION')
  })

  test('任务不存在返回 null', async () => {
    expect(await taskApi.changeStatus('not-exist', 'completed')).toBeNull()
  })

  test('目标状态不在类型定义中时抛 UNKNOWN_STATUS', async () => {
    await expect(taskApi.changeStatus('1', 'no-such-status')).rejects.toThrow('UNKNOWN_STATUS')
  })

  test('任务的类型已被删除时也不影响流转', async () => {
    // 构造一个 typeId 指向不存在类型的任务
    const orphan = await taskApi.create({ title: '孤儿任务', workspaceId: 1, parentId: null, typeId: 'type-gone' })
    const updated = await taskApi.changeStatus(orphan.id, 'whatever')
    expect(updated.status).toBe('whatever')
    expect(updated.progress).toBeUndefined()
  })
})

describe('taskApi.remove 级联删除', () => {
  test('删除任务 2 会递归删掉子孙 3、4;任务 1 仍有子任务 5,hasChildren 保持 true', async () => {
    await taskApi.remove('2')
    const rest = await taskApi.listByWorkspace(1)
    expect(rest.map(t => t.id).sort()).toEqual(['1', '5'])
    expect(rest.find(t => t.id === '1').hasChildren).toBe(true)
  })

  test('删掉最后一个子任务后,父任务 hasChildren 回写 false', async () => {
    await taskApi.remove('2') // 先删子树 2/3/4
    await taskApi.remove('5') // 再删仅剩的子任务 5
    const root = (await taskApi.listByWorkspace(1)).find(t => t.id === '1')
    expect(root.hasChildren).toBe(false)
  })

  test('删除根任务(parentId 为空)直接删整棵树,不回写父任务', async () => {
    await taskApi.remove('1')
    expect(await taskApi.listByWorkspace(1)).toHaveLength(0)
  })

  test('回写父任务 hasChildren 时不影响其他无关任务', async () => {
    // 先造一个无关的根任务,再删光任务 1 的子树
    await taskApi.create({ title: '无关根任务', workspaceId: 1, parentId: null })
    await taskApi.remove('2')
    await taskApi.remove('5')

    const rest = await taskApi.listByWorkspace(1)
    const unrelated = rest.find(t => t.title === '无关根任务')
    expect(unrelated.hasChildren).toBe(false) // 未被误改
    expect(rest.find(t => t.id === '1').hasChildren).toBe(false)
  })
})

describe('taskApi.update', () => {
  test('更新字段并刷新 updatedAt', async () => {
    const before = (await taskApi.listByWorkspace(1)).find(t => t.id === '1')
    const updated = await taskApi.update('1', { title: '改名' })
    expect(updated.title).toBe('改名')
    expect(updated.updatedAt >= before.updatedAt).toBe(true)
  })
})
