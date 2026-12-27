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
const { default: StateMachine } = await import('@/views/Workspace/TaskConfig/StateMachine.vue')
const { default: StateNode } = await import('@/views/Workspace/TaskConfig/StateNode.vue')

beforeEach(async () => {
  await storage.__seed()
  vi.clearAllMocks()
  document.body.replaceChildren()
})

const STATUSES = () => [
  { key: 'todo', label: '待办', type: 'initial', color: '#409eff', description: '', position: { x: 0, y: 0 } },
  { key: 'doing', label: '进行中', type: 'normal', color: '#e6a23c', description: '', position: { x: 200, y: 0 } },
  { key: 'done', label: '已完成', type: 'final', color: '#67c23a', description: '', position: { x: 400, y: 0 } }
]
const TRANSITIONS = () => [
  { id: 't1', name: '待办 → 进行中', fromStatus: 'todo', toStatus: 'doing', triggers: [], actions: [] }
]

function mountMachine(overrides = {}) {
  return mountView(StateMachine, {
    props: { statuses: STATUSES(), transitions: TRANSITIONS(), ...overrides }
  })
}

/** 打开「创建状态」对话框 */
async function openCreateDialog(wrapper) {
  await wrapper.findAll('.machine-tools button')[0].trigger('click')
  await flushAsync()
}

/** 从 start-connect 到 mouseup 完成一次拖拽连线 */
async function dragConnect(wrapper, source, mouseX, mouseY) {
  const node = wrapper.findAllComponents(StateNode)
    .find(n => n.props('status').key === source.key)
  node.vm.$emit('start-connect', source, { clientX: 50, clientY: 30 })
  await flushAsync()
  await wrapper.find('.machine-canvas').trigger('mousemove', { clientX: mouseX, clientY: mouseY })
  await wrapper.find('.machine-canvas').trigger('mouseup', { clientX: mouseX, clientY: mouseY })
  await flushAsync()
}

describe('StateMachine 渲染', () => {
  test('渲染全部状态节点与连接线路径', () => {
    const wrapper = mountMachine()

    expect(wrapper.findAllComponents(StateNode)).toHaveLength(3)
    expect(wrapper.findAll('.transition-path')).toHaveLength(1)
  })

  test('转换两端状态缺失时该连接线被过滤', () => {
    const wrapper = mountMachine({
      transitions: [
        ...TRANSITIONS(),
        { id: 't-bad', name: '幽灵', fromStatus: 'todo', toStatus: 'ghost', triggers: [], actions: [] }
      ]
    })
    expect(wrapper.findAll('.transition-path')).toHaveLength(1)
  })

  test('连线两端布局:水平距离大时走水平连接点', () => {
    const wrapper = mountMachine()
    const path = wrapper.find('.transition-path').attributes('d')
    // todo(右边缘 x=100,垂直中心 y=30) → doing(左边缘 x=200,y=30)
    expect(path).toBe('M 100 30 L 200 30')
  })

  test('垂直布局时走垂直连接点', () => {
    const vertical = STATUSES().map((s, i) => ({ ...s, position: { x: 0, y: i * 200 } }))
    const wrapper = mountMachine({ statuses: vertical })
    // todo 底边中点 (50,60) → doing 顶边中点 (50,200)
    expect(wrapper.find('.transition-path').attributes('d')).toBe('M 50 60 L 50 200')
  })
})

