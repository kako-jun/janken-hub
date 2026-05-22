// Classic RPS (3 手じゃんけん) シーン (Issue #7)。
// RpsBaseScene を継承し、差分（手の定義・判定・AIルールキー）のみ実装。

import {
  RpsBaseScene,
  CardSpec,
  RpsBaseOptions,
  RpsDebugSnapshot,
  COUNTDOWN_TOTAL_MS,
} from './RpsBaseScene'
import type { InputAction } from '../input'
import type { Hand, RoundResult } from '../types'
import { judgeClassicRps } from '../rules/classic_rps'

export { COUNTDOWN_TOTAL_MS }

const PLAYER_CARDS: CardSpec<Hand>[] = [
  { hand: 'rock', emoji: '✊', label: 'グー', keyHint: '[1]' },
  { hand: 'scissors', emoji: '✌', label: 'チョキ', keyHint: '[2]' },
  { hand: 'paper', emoji: '✋', label: 'パー', keyHint: '[3]' },
]

const NPC_HAND_META: Record<Hand, { emoji: string; label: string }> = {
  rock: { emoji: '✊', label: 'グー' },
  scissors: { emoji: '✌', label: 'チョキ' },
  paper: { emoji: '✋', label: 'パー' },
}

export type ClassicRpsSceneOptions = RpsBaseOptions

export class ClassicRpsScene extends RpsBaseScene<Hand> {
  constructor(opts: ClassicRpsSceneOptions = {}) {
    super(opts)
  }

  protected playerCardSpecs(): CardSpec<Hand>[] {
    return PLAYER_CARDS
  }
  protected npcHandMeta(hand: Hand) {
    return NPC_HAND_META[hand]
  }
  protected judge(player: Hand, npc: Hand): RoundResult {
    return judgeClassicRps(player, npc)
  }
  protected ruleKey() {
    return 'classic_rps' as const
  }
  protected chooseNpcHand(): Hand {
    const raw = this.ai.chooseHand('classic_rps')
    if (raw === 'well') {
      console.warn(
        '[ClassicRpsScene] NPC returned well (invalid for classic_rps); falling back to rock'
      )
      return 'rock'
    }
    return raw as Hand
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
      default:
        break
    }
  }

  /** @internal */
  override getDebugSnapshot(): RpsDebugSnapshot<Hand> {
    return super.getDebugSnapshot()
  }
}
