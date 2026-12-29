import { createCrud, transact, genNumericId } from './crud.js'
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

  /**
   * 新建类型的「草稿」(不落库):配置弹窗的草稿编辑语义。
   * id 生成属于业务层职责 —— 页面不再自己造 id。
   */
  createDraft(name = '新任务类型') {
    return {
      id: `draft-${crypto.randomUUID()}`,
      name,
      icon: '📝',
      description: '',
      color: '#409eff',
      isSystemType: false,
      isActive: true,
      attributes: [],
      statuses: [
        { key: 'todo', label: '待办', color: '#909399', order: 1, type: 'initial', position: { x: 50, y: 50 } },
        { key: 'done', label: '完成', color: '#67c23a', order: 2, type: 'final', position: { x: 200, y: 50 } }
      ],
      transitions: [
        {
          id: `t_${crypto.randomUUID()}`,
          name: '完成任务',
          fromStatus: 'todo',
          toStatus: 'done',
          conditions: [],
          actions: []
        }
      ],
      allowedChildTypes: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }
  },

  /** 复制类型为「草稿」(不落库) */
  copyDraft(sourceType) {
    const copy = JSON.parse(JSON.stringify(sourceType))
    copy.id = `draft-${crypto.randomUUID()}`
    copy.name = `${sourceType.name} (副本)`
    copy.createdAt = new Date().toISOString()
    copy.updatedAt = new Date().toISOString()
    return copy
  },

  /** 新建类型:默认模板(待办/已完成 两状态);transact 内读改写,并发不撞 id */
  async create(name) {
    const now = new Date().toISOString()
    let created = null

    await transact(COLLECTIONS.TASK_TYPES, (all) => {
      const id = genNumericId(all, { stringId: true })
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
      created = type
      return [...all, type]
    })
    return created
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

  /** 删除:使用中的触发器禁止删除;校验与删除在同一 transact 内(读-检-写不分离) */
  async remove(id) {
    await transact(COLLECTIONS.TRIGGERS, (all) => {
      const index = all.findIndex(t => String(t.id) === String(id))
      if (index === -1) return null // 不存在:无操作,不写库
      if (all[index].usageCount > 0) {
        throw new Error('TRIGGER_IN_USE')
      }
      return all.filter((_, i) => i !== index)
    })
  },

  /** 测试触发器(模拟;延迟由 storage driver 承担) */
  async test(id) {
    return { success: true }
  }
}
