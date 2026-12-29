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

describe('localDriver 容错分支', () => {
  test('集合数据损坏:删除坏键并回退空数组(不白屏)', async () => {
    localStorage.setItem('wakeai:v1:seeded', '1') // 阻止重新灌种子
    localStorage.setItem('wakeai:v1:llms', '{corrupted-json')

    const result = await flush(localDriver.getCollection(COLLECTIONS.LLMS))

    expect(result).toEqual([])
    expect(localStorage.getItem('wakeai:v1:llms')).toBeNull() // 坏键已删
  })

  test('播种期配额超限:抛 STORAGE_FULL(与写入期同语义,不漏原始异常)', async () => {
    // 不置 seeded flag → ensureSeeded 是首次写路径;此前该路径漏出原始 QuotaExceededError
    const spy = vi.spyOn(Object.getPrototypeOf(localStorage), 'setItem')
      .mockImplementation(() => { throw new Error('QuotaExceededError') })
    try {
      const promise = localDriver.getCollection(COLLECTIONS.LLMS)
      const assertion = expect(promise).rejects.toThrow('STORAGE_FULL')
      await vi.advanceTimersByTimeAsync(200)
      await assertion
      // flag 未置:下次访问会重试播种(不死锁在半播种状态)
      expect(localStorage.getItem('wakeai:v1:seeded')).toBeNull()
    } finally {
      spy.mockRestore()
    }
  })

  test('写入配额超限:抛 STORAGE_FULL 语义化错误', async () => {
    localStorage.setItem('wakeai:v1:seeded', '1') // 跳过 ensureSeeded(它也在写)
    // jsdom 的 Storage 是 IDL 对象,实例影子属性不生效,改原型方法注入失败
    const spy = vi.spyOn(Object.getPrototypeOf(localStorage), 'setItem')
      .mockImplementation(() => { throw new Error('QuotaExceededError') })
    try {
      // 先挂拒绝处理,再推进定时器(flush 会在计时推进后才挂,产生竞态)
      const promise = localDriver.saveCollection(COLLECTIONS.LLMS, [{ id: 1 }])
      const assertion = expect(promise).rejects.toThrow('STORAGE_FULL')
      await vi.advanceTimersByTimeAsync(200)
      await assertion
    } finally {
      spy.mockRestore()
    }
  })
})
