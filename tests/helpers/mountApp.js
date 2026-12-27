import { mount } from '@vue/test-utils'
import ElementPlus from 'element-plus'

/**
 * 组件测试公共约定(按需取用,非三段都要):
 *
 * 1) 组件会触达 api 层时,存储层换成内存驱动 —— 组件调的是真实 api 业务逻辑:
 *
 *    vi.mock('@/storage/index.js', async () => {
 *      const { createMemoryDriverModule } = await import('../helpers/memoryDriver.js')
 *      return createMemoryDriverModule()
 *    })
 *
 * 2) 需要断言浮层消息时,Element Plus 换成可断言的替身
 *    (工厂里只能引 messageStubs.js,引 mountApp.js 会循环死锁):
 *
 *    vi.mock('element-plus', async (importOriginal) => {
 *      const actual = await importOriginal()
 *      const { createMessageStubs } = await import('../helpers/messageStubs.js')
 *      return { ...actual, ...createMessageStubs() }
 *    })
 *
 *    纯组件测试(无存储、无消息断言)两者都可省略。
 *
 * 然后在测试里:
 *    import { ElMessage, ElMessageBox } from 'element-plus'
 *    断言 ElMessage.success 被调用 / 控制 ElMessageBox.confirm 的返回
 */

/** 统一挂载选项:注册 Element Plus(global 深合并,调用方的 global 不会覆盖 plugins) */
export function mountView(component, options = {}) {
  const { global, ...rest } = options
  return mount(component, {
    ...rest,
    global: {
      ...global,
      plugins: [ElementPlus, ...(global?.plugins || [])]
    }
  })
}

/** 等待组件内 onMounted 的异步加载(api 调用链)完成 */
export async function flushAsync(times = 3) {
  for (let i = 0; i < times; i++) {
    await new Promise(resolve => setTimeout(resolve, 0))
  }
}
