/**
 * HTTP 存储驱动(见 driver.js 接口约定)。
 *
 * 与 localDriver 同接口,但背后是 REST 端点:
 *   GET    /api/:collection   → 读整个集合
 *   PUT    /api/:collection   → 整体覆盖写
 *   POST   /api/reset         → 清库灌种子
 *
 * 说明:
 * - 与 localDriver 一样模拟的是「原型契约」:整集读写。真实后端上线前,
 *   应在 api 层加单条端点(见 driver.js 的已知限制说明)
 * - baseURL 默认同源 /api,可用 import.meta.env.VITE_API_BASE 覆盖
 * - 网络/非 2xx 错误统一抛带语义的 Error,页面层现有 catch 直接兼容
 */
const BASE = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE) || '/api'

async function request(path, options = {}) {
  let res
  try {
    // GET 不带 Content-Type:跨域时该头会把 GET 变成非简单请求触发 CORS 预检
    const headers = options.body ? { 'Content-Type': 'application/json' } : {}
    res = await fetch(`${BASE}${path}`, { headers, ...options })
  } catch (e) {
    // 网络层失败(断网/DNS/服务挂):与 localDriver 的 STORAGE_FULL 同语义
    throw new Error('NETWORK_ERROR', { cause: e })
  }
  if (!res.ok) {
    throw new Error(`HTTP_${res.status}`)
  }
  if (res.status === 204) return null
  // 200 空体(REST 后端常见)容错:先读文本,非空才解析
  const text = await res.text()
  return text ? JSON.parse(text) : null
}

export const httpDriver = {
  async getCollection(collection) {
    // 空集合的后端可能返回 204/空体:契约是 Promise<Array>,null 归一为 []
    return (await request(`/${collection}`)) ?? []
  },

  async saveCollection(collection, items) {
    await request(`/${collection}`, {
      method: 'PUT',
      body: JSON.stringify(items)
    })
  },

  async reset() {
    await request('/reset', { method: 'POST' })
  }
}
