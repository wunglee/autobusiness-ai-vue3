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
// mountView 的 options 展开会整体覆盖合并后的 global,传 stubs 时需自带 plugins
const { default: ElementPlus } = await import('element-plus')
const { triggerApi } = await import('@/api')
const { default: TriggerManagement } = await import('@/views/Workspace/TaskConfig/TriggerManagement.vue')

function mountPage() {
  // 卡片本身是普通 DOM;浮层交互一律走组件 emit,不需要打桩 teleport
  // (stubs:{teleport:true} 会让 ElSelect/ElDropdown 浮层递归更新死循环)
  return mountView(TriggerManagement, {
    global: { plugins: [ElementPlus] }
  })
}

/** 卡片内的操作下拉:第一张卡片 command { action, instance } */
async function fireCardAction(wrapper, cardIndex, action) {
  const card = wrapper.findAll('.instance-card')[cardIndex]
  const dropdown = card.findComponent({ name: 'ElDropdown' })
  const instance = (await triggerApi.list())[cardIndex]
  await dropdown.vm.$emit('command', { action, instance })
  await flushAsync()
}

beforeEach(async () => {
  await storage.__seed()
  vi.clearAllMocks()
})

describe('TriggerManagement 加载与展示', () => {
  test('挂载后加载 2 个种子触发器实例', async () => {
    const wrapper = mountPage()
    await flushAsync()

    const cards = wrapper.findAll('.instance-card')
    expect(cards).toHaveLength(2)
    expect(cards[0].find('h3').text()).toBe('高优先级任务检查')
    expect(cards[1].find('h3').text()).toBe('截止日期预警')
    // 禁用的实例带 disabled 样式
    expect(cards[0].classes()).not.toContain('disabled')
    expect(cards[1].classes()).toContain('disabled')
    // 使用统计展示
    expect(cards[0].text()).toContain('15 个转换使用')
  })
})

describe('TriggerManagement 过滤 computed', () => {
  test('按关键字搜索名称或描述', async () => {
    const wrapper = mountPage()
    await flushAsync()

    await wrapper.find('.search-bar input').setValue('高优先级')
    expect(wrapper.findAll('.instance-card')).toHaveLength(1)
    expect(wrapper.find('.instance-card h3').text()).toBe('高优先级任务检查')

    // 描述里的关键字也能命中
    await wrapper.find('.search-bar input').setValue('截止日期')
    expect(wrapper.findAll('.instance-card')).toHaveLength(1)
    expect(wrapper.find('.instance-card h3').text()).toBe('截止日期预警')

    // 无命中时展示空状态
    await wrapper.find('.search-bar input').setValue('不存在')
    expect(wrapper.findAll('.instance-card')).toHaveLength(0)
    expect(wrapper.find('.empty-state').exists()).toBe(true)
  })

  test('按启用状态过滤', async () => {
    const wrapper = mountPage()
    await flushAsync()

    const statusSelect = wrapper.findAllComponents({ name: 'ElSelect' })[0]
    await statusSelect.vm.$emit('update:modelValue', 'enabled')
    expect(wrapper.findAll('.instance-card')).toHaveLength(1)
    expect(wrapper.find('.instance-card h3').text()).toBe('高优先级任务检查')

    await statusSelect.vm.$emit('update:modelValue', 'disabled')
    expect(wrapper.findAll('.instance-card')).toHaveLength(1)
    expect(wrapper.find('.instance-card h3').text()).toBe('截止日期预警')
  })

  test('按分类过滤', async () => {
    const wrapper = mountPage()
    await flushAsync()

    const categorySelect = wrapper.findAllComponents({ name: 'ElSelect' })[1]
    await categorySelect.vm.$emit('update:modelValue', 'condition')
    expect(wrapper.findAll('.instance-card')).toHaveLength(1)
    expect(wrapper.find('.instance-card h3').text()).toBe('高优先级任务检查')

    // 种子里没有 custom 分类,过滤后为空
    await categorySelect.vm.$emit('update:modelValue', 'custom')
    expect(wrapper.findAll('.instance-card')).toHaveLength(0)
  })

  test('清除筛选恢复全部实例', async () => {
    const wrapper = mountPage()
    await flushAsync()

    await wrapper.find('.search-bar input').setValue('高优先级')
    expect(wrapper.findAll('.instance-card')).toHaveLength(1)

    await wrapper.find('.search-bar button').trigger('click')
    expect(wrapper.findAll('.instance-card')).toHaveLength(2)
    expect(wrapper.find('.search-bar input').element.value).toBe('')
  })
})

