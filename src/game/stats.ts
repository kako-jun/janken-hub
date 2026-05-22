// stats.ts — ルール別戦績の LocalStorage 永続化 (Issue #11)。
//
// キー: "janken_stats_v1"
// 値: { [ruleType]: { win: number; lose: number; draw: number } }
//
// テスト容易性のため storage を DI できる設計にする。

import type { GameRuleType, RoundResult } from './types'

export interface RuleStats {
  win: number
  lose: number
  draw: number
}

export type AllStats = Partial<Record<GameRuleType, RuleStats>>

const STORAGE_KEY = 'janken_stats_v1'

const EMPTY_STATS: RuleStats = { win: 0, lose: 0, draw: 0 }

export interface StatsStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/** ルール別の戦績を返す。記録がなければ { win:0, lose:0, draw:0 }。 */
export function getStats(
  rule: GameRuleType,
  storage: StatsStorage = localStorage
): RuleStats {
  return loadAll(storage)[rule] ?? { ...EMPTY_STATS }
}

/** 対戦結果を記録する。 */
export function recordResult(
  rule: GameRuleType,
  result: RoundResult,
  storage: StatsStorage = localStorage
): void {
  const all = loadAll(storage)
  const stats = all[rule] ?? { ...EMPTY_STATS }
  stats[result]++
  all[rule] = stats
  saveAll(all, storage)
}

/** 全ルールの戦績を返す。記録のないルールは含まない。 */
export function getAllStats(storage: StatsStorage = localStorage): AllStats {
  return loadAll(storage)
}

/** 勝率を 0.0〜1.0 で返す。対戦数 0 のとき null。 */
export function winRate(stats: RuleStats): number | null {
  const total = stats.win + stats.lose + stats.draw
  if (total === 0) return null
  return stats.win / total
}

/** 戦績をリセットする（テスト・デバッグ用）。 */
export function clearStats(storage: StatsStorage = localStorage): void {
  storage.setItem(STORAGE_KEY, JSON.stringify({}))
}

// --- private ---

function loadAll(storage: StatsStorage): AllStats {
  try {
    const raw = storage.getItem(STORAGE_KEY)
    if (!raw) return {}
    return JSON.parse(raw) as AllStats
  } catch {
    return {}
  }
}

function saveAll(all: AllStats, storage: StatsStorage): void {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(all))
  } catch {
    // localStorage quota exceeded 等は無視
  }
}
