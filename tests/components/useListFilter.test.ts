import { describe, test, expect } from 'vitest'
import { ref } from 'vue'
import { useListFilter } from '@/components/useListFilter'

const ITEMS = () => [
  { id: 1, name: 'Alpha', role: 'admin' },
  { id: 2, name: 'Beta', role: 'user' },
  { id: 3, name: 'Gamma', role: 'user' }
] as Array<{ id: number; name: string; role: string }>

describe('useListFilter', () => {
  test('无关键词时返回全部未选中项', () => {
    const { searchKeyword, createFilteredList } = useListFilter()
    const list = createFilteredList(ref(ITEMS()), ref([ITEMS()[1]]))
    expect(searchKeyword.value).toBe('')
    expect(list.value.map(i => i.id)).toEqual([1, 3]) // Beta 已选中被排除
  })

  test('关键词按指定字段过滤(大小写不敏感)', () => {
    const { searchKeyword, createFilteredList } = useListFilter()
    const list = createFilteredList(ref(ITEMS()), [], ['name', 'role'])
    searchKeyword.value = 'ALP'
    expect(list.value.map(i => i.id)).toEqual([1])
    searchKeyword.value = 'user'
    expect(list.value.map(i => i.id)).toEqual([2, 3])
  })

  test('customFilter 优先生效,可与关键词组合', () => {
    type Item = { id: number; name: string; role: string }
    const { searchKeyword, createFilteredList } = useListFilter<Item>()
    // 空数组 selectedItems 会把泛型推断带偏到约束类型,显式标注 Item
    const list = createFilteredList(ref(ITEMS()), [], ['name'], (item) => item.role === 'user')
    expect(list.value.map(i => i.id)).toEqual([2, 3]) // 无关键词,仅自定义过滤
    searchKeyword.value = 'gamma'
    expect(list.value.map(i => i.id)).toEqual([3])
  })

  test('selectedItems 支持普通数组(非 Ref)', () => {
    const { createFilteredList } = useListFilter()
    const list = createFilteredList(ref(ITEMS()), [ITEMS()[0]])
    expect(list.value.map(i => i.id)).toEqual([2, 3])
  })

  test('createSearchFilteredList 不排除已选中;无关键词且无 customFilter 时直接返回原列表', () => {
    const { searchKeyword, createSearchFilteredList } = useListFilter()
    const source = ref(ITEMS())
    const list = createSearchFilteredList(source)
    expect(list.value).toBe(source.value) // 原样返回,未复制

    searchKeyword.value = 'beta'
    expect(list.value.map(i => i.id)).toEqual([2])
  })

  test('resetSearch 清空关键词', () => {
    const { searchKeyword, resetSearch } = useListFilter()
    searchKeyword.value = 'abc'
    resetSearch()
    expect(searchKeyword.value).toBe('')
  })

  test('假值字段可搜索(0/false 不被短路,空值才短路)', () => {
    const { searchKeyword, createSearchFilteredList } = useListFilter()
    const source = ref([
      { id: 1, name: 'A', stock: 0, active: false },
      { id: 2, name: 'B', stock: 5, active: true }
    ])
    const list = createSearchFilteredList(source, ['stock', 'active'])

    searchKeyword.value = '0'
    expect(list.value.map(i => i.id)).toEqual([1]) // stock=0 应能搜到
    searchKeyword.value = 'false'
    expect(list.value.map(i => i.id)).toEqual([1]) // active=false 应能搜到
  })
})
