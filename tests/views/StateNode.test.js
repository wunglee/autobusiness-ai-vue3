import { describe, test, expect, beforeEach, vi } from 'vitest'
import { mountView, flushAsync } from '../helpers/mountApp.js'

vi.mock('element-plus', async (importOriginal) => {
  const actual = await importOriginal()
  const { createMessageStubs } = await import('../helpers/messageStubs.js')
  return { ...actual, ...createMessageStubs() }
})

const { default: StateNode } = await import('@/views/Workspace/TaskConfig/StateNode.vue')

beforeEach(() => {
  vi.clearAllMocks()
  document.body.replaceChildren()
})

const makeStatus = (overrides = {}) => ({
  key: 'todo', label: '待办', type: 'normal', color: '#409eff',
  position: { x: 100, y: 50 }, ...overrides
})

const mountNode = (status = makeStatus(), { selected = false, allStatuses = [] } = {}) =>
  mountView(StateNode, { props: { status, selected, allStatuses } })

describe('StateNode 渲染', () => {
  test('显示标签/位置/颜色,普通类型无徽标', () => {
    const wrapper = mountNode()
    expect(wrapper.find('.state-label').text()).toBe('待办')
    expect(wrapper.find('.state-type-badge').exists()).toBe(false)
    const style = wrapper.find('.state-node').attributes('style')
    expect(style).toContain('left: 100px')
    expect(style).toContain('top: 50px')
  })

  test('初始状态显示初始徽标,最终状态显示最终徽标', () => {
    expect(mountNode(makeStatus({ type: 'initial' })).find('.state-type-badge').text()).toBe('初始')
    expect(mountNode(makeStatus({ type: 'final' })).find('.state-type-badge').text()).toBe('最终')
  })

  test('未选中时不显示悬浮操作', () => {
    expect(mountNode().find('.floating-actions').exists()).toBe(false)
  })

  test('选中时显示编辑/删除/连接三个悬浮按钮', () => {
    const wrapper = mountNode(makeStatus(), { selected: true })
    expect(wrapper.findAll('.floating-actions button')).toHaveLength(3)
  })

  test('缺省颜色回退 #409eff', () => {
    const wrapper = mountNode(makeStatus({ color: undefined }))
    expect(wrapper.find('.state-node').attributes('style')).toContain('rgb(64, 158, 255)')
  })
})

describe('StateNode 点击与悬浮操作', () => {
  test('点击节点 emit select', async () => {
    const wrapper = mountNode()
    await wrapper.find('.state-node').trigger('click')
    expect(wrapper.emitted('select')[0][0].key).toBe('todo')
  })

  test('编辑按钮 emit edit 且不冒泡为 select', async () => {
    const wrapper = mountNode(makeStatus(), { selected: true })
    await wrapper.findAll('.floating-actions button')[0].trigger('click')
    expect(wrapper.emitted('edit')).toBeTruthy()
    expect(wrapper.emitted('select')).toBeUndefined()
  })

  test('删除普通节点 emit delete', async () => {
    const wrapper = mountNode(makeStatus(), { selected: true })
    await wrapper.findAll('.floating-actions button')[1].trigger('click')
    expect(wrapper.emitted('delete')[0][0].key).toBe('todo')
  })

  test('唯一的初始状态禁止删除(按钮 disabled 拦截)', async () => {
    const status = makeStatus({ type: 'initial' })
    const wrapper = mountNode(status, { selected: true, allStatuses: [status] })
    const delBtn = wrapper.findAll('.floating-actions button')[1]
    expect(delBtn.attributes('disabled')).toBeDefined()

    await delBtn.trigger('click')
    expect(wrapper.emitted('delete')).toBeUndefined()
  })

  test('存在多个初始状态时允许删除', async () => {
    const status = makeStatus({ type: 'initial' })
    const other = makeStatus({ key: 'init2', type: 'initial' })
    const wrapper = mountNode(status, { selected: true, allStatuses: [status, other] })
    await wrapper.findAll('.floating-actions button')[1].trigger('click')
    expect(wrapper.emitted('delete')).toBeTruthy()
  })

  test('连接按钮 emit start-connect;终止状态被禁用且警告', async () => {
    const normal = mountNode(makeStatus(), { selected: true })
    await normal.findAll('.floating-actions button')[2].trigger('mousedown')
    expect(normal.emitted('start-connect')).toBeTruthy()

    const final = mountNode(makeStatus({ type: 'final' }), { selected: true })
    const connectBtn = final.findAll('.floating-actions button')[2]
    expect(connectBtn.attributes('disabled')).toBeDefined()
  })
})

describe('StateNode 拖拽', () => {
  test('mousedown 开始拖拽,mouseup 后 emit 钳制在画布内的最终位置', async () => {
    const wrapper = mountNode(makeStatus())
    await wrapper.find('.state-node').trigger('mousedown', { clientX: 110, clientY: 60 })
    expect(wrapper.find('.state-node').classes()).toContain('dragging')

    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 210, clientY: 160 }))
    await flushAsync()
    // jsdom 画布矩形全 0 → 节点钳制到 (0,0),虚框偏移 = 钳制后位置 - 原位置 = (-100,-50)
    const ghostStyle = wrapper.find('.drag-ghost').attributes('style')
    expect(ghostStyle).toContain('left: -100px')
    expect(ghostStyle).toContain('top: -50px')

    document.dispatchEvent(new MouseEvent('mouseup', { clientX: 210, clientY: 160 }))
    await flushAsync()

    // jsdom 画布 getBoundingClientRect 全 0 → 位置被钳制到 {0,0}
    const moved = wrapper.emitted('move')
    expect(moved).toBeTruthy()
    expect(moved[0][1]).toEqual({ x: 0, y: 0 })
    expect(wrapper.find('.state-node').classes()).not.toContain('dragging')
  })

  test('从悬浮按钮按下不触发拖拽', async () => {
    const wrapper = mountNode(makeStatus(), { selected: true })
    await wrapper.findAll('.floating-actions button')[0].trigger('mousedown')
    expect(wrapper.find('.state-node').classes()).not.toContain('dragging')
  })

  test('卸载后全局监听被清理(再次移动鼠标不 emit)', async () => {
    const wrapper = mountNode(makeStatus())
    await wrapper.find('.state-node').trigger('mousedown', { clientX: 0, clientY: 0 })
    wrapper.unmount()
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 50, clientY: 50 }))
    document.dispatchEvent(new MouseEvent('mouseup', { clientX: 50, clientY: 50 }))
    // 监听器若泄漏,mouseup 会 emit move
    expect(wrapper.emitted('move')).toBeUndefined()
  })
})
