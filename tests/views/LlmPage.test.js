import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest'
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
const { default: LlmPage } = await import('@/views/LLM/LlmPage.vue')

beforeEach(async () => {
  await storage.__seed()
  vi.clearAllMocks()
})

afterEach(() => {
  vi.restoreAllMocks()
  document.body.replaceChildren()
})

async function mountPage() {
  const wrapper = mountView(LlmPage)
  await flushAsync()
  return wrapper
}

describe('LlmPage 加载与展示', () => {
  test('挂载后加载 3 个模型并自动选中第一个', async () => {
    const wrapper = await mountPage()

    const items = wrapper.findAll('.llm-item')
    expect(items).toHaveLength(3)
    expect(items[0].text()).toContain('GPT-4')
    expect(items[0].classes()).toContain('active')

    // 表单回填选中项
    expect(wrapper.find('input[placeholder="请输入大模型名称"]').element.value).toBe('GPT-4')
    expect(wrapper.find('input[placeholder*="API地址"]').element.value).toBe('https://api.openai.com/v1')
  })

  test('状态标签按 tested/untested 渲染不同文案', async () => {
    const wrapper = await mountPage()
    const tags = wrapper.findAll('.llm-item .el-tag')
    expect(tags[0].text()).toBe('已测试')
    expect(tags[1].text()).toBe('已测试')
    expect(tags[2].text()).toBe('待测试')
  })
})

describe('LlmPage 新建', () => {
  test('点击新增后显示空白表单(可创建),选中项清空', async () => {
    const wrapper = await mountPage()
    await wrapper.find('.llm-list-panel .panel-header button').trigger('click')

    // 新增进入 isCreating:表单可见,不再有"无处可填"的空态
    expect(wrapper.find('.llm-form-container').exists()).toBe(true)
    expect(wrapper.find('.llm-empty').exists()).toBe(false)
    expect(wrapper.findAll('.llm-item.active')).toHaveLength(0)
    // 表单已清空
    expect(wrapper.find('input[placeholder*="名称"]').element.value).toBe('')
  })

  test('temperature=0 不被默认值篡改(?? 而非 ||)', async () => {
    // 0 是合法的确定性输出参数,不能被 || 回填成 0.7
    const { llmApi } = await import('@/api')
    await llmApi.update(1, { temperature: 0 })
    const wrapper = await mountPage()
    const tempInput = wrapper.find('.el-input-number input')
    expect(Number(tempInput.element.value)).toBe(0) // el-input-number 渲染为 0.0
  })
})

describe('LlmPage 保存校验', () => {
  test('名称为空时保存被拒绝并告警', async () => {
    const wrapper = await mountPage()
    await wrapper.find('input[placeholder="请输入大模型名称"]').setValue('')

    const saveBtn = wrapper.findAll('.header-actions button').at(-1)
    await saveBtn.trigger('click')

    expect(ElMessage.warning).toHaveBeenCalledWith('请输入大模型名称')
  })

  test('缺少 url 或 token 时保存被拒绝并告警', async () => {
    const wrapper = await mountPage()
    await wrapper.find('input[placeholder*="API地址"]').setValue('')

    const saveBtn = wrapper.findAll('.header-actions button').at(-1)
    await saveBtn.trigger('click')

    expect(ElMessage.warning).toHaveBeenCalledWith('请填写API地址和密钥')
  })

  test('修改已有配置并保存,更新成功', async () => {
    const wrapper = await mountPage()
    await wrapper.find('input[placeholder="请输入大模型名称"]').setValue('GPT-4 改名')
    // 种子数据无 token,需补上才能通过保存校验
    await wrapper.find('input[placeholder="请输入API密钥"]').setValue('sk-test')

    const saveBtn = wrapper.findAll('.header-actions button').at(-1)
    await saveBtn.trigger('click')
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('大模型配置更新成功')
    const names = wrapper.findAll('.llm-item .llm-name').map(n => n.text())
    expect(names).toContain('GPT-4 改名')
  })
})

describe('LlmPage 复制与删除', () => {
  test('复制生成副本并持久化', async () => {
    const wrapper = await mountPage()
    await wrapper.findAllComponents({ name: 'ElDropdown' })[0].vm.$emit('command', 'duplicate')
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('大模型配置复制成功')
    expect(wrapper.findAll('.llm-item')).toHaveLength(4)
    expect(wrapper.text()).toContain('GPT-4 (副本)')
  })

  test('确认后删除并持久化', async () => {
    const wrapper = await mountPage()
    await wrapper.findAllComponents({ name: 'ElDropdown' })[0].vm.$emit('command', 'delete')
    await flushAsync()

    expect(ElMessageBox.confirm).toHaveBeenCalled()
    expect(ElMessage.success).toHaveBeenCalledWith('大模型配置删除成功')
    expect(wrapper.findAll('.llm-item')).toHaveLength(2)
  })

  test('取消删除时列表不变', async () => {
    ElMessageBox.confirm.mockRejectedValueOnce(new Error('cancel'))
    const wrapper = await mountPage()
    await wrapper.findAllComponents({ name: 'ElDropdown' })[0].vm.$emit('command', 'delete')
    await flushAsync()

    expect(wrapper.findAll('.llm-item')).toHaveLength(3)
    expect(ElMessage.success).not.toHaveBeenCalledWith('大模型配置删除成功')
  })
})

describe('LlmPage 测试连接', () => {
  test('缺 token 时测试被拒绝并告警', async () => {
    const wrapper = await mountPage()
    // 选中第三个(Gemini Pro,种子无 token)
    await wrapper.findAll('.llm-item')[2].trigger('click')

    const testBtn = wrapper.findAll('.header-actions button')[0]
    await testBtn.trigger('click')

    expect(ElMessage.warning).toHaveBeenCalledWith('请填写API地址和密钥后再测试')
  })

  test('测试成功后状态标签变为已测试并落库', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.9)
    const wrapper = await mountPage()
    // 选中第三个(待测试),补 token
    await wrapper.findAll('.llm-item')[2].trigger('click')
    await wrapper.find('input[placeholder="请输入API密钥"]').setValue('sk-test')

    const testBtn = wrapper.findAll('.header-actions button')[0]
    await testBtn.trigger('click')
    await flushAsync()

    const tags = wrapper.findAll('.llm-item .el-tag')
    expect(tags[2].text()).toBe('已测试')
    expect(storage.__peek('llms').find(l => l.id === 3).status).toBe('tested')
  })
})
