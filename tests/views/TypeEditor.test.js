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

const { ElMessage } = await import('element-plus')
const { default: TypeEditor } = await import('@/views/Workspace/TaskConfig/TypeEditor.vue')
const { default: AttributeBuilder } = await import('@/views/Workspace/TaskConfig/AttributeBuilder.vue')
const { default: StateMachine } = await import('@/views/Workspace/TaskConfig/StateMachine.vue')

beforeEach(() => {
  vi.clearAllMocks()
  document.body.replaceChildren()
})

const makeType = (overrides = {}) => ({
  id: 'tt1',
  name: '开发任务',
  icon: '💻',
  color: '#409eff',
  description: '',
  isActive: true,
  updatedAt: '2024-01-01T00:00:00Z',
  attributes: [],
  statuses: [
    { key: 'todo', label: '待办', type: 'initial', color: '#409eff', position: { x: 0, y: 0 } },
    { key: 'done', label: '已完成', type: 'final', color: '#67c23a', position: { x: 200, y: 0 } }
  ],
  transitions: [],
  allowedChildTypes: [],
  ...overrides
})

const mountEditor = (type = makeType(), allTypes = []) =>
  mountView(TypeEditor, { props: { type, allTypes } })

describe('TypeEditor 渲染', () => {
  test('显示名称/图标/启用状态/修改时间', () => {
    const wrapper = mountEditor()
    expect(wrapper.find('.type-name').text()).toBe('开发任务')
    expect(wrapper.text()).toContain('已启用')
    expect(wrapper.text()).toContain('最后修改')
  })

  test('禁用状态与空修改时间', () => {
    const wrapper = mountEditor(makeType({ isActive: false, updatedAt: null }))
    expect(wrapper.text()).toContain('已禁用')
    expect(wrapper.find('.update-time').text()).toBe('最后修改：')
  })

  test('修改名称即时 emit update', async () => {
    const wrapper = mountEditor()
    await wrapper.find('input[placeholder="请输入任务类型名称"]').setValue('测试任务')

    const updates = wrapper.emitted('update')
    expect(updates.at(-1)[0].name).toBe('测试任务')
  })

  test('深拷贝隔离:编辑不污染传入对象', async () => {
    const type = makeType()
    const wrapper = mountEditor(type)
    await wrapper.find('input[placeholder="请输入任务类型名称"]').setValue('改名')

    expect(type.name).toBe('开发任务')
  })
})

describe('TypeEditor 保存校验', () => {
  const clickSave = (w) =>
    w.findAll('.editor-actions button').find(b => b.text().includes('保存')).trigger('click')

  test('名称为空时警告', async () => {
    const wrapper = mountEditor(makeType({ name: ' ' }))
    await clickSave(wrapper)
    expect(ElMessage.warning).toHaveBeenCalledWith('请输入任务类型名称')
    expect(wrapper.emitted('save')).toBeUndefined()
  })

  test('无状态时警告', async () => {
    const wrapper = mountEditor(makeType({ statuses: [] }))
    await clickSave(wrapper)
    expect(ElMessage.warning).toHaveBeenCalledWith('请至少定义一个状态')
  })

  test('缺初始状态时警告', async () => {
    const wrapper = mountEditor(makeType({
      statuses: [{ key: 'done', label: '完', type: 'final', position: { x: 0, y: 0 } }]
    }))
    await clickSave(wrapper)
    expect(ElMessage.warning).toHaveBeenCalledWith('请至少定义一个初始状态')
  })

  test('缺最终状态时警告', async () => {
    const wrapper = mountEditor(makeType({
      statuses: [{ key: 'todo', label: '始', type: 'initial', position: { x: 0, y: 0 } }]
    }))
    await clickSave(wrapper)
    expect(ElMessage.warning).toHaveBeenCalledWith('请至少定义一个最终状态')
  })

  test('合法时 emit save', async () => {
    const wrapper = mountEditor()
    await clickSave(wrapper)
    const saved = wrapper.emitted('save')
    expect(saved).toBeTruthy()
    expect(saved[0][0].name).toBe('开发任务')
  })
})

