import { ref } from 'vue'
import type { Ref } from 'vue'

/**
 * 看板拖拽共享状态:TaskCard(拖拽源) 与 StatusColumn(放置目标) 之间的数据通道。
 *
 * 为什么不用 HTML5 dataTransfer:组件间拖拽还需要源状态列等结构化数据,
 * dataTransfer 在 dragover/drop 间的可读性限制较多,模块级 ref 简单可靠。
 * (替代了早期 window.__dragTask 全局变量的写法)
 */
export interface DragPayload {
  task: unknown
  sourceStatus: string
}

const dragData: Ref<DragPayload | null> = ref(null)

export function useTaskDrag() {
  const startDrag = (task: unknown, sourceStatus: string) => {
    dragData.value = { task, sourceStatus }
  }

  const endDrag = () => {
    dragData.value = null
  }

  return { dragData, startDrag, endDrag }
}
