import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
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

const { mockPush } = vi.hoisted(() => ({ mockPush: vi.fn() }))

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useRoute: () => ({ path: '/', params: {}, query: {} })
}))

const storage = await import('@/storage/index.js')
const { ElMessageBox, default: ElementPlus } = await import('element-plus')
const { default: HomePage } = await import('@/views/HomePage.vue')
const { default: WorkspaceLayout } = await import('@/layouts/WorkspaceLayout.vue')
const { default: ResizableDivider } = await import('@/components/ResizableDivider.vue')
const { default: WorkspaceList } = await import('@/views/Workspace/WorkspaceList.vue')
const { useListFilter } = await import('@/components/useListFilter')
const { useNamedEntityActions } = await import('@/components/useNamedEntityActions')

beforeEach(async () => {
  await storage.__seed()
  vi.clearAllMocks()
})

afterEach(() => {
  document.body.replaceChildren()
})

describe('HomePage 首页', () => {
  test('渲染标题与 4 个特性卡片', () => {
    const wrapper = mountView(HomePage)

    expect(wrapper.find('.hero-title').text()).toBe('醒客自主智能体')
    const cards = wrapper.findAll('.feature-card')
    expect(cards).toHaveLength(4)
    expect(wrapper.text()).toContain('智能体配置')
    expect(wrapper.text()).toContain('智能对话')
    expect(wrapper.text()).toContain('数据源整合')
    expect(wrapper.text()).toContain('工作区管理')
  })

  test('点击开始使用跳转工作区路由', async () => {
    const wrapper = mountView(HomePage)
    await wrapper.findAll('.hero-actions button')[0].trigger('click')

    expect(mockPush).toHaveBeenCalledWith('/workspace/workspace')
  })
})

describe('WorkspaceLayout 布局', () => {
  test('渲染 6 个导航菜单项', () => {
    const wrapper = mount(WorkspaceLayout, {
      global: {
        plugins: [ElementPlus],
        stubs: {
          RouterLink: { template: '<a class="nav-item"><slot /></a>' },
          RouterView: true
        }
      }
    })

    const items = wrapper.findAll('.nav-menu .nav-item')
    expect(items).toHaveLength(6)
    expect(items.map(i => i.text())).toEqual(['工作空间', '智能体', '文件集', 'MCP', '数据源', '大模型'])
  })
})

describe('ResizableDivider 拖拽分隔条', () => {
  test('拖动时按位移差 emit drag 事件,松开后停止', async () => {
    const wrapper = mountView(ResizableDivider)

    await wrapper.find('.resizable-divider').trigger('mousedown', { clientX: 100 })
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 130 }))

    expect(wrapper.emitted('drag')).toBeTruthy()
    expect(wrapper.emitted('drag')[0]).toEqual([30])

    document.dispatchEvent(new MouseEvent('mouseup'))
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 200 }))
    expect(wrapper.emitted('drag')).toHaveLength(1)
  })
})

describe('WorkspaceList 工作区列表', () => {
  const workspaces = [
    { id: 1, name: '私域项目' },
    { id: 2, name: '醒客智能体' }
  ]

  test('按 props 渲染列表并高亮激活项', () => {
    const wrapper = mountView(WorkspaceList, {
      props: { workspaces, activeWorkspaceId: 2 }
    })

    const items = wrapper.findAll('.workspace-item')
    expect(items).toHaveLength(2)
    expect(items[0].text()).toContain('私域项目')
    expect(items[1].text()).toContain('醒客智能体')
    expect(items[1].classes()).toContain('active')
  })

  test('点击列表项 emit select-workspace', async () => {
    const wrapper = mountView(WorkspaceList, {
      props: { workspaces, activeWorkspaceId: 2 }
    })

    await wrapper.findAll('.workspace-item')[0].trigger('click')
    expect(wrapper.emitted('select-workspace')[0]).toEqual([1])
  })

  test('点击新增按钮 emit create-workspace', async () => {
    const wrapper = mountView(WorkspaceList, { props: { workspaces } })

    await wrapper.find('.sidebar-footer button').trigger('click')
    expect(wrapper.emitted('create-workspace')).toBeTruthy()
  })
})

describe('useListFilter 列表过滤 hook', () => {
  const list = () => ref([
    { id: 1, name: '苹果', type: '水果' },
    { id: 2, name: '白菜', type: '蔬菜' },
    { id: 3, name: '香蕉', type: '水果' }
  ])

  test('无关键词时返回全部,按字段过滤', () => {
    const { searchKeyword, createSearchFilteredList } = useListFilter()
    const filtered = createSearchFilteredList(list(), ['name', 'type'])

    expect(filtered.value).toHaveLength(3)

    searchKeyword.value = '苹'
    expect(filtered.value.map(i => i.name)).toEqual(['苹果'])

    searchKeyword.value = '水果'
    expect(filtered.value).toHaveLength(2)
  })

  test('关键词大小写不敏感', () => {
    const { searchKeyword, createSearchFilteredList } = useListFilter()
    const source = ref([{ id: 1, name: 'ReadMe.md' }])
    const filtered = createSearchFilteredList(source, ['name'])

    searchKeyword.value = 'readme'
    expect(filtered.value).toHaveLength(1)
  })

  test('自定义过滤函数优先生效', () => {
    const { createSearchFilteredList } = useListFilter()
    const filtered = createSearchFilteredList(list(), ['name'], (item) => item.id === 2)

    expect(filtered.value.map(i => i.name)).toEqual(['白菜'])
  })

  test('createFilteredList 排除已选中项,resetSearch 清空关键词', () => {
    const { searchKeyword, createFilteredList, resetSearch } = useListFilter()
    const selected = ref([{ id: 1, name: '苹果', type: '水果' }])
    const filtered = createFilteredList(list(), selected, ['name'])

    expect(filtered.value.map(i => i.id)).toEqual([2, 3])

    searchKeyword.value = '白菜'
    expect(filtered.value.map(i => i.id)).toEqual([2])

    resetSearch()
    expect(searchKeyword.value).toBe('')
    expect(filtered.value).toHaveLength(2)
  })
})

describe('useNamedEntityActions 命名实体操作 hook', () => {
  test('handleCreate 确认时返回输入的名称', async () => {
    const { handleCreate } = useNamedEntityActions()

    await expect(handleCreate()).resolves.toBe('新名称')
    expect(ElMessageBox.prompt).toHaveBeenCalled()
  })

  test('handleCreate 取消时返回 undefined', async () => {
    ElMessageBox.prompt.mockRejectedValueOnce(new Error('cancel'))
    const { handleCreate } = useNamedEntityActions()

    await expect(handleCreate()).resolves.toBeUndefined()
  })

  test('handleRename 预填当前名称并返回新名称', async () => {
    const { handleRename } = useNamedEntityActions()

    await expect(handleRename('旧名称')).resolves.toBe('新名称')
    const options = ElMessageBox.prompt.mock.calls.at(-1)[2]
    expect(options.inputValue).toBe('旧名称')
  })

  test('handleDelete 确认返回 true,取消返回 false', async () => {
    const { handleDelete } = useNamedEntityActions()

    await expect(handleDelete('目标')).resolves.toBe(true)
    expect(ElMessageBox.confirm).toHaveBeenCalled()

    ElMessageBox.confirm.mockRejectedValueOnce(new Error('cancel'))
    await expect(handleDelete('目标')).resolves.toBe(false)
  })
})
