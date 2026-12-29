import { describe, test, expect, beforeEach, vi } from 'vitest'
import { mountView, flushAsync } from '../helpers/mountApp.js'

vi.mock('element-plus', async (importOriginal) => {
  const actual = await importOriginal()
  const { createMessageStubs } = await import('../helpers/messageStubs.js')
  return { ...actual, ...createMessageStubs() }
})

const { ElMessage, ElMessageBox } = await import('element-plus')
const { default: TransitionEditor } = await import('@/views/Workspace/TaskConfig/TransitionEditor.vue')

beforeEach(() => {
  vi.clearAllMocks()
  document.body.replaceChildren()
})

const STATUSES = [
  { key: 'todo', label: '待办', type: 'initial' },
  { key: 'doing', label: '进行中', type: 'normal' },
  { key: 'done', label: '已完成', type: 'final' }
]

const makeTransition = (overrides = {}) => ({
  id: 't1',
  name: '待办 → 进行中',
  fromStatus: 'todo',
  toStatus: 'doing',
  triggerInstances: [],
  ...overrides
})

const mountEditor = (transition = makeTransition()) =>
  mountView(TransitionEditor, { props: { transition, statuses: STATUSES } })

describe('TransitionEditor 渲染', () => {
  test('显示转换名称与起止状态标签', () => {
    const wrapper = mountEditor()
    expect(wrapper.find('.editor-header h6').text()).toBe('待办 → 进行中')
    expect(wrapper.find('.editor-header .el-tag').text()).toBe('待办 → 进行中')
  })

  test('起止状态不存在时标签优雅降级', () => {
    const wrapper = mountEditor(makeTransition({ fromStatus: 'ghost', toStatus: 'void' }))
    // 可选链渲染为空文本(text() 会 trim,所以是裸箭头,不含 undefined)
    expect(wrapper.find('.editor-header .el-tag').text()).toBe('→')
  })

  test('无条件实例显示「无触发条件 - 自动触发」', () => {
    const wrapper = mountEditor(makeTransition({
      triggerInstances: [{ name: '自动推进', triggerType: 'time', enabled: true, conditions: [], executionTiming: 'immediate' }]
    }))
    expect(wrapper.text()).toContain('无触发条件 - 自动触发')
  })

  test('条件按「属性 操作符 值」渲染,操作符转中文', () => {
    const wrapper = mountEditor(makeTransition({
      triggerInstances: [{
        name: '高优推进', triggerType: 'condition', enabled: true, executionTiming: 'immediate',
        conditions: [{ attribute: 'priority', operator: 'gte', value: '8' }]
      }]
    }))
    const item = wrapper.find('.condition-item')
    expect(item.text()).toContain('优先级')
    expect(item.text()).toContain('大于等于')
    expect(item.text()).toContain('8')
  })

  test('禁用实例显示已禁用标签;未知类型原样显示', () => {
    const wrapper = mountEditor(makeTransition({
      triggerInstances: [
        { name: '停用的', triggerType: 'event', enabled: false, conditions: [], executionTiming: 'immediate' },
        { name: '未知类型', triggerType: 'alien', enabled: true, conditions: [], executionTiming: 'immediate' }
      ]
    }))
    expect(wrapper.text()).toContain('已禁用')
    expect(wrapper.text()).toContain('alien')
  })

  test('延迟执行的实例显示延迟时间输入', () => {
    const wrapper = mountEditor(makeTransition({
      triggerInstances: [{ name: '延时', triggerType: 'time', enabled: true, conditions: [], executionTiming: 'delayed', delayMinutes: 30 }]
    }))
    expect(wrapper.find('.execution-config').text()).toContain('延迟时间')
    expect(wrapper.find('.execution-config').text()).toContain('分钟')
  })
})

describe('TransitionEditor 基本信息编辑', () => {
  test('修改名称即时 emit update', async () => {
    const wrapper = mountEditor()
    await wrapper.find('input[placeholder="请输入转换名称"]').setValue('开始处理')

    const updates = wrapper.emitted('update')
    expect(updates).toBeTruthy()
    expect(updates.at(-1)[0].name).toBe('开始处理')
  })

  test('保存更改 emit 并提示', async () => {
    const wrapper = mountEditor()
    await wrapper.findAll('.editor-footer button').at(-1).trigger('click')

    const updates = wrapper.emitted('update')
    expect(updates).toHaveLength(1)
    expect(updates[0][0]).toMatchObject({ id: 't1', name: '待办 → 进行中', fromStatus: 'todo', toStatus: 'doing' })
    expect(ElMessage.success).toHaveBeenCalledWith('转换规则已保存')
  })

  test('删除转换按钮直接 emit delete', async () => {
    const wrapper = mountEditor()
    await wrapper.findAll('.editor-footer button')[0].trigger('click')

    expect(wrapper.emitted('delete')).toEqual([['t1']])
  })

  test('props 变化时本地副本同步', async () => {
    const wrapper = mountEditor()
    await wrapper.setProps({ transition: makeTransition({ name: '改名了' }) })
    await flushAsync()

    expect(wrapper.find('input[placeholder="请输入转换名称"]').element.value).toBe('改名了')
  })
})

