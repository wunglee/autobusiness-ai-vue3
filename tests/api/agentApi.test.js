import { describe, test, expect, beforeEach, vi } from 'vitest'

vi.mock('@/storage/index.js', async () => {
  const { createMemoryDriverModule } = await import('../helpers/memoryDriver.js')
  return createMemoryDriverModule()
})

const storage = await import('@/storage/index.js')
const { agentApi } = await import('@/api/agentApi.js')

beforeEach(() => storage.__seed())

describe('agentApi 智能体', () => {
  test('create 补全默认值并真实落库', async () => {
    const agent = await agentApi.create({ name: '新助手', categoryId: 1 })
    expect(agent.id).toMatch(/^agent-/)
    expect(agent.tools).toEqual([])
    expect(agent.mcpServiceIds).toEqual([])
    expect(agent.description).toBe('')
    // 必须回读验证持久化(此前只断言返回对象,删掉 saveCollection 也照绿)
    const persisted = await agentApi.get(agent.id)
    expect(persisted).toMatchObject({ name: '新助手', categoryId: 1 })
  })

  test('bindMcp 覆盖绑定服务 id 列表', async () => {
    await agentApi.bindMcp('agent-004', [3, 5])
    expect((await agentApi.get('agent-004')).mcpServiceIds).toEqual([3, 5])
  })

  test('update / remove 基础操作', async () => {
    await agentApi.update('agent-001', { name: '改名助手' })
    expect((await agentApi.get('agent-001')).name).toBe('改名助手')

    await agentApi.remove('agent-001')
    expect(await agentApi.get('agent-001')).toBeNull()
  })
})

describe('agentApi 分类', () => {
  test('createCategory / renameCategory', async () => {
    const before = await agentApi.listCategories()
    const cat = await agentApi.createCategory('新分类')
    expect(cat.id).toBe(before.length + 1) // 不硬编码种子数量
    await agentApi.renameCategory(cat.id, '改名')
    expect((await agentApi.listCategories()).find(c => c.id === cat.id).name).toBe('改名')
  })

  test('removeCategory 级联删除分类下全部智能体', async () => {
    // 种子:agent-001 属于分类 1
    await agentApi.removeCategory(1)
    expect(await agentApi.get('agent-001')).toBeNull()
    // 其他分类的智能体不受影响
    expect((await agentApi.get('agent-002')).name).toBe('数据分析师')
    expect((await agentApi.listCategories()).find(c => c.id === 1)).toBeUndefined()
  })
})
