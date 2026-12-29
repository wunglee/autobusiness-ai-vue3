import { describe, test, expect, beforeEach, vi } from 'vitest'
import { mountView, flushAsync } from '../helpers/mountApp.js'

vi.mock('element-plus', async (importOriginal) => {
  const actual = await importOriginal()
  const { createMessageStubs } = await import('../helpers/messageStubs.js')
  return { ...actual, ...createMessageStubs() }
})

const { ElMessage } = await import('element-plus')
const { default: TypeList } = await import('@/views/Workspace/TaskConfig/TypeList.vue')
const { ElDropdown } = await import('element-plus')

beforeEach(() => {
  vi.clearAllMocks()
  document.body.replaceChildren()
})

const TYPES = () => [
  { id: 't1', name: '开发任务', description: '写代码', icon: '💻', color: '#409eff', createdAt: '2024-01-01', statuses: [{}, {}, {}], isSystemType: true },
  { id: 't2', name: '测试任务', description: '', icon: '🧪', color: '#67c23a', createdAt: null, statuses: null, isSystemType: false }
]

const mountList = (types = TYPES(), currentTypeId = null) =>
  mountView(TypeList, { props: { types, currentTypeId } })

describe('TypeList 渲染', () => {
  test('渲染类型条目:名称/描述/系统标签/状态数', () => {
    const wrapper = mountList()
    const items = wrapper.findAll('.type-item')
    expect(items).toHaveLength(2)
    expect(items[0].text()).toContain('开发任务')
    expect(items[0].text()).toContain('系统')
    expect(items[0].text()).toContain('3 个状态')
    // 空描述与空状态的降级
    expect(items[1].text()).toContain('暂无描述')
    expect(items[1].text()).toContain('0 个状态')
  })

  test('currentTypeId 对应条目带 active 样式', () => {
    const wrapper = mountList(TYPES(), 't2')
    expect(wrapper.findAll('.type-item')[1].classes()).toContain('active')
  })

  test('空列表显示创建引导', () => {
    const wrapper = mountList([])
    expect(wrapper.text()).toContain('暂无任务类型，点击上方按钮创建')
  })
})

describe('TypeList 搜索过滤', () => {
  test('按名称过滤(大小写不敏感)', async () => {
    const wrapper = mountList()
    await wrapper.find('input[placeholder="搜索类型..."]').setValue('开发')
    expect(wrapper.findAll('.type-item')).toHaveLength(1)
  })

  test('description 为 null 的旧数据搜索不崩', async () => {
    // 旧数据/导入数据 description 可为 null(此前 toLowerCase 直调即崩)
    const types = TYPES().map(t => ({ ...t, description: null }))
    const wrapper = mountList(types)
    await wrapper.find('input[placeholder="搜索类型..."]').setValue('开发')

    expect(wrapper.findAll('.type-item')).toHaveLength(1)
  })

  test('按描述过滤', async () => {
    const wrapper = mountList()
    await wrapper.find('input[placeholder="搜索类型..."]').setValue('写代码')
    expect(wrapper.findAll('.type-item')).toHaveLength(1)
  })

  test('无匹配时显示未找到提示', async () => {
    const wrapper = mountList()
    await wrapper.find('input[placeholder="搜索类型..."]').setValue('不存在的东西')
    expect(wrapper.text()).toContain('未找到匹配的任务类型')
  })
})

describe('TypeList 交互', () => {
  test('点击条目 emit select', async () => {
    const wrapper = mountList()
    await wrapper.findAll('.type-item')[1].trigger('click')
    expect(wrapper.emitted('select')).toEqual([['t2']])
  })

  test('点击操作区不冒泡为选中(@click.stop)', async () => {
    const wrapper = mountList()
    await wrapper.findAll('.type-actions')[0].trigger('click')
    expect(wrapper.emitted('select')).toBeUndefined()
  })

  test('新建按钮 emit create', async () => {
    const wrapper = mountList()
    await wrapper.find('.add-type-btn').trigger('click')
    expect(wrapper.emitted('create')).toBeTruthy()
  })

  test('下拉命令:复制/删除透传 emit', async () => {
    const wrapper = mountList()
    // 按条目文本定位其下拉(不依赖渲染顺序)
    const dropdownOf = (name) =>
      wrapper.findAll('.type-item').find(i => i.text().includes(name)).findComponent(ElDropdown)
    dropdownOf('开发任务').vm.$emit('command', 'duplicate')
    dropdownOf('测试任务').vm.$emit('command', 'delete')
    await flushAsync()

    expect(wrapper.emitted('duplicate')).toEqual([['t1']])
    expect(wrapper.emitted('delete')).toEqual([['t2']])
  })

  test('下拉命令:导出生成 JSON 下载并提示', async () => {
    // jsdom 无 URL.createObjectURL,打桩并在测后恢复
    const originalCreate = URL.createObjectURL
    const originalRevoke = URL.revokeObjectURL
    URL.createObjectURL = vi.fn(() => 'blob:mock')
    URL.revokeObjectURL = vi.fn()
    try {
      const wrapper = mountList()
      const dropdown = wrapper.findAllComponents(ElDropdown)[0]
      dropdown.vm.$emit('command', 'export')
      await flushAsync()

      expect(URL.createObjectURL).toHaveBeenCalled()
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock')
      expect(ElMessage.success).toHaveBeenCalledWith('任务类型已导出')
    } finally {
      URL.createObjectURL = originalCreate
      URL.revokeObjectURL = originalRevoke
    }
  })
})
