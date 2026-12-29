import { describe, test, expect, beforeEach, vi } from 'vitest'
import { mountView, flushAsync } from '../helpers/mountApp.js'

const { mockPush } = vi.hoisted(() => ({ mockPush: vi.fn() }))

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useRoute: () => ({ params: { id: '1' } })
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
const { default: WorkspaceHomePage } = await import('@/views/Workspace/WorkspaceHomePage.vue')
const { default: WorkspaceConfigDialog } = await import('@/views/Workspace/WorkspaceConfigDialog.vue')

beforeEach(async () => {
  await storage.__seed()
  vi.clearAllMocks()
})

async function mountPage() {
  const wrapper = mountView(WorkspaceHomePage)
  await flushAsync()
  return wrapper
}

/** 真实工作空间卡片(不含「创建新空间」卡片) */
function realCards(wrapper) {
  return wrapper.findAll('.workspace-card:not(.create-card)')
}

describe('WorkspaceHomePage 加载与展示', () => {
  test('挂载后加载分类列表并默认选中第一个分类', async () => {
    const wrapper = await mountPage()

    const items = wrapper.findAll('.category-item')
    expect(items).toHaveLength(3)
    expect(items[0].text()).toContain('个人项目')
    expect(items[0].classes()).toContain('active')

    // 第一个分类下只有 2 个工作空间
    expect(wrapper.find('.grid-title h2').text()).toBe('个人项目')
    expect(wrapper.find('.workspace-total').text()).toBe('共 2 个工作空间')
    const cards = realCards(wrapper)
    expect(cards).toHaveLength(2)
    expect(cards[0].find('.card-title').text()).toBe('私域项目')
    expect(cards[1].find('.card-title').text()).toBe('醒客智能体')
  })

  test('分类项展示该分类下的工作空间数量', async () => {
    const wrapper = await mountPage()
    const counts = wrapper.findAll('.category-item .category-count').map(c => c.text())
    expect(counts).toEqual(['2', '2', '1'])
  })

  test('卡片状态标签按 status 渲染不同文案', async () => {
    const wrapper = await mountPage()
    // 切到「归档」分类看已归档状态
    await wrapper.findAll('.category-item')[2].trigger('click')
    const tag = wrapper.find('.workspace-card:not(.create-card) .el-tag')
    expect(tag.text()).toBe('已归档')
  })

  test('点击分类切换筛选右侧卡片', async () => {
    const wrapper = await mountPage()
    await wrapper.findAll('.category-item')[1].trigger('click')

    expect(wrapper.findAll('.category-item')[1].classes()).toContain('active')
    expect(wrapper.find('.grid-title h2').text()).toBe('团队协作')
    const names = realCards(wrapper).map(c => c.find('.card-title').text())
    expect(names).toEqual(['数据分析平台', 'API 文档管理'])
  })

  test('搜索关键词按名称/描述过滤卡片', async () => {
    const wrapper = await mountPage()
    await wrapper.find('input[placeholder="搜索空间..."]').setValue('醒客')

    const cards = realCards(wrapper)
    expect(cards).toHaveLength(1)
    expect(cards[0].find('.card-title').text()).toBe('醒客智能体')
  })

  test('搜索无结果时展示空状态', async () => {
    const wrapper = await mountPage()
    await wrapper.find('input[placeholder="搜索空间..."]').setValue('不存在的空间')

    expect(wrapper.find('.empty-state').exists()).toBe(true)
    expect(wrapper.find('.empty-state h3').text()).toBe('暂无工作空间')
    expect(wrapper.find('.create-card').exists()).toBe(false)
  })
})

describe('WorkspaceHomePage 分类操作', () => {
  test('新增分类:输入名称后落库并提示', async () => {
    const wrapper = await mountPage()
    const addBtn = wrapper.findAll('.sidebar-footer button')[0]
    await addBtn.trigger('click')
    await flushAsync()

    expect(ElMessageBox.prompt).toHaveBeenCalled()
    expect(ElMessage.success).toHaveBeenCalledWith('分类已创建')
    expect(wrapper.findAll('.category-item')).toHaveLength(4)
    expect(storage.__peek('workspaceCategories').map(c => c.name)).toContain('新名称')
  })

  test('新增分类:取消输入时不创建', async () => {
    ElMessageBox.prompt.mockRejectedValueOnce(new Error('cancel'))
    const wrapper = await mountPage()
    await wrapper.findAll('.sidebar-footer button')[0].trigger('click')
    await flushAsync()

    expect(wrapper.findAll('.category-item')).toHaveLength(3)
    expect(ElMessage.success).not.toHaveBeenCalledWith('分类已创建')
  })

  test('重命名分类:确认后更新名称', async () => {
    const wrapper = await mountPage()
    const dropdown = wrapper.findAll('.category-item')[0].findComponent({ name: 'ElDropdown' })
    await dropdown.vm.$emit('command', 'rename')
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('分类已重命名')
    expect(storage.__peek('workspaceCategories')[0].name).toBe('新名称')
    expect(wrapper.findAll('.category-item')[0].text()).toContain('新名称')
  })

  test('删除分类:确认后删除且其下空间变为未分类', async () => {
    const wrapper = await mountPage()
    const dropdown = wrapper.findAll('.category-item')[0].findComponent({ name: 'ElDropdown' })
    await dropdown.vm.$emit('command', 'delete')
    await flushAsync()

    // 确认框文案包含该分类下的空间数量
    expect(ElMessageBox.confirm).toHaveBeenCalledWith(
      expect.stringContaining('2 个工作空间'),
      '删除分类',
      expect.anything()
    )
    expect(ElMessage.success).toHaveBeenCalledWith('分类已删除')
    expect(storage.__peek('workspaceCategories')).toHaveLength(2)
    // 原分类 1 的两个空间变为未分类
    const uncategorized = storage.__peek('workspaces').filter(ws => ws.categoryId === null)
    expect(uncategorized).toHaveLength(2)
    // 删除的是当前激活分类 → 重新加载后落到剩余第一个分类
    expect(wrapper.find('.grid-title h2').text()).toBe('团队协作')
    expect(realCards(wrapper)).toHaveLength(2)
  })

  test('删除分类:取消时列表不变', async () => {
    ElMessageBox.confirm.mockRejectedValueOnce(new Error('cancel'))
    const wrapper = await mountPage()
    const dropdown = wrapper.findAll('.category-item')[0].findComponent({ name: 'ElDropdown' })
    await dropdown.vm.$emit('command', 'delete')
    await flushAsync()

    expect(wrapper.findAll('.category-item')).toHaveLength(3)
    expect(ElMessage.success).not.toHaveBeenCalledWith('分类已删除')
  })
})

