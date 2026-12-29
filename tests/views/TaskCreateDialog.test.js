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
const { taskTypeApi } = await import('@/api')
const { default: TaskCreateDialog } = await import('@/views/Workspace/TaskBoard/TaskCreateDialog.vue')

// el-dialog 默认 teleport 到 body,打桩为就地渲染;
// 注意不能用 stubs:{teleport:true} —— 会让 ElSelect 的浮层递归更新死循环
const ElDialogStub = {
  name: 'ElDialog',
  props: ['modelValue', 'title'],
  template: `<div v-if="modelValue" class="el-dialog-stub">
    <slot />
    <slot name="footer" />
  </div>`
}

function mountDialog(props = {}) {
  // mountView 始终含 ElementPlus 插件,只需传 stubs
  return mountView(TaskCreateDialog, {
    props: { modelValue: false, taskTypes: [], ...props },
    global: {
      stubs: { ElDialog: ElDialogStub }
    }
  })
}

/** 由关到开,触发 watch 里的表单重置与智能体名单加载 */
async function openDialog(wrapper) {
  await wrapper.setProps({ modelValue: true })
  await flushAsync()
}

function findOption(wrapper, label) {
  return wrapper
    .findAllComponents({ name: 'ElOption' })
    .find(o => o.props('label') === label)
}

beforeEach(async () => {
  await storage.__seed()
  vi.clearAllMocks()
})

describe('TaskCreateDialog 打开与选项', () => {
  test('打开后任务类型下拉展示 3 个种子类型', async () => {
    const taskTypes = await taskTypeApi.list()
    const wrapper = mountDialog({ taskTypes })
    await openDialog(wrapper)

    const labels = wrapper.findAllComponents({ name: 'ElOption' }).map(o => o.props('label'))
    expect(labels).toEqual(expect.arrayContaining(['需求任务', '设计任务', '开发任务']))
    // 标题输入框渲染
    expect(wrapper.find('input[placeholder="请输入任务标题"]').exists()).toBe(true)
  })

  test('负责人下拉来自 agentApi 的真实智能体名单', async () => {
    const wrapper = mountDialog()
    await openDialog(wrapper)

    const labels = wrapper.findAllComponents({ name: 'ElOption' }).map(o => o.props('label'))
    expect(labels).toEqual(expect.arrayContaining(['编程助手', '数据分析师', '文档编写员', '项目经理', '测试工程师']))
    expect(labels).not.toContain('张三')
  })

  test('传入 parentTask 时展示父任务信息条', async () => {
    const taskTypes = await taskTypeApi.list()
    const parentTask = storage.__peek('tasks').find(t => t.id === '1')
    const wrapper = mountDialog({ taskTypes, parentTask })
    await openDialog(wrapper)

    expect(wrapper.find('.parent-info').exists()).toBe(true)
    expect(wrapper.find('.parent-info').text()).toContain('父任务：用户管理系统')
  })

  test('不传 parentTask 时不展示父任务信息条', async () => {
    const taskTypes = await taskTypeApi.list()
    const wrapper = mountDialog({ taskTypes })
    await openDialog(wrapper)

    expect(wrapper.find('.parent-info').exists()).toBe(false)
  })
})