describe('StateMachine 状态创建对话框', () => {
  test('名称为空时报错且不创建', async () => {
    const wrapper = mountMachine()
    await openCreateDialog(wrapper)
    await wrapper.findAll('.el-dialog__footer button').at(-1).trigger('click')
    await flushAsync()

    expect(ElMessage.error).toHaveBeenCalledWith('请输入状态名称')
    expect(wrapper.emitted('update-statuses')).toBeUndefined()
  })

  test('键名为空时报错', async () => {
    const wrapper = mountMachine()
    await openCreateDialog(wrapper)
    await wrapper.find('.el-dialog input[placeholder="请输入状态名称"]').setValue('评审中')
    await wrapper.findAll('.el-dialog__footer button').at(-1).trigger('click')
    await flushAsync()

    expect(ElMessage.error).toHaveBeenCalledWith('请输入状态键名')
    expect(wrapper.emitted('update-statuses')).toBeUndefined()
  })

  test('键名重复时报错', async () => {
    const wrapper = mountMachine()
    await openCreateDialog(wrapper)
    await wrapper.find('.el-dialog input[placeholder="请输入状态名称"]').setValue('再来一个')
    const keyInput = wrapper.find('.el-dialog input[placeholder="英文键名，如：in_progress"]')
    await keyInput.setValue('doing')
    await keyInput.trigger('input')
    await wrapper.findAll('.el-dialog__footer button').at(-1).trigger('click')
    await flushAsync()

    expect(ElMessage.error).toHaveBeenCalledWith('状态键名已存在')
  })

  test('键名输入自动过滤非法字符并转小写', async () => {
    const wrapper = mountMachine()
    await openCreateDialog(wrapper)
    const keyInput = wrapper.find('.el-dialog input[placeholder="英文键名，如：in_progress"]')
    await keyInput.setValue('In-Review!')
    await keyInput.trigger('input')
    await flushAsync()

    expect(keyInput.element.value).toBe('inreview')
  })

  test('合法填写后创建成功并 emit', async () => {
    const wrapper = mountMachine()
    await openCreateDialog(wrapper)
    await wrapper.find('.el-dialog input[placeholder="请输入状态名称"]').setValue('评审中')
    const keyInput = wrapper.find('.el-dialog input[placeholder="英文键名，如：in_progress"]')
    await keyInput.setValue('review')
    await keyInput.trigger('input')
    await wrapper.findAll('.el-dialog__footer button').at(-1).trigger('click')
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('状态已创建')
    const emitted = wrapper.emitted('update-statuses')
    expect(emitted).toBeTruthy()
    const statuses = emitted.at(-1)[0]
    expect(statuses).toHaveLength(4)
    expect(statuses.at(-1).key).toBe('review')
    expect(wrapper.findAllComponents(StateNode)).toHaveLength(4)
  })
})

describe('StateMachine 状态编辑与删除', () => {
  test('编辑已有状态并保存', async () => {
    const wrapper = mountMachine()
    const node = wrapper.findAllComponents(StateNode).find(n => n.props('status').key === 'doing')
    node.vm.$emit('edit', node.props('status'))
    await flushAsync()

    expect(wrapper.find('.el-dialog__title').text()).toBe('编辑状态')
    await wrapper.find('.el-dialog input[placeholder="请输入状态名称"]').setValue('开发中')
    await wrapper.findAll('.el-dialog__footer button').at(-1).trigger('click')
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('状态已更新')
    const statuses = wrapper.emitted('update-statuses').at(-1)[0]
    expect(statuses.find(s => s.key === 'doing').label).toBe('开发中')
  })

  test('删除状态级联删除相关转换', async () => {
    const wrapper = mountMachine()
    const node = wrapper.findAllComponents(StateNode).find(n => n.props('status').key === 'doing')
    node.vm.$emit('delete', node.props('status'))
    await flushAsync()

    expect(ElMessageBox.confirm).toHaveBeenCalled()
    expect(ElMessage.success).toHaveBeenCalledWith('状态已删除')

    const statuses = wrapper.emitted('update-statuses').at(-1)[0]
    expect(statuses.map(s => s.key)).toEqual(['todo', 'done'])
    // 涉及 doing 的转换 t1 应被一并删除
    const transitions = wrapper.emitted('update-transitions').at(-1)[0]
    expect(transitions).toHaveLength(0)
    expect(wrapper.findAll('.transition-path')).toHaveLength(0)
  })

  test('取消删除时状态保持不变', async () => {
    ElMessageBox.confirm.mockRejectedValueOnce(new Error('cancel'))
    const wrapper = mountMachine()
    const node = wrapper.findAllComponents(StateNode).find(n => n.props('status').key === 'doing')
    node.vm.$emit('delete', node.props('status'))
    await flushAsync()

    expect(wrapper.emitted('update-statuses')).toBeUndefined()
    expect(wrapper.findAllComponents(StateNode)).toHaveLength(3)
  })

  test('删除当前选中状态后清空选中', async () => {
    const wrapper = mountMachine()
    const node = wrapper.findAllComponents(StateNode).find(n => n.props('status').key === 'doing')
    node.vm.$emit('select', node.props('status'))
    await flushAsync()
    node.vm.$emit('delete', node.props('status'))
    await flushAsync()

    // 删除后无节点处于选中态
    expect(wrapper.findAll('.floating-actions')).toHaveLength(0)
  })
})