describe('TriggerManagement 删除', () => {
  test('使用中的触发器删除被拒绝并告警 TRIGGER_IN_USE', async () => {
    const wrapper = mountPage()
    await flushAsync()

    // 种子实例 1 usageCount=15
    await fireCardAction(wrapper, 0, 'delete')

    expect(ElMessageBox.confirm).toHaveBeenCalledWith(
      expect.stringContaining('高优先级任务检查'),
      '确认删除',
      expect.any(Object)
    )
    expect(ElMessage.warning).toHaveBeenCalledWith('该触发器实例正在被使用，无法删除')
    expect(storage.__peek('triggers')).toHaveLength(2)
    expect(wrapper.findAll('.instance-card')).toHaveLength(2)
  })

  test('未使用的触发器确认后删除并持久化', async () => {
    // 把实例 2 的 usageCount 清零,绕过使用中保护
    await triggerApi.update(2, { usageCount: 0 })
    const wrapper = mountPage()
    await flushAsync()

    await fireCardAction(wrapper, 1, 'delete')

    expect(ElMessage.success).toHaveBeenCalledWith('触发器实例删除成功')
    const remaining = storage.__peek('triggers')
    expect(remaining).toHaveLength(1)
    expect(remaining[0].id).toBe(1)
    expect(wrapper.findAll('.instance-card')).toHaveLength(1)
  })

  test('取消删除时列表不变', async () => {
    ElMessageBox.confirm.mockRejectedValueOnce(new Error('cancel'))
    const wrapper = mountPage()
    await flushAsync()

    await fireCardAction(wrapper, 0, 'delete')

    expect(storage.__peek('triggers')).toHaveLength(2)
    expect(ElMessage.warning).not.toHaveBeenCalled()
    expect(ElMessage.success).not.toHaveBeenCalledWith('触发器实例删除成功')
  })
})

describe('TriggerManagement 复制与启停', () => {
  test('复制实例后追加「副本」并持久化', async () => {
    const wrapper = mountPage()
    await flushAsync()

    await fireCardAction(wrapper, 0, 'duplicate')

    expect(ElMessage.success).toHaveBeenCalledWith('触发器实例复制成功')
    const triggers = storage.__peek('triggers')
    expect(triggers).toHaveLength(3)
    expect(triggers[2].name).toBe('高优先级任务检查 (副本)')
    expect(triggers[2].usageCount).toBe(0)
    expect(wrapper.findAll('.instance-card')).toHaveLength(3)
  })

  test('切换开关禁用实例,状态持久化到存储', async () => {
    const wrapper = mountPage()
    await flushAsync()

    const card = wrapper.findAll('.instance-card')[0]
    const switchComp = card.findComponent({ name: 'ElSwitch' })
    await switchComp.vm.$emit('update:modelValue', false)
    await switchComp.vm.$emit('change', false)
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('触发器实例已禁用')
    expect(storage.__peek('triggers').find(t => t.id === 1).enabled).toBe(false)
    expect(wrapper.findAll('.instance-card')[0].classes()).toContain('disabled')
  })

  test('启用已禁用实例,提示文案随状态变化', async () => {
    const wrapper = mountPage()
    await flushAsync()

    const card = wrapper.findAll('.instance-card')[1]
    const switchComp = card.findComponent({ name: 'ElSwitch' })
    await switchComp.vm.$emit('update:modelValue', true)
    await switchComp.vm.$emit('change', true)
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('触发器实例已启用')
    expect(storage.__peek('triggers').find(t => t.id === 2).enabled).toBe(true)
    expect(wrapper.findAll('.instance-card')[1].classes()).not.toContain('disabled')
  })
})
