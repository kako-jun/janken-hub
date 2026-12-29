// @vitest-environment jsdom
// SelectionCard — imageKey による Sprite / 絵文字フォールバックのテスト
// (Issue #24 Phase 2)。描画そのものではなく表示ノードの出し分けを固定する。
//
// S1 以降: Sprite が出るのは preloadHandAssets() で読み込み済み
// (Assets キャッシュ済み) のときだけ。登録済みキーでも未読込なら
// 絵文字にフォールバックする。

import { Assets, Sprite, Text, Texture } from 'pixi.js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HAND_ASSETS } from './assets'
import { preloadHandAssets } from './assets'
import {
  SELECTION_CARD_SPRITE_SIZE_ACTIVE,
  SELECTION_CARD_SPRITE_SIZE_IDLE,
  SelectionCard,
} from './SelectionCard'

function findSprite(card: SelectionCard): Sprite | undefined {
  return card.children.find((c): c is Sprite => c instanceof Sprite)
}

function findEmojiText(card: SelectionCard, emoji: string): Text | undefined {
  return card.children.find(
    (c): c is Text => c instanceof Text && c.text === emoji
  )
}

/**
 * ネットワーク読み込みの代わりに、Assets.load がキャッシュへ
 * Texture を入れる動きだけを再現して preloadHandAssets() を通す。
 * これにより「preload 経由で読み込まれた」状態を本物の経路で作る。
 */
async function preloadFake(keys: readonly string[]): Promise<void> {
  const loadSpy = vi.spyOn(Assets, 'load').mockImplementation((async (
    paths: string[]
  ) => {
    for (const path of paths) {
      Assets.cache.set(path, new Texture())
    }
    return {}
  }) as typeof Assets.load)
  try {
    await preloadHandAssets(keys)
  } finally {
    loadSpy.mockRestore()
  }
}

describe('SelectionCard imageKey (Issue #24)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    for (const path of Object.values(HAND_ASSETS)) {
      if (Assets.cache.has(path)) Assets.cache.remove(path)
    }
  })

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

  it('登録済み imageKey でも未読込なら Sprite を作らず絵文字にフォールバックする (S1)', () => {
    const card = new SelectionCard({
      emoji: '✊',
      label: 'グー',
      keyHint: '[1]',
      imageKey: 'rock',
    })
    expect(card.getImageKey()).toBe('rock')
    expect(findSprite(card)).toBeUndefined()
    expect(card.isSpriteShown()).toBe(false)
    expect(findEmojiText(card, '✊')?.visible).toBe(true)
    card.destroy()
  })

  it('preloadHandAssets() で読み込まれた登録済み imageKey なら Sprite を表示し絵文字を隠す (S1)', async () => {
    await preloadFake(['rock'])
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

  it('selected / confirmed でも Sprite 表示を維持する', async () => {
    await preloadFake(['paper'])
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

  it('Sprite サイズが状態に応じて絵文字と揃う: idle=44 / selected・confirmed=50 (N1)', async () => {
    await preloadFake(['paper'])
    const card = new SelectionCard({
      emoji: '✋',
      label: 'パー',
      keyHint: '[3]',
      imageKey: 'paper',
    })
    const sprite = findSprite(card)
    expect(sprite?.width).toBe(SELECTION_CARD_SPRITE_SIZE_IDLE)
    expect(sprite?.height).toBe(SELECTION_CARD_SPRITE_SIZE_IDLE)
    expect(SELECTION_CARD_SPRITE_SIZE_IDLE).toBe(44)

    card.setState('selected')
    expect(sprite?.width).toBe(SELECTION_CARD_SPRITE_SIZE_ACTIVE)
    expect(sprite?.height).toBe(SELECTION_CARD_SPRITE_SIZE_ACTIVE)

    card.setState('confirmed')
    expect(sprite?.width).toBe(SELECTION_CARD_SPRITE_SIZE_ACTIVE)
    expect(sprite?.height).toBe(SELECTION_CARD_SPRITE_SIZE_ACTIVE)
    expect(SELECTION_CARD_SPRITE_SIZE_ACTIVE).toBe(50)

    card.setState('idle')
    expect(sprite?.width).toBe(SELECTION_CARD_SPRITE_SIZE_IDLE)
    expect(sprite?.height).toBe(SELECTION_CARD_SPRITE_SIZE_IDLE)
    card.destroy()
  })

  it('hidden では Sprite も絵文字も隠す (裏面表示)', async () => {
    await preloadFake(['paper'])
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
