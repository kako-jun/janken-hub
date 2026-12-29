// @vitest-environment jsdom
// SelectionCard — imageKey による Sprite / 絵文字フォールバックのテスト
// (Issue #24 Phase 2)。描画そのものではなく表示ノードの出し分けを固定する。

import { Sprite, Text } from 'pixi.js'
import { describe, expect, it } from 'vitest'
import { SelectionCard } from './SelectionCard'

function findSprite(card: SelectionCard): Sprite | undefined {
  return card.children.find((c): c is Sprite => c instanceof Sprite)
}

function findEmojiText(card: SelectionCard, emoji: string): Text | undefined {
  return card.children.find(
    (c): c is Text => c instanceof Text && c.text === emoji
  )
}

describe('SelectionCard imageKey (Issue #24)', () => {
  it('imageKey 未指定なら Sprite を作らず絵文字 Text を表示する', () => {
    const card = new SelectionCard({
      emoji: '✊',
      label: 'グー',
      keyHint: '[1]',
    })
    expect(card.getImageKey()).toBeUndefined()
    expect(findSprite(card)).toBeUndefined()
    expect(card.isSpriteShown()).toBe(false)
    expect(findEmojiText(card, '✊')?.visible).toBe(true)
    card.destroy()
  })

  it('登録済み imageKey なら Sprite を表示し絵文字を隠す', () => {
    const card = new SelectionCard({
      emoji: '✊',
      label: 'グー',
      keyHint: '[1]',
      imageKey: 'rock',
    })
    expect(card.getImageKey()).toBe('rock')
    expect(findSprite(card)?.visible).toBe(true)
    expect(card.isSpriteShown()).toBe(true)
    expect(findEmojiText(card, '✊')?.visible).toBe(false)
    card.destroy()
  })

  it('未登録 imageKey なら絵文字にフォールバックする', () => {
    const card = new SelectionCard({
      emoji: '✊',
      label: 'グー',
      keyHint: '[1]',
      imageKey: 'no-such-key',
    })
    expect(findSprite(card)).toBeUndefined()
    expect(card.isSpriteShown()).toBe(false)
    expect(findEmojiText(card, '✊')?.visible).toBe(true)
    card.destroy()
  })

  it('selected / confirmed でも Sprite 表示を維持する', () => {
    const card = new SelectionCard({
      emoji: '✋',
      label: 'パー',
      keyHint: '[3]',
      imageKey: 'paper',
    })
    card.setState('selected')
    expect(findSprite(card)?.visible).toBe(true)
    expect(findEmojiText(card, '✋')?.visible).toBe(false)
    card.setState('confirmed')
    expect(findSprite(card)?.visible).toBe(true)
    expect(findEmojiText(card, '✋')?.visible).toBe(false)
    card.destroy()
  })

  it('hidden では Sprite も絵文字も隠す (裏面表示)', () => {
    const card = new SelectionCard({
      emoji: '✋',
      label: 'パー',
      keyHint: '[3]',
      imageKey: 'paper',
    })
    card.setState('hidden')
    expect(findSprite(card)?.visible).toBe(false)
    expect(card.isSpriteShown()).toBe(false)
    expect(findEmojiText(card, '✋')?.visible).toBe(false)
    // hidden から idle に戻すと Sprite 表示に復帰する
    card.setState('idle')
    expect(findSprite(card)?.visible).toBe(true)
    card.destroy()
  })

  it('imageKey 未指定で hidden→idle と遷移しても絵文字表示のまま', () => {
    const card = new SelectionCard({
      emoji: '✌️',
      label: 'チョキ',
      keyHint: '[2]',
    })
    card.setState('hidden')
    expect(findEmojiText(card, '✌️')?.visible).toBe(false)
    card.setState('idle')
    expect(findEmojiText(card, '✌️')?.visible).toBe(true)
    expect(findSprite(card)).toBeUndefined()
    card.destroy()
  })
})