describe('TypeEditor 子组件协同', () => {
  test('属性定义 tab 内的 AttributeBuilder 更新透传 emit', async () => {
    const wrapper = mountEditor()
    const builder = wrapper.findComponent(AttributeBuilder)
    expect(builder.exists()).toBe(true)

    builder.vm.$emit('update', [{ key: 'a1', label: '新属性' }])
    await flushAsync()

    const updates = wrapper.emitted('update')
    expect(updates.at(-1)[0].attributes).toEqual([{ key: 'a1', label: '新属性' }])
  })

  test('状态机 tab 内的 StateMachine 更新透传 emit', async () => {
    const wrapper = mountEditor()
    const machine = wrapper.findComponent(StateMachine)
    expect(machine.exists()).toBe(true)

    machine.vm.$emit('update-statuses', [{ key: 'x', position: { x: 0, y: 0 } }])
    machine.vm.$emit('update-transitions', [{ id: 't9' }])
    await flushAsync()

    const updates = wrapper.emitted('update')
    expect(updates.at(-2)[0].statuses).toEqual([{ key: 'x', position: { x: 0, y: 0 } }])
    expect(updates.at(-1)[0].transitions).toEqual([{ id: 't9' }])
  })
})

describe('TypeEditor 图标选择器', () => {
  test('选择图标并确认后 emit', async () => {
    const wrapper = mountEditor()
    await wrapper.findAll('.icon-input button')[0].trigger('click')
    await flushAsync()

    // 按字符选图标,不依赖图标表顺序
    const target = wrapper.findAll('.icon-item').find(i => i.text() === '🎯')
    await target.trigger('click')
    await wrapper.findAll('.el-dialog__footer button').at(-1).trigger('click')
    await flushAsync()

    const updates = wrapper.emitted('update')
    expect(updates.at(-1)[0].icon).toBe('🎯')
  })
})

describe('TypeEditor 子任务限制', () => {
  const ALL = [
    { id: 'tt1', name: '开发任务', icon: '💻' },
    { id: 'tt2', name: '测试任务', icon: '🧪' }
  ]

  test('渲染全部类型,自身带标记', async () => {
    const wrapper = mountEditor(makeType(), ALL)
    await wrapper.findAll('.el-tabs__item').find(t => t.text().includes('子任务限制')).trigger('click')
    await flushAsync()

    const text = wrapper.text()
    expect(text).toContain('测试任务')
    expect(text).toContain('自身')
  })

  test('无可用类型时显示空态', async () => {
    const wrapper = mountEditor(makeType(), [])
    await wrapper.findAll('.el-tabs__item').find(t => t.text().includes('子任务限制')).trigger('click')
    await flushAsync()

    expect(wrapper.text()).toContain('没有可用的任务类型')
  })

  test('勾选子任务类型触发 emit', async () => {
    const wrapper = mountEditor(makeType(), ALL)
    await wrapper.findAll('.el-tabs__item').find(t => t.text().includes('子任务限制')).trigger('click')
    await flushAsync()

    await wrapper.find('.child-type-grid input[type="checkbox"]').setValue(true)
    await flushAsync()

    const updates = wrapper.emitted('update')
    expect(updates.at(-1)[0].allowedChildTypes).toContain('tt1')
  })
})

describe('TypeEditor 其他', () => {
  test('预览按钮提示开发中', async () => {
    const wrapper = mountEditor()
    await wrapper.findAll('.editor-actions button')[0].trigger('click')
    expect(ElMessage.info).toHaveBeenCalledWith('预览功能开发中...')
  })

  test('props.type 变化时重建本地副本', async () => {
    const wrapper = mountEditor()
    await wrapper.setProps({ type: makeType({ name: '运维任务' }) })
    await flushAsync()

    expect(wrapper.find('.type-name').text()).toBe('运维任务')
  })
})
