import { vi } from 'vitest'

/**
 * Element Plus 浮层消息替身。
 * 注意:本模块不得 import element-plus / @vue/test-utils ——
 * 它会被 vi.mock('element-plus') 的工厂动态引入,静态引用会循环死锁。
 */
export function createMessageStubs() {
  return {
    ElMessage: Object.assign(
      vi.fn(),
      {
        success: vi.fn(),
        warning: vi.fn(),
        error: vi.fn(),
        info: vi.fn()
      }
    ),
    ElMessageBox: {
      confirm: vi.fn(() => Promise.resolve('confirm')),
      prompt: vi.fn(() => Promise.resolve({ value: '新名称', action: 'confirm' })),
      alert: vi.fn(() => Promise.resolve())
    }
  }
}
