import { describe, test, expect, beforeEach, vi } from 'vitest'
import { mountView, flushAsync } from '../helpers/mountApp.js'

const pushMock = vi.fn()
vi.mock('vue-router', () => ({
  useRouter: () => ({ push: pushMock })
}))

vi.mock('element-plus', async (importOriginal) => {
  const actual = await importOriginal()
  const { createMessageStubs } = await import('../helpers/messageStubs.js')
  return { ...actual, ...createMessageStubs() }
})

const { default: HomePage } = await import('@/views/HomePage.vue')

beforeEach(() => {
  pushMock.mockClear()
  document.body.replaceChildren()
  // jsdom 无 scrollIntoView
  Element.prototype.scrollIntoView = vi.fn()
})

describe('HomePage 首页', () => {
  test('点击「进入工作空间」跳转路由', async () => {
    const wrapper = mountView(HomePage)
    await wrapper.findAll('.hero-actions button').find(b => b.text().includes('开始使用')).trigger('click')

    expect(pushMock).toHaveBeenCalledWith('/workspace/workspace')
  })

  test('点击「了解更多」展开功能区并滚动过去', async () => {
    // showFeatures 用 document.querySelector 找节点,需挂载进真实 document
    const wrapper = mountView(HomePage, { attachTo: document.body })
    expect(wrapper.find('.features-section').attributes('style')).toContain('display: none')

    await wrapper.findAll('.hero-actions button').find(b => b.text().includes('了解')).trigger('click')
    await flushAsync()

    expect(wrapper.find('.features-section').attributes('style') || '').not.toContain('display: none')
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled()
    wrapper.unmount()
  })
})