describe('TaskCreateDialog isTypeAllowed 分支', () => {
  test('父任务类型限制了 allowedChildTypes 时,范围外的类型被禁用', async () => {
    const taskTypes = await taskTypeApi.list()
    // 种子任务 1 是「需求任务」,allowedChildTypes=['1','2','3'] —— 范围外的"幽灵类型"被禁用
    taskTypes.push({ id: '9', name: '幽灵类型', icon: '👻', statuses: [], transitions: [], allowedChildTypes: [] })
    const parentTask = storage.__peek('tasks').find(t => t.id === '1')
    const wrapper = mountDialog({ taskTypes, parentTask })
    await openDialog(wrapper)

    expect(findOption(wrapper, '需求任务').props('disabled')).toBe(false)
    expect(findOption(wrapper, '设计任务').props('disabled')).toBe(false)
    expect(findOption(wrapper, '开发任务').props('disabled')).toBe(false)
    expect(findOption(wrapper, '幽灵类型').props('disabled')).toBe(true)
  })

  test('父任务类型的 allowedChildTypes 为空时不限制子类型', async () => {
    const taskTypes = await taskTypeApi.list()
    // 种子任务 3 是「设计任务」,allowedChildTypes=[]
    const parentTask = storage.__peek('tasks').find(t => t.id === '3')
    const wrapper = mountDialog({ taskTypes, parentTask })
    await openDialog(wrapper)

    expect(findOption(wrapper, '需求任务').props('disabled')).toBe(false)
    expect(findOption(wrapper, '设计任务').props('disabled')).toBe(false)
    expect(findOption(wrapper, '开发任务').props('disabled')).toBe(false)
  })

  test('没有父任务时所有类型都可选', async () => {
    const taskTypes = await taskTypeApi.list()
    const wrapper = mountDialog({ taskTypes })
    await openDialog(wrapper)

    expect(findOption(wrapper, '需求任务').props('disabled')).toBe(false)
    expect(findOption(wrapper, '设计任务').props('disabled')).toBe(false)
    expect(findOption(wrapper, '开发任务').props('disabled')).toBe(false)
  })
})

describe('TaskCreateDialog 提交', () => {
  test('选类型、填标题后创建,emit confirm 且 parentId 取自父任务', async () => {
    const taskTypes = await taskTypeApi.list()
    const parentTask = storage.__peek('tasks').find(t => t.id === '1')
    const wrapper = mountDialog({ taskTypes, parentTask })
    await openDialog(wrapper)

    // 选「开发任务」(父任务 allowedChildTypes 内)
    await findOption(wrapper, '开发任务').trigger('click')
    await wrapper.find('input[placeholder="请输入任务标题"]').setValue('实现登录接口')

    await wrapper.find('.dialog-footer button[type="button"].el-button--primary').trigger('click')
    await flushAsync()

    const emitted = wrapper.emitted('confirm')
    expect(emitted).toHaveLength(1)
    const taskData = emitted[0][0]
    expect(taskData.title).toBe('实现登录接口')
    expect(taskData.typeId).toBe('3')
    expect(taskData.parentId).toBe('1')
    expect(taskData.remainingBudget).toBe(taskData.budget)
    // 成功提示由父组件落库后发出,弹窗自己不弹
    expect(ElMessage.success).not.toHaveBeenCalledWith('任务创建成功')
  })

  test('无父任务时提交的 parentId 为 null', async () => {
    const taskTypes = await taskTypeApi.list()
    const wrapper = mountDialog({ taskTypes })
    await openDialog(wrapper)

    await findOption(wrapper, '开发任务').trigger('click')
    await wrapper.find('input[placeholder="请输入任务标题"]').setValue('独立任务')

    await wrapper.find('.dialog-footer button.el-button--primary').trigger('click')
    await flushAsync()

    const emitted = wrapper.emitted('confirm')
    expect(emitted).toHaveLength(1)
    expect(emitted[0][0].parentId).toBeNull()
  })

  test('任务类型与任务标题标记为必填', async () => {
    // 注:jsdom 环境下 ElForm 的运行时校验不可复现(async-validator 挂起),
    // 这里只断言组件的必填规则配置生效(必填星号)
    const taskTypes = await taskTypeApi.list()
    const wrapper = mountDialog({ taskTypes })
    await openDialog(wrapper)

    const requiredItems = wrapper.findAll('.el-form-item.is-required')
    const labels = requiredItems.map(item => item.find('.el-form-item__label').text())
    expect(labels).toEqual(expect.arrayContaining(['任务类型', '任务标题']))
  })
})
