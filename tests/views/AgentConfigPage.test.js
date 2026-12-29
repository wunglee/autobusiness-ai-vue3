import { describe, test, expect, beforeEach, vi } from 'vitest'
import { mountView, flushAsync } from '../helpers/mountApp.js'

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
const { default: AgentConfigPage } = await import('@/views/AgentConfig/AgentConfigPage.vue')
const { default: AgentCategoryList } = await import('@/views/AgentConfig/AgentCategoryList.vue')
const { default: AgentList } = await import('@/views/AgentConfig/AgentList.vue')
const { default: MCPConfigPanel } = await import('@/views/AgentConfig/MCPConfigPanel.vue')

beforeEach(async () => {
  await storage.__seed()
  vi.clearAllMocks()
})

async function mountPage() {
  const wrapper = mountView(AgentConfigPage)
  await flushAsync()
  return wrapper
}

const categoryItems = (w) => w.findAll('.agent-category-list .list-item')
const agentItems = (w) => w.findAll('.agent-list .list-item')

describe('AgentConfigPage 加载与展示', () => {
  test('挂载后加载分类并默认选中第一个分类及其下智能体', async () => {
    const wrapper = await mountPage()

    const cats = categoryItems(wrapper)
    expect(cats).toHaveLength(5)
    expect(cats[0].text()).toContain('开发工具')
    expect(cats[0].classes()).toContain('selected')

    // 第一个分类下只有编程助手,且自动选中
    const agents = agentItems(wrapper)
    expect(agents).toHaveLength(1)
    expect(agents[0].text()).toContain('编程助手')
    expect(agents[0].classes()).toContain('selected')

    // 右侧描述表单回填选中智能体
    expect(wrapper.find('.form-input').element.value).toBe('编程助手')
  })

  test('点击分类切换并过滤智能体列表', async () => {
    const wrapper = await mountPage()

    await categoryItems(wrapper)[1].trigger('click')

    expect(categoryItems(wrapper)[1].classes()).toContain('selected')
    const agents = agentItems(wrapper)
    expect(agents).toHaveLength(1)
    expect(agents[0].text()).toContain('数据分析师')
    expect(wrapper.find('.form-input').element.value).toBe('数据分析师')
  })
})

describe('AgentConfigPage 分类增删改', () => {
  test('新增分类后落库并提示', async () => {
    const wrapper = await mountPage()
    await wrapper.findComponent(AgentCategoryList).vm.$emit('add')
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('分类已创建')
    expect(categoryItems(wrapper)).toHaveLength(6)
    expect(categoryItems(wrapper)[5].text()).toContain('新分类6')
    expect(storage.__peek('agentCategories')).toHaveLength(6)
  })

  test('重命名分类经 prompt 后落库', async () => {
    const wrapper = await mountPage()
    await wrapper
      .findComponent(AgentCategoryList)
      .findComponent({ name: 'ElDropdown' })
      .vm.$emit('command', 'rename')
    await flushAsync()

    expect(ElMessageBox.prompt).toHaveBeenCalled()
    expect(ElMessage.success).toHaveBeenCalledWith('分类重命名成功')
    const cats = storage.__peek('agentCategories')
    expect(cats.find(c => c.id === 1).name).toBe('新名称')
  })

  test('重命名为相同名称时不触发更新', async () => {
    ElMessageBox.prompt.mockResolvedValueOnce({ value: '开发工具', action: 'confirm' })
    const wrapper = await mountPage()
    await wrapper
      .findComponent(AgentCategoryList)
      .findComponent({ name: 'ElDropdown' })
      .vm.$emit('command', 'rename')
    await flushAsync()

    expect(ElMessage.success).not.toHaveBeenCalledWith('分类重命名成功')
    expect(storage.__peek('agentCategories').find(c => c.id === 1).name).toBe('开发工具')
  })

  test('确认删除分类后级联删除其下智能体', async () => {
    const wrapper = await mountPage()
    await wrapper
      .findComponent(AgentCategoryList)
      .findComponent({ name: 'ElDropdown' })
      .vm.$emit('command', 'delete')
    await flushAsync()

    expect(ElMessageBox.confirm).toHaveBeenCalled()
    expect(ElMessage.success).toHaveBeenCalledWith('分类已删除')
    expect(storage.__peek('agentCategories')).toHaveLength(4)
    // agent-001 属分类 1,被级联删除
    expect(storage.__peek('agents').find(a => a.id === 'agent-001')).toBeUndefined()
    // 选中态切换到新的第一个分类
    expect(categoryItems(wrapper)[0].text()).toContain('数据分析')
    expect(agentItems(wrapper)[0].text()).toContain('数据分析师')
  })

  test('取消删除分类时数据不变', async () => {
    ElMessageBox.confirm.mockRejectedValueOnce(new Error('cancel'))
    const wrapper = await mountPage()
    await wrapper
      .findComponent(AgentCategoryList)
      .findComponent({ name: 'ElDropdown' })
      .vm.$emit('command', 'delete')
    await flushAsync()

    expect(storage.__peek('agentCategories')).toHaveLength(5)
    expect(storage.__peek('agents')).toHaveLength(5)
    expect(ElMessage.success).not.toHaveBeenCalledWith('分类已删除')
  })
})