describe('TransitionEditor 触发器配置对话框', () => {
  const openDialog = async (wrapper) => {
    await wrapper.findAll('.section-header button')[0].trigger('click')
    await flushAsync()
  }

  test('名称为空时报错', async () => {
    const wrapper = mountEditor()
    await openDialog(wrapper)
    await wrapper.findAll('.el-dialog__footer button').at(-1).trigger('click')

    expect(ElMessage.error).toHaveBeenCalledWith('请输入触发器配置名称')
  })

  test('未选候选触发器时报错', async () => {
    const wrapper = mountEditor()
    await openDialog(wrapper)
    await wrapper.find('.el-dialog input[placeholder="请输入触发器配置名称"]').setValue('每日检查')
    await wrapper.findAll('.el-dialog__footer button').at(-1).trigger('click')

    expect(ElMessage.error).toHaveBeenCalledWith('请至少选择一个候选触发器')
  })

  test('勾选触发器并保存:实例追加并 emit', async () => {
    const wrapper = mountEditor()
    await openDialog(wrapper)
    await wrapper.find('.el-dialog input[placeholder="请输入触发器配置名称"]').setValue('每日检查')
    await wrapper.find('.trigger-option input[type="checkbox"]').setValue(true)
    await wrapper.findAll('.el-dialog__footer button').at(-1).trigger('click')
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('触发器配置已添加')
    const updates = wrapper.emitted('update')
    expect(updates.at(-1)[0].triggerInstances).toHaveLength(1)
    expect(updates.at(-1)[0].triggerInstances[0].name).toBe('每日检查')
  })

  test('添加条件与删除条件', async () => {
    const wrapper = mountEditor()
    await openDialog(wrapper)
    const addCondBtn = wrapper.findAll('.el-dialog button').find(b => b.text().includes('添加条件'))
    await addCondBtn.trigger('click')
    await flushAsync()
    expect(wrapper.findAll('.condition-builder-item')).toHaveLength(1)

    await wrapper.find('.condition-builder-item button').trigger('click')
    await flushAsync()
    expect(wrapper.findAll('.condition-builder-item')).toHaveLength(0)
  })

  test('编辑已有实例:回填并更新', async () => {
    const wrapper = mountEditor(makeTransition({
      triggerInstances: [{ name: '旧配置', triggerType: 'time', enabled: true, conditions: [], executionTiming: 'immediate', selectedTriggers: [1] }]
    }))
    await wrapper.findAll('.instance-actions button')[0].trigger('click')
    await flushAsync()

    expect(wrapper.find('.el-dialog__title').text()).toBe('编辑触发器配置')
    expect(wrapper.find('.el-dialog input[placeholder="请输入触发器配置名称"]').element.value).toBe('旧配置')

    await wrapper.find('.el-dialog input[placeholder="请输入触发器配置名称"]').setValue('新配置')
    await wrapper.findAll('.el-dialog__footer button').at(-1).trigger('click')
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('触发器配置已更新')
    expect(wrapper.emitted('update').at(-1)[0].triggerInstances[0].name).toBe('新配置')
  })

  test('编辑后取消:不污染原实例(深拷贝)', async () => {
    const wrapper = mountEditor(makeTransition({
      triggerInstances: [{ name: '原配置', triggerType: 'time', enabled: true, conditions: [], executionTiming: 'immediate', selectedTriggers: [1] }]
    }))
    await wrapper.findAll('.instance-actions button')[0].trigger('click')
    await flushAsync()

    // 添加一个条件后取消
    const addCondBtn = wrapper.findAll('.el-dialog button').find(b => b.text().includes('添加条件'))
    await addCondBtn.trigger('click')
    await wrapper.findAll('.el-dialog__footer button')[0].trigger('click') // 取消
    await flushAsync()

    // 浅拷贝共享引用时,原实例的 conditions 已被污染(取消失效)
    const emitted = wrapper.emitted('update') ?? []
    const last = emitted.at(-1)?.[0]
    if (last) {
      expect(last.triggerInstances[0].conditions).toHaveLength(0)
    }
    // 无 update 发出且实例未被污染——断言通过 props 传回的实例条件仍为空
    expect(wrapper.props('transition').triggerInstances[0].conditions).toHaveLength(0)
  })

  test('删除实例:确认后移除并 emit', async () => {
    const wrapper = mountEditor(makeTransition({
      triggerInstances: [{ name: '将被删', triggerType: 'time', enabled: true, conditions: [], executionTiming: 'immediate' }]
    }))
    await wrapper.findAll('.instance-actions button')[1].trigger('click')
    await flushAsync()

    expect(ElMessageBox.confirm).toHaveBeenCalled()
    expect(ElMessage.success).toHaveBeenCalledWith('触发器配置已删除')
    expect(wrapper.emitted('update').at(-1)[0].triggerInstances).toHaveLength(0)
  })

  test('取消删除实例:保持不变', async () => {
    ElMessageBox.confirm.mockRejectedValueOnce(new Error('cancel'))
    const wrapper = mountEditor(makeTransition({
      triggerInstances: [{ name: '幸存', triggerType: 'time', enabled: true, conditions: [], executionTiming: 'immediate' }]
    }))
    await wrapper.findAll('.instance-actions button')[1].trigger('click')
    await flushAsync()

    expect(wrapper.emitted('update')).toBeUndefined()
  })
})
