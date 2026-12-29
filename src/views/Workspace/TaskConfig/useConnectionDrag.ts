import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import { getStatusCenter, hitTestStatuses } from './connectionGeometry.ts'

/**
 * 状态机画布的连线拖拽状态机(StateMachine.vue 拆分件):
 * - 新建连线:handleStartConnect → handleMouseMove → handleMouseUp 落点建转换
 * - 改目标(箭头)/改起点(箭尾):handleArrowDragStart / handleTailDragStart
 * 数据(状态/转换数组)归宿主组件,交互与临时可视状态归这里;
 * 转换的创建与更新经回调交还宿主(onConnect / onUpdateTransition)。
 */
export function useConnectionDrag({ localStatuses, canvasRef, onConnect, onUpdateTransition }) {
  const tempConnection = ref('')
  const mousePos = ref({ x: 0, y: 0 })
  const isConnecting = ref(false)
  const connectSource = ref(null)
  const highlightTarget = ref(null)
  const isDraggingArrow = ref(false)
  const isDraggingTail = ref(false)
  const draggingTransition = ref(null)

  const trackMouse = (event) => {
    if (!canvasRef.value) return
    const rect = canvasRef.value.getBoundingClientRect()
    mousePos.value = { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }

  /** 结束一切拖拽/连线模式(mouseup、画布点击取消共用) */
  const resetDrag = () => {
    isConnecting.value = false
    connectSource.value = null
    isDraggingArrow.value = false
    isDraggingTail.value = false
    draggingTransition.value = null
    tempConnection.value = ''
    highlightTarget.value = null
  }

  const updateTempConnection = () => {
    if (!connectSource.value) return
    const c = getStatusCenter(connectSource.value)
    tempConnection.value = `M ${c.x} ${c.y} L ${mousePos.value.x} ${mousePos.value.y}`
  }

  const updateDragConnection = () => {
    if (!draggingTransition.value) return
    const fromStatus = localStatuses.value.find(s => s.key === draggingTransition.value.transition.fromStatus)
    if (!fromStatus) return
    const c = getStatusCenter(fromStatus)
    tempConnection.value = `M ${c.x} ${c.y} L ${mousePos.value.x} ${mousePos.value.y}`
  }

  const updateTailConnection = () => {
    if (!draggingTransition.value) return
    const toStatus = localStatuses.value.find(s => s.key === draggingTransition.value.transition.toStatus)
    if (!toStatus) return
    const c = getStatusCenter(toStatus)
    tempConnection.value = `M ${mousePos.value.x} ${mousePos.value.y} L ${c.x} ${c.y}`
  }

  const updateTargetHighlight = () => {
    // 源状态/当前起点不高亮为可落点(箭尾拖拽不排除当前终点,与原实现一致)
    const excluded = (status) =>
      (isConnecting.value && status.key === connectSource.value?.key) ||
      (isDraggingArrow.value && status.key === draggingTransition.value?.transition.fromStatus)
    const target = hitTestStatuses(localStatuses.value.filter(s => !excluded(s)), mousePos.value)
    highlightTarget.value = target ? target.position : null
  }

  const getTargetStatusAtMouse = () => hitTestStatuses(localStatuses.value, mousePos.value)

  const handleMouseMove = (event) => {
    if (!canvasRef.value) return
    trackMouse(event)
    if (isConnecting.value && connectSource.value) {
      updateTempConnection()
      updateTargetHighlight()
    }
    if (isDraggingArrow.value && draggingTransition.value) {
      updateDragConnection()
      updateTargetHighlight()
    }
    if (isDraggingTail.value && draggingTransition.value) {
      updateTailConnection()
      updateTargetHighlight()
    }
  }

  const handleStartConnect = (status, event) => {
    connectSource.value = status
    isConnecting.value = true
    trackMouse(event)
    updateTempConnection()
  }

  const handleArrowDragStart = (transitionPath, event) => {
    event.preventDefault()
    event.stopPropagation()
    isDraggingArrow.value = true
    draggingTransition.value = transitionPath
    trackMouse(event)
    updateDragConnection()
  }

  const handleTailDragStart = (transitionPath, event) => {
    event.preventDefault()
    event.stopPropagation()
    isDraggingTail.value = true
    draggingTransition.value = transitionPath
    trackMouse(event)
    updateTailConnection()
  }

  const handleMouseUp = () => {
    if (isConnecting.value) {
      const targetStatus = getTargetStatusAtMouse()
      if (targetStatus) {
        // 创建转换的校验与落库归宿主(数据在宿主)
        onConnect(connectSource.value, targetStatus)
      }
      resetDrag()
      return
    }

    if (isDraggingArrow.value) {
      const targetStatus = getTargetStatusAtMouse()
      if (targetStatus && draggingTransition.value) {
        if (targetStatus.type === 'initial') {
          ElMessage.warning('不允许指向初始状态')
        } else if (draggingTransition.value.transition.toStatus !== targetStatus.key) {
          const transition = draggingTransition.value.transition
          transition.toStatus = targetStatus.key
          transition.name = `${localStatuses.value.find(s => s.key === transition.fromStatus)?.label} → ${targetStatus.label}`
          onUpdateTransition(transition)
          ElMessage.success('连接已更新')
        }
      }
      resetDrag()
      return
    }

    if (isDraggingTail.value) {
      const targetStatus = getTargetStatusAtMouse()
      if (targetStatus && draggingTransition.value) {
        if (targetStatus.type === 'final') {
          ElMessage.warning('终止状态不能作为转换起点')
        } else if (draggingTransition.value.transition.fromStatus !== targetStatus.key) {
          const transition = draggingTransition.value.transition
          transition.fromStatus = targetStatus.key
          transition.name = `${targetStatus.label} → ${localStatuses.value.find(s => s.key === transition.toStatus)?.label}`
          onUpdateTransition(transition)
          ElMessage.success('连接起点已更新')
        }
      }
      resetDrag()
    }
  }

  return {
    tempConnection,
    highlightTarget,
    isConnecting,
    handleMouseMove,
    handleMouseUp,
    handleStartConnect,
    handleArrowDragStart,
    handleTailDragStart,
    resetDrag
  }
}
