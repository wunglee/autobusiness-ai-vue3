import { describe, test, expect, beforeEach, vi } from 'vitest'
import { mountView, flushAsync } from '../helpers/mountApp.js'

vi.mock('element-plus', async (importOriginal) => {
  const actual = await importOriginal()
  const { createMessageStubs } = await import('../helpers/messageStubs.js')
  return { ...actual, ...createMessageStubs() }
})

const { ElMessage, ElDropdown, ElSelect, ElInputNumber } = await import('element-plus')
const { default: TaskDetail } = await import('@/views/Workspace/TaskBoard/TaskDetail.vue')
const { default: TaskKanban } = await import('@/views/Workspace/TaskBoard/TaskKanban.vue')
const { useTaskDrag } = await import('@/views/Workspace/TaskBoard/useTaskDrag')

beforeEach(() => {
  vi.clearAllMocks()
  document.body.replaceChildren()
  useTaskDrag().endDrag()
})

const TASK_TYPE = {
  id: 'tt1', name: '开发任务', icon: '💻',
  statuses: [
    { key: 'todo', label: '待办', color: '#409eff' },
    { key: 'done', label: '已完成', color: '#67c23a' }
  ],
  attributes: [{ key: 'env', label: '环境', type: 'text' }]
}

const TASK = () => ({
  id: 't1', title: '主任务', description: '旧描述', status: 'todo',
  assignee: '张三', progress: 20, budget: 1000, remainingBudget: 900,
  level: 0, createdAt: '2024-01-01T08:00:00Z', updatedAt: '2024-06-01T08:00:00Z',
  attributes: { env: 'dev' }
})

const mountDetail = (props = {}) =>
  mountView(TaskDetail, {
    props: { task: TASK(), taskType: TASK_TYPE, childTasks: [], taskTypes: [TASK_TYPE], ...props }
  })

describe('TaskDetail 渲染', () => {
  test('头部:标题/类型/ID/创建时间/层级', () => {
    const wrapper = mountDetail()
    expect(wrapper.find('.task-title').text()).toBe('主任务')
    expect(wrapper.text()).toContain('开发任务')
    expect(wrapper.text()).toContain('ID: t1')
    expect(wrapper.text()).toContain('创建于')
    expect(wrapper.text()).toContain('第 1 层')
  })

  test('时间与层级缺失降级', () => {
    const wrapper = mountDetail({ task: { ...TASK(), createdAt: null, updatedAt: null } })
    // readonly-value 顺序:创建时间、更新时间、层级
    const values = wrapper.findAll('.readonly-value').map(v => v.text())
    expect(values.slice(0, 2)).toEqual(['-', '-'])
    expect(values[2]).toBe('第 1 层')
  })

  test('自定义属性回填并渲染输入框', () => {
    const wrapper = mountDetail()
    expect(wrapper.find('.custom-attrs-grid input[placeholder="请输入环境"]').element.value).toBe('dev')
  })

  test('taskType 为 null:回退未知类型,无自定义属性区', () => {
    const wrapper = mountDetail({ taskType: null })
    expect(wrapper.text()).toContain('未知类型')
    expect(wrapper.find('.custom-attributes').exists()).toBe(false)
  })
})

describe('TaskDetail 属性编辑', () => {
  test('状态下拉变更 emit status-change', async () => {
    const wrapper = mountDetail()
    wrapper.findComponent(ElSelect).vm.$emit('change', 'done')
    await flushAsync()

    const events = wrapper.emitted('status-change')
    expect(events[0][0].id).toBe('t1')
    expect(events[0][1]).toBe('done')
  })

  test('进度修改 emit 更新后的任务', async () => {
    const wrapper = mountDetail()
    const progressInput = wrapper.findAllComponents(ElInputNumber)[0]
    progressInput.vm.$emit('update:modelValue', 60) // v-model setter
    progressInput.vm.$emit('change', 60)
    await flushAsync()

    const updates = wrapper.emitted('update')
    expect(updates.at(-1)[0].progress).toBe(60)
  })

  test('负责人失焦时持久化(blur → emit update 带新值)', async () => {
    const wrapper = mountDetail()
    // attribute-item 顺序:状态(select)/负责人/进度/预算/剩余预算/时间*2/层级
    const assigneeInput = wrapper.findAll('.attribute-item')[1].find('input')
    await assigneeInput.setValue('王五')
    await assigneeInput.trigger('blur')
    await flushAsync()

    const updates = wrapper.emitted('update')
    expect(updates).toBeTruthy()
    expect(updates.at(-1)[0].assignee).toBe('王五')
  })

  test('自定义属性失焦时持久化', async () => {
    const wrapper = mountDetail()
    const attrInput = wrapper.find('.custom-attrs-grid input')
    await attrInput.setValue('prod')
    await attrInput.trigger('blur')
    await flushAsync()

    expect(wrapper.emitted('update').at(-1)[0].attributes.env).toBe('prod')
  })

  test('编辑属性未失焦时不污染 props 的 attributes(独立拷贝)', async () => {
    const task = TASK()
    const wrapper = mountDetail({ task })
    const attrInput = wrapper.find('.custom-attrs-grid input')
    await attrInput.setValue('staging')
    // 不 blur:emit 未发出,props 也不能被浅拷贝穿透
    expect(task.attributes.env).toBe('dev')
    expect(wrapper.emitted('update')).toBeUndefined()
  })

  test('预算下调时剩余预算自动收敛到新预算', async () => {
    const wrapper = mountDetail()
    const budgetInput = wrapper.findAllComponents(ElInputNumber)[1]
    budgetInput.vm.$emit('update:modelValue', 500) // v-model setter
    budgetInput.vm.$emit('change', 500)
    await flushAsync()

    const updated = wrapper.emitted('update').at(-1)[0]
    expect(updated.budget).toBe(500)
    expect(updated.remainingBudget).toBe(500) // min(900, 500)
  })

  test('描述失焦时 emit 更新', async () => {
    const wrapper = mountDetail()
    const textarea = wrapper.find('textarea[placeholder="请输入任务描述..."]')
    await textarea.setValue('新描述')
    await textarea.trigger('blur')

    expect(wrapper.emitted('update').at(-1)[0].description).toBe('新描述')
  })

  test('预算使用率超过 80% 时告警,其余不告警', async () => {
    const red = mountDetail({ task: { ...TASK(), budget: 100, remainingBudget: 5 } })
    expect(red.find('.budget-warning').exists()).toBe(true)

    const green = mountDetail({ task: { ...TASK(), budget: 100, remainingBudget: 90 } })
    expect(green.find('.budget-warning').exists()).toBe(false)

    const zero = mountDetail({ task: { ...TASK(), budget: 0, remainingBudget: 0 } })
    expect(zero.find('.budget-warning').exists()).toBe(false)
  })
})

