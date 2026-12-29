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
const { default: McpPage } = await import('@/views/Mcp/McpPage.vue')

beforeEach(async () => {
  await storage.__seed()
  vi.clearAllMocks()
})

afterEach(() => {
  document.body.replaceChildren()
})

async function mountPage() {
  const wrapper = mountView(McpPage)
  await flushAsync()
  return wrapper
}

/** VTU 默认禁用 teleport,el-dialog 内容渲染在 wrapper 内 */
async function setDialogInput(wrapper, placeholder, value) {
  await wrapper.find(`.el-dialog input[placeholder="${placeholder}"]`).setValue(value)
}

async function clickDialogSave(wrapper) {
  await wrapper.findAll('.el-dialog__footer button').at(-1).trigger('click')
  await flushAsync()
}

describe('McpPage 加载与展示', () => {
  test('挂载后加载 2 个服务器并选中第一个', async () => {
    const wrapper = await mountPage()

    const items = wrapper.findAll('.server-item')
    expect(items).toHaveLength(2)
    expect(items[0].text()).toContain('服务器1')
    expect(items[0].classes()).toContain('active')
  })

  test('挂载后加载 6 个 MCP 服务', async () => {
    const wrapper = await mountPage()

    expect(wrapper.find('.service-count').text()).toBe('6 个服务')
    expect(wrapper.findAll('.service-table tbody tr')).toHaveLength(6)
    expect(wrapper.find('.service-table').text()).toContain('FileProcessor')
  })
})

describe('McpPage 服务器增删改', () => {
  test('新增服务器保存后落库并出现在列表', async () => {
    const wrapper = await mountPage()
    await wrapper.find('.mcp-servers-panel .panel-header button').trigger('click')
    await flushAsync()

    await setDialogInput(wrapper, '请输入服务器名称', '测试服务器')
    await setDialogInput(wrapper, '请输入服务器地址', 'http://localhost:9000')
    await clickDialogSave(wrapper)

    expect(ElMessage.success).toHaveBeenCalledWith('服务器添加成功')
    expect(wrapper.findAll('.server-item')).toHaveLength(3)
    expect(storage.__peek('mcpServers').map(s => s.name)).toContain('测试服务器')
  })

  test('名称或地址为空时保存被拒绝并告警', async () => {
    const wrapper = await mountPage()
    await wrapper.find('.mcp-servers-panel .panel-header button').trigger('click')
    await flushAsync()

    await clickDialogSave(wrapper)

    expect(ElMessage.warning).toHaveBeenCalledWith('请填写服务器名称和地址')
    expect(storage.__peek('mcpServers')).toHaveLength(2)
  })

  test('编辑服务器改名后保存', async () => {
    const wrapper = await mountPage()
    await wrapper.findAllComponents({ name: 'ElDropdown' })[0].vm.$emit('command', 'edit')
    await flushAsync()

    // 表单回填了原名称
    const nameInput = wrapper.find('.el-dialog input[placeholder="请输入服务器名称"]')
    expect(nameInput.element.value).toBe('服务器1')

    await setDialogInput(wrapper, '请输入服务器名称', '服务器1改')
    await clickDialogSave(wrapper)

    expect(ElMessage.success).toHaveBeenCalledWith('服务器更新成功')
    expect(storage.__peek('mcpServers')[0].name).toBe('服务器1改')
  })

  test('确认后删除服务器', async () => {
    const wrapper = await mountPage()
    await wrapper.findAllComponents({ name: 'ElDropdown' })[0].vm.$emit('command', 'delete')
    await flushAsync()

    expect(ElMessageBox.confirm).toHaveBeenCalled()
    expect(ElMessage.success).toHaveBeenCalledWith('服务器删除成功')
    expect(wrapper.findAll('.server-item')).toHaveLength(1)
    expect(storage.__peek('mcpServers')).toHaveLength(1)
  })
})

describe('McpPage 服务启停与配置', () => {
  test('关闭已启用的服务后持久化 enabled=false', async () => {
    const wrapper = await mountPage()
    // 第一个服务 FileProcessor 种子为 enabled=true
    const sw = wrapper.findAllComponents({ name: 'ElSwitch' })[0]
    sw.vm.$emit('update:modelValue', false)
    sw.vm.$emit('change', false)
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('MCP客户端已停止')
    expect(storage.__peek('mcpServices').find(s => s.id === 1).enabled).toBe(false)
  })

  test('启停失败时开关回滚并提示', async () => {
    // api 失败:开关已翻转,必须回滚且报错,不能停在"已翻转+假成功"
    const { mcpApi } = await import('@/api')
    const spy = vi.spyOn(mcpApi, 'toggleService').mockRejectedValueOnce(new Error('STORAGE_FULL'))
    const wrapper = await mountPage()
    const sw = wrapper.findAllComponents({ name: 'ElSwitch' })[0]
    sw.vm.$emit('update:modelValue', false)
    sw.vm.$emit('change', false)
    await flushAsync()

    expect(ElMessage.error).toHaveBeenCalledWith('操作失败，请重试')
    expect(sw.props('modelValue')).toBe(true) // 已回滚
    expect(storage.__peek('mcpServices').find(s => s.id === 1).enabled).toBe(true) // 未落库
    spy.mockRestore()
  })

  test('启动已停用的服务后持久化 enabled=true', async () => {
    const wrapper = await mountPage()
    // 第三个服务 WebScraper 种子为 enabled=false
    const sw = wrapper.findAllComponents({ name: 'ElSwitch' })[2]
    sw.vm.$emit('update:modelValue', true)
    sw.vm.$emit('change', true)
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('MCP客户端启动中...')
    expect(storage.__peek('mcpServices').find(s => s.id === 3).enabled).toBe(true)
  })

  test('点配置回填表单,修改启动命令后保存', async () => {
    const wrapper = await mountPage()
    await wrapper.findAll('.service-table tbody button')[0].trigger('click')

    // 配置表单回填服务名
    expect(wrapper.find('.config-form input').element.value).toBe('FileProcessor')

    await wrapper.find('input[placeholder="请输入启动命令"]').setValue('new-command')
    await wrapper.findAll('.config-form button')[0].trigger('click')
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('服务配置已保存')
    expect(storage.__peek('mcpServices').find(s => s.id === 1).command).toBe('new-command')
  })
})
