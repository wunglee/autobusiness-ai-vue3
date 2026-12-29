import { describe, test, expect, beforeEach, vi } from 'vitest'

vi.mock('@/storage/index.js', async () => {
  const { createMemoryDriverModule } = await import('../helpers/memoryDriver.js')
  return createMemoryDriverModule()
})

const storage = await import('@/storage/index.js')
const { filesetApi } = await import('@/api/filesetApi.js')

beforeEach(() => storage.__seed())

describe('filesetApi.upload 模拟上传', () => {
  test.each([
    ['report.pdf', 'PDF'],
    ['table.xlsx', 'Excel'],
    ['table.xls', 'Excel'],
    ['doc.docx', 'Word'],
    ['slides.pptx', 'PPT'],
    ['pack.zip', 'ZIP'],
    ['readme.md', 'Markdown'],
    ['archive.xyz', '其他'],
    ['noext', '其他'],
    ['', '其他'] // 空文件名的防御分支
  ])('%s 推断类型为 %s', async (fileName, expectedType) => {
    const file = await filesetApi.upload(fileName, '1MB')
    expect(file.type).toBe(expectedType)
    expect(file.path).toBe(`/uploads/files/${fileName}`)
    expect(file.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/) // ISO 契约
  })

  test('上传后出现在文件列表', async () => {
    await filesetApi.upload('new.pdf', '1MB')
    expect(await filesetApi.listFiles()).toHaveLength(6)
  })
})

describe('filesetApi 文件删除', () => {
  test('removeFile 单个删除', async () => {
    await filesetApi.removeFile(1)
    expect(await filesetApi.listFiles()).toHaveLength(4)
  })

  test('removeFiles 批量删除', async () => {
    await filesetApi.removeFiles([1, 2, 3])
    expect(await filesetApi.listFiles()).toHaveLength(2)
  })
})

describe('filesetApi 网址', () => {
  test('createUrl 自动带创建时间', async () => {
    const url = await filesetApi.createUrl({ name: '新网址', url: 'https://a.com', description: '' })
    expect(url.id).toBe(6) // 种子 5 个网址
    expect(url.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/) // ISO 契约
  })

  test('updateUrl / removeUrl / removeUrls', async () => {
    await filesetApi.updateUrl(1, { description: '新描述' })
    expect((await filesetApi.listUrls())[0].description).toBe('新描述')

    await filesetApi.removeUrl(1)
    expect(await filesetApi.listUrls()).toHaveLength(4)

    await filesetApi.removeUrls([2, 3])
    expect(await filesetApi.listUrls()).toHaveLength(2)
  })
})
