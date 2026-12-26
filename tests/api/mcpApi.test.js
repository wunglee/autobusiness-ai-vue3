import { describe, test, expect, beforeEach, vi } from 'vitest'

vi.mock('@/storage/index.js', async () => {
  const { createMemoryDriverModule } = await import('../helpers/memoryDriver.js')
  return createMemoryDriverModule()
})

const storage = await import('@/storage/index.js')
const { mcpApi } = await import('@/api/mcpApi.js')

beforeEach(() => storage.__seed())

describe('mcpApi 服务器', () => {
  test('listServers 返回种子 2 台', async () => {
    expect(await mcpApi.listServers()).toHaveLength(2)
  })

  test('createServer 补空字段默认值', async () => {
    const server = await mcpApi.createServer({ name: '新服务器' })
    expect(server.url).toBe('')
    expect(server.description).toBe('')
    expect(server.id).toBe(3)
  })

  test('updateServer / removeServer', async () => {
    await mcpApi.updateServer(1, { url: 'http://localhost:9999' })
    expect((await mcpApi.listServers())[0].url).toBe('http://localhost:9999')

    await mcpApi.removeServer(1)
    expect(await mcpApi.listServers()).toHaveLength(1)
  })
})

describe('mcpApi 服务', () => {
  test('listServices 返回种子 6 个', async () => {
    expect(await mcpApi.listServices()).toHaveLength(6)
  })

  test('createService 默认禁用、空参数', async () => {
    const svc = await mcpApi.createService({ name: '新服务', command: 'mcp-new' })
    expect(svc.enabled).toBe(false)
    expect(svc.args).toBe('')
    expect(svc.features).toEqual([])
  })

  test('toggleService 启停', async () => {
    // 种子 id=3 是禁用状态
    await mcpApi.toggleService(3, true)
    expect((await mcpApi.listServices()).find(s => s.id === 3).enabled).toBe(true)

    await mcpApi.toggleService(1, false)
    expect((await mcpApi.listServices()).find(s => s.id === 1).enabled).toBe(false)
  })

  test('updateService / removeService', async () => {
    await mcpApi.updateService(1, { args: '--port 4001' })
    expect((await mcpApi.listServices()).find(s => s.id === 1).args).toBe('--port 4001')

    await mcpApi.removeService(1)
    expect(await mcpApi.listServices()).toHaveLength(5)
  })
})
