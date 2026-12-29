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
const { default: FileSetPage } = await import('@/views/FileSet/FileSetPage.vue')

beforeEach(async () => {
  await storage.__seed()
  vi.clearAllMocks()
})

afterEach(() => {
  document.body.replaceChildren()
})

async function mountPage() {
  const wrapper = mountView(FileSetPage)
  await flushAsync()
  return wrapper
}

function fileTable(wrapper) {
  return wrapper.findAllComponents({ name: 'ElTable' })[0]
}

function urlTable(wrapper) {
  return wrapper.findAllComponents({ name: 'ElTable' })[1]
}

async function switchToUrlTab(wrapper) {
  await wrapper.findAll('.el-tabs__item')[1].trigger('click')
  await flushAsync()
}

/** VTU 默认禁用 teleport,el-dialog 内容渲染在 wrapper 内 */
async function setDialogInput(wrapper, placeholder, value) {
  await wrapper.find(`.el-dialog input[placeholder="${placeholder}"]`).setValue(value)
}

async function clickDialogSave(wrapper) {
  await wrapper.findAll('.el-dialog .form-actions button').at(-1).trigger('click')
  await flushAsync()
}

function findButton(wrapper, text) {
  return wrapper.findAll('button').find(b => b.text().includes(text))
}

describe('FileSetPage 加载与 tab 切换', () => {
  test('挂载后文件 tab 加载 5 个文件', async () => {
    const wrapper = await mountPage()

    const rows = fileTable(wrapper).findAll('.el-table__body tr')
    expect(rows).toHaveLength(5)
    expect(rows[0].text()).toContain('project-doc.pdf')
  })

  test('切换到网址 tab 后加载 5 个网址', async () => {
    const wrapper = await mountPage()
    await switchToUrlTab(wrapper)

    const rows = urlTable(wrapper).findAll('.el-table__body tr')
    expect(rows).toHaveLength(5)
    expect(rows[0].text()).toContain('OpenAI API文档')
  })
})

describe('FileSetPage 网址增删改', () => {
  test('新增网址保存后落库', async () => {
    const wrapper = await mountPage()
    await switchToUrlTab(wrapper)

    await findButton(wrapper, '新增网址').trigger('click')
    await flushAsync()
    await setDialogInput(wrapper, '请输入网址名称', '测试网址')
    await setDialogInput(wrapper, '请输入网址URL', 'https://test.example.com')
    await clickDialogSave(wrapper)

    expect(ElMessage.success).toHaveBeenCalledWith('网址添加成功')
    expect(storage.__peek('urls').map(u => u.name)).toContain('测试网址')
    expect(urlTable(wrapper).findAll('.el-table__body tr')).toHaveLength(6)
  })

  test('名称或网址为空时保存被拒绝并告警', async () => {
    const wrapper = await mountPage()
    await switchToUrlTab(wrapper)

    await findButton(wrapper, '新增网址').trigger('click')
    await flushAsync()
    await clickDialogSave(wrapper)

    expect(ElMessage.warning).toHaveBeenCalledWith('请填写名称和网址')
    expect(storage.__peek('urls')).toHaveLength(5)
  })

  test('编辑网址回填表单,保存后更新', async () => {
    const wrapper = await mountPage()
    await switchToUrlTab(wrapper)

    await urlTable(wrapper).findAll('button[title="编辑"]')[0].trigger('click')
    await flushAsync()

    const nameInput = wrapper.find('.el-dialog input[placeholder="请输入网址名称"]')
    expect(nameInput.element.value).toBe('OpenAI API文档')

    await setDialogInput(wrapper, '请输入网址名称', 'OpenAI文档改')
    await clickDialogSave(wrapper)

    expect(ElMessage.success).toHaveBeenCalledWith('网址更新成功')
    expect(storage.__peek('urls')[0].name).toBe('OpenAI文档改')
  })

  test('确认后删除网址', async () => {
    const wrapper = await mountPage()
    await switchToUrlTab(wrapper)

    await urlTable(wrapper).findAll('button[title="删除"]')[0].trigger('click')
    await flushAsync()

    expect(ElMessageBox.confirm).toHaveBeenCalled()
    expect(ElMessage.success).toHaveBeenCalledWith('网址删除成功')
    expect(urlTable(wrapper).findAll('.el-table__body tr')).toHaveLength(4)
  })

  test('删除网址失败时提示错误(不静默)', async () => {
    const { filesetApi } = await import('@/api')
    const spy = vi.spyOn(filesetApi, 'removeUrl').mockRejectedValueOnce(new Error('STORAGE_FULL'))
    const wrapper = await mountPage()
    await switchToUrlTab(wrapper)

    await urlTable(wrapper).findAll('button[title="删除"]')[0].trigger('click')
    await flushAsync()

    expect(ElMessage.error).toHaveBeenCalledWith('删除失败，请重试')
    expect(urlTable(wrapper).findAll('.el-table__body tr')).toHaveLength(5)
    spy.mockRestore()
  })

  test('取消删除网址:列表不变', async () => {
    ElMessageBox.confirm.mockRejectedValueOnce(new Error('cancel'))
    const wrapper = await mountPage()
    await switchToUrlTab(wrapper)

    await urlTable(wrapper).findAll('button[title="删除"]')[0].trigger('click')
    await flushAsync()

    expect(urlTable(wrapper).findAll('.el-table__body tr')).toHaveLength(5)
    expect(storage.__peek('urls')).toHaveLength(5)
  })
})

describe('FileSetPage 文件批量删除与搜索', () => {
  test('勾选两个文件后批量删除', async () => {
    const wrapper = await mountPage()

    fileTable(wrapper).vm.$emit('selection-change', [{ id: 1 }, { id: 2 }])
    await wrapper.vm.$nextTick()

    const deleteBtn = findButton(wrapper, '删除选中')
    expect(deleteBtn.attributes('disabled')).toBeUndefined()
    await deleteBtn.trigger('click')
    await flushAsync()

    expect(ElMessageBox.confirm).toHaveBeenCalled()
    expect(ElMessage.success).toHaveBeenCalledWith('批量删除成功')
    expect(fileTable(wrapper).findAll('.el-table__body tr')).toHaveLength(3)
    expect(storage.__peek('files')).toHaveLength(3)
  })

  test('未勾选时批量删除按钮禁用', async () => {
    const wrapper = await mountPage()

    const deleteBtn = findButton(wrapper, '删除选中')
    expect(deleteBtn.attributes('disabled')).toBeDefined()
  })

  test('按文件名搜索过滤列表', async () => {
    const wrapper = await mountPage()

    await wrapper.find('input[placeholder="搜索文件名或类型"]').setValue('project')
    await wrapper.vm.$nextTick()

    const rows = fileTable(wrapper).findAll('.el-table__body tr')
    expect(rows).toHaveLength(1)
    expect(rows[0].text()).toContain('project-doc.pdf')
  })

  test('按类型搜索过滤列表', async () => {
    const wrapper = await mountPage()

    await wrapper.find('input[placeholder="搜索文件名或类型"]').setValue('Excel')
    await wrapper.vm.$nextTick()

    const rows = fileTable(wrapper).findAll('.el-table__body tr')
    expect(rows).toHaveLength(1)
    expect(rows[0].text()).toContain('data-sample.xlsx')
  })
})
