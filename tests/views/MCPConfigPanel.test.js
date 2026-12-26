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
const { ElMessage } = await import('element-plus')
const { default: MCPConfigPanel } = await import('@/views/AgentConfig/MCPConfigPanel.vue')

beforeEach(async () => {
  await storage.__seed()
  vi.clearAllMocks()
})

/** 种子 agent-003 绑定了服务 5、6 */
async function mountPanel() {
  const agent = storage.__peek('agents').find(a => a.id === 'agent-003')
  const wrapper = mountView(MCPConfigPanel, { props: { agent } })
  await flushAsync()
  return wrapper
}

const wraps = (w) => w.findAll('.mcp-table-wrap')
const leftRows = (w) => wraps(w)[0].findAll('tbody tr')
const rightRows = (w) => wraps(w)[1].findAll('tbody tr')
const boundIds = () => storage.__peek('agents').find(a => a.id === 'agent-003').mcpServiceIds

describe('MCPConfigPanel 加载与展示', () => {
  test('挂载后左侧显示未绑定服务,右侧显示已绑定服务', async () => {
    const wrapper = await mountPanel()

    const left = leftRows(wrapper)
    expect(left).toHaveLength(4)
    expect(left[0].text()).toContain('FileProcessor')

    const right = rightRows(wrapper)
    expect(right).toHaveLength(2)
    expect(right[0].text()).toContain('TextParser')
    expect(right[1].text()).toContain('DatabaseConnector')
  })

  test('未勾选时添加/移除按钮禁用', async () => {
    const wrapper = await mountPanel()
    const [addBtn, removeBtn] = wrapper.findAll('.transfer-btn')
    expect(addBtn.attributes('disabled')).toBeDefined()
    expect(removeBtn.attributes('disabled')).toBeDefined()
  })

  test('agent 为 null 时左右列表分支按无绑定渲染', async () => {
    const wrapper = mountView(MCPConfigPanel, { props: { agent: null } })
    await flushAsync()

    expect(leftRows(wrapper)).toHaveLength(6)
    expect(rightRows(wrapper)).toHaveLength(0)
  })
})

describe('MCPConfigPanel 穿梭绑定', () => {
  // 注意:组件移动后 loadData 仍按旧 props.agent 过滤(列表 DOM 不变),
  // 绑定结果以落库为准,重新挂载后左右分布才刷新
  test('勾选左侧服务后添加,绑定结果落库', async () => {
    const wrapper = await mountPanel()
    await leftRows(wrapper)[0].find('input[type=checkbox]').setValue(true)
    await wrapper.findAll('.transfer-btn')[0].trigger('click')
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('已添加 1 个工具')
    expect(boundIds()).toEqual([5, 6, 1])
    wrapper.unmount()

    const remounted = await mountPanel()
    expect(leftRows(remounted)).toHaveLength(3)
    expect(rightRows(remounted)).toHaveLength(3)
  })

  test('勾选右侧服务后移除,解绑结果落库', async () => {
    const wrapper = await mountPanel()
    await rightRows(wrapper)[0].find('input[type=checkbox]').setValue(true)
    await wrapper.findAll('.transfer-btn')[1].trigger('click')
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('已移除 1 个工具')
    expect(boundIds()).toEqual([6])
    wrapper.unmount()

    const remounted = await mountPanel()
    expect(rightRows(remounted)).toHaveLength(1)
    expect(rightRows(remounted)[0].text()).toContain('DatabaseConnector')
  })

  test('表头全选后一次性添加全部未绑定服务', async () => {
    const wrapper = await mountPanel()
    // 左侧表头全选
    await wraps(wrapper)[0].find('thead input[type=checkbox]').trigger('change')

    const checked = leftRows(wrapper).map(r => r.find('input').element.checked)
    expect(checked).toEqual([true, true, true, true])

    await wrapper.findAll('.transfer-btn')[0].trigger('click')
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('已添加 4 个工具')
    expect(boundIds()).toEqual([5, 6, 1, 2, 3, 4])
    wrapper.unmount()

    const remounted = await mountPanel()
    expect(leftRows(remounted)).toHaveLength(0)
    expect(rightRows(remounted)).toHaveLength(6)
  })

  test('右侧全部勾选后一次性移除全部已绑定服务', async () => {
    const wrapper = await mountPanel()
    for (const row of rightRows(wrapper)) {
      await row.find('input[type=checkbox]').setValue(true)
    }
    await wrapper.findAll('.transfer-btn')[1].trigger('click')
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('已移除 2 个工具')
    expect(boundIds()).toEqual([])
    wrapper.unmount()

    const remounted = await mountPanel()
    expect(rightRows(remounted)).toHaveLength(0)
    expect(leftRows(remounted)).toHaveLength(6)
  })
})

describe('MCPConfigPanel 详情对话框', () => {
  test('点击详情按钮打开对话框并展示服务信息', async () => {
    const wrapper = await mountPanel()
    await leftRows(wrapper)[0].find('.more-btn').trigger('click')
    await flushAsync()

    const dialog = wrapper.findComponent({ name: 'ElDialog' })
    expect(dialog.props('modelValue')).toBe(true)
    expect(dialog.props('title')).toBe('FileProcessor')
    // 未配 append-to-body,对话框内容渲染在组件树内
    expect(wrapper.text()).toContain('文件处理服务')
    expect(wrapper.text()).toContain('1.2.0')
    wrapper.unmount()
  })

  test('点击编辑提示开发中并关闭对话框', async () => {
    const wrapper = await mountPanel()
    await leftRows(wrapper)[0].find('.more-btn').trigger('click')
    await flushAsync()

    const footerBtns = wrapper.findAll('.el-dialog__footer button')
    await footerBtns[footerBtns.length - 1].trigger('click')
    await flushAsync()

    expect(ElMessage.info).toHaveBeenCalledWith('编辑功能开发中...')
    expect(wrapper.findComponent({ name: 'ElDialog' }).props('modelValue')).toBe(false)
    wrapper.unmount()
  })
})
