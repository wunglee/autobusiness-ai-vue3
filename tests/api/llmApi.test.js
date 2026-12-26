import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest'

vi.mock('@/storage/index.js', async () => {
  const { createMemoryDriverModule } = await import('../helpers/memoryDriver.js')
  return createMemoryDriverModule()
})

const storage = await import('@/storage/index.js')
const { llmApi } = await import('@/api/llmApi.js')

beforeEach(() => storage.__seed())

afterEach(() => vi.restoreAllMocks())

describe('llmApi.create 厂商类型推断与默认值', () => {
  test.each([
    ['https://api.openai.com/v1', 'OpenAI'],
    ['https://api.anthropic.com', 'Anthropic'],
    ['https://generativelanguage.googleapis.com/v1', 'Google'],
    ['https://my.azure.com/openai', 'Azure'],
    ['https://self-hosted.example.com', 'Custom']
  ])('url=%s 推断为 %s', async (url, expected) => {
    const llm = await llmApi.create({ name: 'x', url })
    expect(llm.type).toBe(expected)
  })

  test('未传参数时补默认值(temperature/maxTokens/status 等)', async () => {
    const llm = await llmApi.create({ name: 'x', url: 'https://api.openai.com' })
    expect(llm.temperature).toBe(0.7)
    expect(llm.maxTokens).toBe(4096)
    expect(llm.status).toBe('untested')
    expect(llm.retries).toBe(3)
  })
})

describe('llmApi.update', () => {
  test('补丁含 url 时重新推断 type', async () => {
    // 种子 id=1 是 OpenAI
    const updated = await llmApi.update(1, { url: 'https://api.anthropic.com' })
    expect(updated.type).toBe('Anthropic')
  })

  test('补丁不含 url 时 type 不变', async () => {
    const updated = await llmApi.update(1, { name: '改名' })
    expect(updated.type).toBe('OpenAI')
  })
})

describe('llmApi.copy', () => {
  test('复制并重置状态;源不存在返回 null', async () => {
    const copy = await llmApi.copy(1)
    expect(copy.name).toBe('GPT-4 (副本)')
    expect(copy.status).toBe('untested')
    expect(copy.id).not.toBe(1)

    expect(await llmApi.copy(999)).toBeNull()
  })
})

describe('llmApi.testConnection(随机源注入,无需 mock 全局对象)', () => {
  test('随机数 > 阈值:成功,状态回写 tested', async () => {
    const result = await llmApi.testConnection(3, { url: 'https://x' }, () => 0.5)
    expect(result.success).toBe(true)
    expect(result.response).toContain('测试响应')
    expect((await llmApi.get(3)).status).toBe('tested')
  })

  test('随机数 ≤ 阈值:失败,状态回写 failed 且带错误信息', async () => {
    const result = await llmApi.testConnection(1, { url: 'https://api.openai.com/v1' }, () => 0.1)
    expect(result.success).toBe(false)
    expect(result.error).toContain('401')
    expect((await llmApi.get(1)).status).toBe('failed')
  })

  test('id 为 null(未保存的表单)时不写库', async () => {
    const result = await llmApi.testConnection(null, { url: 'https://x' }, () => 0.5)
    expect(result.success).toBe(true)
    // 种子 3 条不变
    expect(await llmApi.list()).toHaveLength(3)
  })
})
