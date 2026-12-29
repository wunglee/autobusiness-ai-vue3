import { describe, test, expect, beforeEach, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount } from '@vue/test-utils'
import { useFloatingWindow } from '@/components/useFloatingWindow'
import type { FloatingWindow } from '@/components/useFloatingWindow'

/**
 * useFloatingWindow 依赖 onUnmounted(组件生命周期),用最小宿主组件承载;
 * 视口取 jsdom 默认 1024x768。
 */
function mountWindow(options = {}) {
  let api!: FloatingWindow
  const Host = defineComponent({
    setup() {
      api = useFloatingWindow({
        initial: { x: 100, y: 100, width: 500, height: 600 },
        ...options
      })
      return () => null
    }
  })
  const wrapper = mount(Host)
  return { wrapper, api }
}

const move = (x: number, y = 0) => document.dispatchEvent(new MouseEvent('mousemove', { clientX: x, clientY: y }))
const up = () => document.dispatchEvent(new MouseEvent('mouseup'))

describe('useFloatingWindow 样式与最大化', () => {
  test('普通状态输出绝对定位样式', () => {
    const { api: win } = mountWindow()
    expect(win.panelStyle.value).toEqual({
      left: '100px', top: '100px', width: '500px', height: '600px'
    })
  })

  test('最大化铺满并记住位置,还原后恢复', () => {
    const { api: win } = mountWindow()
    win.toggleMaximize()
    expect(win.isMaximized.value).toBe(true)
    expect(win.panelStyle.value).toMatchObject({ top: '64px', left: '0', width: 'auto' })

    win.toggleMaximize()
    expect(win.isMaximized.value).toBe(false)
    expect(win.panelStyle.value).toMatchObject({ left: '100px', top: '100px', width: '500px' })
  })
})

describe('useFloatingWindow 拖拽', () => {
  test('拖动改变位置并钳制在视口内', () => {
    const { api: win } = mountWindow()
    win.startDrag(new MouseEvent('mousedown', { clientX: 150, clientY: 150 }))
    expect(win.isDragging.value).toBe(true)

    move(250, 250)
    expect(win.position.x).toBe(200) // 100 + (250-150)
    expect(win.position.y).toBe(168) // 下边界钳制: 768-600=168

    // 右边界: 1024-500=524;上边界: topOffset 64
    move(9999, -999)
    expect(win.position.x).toBe(524)
    expect(win.position.y).toBe(64)

    up()
    expect(win.isDragging.value).toBe(false)
    move(0, 0)
    expect(win.position.x).toBe(524) // 停止后不再移动
  })

  test('最大化时拖拽被忽略', () => {
    const { api: win } = mountWindow()
    win.toggleMaximize()
    win.startDrag(new MouseEvent('mousedown', { clientX: 150, clientY: 150 }))
    expect(win.isDragging.value).toBe(false)
  })

  test('最大化时缩放被忽略(startResize 与 startDrag 一致拦截)', () => {
    const { api: win } = mountWindow()
    win.toggleMaximize()
    win.startResize('e')
    // 最大化下缩放在还原时被 savedPosition 覆盖,纯属静默丢失,必须拦截
    expect(win.isResizing.value).toBe(false)
    move(900, 0)
    expect(win.position.width).toBe(500)
  })

  test('最大化时改动被还原时丢弃(savedPosition 覆盖)', () => {
    const { api: win } = mountWindow()
    win.toggleMaximize()
    // 最大化期间直接改 position(模拟最大化下的残留改动)
    win.position.x = 999
    win.toggleMaximize()
    // 还原必须回到最大化前的位置,999 被覆盖
    expect(win.position.x).toBe(100)
    expect(win.position.width).toBe(500)
  })

  test('growEast 有视口右缘上限(与 growWest 对称)', () => {
    const { api: win } = mountWindow()
    win.startResize('e')
    move(5000, 0) // 向右拖出视口
    // 右边界 = initialPos.x + width ≤ innerWidth(1024):width ≤ 924
    expect(win.position.width).toBe(924)
    up()
  })

  test('按下点在忽略选择器内时不启动拖拽', () => {
    const { api: win } = mountWindow()
    const controls = document.createElement('div')
    controls.className = 'controls'
    const btn = document.createElement('button')
    controls.appendChild(btn)
    document.body.appendChild(controls)

    const evt = new MouseEvent('mousedown', { clientX: 0, clientY: 0 })
    Object.defineProperty(evt, 'target', { value: btn })
    win.startDrag(evt, '.controls')
    expect(win.isDragging.value).toBe(false)
    controls.remove()
  })
})

