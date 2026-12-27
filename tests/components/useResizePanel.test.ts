import { describe, test, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, ref } from 'vue'
import { useResizePanel } from '@/components/useResizePanel'

/**
 * useResizePanel 依赖组件生命周期(onUnmounted),用最小宿主组件承载。
 */
function mountHarness(options = {}) {
  const widthRef = ref(300)
  const onChange = vi.fn()
  let api!: ReturnType<typeof useResizePanel>
  const Host = defineComponent({
    setup() {
      api = useResizePanel({ widthRef, onChange, ...options })
      return () => null
    }
  })
  const wrapper = mount(Host)
  return { wrapper, widthRef, onChange, api }
}

const move = (x: number, y = 0) => window.dispatchEvent(new MouseEvent('mousemove', { clientX: x, clientY: y }))
const up = () => window.dispatchEvent(new MouseEvent('mouseup'))

beforeEach(() => {
  document.body.style.cursor = ''
})

describe('useResizePanel 水平拖拽', () => {
  test('正向拖拽:宽度随位移变化并回调 onChange', () => {
    const { widthRef, onChange, api } = mountHarness()
    api.startResize(new MouseEvent('mousedown', { clientX: 100 }))

    move(150)
    expect(widthRef.value).toBe(350)
    expect(onChange).toHaveBeenCalledWith(350)

    up()
    expect(document.body.style.cursor).toBe('')
  })

  test('钳制在 min/max 之间', () => {
    const { widthRef, api } = mountHarness({ min: 200, max: 400 })
    api.startResize(new MouseEvent('mousedown', { clientX: 100 }))

    move(1000)
    expect(widthRef.value).toBe(400)
    move(-1000)
    expect(widthRef.value).toBe(200)
    up()
  })

  test('reverse 模式(右边栏):左拖变宽', () => {
    const { widthRef, api } = mountHarness({ reverse: true })
    api.startResize(new MouseEvent('mousedown', { clientX: 500 }))

    move(450) // 向左 50px → 宽度 +50
    expect(widthRef.value).toBe(350)
    up()
  })

  test('拖拽中 body 光标为 col-resize', () => {
    const { api } = mountHarness()
    api.startResize(new MouseEvent('mousedown', { clientX: 0 }))
    expect(document.body.style.cursor).toBe('col-resize')
    up()
  })
})

describe('useResizePanel 垂直拖拽', () => {
  test('垂直方向按 clientY 变化,光标为 row-resize', () => {
    const { widthRef, api } = mountHarness({ direction: 'vertical' })
    api.startResize(new MouseEvent('mousedown', { clientY: 100 }))

    expect(document.body.style.cursor).toBe('row-resize')
    move(0, 130)
    expect(widthRef.value).toBe(330)
    up()
  })

  test('垂直 + reverse', () => {
    const { widthRef, api } = mountHarness({ direction: 'vertical', reverse: true })
    api.startResize(new MouseEvent('mousedown', { clientY: 100 }))
    move(0, 70)
    expect(widthRef.value).toBe(330)
    up()
  })
})

describe('useResizePanel 光标提示与清理', () => {
  test('showResizeCursor/hideResizeCursor 切换光标', () => {
    const { api } = mountHarness()
    api.showResizeCursor()
    expect(document.body.style.cursor).toBe('col-resize')
    api.hideResizeCursor()
    expect(document.body.style.cursor).toBe('')
  })

  test('拖拽中 hideResizeCursor 不清除光标', () => {
    const { api } = mountHarness()
    api.startResize(new MouseEvent('mousedown', { clientX: 0 }))
    api.hideResizeCursor()
    expect(document.body.style.cursor).toBe('col-resize')
    up()
  })

  test('组件卸载后移动鼠标不再改宽度(监听已清理)', () => {
    const { wrapper, widthRef, api } = mountHarness()
    api.startResize(new MouseEvent('mousedown', { clientX: 0 }))
    wrapper.unmount()

    move(200)
    expect(widthRef.value).toBe(300)
    expect(document.body.style.cursor).toBe('')
  })
})