describe('StateMachine 节点移动与布局', () => {
  test('移动节点更新位置并 emit', async () => {
    const wrapper = mountMachine()
    const node = wrapper.findAllComponents(StateNode).find(n => n.props('status').key === 'doing')
    node.vm.$emit('move', node.props('status'), { x: 300, y: 150 })
    await flushAsync()

    const statuses = wrapper.emitted('update-statuses').at(-1)[0]
    expect(statuses.find(s => s.key === 'doing').position).toEqual({ x: 300, y: 150 })
  })

  test('自动布局按网格重排全部节点', async () => {
    const wrapper = mountMachine()
    await wrapper.findAll('.machine-tools button')[1].trigger('click')
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('布局已更新')
    const statuses = wrapper.emitted('update-statuses').at(-1)[0]
    // 3 个节点 → cols=2: (50,50) (200,50) (50,170)
    expect(statuses[0].position).toEqual({ x: 50, y: 50 })
    expect(statuses[1].position).toEqual({ x: 200, y: 50 })
    expect(statuses[2].position).toEqual({ x: 50, y: 170 })
  })

  test('冲突解决回调透传 update-statuses', async () => {
    const wrapper = mountMachine()
    const node = wrapper.findAllComponents(StateNode)[0]
    node.vm.$emit('resolve-conflicts', [])
    await flushAsync()
    expect(wrapper.emitted('update-statuses')).toBeTruthy()
  })
})

describe('StateMachine 拖拽连线', () => {
  test('从进行中拖到已完成:创建新转换', async () => {
    const wrapper = mountMachine()
    await dragConnect(wrapper, STATUSES()[1], 450, 30)

    expect(ElMessage.success).toHaveBeenCalledWith('转换规则已创建')
    const transitions = wrapper.emitted('update-transitions').at(-1)[0]
    expect(transitions).toHaveLength(2)
    const created = transitions.at(-1)
    expect(created.fromStatus).toBe('doing')
    expect(created.toStatus).toBe('done')
    expect(created.name).toBe('进行中 → 已完成')
  })

  test('目标是初始状态时拒绝并警告', async () => {
    const wrapper = mountMachine()
    await dragConnect(wrapper, STATUSES()[1], 50, 30)

    expect(ElMessage.warning).toHaveBeenCalledWith('不允许指向初始状态')
    expect(wrapper.emitted('update-transitions')).toBeUndefined()
  })

  test('终止状态不能作为转换起点', async () => {
    const wrapper = mountMachine()
    // 起点是 final 的 done,handleMouseUp 落在 doing 上,handleConnectStatus 拦截
    await dragConnect(wrapper, STATUSES()[2], 250, 30)

    expect(ElMessage.warning).toHaveBeenCalledWith('终止状态不能作为转换起点')
    expect(wrapper.emitted('update-transitions')).toBeUndefined()
  })

  test('重复转换被拒绝', async () => {
    const wrapper = mountMachine()
    // todo → doing 已存在
    await dragConnect(wrapper, STATUSES()[0], 250, 30)

    expect(ElMessage.warning).toHaveBeenCalledWith('该转换已存在')
    expect(wrapper.emitted('update-transitions')).toBeUndefined()
  })

  test('释放在空白处不产生转换', async () => {
    const wrapper = mountMachine()
    await dragConnect(wrapper, STATUSES()[1], 900, 500)

    expect(wrapper.emitted('update-transitions')).toBeUndefined()
  })

  test('点击画布取消进行中的连线', async () => {
    const wrapper = mountMachine()
    const node = wrapper.findAllComponents(StateNode).find(n => n.props('status').key === 'doing')
    node.vm.$emit('start-connect', node.props('status'), { clientX: 50, clientY: 30 })
    await flushAsync()
    expect(wrapper.find('.temp-connection').exists()).toBe(true)

    await wrapper.find('.machine-canvas').trigger('click')
    await flushAsync()
    expect(wrapper.find('.temp-connection').exists()).toBe(false)
  })
})

