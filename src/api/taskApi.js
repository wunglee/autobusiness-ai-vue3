import { createCrud, transact } from './crud.js'
import { COLLECTIONS } from '@/storage/driver.js'

const tasks = createCrud(COLLECTIONS.TASKS, { stringId: true })
const taskTypes = createCrud(COLLECTIONS.TASK_TYPES, { stringId: true })

export const taskApi = {
  /** 按工作区过滤(任务归属工作区) */
  async listByWorkspace(workspaceId) {
    const all = await tasks.list()
    return all.filter(t => String(t.workspaceId) === String(workspaceId))
  },

  /** 某任务类型下的任务数(删除类型前的占用检查) */
  async countByType(typeId) {
    const all = await tasks.list()
    return all.filter(t => String(t.typeId) === String(typeId)).length
  },

  /**
   * 创建任务:自动计算树形字段(level/path),并维护父任务 hasChildren。
   * 读改写都在 transact 内:并发创建不会撞 id、不会互相覆盖。
   */
  async create(data) {
    const now = new Date().toISOString()
    let created = null

    await transact(COLLECTIONS.TASKS, async (all) => {
      // id 与 crud.genId 同语义:数字 max+1 的字符串
      const numericIds = all.map(t => Number(t.id)).filter(n => Number.isFinite(n))
      const id = String(numericIds.length > 0 ? Math.max(...numericIds) + 1 : 1)

      // 初始状态:类型定义里的 initial 状态——
      // 不写 status 的任务在带 transitions 的类型下会被 changeStatus 永久锁死
      let status = data.status
      if (status === undefined && data.typeId) {
        const type = await taskTypes.get(data.typeId)
        status = type?.statuses?.find(s => s.type === 'initial')?.key
      }

      const task = { ...data, id, status, level: 0, path: id, hasChildren: false, createdAt: now, updatedAt: now }
      const next = all.slice()

      if (data.parentId) {
        const parentIndex = next.findIndex(t => String(t.id) === String(data.parentId))
        if (parentIndex > -1) {
          const parent = next[parentIndex]
          // 引擎级 allowedChildTypes 强制:UI 禁用只是提示,这里才是闸门
          if (data.typeId) {
            const parentType = await taskTypes.get(parent.typeId)
            const allowed = parentType?.allowedChildTypes
            if (parentType && allowed?.length && !allowed.includes(String(data.typeId))) {
              throw new Error('ILLEGAL_CHILD_TYPE')
            }
          }
          task.level = parent.level + 1
          task.path = `${parent.path}.${id}`
          next[parentIndex] = { ...parent, hasChildren: true }
        }
      }

      next.push(task)
      created = task
      return next
    })
    return created
  },

  async update(id, patch) {
    return tasks.update(id, { ...patch, updatedAt: new Date().toISOString() })
  },

  /**
   * 状态流转:与 StateMachine 的规则一致——
   * - 类型定义了 transitions 时,fromStatus→toStatus 必须存在对应转换,否则抛 INVALID_TRANSITION
   * - 目标状态不存在于类型定义时抛 UNKNOWN_STATUS
   * - 目标为终态(type: 'final')时进度自动置 100%
   * 读 task + 校验 + 写全在一个 transact 内(并发下状态机守卫才有效);
   * taskType 为准静态配置,在事务外读取可接受。
   */
  async changeStatus(id, newStatus) {
    let updatedTask = null
    let notFound = false

    await transact(COLLECTIONS.TASKS, async (all) => {
      const index = all.findIndex(t => String(t.id) === String(id))
      if (index === -1) {
        notFound = true
        return null
      }
      const task = all[index]
      const type = await taskTypes.get(task.typeId)
      const statusConfig = type?.statuses?.find(s => s.key === newStatus)
      if (type && !statusConfig) {
        throw new Error('UNKNOWN_STATUS')
      }

      // 配置了流转规则的类型必须按规则走(画不出来的线,拖拽也不能做)
      if (type?.transitions?.length) {
        const allowed = type.transitions.some(t => t.fromStatus === task.status && t.toStatus === newStatus)
        if (!allowed) {
          throw new Error('INVALID_TRANSITION')
        }
      }

      const patch = { status: newStatus }
      if (statusConfig?.type === 'final') {
        patch.progress = 100
      }

      const next = all.slice()
      updatedTask = { ...task, ...patch, updatedAt: new Date().toISOString() }
      next[index] = updatedTask
      return next
    })
    return notFound ? null : updatedTask
  },

  /** 删除任务:递归删除全部子孙任务(读改写在 transact 内,并发安全) */
  async remove(id) {
    await transact(COLLECTIONS.TASKS, (all) => {
      const toDelete = new Set()

      const collect = (taskId) => {
        toDelete.add(String(taskId))
        all.filter(t => String(t.parentId) === String(taskId)).forEach(child => collect(child.id))
      }
      collect(id)

      // 若父任务不再有其他子任务,回写 hasChildren
      const deleted = all.find(t => String(t.id) === String(id))
      let next = all.filter(t => !toDelete.has(String(t.id)))
      if (deleted?.parentId) {
        const hasSibling = next.some(t => String(t.parentId) === String(deleted.parentId))
        if (!hasSibling) {
          next = next.map(t => String(t.id) === String(deleted.parentId) ? { ...t, hasChildren: false } : t)
        }
      }
      return next
    })
  }
}
