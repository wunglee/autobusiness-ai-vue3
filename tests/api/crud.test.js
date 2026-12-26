import { describe, test, expect, beforeEach, vi } from 'vitest'

vi.mock('@/storage/index.js', async () => {
  const { createMemoryDriverModule } = await import('../helpers/memoryDriver.js')
  return createMemoryDriverModule()
})

const storage = await import('@/storage/index.js')
const { createCrud } = await import('@/api/crud.js')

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
})
