import { createCrud } from './crud.js'
import { COLLECTIONS } from '@/storage/driver.js'

const tasks = createCrud(COLLECTIONS.TASKS, { stringId: true })
const taskTypes = createCrud(COLLECTIONS.TASK_TYPES, { stringId: true })

export const taskApi = {
  /** 按工作区过滤(任务归属工作区) */
  async listByWorkspace(workspaceId) {
    const all = await tasks.list()
    return all.filter(t => String(t.workspaceId) === String(workspaceId))
  },

  /**
   * 创建任务:自动计算树形字段(level/path),并维护父任务 hasChildren
   */
  async create(data) {
    const all = await tasks.list()
    const id = Date.now().toString()
    const now = new Date().toISOString()

    const task = { ...data, id, level: 0, path: id, hasChildren: false, createdAt: now, updatedAt: now }

    if (data.parentId) {
      const parent = all.find(t => String(t.id) === String(data.parentId))
      if (parent) {
        task.level = parent.level + 1
        task.path = `${parent.path}.${id}`
        const index = all.findIndex(t => String(t.id) === String(parent.id))
        all[index] = { ...parent, hasChildren: true }
      }
    }

    all.push(task)
    await tasks.saveAll(all)
    return task
  },

  async update(id, patch) {
    return tasks.update(id, { ...patch, updatedAt: new Date().toISOString() })
  },

  /**
   * 状态流转:若目标状态是「完成/通过」类终态,进度自动置 100%
   */
  async changeStatus(id, newStatus) {
    const task = await tasks.get(id)
    if (!task) return null

    const type = await taskTypes.get(task.typeId)
    const statusConfig = type?.statuses?.find(s => s.key === newStatus)

    const patch = { status: newStatus }
    if (statusConfig && (statusConfig.label.includes('完成') || statusConfig.label.includes('通过'))) {
      patch.progress = 100
    }
    return this.update(id, patch)
  },

  /** 删除任务:递归删除全部子孙任务 */
  async remove(id) {
    const all = await tasks.list()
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

    await tasks.saveAll(next)
  }
}
