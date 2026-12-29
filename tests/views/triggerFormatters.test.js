import { describe, test, expect } from 'vitest'
import {
  getTriggerTypeName,
  getTriggerTypeColor,
  getCategoryName,
  getTriggerCategoryColor,
  getOperatorSymbol
} from '@/views/Workspace/TaskConfig/triggerFormatters.js'

describe('triggerFormatters', () => {
  test('已知触发器类型映射中文名与颜色', () => {
    expect(getTriggerTypeName('condition')).toBe('条件触发')
    expect(getTriggerTypeName('time')).toBe('时间触发')
    expect(getTriggerTypeColor('event')).toBe('primary')
    expect(getTriggerTypeColor('manual')).toBe('info')
  })

  test('未知类型:名称原样返回,颜色回退 info', () => {
    expect(getTriggerTypeName('alien')).toBe('alien')
    expect(getTriggerTypeColor('alien')).toBe('info')
  })

  test('分类名称与颜色,未知回退', () => {
    expect(getCategoryName('custom')).toBe('自定义')
    expect(getCategoryName('zzz')).toBe('zzz')
    expect(getTriggerCategoryColor('time')).toBe('success')
    expect(getTriggerCategoryColor('zzz')).toBe('info')
  })

  test('操作符符号,未知原样返回', () => {
    expect(getOperatorSymbol('gte')).toBe('大于等于')
    expect(getOperatorSymbol('not_empty')).toBe('不为空')
    expect(getOperatorSymbol('weird')).toBe('weird')
  })
})
