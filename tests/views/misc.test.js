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

const { mockPush } = vi.hoisted(() => ({ mockPush: vi.fn() }))

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useRoute: () => ({ path: '/', params: {}, query: {} })
}))

const storage = await import('@/storage/index.js')
const { ElMessageBox } = await import('element-plus')
const { default: HomePage } = await import('@/views/HomePage.vue')
const { default: WorkspaceLayout } = await import('@/layouts/WorkspaceLayout.vue')
const { default: ResizableDivider } = await import('@/components/ResizableDivider.vue')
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
  // 注:路由跳转用例在 HomePage.test.js
})

describe('WorkspaceLayout 布局', () => {
  test('渲染 6 个导航菜单项', () => {
    const wrapper = mountView(WorkspaceLayout, {
      global: {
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

describe('useNamedEntityActions 命名实体操作 hook', () => {
  test('handleCreate 确认时返回输入的名称', async () => {
    // 用例自带输入,不依赖 messageStubs 的写死默认值
    ElMessageBox.prompt.mockResolvedValueOnce({ value: '自定义空间名', action: 'confirm' })
    const { handleCreate } = useNamedEntityActions()

    await expect(handleCreate()).resolves.toBe('自定义空间名')
    expect(ElMessageBox.prompt).toHaveBeenCalled()
  })

  test('handleCreate 取消时返回 undefined', async () => {
    ElMessageBox.prompt.mockRejectedValueOnce(new Error('cancel'))
    const { handleCreate } = useNamedEntityActions()

    await expect(handleCreate()).resolves.toBeUndefined()
  })

  test('handleRename 预填当前名称并返回新名称', async () => {
    ElMessageBox.prompt.mockResolvedValueOnce({ value: '改名之后', action: 'confirm' })
    const { handleRename } = useNamedEntityActions()

    await expect(handleRename('旧名称')).resolves.toBe('改名之后')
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
