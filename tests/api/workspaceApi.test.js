import { describe, test, expect, beforeEach, vi } from 'vitest'

vi.mock('@/storage/index.js', async () => {
  const { createMemoryDriverModule } = await import('../helpers/memoryDriver.js')
  return createMemoryDriverModule()
})

const storage = await import('@/storage/index.js')
const { workspaceApi } = await import('@/api/workspaceApi.js')

beforeEach(() => storage.__seed())

describe('workspaceApi 工作区', () => {
  test('create 补全默认值(图标/状态/进度/默认文件树)', async () => {
    const ws = await workspaceApi.create({ name: '新空间', description: 'desc', categoryId: 2 })
    expect(ws.icon).toBe('📁')
    expect(ws.status).toBe('pending')
    expect(ws.progress).toBe(0)
    expect(ws.type).toBe('private')
    expect(ws.files.length).toBeGreaterThan(0) // 默认文件树
    // 存储契约:日期只存 ISO,相对时间由视图层计算
    expect(ws.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/)
  })

  test('duplicate 复制并重置状态;源不存在返回 null', async () => {
    const copy = await workspaceApi.duplicate(1)
    expect(copy.name).toBe('私域项目 (副本)')
    expect(copy.status).toBe('pending')
    expect(copy.progress).toBe(0)
    expect(copy.id).not.toBe(1)

    expect(await workspaceApi.duplicate(999)).toBeNull()
  })

  test('addFile/addFolder 追加到根层级;工作区不存在返回 null', async () => {
    const files = await workspaceApi.addFile(1, 'hello.md')
    expect(files.at(-1)).toMatchObject({ name: 'hello.md', type: 'file' })

    const dirs = await workspaceApi.addFolder(1, 'NewDir')
    expect(dirs.at(-1)).toMatchObject({ name: 'NewDir', type: 'folder', children: [] })

    expect(await workspaceApi.addFile(999, 'x')).toBeNull()
    expect(await workspaceApi.addFolder(999, 'x')).toBeNull()
  })

  test('renameFile 递归重命名嵌套文件', async () => {
    // 种子中 doc1-1 是 Documents/README.md
    const files = await workspaceApi.renameFile(1, 'doc1-1', '改名.md')
    const readme = files.find(f => f.id === 'doc1').children.find(c => c.id === 'doc1-1')
    expect(readme.name).toBe('改名.md')
  })

  test('deleteFile 递归删除嵌套文件,父文件夹保留', async () => {
    const files = await workspaceApi.deleteFile(1, 'src1-2')
    const src = files.find(f => f.id === 'src1')
    expect(src.children).toHaveLength(1)
    expect(src.children[0].id).toBe('src1-1')
    expect(await workspaceApi.deleteFile(999, 'x')).toBeNull()
  })

  test('saveFileContent 写入嵌套文件内容', async () => {
    const files = await workspaceApi.saveFileContent(1, 'doc1-2', '新内容')
    const note = files.find(f => f.id === 'doc1').children.find(c => c.id === 'doc1-2')
    expect(note.content).toBe('新内容')
  })

  test('saveFiles 整体替换文件树', async () => {
    await workspaceApi.saveFiles(1, [])
    expect((await workspaceApi.get(1)).files).toEqual([])
  })

  test('renameFile 操作根层级文件(无 children 节点)', async () => {
    await workspaceApi.addFile(1, 'root-file.md')
    const files = await workspaceApi.renameFile(1, (await workspaceApi.get(1)).files.at(-1).id, 'renamed.md')
    expect(files.at(-1).name).toBe('renamed.md')
  })

  test('deleteFile 删除含子节点的文件夹,子节点一并移除', async () => {
    const files = await workspaceApi.deleteFile(1, 'doc1')
    expect(files.find(f => f.id === 'doc1')).toBeUndefined()
    expect(files.find(f => f.id === 'src1')).toBeDefined() // 兄弟文件夹保留
  })

  test('renameFile/saveFileContent 工作区不存在返回 null', async () => {
    expect(await workspaceApi.renameFile(999, 'x', 'y')).toBeNull()
    expect(await workspaceApi.saveFileContent(999, 'x', 'y')).toBeNull()
  })

  test('renameFile 目标文件不存在时返回 null 且不写库(防"假保存")', async () => {
    const before = (await workspaceApi.get(1)).files
    const files = await workspaceApi.renameFile(1, 'not-exist', 'x')
    expect(files).toBeNull()
    // 存储中的树确实未变
    expect((await workspaceApi.get(1)).files).toEqual(before)
  })

  test('create 不传 description/categoryId 时的兜底分支', async () => {
    const ws = await workspaceApi.create({ name: '极简' })
    expect(ws.description).toBe('')
    expect(ws.categoryId).toBeNull()
  })

  test('文件树为 undefined/null 的工作区:rename 未命中返回 null,新建仍可用', async () => {
    // 构造一个 files 字段为空值的工作区(null 在 JSON 序列化后仍然保留)
    const ws = await workspaceApi.create({ name: '无文件树' })
    await workspaceApi.update(ws.id, { files: null })

    const files = await workspaceApi.renameFile(ws.id, 'any', 'x')
    expect(files).toBeNull() // 空树上 rename 必然未命中

    const afterAddFile = await workspaceApi.addFile(ws.id, 'first.md')
    expect(afterAddFile).toHaveLength(1)

    await workspaceApi.update(ws.id, { files: null })
    const afterAddFolder = await workspaceApi.addFolder(ws.id, 'dir')
    expect(afterAddFolder).toHaveLength(1)

    await workspaceApi.update(ws.id, { files: null })
    const afterDelete = await workspaceApi.deleteFile(ws.id, 'any')
    expect(afterDelete).toBeNull() // 未命中:与 rename 语义一致
  })
})

describe('workspaceApi 分类', () => {
  test('createCategory / renameCategory', async () => {
    const cat = await workspaceApi.createCategory('新分类')
    expect(cat.id).toBe(4)

    await workspaceApi.renameCategory(4, '改名分类')
    expect((await workspaceApi.listCategories()).find(c => c.id === 4).name).toBe('改名分类')
  })

  test('removeCategory 删除分类并将其下工作区置为未分类', async () => {
    // 种子:工作区 1、2 属于分类 1
    await workspaceApi.removeCategory(1)
    const list = await workspaceApi.list()
    expect(list.find(w => w.id === 1).categoryId).toBeNull()
    expect(list.find(w => w.id === 2).categoryId).toBeNull()
    expect((await workspaceApi.listCategories()).find(c => c.id === 1)).toBeUndefined()
  })
})
