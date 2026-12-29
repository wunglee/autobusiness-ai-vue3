import { createCrud } from './crud.js'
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
      mcpServiceIds: []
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

  /** 删除分类:级联删除该分类下的全部智能体(循环后补漏,防并发新建的孤儿) */
  async removeCategory(id) {
    const list = await agents.list()
    for (const agent of list) {
      if (String(agent.categoryId) === String(id)) {
        await agents.remove(agent.id)
      }
    }
    // 补漏:list 快照与删除之间可能有并发 create 落入该分类
    const stragglers = await agents.list()
    for (const agent of stragglers) {
      if (String(agent.categoryId) === String(id)) {
        await agents.remove(agent.id)
      }
    }
    await categories.remove(id)
  }
}
