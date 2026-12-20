import { driver } from '@/storage/index.js'

/**
 * 通用集合 CRUD 工厂:在存储驱动之上实现单条操作语义。
 * id 比较统一用字符串化,兼容数字 id 与字符串 id 混用。
 *
 * @param {string} collection 集合名(见 storage/driver.js COLLECTIONS)
 * @param {{ stringId?: boolean }} [options] stringId: 生成字符串 id(任务等树形数据用)
 */
export function createCrud(collection, options = {}) {
  const genId = (items) => {
    const numericIds = items.map(i => Number(i.id)).filter(n => Number.isFinite(n))
    const next = numericIds.length > 0 ? Math.max(...numericIds) + 1 : 1
    return options.stringId ? String(next) : next
  }

  return {
    /** @returns {Promise<Array>} */
    async list() {
      return driver.getCollection(collection)
    },

    async get(id) {
      const items = await driver.getCollection(collection)
      return items.find(i => String(i.id) === String(id)) || null
    },

    /** data 不含 id 时自动生成;返回创建后的完整对象 */
    async create(data) {
      const items = await driver.getCollection(collection)
      const item = { ...data, id: data.id ?? genId(items) }
      items.push(item)
      await driver.saveCollection(collection, items)
      return item
    },

    /** 不可变更新:返回更新后的对象,不存在则返回 null */
    async update(id, patch) {
      const items = await driver.getCollection(collection)
      const index = items.findIndex(i => String(i.id) === String(id))
      if (index === -1) return null
      const updated = { ...items[index], ...patch, id: items[index].id }
      const next = items.slice()
      next[index] = updated
      await driver.saveCollection(collection, next)
      return updated
    },

    async remove(id) {
      const items = await driver.getCollection(collection)
      const next = items.filter(i => String(i.id) !== String(id))
      await driver.saveCollection(collection, next)
    },

    /** 整体覆盖(任务类型配置等「编辑后整体保存」场景) */
    async saveAll(items) {
      await driver.saveCollection(collection, items)
    }
  }
}
