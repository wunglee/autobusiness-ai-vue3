import { describe, test, expect, beforeEach, vi } from 'vitest'
import { mountView, flushAsync } from '../helpers/mountApp.js'

const { mockPush, mockReplace, routeParams } = vi.hoisted(() => ({
  mockPush: vi.fn(),
  mockReplace: vi.fn(),
  routeParams: { id: '1' }
}))

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
  useRoute: () => ({ params: routeParams })
}))

vi.mock('@/storage/index.js', async () => {
  const { createMemoryDriverModule } = await import('../helpers/memoryDriver.js')
  return createMemoryDriverModule()
})

vi.mock('element-plus', async (importOriginal) => {
  const actual = await importOriginal()
  const { createMessageStubs } = await import('../helpers/messageStubs.js')
  return { ...actual, ...createMessageStubs() }
})

const storage = await import('@/storage/index.js')
const { ElMessage, ElMessageBox } = await import('element-plus')
const { default: WorkspacePage } = await import('@/views/Workspace/WorkspacePage.vue')
const { default: FileManager } = await import('@/views/Workspace/FileManager.vue')
const { default: AgentTeamChat } = await import('@/views/Workspace/AgentTeamChat.vue')
const { default: WorkspaceConfigDialog } = await import('@/views/Workspace/WorkspaceConfigDialog.vue')

beforeEach(async () => {
  await storage.__seed()
  vi.clearAllMocks()
  routeParams.id = '1'
})

async function mountPage() {
  // TaskBoard/AgentTeamChat 用 stub 屏蔽;mountView 始终含 ElementPlus 插件,只需传 stubs
  const wrapper = mountView(WorkspacePage, {
    global: {
      stubs: { TaskBoard: true, AgentTeamChat: true }
    }
  })
  await flushAsync()
  return wrapper
}

function nodeLabels(wrapper) {
  return wrapper.findComponent(FileManager).findAll('.node-label').map(n => n.text())
}

describe('WorkspacePage 加载与展示', () => {
  test('挂载后按路由 id 加载工作区并显示名称', async () => {
    const wrapper = await mountPage()

    expect(wrapper.find('.workspace-name-display').text()).toContain('私域项目')
    // 文件树渲染种子目录
    expect(nodeLabels(wrapper)).toEqual(['Documents', 'README.md', 'notes.txt', 'Source', 'main.js', 'utils.js'])
  })

  test('默认展示智能体团队侧边栏,群聊面板不渲染', async () => {
    const wrapper = await mountPage()

    expect(wrapper.find('.agent-team-sidebar').exists()).toBe(true)
    expect(wrapper.findComponent(AgentTeamChat).exists()).toBe(false)
  })

  test('点击返回按钮跳转回工作空间列表', async () => {
    const wrapper = await mountPage()
    await wrapper.find('.topbar-left button').trigger('click')

    expect(mockPush).toHaveBeenCalledWith({ name: 'Workspace' })
  })
})

