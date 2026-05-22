// Ido Janken (井戸じゃんけん, 4 手) シーン (Issue #8)。
// RpsBaseScene を継承し、差分（well を含む 4 手・判定・AIルールキー）のみ実装。

import {
  RpsBaseScene,
  CardSpec,
  RpsBaseOptions,
  RpsDebugSnapshot,
  COUNTDOWN_TOTAL_MS,
} from './RpsBaseScene'
import type { InputAction } from '../input'
import type { IdoHand, RoundResult } from '../types'
import { judgeIdoJanken } from '../rules/ido_janken'

export { COUNTDOWN_TOTAL_MS }

const PLAYER_CARDS: CardSpec<IdoHand>[] = [
  { hand: 'rock', emoji: '✊', label: 'グー', keyHint: '[1]' },
  { hand: 'scissors', emoji: '✌', label: 'チョキ', keyHint: '[2]' },
  { hand: 'paper', emoji: '✋', label: 'パー', keyHint: '[3]' },
  { hand: 'well', emoji: '🕳️', label: '井戸', keyHint: '[4]' },
]

const NPC_HAND_META: Record<IdoHand, { emoji: string; label: string }> = {
  rock: { emoji: '✊', label: 'グー' },
  scissors: { emoji: '✌', label: 'チョキ' },
  paper: { emoji: '✋', label: 'パー' },
  well: { emoji: '🕳️', label: '井戸' },
}

export type IdoJankenSceneOptions = RpsBaseOptions
export type DebugSnapshot = RpsDebugSnapshot<IdoHand>

export class IdoJankenScene extends RpsBaseScene<IdoHand> {
  constructor(opts: IdoJankenSceneOptions = {}) {
    super(opts)
  }

  protected playerCardSpecs(): CardSpec<IdoHand>[] {
    return PLAYER_CARDS
  }
  protected npcHandMeta(hand: IdoHand) {
    return NPC_HAND_META[hand]
  }
  protected judge(player: IdoHand, npc: IdoHand): RoundResult {
    return judgeIdoJanken(player, npc)
  }
  protected ruleKey() {
    return 'ido_janken' as const
  }
  protected chooseNpcHand(): IdoHand {
    return this.ai.chooseHand('ido_janken')
  }
  protected cardGap(): number {
    return 14
  }

  protected onSelectAction(action: InputAction): void {
    switch (action) {
      case 'select1':
        this.setPlayerHand('rock')
        break
      case 'select2':
        this.setPlayerHand('scissors')
        break
      case 'select3':
        this.setPlayerHand('paper')
        break
      case 'select4':
        this.setPlayerHand('well')
        break
      default:
        break
    }
  }

  /** @internal */
  override getDebugSnapshot(): RpsDebugSnapshot<IdoHand> {
    return super.getDebugSnapshot()
  }
}
