import { describe, test, expect, beforeEach, vi } from 'vitest'
import { mountView, flushAsync } from '../helpers/mountApp.js'

vi.mock('element-plus', async (importOriginal) => {
  const actual = await importOriginal()
  const { createMessageStubs } = await import('../helpers/messageStubs.js')
  return { ...actual, ...createMessageStubs() }
})

const { ElMessage, ElSelect } = await import('element-plus')
const { default: AgentTab } = await import('@/views/Workspace/ConfigTabs/AgentTab.vue')

beforeEach(() => {
  vi.clearAllMocks()
  document.body.replaceChildren()
})

const AGENTS = () => [
  { id: 'a1', name: '编程助手', category: '研发', description: '写代码', tools: ['代码生成', '错误检查'], systemPrompt: '你是程序员', type: '', version: '', createTime: '' },
  { id: 'a2', name: '数据分析师', category: '数据', description: '做分析', tools: [] },
  { id: 'a3', name: '文档编写员', category: '研发', description: '写文档' },
  { id: 'a4', name: '项目经理', category: '管理', description: '管项目' }
]

const mountTab = (selectedIds = ['a2']) =>
  mountView(AgentTab, {
    props: {
      selectedAgentList: AGENTS().filter(a => selectedIds.includes(a.id)),
      globalAgents: AGENTS(),
      showTransferButtons: true
    }
  })

const leftRows = (w) => w.findAll('.available-list .agent-row')
const rightRows = (w) => w.findAll('.selected-list .agent-row')

describe('AgentTab 双栏渲染与过滤', () => {
  test('左侧排除已选,右侧显示已选计数', () => {
    const wrapper = mountTab()
    expect(leftRows(wrapper)).toHaveLength(3) // 4 - 已选 a2
    expect(rightRows(wrapper)).toHaveLength(1)
    expect(wrapper.find('.selected-count').text()).toBe('1 个')
  })

  test('按分类过滤', async () => {
    const wrapper = mountTab()
    const select = wrapper.findComponent(ElSelect)
    await select.vm.$emit('update:modelValue', '研发')
    await select.vm.$emit('change', '研发')
    await flushAsync()

    const names = leftRows(wrapper).map(r => r.find('.agent-name').text())
    expect(names).toEqual(['编程助手', '文档编写员'])
  })

  test('关键字搜索命中名称/分类/描述', async () => {
    const wrapper = mountTab()
    await wrapper.find('input[placeholder="搜索智能体"]').setValue('管项目')
    expect(leftRows(wrapper)).toHaveLength(1)
    expect(leftRows(wrapper)[0].find('.agent-name').text()).toBe('项目经理')
  })
})

describe('AgentTab 穿梭操作', () => {
  test('未勾选时添加/移除按钮禁用', () => {
    const wrapper = mountTab()
    const [addBtn, removeBtn] = wrapper.findAll('.agent-transfer-buttons button')
    expect(addBtn.attributes('disabled')).toBeDefined()
    expect(removeBtn.attributes('disabled')).toBeDefined()
  })

  test('勾选左侧后添加:emit 新列表并提示,选择状态清空', async () => {
    const wrapper = mountTab()
    await leftRows(wrapper)[0].find('input[type="checkbox"]').setValue(true)
    await flushAsync()

    await wrapper.findAll('.agent-transfer-buttons button')[0].trigger('click')
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('已添加 1 个智能体')
    const emitted = wrapper.emitted('update:selectedAgentList')
    expect(emitted.at(-1)[0].map(a => a.id)).toEqual(['a2', 'a1'])
    // 全选状态复位
    const selectAll = wrapper.findAll('.list-header input[type="checkbox"]')[0]
    expect(selectAll.element.checked).toBe(false)
  })

  test('勾选右侧后移除:emit 新列表并提示', async () => {
    const wrapper = mountTab(['a1', 'a2'])
    await rightRows(wrapper)[0].find('input[type="checkbox"]').setValue(true)
    await flushAsync()

    await wrapper.findAll('.agent-transfer-buttons button')[1].trigger('click')
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('已移除 1 个智能体')
    const emitted = wrapper.emitted('update:selectedAgentList')
    expect(emitted.at(-1)[0].map(a => a.id)).toEqual(['a2'])
  })

  test('左侧全选/取消全选', async () => {
    const wrapper = mountTab()
    const selectAll = wrapper.findAll('.list-header input[type="checkbox"]')[0]

    await selectAll.setValue(true)
    await flushAsync()
    // 全选后添加按钮可用
    expect(wrapper.findAll('.agent-transfer-buttons button')[0].attributes('disabled')).toBeUndefined()

    await selectAll.setValue(false)
    await flushAsync()
    expect(wrapper.findAll('.agent-transfer-buttons button')[0].attributes('disabled')).toBeDefined()
  })

  test('右侧全选后移除全部', async () => {
    const wrapper = mountTab(['a1', 'a2'])
    const selectAllRight = wrapper.findAll('.list-header input[type="checkbox"]')[1]
    await selectAllRight.setValue(true)
    await flushAsync()
    await wrapper.findAll('.agent-transfer-buttons button')[1].trigger('click')
    await flushAsync()

    expect(wrapper.emitted('update:selectedAgentList').at(-1)[0]).toEqual([])
    expect(ElMessage.success).toHaveBeenCalledWith('已移除 2 个智能体')
  })

  test('selectedAgentList 外部变化时清空选择状态', async () => {
    const wrapper = mountTab()
    await leftRows(wrapper)[0].find('input[type="checkbox"]').setValue(true)
    await flushAsync()

    await wrapper.setProps({ selectedAgentList: [] })
    await flushAsync()
    expect(wrapper.findAll('.agent-transfer-buttons button')[0].attributes('disabled')).toBeDefined()
  })
})

describe('AgentTab 详情对话框', () => {
  test('打开详情:基本信息/MCP工具/配置信息', async () => {
    const wrapper = mountTab()
    await leftRows(wrapper)[0].find('button').trigger('click')
    await flushAsync()

    // 对话框 append-to-body
    const body = document.body.innerHTML
    expect(body).toContain('编程助手 - 详情')
    expect(body).toContain('写代码')
    expect(body).toContain('通用助手') // type 缺省回退

    // MCP 工具 tab
    const tabs = document.body.querySelectorAll('.el-tabs__item')
    tabs[1].click()
    await flushAsync()
    expect(document.body.innerHTML).toContain('代码生成')

    // 配置信息 tab
    document.body.querySelectorAll('.el-tabs__item')[2].click()
    await flushAsync()
    expect(document.body.innerHTML).toContain('你是程序员')
  })

  test('无工具的智能体显示空态', async () => {
    const wrapper = mountTab()
    // a3 无 tools 字段
    await leftRows(wrapper).find(r => r.text().includes('文档编写员')).find('button').trigger('click')
    await flushAsync()
    document.body.querySelectorAll('.el-tabs__item')[1].click()
    await flushAsync()
    expect(document.body.innerHTML).toContain('暂无MCP工具')
  })

  test('编辑配置:提示并关闭对话框', async () => {
    const wrapper = mountTab()
    await leftRows(wrapper)[0].find('button').trigger('click')
    await flushAsync()

    const footerBtns = document.body.querySelectorAll('.el-dialog__footer button')
    footerBtns[footerBtns.length - 1].click()
    await flushAsync()

    expect(ElMessage.info).toHaveBeenCalledWith('跳转到智能体配置页面...')
    expect(wrapper.findComponent({ name: 'ElDialog' }).props('modelValue')).toBe(false)
  })
})
