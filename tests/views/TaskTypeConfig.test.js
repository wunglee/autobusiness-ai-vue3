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
const { default: TaskTypeConfig } = await import('@/views/Workspace/TaskConfig/TaskTypeConfig.vue')

// 左右面板替身:TypeList 暴露列表与事件出口,TypeEditor(内部含 StateMachine 重组件)整体屏蔽
const TypeListStub = {
  name: 'TypeList',
  props: ['types', 'currentTypeId'],
  emits: ['select', 'create', 'delete', 'duplicate'],
  template: `<div class="type-list-stub">
    <div v-for="t in types" :key="t.id" class="type-item">{{ t.name }}</div>
  </div>`
}

const TypeEditorStub = {
  name: 'TypeEditor',
  props: ['type', 'allTypes'],
  emits: ['update', 'save'],
  template: `<div class="type-editor-stub">{{ type.name }}</div>`
}

function mountConfig() {
  return mountView(TaskTypeConfig, {
    props: { modelValue: false },
    global: {
      stubs: {
        teleport: true,
        TypeList: TypeListStub,
        TypeEditor: TypeEditorStub
      }
    }
  })
}

/** 打开弹窗(watch 触发加载) */
async function openConfig(wrapper) {
  await wrapper.setProps({ modelValue: true })
  await flushAsync()
}

function emitList(wrapper, event, payload) {
  const list = wrapper.findComponent({ name: 'TypeList' })
  return payload === undefined ? list.vm.$emit(event) : list.vm.$emit(event, payload)
}

beforeEach(async () => {
  await storage.__seed()
  vi.clearAllMocks()
})

describe('TaskTypeConfig 加载', () => {
  test('打开弹窗时从 api 加载 3 个种子类型并默认选中第一个', async () => {
    const wrapper = mountConfig()
    await openConfig(wrapper)

    const items = wrapper.findAll('.type-item')
    expect(items).toHaveLength(3)
    expect(items.map(i => i.text())).toEqual(['需求任务', '设计任务', '开发任务'])
    // 默认选中第一个,右侧编辑面板展示
    expect(wrapper.find('.type-editor-stub').text()).toBe('需求任务')
  })
})

describe('TaskTypeConfig 本地草稿操作', () => {
  test('新建类型只加本地草稿,不落库', async () => {
    const wrapper = mountConfig()
    await openConfig(wrapper)

    await emitList(wrapper, 'create')

    const items = wrapper.findAll('.type-item')
    expect(items).toHaveLength(4)
    expect(items[3].text()).toBe('新任务类型')
    // 新建后选中新类型
    expect(wrapper.find('.type-editor-stub').text()).toBe('新任务类型')
    expect(ElMessage.success).toHaveBeenCalledWith('新任务类型已创建')
    // 存储里仍只有 3 个种子类型
    expect(storage.__peek('taskTypes')).toHaveLength(3)
  })

  test('复制类型生成「副本」草稿,不落库', async () => {
    const wrapper = mountConfig()
    await openConfig(wrapper)

    await emitList(wrapper, 'duplicate', '1')

    const names = wrapper.findAll('.type-item').map(i => i.text())
    expect(names).toHaveLength(4)
    expect(names).toContain('需求任务 (副本)')
    expect(ElMessage.success).toHaveBeenCalledWith('任务类型已复制')
    expect(storage.__peek('taskTypes')).toHaveLength(3)
  })

  /** 新建一个无任务占用的草稿类型,返回其 id(从编辑面板的 props 读) */
  async function createDraftType(wrapper) {
    await emitList(wrapper, 'create')
    await flushAsync()
    return wrapper.findComponent({ name: 'TypeEditor' }).props('type').id
  }

  test('被任务占用的类型禁止删除并告警', async () => {
    const wrapper = mountConfig()
    await openConfig(wrapper)

    // 种子类型 1 下有种子任务
    await emitList(wrapper, 'delete', '1')
    await flushAsync()

    expect(ElMessage.warning).toHaveBeenCalledWith(expect.stringContaining('请先迁移或删除'))
    expect(ElMessageBox.confirm).not.toHaveBeenCalled()
    expect(wrapper.findAll('.type-item')).toHaveLength(3)
  })

  test('确认删除类型只删本地草稿,不落库', async () => {
    const wrapper = mountConfig()
    await openConfig(wrapper)
    const draftId = await createDraftType(wrapper)

    await emitList(wrapper, 'delete', draftId)
    await flushAsync()

    expect(ElMessageBox.confirm).toHaveBeenCalled()
    const names = wrapper.findAll('.type-item').map(i => i.text())
    expect(names).toEqual(['需求任务', '设计任务', '开发任务'])
    expect(ElMessage.success).toHaveBeenCalledWith('任务类型已删除')
    expect(storage.__peek('taskTypes')).toHaveLength(3)
  })

  test('删除当前选中类型后自动选中剩余第一个', async () => {
    const wrapper = mountConfig()
    await openConfig(wrapper)
    const draftId = await createDraftType(wrapper) // 新建后自动选中它

    await emitList(wrapper, 'delete', draftId)
    await flushAsync()

    expect(wrapper.find('.type-editor-stub').text()).toBe('需求任务')
  })

  test('取消删除时草稿列表不变', async () => {
    ElMessageBox.confirm.mockRejectedValueOnce(new Error('cancel'))
    const wrapper = mountConfig()
    await openConfig(wrapper)
    const draftId = await createDraftType(wrapper)

    await emitList(wrapper, 'delete', draftId)
    await flushAsync()

    expect(wrapper.findAll('.type-item')).toHaveLength(4)
    expect(ElMessage.success).not.toHaveBeenCalledWith('任务类型已删除')
  })
})

describe('TaskTypeConfig 保存全部', () => {
  test('保存全部走 taskTypeApi.saveAll,草稿整体落库并通知父组件', async () => {
    const wrapper = mountConfig()
    await openConfig(wrapper)

    // 先加两个草稿:新建 + 复制
    await emitList(wrapper, 'create')
    await emitList(wrapper, 'duplicate', '1')

    const saveBtn = wrapper.findAll('.dialog-footer button').at(-1)
    expect(saveBtn.text()).toBe('保存所有配置')
    await saveBtn.trigger('click')
    await flushAsync()

    const persisted = storage.__peek('taskTypes')
    expect(persisted).toHaveLength(5)
    expect(persisted.map(t => t.name)).toContain('新任务类型')
    expect(persisted.map(t => t.name)).toContain('需求任务 (副本)')

    // emit save 携带全部草稿,弹窗关闭
    const saved = wrapper.emitted('save')
    expect(saved).toHaveLength(1)
    expect(saved[0][0]).toHaveLength(5)
    expect(ElMessage.success).toHaveBeenCalledWith('所有配置已保存')
    expect(wrapper.emitted('update:modelValue').at(-1)).toEqual([false])
  })

  test('删除草稿后保存,存储与草稿一致', async () => {
    const wrapper = mountConfig()
    await openConfig(wrapper)

    // 建两个草稿再删一个:删除对象必须无任务占用
    await emitList(wrapper, 'create')
    await flushAsync()
    const draftId = wrapper.findComponent({ name: 'TypeEditor' }).props('type').id
    await emitList(wrapper, 'create')
    await flushAsync()

    await emitList(wrapper, 'delete', draftId)
    await flushAsync()
    await wrapper.findAll('.dialog-footer button').at(-1).trigger('click')
    await flushAsync()

    const persisted = storage.__peek('taskTypes')
    expect(persisted).toHaveLength(4) // 3 种子 + 1 幸存草稿
    expect(persisted.map(t => t.id)).not.toContain(draftId)
  })
})
