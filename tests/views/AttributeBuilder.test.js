import { describe, test, expect, beforeEach, vi } from 'vitest'
import { mountView, flushAsync } from '../helpers/mountApp.js'

vi.mock('element-plus', async (importOriginal) => {
  const actual = await importOriginal()
  const { createMessageStubs } = await import('../helpers/messageStubs.js')
  return { ...actual, ...createMessageStubs() }
})

const { ElMessage, ElMessageBox } = await import('element-plus')
const { default: AttributeBuilder } = await import('@/views/Workspace/TaskConfig/AttributeBuilder.vue')

beforeEach(() => {
  vi.clearAllMocks()
  document.body.replaceChildren()
})

const attr = (overrides = {}) => ({
  id: 'a1', key: 'deadline', label: '截止日期', type: 'date',
  required: false, placeholder: '', helpText: '', default: '',
  order: 1, validation: {}, config: {}, display: { width: 'full' },
  ...overrides
})

const mountBuilder = (attributes = []) =>
  mountView(AttributeBuilder, { props: { attributes } })

/** 打开添加对话框并走真实 AttributeEditor 完成保存 */
async function addViaDialog(wrapper, { label, key }) {
  await wrapper.findAll('.custom-header button')[0].trigger('click')
  await flushAsync()
  await wrapper.find('.el-dialog input[placeholder="显示给用户的标签名"]').setValue(label)
  const keyInput = wrapper.find('.el-dialog input[placeholder="用于存储的字段名"]')
  await keyInput.setValue(key)
  await keyInput.trigger('input')
  await wrapper.findAll('.el-dialog .editor-footer button').at(-1).trigger('click')
  await flushAsync()
}

describe('AttributeBuilder 渲染', () => {
  test('渲染 9 个系统属性,必填标记正确', () => {
    const wrapper = mountBuilder()
    const items = wrapper.findAll('.sys-attr-item')
    expect(items).toHaveLength(9)
    expect(items[0].text()).toContain('任务标题')
    expect(items[0].text()).toContain('必填')
    // 预算是可选的
    expect(wrapper.text()).toContain('预算')
    expect(wrapper.text()).toContain('工作路径')
  })

  test('无自定义属性时显示空态引导', () => {
    const wrapper = mountBuilder()
    expect(wrapper.find('.empty-attributes').exists()).toBe(true)
    expect(wrapper.text()).toContain('暂无自定义属性')
  })

  test('渲染自定义属性列表:类型名/必填标签/字段名', () => {
    const wrapper = mountBuilder([attr(), attr({ id: 'a2', key: 'priority', label: '优先级', type: 'select', required: true, order: 2 })])
    const items = wrapper.findAll('.attr-item')
    expect(items).toHaveLength(2)
    expect(items[0].text()).toContain('截止日期')
    expect(items[0].text()).toContain('字段名: deadline')
    expect(items[1].text()).toContain('单选下拉')
    expect(items[1].text()).toContain('必填')
  })

  test('选项超过 3 个时折叠为 ...等N个选项', () => {
    const options = [1, 2, 3, 4, 5].map(i => ({ label: `选${i}`, value: `v${i}` }))
    const wrapper = mountBuilder([attr({ type: 'select', config: { options } })])
    const text = wrapper.find('.attr-options').text()
    expect(text).toContain('选3')
    expect(text).not.toContain('选4')
    expect(text).toContain('...等5个选项')
  })

  test('未知类型回退显示原始 type 值', () => {
    const wrapper = mountBuilder([attr({ type: 'alien_type' })])
    expect(wrapper.find('.attr-item').text()).toContain('alien_type')
  })
})

