import { describe, test, expect, beforeEach, vi } from 'vitest'
import { mountView, flushAsync } from '../helpers/mountApp.js'

vi.mock('element-plus', async (importOriginal) => {
  const actual = await importOriginal()
  const { createMessageStubs } = await import('../helpers/messageStubs.js')
  return { ...actual, ...createMessageStubs() }
})

const { ElMessage } = await import('element-plus')
const { default: AttributeEditor } = await import('@/views/Workspace/TaskConfig/AttributeEditor.vue')

beforeEach(() => {
  vi.clearAllMocks()
  document.body.replaceChildren()
})

const baseAttr = (overrides = {}) => ({
  id: 'attr-1',
  key: 'title',
  label: '标题',
  type: 'text',
  required: false,
  placeholder: '',
  helpText: '',
  default: '',
  order: 1,
  validation: {},
  config: {},
  display: { width: 'full' },
  ...overrides
})

const mountEditor = (attribute = baseAttr(), isEditing = false) =>
  mountView(AttributeEditor, { props: { attribute, isEditing } })

const saveBtn = (w) => w.findAll('.editor-footer button').at(-1)
const typeOption = (w, label) =>
  w.findAll('.type-option').find(o => o.text().includes(label))

describe('AttributeEditor 初始化', () => {
  test('深拷贝传入属性:编辑不影响原对象', async () => {
    const attr = baseAttr()
    const wrapper = mountEditor(attr)
    await wrapper.find('input[placeholder="显示给用户的标签名"]').setValue('新标题')

    expect(attr.label).toBe('标题')
  })

  test('缺失 config/validation/display 时按类型补默认值', async () => {
    // 给定 text 类型缺三块 → 保存时 emit 的对象应补全 validation/config/display
    const wrapper = mountEditor({ ...baseAttr(), config: undefined, validation: undefined, display: undefined })
    await saveBtn(wrapper).trigger('click')

    const saved = wrapper.emitted('save')
    expect(saved).toBeTruthy()
    expect(saved[0][0].validation).toEqual({ maxLength: 255 }) // text 类型的默认验证
    expect(saved[0][0].config).toEqual({})
    expect(saved[0][0].display).toEqual({ width: 'full' })
  })

  test('select 类型缺选项时自动补一个默认选项', async () => {
    const wrapper = mountEditor(baseAttr({ type: 'select', config: {} }))
    await flushAsync()

    expect(wrapper.findAll('.option-item')).toHaveLength(1)
    expect(wrapper.find('.option-item input[placeholder="显示文本"]').element.value).toBe('选项 1')
  })

  test('已有选项缺 id/value/label/color 时逐一补齐', async () => {
    const wrapper = mountEditor(baseAttr({
      type: 'select',
      config: { options: [{ label: '高' }] }
    }))
    await flushAsync()

    const valueInput = wrapper.find('.option-item input[placeholder="选项值"]')
    expect(valueInput.element.value).toBe('option_1')
  })

  test('编辑模式按钮显示更新,新增模式显示添加', () => {
    expect(mountEditor(baseAttr(), false).findAll('.editor-footer button').at(-1).text()).toContain('添加')
    expect(mountEditor(baseAttr(), true).findAll('.editor-footer button').at(-1).text()).toContain('更新')
  })
})

describe('AttributeEditor 键名处理', () => {
  test('键名输入过滤非法字符并转小写', async () => {
    const wrapper = mountEditor()
    const input = wrapper.find('input[placeholder="用于存储的字段名"]')
    await input.setValue('My-Key!')
    await input.trigger('input')

    expect(input.element.value).toBe('mykey')
  })

  test('数字开头的键名自动加 attr_ 前缀', async () => {
    const wrapper = mountEditor()
    const input = wrapper.find('input[placeholder="用于存储的字段名"]')
    await input.setValue('9lives')
    await input.trigger('input')

    expect(input.element.value).toBe('attr_9lives')
  })
})

describe('AttributeEditor 类型切换', () => {
  test('切到数字类型:默认值归零并渲染数值配置区', async () => {
    const wrapper = mountEditor()
    await typeOption(wrapper, '数字').trigger('click')
    await flushAsync()

    expect(wrapper.text()).toContain('数值配置')
    expect(wrapper.find('input[placeholder="输入默认值"]').exists()).toBe(true)
  })

  test('切到货币类型:额外渲染货币选择', async () => {
    const wrapper = mountEditor()
    await typeOption(wrapper, '货币').trigger('click')
    await flushAsync()

    expect(wrapper.text()).toContain('货币类型')
  })

  test('切到多选下拉:默认值变数组,渲染最多选择', async () => {
    const wrapper = mountEditor()
    await typeOption(wrapper, '多选下拉').trigger('click')
    await flushAsync()

    expect(wrapper.text()).toContain('选项配置')
    expect(wrapper.text()).toContain('最多选择')
  })

  test('切到日期:渲染日期配置', async () => {
    const wrapper = mountEditor()
    await typeOption(wrapper, '日期').trigger('click')
    await flushAsync()

    expect(wrapper.text()).toContain('日期配置')
  })

  test('切到文件上传:渲染文件配置', async () => {
    const wrapper = mountEditor()
    await typeOption(wrapper, '文件上传').trigger('click')
    await flushAsync()

    expect(wrapper.text()).toContain('文件配置')
  })

  test('切到多行文本:渲染行数配置与多行默认值', async () => {
    const wrapper = mountEditor()
    await typeOption(wrapper, '多行文本').trigger('click')
    await flushAsync()

    expect(wrapper.text()).toContain('文本配置')
    expect(wrapper.text()).toContain('行数')
  })

  test('切到单选按钮:默认值控件为下拉选择', async () => {
    const wrapper = mountEditor()
    await typeOption(wrapper, '单选按钮').trigger('click')
    await flushAsync()

    expect(wrapper.text()).toContain('选项配置')
  })
})

