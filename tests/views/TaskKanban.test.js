import { describe, test, expect, beforeEach, vi } from 'vitest'
import { mountView, flushAsync } from '../helpers/mountApp.js'

vi.mock('element-plus', async (importOriginal) => {
  const actual = await importOriginal()
  const { createMessageStubs } = await import('../helpers/messageStubs.js')
  return { ...actual, ...createMessageStubs() }
})

const { ElMessage } = await import('element-plus')
const { default: TaskKanban } = await import('@/views/Workspace/TaskBoard/TaskKanban.vue')
const { default: StatusColumn } = await import('@/views/Workspace/TaskBoard/StatusColumn.vue')
const { useTaskDrag } = await import('@/views/Workspace/TaskBoard/useTaskDrag')

beforeEach(() => {
  vi.clearAllMocks()
  document.body.replaceChildren()
  useTaskDrag().endDrag() // 重置模块级拖拽状态
})

const TASK_TYPES = [
  { id: 'tt1', name: '开发任务', icon: '💻', statuses: [
    { key: 'todo', label: '待办', color: '#409eff' },
    { key: 'doing', label: '进行中', color: '#e6a23c' }
  ] },
  { id: 'tt2', name: '测试任务', icon: '🧪', statuses: [
    { key: 'open', label: '待测', color: '#909399' }
  ] }
]

const TASKS = () => [
  { id: 'k1', title: '任务一', status: 'todo', typeId: 'tt1', attributes: {}, updatedAt: null },
  { id: 'k2', title: '任务二', status: 'doing', typeId: 'tt1', attributes: {}, updatedAt: null },
  { id: 'k3', title: '任务三', status: 'open', typeId: 'tt2', attributes: {}, updatedAt: null }
]

const mountKanban = (tasks = TASKS(), taskTypes = TASK_TYPES) =>
  mountView(TaskKanban, { props: { tasks, taskTypes } })

describe('TaskKanban 分组渲染', () => {
  test('按任务类型分组,组内按状态分列,任务进对应列', () => {
    const wrapper = mountKanban()
    const groups = wrapper.findAll('.kanban-group')
    expect(groups).toHaveLength(2)
    expect(groups[0].find('.group-name').text()).toBe('开发任务')
    expect(groups[0].find('.group-count').text()).toBe('(2)')

    const columns = groups[0].findAllComponents(StatusColumn)
    expect(columns).toHaveLength(2)
    // todo 列含任务一,doing 列含任务二
    expect(columns[0].text()).toContain('任务一')
    expect(columns[1].text()).toContain('任务二')
  })

  test('未知类型的任务分组显示未知类型', () => {
    const wrapper = mountKanban([{ id: 'x', title: '孤儿', status: 'todo', typeId: 'ghost', attributes: {}, updatedAt: null }])
    expect(wrapper.find('.group-name').text()).toBe('未知类型')
  })

  test('空任务显示引导,点击 emit create', async () => {
    const wrapper = mountKanban([])
    expect(wrapper.text()).toContain('暂无子任务')
    await wrapper.find('.empty-kanban button').trigger('click')
    expect(wrapper.emitted('create')).toEqual([[]])
  })

  test('组头添加按钮 emit create(taskType)', async () => {
    const wrapper = mountKanban()
    await wrapper.findAll('.group-header button')[0].trigger('click')
    expect(wrapper.emitted('create')[0][0].id).toBe('tt1')
  })

  test('列内快速添加经 TaskKanban 上抛 add-task(带草稿)', async () => {
    const wrapper = mountKanban()
    const column = wrapper.findAllComponents(StatusColumn)[0]
    await column.find('.add-btn').trigger('click')
    await flushAsync()
    await column.find('.quick-add input').setValue('看板快建')
    await column.findAll('.quick-add-actions button')[0].trigger('click')
    await flushAsync()

    const added = wrapper.emitted('add-task')
    expect(added).toBeTruthy()
    expect(added[0][0]).toMatchObject({ title: '看板快建', status: 'todo', typeId: 'tt1' })
  })

  test('列头 + 按钮经 add-task 上抛状态 key', async () => {
    const wrapper = mountKanban()
    await wrapper.findAllComponents(StatusColumn)[0].find('.column-header button').trigger('click')
    await flushAsync()
    expect(wrapper.emitted('add-task')[0][0]).toBe('todo')
  })

  test('卡片点击透传 task-click', async () => {
    const wrapper = mountKanban()
    await wrapper.find('.task-card').trigger('click')
    expect(wrapper.emitted('task-click')[0][0].id).toBe('k1')
  })
})

