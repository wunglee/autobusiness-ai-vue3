import { driver } from '@/storage/index.js'

/**
 * 写操作串行化:当前驱动是「整集读出→改→整集覆盖写」模型,
 * 并发写(快速连点、后台任务)会交错读写导致后写覆盖先写。
 * 模块级 promise 队列把所有集合的写串起来(换 httpDriver 后可移除;
 * 注意它只管单 tab,跨 tab 竞态见 storage/driver.js 的说明)。
 */
let writeQueue = Promise.resolve()
const enqueueWrite = (fn) => {
  const p = writeQueue.then(fn)
  writeQueue = p.catch(() => {}) // 队列本身不失败,错误随 p 返回给调用方
  return p
}

/**
 * 读改写事务:回调内拿到该集合的最新快照,返回的新数组整体落库;
 * 返回 null/undefined 则放弃写入(用于"目标不存在"语义)。
 * 读与写都在写队列内,并发调用不会交错(各自方法手工"队列外读+队列内写"
 * 会让队列失效——taskApi.create 撞 id 就是这么来的)。
 *
 * 注意:回调内不要再调 create/update/remove(同集合嵌套入队会死锁)。
 */
export const transact = (collection, fn) =>
  enqueueWrite(async () => {
    const items = await driver.getCollection(collection)
    const next = await fn(items)
    if (next === null || next === undefined) return null
    if (!Array.isArray(next)) {
      throw new Error('TRANSACT_NOT_ARRAY')
    }
    await driver.saveCollection(collection, next)
    return next
  })

/**
 * 数字 id 生成(max+1);stringId 时返回字符串。
 * taskApi/taskTypeApi/filesetApi 的手工 id 场景统一走这里(三处独立实现曾并存,drift 风险)。
 */
export const genNumericId = (items, { stringId = false } = {}) => {
  const numericIds = items.map(i => Number(i.id)).filter(n => Number.isFinite(n))
  const next = numericIds.length > 0 ? Math.max(...numericIds) + 1 : 1
  return stringId ? String(next) : next
}

/**
 * 通用集合 CRUD 工厂:在存储驱动之上实现单条操作语义。
 * id 比较统一用字符串化,兼容数字 id 与字符串 id 混用。
 *
 * @param {string} collection 集合名(见 storage/driver.js COLLECTIONS)
 * @param {{ stringId?: boolean }} [options] stringId: 生成字符串 id(任务等树形数据用)
 */
export function createCrud(collection, options = {}) {
  const genId = (items) => genNumericId(items, { stringId: options.stringId })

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
      return enqueueWrite(async () => {
        const items = await driver.getCollection(collection)
        const item = { ...data, id: data.id ?? genId(items) }
        items.push(item)
        await driver.saveCollection(collection, items)
        return item
      })
    },

    /** 不可变更新:返回更新后的对象,不存在则返回 null */
    async update(id, patch) {
      return enqueueWrite(async () => {
        const items = await driver.getCollection(collection)
        const index = items.findIndex(i => String(i.id) === String(id))
        if (index === -1) return null
        const updated = { ...items[index], ...patch, id: items[index].id }
        const next = items.slice()
        next[index] = updated
        await driver.saveCollection(collection, next)
        return updated
      })
    },

    async remove(id) {
      return enqueueWrite(async () => {
        const items = await driver.getCollection(collection)
        const next = items.filter(i => String(i.id) !== String(id))
        // 未命中则不写库(与 update 未命中返回 null 的语义对齐)
        if (next.length === items.length) return
        await driver.saveCollection(collection, next)
      })
    },

    /** 整体覆盖(任务类型配置等「编辑后整体保存」场景) */
    async saveAll(items) {
      return enqueueWrite(() => driver.saveCollection(collection, items))
    }
  }
}
