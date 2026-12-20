import { createCrud } from './crud.js'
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

  // ---- 网址 ----
  listUrls: urls.list,

  async createUrl(data) {
    return urls.create({ ...data, createTime: nowText() })
  },

  updateUrl: urls.update,

  removeUrl: urls.remove,

  /** 批量删除(文件/网址通用) */
  async removeFiles(ids) {
    for (const id of ids) await files.remove(id)
  },

  async removeUrls(ids) {
    for (const id of ids) await urls.remove(id)
  }
}
