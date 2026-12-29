import { describe, test, expect, beforeEach, vi } from 'vitest'
import { mountView, flushAsync } from '../helpers/mountApp.js'

vi.mock('element-plus', async (importOriginal) => {
  const actual = await importOriginal()
  const { createMessageStubs } = await import('../helpers/messageStubs.js')
  return { ...actual, ...createMessageStubs() }
})

const { ElDropdown, ElMessage } = await import('element-plus')
const { default: TaskList } = await import('@/views/Workspace/TaskBoard/TaskList.vue')
const { default: TaskNode } = await import('@/views/Workspace/TaskBoard/TaskNode.vue')

beforeEach(() => {
  vi.clearAllMocks()
  document.body.replaceChildren()
})

const TASK_TYPES = [
  { id: 'tt1', name: '开发任务', icon: '💻', statuses: [{ key: 'todo', label: '待办', color: '#409eff' }, { key: 'doing', label: '进行中', color: '#e6a23c' }] }
]

const TASKS = () => [
  { id: 'p1', title: '父任务', description: '父描述', status: 'doing', typeId: 'tt1', parentId: null, hasChildren: true, progress: 30, createdAt: '2024-01-02T00:00:00.000Z' },
  { id: 'c1', title: '子任务甲', description: '', status: 'todo', typeId: 'tt1', parentId: 'p1', hasChildren: false, progress: 0, createdAt: '2024-01-03T00:00:00.000Z' },
  { id: 'p2', title: '独立任务', description: '独立描述', status: 'todo', typeId: 'tt1', parentId: null, hasChildren: false, progress: 0, createdAt: '2024-01-01T00:00:00.000Z' }
]

const mountList = (tasks = TASKS(), props = {}) =>
  mountView(TaskList, { props: { tasks, taskTypes: TASK_TYPES, ...props } })

describe('TaskList 渲染', () => {
  test('空任务时显示空态与创建引导', async () => {
    const wrapper = mountList([])
    expect(wrapper.text()).toContain('暂无任务')
    await wrapper.find('.empty-tasks button').trigger('click')
    expect(wrapper.emitted('create')).toEqual([[null]])
  })

  test('渲染根任务,有子任务的默认展开', () => {
    const wrapper = mountList()
    const titles = wrapper.findAll('.task-title').map(t => t.text())
    // p2 createdAt 更小排前面;p1 的子任务 c1 默认展开可见
    expect(titles).toEqual(['独立任务', '父任务', '子任务甲'])
  })

  test('任务类型名/状态标签与颜色来自 taskType', () => {
    const wrapper = mountList()
    const node = wrapper.findAll('.task-node')[0]
    expect(node.text()).toContain('开发任务')
    expect(node.find('.task-status').text()).toBe('待办')
    expect(node.find('.task-status').attributes('style')).toContain('rgb(64, 158, 255)')
  })

  test('taskType 缺失时回退未知类型/原样状态', () => {
    const wrapper = mountList(TASKS(), { taskTypes: [] })
    expect(wrapper.text()).toContain('未知类型')
  })
})

describe('TaskList 搜索', () => {
  test('按标题过滤', async () => {
    const wrapper = mountList()
    await wrapper.find('input[placeholder="搜索任务..."]').setValue('独立')
    const titles = wrapper.findAll('.task-title').map(t => t.text())
    expect(titles).toEqual(['独立任务'])
  })

  test('子任务命中而父任务不命中时,命中项连带祖先链显示(不消失)', async () => {
    // 回归:此前命中节点因 !parentId 过滤从根列表消失,搜索结果为空
    const wrapper = mountList()
    await wrapper.find('input[placeholder="搜索任务..."]').setValue('子任务甲')

    const titles = wrapper.findAll('.task-title').map(t => t.text())
    expect(titles).toEqual(['父任务', '子任务甲'])
  })

  test('按描述过滤:整棵树一致过滤(子任务来自注入的过滤后列表)', async () => {
    const wrapper = mountList()
    await wrapper.find('input[placeholder="搜索任务..."]').setValue('父描述')
    // 子任务甲不匹配关键字 → 与父任务解耦后不再出现
    const titles = wrapper.findAll('.task-title').map(t => t.text())
    expect(titles).toEqual(['父任务'])
  })
})

