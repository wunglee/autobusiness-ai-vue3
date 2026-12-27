import { describe, test, expect, beforeEach } from 'vitest'
import { useTaskDrag } from '@/views/Workspace/TaskBoard/useTaskDrag'

beforeEach(() => {
  useTaskDrag().endDrag() // 模块级单例,每个用例前复位
})

describe('useTaskDrag 拖拽共享状态', () => {
  test('startDrag 暂存任务与源状态,endDrag 清空', () => {
    const { dragData, startDrag, endDrag } = useTaskDrag()
    expect(dragData.value).toBeNull()

    const task = { id: 't1', title: '任务' }
    startDrag(task, 'todo')
    expect(dragData.value).toEqual({ task, sourceStatus: 'todo' })

    endDrag()
    expect(dragData.value).toBeNull()
  })

  test('多次调用共享同一份状态(模块级单例)', () => {
    const a = useTaskDrag()
    const b = useTaskDrag()
    a.startDrag({ id: 't2' }, 'doing')
    expect(b.dragData.value?.sourceStatus).toBe('doing')
  })
})
