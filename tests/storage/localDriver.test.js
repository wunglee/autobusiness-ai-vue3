import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest'
import { localDriver } from '@/storage/localDriver.js'
import { driver } from '@/storage/index.js'
import { COLLECTIONS } from '@/storage/driver.js'

/**
 * localDriver 直连测试环境里的 localStorage(setup.js 为 jsdom 补的桩),
 * 不经过 memoryDriver —— 这是存储层自身的集成测试。
 * 延迟用 fake timers 跳过。
 */
beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
})

afterEach(() => {
  vi.useRealTimers()
})

async function flush(promise) {
  const p = promise.then(v => v)
  await vi.advanceTimersByTimeAsync(200)
  return p
}

describe('localDriver 种子灌入', () => {
  test('首次读取自动灌入种子数据并置 seeded 标记', async () => {
    expect(localStorage.getItem('wakeai:v1:seeded')).toBeNull()

    const workspaces = await flush(localDriver.getCollection(COLLECTIONS.WORKSPACES))
    expect(workspaces).toHaveLength(5)
    expect(localStorage.getItem('wakeai:v1:seeded')).toBe('1')
  })

  test('已 seed 后再次读取不重复灌入(保留用户修改)', async () => {
    await flush(localDriver.getCollection(COLLECTIONS.WORKSPACES))
    // 模拟用户删掉一个工作区
    await flush(localDriver.saveCollection(COLLECTIONS.WORKSPACES, [{ id: 99, name: '只剩我' }]))

    const workspaces = await flush(localDriver.getCollection(COLLECTIONS.WORKSPACES))
    expect(workspaces).toEqual([{ id: 99, name: '只剩我' }])
  })

  test('未知集合返回空数组', async () => {
    expect(await flush(localDriver.getCollection('not-exist'))).toEqual([])
  })
})

describe('localDriver 读写', () => {
  test('saveCollection 持久化到 localStorage', async () => {
    await flush(localDriver.saveCollection(COLLECTIONS.LLMS, [{ id: 1, name: 'X' }]))
    const raw = JSON.parse(localStorage.getItem('wakeai:v1:llms'))
    expect(raw).toEqual([{ id: 1, name: 'X' }])
  })
})

describe('storage/index.js 驱动注册点', () => {
  test('当前注册的是 localDriver(换后端只改这一处)', () => {
    expect(driver).toBe(localDriver)
    expect(typeof driver.getCollection).toBe('function')
    expect(typeof driver.saveCollection).toBe('function')
    expect(typeof driver.reset).toBe('function')
  })
})

describe('localDriver.reset', () => {
  test('清空全部 wakeai 数据并重新灌入种子', async () => {
    await flush(localDriver.getCollection(COLLECTIONS.WORKSPACES))
    await flush(localDriver.saveCollection(COLLECTIONS.WORKSPACES, []))
    expect(await flush(localDriver.getCollection(COLLECTIONS.WORKSPACES))).toEqual([])

    await flush(localDriver.reset())

    const workspaces = await flush(localDriver.getCollection(COLLECTIONS.WORKSPACES))
    expect(workspaces).toHaveLength(5) // 种子回来了
  })

  test('reset 不清除 wakeai 以外的 localStorage 数据', async () => {
    localStorage.setItem('other-app-key', 'keep-me')
    await flush(localDriver.reset())
    expect(localStorage.getItem('other-app-key')).toBe('keep-me')
  })
})