describe('AttributeBuilder 添加属性', () => {
  test('完整流程:打开对话框 → 填写 → 保存 → emit update', async () => {
    const wrapper = mountBuilder()
    await addViaDialog(wrapper, { label: '验收标准', key: 'acceptance' })

    expect(ElMessage.success).toHaveBeenCalledWith('属性已添加')
    const updates = wrapper.emitted('update')
    expect(updates).toBeTruthy()
    const list = updates.at(-1)[0]
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ key: 'acceptance', label: '验收标准' })
    expect(wrapper.findAll('.attr-item')).toHaveLength(1)
  })

  test('键名与已有属性重复时拒绝', async () => {
    const wrapper = mountBuilder([attr()])
    await addViaDialog(wrapper, { label: '又一个截止', key: 'deadline' })

    expect(ElMessage.error).toHaveBeenCalledWith('属性键名已存在，请使用其他名称')
    expect(wrapper.emitted('update')).toBeUndefined()
  })

  test('键名撞系统保留字时拒绝', async () => {
    const wrapper = mountBuilder()
    await addViaDialog(wrapper, { label: '标题二号', key: 'title' })

    expect(ElMessage.error).toHaveBeenCalledWith('不能使用系统保留的属性键名')
    expect(wrapper.emitted('update')).toBeUndefined()
  })
})

describe('AttributeBuilder 编辑与删除', () => {
  test('编辑属性:对话框回填,保存后更新并 emit', async () => {
    const wrapper = mountBuilder([attr()])
    await wrapper.findAll('.attr-actions button')[0].trigger('click')
    await flushAsync()

    expect(wrapper.find('.el-dialog__title').text()).toBe('编辑属性')
    expect(wrapper.find('.el-dialog input[placeholder="显示给用户的标签名"]').element.value).toBe('截止日期')

    await wrapper.find('.el-dialog input[placeholder="显示给用户的标签名"]').setValue('上线日期')
    await wrapper.findAll('.el-dialog .editor-footer button').at(-1).trigger('click')
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('属性已更新')
    const list = wrapper.emitted('update').at(-1)[0]
    expect(list[0].label).toBe('上线日期')
  })

  test('编辑时键名与原值相同不算重复', async () => {
    const wrapper = mountBuilder([attr()])
    await wrapper.findAll('.attr-actions button')[0].trigger('click')
    await flushAsync()
    // 直接保存,不改键名
    await wrapper.findAll('.el-dialog .editor-footer button').at(-1).trigger('click')
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('属性已更新')
  })

  test('删除属性:确认后移除并重排 order', async () => {
    const wrapper = mountBuilder([
      attr(),
      attr({ id: 'a2', key: 'priority', label: '优先级', order: 2 })
    ])
    await wrapper.findAll('.attr-actions button')[1].trigger('click') // 第一项的删除按钮
    await flushAsync()

    expect(ElMessageBox.confirm).toHaveBeenCalled()
    expect(ElMessage.success).toHaveBeenCalledWith('属性已删除')
    const list = wrapper.emitted('update').at(-1)[0]
    expect(list).toHaveLength(1)
    expect(list[0].key).toBe('priority')
    expect(list[0].order).toBe(1) // 重排为 1
  })

  test('取消删除:列表不变', async () => {
    ElMessageBox.confirm.mockRejectedValueOnce(new Error('cancel'))
    const wrapper = mountBuilder([attr()])
    await wrapper.findAll('.attr-actions button')[1].trigger('click')
    await flushAsync()

    expect(wrapper.emitted('update')).toBeUndefined()
    expect(wrapper.findAll('.attr-item')).toHaveLength(1)
  })

  test('对话框取消:不 emit,状态复位', async () => {
    const wrapper = mountBuilder()
    await wrapper.findAll('.custom-header button')[0].trigger('click')
    await flushAsync()
    await wrapper.findAll('.el-dialog .editor-footer button')[0].trigger('click')
    await flushAsync()

    expect(wrapper.emitted('update')).toBeUndefined()
  })
})

describe('AttributeBuilder 数据同步', () => {
  test('props 变化时本地列表重建并补齐 id/key', async () => {
    const wrapper = mountBuilder([attr()])
    await wrapper.setProps({ attributes: [attr({ id: undefined, key: 'new_one', label: '新属性' })] })
    await flushAsync()

    expect(wrapper.findAll('.attr-item')).toHaveLength(1)
    expect(wrapper.find('.attr-item').text()).toContain('新属性')
  })
})