describe('TaskKanban 拖拽换状态', () => {
  test('拖到不同状态列 emit status-change', async () => {
    const wrapper = mountKanban()
    const { startDrag, dragData } = useTaskDrag()
    startDrag(TASKS()[0], 'todo')

    const doingColumn = wrapper.findAllComponents(StatusColumn)[1]
    await doingColumn.trigger('drop')
    await flushAsync()

    const changes = wrapper.emitted('status-change')
    expect(changes).toBeTruthy()
    expect(changes[0][0].id).toBe('k1')
    expect(changes[0][1]).toBe('doing')
    expect(dragData.value).toBeNull()
  })

  test('跨类型组拖放被拦截(不发 task-drop)', async () => {
    const wrapper = mountKanban()
    // tt1 的任务拖到 tt2(测试任务)的列
    useTaskDrag().startDrag(TASKS()[0], 'todo')
    const tt2Column = wrapper.findAllComponents(StatusColumn)[2] // 第三列属于 tt2 组
    expect(tt2Column.props('taskType').id).toBe('tt2')
    await tt2Column.trigger('drop')
    await flushAsync()

    expect(wrapper.emitted('status-change')).toBeUndefined()
  })

  test('拖回本列不产生事件', async () => {
    const wrapper = mountKanban()
    useTaskDrag().startDrag(TASKS()[0], 'todo')

    await wrapper.findAllComponents(StatusColumn)[0].trigger('drop')
    await flushAsync()
    expect(wrapper.emitted('status-change')).toBeUndefined()
  })

  test('无拖拽数据时 drop 静默忽略', async () => {
    const wrapper = mountKanban()
    await wrapper.findAllComponents(StatusColumn)[0].trigger('drop')
    await flushAsync()
    expect(wrapper.emitted('status-change')).toBeUndefined()
  })

  test('卡片 drag-start 暂存数据,drag-end 清理', async () => {
    const wrapper = mountKanban()
    const { dragData } = useTaskDrag()
    const card = wrapper.find('.task-card')
    await card.trigger('dragstart', { dataTransfer: { effectAllowed: '', setData: vi.fn() } })
    expect(dragData.value).toMatchObject({ sourceStatus: 'todo' })

    await card.trigger('dragend')
    expect(dragData.value).toBeNull()
  })
})

describe('StatusColumn 快速添加', () => {
  const mountColumn = () => mountView(StatusColumn, {
    props: { status: TASK_TYPES[0].statuses[0], tasks: [], taskType: TASK_TYPES[0] }
  })

  test('列头显示状态名与任务数;添加按钮 emit add-task(key)', async () => {
    const wrapper = mountColumn()
    expect(wrapper.find('.status-label').text()).toBe('待办')
    expect(wrapper.find('.task-count').text()).toBe('(0)')

    await wrapper.find('.column-header button').trigger('click')
    expect(wrapper.emitted('add-task')).toEqual([['todo']])
  })

  test('快速添加:输入标题 → 添加,emit 完整新任务', async () => {
    const wrapper = mountColumn()
    await wrapper.find('.add-btn').trigger('click')
    await flushAsync()

    await wrapper.find('.quick-add input').setValue('  新任务  ')
    await wrapper.findAll('.quick-add-actions button')[0].trigger('click')

    const added = wrapper.emitted('add-task')
    expect(added[0][0]).toMatchObject({
      title: '新任务', typeId: 'tt1', status: 'todo', progress: 0, attributes: {}
    })
    // 添加后回到按钮态
    expect(wrapper.find('.quick-add').exists()).toBe(false)
  })

  test('快速添加:空标题警告不提交', async () => {
    const wrapper = mountColumn()
    await wrapper.find('.add-btn').trigger('click')
    await flushAsync()
    await wrapper.findAll('.quick-add-actions button')[0].trigger('click')

    expect(ElMessage.warning).toHaveBeenCalledWith('请输入任务标题')
    expect(wrapper.emitted('add-task')).toBeUndefined()
  })

  test('快速添加:回车提交;取消按钮复位', async () => {
    const wrapper = mountColumn()
    await wrapper.find('.add-btn').trigger('click')
    await flushAsync()

    await wrapper.find('.quick-add input').setValue('回车任务')
    await wrapper.find('.quick-add input').trigger('keyup.enter')
    expect(wrapper.emitted('add-task')[0][0].title).toBe('回车任务')

    // 再次打开后取消
    await wrapper.find('.add-btn').trigger('click')
    await flushAsync()
    await wrapper.find('.quick-add input').setValue('半成品')
    await wrapper.findAll('.quick-add-actions button')[1].trigger('click')
    await flushAsync()
    expect(wrapper.find('.quick-add').exists()).toBe(false)
    expect(wrapper.emitted('add-task')).toHaveLength(1)
  })

  test('失焦且内容为空时延迟收起', async () => {
    const wrapper = mountColumn()
    await wrapper.find('.add-btn').trigger('click')
    await flushAsync()
    await wrapper.find('.quick-add input').trigger('blur')
    await new Promise(r => setTimeout(r, 200))
    await flushAsync()
    expect(wrapper.find('.quick-add').exists()).toBe(false)
  })

  test('失焦但有内容时保持展开', async () => {
    const wrapper = mountColumn()
    await wrapper.find('.add-btn').trigger('click')
    await flushAsync()
    await wrapper.find('.quick-add input').setValue('有内容')
    await wrapper.find('.quick-add input').trigger('blur')
    await new Promise(r => setTimeout(r, 200))
    await flushAsync()
    expect(wrapper.find('.quick-add').exists()).toBe(true)
  })
})
