import { describe, test, expect, beforeEach, vi, afterEach } from 'vitest'
import { httpDriver } from '@/storage/httpDriver.js'

/**
 * httpDriver 的契约测试:不依赖真实后端,用 fetch 桩验证
 * 请求形状(方法/路径/负载)与错误语义(NETWORK_ERROR / HTTP_xxx)。
 * 与 localDriver.test.js 平行——两个驱动同一套接口,各测各的边界。
 */

const mockFetch = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', mockFetch)
  mockFetch.mockReset()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

/** 构造一个 fetch 响应桩(text/json 双通道,与实现的新读取方式一致) */
const okJson = (data) => ({ ok: true, status: 200, text: async () => JSON.stringify(data) })
const okEmpty = () => ({ ok: true, status: 204, text: async () => '' })
const errStatus = (status) => ({ ok: false, status, text: async () => '' })

describe('httpDriver 请求形状', () => {
  test('getCollection 发 GET /api/:collection 并解析 JSON(不带 Content-Type,防 CORS 预检)', async () => {
    mockFetch.mockResolvedValue(okJson([{ id: 1, name: '测试' }]))

    const result = await httpDriver.getCollection('tasks')

    expect(mockFetch).toHaveBeenCalledWith('/api/tasks', expect.objectContaining({
      headers: {}
    }))
    expect(result).toEqual([{ id: 1, name: '测试' }])
  })

  test('getCollection 空集合(204 与 200 空体)归一为 [],不违反 Promise<Array> 契约', async () => {
    mockFetch.mockResolvedValueOnce(okEmpty())
    expect(await httpDriver.getCollection('tasks')).toEqual([])

    mockFetch.mockResolvedValueOnce({ ok: true, status: 200, text: async () => '' })
    expect(await httpDriver.getCollection('tasks')).toEqual([])
  })

  test('saveCollection 发 PUT 并序列化负载', async () => {
    mockFetch.mockResolvedValue(okEmpty())

    await httpDriver.saveCollection('tasks', [{ id: 1 }])

    expect(mockFetch).toHaveBeenCalledWith('/api/tasks', expect.objectContaining({
      method: 'PUT',
      body: JSON.stringify([{ id: 1 }])
    }))
  })

  test('reset 发 POST /api/reset', async () => {
    mockFetch.mockResolvedValue(okEmpty())

    await httpDriver.reset()

    expect(mockFetch).toHaveBeenCalledWith('/api/reset', expect.objectContaining({
      method: 'POST'
    }))
  })
})

describe('httpDriver 错误语义', () => {
  test('非 2xx 抛 HTTP_状态码', async () => {
    mockFetch.mockResolvedValue(errStatus(500))

    await expect(httpDriver.getCollection('tasks')).rejects.toThrow('HTTP_500')
  })

  test('网络层失败抛 NETWORK_ERROR(与 localDriver 的 STORAGE_FULL 同语义)', async () => {
    mockFetch.mockRejectedValue(new TypeError('fetch failed'))

    await expect(httpDriver.getCollection('tasks')).rejects.toThrow('NETWORK_ERROR')
  })
})
