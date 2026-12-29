// @vitest-environment jsdom
// assets.ts — 手・方向 PNG アセット定義のテスト (Issue #24)。
// ファイル名規則 (public/assets/hands/<key>.png) と
// 未登録キーのフォールバック (undefined) を固定する。

import { describe, expect, it } from 'vitest'
import {
  HAND_ASSETS,
  HAND_IMAGE_KEYS,
  getHandAssetPath,
  getHandTexture,
  isHandImageKey,
} from './assets'

describe('assets (Issue #24)', () => {
  it('対象絵文字 8 種すべてのキーが登録されている', () => {
    expect([...HAND_IMAGE_KEYS].sort()).toEqual(
      [
        'rock',
        'scissors',
        'paper',
        'well',
        'up',
        'down',
        'left',
        'right',
      ].sort()
    )
  })

  it('全キーが /assets/hands/<key>.png の規則に従う', () => {
    for (const key of HAND_IMAGE_KEYS) {
      expect(HAND_ASSETS[key]).toBe(`/assets/hands/${key}.png`)
      expect(getHandAssetPath(key)).toBe(`/assets/hands/${key}.png`)
    }
  })

  it('未指定・未登録キーは undefined (絵文字フォールバック)', () => {
    expect(getHandAssetPath(undefined)).toBeUndefined()
    expect(getHandAssetPath('unknown-key')).toBeUndefined()
    expect(getHandAssetPath('')).toBeUndefined()
    expect(getHandTexture(undefined)).toBeUndefined()
    expect(getHandTexture('unknown-key')).toBeUndefined()
  })

  it('登録済みキーは Texture を返す', () => {
    expect(getHandTexture('rock')).toBeDefined()
  })

  it('isHandImageKey が登録済みキーだけを真にする', () => {
    expect(isHandImageKey('well')).toBe(true)
    expect(isHandImageKey('glico')).toBe(false)
  })
})
