import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest'

vi.mock('@/storage/index.js', async () => {
  const { createMemoryDriverModule } = await import('../helpers/memoryDriver.js')
  return createMemoryDriverModule()
})

const storage = await import('@/storage/index.js')
const { datasourceApi } = await import('@/api/datasourceApi.js')

beforeEach(() => storage.__seed())

afterEach(() => vi.restoreAllMocks())

describe('datasourceApi 基础操作', () => {
  test('create 补默认值(mysql/3306/untested)', async () => {
    const ds = await datasourceApi.create({ name: '新库', username: 'root' })
    expect(ds.type).toBe('mysql')
    expect(ds.port).toBe(3306)
    expect(ds.status).toBe('untested')
  })

  test('copy 复制并重置状态;源不存在返回 null', async () => {
    const copy = await datasourceApi.copy(1)
    expect(copy.name).toBe('用户数据库 (副本)')
    expect(copy.status).toBe('untested')

    expect(await datasourceApi.copy(999)).toBeNull()
  })

  test('update / remove', async () => {
    await datasourceApi.update(1, { database: 'new_db' })
    expect((await datasourceApi.get(1)).database).toBe('new_db')

    await datasourceApi.remove(1)
    expect(await datasourceApi.list()).toHaveLength(2)
  })
})

describe('datasourceApi.testConnection(随机源注入)', () => {
  test('随机数 > 阈值:成功,返回详情并回写 tested', async () => {
    const result = await datasourceApi.testConnection(2, { host: 'h', port: 1, database: 'd' }, () => 0.9)
    expect(result.success).toBe(true)
    expect(result.details).toContain('服务器: h:1')
    expect((await datasourceApi.get(2)).status).toBe('tested')
  })

  test('随机数 ≤ 阈值:失败,返回错误码并回写 failed', async () => {
    const result = await datasourceApi.testConnection(1, { host: 'h', port: 1, database: 'd' }, () => 0.1)
    expect(result.success).toBe(false)
    expect(result.details).toContain('1045')
    expect((await datasourceApi.get(1)).status).toBe('failed')
  })

  test('id 为 null(草稿)时不写库', async () => {
    const result = await datasourceApi.testConnection(null, { host: 'h', port: 1, database: 'd' }, () => 0.9)
    expect(result.success).toBe(true)
    expect(await datasourceApi.list()).toHaveLength(3)
  })
})
