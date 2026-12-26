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
// mountView 的 options 展开会整体覆盖合并后的 global,传 stubs 时需自带 plugins
const { default: ElementPlus } = await import('element-plus')
const { default: TaskBoard } = await import('@/views/Workspace/TaskBoard.vue')

// 子组件替身:屏蔽展示细节,只保留 props 渲染与事件出口,聚焦 TaskBoard 编排逻辑
const TaskListStub = {
  name: 'TaskList',
  props: ['tasks', 'taskTypes', 'selectedTaskId', 'loading'],
  emits: ['select', 'create', 'edit', 'delete', 'refresh'],
  template: `<div class="task-list-stub">
    <div v-for="t in tasks" :key="t.id" class="task-row">{{ t.title }}</div>
  </div>`
}

const TaskDetailStub = {
  name: 'TaskDetail',
  props: ['task', 'taskType', 'childTasks', 'taskTypes'],
  emits: ['update', 'status-change', 'create-child', 'select-child'],
  template: `<div class="task-detail-stub">
    <span class="detail-title">{{ task.title }}</span>
    <span v-for="c in childTasks" :key="c.id" class="child-row">{{ c.title }}</span>
  </div>`
}

const DialogStub = (name) => ({
  name,
  props: ['modelValue', 'parentTask', 'taskTypes', 'task', 'taskType'],
  emits: ['update:modelValue', 'confirm', 'save'],
  template: '<div class="dialog-stub" />'
})

function mountBoard(workspaceId = 1) {
  return mountView(TaskBoard, {
    props: { workspaceId },
    global: {
      plugins: [ElementPlus],
      stubs: {
        TaskList: TaskListStub,
        TaskDetail: TaskDetailStub,
        TaskCreateDialog: DialogStub('TaskCreateDialog'),
        TaskEditDialog: DialogStub('TaskEditDialog'),
        TaskTypeConfig: DialogStub('TaskTypeConfig')
      }
    }
  })
}

beforeEach(async () => {
  await storage.__seed()
  vi.clearAllMocks()
})

describe('TaskBoard 加载与选中', () => {
  test('workspaceId=1 时加载该工作区的 5 个种子任务并默认选中第一个', async () => {
    const wrapper = mountBoard(1)
    await flushAsync()

    const rows = wrapper.findAll('.task-row')
    expect(rows).toHaveLength(5)
    expect(rows[0].text()).toBe('用户管理系统')
    // 默认选中第一个任务,右侧展示详情
    expect(wrapper.find('.detail-title').text()).toBe('用户管理系统')
  })

  test('workspaceId=2 时任务列表为空,右侧显示空状态', async () => {
    const wrapper = mountBoard(2)
    await flushAsync()

    expect(wrapper.findAll('.task-row')).toHaveLength(0)
    expect(wrapper.find('.empty-detail').exists()).toBe(true)
    expect(wrapper.find('.task-detail-stub').exists()).toBe(false)
  })

  test('选中子任务后详情展示其子任务,面包屑展示祖先路径', async () => {
    const wrapper = mountBoard(1)
    await flushAsync()

    await wrapper.findComponent({ name: 'TaskList' }).vm.$emit('select', '2')

    expect(wrapper.find('.detail-title').text()).toBe('用户注册功能')
    const children = wrapper.findAll('.child-row')
    expect(children).toHaveLength(2)
    // 面包屑:用户管理系统 / 用户注册功能
    const crumbs = wrapper.findAll('.el-breadcrumb__inner')
    expect(crumbs).toHaveLength(2)
    expect(crumbs[0].text()).toBe('用户管理系统')
    expect(crumbs[1].text()).toBe('用户注册功能')
  })
})

