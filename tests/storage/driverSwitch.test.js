import { describe, test, expect, afterEach, vi } from 'vitest'

/**
 * storage/index.js 的驱动切换路径:VITE_DRIVER=http 时应注册 httpDriver。
 * (此前只测了默认 localDriver 分支,http 分支被删也不会有测试报警)
 */
afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

describe('storage/index.js 驱动注册点(可插拔验证)', () => {
  test('VITE_DRIVER 未设置时注册 localDriver', async () => {
    vi.stubEnv('VITE_DRIVER', '')
    vi.resetModules()
    const [{ driver }, { localDriver }] = await Promise.all([
      import('@/storage/index.js'),
      import('@/storage/localDriver.js')
    ])
    expect(driver).toBe(localDriver)
  })

  test('VITE_DRIVER=http 时注册 httpDriver', async () => {
    vi.stubEnv('VITE_DRIVER', 'http')
    vi.resetModules()
    const [{ driver }, { httpDriver }] = await Promise.all([
      import('@/storage/index.js'),
      import('@/storage/httpDriver.js')
    ])
    expect(driver).toBe(httpDriver)
  })
})