describe('useFloatingWindow 缩放', () => {
  test('e 方向加宽(有视口上限),s 方向加高(有底边上限),均有最小值钳制', () => {
    const { api: win } = mountWindow({ minWidth: 400, minHeight: 300 })
    win.startResize('e')
    move(700, 0) // 右边缘 600 → +100
    expect(win.position.width).toBe(600)
    move(-9999, 0)
    expect(win.position.width).toBe(400)
    up()

    win.startResize('s')
    move(0, 800) // raw 700,但底边上限 = 768-100 = 668
    expect(win.position.height).toBe(668)
    move(0, -9999)
    expect(win.position.height).toBe(300)
    up()
  })

  test('w 方向同时改宽与 x;n 方向同时改高与 y(不越过顶栏)', () => {
    const { api: win } = mountWindow()
    win.startResize('w')
    move(50, 0) // 左边缘左移 50 → 宽+50,x=50
    expect(win.position.width).toBe(550)
    expect(win.position.x).toBe(50)
    up()

    win.startResize('n')
    move(0, 50) // y 钳到 topOffset=64,h 由底边反算:700-64=636
    expect(win.position.height).toBe(636)
    expect(win.position.y).toBe(64)
    up()
  })

  test('拖出左/上视口不无限膨胀(锚定右/下边界)', () => {
    const { api: win } = mountWindow()
    win.startResize('w')
    move(-500, 0) // 拖出左缘:x=0,w=右边界600,不变成 1100
    expect(win.position.x).toBe(0)
    expect(win.position.width).toBe(600)
    up()

    win.startResize('n')
    move(0, -500) // 拖出顶栏:y=64,h=700-64=636,不变成 1200
    expect(win.position.y).toBe(64)
    expect(win.position.height).toBe(636)
    up()
  })

  test('w/h 恰好等于最小值时应用(等值边界)', () => {
    // 杀变异:w >= minWidth 改成 > minWidth 时此用例必须红
    const { api: win } = mountWindow({ minWidth: 400 })
    win.startResize('w')
    // 右边界 600,w=400 → x=200 恰好等于 minWidth
    move(200, 0)
    expect(win.position.width).toBe(400)
    expect(win.position.x).toBe(200)
    up()
  })

  test('角方向组合生效(se/ne/sw/nw)', () => {
    const { api: win } = mountWindow()
    win.startResize('se')
    move(700, 800)
    // e: raw 600(未触上限 924);s: raw 700 → 底边上限 668
    expect([win.position.width, win.position.height]).toEqual([600, 668])
    up()

    win.startResize('nw')
    move(50, 70) // y=70 ≥ topOffset 64,不钳;h 锚底边: 100+668-70=698
    expect([win.position.x, win.position.y, win.position.width, win.position.height])
      .toEqual([50, 70, 650, 698])
    up()

    win.startResize('ne')
    move(800, 100)
    expect(win.position.width).toBe(750)  // e: 800 - (50+650)
    expect(win.position.y).toBe(100)      // n: 70 → 100
    expect(win.position.height).toBe(668) // 上限: 768-100
    up()

    win.startResize('sw')
    move(0, 900)
    expect(win.position.x).toBe(0)
    expect(win.position.width).toBe(800)  // w 锚右边: 50+750-0
    expect(win.position.height).toBe(668) // s 上限: 768-100
    up()
  })

  test('w 方向小于最小值时不改位置(只钳宽)', () => {
    const { api: win } = mountWindow({ minWidth: 400 })
    win.startResize('w')
    move(9999, 0) // 算出宽度为负 → 不动 x
    expect(win.position.x).toBe(100)
    expect(win.position.width).toBe(500)
    up()
  })

  test('卸载后监听清理,移动不再生效', () => {
    const { wrapper, api: win } = mountWindow({ initial: { x: 0, y: 100, width: 500, height: 600 } })
    win.startDrag(new MouseEvent('mousedown', { clientX: 0, clientY: 100 }))
    wrapper.unmount()

    move(500, 500)
    expect(win.position.x).toBe(0)
  })
})
