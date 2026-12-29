import { reactive, ref, computed, onUnmounted } from 'vue'
import type { ComputedRef, Ref } from 'vue'

export interface WindowRect {
  x: number
  y: number
  width: number
  height: number
}

export interface FloatingWindowOptions {
  initial: WindowRect
  minWidth?: number    // 默认 400
  minHeight?: number   // 默认 300
  topOffset?: number   // 最大化与拖拽时的顶部保留(如顶栏高度),默认 64
}

export interface FloatingWindow {
  position: WindowRect
  isMaximized: Ref<boolean>
  isDragging: Ref<boolean>
  isResizing: Ref<boolean>
  panelStyle: ComputedRef<Record<string, string>>
  toggleMaximize: () => void
  startDrag: (e: MouseEvent, ignoreSelector?: string) => void
  startResize: (direction: string) => void
}

/**
 * 浮动窗口状态机:拖拽移动、八向缩放、最大化/还原。
 * 从 AgentTeamChat 抽离 —— 组件只负责把 mousedown 事件接进来,
 * 位置计算与 document 级监听全部由本模块承担,可在 jsdom 中独立单测。
 */
export function useFloatingWindow(options: FloatingWindowOptions): FloatingWindow {
  const { minWidth = 400, minHeight = 300, topOffset = 64 } = options

  const position = reactive<WindowRect>({
    ...options.initial,
    // 视口过窄时初始 x 可能为负(拖不回来),钳到 0
    x: Math.max(0, options.initial.x),
    y: Math.max(topOffset, options.initial.y)
  })
  const savedPosition = reactive<WindowRect>({ x: 0, y: 0, width: 0, height: 0 })
  const isMaximized = ref(false)
  const isDragging = ref(false)
  const isResizing = ref(false)
  const resizeDirection = ref('')

  const dragOffset = { x: 0, y: 0 }
  let initialPos: WindowRect = { x: 0, y: 0, width: 0, height: 0 }

  const panelStyle = computed((): Record<string, string> => {
    if (isMaximized.value) {
      return { top: `${topOffset}px`, left: '0', right: '0', bottom: '0', width: 'auto', height: 'auto' }
    }
    return {
      left: `${position.x}px`,
      top: `${position.y}px`,
      width: `${position.width}px`,
      height: `${position.height}px`
    }
  })

  const toggleMaximize = () => {
    if (!isMaximized.value) {
      Object.assign(savedPosition, { ...position })
    } else {
      Object.assign(position, { ...savedPosition })
    }
    isMaximized.value = !isMaximized.value
  }

  // ---- 拖拽移动 ----

  const handleDrag = (e: MouseEvent) => {
    if (!isDragging.value) return
    position.x = e.clientX - dragOffset.x
    position.y = e.clientY - dragOffset.y
    // 限制在视口内
    position.x = Math.max(0, Math.min(window.innerWidth - position.width, position.x))
    position.y = Math.max(topOffset, Math.min(window.innerHeight - position.height, position.y))
  }

  const stopDrag = () => {
    isDragging.value = false
    document.removeEventListener('mousemove', handleDrag)
    document.removeEventListener('mouseup', stopDrag)
  }

  const startDrag = (e: MouseEvent, ignoreSelector?: string) => {
    if (isMaximized.value) return
    if (ignoreSelector && (e.target as HTMLElement).closest(ignoreSelector)) return

    isDragging.value = true
    dragOffset.x = e.clientX - position.x
    dragOffset.y = e.clientY - position.y

    document.addEventListener('mousemove', handleDrag)
    document.addEventListener('mouseup', stopDrag)
    e.preventDefault()
  }

  // ---- 八向缩放 ----

  const handleResize = (e: MouseEvent) => {
    if (!isResizing.value) return

    const growEast = () => {
      // 上限:右边界不超出视口右缘(与 w 向的最小值钳制对称)
      const raw = initialPos.width + (e.clientX - (initialPos.x + initialPos.width))
      position.width = Math.min(window.innerWidth - initialPos.x, Math.max(minWidth, raw))
    }
    const growWest = () => {
      // 锚定右边界:w 由钳制后的 x 反算,拖出左视口(clientX<0)也不会无限膨胀
      const x = Math.max(0, e.clientX)
      const w = initialPos.x + initialPos.width - x
      if (w >= minWidth) {
        position.width = w
        position.x = x
      }
    }
    const growSouth = () => {
      // 上限:下边界不超出视口底缘
      const raw = initialPos.height + (e.clientY - (initialPos.y + initialPos.height))
      position.height = Math.min(window.innerHeight - initialPos.y, Math.max(minHeight, raw))
    }
    const growNorth = () => {
      // 锚定下边界:h 由钳制后的 y 反算,越过顶栏也不会无限长高
      const y = Math.max(topOffset, e.clientY)
      const h = initialPos.y + initialPos.height - y
      if (h >= minHeight) {
        position.height = h
        position.y = y
      }
    }

    const dir = resizeDirection.value
    if (dir.includes('e')) growEast()
    if (dir.includes('w')) growWest()
    if (dir.includes('s')) growSouth()
    if (dir.includes('n')) growNorth()
  }

  const stopResize = () => {
    isResizing.value = false
    resizeDirection.value = ''
    document.removeEventListener('mousemove', handleResize)
    document.removeEventListener('mouseup', stopResize)
  }

  const startResize = (direction: string) => {
    if (isMaximized.value) return // 最大化下缩放静默丢失(还原时被 savedPosition 覆盖),与 startDrag 一致拦截

    isResizing.value = true
    resizeDirection.value = direction
    initialPos = { ...position }

    document.addEventListener('mousemove', handleResize)
    document.addEventListener('mouseup', stopResize)
  }

  onUnmounted(() => {
    stopDrag()
    stopResize()
  })

  return {
    position,
    isMaximized,
    isDragging,
    isResizing,
    panelStyle,
    toggleMaximize,
    startDrag,
    startResize
  }
}