describe('TaskBoard 删除任务', () => {
  test('确认删除后级联删除子孙任务并持久化', async () => {
    const wrapper = mountBoard(1)
    await flushAsync()

    const target = storage.__peek('tasks').find(t => t.id === '2')
    await wrapper.findComponent({ name: 'TaskList' }).vm.$emit('delete', target)
    await flushAsync()

    // 弹了确认框,文案带任务标题
    expect(ElMessageBox.confirm).toHaveBeenCalledWith(
      expect.stringContaining('用户注册功能'),
      '确认删除',
      expect.any(Object)
    )
    // 任务 2 及其子孙(3、4)被级联删除,只剩 1、5
    const remaining = storage.__peek('tasks').map(t => t.id)
    expect(remaining).toEqual(['1', '5'])
    expect(ElMessage.success).toHaveBeenCalledWith('任务已删除')
    expect(wrapper.findAll('.task-row')).toHaveLength(2)
  })

  test('删除当前选中任务时清空选中状态', async () => {
    const wrapper = mountBoard(1)
    await flushAsync()
    // 默认选中任务 1,删除它
    const target = storage.__peek('tasks').find(t => t.id === '1')
    await wrapper.findComponent({ name: 'TaskList' }).vm.$emit('delete', target)
    await flushAsync()

    expect(storage.__peek('tasks')).toHaveLength(0)
    expect(wrapper.find('.empty-detail').exists()).toBe(true)
  })

  test('取消删除时列表与存储不变', async () => {
    ElMessageBox.confirm.mockRejectedValueOnce(new Error('cancel'))
    const wrapper = mountBoard(1)
    await flushAsync()

    const target = storage.__peek('tasks').find(t => t.id === '1')
    await wrapper.findComponent({ name: 'TaskList' }).vm.$emit('delete', target)
    await flushAsync()

    expect(storage.__peek('tasks')).toHaveLength(5)
    expect(wrapper.findAll('.task-row')).toHaveLength(5)
    expect(ElMessage.success).not.toHaveBeenCalledWith('任务已删除')
  })
})

describe('TaskBoard 切换工作区', () => {
  test('切换 workspaceId 后重新加载并清空原选中', async () => {
    const wrapper = mountBoard(1)
    await flushAsync()
    expect(wrapper.findAll('.task-row')).toHaveLength(5)

    await wrapper.setProps({ workspaceId: 2 })
    await flushAsync()

    expect(wrapper.findAll('.task-row')).toHaveLength(0)
    expect(wrapper.find('.empty-detail').exists()).toBe(true)

    // 切回工作区 1,任务恢复且重新默认选中第一个
    await wrapper.setProps({ workspaceId: 1 })
    await flushAsync()
    expect(wrapper.findAll('.task-row')).toHaveLength(5)
    expect(wrapper.find('.detail-title').text()).toBe('用户管理系统')
  })
})

describe('TaskBoard 弹窗编排', () => {
  test('TaskList 触发 create 打开创建弹窗并透传父任务', async () => {
    const wrapper = mountBoard(1)
    await flushAsync()

    const parent = storage.__peek('tasks').find(t => t.id === '1')
    await wrapper.findComponent({ name: 'TaskList' }).vm.$emit('create', parent)

    const dialog = wrapper.findComponent({ name: 'TaskCreateDialog' })
    expect(dialog.props('modelValue')).toBe(true)
    expect(dialog.props('parentTask')).toEqual(parent)
  })

  test('创建弹窗 confirm 后落库、刷新列表并选中新任务', async () => {
    const wrapper = mountBoard(1)
    await flushAsync()

    const dialog = wrapper.findComponent({ name: 'TaskCreateDialog' })
    await dialog.vm.$emit('confirm', {
      typeId: '3', title: '新开发任务', status: 'todo',
      parentId: '1', attributes: {}
    })
    await flushAsync()

    const tasks = storage.__peek('tasks')
    const created = tasks.find(t => t.title === '新开发任务')
    expect(created).toBeTruthy()
    expect(created.workspaceId).toBe(1)
    // 树形字段由 taskApi.create 计算
    expect(created.level).toBe(1)
    expect(created.path).toBe(`1.${created.id}`)
    expect(ElMessage.success).toHaveBeenCalledWith('任务创建成功')
    // 新任务被选中
    expect(wrapper.find('.detail-title').text()).toBe('新开发任务')
  })
})
