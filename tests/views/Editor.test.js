import { describe, test, expect, beforeEach, vi } from 'vitest'
import { mountView, flushAsync } from '../helpers/mountApp.js'

vi.mock('element-plus', async (importOriginal) => {
  const actual = await importOriginal()
  const { createMessageStubs } = await import('../helpers/messageStubs.js')
  return { ...actual, ...createMessageStubs() }
})

const { ElMessage } = await import('element-plus')
const { default: Editor } = await import('@/views/Workspace/Editor.vue')

beforeEach(() => {
  vi.clearAllMocks()
  document.body.replaceChildren()
})

const mountEditor = async (props = {}) => {
  const wrapper = mountView(Editor, { props: { modelValue: '', language: 'javascript', theme: 'light', ...props } })
  await flushAsync()
  return wrapper
}

describe('Editor 初始化', () => {
  test('挂载时回填内容/语言/主题并渲染行号', async () => {
    const wrapper = await mountEditor({ modelValue: 'a\nb\nc', language: 'python', theme: 'dark' })

    expect(wrapper.find('.code-textarea').element.value).toBe('a\nb\nc')
    expect(wrapper.findAll('.line-number')).toHaveLength(3)
    expect(wrapper.find('.editor-container').classes()).toContain('theme-dark')
    expect(wrapper.find('.editor-status').text()).toContain('字符数: 5')
    expect(wrapper.find('.editor-status').text()).toContain('语言: python')
  })

  test('外部 modelValue 变化时同步内容', async () => {
    const wrapper = await mountEditor({ modelValue: 'v1' })
    await wrapper.setProps({ modelValue: 'v1\nv2' })
    await flushAsync()

    expect(wrapper.find('.code-textarea').element.value).toBe('v1\nv2')
    expect(wrapper.findAll('.line-number')).toHaveLength(2)
  })
})

describe('Editor 编辑', () => {
  test('输入触发 update:modelValue 与 change,行号联动', async () => {
    const wrapper = await mountEditor()
    await wrapper.find('.code-textarea').setValue('line1\nline2')

    expect(wrapper.emitted('update:modelValue').at(-1)).toEqual(['line1\nline2'])
    expect(wrapper.emitted('change').at(-1)).toEqual(['line1\nline2'])
    expect(wrapper.findAll('.line-number')).toHaveLength(2)
  })

  test('Tab 键插入两空格并移动光标', async () => {
    const wrapper = await mountEditor({ modelValue: 'ab' })
    const textarea = wrapper.find('.code-textarea').element
    textarea.selectionStart = textarea.selectionEnd = 1
    await wrapper.find('.code-textarea').trigger('keydown', { key: 'Tab' })
    await flushAsync()

    expect(textarea.value).toBe('a  b')
    expect(wrapper.emitted('update:modelValue').at(-1)).toEqual(['a  b'])
  })

  test('Ctrl+S emit save 并提示', async () => {
    const wrapper = await mountEditor({ modelValue: 'code' })
    await wrapper.find('.code-textarea').trigger('keydown', { key: 's', ctrlKey: true })

    expect(wrapper.emitted('save')).toEqual([['code']])
    expect(ElMessage.success).toHaveBeenCalledWith('代码已保存')
  })

  test('光标位置更新行/列状态', async () => {
    const wrapper = await mountEditor({ modelValue: 'ab\ncd' })
    const textarea = wrapper.find('.code-textarea').element
    textarea.selectionStart = 4 // 第二行第 2 列
    await wrapper.find('.code-textarea').trigger('input')
    await flushAsync()

    expect(wrapper.find('.editor-status').text()).toContain('行: 2, 列: 2')
  })

  test('滚动时行号区同步(scrollTop 联动)', async () => {
    const wrapper = await mountEditor({ modelValue: 'a\nb\nc' })
    const textarea = wrapper.find('.code-textarea').element
    textarea.scrollTop = 42
    await wrapper.find('.code-textarea').trigger('scroll')
    await flushAsync()

    expect(wrapper.find('.line-numbers').element.scrollTop).toBe(42)
  })

  test('readonly prop 绑定到 textarea', async () => {
    const wrapper = await mountEditor({ readonly: true })
    expect(wrapper.find('.code-textarea').attributes('readonly')).toBeDefined()
  })
})

describe('Editor 工具栏', () => {
  test('复制成功提示;clipboard 不可用时提示失败', async () => {
    navigator.clipboard = { writeText: vi.fn().mockResolvedValue() }
    const wrapper = await mountEditor({ modelValue: 'hello' })
    await wrapper.findAll('.toolbar-right button')[0].trigger('click')
    await flushAsync()
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('hello')
    expect(ElMessage.success).toHaveBeenCalledWith('代码已复制到剪贴板')

    navigator.clipboard = { writeText: vi.fn().mockRejectedValue(new Error('denied')) }
    await wrapper.findAll('.toolbar-right button')[0].trigger('click')
    await flushAsync()
    expect(ElMessage.error).toHaveBeenCalledWith('复制失败')
  })

  test('下载按语言生成扩展名', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:mock')
    URL.revokeObjectURL = vi.fn()
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    const wrapper = await mountEditor({ modelValue: 'x', language: 'python' })
    await wrapper.findAll('.toolbar-right button')[1].trigger('click')

    expect(clickSpy).toHaveBeenCalled()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock')
    expect(ElMessage.success).toHaveBeenCalledWith('代码已下载')
    clickSpy.mockRestore()
  })

  test('未知语言扩展名回退 txt(经下载路径验证)', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:mock')
    URL.revokeObjectURL = vi.fn()
    const wrapper = await mountEditor({ modelValue: 'x', language: 'cobol' })

    const appended = []
    const origAppend = document.body.appendChild.bind(document.body)
    vi.spyOn(document.body, 'appendChild').mockImplementation((el) => { appended.push(el); return origAppend(el) })
    await wrapper.findAll('.toolbar-right button')[1].trigger('click')
    expect(appended[0].download).toBe('code.txt')
    vi.restoreAllMocks()
  })
})
