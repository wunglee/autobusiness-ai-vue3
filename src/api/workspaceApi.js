import { createCrud } from './crud.js'
import { COLLECTIONS } from '@/storage/driver.js'

const workspaces = createCrud(COLLECTIONS.WORKSPACES)
const categories = createCrud(COLLECTIONS.WORKSPACE_CATEGORIES)

const DEFAULT_COLOR = 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)'

/** 不可变地替换树中目标节点 */
function mapTree(items, fileId, fn) {
  return items.map(item => {
    if (String(item.id) === String(fileId)) return fn(item)
    if (item.children) return { ...item, children: mapTree(item.children, fileId, fn) }
    return item
  })
}

/** 不可变地从树中删除目标节点 */
function removeFromTree(items, fileId) {
  return items
    .filter(item => String(item.id) !== String(fileId))
    .map(item => item.children ? { ...item, children: removeFromTree(item.children, fileId) } : item)
}

async function updateFileTree(workspaceId, fileId, fn) {
  const ws = await workspaces.get(workspaceId)
  if (!ws) return null
  const files = mapTree(ws.files || [], fileId, fn)
  await workspaces.update(workspaceId, { files })
  return files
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
  update: workspaces.update,
  remove: workspaces.remove,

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
      updateTime: '刚刚',
      color: DEFAULT_COLOR,
      files: DEFAULT_FILES
    })
  },

  /** 复制工作区:重置状态与进度 */
  async duplicate(id) {
    const source = await workspaces.get(id)
    if (!source) return null
    const { id: _id, ...rest } = source
    return workspaces.create({
      ...rest,
      name: `${source.name} (副本)`,
      status: 'pending',
      progress: 0,
      updateTime: '刚刚'
    })
  },

  /** 更新工作区文件树 */
  async saveFiles(id, files) {
    return workspaces.update(id, { files })
  },

  /** 新建文件(根层级) */
  async addFile(workspaceId, name) {
    const ws = await workspaces.get(workspaceId)
    if (!ws) return null
    const files = [...(ws.files || []), { id: `f-${Date.now()}`, name, type: 'file', content: '' }]
    await workspaces.update(workspaceId, { files })
    return files
  },

  /** 新建文件夹(根层级) */
  async addFolder(workspaceId, name) {
    const ws = await workspaces.get(workspaceId)
    if (!ws) return null
    const files = [...(ws.files || []), { id: `d-${Date.now()}`, name, type: 'folder', children: [] }]
    await workspaces.update(workspaceId, { files })
    return files
  },

  /** 重命名文件/文件夹(递归查找) */
  async renameFile(workspaceId, fileId, newName) {
    return updateFileTree(workspaceId, fileId, item => ({ ...item, name: newName }))
  },

  /** 删除文件/文件夹(递归查找) */
  async deleteFile(workspaceId, fileId) {
    const ws = await workspaces.get(workspaceId)
    if (!ws) return null
    const files = removeFromTree(ws.files || [], fileId)
    await workspaces.update(workspaceId, { files })
    return files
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

  /** 删除分类:该分类下的工作区变为未分类 */
  async removeCategory(id) {
    const list = await workspaces.list()
    for (const ws of list) {
      if (ws.categoryId === id) {
        await workspaces.update(ws.id, { categoryId: null })
      }
    }
    await categories.remove(id)
  }
}
