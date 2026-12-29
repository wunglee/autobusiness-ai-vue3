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
const { default: DataSourcePage } = await import('@/views/DataSources/DataSourcePage.vue')

beforeEach(async () => {
  await storage.__seed()
  vi.clearAllMocks()
})

async function mountPage() {
  const wrapper = mountView(DataSourcePage)
  await flushAsync()
  return wrapper
}

describe('DataSourcePage 加载与展示', () => {
  test('挂载后加载种子数据源并自动选中第一个', async () => {
    const wrapper = await mountPage()

    const items = wrapper.findAll('.ds-item')
    expect(items).toHaveLength(3)
    expect(items[0].text()).toContain('用户数据库')
    expect(items[0].classes()).toContain('active')

    // 表单回填选中项
    expect(wrapper.find('.ds-form input').element.value).toBe('用户数据库')
  })

  test('状态标签按 tested/failed/untested 渲染不同文案', async () => {
    const wrapper = await mountPage()
    const tags = wrapper.findAll('.ds-item .el-tag')
    expect(tags[0].text()).toBe('已测试')
    expect(tags[1].text()).toBe('待测试')
    expect(tags[2].text()).toBe('测试失败')
  })

  test('点击列表项切换选中并回填表单', async () => {
    const wrapper = await mountPage()
    await wrapper.findAll('.ds-item')[1].trigger('click')

    expect(wrapper.findAll('.ds-item')[1].classes()).toContain('active')
    expect(wrapper.find('.ds-form input').element.value).toBe('产品数据库')
  })
})

describe('DataSourcePage 新建与保存', () => {
  test('新建在列表尾部加未命名草稿并选中', async () => {
    const wrapper = await mountPage()
    const newBtn = wrapper.findAll('.panel-header button')[0]
    await newBtn.trigger('click')

    const items = wrapper.findAll('.ds-item')
    expect(items).toHaveLength(4)
    expect(items[3].text()).toContain('未命名')
    expect(items[3].classes()).toContain('active')
  })

  test('已有未保存草稿时不重复创建(聚焦旧草稿)', async () => {
    const wrapper = await mountPage()
    const newBtn = wrapper.findAll('.panel-header button')[0]
    await newBtn.trigger('click')
    await newBtn.trigger('click') // 连点两次
    await flushAsync()

    // 只有一个 __draft__,不产生重复 key
    expect(wrapper.findAll('.ds-item')).toHaveLength(4)
    expect(ElMessage.info).toHaveBeenCalledWith('已存在未保存的新建草稿')
  })

  test('草稿未命名时保存被拒绝并告警', async () => {
    const wrapper = await mountPage()
    await wrapper.findAll('.panel-header button')[0].trigger('click')

    // 直接点保存(名称为「未命名」)
    const saveBtn = wrapper.findAll('.header-actions button').at(-1)
    await saveBtn.trigger('click')
    expect(ElMessage.warning).toHaveBeenCalledWith('请为新建数据源输入名称')
  })

  test('保存失败时按钮 loading 复位且报错', async () => {
    const { datasourceApi } = await import('@/api')
    const spy = vi.spyOn(datasourceApi, 'create').mockRejectedValueOnce(new Error('STORAGE_FULL'))
    const wrapper = await mountPage()
    await wrapper.findAll('.panel-header button')[0].trigger('click')

    const inputs = wrapper.findAll('.ds-form input')
    await inputs[0].setValue('测试库')
    await wrapper.find('input[placeholder*="主机地址"]').setValue('db.local')
    await wrapper.find('input[placeholder*="用户名"]').setValue('root')
    const saveBtn = wrapper.findAll('.header-actions button').at(-1)
    await saveBtn.trigger('click')
    await flushAsync()

    expect(ElMessage.error).toHaveBeenCalledWith('保存失败，请重试')
    expect(saveBtn.classes()).not.toContain('is-loading') // finally 复位
    spy.mockRestore()
  })

  test('填写完整后保存,草稿落库', async () => {
    const wrapper = await mountPage()
    await wrapper.findAll('.panel-header button')[0].trigger('click')

    // 填名称/主机/用户名(前三个 input)
    const inputs = wrapper.findAll('.ds-form input')
    await inputs[0].setValue('测试库')
    // host 在第 3 个输入框区域,用 v-model 直接写更稳:找 placeholder
    const hostInput = wrapper.find('input[placeholder*="主机地址"]')
    await hostInput.setValue('db.local')
    const userInput = wrapper.find('input[placeholder*="用户名"]')
    await userInput.setValue('root')

    const saveBtn = wrapper.findAll('.header-actions button').at(-1)
    await saveBtn.trigger('click')
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('数据源创建成功')
    // 草稿被真实数据替换
    const names = wrapper.findAll('.ds-item .ds-name').map(n => n.text())
    expect(names).toContain('测试库')
    expect(names).not.toContain('未命名')
  })
})

describe('DataSourcePage 删除', () => {
  test('确认后删除并持久化', async () => {
    const wrapper = await mountPage()
    // script setup 的方法不暴露给 vm,通过下拉项的 command 触发更接近真实交互;
    // 这里直接调用模板同款的 @command 回调参数
    await wrapper.findComponent({ name: 'ElDropdown' }).vm.$emit('command', 'delete')
    await flushAsync()

    expect(ElMessageBox.confirm).toHaveBeenCalled()
    expect(ElMessage.success).toHaveBeenCalledWith('数据源删除成功')
    expect(wrapper.findAll('.ds-item')).toHaveLength(2)
  })

  test('取消删除时列表不变', async () => {
    ElMessageBox.confirm.mockRejectedValueOnce(new Error('cancel'))
    const wrapper = await mountPage()
    await wrapper.findComponent({ name: 'ElDropdown' }).vm.$emit('command', 'delete')
    await flushAsync()

    expect(wrapper.findAll('.ds-item')).toHaveLength(3)
    expect(ElMessage.success).not.toHaveBeenCalledWith('数据源删除成功')
  })
})
