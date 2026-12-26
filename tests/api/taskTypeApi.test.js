import { describe, test, expect, beforeEach, vi } from 'vitest'

vi.mock('@/storage/index.js', async () => {
  const { createMemoryDriverModule } = await import('../helpers/memoryDriver.js')
  return createMemoryDriverModule()
})

const storage = await import('@/storage/index.js')
const { taskTypeApi, triggerApi } = await import('@/api/taskTypeApi.js')

beforeEach(() => storage.__seed())

describe('taskTypeApi 任务类型', () => {
  test('create 生成默认模板(todo/done 两状态)且 id 取 max+1', async () => {
    const type = await taskTypeApi.create('测试任务')
    expect(type.id).toBe('4') // 种子类型 id '1'..'3'
    expect(type.statuses.map(s => s.key)).toEqual(['todo', 'done'])
    expect(type.statuses[0].type).toBe('initial')
    expect(type.statuses[1].type).toBe('final')
    expect(type.allowedChildTypes).toEqual([])
  })

  test('集合为空时 id 从 1 开始', async () => {
    await taskTypeApi.saveAll([])
    const type = await taskTypeApi.create('首个类型')
    expect(type.id).toBe('1')
  })

  test('createDraft 生成默认草稿(不落库,id 带 draft 前缀)', async () => {
    const draft = taskTypeApi.createDraft()
    expect(draft.id).toMatch(/^draft-/)
    expect(draft.statuses.map(s => s.key)).toEqual(['todo', 'done'])
    expect(draft.transitions).toHaveLength(1)
    // 草稿不进存储
    expect(await taskTypeApi.list()).toHaveLength(3)
  })

  test('copyDraft 深拷贝并改名,不污染原类型', async () => {
    const original = (await taskTypeApi.list())[0]
    const copy = taskTypeApi.copyDraft(original)

    expect(copy.id).toMatch(/^draft-/)
    expect(copy.name).toBe(`${original.name} (副本)`)
    // 深拷贝:改草稿不影响原对象
    copy.statuses[0].label = '改动'
    expect(original.statuses[0].label).not.toBe('改动')
  })

  test('saveAll 整体覆盖类型配置', async () => {
    const types = await taskTypeApi.list()
    types[0].name = '改名的需求任务'
    await taskTypeApi.saveAll(types)
    expect((await taskTypeApi.get('1')).name).toBe('改名的需求任务')
  })

  test('update / remove', async () => {
    await taskTypeApi.update('3', { description: '新描述' })
    expect((await taskTypeApi.get('3')).description).toBe('新描述')

    await taskTypeApi.remove('3')
    expect(await taskTypeApi.get('3')).toBeNull()
  })
})

describe('triggerApi 触发器', () => {
  test('create 补默认值(未使用/成功率 100/非系统)', async () => {
    const t = await triggerApi.create({ name: '新触发器', category: 'custom', conditions: [] })
    expect(t.usageCount).toBe(0)
    expect(t.successRate).toBe(100)
    expect(t.system).toBe(false)
    expect(t.lastTriggered).toBeNull()
  })

  test('copy 复制并重置使用统计;源不存在返回 null', async () => {
    const copy = await triggerApi.copy(1)
    expect(copy.name).toBe('高优先级任务检查 (副本)')
    expect(copy.usageCount).toBe(0)
    expect(copy.id).not.toBe(1)

    expect(await triggerApi.copy(999)).toBeNull()
  })

  test('remove:使用中的触发器抛 TRIGGER_IN_USE', async () => {
    // 种子触发器 1 usageCount=15
    await expect(triggerApi.remove(1)).rejects.toThrow('TRIGGER_IN_USE')
    // 未被删除
    expect(await triggerApi.list()).toHaveLength(2)
  })

  test('remove:未使用的可删除;不存在则无操作', async () => {
    const t = await triggerApi.create({ name: '可删', category: 'custom', conditions: [] })
    await triggerApi.remove(t.id)
    expect(await triggerApi.list()).toHaveLength(2)

    await expect(triggerApi.remove(999)).resolves.toBeUndefined()
  })

  test('test 模拟测试返回成功', async () => {
    const result = await triggerApi.test(1)
    expect(result.success).toBe(true)
  })

  test('update 启停开关', async () => {
    await triggerApi.update(1, { enabled: false })
    expect((await triggerApi.list()).find(t => t.id === 1).enabled).toBe(false)
  })
})
