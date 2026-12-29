import { describe, test, expect, beforeEach, vi } from 'vitest'
import { mountView, flushAsync } from '../helpers/mountApp.js'

vi.mock('element-plus', async (importOriginal) => {
  const actual = await importOriginal()
  const { createMessageStubs } = await import('../helpers/messageStubs.js')
  return { ...actual, ...createMessageStubs() }
})

const { default: TaskCard } = await import('@/views/Workspace/TaskBoard/TaskCard.vue')

beforeEach(() => {
  vi.clearAllMocks()
  document.body.replaceChildren()
})

const TASK_TYPE = {
  id: 'tt1', name: '开发任务', icon: '💻',
  attributes: [
    { key: 'priority', label: '优先级', type: 'select' },
    { key: 'deadline', label: '截止', type: 'date' },
    { key: 'env', label: '环境', type: 'text' }
  ]
}

const makeTask = (overrides = {}) => ({
  id: 'task-1', title: '实现登录', description: '', status: 'doing',
  assignee: '张三', progress: 0, budget: 0, remainingBudget: 0,
  hasChildren: false, updatedAt: new Date().toISOString(),
  attributes: {}, ...overrides
})

const mountCard = (task = makeTask(), props = {}) =>
  mountView(TaskCard, { props: { task, taskType: TASK_TYPE, ...props } })

describe('TaskCard 渲染', () => {
  test('标题/负责人/默认图标', () => {
    const wrapper = mountCard()
    expect(wrapper.find('.card-title').text()).toBe('实现登录')
    expect(wrapper.find('.assignee-name').text()).toBe('张三')
    expect(wrapper.find('.icon-emoji').text()).toBe('💻')
  })

  test('taskType 缺失时图标回退 📝', () => {
    const wrapper = mountCard(makeTask(), { taskType: null })
    expect(wrapper.find('.icon-emoji').text()).toBe('📝')
  })

  test('描述超过 60 字截断加省略号', () => {
    const wrapper = mountCard(makeTask({ description: '长'.repeat(100) }))
    expect(wrapper.find('.card-description').text()).toBe('长'.repeat(60) + '...')
  })

  test('未分配负责人显示占位', () => {
    const wrapper = mountCard(makeTask({ assignee: '' }))
    expect(wrapper.find('.assignee-name').text()).toBe('未分配')
    expect(wrapper.find('.assignee-avatar').text()).toBe('?')
  })

  test('进度大于 0 时显示进度条', () => {
    expect(mountCard(makeTask({ progress: 0 })).find('.card-progress').exists()).toBe(false)
    expect(mountCard(makeTask({ progress: 40 })).find('.progress-value').text()).toBe('40%')
  })

  test('预算区显示剩余与使用率,超 80% 告警', () => {
    const warn = mountCard(makeTask({ budget: 1000, remainingBudget: 100 }))
    expect(warn.find('.budget-warning').exists()).toBe(true)
    expect(warn.find('.budget-used').attributes('style')).toContain('width: 90%')

    const ok = mountCard(makeTask({ budget: 1000, remainingBudget: 800 }))
    expect(ok.find('.budget-warning').exists()).toBe(false)
  })

  test('有子任务时显示数量指示器', () => {
    const wrapper = mountCard(makeTask({ hasChildren: true }), { childrenCount: 3 })
    expect(wrapper.find('.children-indicator').text()).toContain('3')
  })
})

describe('TaskCard 优先级与状态样式', () => {
  test('优先级标签文案与类型映射', () => {
    const high = mountCard(makeTask({ attributes: { priority: 'high' } }))
    expect(high.find('.priority-tag').text()).toBe('高')
    expect(high.classes()).toContain('is-urgent')

    const low = mountCard(makeTask({ attributes: { priority: 'low' } }))
    expect(low.find('.priority-tag').text()).toBe('低')
    expect(low.classes()).not.toContain('is-urgent')

    const unknown = mountCard(makeTask({ attributes: { priority: 'p99' } }))
    expect(unknown.find('.priority-tag').text()).toBe('p99')
  })

  test('截止日期已过标记 is-overdue', () => {
    const overdue = mountCard(makeTask({ attributes: { deadline: '2000-01-01' } }))
    expect(overdue.classes()).toContain('is-overdue')

    const future = mountCard(makeTask({ attributes: { deadline: '2999-01-01' } }))
    expect(future.classes()).not.toContain('is-overdue')
  })

  test('selected 标记 is-selected', () => {
    expect(mountCard(makeTask(), { selected: true }).classes()).toContain('is-selected')
  })
})

