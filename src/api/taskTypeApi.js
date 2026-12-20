import { createCrud } from './crud.js'
import { COLLECTIONS } from '@/storage/driver.js'

const taskTypes = createCrud(COLLECTIONS.TASK_TYPES, { stringId: true })
const triggers = createCrud(COLLECTIONS.TRIGGERS)

export const taskTypeApi = {
  list: taskTypes.list,
  get: taskTypes.get,
  update: taskTypes.update,
  remove: taskTypes.remove,
  /** 整体保存(配置弹窗编辑后一次性提交) */
  saveAll: taskTypes.saveAll,

  /** 新建类型:默认模板(待办/已完成 两状态) */
  async create(name) {
    const all = await taskTypes.list()
    const numericIds = all.map(t => Number(t.id)).filter(Number.isFinite)
    const id = String(numericIds.length > 0 ? Math.max(...numericIds) + 1 : 1)
    const now = new Date().toISOString()
    const type = {
      id,
      name,
      icon: '📋',
      description: '',
      color: '#409eff',
      isSystemType: false,
      isActive: true,
      attributes: [],
      statuses: [
        { key: 'todo', label: '待办', color: '#909399', order: 1, type: 'initial', position: { x: 50, y: 50 } },
        { key: 'done', label: '已完成', color: '#67c23a', order: 2, type: 'final', position: { x: 200, y: 50 } }
      ],
      transitions: [],
      allowedChildTypes: [],
      createdAt: now,
      updatedAt: now
    }
    all.push(type)
    await taskTypes.saveAll(all)
    return type
  }
}

export const triggerApi = {
  list: triggers.list,

  async create(data) {
    return triggers.create({
      system: false,
      usageCount: 0,
      successRate: 100,
      lastTriggered: null,
      ...data,
      createdAt: new Date().toISOString()
    })
  },

  update: triggers.update,

  /** 复制实例 */
  async copy(id) {
    const source = await triggers.get(id)
    if (!source) return null
    const { id: _id, ...rest } = source
    return triggers.create({
      ...rest,
      name: `${source.name} (副本)`,
      usageCount: 0,
      lastTriggered: null,
      createdAt: new Date().toISOString()
    })
  },

  /** 删除:使用中的触发器禁止删除(业务规则) */
  async remove(id) {
    const instance = await triggers.get(id)
    if (!instance) return
    if (instance.usageCount > 0) {
      throw new Error('TRIGGER_IN_USE')
    }
    await triggers.remove(id)
  },

  /** 测试触发器(模拟) */
  async test(id) {
    await new Promise(resolve => setTimeout(resolve, 1000))
    return { success: true }
  }
}
