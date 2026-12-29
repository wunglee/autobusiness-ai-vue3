import { createSeedData } from './seed.js'

// 安全契约(原型限定):datasources 的 password、llms 的 token 以明文 JSON 落 localStorage,
// 仅为「无后端单机原型」的权宜。接 httpDriver 后凭证不得落前端——由后端持有,
// 前端只保存引用 id;回显表单时后端应返回掩码(当前 DataSourcePage 会回填 password,上线前必须改)。

const KEY_PREFIX = 'wakeai:v1:'
const SEED_FLAG = `${KEY_PREFIX}seeded`

/** 模拟网络延迟,让原型交互体感接近真实后端 */
function delay(ms = 150) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function key(collection) {
  return `${KEY_PREFIX}${collection}`
}

function ensureSeeded() {
  if (localStorage.getItem(SEED_FLAG)) return
  const seed = createSeedData()
  try {
    for (const [collection, items] of Object.entries(seed)) {
      localStorage.setItem(key(collection), JSON.stringify(items))
    }
    localStorage.setItem(SEED_FLAG, '1')
  } catch (e) {
    // 配额超限/被禁用:与 saveCollection 同语义(不置 flag,下次访问会重试)
    throw new Error('STORAGE_FULL', { cause: e })
  }
}

/**
 * localStorage 驱动实现(见 driver.js 接口约定)
 */
export const localDriver = {
  async getCollection(collection) {
    await delay()
    ensureSeeded()
    const raw = localStorage.getItem(key(collection))
    if (!raw) return []
    try {
      return JSON.parse(raw)
    } catch (e) {
      // 数据损坏(手动改坏/旧版本残留):删除坏键并回退空集合,避免整站白屏
      console.error(`[storage] 集合 ${collection} 数据损坏,已重置为空`, e)
      localStorage.removeItem(key(collection))
      return []
    }
  },

  async saveCollection(collection, items) {
    await delay()
    ensureSeeded()
    try {
      localStorage.setItem(key(collection), JSON.stringify(items))
    } catch (e) {
      // 配额超限等写入失败:抛语义化错误,调用方应捕获并提示用户
      throw new Error('STORAGE_FULL', { cause: e })
    }
  },

  async reset() {
    await delay()
    Object.keys(localStorage)
      .filter(k => k.startsWith(KEY_PREFIX))
      .forEach(k => localStorage.removeItem(k))
    ensureSeeded()
  }
}
