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
const { agentApi } = await import('@/api')
const { ElMessage, ElSelect } = await import('element-plus')
const { default: TaskEditDialog } = await import('@/views/Workspace/TaskBoard/TaskEditDialog.vue')

beforeEach(async () => {
  await storage.__seed()
  vi.clearAllMocks()
  document.body.replaceChildren()
})

const TASK_TYPE = {
  id: 'tt1', name: '开发任务', icon: '💻',
  statuses: [
    { key: 'todo', label: '待办', type: 'initial', color: '#409eff' },
    { key: 'doing', label: '进行中', type: 'normal', color: '#e6a23c' },
    { key: 'done', label: '已完成', type: 'final', color: '#67c23a' }
  ],
  attributes: [
    { key: 'remark', label: '备注', type: 'text', required: false, config: {} },
    { key: 'hours', label: '工时', type: 'number', required: true, config: { min: 0, max: 100 } },
    { key: 'due', label: '截止日', type: 'date', required: false, config: {} },
    { key: 'level', label: '级别', type: 'radio', required: false, config: { options: [{ label: '高', value: 'h' }] } },
    { key: 'env', label: '环境', type: 'select', required: false, config: { options: [{ label: '生产', value: 'prod' }] } },
    { key: 'tags', label: '标签', type: 'multiselect', required: false, config: { options: [{ label: '急', value: 'urgent' }] } },
    { key: 'misc', label: '杂项', type: 'unknown_widget', required: false, config: {} }
  ]
}

const TASK = {
  id: 'task-1', title: '实现登录', description: '包含验证码', status: 'doing',
  assignee: 'agent-001', progress: 40, budget: 1000, remainingBudget: 250,
  path: 'task-1', createdAt: '2024-01-01T08:00:00Z', updatedAt: '2024-06-01T08:00:00Z',
  attributes: { remark: '旧备注' }
}

/** 打开态挂载(immediate watch 保证初始化)并等待表单回填 + 智能体加载 */
async function mountDialog(taskOverrides = {}, typeOverrides = {}) {
  const wrapper = mountView(TaskEditDialog, {
    props: {
      modelValue: true,
      task: { ...TASK, ...taskOverrides },
      taskType: { ...TASK_TYPE, ...typeOverrides }
    }
  })
  await flushAsync(5)
  return wrapper
}

describe('TaskEditDialog 初始化与渲染', () => {
  test('打开时回填任务字段并加载智能体名单', async () => {
    const listSpy = vi.spyOn(agentApi, 'list')
    const wrapper = await mountDialog()

    expect(wrapper.find('input[placeholder="请输入任务标题"]').element.value).toBe('实现登录')
    expect(wrapper.text()).toContain('开发任务')
    // 只读任务 ID 渲染在 el-input 的 value 上(不进 textContent)
    expect(wrapper.findAll('.readonly-field input')[0].element.value).toBe('task-1')
    // 层级路径:根任务/实现登录
    expect(wrapper.text()).toContain('根任务')
    // 打开对话框时通过 api 层加载智能体名单(内存驱动 + 真实业务逻辑)
    expect(listSpy).toHaveBeenCalled()
  })

  test('task 为 null 时不崩', async () => {
    const wrapper = mountView(TaskEditDialog, {
      props: { modelValue: true, task: null, taskType: TASK_TYPE }
    })
    await flushAsync(5)
    expect(wrapper.text()).toContain('编辑任务')
  })

  test('taskType 为 null 时状态/自定义属性为空', async () => {
    const wrapper = mountView(TaskEditDialog, {
      props: { modelValue: true, task: TASK, taskType: null }
    })
    await flushAsync(5)
    expect(wrapper.text()).toContain('未知类型')
    expect(wrapper.text()).not.toContain('自定义属性')
  })

  test('无 path 的任务不渲染层级面包屑项', async () => {
    const wrapper = await mountDialog({ path: null })
    expect(wrapper.findAll('.el-breadcrumb__item')).toHaveLength(0)
  })

  test('自定义属性按类型渲染对应控件', async () => {
    const wrapper = await mountDialog()
    // 7 种自定义属性各自渲染出 form-item
    const labels = ['备注', '工时', '截止日', '级别', '环境', '标签', '杂项']
    for (const l of labels) {
      expect(wrapper.text()).toContain(l)
    }
    // text 属性回填旧值
    expect(wrapper.find('input[placeholder="请输入备注"]').element.value).toBe('旧备注')
  })
})

