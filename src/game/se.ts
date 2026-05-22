// se.ts — Web Audio API による効果音 (Issue #11)。
//
// 外部ファイルは使わず AudioContext でオシレータを生成する最小実装。
// AudioContext はユーザー操作後に初期化される（ブラウザ制限）。
// 呼び出し側は playSe() を呼ぶだけでよい。

import type { RoundResult } from './types'

let ctx: AudioContext | null = null

function getCtx(): AudioContext | null {
  if (typeof AudioContext === 'undefined') return null
  if (!ctx) {
    try {
      ctx = new AudioContext()
    } catch {
      return null
    }
  }
  return ctx
}

/**
 * 短い音を鳴らす。
 * AudioContext が suspended の場合は resume() 完了後に発音する。
 * @param freq   周波数 (Hz)
 * @param type   波形
 * @param durationMs 発音時間 (ms)
 * @param gainVal    音量 0.0-1.0
 */
function beep(
  freq: number,
  type: OscillatorType = 'sine',
  durationMs = 120,
  gainVal = 0.18
): void {
  const ac = getCtx()
  if (!ac) return

  const play = (): void => {
    const osc = ac.createOscillator()
    const gain = ac.createGain()

    osc.type = type
    osc.frequency.setValueAtTime(freq, ac.currentTime)

    gain.gain.setValueAtTime(gainVal, ac.currentTime)
    // フェードアウト
    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      ac.currentTime + durationMs / 1000
    )

    osc.connect(gain)
    gain.connect(ac.destination)
    osc.onended = (): void => {
      gain.disconnect()
    }

    osc.start(ac.currentTime)
    osc.stop(ac.currentTime + durationMs / 1000 + 0.01)
  }

  if (ac.state === 'suspended') {
    ac.resume()
      .then(play)
      .catch(() => {})
  } else {
    play()
  }
}

/** 結果に応じた SE を鳴らす。 */
export function playSe(result: RoundResult): void {
  switch (result) {
    case 'win':
      // 上昇する2音
      beep(523, 'sine', 100) // C5
      setTimeout(() => beep(784, 'sine', 160), 110) // G5
      break
    case 'lose':
      // 下降する2音
      beep(330, 'sawtooth', 120, 0.12) // E4
      setTimeout(() => beep(220, 'sawtooth', 200, 0.1), 130) // A3
      break
    case 'draw':
      // 単音（中性的）
      beep(440, 'triangle', 150, 0.14) // A4
      break
  }
}

/** カード選択時のクリック音。 */
export function playClick(): void {
  beep(880, 'square', 40, 0.08)
}
