import { createSeedData } from '@/storage/seed.js'

/**
 * 内存版存储驱动(测试替身,≈ Java 测试里的内存 H2 数据库)。
 * 与 localDriver 同接口,但无延迟、可检查、每个用例可重置。
 *
 * 用法:在测试文件顶部(任何 import api 之前):
 *   vi.mock('@/storage/index.js', async () => {
 *     const { createMemoryDriverModule } = await import('../helpers/memoryDriver.js')
 *     return createMemoryDriverModule()
 *   })
 */
export function createMemoryDriverModule() {
  const store = new Map()

  const driver = {
    async getCollection(collection) {
      // 模拟 localDriver 的"读取即深拷贝"语义,防止测试间意外共享引用
      const items = store.get(collection) || []
      return JSON.parse(JSON.stringify(items))
    },
    async saveCollection(collection, items) {
      store.set(collection, JSON.parse(JSON.stringify(items)))
    },
    async reset() {
      store.clear()
      seed()
    }
  }

  function seed() {
    const data = createSeedData()
    for (const [collection, items] of Object.entries(data)) {
      store.set(collection, items)
    }
  }

  // 与 localDriver 的懒播种对齐:创建即有种子,忘记 __seed() 的用例不会拿到空库
  seed()

  return {
    driver,
    /** 测试辅助:每个用例前清库并重新灌入种子 */
    __seed: seed,
    /** 测试辅助:直接窥视集合(深拷贝,防止测试意外改写库内容) */
    __peek: (collection) => JSON.parse(JSON.stringify(store.get(collection) || []))
  }
}
