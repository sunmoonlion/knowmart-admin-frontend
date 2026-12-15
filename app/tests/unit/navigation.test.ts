import { describe, expect, it } from 'vitest'
import { filterNavigationByRoles, findNavigationItem } from '@/lib/navigation'

describe('admin navigation', () => {
  it('uses the same metadata for role filtering and locale-aware route matching', () => {
    for (const jobs of [[], ['admin'], ['operator'], ['admin', 'operator']]) {
      expect(filterNavigationByRoles(jobs).map((item) => item.key)).toEqual([
        'dashboard',
        'settings',
      ])
    }
    expect(findNavigationItem('/zh-CN/reference/details')).toBeUndefined()
    expect(findNavigationItem('/en/rich-reference')).toBeUndefined()
    expect(findNavigationItem('/en/settings')?.key).toBe('settings')
  })
})

it('keeps market investigations distinct from display operations, finance and review', () => {
  const menu = (job: string) =>
    filterNavigationByRoles(['knowmart.' + job])
      .filter((i) => i.key.startsWith('market-'))
      .map((i) => i.key)
  expect(menu('trade')).toEqual(['market-trades'])
  expect(menu('governance')).toEqual(['market-reports', 'market-shops'])
  expect(menu('qualification')).toEqual(['market-qualifications'])
  expect(menu('product')).toEqual(['market-listings'])
  expect(menu('manager')).toEqual(['market-qualifications', 'market-rules'])
  for (const role of ['review', 'market', 'finance']) expect(menu(role)).toEqual([])
})
