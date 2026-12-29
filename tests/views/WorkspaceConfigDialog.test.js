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
const { default: WorkspaceConfigDialog } = await import('@/views/Workspace/WorkspaceConfigDialog.vue')
const { default: FileSetTab } = await import('@/views/Workspace/ConfigTabs/FileSetTab.vue')
const { default: DatasourceTab } = await import('@/views/Workspace/ConfigTabs/DatasourceTab.vue')
const { default: AgentTab } = await import('@/views/Workspace/ConfigTabs/AgentTab.vue')

beforeEach(async () => {
  await storage.__seed()
  vi.clearAllMocks()
})

/** 以关闭状态挂载再打开,触发全局资源加载 */
async function mountDialog(props = {}) {
  const wrapper = mountView(WorkspaceConfigDialog, {
    props: { modelValue: false, editing: false, value: null, ...props }
  })
  await wrapper.setProps({ modelValue: true })
  await flushAsync()
  return wrapper
}

const nameInput = (wrapper) => wrapper.find('input[placeholder="请输入工作组名称"]')
const cancelBtn = (wrapper) => wrapper.findAll('.footer-actions button')[0]
const confirmBtn = (wrapper) => wrapper.findAll('.footer-actions button')[1]

describe('WorkspaceConfigDialog 渲染', () => {
  test('创建模式标题为「创建工作区」', async () => {
    const wrapper = await mountDialog()
    expect(wrapper.find('.el-dialog__title').text()).toBe('创建工作区')
  })

  test('编辑模式标题为「编辑工作区」并回填表单', async () => {
    const wrapper = await mountDialog({
      editing: true,
      value: {
        id: 1, name: '已有空间', description: '旧描述',
        selectedFileSets: [], selectedDatasources: [], selectedAgents: []
      }
    })

    expect(wrapper.find('.el-dialog__title').text()).toBe('编辑工作区')
    expect(nameInput(wrapper).element.value).toBe('已有空间')
    expect(wrapper.find('textarea').element.value).toBe('旧描述')
  })

  test('打开时加载全局文件集/智能体资源', async () => {
    const wrapper = await mountDialog()

    // 文件集 Tab:左侧全局文件表格渲染 5 条种子文件
    const fileTables = wrapper.findComponent(FileSetTab).findAllComponents({ name: 'ElTable' })
    expect(fileTables[0].findAll('.el-table__row')).toHaveLength(5)

    // 智能体 Tab:备选列表渲染 5 个种子智能体
    expect(wrapper.findComponent(AgentTab).findAll('.available-list .agent-row')).toHaveLength(5)
  })
})

describe('WorkspaceConfigDialog 确认与取消', () => {
  test('名称为空时确认被拒绝并告警', async () => {
    const wrapper = await mountDialog()
    await confirmBtn(wrapper).trigger('click')

    expect(ElMessage.warning).toHaveBeenCalledWith('请输入工作区名称')
    expect(wrapper.emitted('confirm')).toBeUndefined()
  })

  test('填写名称后确认,抛出 confirm 与表单数据;弹窗不自行关闭(由父组件落库成功后关闭)', async () => {
    const wrapper = await mountDialog()
    await nameInput(wrapper).setValue('新工作区')
    await wrapper.find('textarea').setValue('一些描述')
    await confirmBtn(wrapper).trigger('click')

    expect(wrapper.emitted('confirm')).toHaveLength(1)
    expect(wrapper.emitted('confirm')[0][0]).toMatchObject({
      name: '新工作区',
      description: '一些描述'
    })
    // 关闭权责在父组件:弹窗不再自己 emit update:modelValue=false
    expect(wrapper.emitted('update:modelValue') ?? []).not.toContainEqual([false])
  })

  test('取消按钮抛出 cancel 并关闭', async () => {
    const wrapper = await mountDialog()
    await cancelBtn(wrapper).trigger('click')

    expect(wrapper.emitted('cancel')).toHaveLength(1)
    expect(wrapper.emitted('update:modelValue').at(-1)).toEqual([false])
  })
})

describe('WorkspaceConfigDialog 文件集 Tab', () => {
  const fileRow = { id: 'file-1', name: 'project-doc.pdf', type: 'PDF', size: '2.5MB', path: '/uploads/docs/project-doc.pdf' }

  test('选中全局文件添加到工作区', async () => {
    const wrapper = await mountDialog()
    const tab = wrapper.findComponent(FileSetTab)
    const tables = tab.findAllComponents({ name: 'ElTable' })

    // 左表选中一行 → 添加按钮可用 → 点击添加
    await tables[0].vm.$emit('selection-change', [fileRow])
    const addBtn = tab.findAll('button').find(b => b.text().includes('添加到工作区'))
    expect(addBtn.attributes('disabled')).toBeUndefined()
    await addBtn.trigger('click')
    await flushAsync()

    // 右侧工作区文件计数 +1,左侧列表排除已选
    expect(tab.find('.selected-count').text()).toBe('1 个')
    expect(tab.findAllComponents({ name: 'ElTable' })[0].findAll('.el-table__row')).toHaveLength(4)
  })

  test('从工作区移除已选文件', async () => {
    const wrapper = await mountDialog()
    const tab = wrapper.findComponent(FileSetTab)

    await tab.findAllComponents({ name: 'ElTable' })[0].vm.$emit('selection-change', [fileRow])
    await tab.findAll('button').find(b => b.text().includes('添加到工作区')).trigger('click')
    await flushAsync()
    expect(tab.find('.selected-count').text()).toBe('1 个')

    // 右表选中后移除
    await tab.findAllComponents({ name: 'ElTable' })[1].vm.$emit('selection-change', [fileRow])
    await tab.findAll('button').find(b => b.text().includes('从工作区移除')).trigger('click')
    await flushAsync()

    expect(tab.find('.selected-count').text()).toBe('0 个')
  })

  test('添加的文件集随确认一并提交', async () => {
    const wrapper = await mountDialog()
    const tab = wrapper.findComponent(FileSetTab)
    await tab.findAllComponents({ name: 'ElTable' })[0].vm.$emit('selection-change', [fileRow])
    await tab.findAll('button').find(b => b.text().includes('添加到工作区')).trigger('click')
    await flushAsync()

    await nameInput(wrapper).setValue('带文件的空间')
    await confirmBtn(wrapper).trigger('click')

    const payload = wrapper.emitted('confirm')[0][0]
    expect(payload.selectedFileSets).toHaveLength(1)
    expect(payload.selectedFileSets[0].name).toBe('project-doc.pdf')
  })
})

