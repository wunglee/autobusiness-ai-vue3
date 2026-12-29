import { describe, test, expect } from 'vitest'
import { getDefaultConfig, getDefaultValidation, attributeTypeGroups } from '../../src/views/Workspace/TaskConfig/attributeDefaults.js'

// 覆盖类型切换时 config/validation 默认值注入的关键分支
describe('attributeDefaults', () => {
  describe('getDefaultConfig', () => {
    test('选择类类型返回空选项数组', () => {
      for (const type of ['select', 'multiselect', 'radio', 'checkbox']) {
        expect(getDefaultConfig(type)).toEqual({ options: [] })
      }
    })

    test('各类型返回各自的默认 config', () => {
      expect(getDefaultConfig('textarea')).toEqual({ rows: 3 })
      expect(getDefaultConfig('currency')).toEqual({ currency: 'CNY' })
      expect(getDefaultConfig('date')).toEqual({ format: 'YYYY-MM-DD' })
      expect(getDefaultConfig('datetime')).toEqual({ format: 'YYYY-MM-DD HH:mm:ss' })
      expect(getDefaultConfig('file')).toEqual({ accept: '', maxSize: 10, maxCount: 1 })
    })

    test('无默认配置的类型返回空对象', () => {
      expect(getDefaultConfig('text')).toEqual({})
      expect(getDefaultConfig('user_select')).toEqual({})
    })

    test('每次返回新对象,避免调用方共享引用被污染', () => {
      expect(getDefaultConfig('select')).not.toBe(getDefaultConfig('select'))
    })
  })

  describe('getDefaultValidation', () => {
    test('文本类类型返回长度限制', () => {
      expect(getDefaultValidation('text')).toEqual({ maxLength: 255 })
      expect(getDefaultValidation('textarea')).toEqual({ maxLength: 1000 })
      expect(getDefaultValidation('url')).toEqual({ maxLength: 500, isUrl: true })
    })

    test('数值类类型返回范围与精度', () => {
      expect(getDefaultValidation('number')).toEqual({ min: null, max: null, precision: 0 })
      expect(getDefaultValidation('currency')).toEqual({ min: 0, max: 999999999, precision: 2 })
      expect(getDefaultValidation('percentage')).toEqual({ min: 0, max: 100, precision: 2 })
    })

    test('文件类型返回文件限制', () => {
      expect(getDefaultValidation('file')).toEqual({ fileTypes: '', maxFileSize: 10 })
    })

    test('无默认验证的类型返回空对象', () => {
      expect(getDefaultValidation('date')).toEqual({})
    })
  })

  describe('attributeTypeGroups', () => {
    test('分组内类型 value 全局唯一', () => {
      const values = attributeTypeGroups.flatMap(g => g.types.map(t => t.value))
      expect(new Set(values).size).toBe(values.length)
    })
  })
})