describe('TaskList 交互透传', () => {
  test('头部创建按钮 emit create(null)', async () => {
    const wrapper = mountList()
    await wrapper.find('.header-actions button').trigger('click')
    expect(wrapper.emitted('create')).toEqual([[null]])
  })

  test('点击节点 emit select(任务 id)', async () => {
    const wrapper = mountList()
    await wrapper.findAll('.node-content')[0].trigger('click')
    expect(wrapper.emitted('select')).toEqual([['p2']])
  })

  test('折叠父任务后子任务隐藏,再点展开恢复', async () => {
    const wrapper = mountList()
    const parent = wrapper.findAll('.task-node').find(n => n.text().includes('父任务'))
    await parent.find('.expand-btn').trigger('click')
    await flushAsync()
    expect(wrapper.findAll('.task-title').map(t => t.text())).toEqual(['独立任务', '父任务'])

    await parent.find('.expand-btn').trigger('click')
    await flushAsync()
    expect(wrapper.findAll('.task-title').map(t => t.text())).toContain('子任务甲')
  })

  test('节点下拉命令透传 create/edit/delete;copy 提示开发中', async () => {
    const wrapper = mountList()
    const dropdown = wrapper.findAllComponents(ElDropdown)[0]
    dropdown.vm.$emit('command', 'create')
    dropdown.vm.$emit('command', 'edit')
    dropdown.vm.$emit('command', 'delete')
    dropdown.vm.$emit('command', 'copy')
    await flushAsync()

    expect(wrapper.emitted('create')[0][0].id).toBe('p2')
    expect(wrapper.emitted('edit')[0][0].id).toBe('p2')
    expect(wrapper.emitted('delete')[0][0].id).toBe('p2')
    expect(ElMessage.info).toHaveBeenCalledWith('复制功能开发中...')
  })

  test('子任务事件经 TaskNode 逐级上抛', async () => {
    const wrapper = mountList()
    const child = wrapper.findAll('.task-node').find(n => n.find('.task-title').text() === '子任务甲')
    await child.find('.node-content').trigger('click')
    expect(wrapper.emitted('select')).toEqual([['c1']])
  })

  test('子任务的 create/edit 经 TaskNode 逐级上抛(真实下拉链路)', async () => {
    const wrapper = mountList()
    const child = wrapper.findAll('.task-node').find(n => n.find('.task-title').text() === '子任务甲')
    const openMenu = async () => {
      await child.find('.node-actions .el-dropdown > button').trigger('click')
      await flushAsync()
    }
    // ElDropdown 菜单 teleport 到 body;各节点的 popper 都在,取当前可见的那个
    const visibleMenuItems = () =>
      [...document.body.querySelectorAll('.el-popper:not([style*="display: none"]) .el-dropdown-menu__item')]

    await openMenu()
    visibleMenuItems()[0].click() // 创建子任务
    await flushAsync()
    expect(wrapper.emitted('create')[0][0].id).toBe('c1')

    await openMenu()
    visibleMenuItems()[1].click() // 编辑任务
    await flushAsync()
    expect(wrapper.emitted('edit')[0][0].id).toBe('c1')
  })

  test('子任务右键同样打开菜单(逐级上抛)', async () => {
    const wrapper = mountList()
    const child = wrapper.findAll('.task-node').find(n => n.find('.task-title').text() === '子任务甲')
    await child.find('.node-content').trigger('contextmenu', { clientX: 5, clientY: 6 })
    await flushAsync()

    expect(wrapper.find('.context-menu').isVisible()).toBe(true)

    // 菜单动作作用于子任务
    await wrapper.findAll('.context-menu .el-menu-item').find(i => i.text().includes('删除任务')).trigger('click')
    await flushAsync()
    expect(wrapper.emitted('delete')[0][0].id).toBe('c1')
  })
})

describe('TaskList 右键菜单', () => {
  /** 菜单项按文案点击(菜单在组件树内,非 teleport) */
  const clickMenuItem = (wrapper, text) =>
    wrapper.findAll('.context-menu .el-menu-item').find(i => i.text().includes(text)).trigger('click')

  test('节点右键打开菜单,选删除后 emit 并关闭', async () => {
    const wrapper = mountList()
    await wrapper.find('.node-content').trigger('contextmenu', { clientX: 30, clientY: 40 })
    await flushAsync()

    const menu = wrapper.find('.context-menu')
    expect(menu.isVisible()).toBe(true)
    expect(menu.attributes('style')).toContain('left: 30px')
    expect(menu.attributes('style')).toContain('top: 40px')

    await clickMenuItem(wrapper, '删除任务')
    await flushAsync()
    expect(wrapper.emitted('delete')[0][0].id).toBe('p2')
    // jsdom 的 getComputedStyle 不合并内联 display:none,isVisible() 不可信,直接查 style
    expect(wrapper.find('.context-menu').attributes('style')).toContain('display: none')
  })

  test('菜单选择 create/edit 透传;copy 提示开发中', async () => {
    const wrapper = mountList()
    // 每次选择后菜单关闭并清空 task,需重新右键(按标题定位,不依赖排序)
    const parentNode = () => wrapper.findAll('.task-node').find(n => n.find('.task-title').text() === '父任务')
    const reopen = () => parentNode().find('.node-content').trigger('contextmenu', { clientX: 0, clientY: 0 })

    await reopen()
    await clickMenuItem(wrapper, '创建子任务')
    expect(wrapper.emitted('create')[0][0].id).toBe('p1')

    await reopen()
    await clickMenuItem(wrapper, '编辑任务')
    expect(wrapper.emitted('edit')[0][0].id).toBe('p1')

    await reopen()
    await clickMenuItem(wrapper, '复制任务')
    await flushAsync()
    expect(ElMessage.info).toHaveBeenCalledWith('复制功能开发中...')
  })

  test('点击文档任意处隐藏菜单', async () => {
    const wrapper = mountList()
    await wrapper.find('.node-content').trigger('contextmenu', { clientX: 0, clientY: 0 })
    await flushAsync()
    document.dispatchEvent(new MouseEvent('click'))
    await flushAsync()
    // 同上:isVisible() 在 jsdom 下对内联 display:none 不可信
    expect(wrapper.find('.context-menu').attributes('style')).toContain('display: none')
  })
})
