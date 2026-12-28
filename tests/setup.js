/**
 * 测试环境初始化:为 DOM 仿真环境补齐 localStorage。
 *
 * 背景:当前 vitest/jsdom 组合注入的 localStorage 是空壳对象(无方法),
 * 而 localDriver 依赖 getItem/setItem/removeItem/Object.keys 迭代。
 * 这里提供一个符合项目所需子集的最小实现;数据直接挂在对象自身属性上,
 * 使 Object.keys(localStorage) 语义与浏览器一致(driver.reset 依赖这一点)。
 */
function createLocalStorageStub() {
  const store = {}
  Object.defineProperties(store, {
    getItem: {
      value: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
      enumerable: false,
      configurable: true // 允许测试临时重定义(如注入配额失败)
    },
    setItem: {
      value: (k, v) => { store[k] = String(v) },
      enumerable: false,
      configurable: true
    },
    removeItem: {
      value: (k) => { delete store[k] },
      enumerable: false,
      configurable: true
    },
    clear: {
      value: () => { for (const k of Object.keys(store)) delete store[k] },
      enumerable: false,
      configurable: true
    }
  })
  return store
}

if (typeof globalThis.localStorage?.clear !== 'function') {
  globalThis.localStorage = createLocalStorageStub()
}

// ---- jsdom 缺失的浏览器 API 补丁(Element Plus / 组件库依赖) ----

if (typeof globalThis.ResizeObserver !== 'function') {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

if (typeof globalThis.matchMedia !== 'function') {
  globalThis.matchMedia = (query) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    onchange: null,
    dispatchEvent: () => false
  })
}