describe('WorkspacePage 文件管理交互', () => {
  test('点击文件节点打开编辑标签页', async () => {
    const wrapper = await mountPage()
    const fm = wrapper.findComponent(FileManager)
    const readme = fm.findAll('.node-label').find(n => n.text() === 'README.md')
    await readme.trigger('click')

    const tabs = fm.findAll('.editor-tab')
    expect(tabs).toHaveLength(1)
    expect(tabs[0].find('.tab-name').text()).toBe('README.md')
    expect(tabs[0].classes()).toContain('active')
    expect(fm.find('textarea').exists()).toBe(true)
  })

  test('编辑文件内容触发保存并持久化', async () => {
    const wrapper = await mountPage()
    const fm = wrapper.findComponent(FileManager)
    await fm.findAll('.node-label').find(n => n.text() === 'README.md').trigger('click')

    await fm.find('textarea').setValue('# 新内容')
    await flushAsync()

    // 自动保存不弹 toast(刷屏),只断言持久化
    const ws = storage.__peek('workspaces').find(w => w.id === 1)
    const readme = ws.files[0].children.find(f => f.id === 'doc1-1')
    expect(readme.content).toBe('# 新内容')
  })

  test('关闭编辑标签页后回到空编辑器', async () => {
    const wrapper = await mountPage()
    const fm = wrapper.findComponent(FileManager)
    await fm.findAll('.node-label').find(n => n.text() === 'README.md').trigger('click')
    expect(fm.findAll('.editor-tab')).toHaveLength(1)

    await fm.find('.editor-tab .tab-close').trigger('click')
    expect(fm.findAll('.editor-tab')).toHaveLength(0)
    expect(fm.find('.empty-editor').exists()).toBe(true)
  })

  test('树中删除文件时已打开的标签页联动关闭', async () => {
    const wrapper = await mountPage()
    const fm = wrapper.findComponent(FileManager)
    await fm.findAll('.node-label').find(n => n.text() === 'README.md').trigger('click')
    expect(fm.findAll('.editor-tab')).toHaveLength(1)

    // 从树中删除 README.md 所在的 Documents 文件夹(watch props.files 联动)
    const dropdown = fm.findAllComponents({ name: 'ElDropdown' })[0]
    await dropdown.vm.$emit('command', 'delete')
    await flushAsync()

    expect(fm.findAll('.editor-tab')).toHaveLength(0)
    expect(fm.find('.empty-editor').exists()).toBe(true)
  })

  test('新增文件夹:输入名称后落库并刷新树', async () => {
    const wrapper = await mountPage()
    const fm = wrapper.findComponent(FileManager)
    // 按文案选按钮,不受按钮顺序影响
    const addFolderBtn = fm.findAll('.tree-footer button').find(b => b.text() === '新增文件夹')
    await addFolderBtn.trigger('click')
    await flushAsync()

    expect(ElMessageBox.prompt).toHaveBeenCalled()
    expect(ElMessage.success).toHaveBeenCalledWith('文件夹创建成功')
    expect(nodeLabels(wrapper)).toContain('新名称')
    const ws = storage.__peek('workspaces').find(w => w.id === 1)
    expect(ws.files.some(f => f.name === '新名称' && f.type === 'folder')).toBe(true)
  })

  test('新建文件:输入名称后落库并提示', async () => {
    const wrapper = await mountPage()
    const fm = wrapper.findComponent(FileManager)
    const addFileBtn = fm.findAll('.tree-footer button').find(b => b.text() === '新建文件')
    await addFileBtn.trigger('click')
    await flushAsync()

    expect(ElMessageBox.prompt).toHaveBeenCalled()
    expect(ElMessage.success).toHaveBeenCalledWith('文件创建成功')
    const ws = storage.__peek('workspaces').find(w => w.id === 1)
    expect(ws.files.some(f => f.name === '新名称' && f.type === 'file')).toBe(true)
  })

  test('新建文件:纯空格名称不创建', async () => {
    ElMessageBox.prompt.mockResolvedValueOnce({ value: '   ', action: 'confirm' })
    const wrapper = await mountPage()
    const fm = wrapper.findComponent(FileManager)
    await fm.findAll('.tree-footer button').find(b => b.text() === '新建文件').trigger('click')
    await flushAsync()

    expect(ElMessage.success).not.toHaveBeenCalledWith('文件创建成功')
    const ws = storage.__peek('workspaces').find(w => w.id === 1)
    expect(ws.files.every(f => f.name !== '')).toBe(true)
  })

  test('重命名节点:确认后更新名称', async () => {
    const wrapper = await mountPage()
    const fm = wrapper.findComponent(FileManager)
    const dropdown = fm.findAllComponents({ name: 'ElDropdown' })[0]
    await dropdown.vm.$emit('command', 'rename')
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('重命名成功')
    expect(nodeLabels(wrapper)).toContain('新名称')
    expect(nodeLabels(wrapper)).not.toContain('Documents')
  })

  test('删除节点:确认后从树中移除', async () => {
    const wrapper = await mountPage()
    const fm = wrapper.findComponent(FileManager)
    const dropdown = fm.findAllComponents({ name: 'ElDropdown' })[0]
    await dropdown.vm.$emit('command', 'delete')
    await flushAsync()

    expect(ElMessageBox.confirm).toHaveBeenCalled()
    expect(ElMessage.success).toHaveBeenCalledWith('删除成功')
    expect(nodeLabels(wrapper)).toEqual(['Source', 'main.js', 'utils.js'])
    const ws = storage.__peek('workspaces').find(w => w.id === 1)
    expect(ws.files.some(f => f.name === 'Documents')).toBe(false)
  })

  test('删除节点:取消时树不变', async () => {
    ElMessageBox.confirm.mockRejectedValueOnce(new Error('cancel'))
    const wrapper = await mountPage()
    const fm = wrapper.findComponent(FileManager)
    const dropdown = fm.findAllComponents({ name: 'ElDropdown' })[0]
    await dropdown.vm.$emit('command', 'delete')
    await flushAsync()

    expect(nodeLabels(wrapper)).toContain('Documents')
    expect(ElMessage.success).not.toHaveBeenCalledWith('删除成功')
  })
})

describe('WorkspacePage 智能体团队面板', () => {
  test('点击侧边栏展开群聊面板', async () => {
    const wrapper = await mountPage()
    await wrapper.find('.agent-team-sidebar').trigger('click')

    expect(wrapper.findComponent(AgentTeamChat).exists()).toBe(true)
    expect(wrapper.find('.agent-team-sidebar').exists()).toBe(false)
  })

  test('群聊面板最小化后回到侧边栏', async () => {
    const wrapper = await mountPage()
    await wrapper.find('.agent-team-sidebar').trigger('click')
    // AgentTeamChat 在本文件是 stub;最小化按钮的真实点击在 AgentTeamChat.test.js 覆盖
    await wrapper.findComponent(AgentTeamChat).vm.$emit('minimize')
    await flushAsync()

    expect(wrapper.findComponent(AgentTeamChat).exists()).toBe(false)
    expect(wrapper.find('.agent-team-sidebar').exists()).toBe(true)
  })
})

  test('访问不存在的工作空间:报错并跳回列表(不伪造工作区)', async () => {
    routeParams.id = '9999'
    await mountPage()

    expect(ElMessage.error).toHaveBeenCalledWith('工作空间不存在或已被删除')
    expect(mockReplace).toHaveBeenCalledWith({ name: 'Workspace' })
  })

describe('WorkspacePage 空间设置', () => {
  test('打开设置对话框并确认后更新工作区', async () => {
    const wrapper = await mountPage()
    await wrapper.find('.topbar-right button').trigger('click')
    await flushAsync()

    expect(wrapper.find('.el-dialog__title').text()).toBe('编辑工作区')

    wrapper.findComponent(WorkspaceConfigDialog).vm.$emit('confirm', {
      name: '改名空间', description: '新描述', selectedFileSets: [], selectedDatasources: [], selectedAgents: []
    })
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('空间设置已更新')
    const ws = storage.__peek('workspaces').find(w => w.id === 1)
    expect(ws.name).toBe('改名空间')
    expect(ws.description).toBe('新描述')
    // 顶栏立即显示新名(currentWorkspace 已回写)
    expect(wrapper.find('.workspace-name-display').text()).toContain('改名空间')
  })
})
