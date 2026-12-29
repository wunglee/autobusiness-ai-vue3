import { describe, test, expect } from 'vitest'
import {
  STATUS_NODE_W,
  STATUS_NODE_H,
  getStatusCenter,
  getStatusBounds,
  hitTestStatuses,
  calculateConnectionPath
} from '../../src/views/Workspace/TaskConfig/connectionGeometry.ts'

const node = (x, y, extra = {}) => ({ position: { x, y }, ...extra })

describe('connectionGeometry', () => {
  test('节点中心 = 位置 + 宽高一半(消灭散落的 +50/+30 魔法数)', () => {
    expect(getStatusCenter(node(100, 200))).toEqual({
      x: 100 + STATUS_NODE_W / 2,
      y: 200 + STATUS_NODE_H / 2
    })
  })

  test('包围盒覆盖整个节点矩形', () => {
    expect(getStatusBounds(node(10, 20))).toEqual({ left: 10, top: 20, right: 110, bottom: 80 })
  })

  test('hitTest:命中返回节点,未命中返回 undefined', () => {
    const statuses = [node(0, 0, { key: 'a' }), node(200, 200, { key: 'b' })]
    expect(hitTestStatuses(statuses, { x: 50, y: 30 })?.key).toBe('a')
    expect(hitTestStatuses(statuses, { x: 250, y: 230 })?.key).toBe('b')
    expect(hitTestStatuses(statuses, { x: 150, y: 150 })).toBeUndefined()
  })

  test('水平距离更大时连左右边', () => {
    const { fromPoint, toPoint, path } = calculateConnectionPath(node(0, 0), node(300, 10))
    expect(fromPoint).toEqual({ x: STATUS_NODE_W, y: STATUS_NODE_H / 2 })
    expect(toPoint).toEqual({ x: 300, y: 10 + STATUS_NODE_H / 2 })
    expect(path).toBe(`M ${STATUS_NODE_W} ${STATUS_NODE_H / 2} L 300 ${10 + STATUS_NODE_H / 2}`)
  })

  test('垂直距离更大时连上下边', () => {
    const { fromPoint, toPoint } = calculateConnectionPath(node(0, 0), node(10, 300))
    expect(fromPoint).toEqual({ x: STATUS_NODE_W / 2, y: STATUS_NODE_H })
    expect(toPoint).toEqual({ x: 10 + STATUS_NODE_W / 2, y: 300 })
  })
})