describe('WorkspaceConfigDialog 数据源 Tab', () => {
  const dsRow = { id: 1, name: '用户数据库', type: 'mysql', status: 'tested' }

  test('选中数据源添加到工作区,左表同步排除', async () => {
    const wrapper = await mountDialog()
    const tab = wrapper.findComponent(DatasourceTab)
    const tables = tab.findAllComponents({ name: 'ElTable' })
    const leftCountBefore = tables[0].findAll('.el-table__row').length

    await tables[0].vm.$emit('selection-change', [dsRow])
    await tab.findAll('button').find(b => b.text().includes('添加到工作区')).trigger('click')
    await flushAsync()

    expect(tab.find('.selected-count').text()).toBe('1 个')
    expect(tables[1].findAll('.el-table__row')).toHaveLength(1)
    // 添加后左表必须排除该项(此前裸数组快照导致排除失效)
    expect(tables[0].findAll('.el-table__row').length).toBe(leftCountBefore - 1)
  })

  test('状态枚举与数据层对齐:tested 显示已测试', async () => {
    const wrapper = await mountDialog()
    const tab = wrapper.findComponent(DatasourceTab)
    // 数据层用 tested/untested/failed,判断必须是 tested(此前用 connected 恒显示未测试)
    expect(tab.text()).toContain('已测试')
  })

  test('从工作区移除数据源', async () => {
    const wrapper = await mountDialog()
    const tab = wrapper.findComponent(DatasourceTab)

    await tab.findAllComponents({ name: 'ElTable' })[0].vm.$emit('selection-change', [dsRow])
    await tab.findAll('button').find(b => b.text().includes('添加到工作区')).trigger('click')
    await flushAsync()
    expect(tab.find('.selected-count').text()).toBe('1 个')

    await tab.findAllComponents({ name: 'ElTable' })[1].vm.$emit('selection-change', [dsRow])
    await tab.findAll('button').find(b => b.text().includes('从工作区移除')).trigger('click')
    await flushAsync()

    expect(tab.find('.selected-count').text()).toBe('0 个')
  })
})

describe('WorkspaceConfigDialog 智能体 Tab', () => {
  test('勾选备选智能体并添加到已选', async () => {
    const wrapper = await mountDialog()
    const tab = wrapper.findComponent(AgentTab)

    // 勾选第一个备选智能体
    await tab.find('.available-list .agent-row input[type="checkbox"]').setValue(true)
    const addBtn = tab.findAll('.agent-transfer-buttons button')[0]
    expect(addBtn.attributes('disabled')).toBeUndefined()
    await addBtn.trigger('click')
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('已添加 1 个智能体')
    // 已选列表 1 个,备选列表剩 4 个
    expect(tab.findAll('.selected-list .agent-row')).toHaveLength(1)
    expect(tab.findAll('.available-list .agent-row')).toHaveLength(4)
  })

  test('从已选列表移除智能体', async () => {
    const wrapper = await mountDialog()
    const tab = wrapper.findComponent(AgentTab)

    await tab.find('.available-list .agent-row input[type="checkbox"]').setValue(true)
    await tab.findAll('.agent-transfer-buttons button')[0].trigger('click')
    await flushAsync()
    expect(tab.findAll('.selected-list .agent-row')).toHaveLength(1)

    await tab.find('.selected-list .agent-row input[type="checkbox"]').setValue(true)
    await tab.findAll('.agent-transfer-buttons button')[1].trigger('click')
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('已移除 1 个智能体')
    expect(tab.findAll('.selected-list .agent-row')).toHaveLength(0)
    expect(tab.findAll('.available-list .agent-row')).toHaveLength(5)
  })

  test('已选智能体随确认一并提交', async () => {
    const wrapper = await mountDialog()
    const tab = wrapper.findComponent(AgentTab)

    await tab.find('.available-list .agent-row input[type="checkbox"]').setValue(true)
    await tab.findAll('.agent-transfer-buttons button')[0].trigger('click')
    await flushAsync()

    await nameInput(wrapper).setValue('带智能体的空间')
    await confirmBtn(wrapper).trigger('click')

    const payload = wrapper.emitted('confirm')[0][0]
    expect(payload.selectedAgents).toHaveLength(1)
    expect(payload.selectedAgents[0].name).toBe('编程助手')
  })
})