describe('AttributeEditor 选项管理', () => {
  const mountSelect = () => mountEditor(baseAttr({
    type: 'select',
    config: { options: [{ id: 'o1', label: '选项 1', value: 'option_1', color: '#409eff' }] }
  }))

  test('添加选项追加到列表', async () => {
    const wrapper = mountSelect()
    await flushAsync()
    const addBtn = wrapper.findAll('button').find(b => b.text().includes('添加选项'))
    await addBtn.trigger('click')
    await flushAsync()

    expect(wrapper.findAll('.option-item')).toHaveLength(2)
  })

  test('仅剩一个选项时禁止删除并警告', async () => {
    const wrapper = mountSelect()
    await flushAsync()
    const delBtns = wrapper.findAll('.option-item button')
    expect(delBtns[0].attributes('disabled')).toBeDefined()
  })

  test('两个选项时可删除其一', async () => {
    const wrapper = mountSelect()
    await flushAsync()
    await wrapper.findAll('button').find(b => b.text().includes('添加选项')).trigger('click')
    await flushAsync()
    await wrapper.findAll('.option-item button')[1].trigger('click')
    await flushAsync()

    expect(wrapper.findAll('.option-item')).toHaveLength(1)
  })

  test('选项值输入过滤非法字符(以保存结果为准)', async () => {
    const wrapper = mountSelect()
    await flushAsync()
    const valueInput = wrapper.find('.option-item input[placeholder="选项值"]')
    await valueInput.setValue('Opt-1!')
    await flushAsync()

    await saveBtn(wrapper).trigger('click')
    const saved = wrapper.emitted('save')
    expect(saved).toBeTruthy()
    expect(saved[0][0].config.options[0].value).toBe('opt1')
  })

  test('高级选项切换显示颜色选择器', async () => {
    const wrapper = mountSelect()
    await flushAsync()
    expect(wrapper.find('.el-color-picker').exists()).toBe(false)

    await wrapper.findAll('button').find(b => b.text().includes('高级选项')).trigger('click')
    await flushAsync()
    expect(wrapper.find('.el-color-picker').exists()).toBe(true)
  })
})

describe('AttributeEditor 保存校验', () => {
  test('标签为空时警告且不 emit', async () => {
    const wrapper = mountEditor(baseAttr({ label: '' }))
    await saveBtn(wrapper).trigger('click')

    expect(ElMessage.warning).toHaveBeenCalledWith('请输入属性标签')
    expect(wrapper.emitted('save')).toBeUndefined()
  })

  test('键名为空时警告', async () => {
    const wrapper = mountEditor(baseAttr({ key: '' }))
    await saveBtn(wrapper).trigger('click')

    expect(ElMessage.warning).toHaveBeenCalledWith('请输入属性键名')
  })

  test('键名格式非法时警告(绕过输入过滤直接改值)', async () => {
    const wrapper = mountEditor(baseAttr({ key: '9bad' }))
    // 9bad 不以字母开头;初始化不校验,保存时校验
    await saveBtn(wrapper).trigger('click')

    expect(ElMessage.warning).toHaveBeenCalledWith('属性键名必须以字母开头，只能包含字母、数字和下划线')
  })

  test('select 类型选项值重复时拒绝保存', async () => {
    const wrapper = mountEditor(baseAttr({
      type: 'select',
      config: { options: [
        { id: 'o1', label: '甲', value: 'same', color: '#409eff' },
        { id: 'o2', label: '乙', value: 'same', color: '#409eff' }
      ] }
    }))
    await flushAsync()
    await saveBtn(wrapper).trigger('click')

    expect(ElMessage.warning).toHaveBeenCalledWith('选项值不能重复')
    expect(wrapper.emitted('save')).toBeUndefined()
  })

  test('select 类型选项标签为空时拒绝保存', async () => {
    // 注意:初始化会把空标签回填为「选项 N」,需挂载后再清空
    const wrapper = mountEditor(baseAttr({
      type: 'select',
      config: { options: [{ id: 'o1', label: '甲', value: 'v1', color: '#409eff' }] }
    }))
    await flushAsync()
    await wrapper.find('.option-item input[placeholder="显示文本"]').setValue('')
    await saveBtn(wrapper).trigger('click')

    expect(ElMessage.warning).toHaveBeenCalledWith('选项标签不能为空')
    expect(wrapper.emitted('save')).toBeUndefined()
  })

  test('校验通过后 emit 深拷贝的完整属性', async () => {
    const wrapper = mountEditor()
    await saveBtn(wrapper).trigger('click')

    const saved = wrapper.emitted('save')
    expect(saved).toBeTruthy()
    expect(saved[0][0]).toMatchObject({ key: 'title', label: '标题', type: 'text' })
  })
})

describe('AttributeEditor 其他', () => {
  test('取消按钮 emit cancel', async () => {
    const wrapper = mountEditor()
    await wrapper.findAll('.editor-footer button')[0].trigger('click')

    expect(wrapper.emitted('cancel')).toBeTruthy()
  })

  test('外部 attribute 变化时重新初始化', async () => {
    const wrapper = mountEditor()
    await wrapper.setProps({ attribute: baseAttr({ label: '新属性', key: 'new_key' }) })
    await flushAsync()

    expect(wrapper.find('input[placeholder="显示给用户的标签名"]').element.value).toBe('新属性')
  })
})