describe('StateMachine 转换规则编辑', () => {
  test('点击连接线路径后选中', async () => {
    const wrapper = mountMachine()
    await wrapper.find('.transition-path').trigger('click')
    await flushAsync()

    expect(wrapper.find('.transition-path.selected').exists()).toBe(true)
    expect(wrapper.find('.transition-actions').exists()).toBe(true)
  })

  test('选中后点击编辑按钮打开转换规则面板', async () => {
    const wrapper = mountMachine()
    await wrapper.find('.transition-path').trigger('click')
    await flushAsync()
    await wrapper.find('.edit-btn').trigger('click')
    await flushAsync()

    expect(wrapper.find('.transition-panel').exists()).toBe(true)
  })

  test('选中后删除转换:确认后移除并 emit', async () => {
    const wrapper = mountMachine()
    await wrapper.find('.transition-path').trigger('click')
    await flushAsync()
    await wrapper.find('.delete-btn').trigger('click')
    await flushAsync()

    expect(ElMessageBox.confirm).toHaveBeenCalled()
    expect(ElMessage.success).toHaveBeenCalledWith('转换规则已删除')
    const transitions = wrapper.emitted('update-transitions').at(-1)[0]
    expect(transitions).toHaveLength(0)
    expect(wrapper.findAll('.transition-path')).toHaveLength(0)
  })

  test('取消删除转换时保持不变', async () => {
    ElMessageBox.confirm.mockRejectedValueOnce(new Error('cancel'))
    const wrapper = mountMachine()
    await wrapper.find('.transition-path').trigger('click')
    await flushAsync()
    await wrapper.find('.delete-btn').trigger('click')
    await flushAsync()

    expect(wrapper.emitted('update-transitions')).toBeUndefined()
    expect(wrapper.findAll('.transition-path')).toHaveLength(1)
  })

  test('箭头拖拽改目标:从 todo→doing 改为 todo→done', async () => {
    const wrapper = mountMachine()
    // 箭头拖拽起点是转换目标端的拖拽区域
    await wrapper.find('.arrow-drag-area').trigger('mousedown', { clientX: 200, clientY: 30 })
    await flushAsync()
    await wrapper.find('.machine-canvas').trigger('mousemove', { clientX: 450, clientY: 30 })
    await wrapper.find('.machine-canvas').trigger('mouseup', { clientX: 450, clientY: 30 })
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('连接已更新')
    const transitions = wrapper.emitted('update-transitions').at(-1)[0]
    expect(transitions[0].toStatus).toBe('done')
    expect(transitions[0].name).toBe('待办 → 已完成')
  })

  test('箭头拖拽到初始状态被拒绝', async () => {
    const wrapper = mountMachine()
    await wrapper.find('.arrow-drag-area').trigger('mousedown', { clientX: 200, clientY: 30 })
    await wrapper.find('.machine-canvas').trigger('mousemove', { clientX: 50, clientY: 30 })
    await wrapper.find('.machine-canvas').trigger('mouseup', { clientX: 50, clientY: 30 })
    await flushAsync()

    expect(ElMessage.warning).toHaveBeenCalledWith('不允许指向初始状态')
    expect(wrapper.emitted('update-transitions')).toBeUndefined()
  })

  test('箭尾拖拽改起点:从 doing 发出改为从 done 发出被拒绝(终止状态)', async () => {
    const wrapper = mountMachine()
    await wrapper.find('.arrow-tail-area').trigger('mousedown', { clientX: 100, clientY: 30 })
    await wrapper.find('.machine-canvas').trigger('mousemove', { clientX: 450, clientY: 30 })
    await wrapper.find('.machine-canvas').trigger('mouseup', { clientX: 450, clientY: 30 })
    await flushAsync()

    expect(ElMessage.warning).toHaveBeenCalledWith('终止状态不能作为转换起点')
    expect(wrapper.emitted('update-transitions')).toBeUndefined()
  })

  test('箭尾拖拽改起点到普通状态:更新 fromStatus', async () => {
    // 加一条 doing → done 的转换,拖它的箭尾到 todo
    const wrapper = mountMachine({
      transitions: [
        ...TRANSITIONS(),
        { id: 't2', name: '进行中 → 已完成', fromStatus: 'doing', toStatus: 'done', triggers: [], actions: [] }
      ]
    })
    await wrapper.findAll('.arrow-tail-area')[1].trigger('mousedown', { clientX: 200, clientY: 30 })
    await wrapper.find('.machine-canvas').trigger('mousemove', { clientX: 50, clientY: 30 })
    await wrapper.find('.machine-canvas').trigger('mouseup', { clientX: 50, clientY: 30 })
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('连接起点已更新')
    const transitions = wrapper.emitted('update-transitions').at(-1)[0]
    const moved = transitions.find(t => t.id === 't2')
    expect(moved.fromStatus).toBe('todo')
    expect(moved.name).toBe('待办 → 已完成')
  })
})

describe('StateMachine 其他交互', () => {
  test('点击节点选中,点击画布清除选中', async () => {
    const wrapper = mountMachine()
    const node = wrapper.findAllComponents(StateNode)[1]
    node.vm.$emit('select', node.props('status'))
    await flushAsync()
    expect(wrapper.find('.floating-actions').exists()).toBe(true)

    await wrapper.find('.machine-canvas').trigger('click')
    await flushAsync()
    expect(wrapper.find('.floating-actions').exists()).toBe(false)
  })

  test('打开触发器管理对话框', async () => {
    const wrapper = mountMachine()
    await wrapper.findAll('.machine-tools button')[2].trigger('click')
    await flushAsync()

    expect(wrapper.find('.el-dialog__title').text()).toBe('触发器管理')
  })

  test('props 变化时本地状态同步更新', async () => {
    const wrapper = mountMachine()
    const next = [...STATUSES(), { key: 'review', label: '评审', type: 'normal', color: '#909399', description: '', position: { x: 0, y: 200 } }]
    await wrapper.setProps({ statuses: next })
    await flushAsync()

    expect(wrapper.findAllComponents(StateNode)).toHaveLength(4)
  })
})
