// stats.ts 単体テスト (Issue #11)。
// localStorage の代わりにインメモリ StatsStorage を DI して決定論的に検証する。

import { describe, expect, it, beforeEach } from 'vitest'
import {
  getStats,
  recordResult,
  getAllStats,
  winRate,
  clearStats,
  type StatsStorage,
} from '../stats'

/** テスト用インメモリ storage */
function makeStorage(): StatsStorage {
  const store: Record<string, string> = {}
  return {
    getItem: key => store[key] ?? null,
    setItem: (key, value) => {
      store[key] = value
    },
  }
}

describe('stats (Issue #11)', () => {
  let storage: StatsStorage

  beforeEach(() => {
    storage = makeStorage()
  })

  it('記録がないとき getStats は 0-0-0 を返す', () => {
    expect(getStats('classic_rps', storage)).toEqual({
      win: 0,
      lose: 0,
      draw: 0,
    })
  })

  it('recordResult(win) で win が 1 増える', () => {
    recordResult('classic_rps', 'win', storage)
    expect(getStats('classic_rps', storage)).toEqual({
      win: 1,
      lose: 0,
      draw: 0,
    })
  })

  it('複数回記録できる', () => {
    recordResult('classic_rps', 'win', storage)
    recordResult('classic_rps', 'win', storage)
    recordResult('classic_rps', 'lose', storage)
    recordResult('classic_rps', 'draw', storage)
    expect(getStats('classic_rps', storage)).toEqual({
      win: 2,
      lose: 1,
      draw: 1,
    })
  })

  it('ルール別に独立して記録される', () => {
    recordResult('classic_rps', 'win', storage)
    recordResult('ido_janken', 'lose', storage)
    expect(getStats('classic_rps', storage)).toEqual({
      win: 1,
      lose: 0,
      draw: 0,
    })
    expect(getStats('ido_janken', storage)).toEqual({
      win: 0,
      lose: 1,
      draw: 0,
    })
  })

  it('getAllStats は記録のあるルールのみ返す', () => {
    recordResult('classic_rps', 'win', storage)
    const all = getAllStats(storage)
    expect(Object.keys(all)).toEqual(['classic_rps'])
    expect(all.classic_rps).toEqual({ win: 1, lose: 0, draw: 0 })
  })

  it('winRate: 対戦数 0 のとき null', () => {
    expect(winRate({ win: 0, lose: 0, draw: 0 })).toBeNull()
  })

  it('winRate: 2勝1敗1分 → 0.5', () => {
    expect(winRate({ win: 2, lose: 1, draw: 1 })).toBe(0.5)
  })

  it('winRate: 3勝0敗0分 → 1.0', () => {
    expect(winRate({ win: 3, lose: 0, draw: 0 })).toBe(1.0)
  })

  it('clearStats で全データがリセットされる', () => {
    recordResult('classic_rps', 'win', storage)
    clearStats(storage)
    expect(getStats('classic_rps', storage)).toEqual({
      win: 0,
      lose: 0,
      draw: 0,
    })
    expect(Object.keys(getAllStats(storage))).toHaveLength(0)
  })

  it('壊れた JSON が保存されていてもクラッシュしない', () => {
    storage.setItem('janken_stats_v1', 'INVALID_JSON')
    expect(() => getStats('classic_rps', storage)).not.toThrow()
    expect(getStats('classic_rps', storage)).toEqual({
      win: 0,
      lose: 0,
      draw: 0,
    })
  })
})
