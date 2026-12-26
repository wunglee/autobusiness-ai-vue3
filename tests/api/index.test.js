import { describe, test, expect, vi } from 'vitest'

vi.mock('@/storage/index.js', async () => {
  const { createMemoryDriverModule } = await import('../helpers/memoryDriver.js')
  return createMemoryDriverModule()
})

describe('api/index.js 统一出口', () => {
  test('全部业务模块均已导出', async () => {
    const api = await import('@/api/index.js')
    for (const name of [
      'workspaceApi', 'agentApi', 'taskApi', 'taskTypeApi',
      'triggerApi', 'llmApi', 'mcpApi', 'datasourceApi', 'filesetApi', 'chatApi'
    ]) {
      expect(api[name], `缺少导出 ${name}`).toBeDefined()
    }
  })
})
