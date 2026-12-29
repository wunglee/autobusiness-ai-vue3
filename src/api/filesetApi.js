import { createCrud, transact, genNumericId } from './crud.js'
import { COLLECTIONS } from '@/storage/driver.js'

const files = createCrud(COLLECTIONS.FILES)
const urls = createCrud(COLLECTIONS.URLS)

function nowText() {
  return new Date().toLocaleString('zh-CN', { hour12: false }).replaceAll('/', '-')
}

const EXT_TYPE_MAP = {
  pdf: 'PDF', xlsx: 'Excel', xls: 'Excel', docx: 'Word', doc: 'Word',
  pptx: 'PPT', ppt: 'PPT', zip: 'ZIP', txt: '文本', md: 'Markdown'
}

export const filesetApi = {
  // ---- 文件 ----
  listFiles: files.list,
  removeFile: files.remove,

  /** 模拟上传:按扩展名推断类型 */
  async upload(fileName, size = '-') {
    const ext = fileName.split('.').pop()?.toLowerCase() || ''
    return files.create({
      name: fileName,
      path: `/uploads/files/${fileName}`,
      size,
      type: EXT_TYPE_MAP[ext] || '其他',
      createTime: nowText()
    })
  },

  /**
   * 批量上传:一次读改写全部落库。
   * 逐条 upload 是 N+1(N 次全量读+全量写,叠加模拟延迟可感到秒级卡顿)。
   */
  async uploadAll(entries) {
    const createTime = nowText()
    const created = []
    await transact(COLLECTIONS.FILES, (all) => {
      const baseId = genNumericId(all) // 数字 id;批量场景从基准值顺序递增
      const next = all.slice()
      entries.forEach(({ name, size = '-' }, i) => {
        const ext = name.split('.').pop()?.toLowerCase() || ''
        const item = {
          id: baseId + i,
          name,
          path: `/uploads/files/${name}`,
          size,
          type: EXT_TYPE_MAP[ext] || '其他',
          createTime
        }
        next.push(item)
        created.push(item)
      })
      return next
    })
    return created
  },

  // ---- 网址 ----
  listUrls: urls.list,

  async createUrl(data) {
    return urls.create({ ...data, createTime: nowText() })
  },

  updateUrl: urls.update,

  removeUrl: urls.remove,

  /** 批量删除:单次读改写(逐条 remove 是 N+1,中途失败还会留下半删状态) */
  async removeFiles(ids) {
    const idSet = new Set(ids.map(String))
    await transact(COLLECTIONS.FILES, (all) => all.filter(f => !idSet.has(String(f.id))))
  },

  async removeUrls(ids) {
    const idSet = new Set(ids.map(String))
    await transact(COLLECTIONS.URLS, (all) => all.filter(u => !idSet.has(String(u.id))))
  }
}