describe('TaskDetail 操作菜单', () => {
  test('编辑按钮 emit edit', async () => {
    const wrapper = mountDetail()
    await wrapper.findAll('.task-actions button')[0].trigger('click')
    expect(wrapper.emitted('edit')[0][0].id).toBe('t1')
  })

  test('复制/导出提示开发中,删除 emit delete(由父组件确认)', async () => {
    const wrapper = mountDetail()
    const dropdown = wrapper.findComponent(ElDropdown)
    dropdown.vm.$emit('command', 'copy')
    dropdown.vm.$emit('command', 'export')
    dropdown.vm.$emit('command', 'delete')
    await flushAsync()

    expect(ElMessage.info).toHaveBeenCalledWith('复制功能开发中...')
    expect(ElMessage.info).toHaveBeenCalledWith('导出功能开发中...')
    expect(wrapper.emitted('delete')[0][0].id).toBe('t1')
  })
})

describe('TaskDetail 子任务看板', () => {
  const CHILD = { id: 'c1', title: '子任务', status: 'todo', typeId: 'tt1', attributes: {}, updatedAt: null }

  test('有子任务时渲染 TaskKanban,空则显示引导', () => {
    expect(mountDetail({ childTasks: [CHILD] }).findComponent(TaskKanban).exists()).toBe(true)
    expect(mountDetail().find('.empty-children').exists()).toBe(true)
  })

  test('添加子任务按钮 emit create-child(带看板与空态两个入口)', async () => {
    const wrapper = mountDetail()
    await wrapper.find('.empty-content button').trigger('click')
    expect(wrapper.emitted('create-child')[0][0].id).toBe('t1')

    const withKids = mountDetail({ childTasks: [CHILD] })
    await withKids.find('.kanban-section .section-header button').trigger('click')
    expect(withKids.emitted('create-child')[0][0].id).toBe('t1')
  })

  test('子任务点击/状态变更透传', async () => {
    const wrapper = mountDetail({ childTasks: [CHILD] })
    await wrapper.find('.task-card').trigger('click')
    await flushAsync()
    expect(wrapper.emitted('select-child')).toEqual([['c1']])

    useTaskDrag().startDrag(CHILD, 'todo')
    await wrapper.findAll('.status-column')[1].trigger('drop')
    await flushAsync()
    expect(wrapper.emitted('status-change')[0][1]).toBe('done')
  })

  test('看板内快速添加:草稿随 create-child 一并上抛', async () => {
    const wrapper = mountDetail({ childTasks: [CHILD] })
    const kanban = wrapper.findComponent(TaskKanban)
    kanban.vm.$emit('add-task', { title: '草稿任务', status: 'todo', typeId: 'tt1' })
    await flushAsync()

    const events = wrapper.emitted('create-child')
    expect(events[0][0].id).toBe('t1')
    expect(events[0][1]).toMatchObject({ title: '草稿任务' })
  })

  test('props.task 变化时本地副本同步', async () => {
    const wrapper = mountDetail()
    await wrapper.setProps({ task: { ...TASK(), assignee: '李四' } })
    await flushAsync()

    const inputs = wrapper.findAll('.attribute-item input')
    expect(inputs.map(i => i.element.value)).toContain('李四')
  })
})
