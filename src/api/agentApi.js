import { createCrud, transact } from './crud.js'
import { COLLECTIONS } from '@/storage/driver.js'

const agents = createCrud(COLLECTIONS.AGENTS, { stringId: true })
const categories = createCrud(COLLECTIONS.AGENT_CATEGORIES)

export const agentApi = {
  list: agents.list,
  get: agents.get,

  async create({ name, categoryId }) {
    return agents.create({
      id: `agent-${crypto.randomUUID()}`,
      name,
      categoryId,
      description: '',
      message: '',
      avatar: null,
      tools: [],
      mcpServiceIds: [],
      createdAt: new Date().toISOString()
    })
  },

  update: agents.update,
  remove: agents.remove,

  /** 绑定/解绑 MCP 服务:serviceIds 为该智能体已选服务 id 全集 */
  async bindMcp(agentId, serviceIds) {
    return agents.update(agentId, { mcpServiceIds: serviceIds })
  },

  // ---- 分类 ----

  listCategories: categories.list,

  async createCategory(name) {
    return categories.create({ name })
  },

  async renameCategory(id, name) {
    return categories.update(id, { name })
  },

  /** 删除分类:级联删除该分类下的全部智能体(transact 单次读改写;写队列内快照无并发交错,无需补漏循环) */
  async removeCategory(id) {
    await transact(COLLECTIONS.AGENTS, (all) =>
      all.filter(a => String(a.categoryId) !== String(id)))
    await categories.remove(id)
  }
}