describe('TaskCard 自定义属性标签', () => {
  test('最多显示 2 个,超出显示 +N 更多', () => {
    const wrapper = mountCard(makeTask({
      attributes: { priority: 'high', deadline: '2024-01-15', env: 'prod' }
    }))
    expect(wrapper.findAll('.attr-tag')).toHaveLength(2)
    expect(wrapper.find('.more-attrs').text()).toBe('+1 更多')
  })

  test('空串与 0/false 都是合法值,照常显示', () => {
    const wrapper = mountCard(makeTask({
      attributes: { priority: '', deadline: '2024-01-15', env: 'prod' }
    }))
    // '' 是用户明确填写的值,只隐藏 null/undefined
    const tags = wrapper.findAll('.attr-tag')
    expect(tags).toHaveLength(2)
    expect(tags[0].text()).toContain('优先级')
    expect(tags[0].text()).toContain(':')
  })

  test('null/undefined 的属性不显示', () => {
    const wrapper = mountCard(makeTask({
      attributes: { priority: null, deadline: '2024-01-15', env: 'prod' }
    }))
    const tags = wrapper.findAll('.attr-tag')
    expect(tags).toHaveLength(2) // priority 被排除,deadline/env 保留
    expect(tags[0].text()).toContain('截止')
  })

  test('date 类型值格式化为本地日期', () => {
    const wrapper = mountCard(makeTask({ attributes: { deadline: '2024-01-15' } }))
    expect(wrapper.find('.attr-tag').text()).toContain(new Date('2024-01-15').toLocaleDateString())
  })

  test('无匹配属性值时不渲染标签区', () => {
    const wrapper = mountCard(makeTask({ attributes: {} }))
    expect(wrapper.find('.card-attributes').exists()).toBe(false)
  })
})

describe('TaskCard 相对时间', () => {
  const rel = (ms) => new Date(Date.now() - ms).toISOString()

  test('刚刚/N分钟前/N小时前/N天前/更早日期', () => {
    expect(mountCard(makeTask({ updatedAt: rel(10 * 1000) })).find('.update-time').text()).toBe('刚刚')
    expect(mountCard(makeTask({ updatedAt: rel(5 * 60 * 1000) })).find('.update-time').text()).toBe('5分钟前')
    expect(mountCard(makeTask({ updatedAt: rel(3 * 3600 * 1000) })).find('.update-time').text()).toBe('3小时前')
    expect(mountCard(makeTask({ updatedAt: rel(2 * 86400 * 1000) })).find('.update-time').text()).toBe('2天前')
    const old = mountCard(makeTask({ updatedAt: rel(30 * 86400 * 1000) }))
    expect(old.find('.update-time').text()).toBe(new Date(rel(30 * 86400 * 1000)).toLocaleDateString())
    expect(mountCard(makeTask({ updatedAt: null })).find('.update-time').text()).toBe('-')
  })
})

describe('TaskCard 交互', () => {
  test('点击 emit click', async () => {
    const wrapper = mountCard()
    await wrapper.trigger('click')
    expect(wrapper.emitted('click')[0][0].id).toBe('task-1')
  })

  test('拖拽开始/结束 emit 并切换 is-dragging 样式', async () => {
    const dataTransfer = { effectAllowed: '', setData: vi.fn() }
    const wrapper = mountCard()
    await wrapper.trigger('dragstart', { dataTransfer })
    await flushAsync()

    expect(wrapper.emitted('drag-start')[0][0].id).toBe('task-1')
    expect(dataTransfer.setData).toHaveBeenCalledWith('text/plain', 'task-1')
    expect(wrapper.classes()).toContain('is-dragging')
    expect(wrapper.find('.drag-indicator').exists()).toBe(true)

    await wrapper.trigger('dragend')
    await flushAsync()
    expect(wrapper.emitted('drag-end')).toBeTruthy()
    expect(wrapper.classes()).not.toContain('is-dragging')
  })
})