describe('AgentConfigPage 智能体增删改', () => {
  test('新增智能体到当前选中的分类', async () => {
    const wrapper = await mountPage()
    await wrapper.findComponent(AgentList).vm.$emit('add')
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('智能体已创建')
    const agents = agentItems(wrapper)
    expect(agents).toHaveLength(2)
    expect(agents[1].text()).toContain('新智能体6')
    const saved = storage.__peek('agents').find(a => a.name === '新智能体6')
    expect(saved.categoryId).toBe(1)
  })

  test('重命名智能体经 prompt 后落库', async () => {
    const wrapper = await mountPage()
    await wrapper
      .findComponent(AgentList)
      .findComponent({ name: 'ElDropdown' })
      .vm.$emit('command', 'rename')
    await flushAsync()

    expect(ElMessageBox.prompt).toHaveBeenCalled()
    expect(ElMessage.success).toHaveBeenCalledWith('智能体重命名成功')
    expect(storage.__peek('agents').find(a => a.id === 'agent-001').name).toBe('新名称')
  })

  test('删除分类下唯一智能体后显示空态提示', async () => {
    const wrapper = await mountPage()
    await wrapper
      .findComponent(AgentList)
      .findComponent({ name: 'ElDropdown' })
      .vm.$emit('command', 'delete')
    await flushAsync()

    expect(ElMessageBox.confirm).toHaveBeenCalled()
    expect(ElMessage.success).toHaveBeenCalledWith('智能体已删除')
    expect(storage.__peek('agents').find(a => a.id === 'agent-001')).toBeUndefined()
    // 无选中智能体时的条件渲染分支
    expect(agentItems(wrapper)).toHaveLength(0)
    expect(wrapper.find('.agent-config-empty').text()).toContain('请先选择一个智能体进行配置')
  })
})

describe('AgentConfigPage 描述保存与标签切换', () => {
  test('编辑描述表单点击保存后落库', async () => {
    const wrapper = await mountPage()
    await wrapper.find('.form-input').setValue('改名助手')
    await wrapper.find('.form-textarea').setValue('新的描述内容')
    await wrapper.find('.submit-btn').trigger('click')
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('配置已保存')
    const saved = storage.__peek('agents').find(a => a.id === 'agent-001')
    expect(saved.name).toBe('改名助手')
    expect(saved.message).toBe('新的描述内容')
    // 列表名称同步刷新
    expect(agentItems(wrapper)[0].text()).toContain('改名助手')
  })

  test('切换到 MCP 标签渲染 MCPConfigPanel', async () => {
    const wrapper = await mountPage()
    expect(wrapper.findComponent(MCPConfigPanel).exists()).toBe(false)

    const tabs = wrapper.findAll('.tab')
    await tabs[1].trigger('click')

    expect(tabs[1].classes()).toContain('active')
    expect(wrapper.findComponent(MCPConfigPanel).exists()).toBe(true)
  })

  test('MCP 标签页点保存不报假成功(提示实时保存)', async () => {
    const { agentApi } = await import('@/api')
    const spy = vi.spyOn(agentApi, 'update')
    const wrapper = await mountPage()
    await wrapper.findAll('.tab')[1].trigger('click')
    await flushAsync()

    // MCP 页 descPanel 已卸载,save 载荷为 null → 提示实时保存,不弹"配置已保存"
    await wrapper.find('.submit-btn').trigger('click')
    await flushAsync()

    expect(ElMessage.info).toHaveBeenCalledWith('MCP 绑定已实时保存')
    expect(ElMessage.success).not.toHaveBeenCalledWith('配置已保存')
    expect(spy).not.toHaveBeenCalled() // 绑定本就实时落库
    spy.mockRestore()
  })
})
