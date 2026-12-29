import { createCrud } from './crud.js'
import { COLLECTIONS } from '@/storage/driver.js'

const llms = createCrud(COLLECTIONS.LLMS)

/** LLM 配置默认值(单点定义;页面表单初始化/编辑回显/新建 reset 全部引用这里) */
export const LLM_DEFAULTS = {
  temperature: 0.7,
  maxTokens: 4096,
  topP: 1.0,
  frequencyPenalty: 0.0,
  presencePenalty: 0.0,
  systemPrompt: '',
  timeout: 30,
  retries: 3,
  status: 'untested'
}

/** 按 API 地址推断厂商类型 */
function getProviderType(url = '') {
  if (url.includes('openai.com')) return 'OpenAI'
  if (url.includes('anthropic.com')) return 'Anthropic'
  if (url.includes('googleapis.com')) return 'Google'
  if (url.includes('azure.com')) return 'Azure'
  return 'Custom'
}

export const llmApi = {
  list: llms.list,
  get: llms.get,
  remove: llms.remove,

  async create(data) {
    return llms.create({ ...LLM_DEFAULTS, ...data, type: getProviderType(data.url) })
  },

  async update(id, patch) {
    const next = { ...patch }
    // 显式传了 url(包括清空为 '')才重算厂商类型;falsy 判断会在清空时残留旧类型
    if ('url' in patch) next.type = getProviderType(patch.url)
    return llms.update(id, next)
  },

  /** 复制配置 */
  async copy(id) {
    const source = await llms.get(id)
    if (!source) return null
    const { id: _id, ...rest } = source
    return llms.create({ ...rest, name: `${source.name} (副本)`, status: 'untested' })
  },

  /**
   * 测试连接(模拟):可针对未保存的表单快照;id 存在则回写状态。
   * 随机源可注入(可测试性设计):测试传固定值,页面用默认 Math.random。
   * 模拟延迟由 storage driver 承担,业务层不重复。
   */
  async testConnection(id, form, rng = Math.random) {
    const success = rng() > 0.2
    if (id) {
      await llms.update(id, { status: success ? 'tested' : 'failed' })
    }
    return {
      success,
      message: success
        ? '模型连接测试成功！API可以正常使用。'
        : '连接失败，请检查API地址和密钥是否正确。',
      response: success
        ? '你好！我是AI助手，很高兴为您服务。这是一个测试响应，表明API连接正常。'
        : '',
      error: success
        ? ''
        : `HTTP 401: Unauthorized\nInvalid API key provided.\nURL: ${form.url}`
    }
  }
}