describe('WorkspaceHomePage 工作空间操作', () => {
  test('点击卡片跳转到工作空间详情页', async () => {
    const wrapper = await mountPage()
    await realCards(wrapper)[0].trigger('click')

    expect(mockPush).toHaveBeenCalledWith({ name: 'WorkspaceDetail', params: { id: 1 } })
  })

  test('复制工作空间:生成副本卡片并提示', async () => {
    const wrapper = await mountPage()
    const dropdown = realCards(wrapper)[0].findComponent({ name: 'ElDropdown' })
    await dropdown.vm.$emit('command', 'duplicate')
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('工作空间已复制')
    const names = realCards(wrapper).map(c => c.find('.card-title').text())
    expect(names).toContain('私域项目 (副本)')
  })

  test('删除工作空间:确认后移除卡片', async () => {
    const wrapper = await mountPage()
    const dropdown = realCards(wrapper)[0].findComponent({ name: 'ElDropdown' })
    await dropdown.vm.$emit('command', 'delete')
    await flushAsync()

    expect(ElMessageBox.confirm).toHaveBeenCalled()
    expect(ElMessage.success).toHaveBeenCalledWith('工作空间已删除')
    expect(realCards(wrapper)).toHaveLength(1)
    expect(storage.__peek('workspaces')).toHaveLength(4)
  })

  test('删除工作空间:取消时卡片不变', async () => {
    ElMessageBox.confirm.mockRejectedValueOnce(new Error('cancel'))
    const wrapper = await mountPage()
    const dropdown = realCards(wrapper)[0].findComponent({ name: 'ElDropdown' })
    await dropdown.vm.$emit('command', 'delete')
    await flushAsync()

    expect(realCards(wrapper)).toHaveLength(2)
    expect(ElMessage.success).not.toHaveBeenCalledWith('工作空间已删除')
  })

  test('创建新空间:对话框确认后新增卡片', async () => {
    const wrapper = await mountPage()
    await wrapper.find('.create-card').trigger('click')
    await flushAsync()

    // 对话框以「创建工作区」模式打开
    expect(wrapper.find('.el-dialog__title').text()).toBe('创建工作区')

    wrapper.findComponent(WorkspaceConfigDialog).vm.$emit('confirm', {
      name: '新空间', description: '描述', selectedFileSets: [], selectedDatasources: [], selectedAgents: []
    })
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('工作空间已创建')
    const names = realCards(wrapper).map(c => c.find('.card-title').text())
    expect(names).toContain('新空间')
    // 新空间归属当前分类
    const created = storage.__peek('workspaces').find(ws => ws.name === '新空间')
    expect(created.categoryId).toBe(1)
  })

  test('编辑工作空间:对话框确认后更新名称', async () => {
    const wrapper = await mountPage()
    const dropdown = realCards(wrapper)[0].findComponent({ name: 'ElDropdown' })
    await dropdown.vm.$emit('command', 'edit')
    await flushAsync()

    expect(wrapper.find('.el-dialog__title').text()).toBe('编辑工作区')

    // 弹窗带全量字段确认:三个选择字段也必须持久化(此前被静默丢弃)
    wrapper.findComponent(WorkspaceConfigDialog).vm.$emit('confirm', {
      name: '改名后的空间',
      description: '',
      selectedFileSets: ['file-1'],
      selectedDatasources: ['ds-2'],
      selectedAgents: ['agent-003']
    })
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('工作空间已更新')
    const ws = storage.__peek('workspaces')[0]
    expect(ws.name).toBe('改名后的空间')
    expect(ws.selectedFileSets).toEqual(['file-1'])
    expect(ws.selectedDatasources).toEqual(['ds-2'])
    expect(ws.selectedAgents).toEqual(['agent-003'])
  })
})
