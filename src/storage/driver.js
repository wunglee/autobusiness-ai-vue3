/**
 * 存储驱动接口约定(第三层:存储层)
 *
 * 所有驱动实现必须提供以下方法,全部返回 Promise。
 * 业务层(api/)只依赖本接口,不关心背后是 localStorage 还是远程 HTTP。
 *
 * @typedef {Object} StorageDriver
 * @property {(collection: string) => Promise<Array<Object>>} getCollection 读取整个集合
 * @property {(collection: string, items: Array<Object>) => Promise<void>} saveCollection 整体覆盖写入集合
 * @property {() => Promise<void>} reset 清空全部数据并重新灌入种子
 *
 * 说明:
 * - 集合是「实体数组」的命名空间,如 'workspaces'、'agents'、'tasks'
 * - 采用整体读写而非单条 CRUD:本地场景数据量小,简单可靠;
 *   单条 CRUD 的业务语义由 api 层在驱动之上实现
 * - 已知限制:同一浏览器多 tab 同时写同一集合时,整集覆盖模型下
 *   后写者会冲掉先写者的变更(跨 tab 竞态)。原型阶段可接受;
 *   单 tab 内的写并发已由 api/crud.js 的写队列串行化兜底
 */

export const COLLECTIONS = {
  WORKSPACES: 'workspaces',
  WORKSPACE_CATEGORIES: 'workspaceCategories',
  AGENTS: 'agents',
  AGENT_CATEGORIES: 'agentCategories',
  TASKS: 'tasks',
  TASK_TYPES: 'taskTypes',
  TRIGGERS: 'triggers',
  LLMS: 'llms',
  MCP_SERVERS: 'mcpServers',
  MCP_SERVICES: 'mcpServices',
  DATASOURCES: 'datasources',
  FILES: 'files',
  URLS: 'urls',
  CHAT_MESSAGES: 'chatMessages'
}
