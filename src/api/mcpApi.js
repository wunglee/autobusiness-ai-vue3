import { createCrud } from './crud.js'
import { COLLECTIONS } from '@/storage/driver.js'

const servers = createCrud(COLLECTIONS.MCP_SERVERS)
const services = createCrud(COLLECTIONS.MCP_SERVICES)

export const mcpApi = {
  // ---- 服务器 ----
  listServers: servers.list,

  async createServer(data) {
    return servers.create({ name: '', url: '', description: '', createdAt: new Date().toISOString(), ...data })
  },

  updateServer: servers.update,
  removeServer: servers.remove,

  // ---- 服务 ----
  listServices: services.list,

  async createService(data) {
    return services.create({ enabled: false, args: '', features: [], createdAt: new Date().toISOString(), ...data })
  },

  updateService: services.update,
  removeService: services.remove,

  /** 启停服务 */
  async toggleService(id, enabled) {
    return services.update(id, { enabled })
  }
}