describe('TaskEditDialog 预算计算', () => {
  test('已使用 = 总预算 - 剩余预算,百分比取整', async () => {
    const wrapper = await mountDialog()
    expect(wrapper.find('.budget-info').text()).toContain('已使用: 750元')
    expect(wrapper.find('.budget-info').text()).toContain('75%')
  })

  test('使用率超过 80% 显示预算警告样式', async () => {
    const wrapper = await mountDialog({ budget: 1000, remainingBudget: 100 })
    expect(wrapper.find('.budget-warning').exists()).toBe(true)
  })

  test('总预算为 0 时百分比为 0', async () => {
    const wrapper = await mountDialog({ budget: 0, remainingBudget: 0 })
    expect(wrapper.find('.budget-info').text()).toContain('0%')
  })

  test('剩余预算被 el-input-number 的 :max 精确钳制到总预算', async () => {
    const wrapper = await mountDialog({ budget: 100, remainingBudget: 500 })
    const remainingInput = wrapper.find('input[placeholder="请输入剩余预算"]')
    expect(remainingInput.element.value).toBe('100') // 精确值,不是 ≤100
  })
})

describe('TaskEditDialog 状态流转警告', () => {
  test('从最终状态改回非最终状态时显示警告', async () => {
    const wrapper = await mountDialog({ status: 'done' })
    const statusSelect = wrapper.findAllComponents(ElSelect)[0]
    statusSelect.vm.$emit('update:modelValue', 'doing')
    await flushAsync()

    expect(wrapper.find('.status-warning').text()).toContain('正在从最终状态回退')
  })

  test('状态未变化或无原状态时不显示警告', async () => {
    const wrapper = await mountDialog({ status: 'doing' })
    expect(wrapper.find('.status-warning').exists()).toBe(false)
  })
})

describe('TaskEditDialog 表单操作', () => {
  test('取消:emit update:modelValue=false', async () => {
    const wrapper = await mountDialog()
    await wrapper.findAll('.dialog-footer button')[0].trigger('click')
    await flushAsync()

    expect(wrapper.emitted('update:modelValue').at(-1)).toEqual([false])
  })

  test('重置:恢复初始值', async () => {
    const wrapper = await mountDialog()
    await wrapper.find('input[placeholder="请输入任务标题"]').setValue('改过的标题')
    await wrapper.findAll('.dialog-footer button')[1].trigger('click')
    await flushAsync()

    expect(wrapper.find('input[placeholder="请输入任务标题"]').element.value).toBe('实现登录')
  })

  test('重置:自定义属性也还原(独立拷贝,不共享引用)', async () => {
    const wrapper = await mountDialog()
    const remarkInput = wrapper.find('input[placeholder="请输入备注"]')
    await remarkInput.setValue('改过的备注')
    await wrapper.findAll('.dialog-footer button')[1].trigger('click')
    await flushAsync()

    // 浅拷贝共享引用时,重置后仍是脏值 '改过的备注'
    expect(remarkInput.element.value).toBe('旧备注')
  })

  test('任务标题配置为必填规则', async () => {
    // 注:jsdom 下 ElForm 运行时校验不可复现(async-validator 挂起,见 TaskCreateDialog.test.js),
    // 这里断言必填规则生效(星号标记)
    const wrapper = await mountDialog()
    const requiredLabels = wrapper.findAll('.el-form-item.is-required')
      .map(item => item.find('.el-form-item__label').text())
    expect(requiredLabels).toContain('任务标题')
    expect(requiredLabels).toContain('工时') // 自定义属性 required 规则
  })

  test('合法修改后确认:emit confirm,弹窗不自行关闭(父组件落库成功才关)', async () => {
    const wrapper = await mountDialog()
    await wrapper.find('input[placeholder="请输入任务标题"]').setValue('实现登录(重构)')
    await wrapper.findAll('.dialog-footer button').at(-1).trigger('click')
    await flushAsync()

    const confirmed = wrapper.emitted('confirm')
    expect(confirmed).toBeTruthy()
    expect(confirmed[0][0].title).toBe('实现登录(重构)')
    expect(confirmed[0][0].id).toBe('task-1')
    // 关闭权归父组件:弹窗不再自己 emit update:modelValue=false(失败时表单不丢)
    expect(wrapper.emitted('update:modelValue') ?? []).not.toContainEqual([false])
  })

  test('props.modelValue 关闭再打开时重新初始化表单', async () => {
    const wrapper = await mountDialog()
    await wrapper.setProps({ modelValue: false })
    await flushAsync()
    await wrapper.setProps({ modelValue: true, task: { ...TASK, title: '另一个任务' } })
    await flushAsync(5)

    expect(wrapper.find('input[placeholder="请输入任务标题"]').element.value).toBe('另一个任务')
  })
})
