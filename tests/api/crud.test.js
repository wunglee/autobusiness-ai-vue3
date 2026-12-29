import { describe, test, expect, beforeEach, vi } from 'vitest'

vi.mock('@/storage/index.js', async () => {
  const { createMemoryDriverModule } = await import('../helpers/memoryDriver.js')
  return createMemoryDriverModule()
})

const storage = await import('@/storage/index.js')
const { createCrud, transact } = await import('@/api/crud.js')

beforeEach(() => storage.__seed())

describe('createCrud 通用集合操作', () => {
  const crud = createCrud('llms')

  test('list 返回集合全部元素', async () => {
    const list = await crud.list()
    expect(list).toHaveLength(3)
    expect(list[0].name).toBe('GPT-4')
  })

  test('get 命中时返回对象;数字与字符串 id 互相兼容', async () => {
    expect((await crud.get(1)).name).toBe('GPT-4')
    expect((await crud.get('1')).name).toBe('GPT-4')
  })

  test('get 未命中返回 null', async () => {
    expect(await crud.get(999)).toBeNull()
  })

  test('create 无 id 时自动生成(数字集合取 max+1)', async () => {
    const created = await crud.create({ name: '新模型' })
    expect(created.id).toBe(4)
    expect((await crud.list()).map(i => i.id)).toContain(4)
  })

  test('create 显式 id 时尊重传入值', async () => {
    const created = await crud.create({ id: 100, name: '指定id' })
    expect(created.id).toBe(100)
  })

  test('stringId 选项生成字符串 id', async () => {
    const strCrud = createCrud('tasks', { stringId: true })
    const created = await strCrud.create({ title: '字符串id任务' })
    expect(typeof created.id).toBe('string')
    expect(created.id).toBe('6') // 种子任务 id 为 '1'..'5'
  })

  test('update 命中:应用补丁且保留原 id', async () => {
    const updated = await crud.update(1, { status: 'failed', id: 999 })
    expect(updated.status).toBe('failed')
    expect(updated.id).toBe(1) // id 不可被补丁篡改
  })

  test('update 未命中返回 null 且不写库', async () => {
    expect(await crud.update(999, { name: 'x' })).toBeNull()
    expect(await crud.list()).toHaveLength(3)
  })

  test('remove 删除指定元素,其余保留', async () => {
    await crud.remove(2)
    const list = await crud.list()
    expect(list).toHaveLength(2)
    expect(list.map(i => i.id)).not.toContain(2)
  })

  test('saveAll 整体覆盖集合', async () => {
    await crud.saveAll([{ id: 7, name: '唯一元素' }])
    const list = await crud.list()
    expect(list).toHaveLength(1)
    expect(list[0].name).toBe('唯一元素')
  })

  test('remove 未命中时不写库', async () => {
    const before = await crud.list()
    await crud.remove(999)
    expect(await crud.list()).toEqual(before)
  })

  test('并发 create 不丢数据不撞 id(写队列串行化)', async () => {
    // 并发发起 3 个创建:读改写全在队列内,各自拿到最新快照
    const [a, b, c] = await Promise.all([
      crud.create({ name: '并发A' }),
      crud.create({ name: '并发B' }),
      crud.create({ name: '并发C' })
    ])
    const ids = [a.id, b.id, c.id]
    expect(new Set(ids).size).toBe(3) // id 不重复
    const list = await crud.list()
    expect(list).toHaveLength(6) // 3 种子 + 3 并发,一条不丢
  })

  test('transact:回调拿到最新快照,返回数组即落库;返回 null 放弃写入', async () => {
    const seen = []
    await transact('llms', (items) => { seen.push(items.length); return [...items, { id: 50, name: '事务新增' }] })
    await transact('llms', (items) => { seen.push(items.length); return null })
    expect(seen).toEqual([3, 4]) // 第二次读到第一次写入后的快照
    const list = await crud.list()
    expect(list).toHaveLength(4) // null 未覆盖写入
    expect(list.at(-1).name).toBe('事务新增')
  })

  test('transact:回调返回非数组时抛 TRANSACT_NOT_ARRAY(防把对象当集合清空)', async () => {
    await expect(transact('llms', () => ({ not: 'an-array' })))
      .rejects.toThrow('TRANSACT_NOT_ARRAY')
    // 集合未被污染
    expect(await crud.list()).toHaveLength(3)
  })

  test('写失败传播给调用方,且队列不被毒死(下一次写仍成功)', async () => {
    const spy = vi.spyOn(storage.driver, 'saveCollection')
    spy.mockRejectedValueOnce(new Error('STORAGE_FULL'))

    // 第一次写失败:错误随本次调用返回(不是静默)
    await expect(crud.create({ name: '会失败' })).rejects.toThrow('STORAGE_FULL')

    // 队列没有被失败毒死:下一次写正常完成
    const created = await crud.create({ name: '复活' })
    expect(created.name).toBe('复活')
    expect((await crud.list()).map(i => i.name)).toContain('复活')
  })
})
