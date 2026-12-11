import { describe, expect, it } from 'vitest'
import { DS_TABS } from './pgt-list'
import { laMuc, mucCuaTab, PGT_MUC, TAB_CUA_MUC, type PgtTab } from './pgt-muc'

describe('pgt-muc', () => {
  it('tab mở đầu của mỗi mục quay về đúng mục đó', () => {
    for (const m of PGT_MUC) expect(mucCuaTab(TAB_CUA_MUC[m])).toBe(m)
  })
  it('mọi tab đều thuộc một mục', () => {
    const tabs: PgtTab[] = [...DS_TABS, 'cho_giao', 'theo_lenh']
    for (const t of tabs) expect(PGT_MUC).toContain(mucCuaTab(t))
  })
  it('laMuc bỏ giá trị lạ', () => {
    expect(laMuc('nhan')).toBe(true)
    expect(laMuc('x')).toBe(false)
    expect(laMuc(undefined)).toBe(false)
  })
})
