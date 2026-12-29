/**
 * 状态机画布几何(纯函数,无副作用,天然可单测)。
 * 节点尺寸单点定义:此前 `position.x + 50` / `+ 30` 在 StateMachine 里重复 5 处,
 * 与 width:100/height:60 的关系全靠心算(D4 magic number)。
 */

export const STATUS_NODE_W = 100
export const STATUS_NODE_H = 60

/** 节点中心点(连线的锚点) */
export const getStatusCenter = (status) => ({
  x: status.position.x + STATUS_NODE_W / 2,
  y: status.position.y + STATUS_NODE_H / 2
})

/** 节点包围盒(命中检测用) */
export const getStatusBounds = (status) => ({
  left: status.position.x,
  top: status.position.y,
  right: status.position.x + STATUS_NODE_W,
  bottom: status.position.y + STATUS_NODE_H
})

/** 返回包含 point 的第一个状态节点,无命中返回 undefined */
export const hitTestStatuses = (statuses, point) =>
  statuses.find(s => {
    const b = getStatusBounds(s)
    return point.x >= b.left && point.x <= b.right && point.y >= b.top && point.y <= b.bottom
  })

/**
 * 计算两个状态节点间的最佳连接边与直线路径。
 * 水平距离大则左右边相连,否则上下边相连;返回端点与 SVG path。
 */
export const calculateConnectionPath = (fromStatus, toStatus) => {
  const fromRect = { ...fromStatus.position, width: STATUS_NODE_W, height: STATUS_NODE_H }
  const toRect = { ...toStatus.position, width: STATUS_NODE_W, height: STATUS_NODE_H }
  const fromCenter = getStatusCenter(fromStatus)
  const toCenter = getStatusCenter(toStatus)

  const dx = toCenter.x - fromCenter.x
  const dy = toCenter.y - fromCenter.y

  let fromPoint, toPoint
  if (Math.abs(dx) > Math.abs(dy)) {
    if (dx > 0) {
      fromPoint = { x: fromRect.x + fromRect.width, y: fromCenter.y }
      toPoint = { x: toRect.x, y: toCenter.y }
    } else {
      fromPoint = { x: fromRect.x, y: fromCenter.y }
      toPoint = { x: toRect.x + toRect.width, y: toCenter.y }
    }
  } else {
    if (dy > 0) {
      fromPoint = { x: fromCenter.x, y: fromRect.y + fromRect.height }
      toPoint = { x: toCenter.x, y: toRect.y }
    } else {
      fromPoint = { x: fromCenter.x, y: fromRect.y }
      toPoint = { x: toCenter.x, y: toRect.y + toRect.height }
    }
  }

  const path = `M ${fromPoint.x} ${fromPoint.y} L ${toPoint.x} ${toPoint.y}`
  return { fromPoint, toPoint, path }
}
