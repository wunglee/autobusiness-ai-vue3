import { createCrud, transact } from './crud.js'
import { COLLECTIONS } from '@/storage/driver.js'

const workspaces = createCrud(COLLECTIONS.WORKSPACES)
const categories = createCrud(COLLECTIONS.WORKSPACE_CATEGORIES)
const tasks = createCrud(COLLECTIONS.TASKS)
const chatMessages = createCrud(COLLECTIONS.CHAT_MESSAGES)

const DEFAULT_COLOR = 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)'

/** 不可变地替换树中目标节点;返回 { tree, hit } —— 未命中时调用方必须知道(防"假保存") */
function mapTree(items, fileId, fn) {
  let hit = false
  const tree = items.map(item => {
    if (String(item.id) === String(fileId)) {
      hit = true
      return fn(item)
    }
    if (item.children) {
      const sub = mapTree(item.children, fileId, fn)
      if (sub.hit) hit = true
      return { ...item, children: sub.tree }
    }
    return item
  })
  return { tree, hit }
}

/** 不可变地从树中删除目标节点;返回 { tree, hit } 供命中检测(与 mapTree 对齐) */
function removeFromTree(items, fileId) {
  let hit = false
  const tree = items
    .filter(item => {
      if (String(item.id) === String(fileId)) {
        hit = true
        return false
      }
      return true
    })
    .map(item => {
      if (!item.children) return item
      const sub = removeFromTree(item.children, fileId)
      if (sub.hit) hit = true
      return { ...item, children: sub.tree }
    })
  return { tree, hit }
}

async function updateFileTree(workspaceId, fileId, fn) {
  let result = null
  // 读改写都在 transact 内:并发文件操作不会互相覆盖
  await transact(COLLECTIONS.WORKSPACES, (all) => {
    const index = all.findIndex(w => String(w.id) === String(workspaceId))
    if (index === -1) return null
    const { tree, hit } = mapTree(all[index].files || [], fileId, fn)
    if (!hit) return null // 目标节点不存在:不写库,返回 null 让调用方提示
    result = tree
    const next = all.slice()
    next[index] = { ...all[index], files: tree }
    return next
  })
  return result
}

/** 在 transact 内修改某工作区的 files 字段;工作区不存在时放弃写入并返回 null */
async function mutateFiles(workspaceId, mutate) {
  let result = null
  await transact(COLLECTIONS.WORKSPACES, (all) => {
    const index = all.findIndex(w => String(w.id) === String(workspaceId))
    if (index === -1) return null
    const files = mutate(all[index].files || [])
    result = files
    const next = all.slice()
    next[index] = { ...all[index], files }
    return next
  })
  return result
}

/** 新工作区的默认文件树 */
const DEFAULT_FILES = [
  {
    id: 'doc1', name: 'Documents', type: 'folder',
    children: [
      { id: 'doc1-1', name: 'README.md', type: 'file', content: '# 项目说明\n\n这是一个项目的说明文档。' }
    ]
  }
]

export const workspaceApi = {
  list: workspaces.list,
  get: workspaces.get,

  /** 更新:统一打 updatedAt(存储层只存 ISO,相对时间由视图层计算) */
  async update(id, patch) {
    return workspaces.update(id, { ...patch, updatedAt: new Date().toISOString() })
  },

  /** 删除工作区:级联删除其任务与聊天记录(id 会被 genId 复用,残留数据会"复活"在新工作区) */
  async remove(id) {
    const allTasks = await tasks.list()
    for (const t of allTasks.filter(t => String(t.workspaceId) === String(id))) {
      await tasks.remove(t.id)
    }
    const allMessages = await chatMessages.list()
    for (const m of allMessages.filter(m => String(m.workspaceId) === String(id))) {
      await chatMessages.remove(m.id)
    }
    await workspaces.remove(id)
  },

  /** 创建工作区:补默认值(图标/状态/进度/默认文件树) */
  async create({ name, description, categoryId }) {
    return workspaces.create({
      name,
      description: description || '',
      categoryId: categoryId ?? null,
      type: 'private',
      icon: '📁',
      status: 'pending',
      progress: 0,
      taskCount: 0,
      agentCount: 0,
      fileCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      color: DEFAULT_COLOR,
      files: JSON.parse(JSON.stringify(DEFAULT_FILES)) // 每个新工作区独立副本,避免共享模块级引用
    })
  },

  /** 复制工作区:重置状态/进度/任务与成员计数(实体不复制,计数必须归零);文件树随副本深拷贝 */
  async duplicate(id) {
    const source = await workspaces.get(id)
    if (!source) return null
    const { id: _id, ...rest } = source
    return workspaces.create({
      ...rest,
      name: `${source.name} (副本)`,
      status: 'pending',
      progress: 0,
      taskCount: 0,
      agentCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      files: JSON.parse(JSON.stringify(source.files || [])) // 深拷贝,副本与源不共享文件树引用
    })
  },

  /** 更新工作区文件树 */
  async saveFiles(id, files) {
    return workspaces.update(id, { files })
  },

  /** 新建文件(根层级) */
  async addFile(workspaceId, name) {
    return mutateFiles(workspaceId, (files) =>
      [...files, { id: `f-${crypto.randomUUID()}`, name, type: 'file', content: '' }])
  },

  /** 新建文件夹(根层级) */
  async addFolder(workspaceId, name) {
    return mutateFiles(workspaceId, (files) =>
      [...files, { id: `d-${crypto.randomUUID()}`, name, type: 'folder', children: [] }])
  },

  /** 重命名文件/文件夹(递归查找) */
  async renameFile(workspaceId, fileId, newName) {
    return updateFileTree(workspaceId, fileId, item => ({ ...item, name: newName }))
  },

  /** 删除文件/文件夹(递归查找);未命中返回 null(与 rename/save 语义一致) */
  async deleteFile(workspaceId, fileId) {
    let result = null
    await transact(COLLECTIONS.WORKSPACES, (all) => {
      const index = all.findIndex(w => String(w.id) === String(workspaceId))
      if (index === -1) return null
      const { tree, hit } = removeFromTree(all[index].files || [], fileId)
      if (!hit) return null
      result = tree
      const next = all.slice()
      next[index] = { ...all[index], files: tree }
      return next
    })
    return result
  },

  /** 保存文件内容 */
  async saveFileContent(workspaceId, fileId, content) {
    return updateFileTree(workspaceId, fileId, item => ({ ...item, content }))
  },

  // ---- 分类 ----

  listCategories: categories.list,

  async createCategory(name) {
    return categories.create({ name })
  },

  async renameCategory(id, name) {
    return categories.update(id, { name })
  },

  /** 删除分类:该分类下的工作区单次读改写置为未分类(逐条 update 会放大模拟延迟) */
  async removeCategory(id) {
    await transact(COLLECTIONS.WORKSPACES, (all) =>
      all.map(ws => String(ws.categoryId) === String(id) ? { ...ws, categoryId: null } : ws))
    await categories.remove(id)
  }
}
