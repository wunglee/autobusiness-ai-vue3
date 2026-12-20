import { createSeedData } from './seed.js'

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
  for (const [collection, items] of Object.entries(seed)) {
    localStorage.setItem(key(collection), JSON.stringify(items))
  }
  localStorage.setItem(SEED_FLAG, '1')
}

/**
 * localStorage 驱动实现(见 driver.js 接口约定)
 */
export const localDriver = {
  async getCollection(collection) {
    await delay()
    ensureSeeded()
    const raw = localStorage.getItem(key(collection))
    return raw ? JSON.parse(raw) : []
  },

  async saveCollection(collection, items) {
    await delay()
    ensureSeeded()
    localStorage.setItem(key(collection), JSON.stringify(items))
  },

  async reset() {
    await delay()
    Object.keys(localStorage)
      .filter(k => k.startsWith(KEY_PREFIX))
      .forEach(k => localStorage.removeItem(k))
    ensureSeeded()
  }
}
