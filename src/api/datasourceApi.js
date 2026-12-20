import { createCrud } from './crud.js'
import { COLLECTIONS } from '@/storage/driver.js'

const datasources = createCrud(COLLECTIONS.DATASOURCES)

const DEFAULTS = {
  type: 'mysql',
  host: 'localhost',
  port: 3306,
  database: '',
  username: '',
  password: '',
  status: 'untested',
  description: ''
}

export const datasourceApi = {
  list: datasources.list,
  get: datasources.get,
  update: datasources.update,
  remove: datasources.remove,

  async create(data) {
    return datasources.create({ ...DEFAULTS, ...data })
  },

  /** 复制数据源 */
  async copy(id) {
    const source = await datasources.get(id)
    if (!source) return null
    const { id: _id, ...rest } = source
    return datasources.create({ ...rest, name: `${source.name} (副本)`, status: 'untested' })
  },

  /**
   * 测试连接(模拟):可针对未保存的表单快照测试;
   * 若 id 存在则回写状态
   */
  async testConnection(id, form) {
    await new Promise(resolve => setTimeout(resolve, 1200))
    const success = Math.random() > 0.3
    if (id) {
      await datasources.update(id, { status: success ? 'tested' : 'failed' })
    }
    return {
      success,
      message: success ? '数据库连接测试成功！' : '连接失败，请检查配置信息',
      details: success
        ? `服务器: ${form.host}:${form.port}\n数据库: ${form.database}\n连接时间: ${new Date().toLocaleString()}`
        : '错误代码: 1045\n错误信息: Access denied for user'
    }
  }
}
