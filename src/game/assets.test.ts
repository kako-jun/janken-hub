// @vitest-environment jsdom
// assets.ts — 手・方向 PNG アセット定義のテスト (Issue #24)。
// ファイル名規則 (public/assets/hands/<key>.png) と
// 未登録キーのフォールバック (undefined) を固定する。

import { Assets, Texture } from 'pixi.js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  HAND_ASSETS,
  HAND_IMAGE_KEYS,
  getHandAssetPath,
  getHandTexture,
  isHandImageKey,
  preloadHandAssets,
} from './assets'

describe('assets (Issue #24)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    for (const key of HAND_IMAGE_KEYS) {
      if (Assets.cache.has(HAND_ASSETS[key])) {
        Assets.cache.remove(HAND_ASSETS[key])
      }
    }
  })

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

  it('登録済みキーでも未読込 (キャッシュ無し) なら undefined (S1: 絵文字フォールバック)', () => {
    // 実 PNG 未配置・未読込の状態を再現する: キャッシュは空。
    expect(Assets.get(HAND_ASSETS.rock)).toBeUndefined()
    expect(getHandTexture('rock')).toBeUndefined()
    expect(getHandTexture('paper')).toBeUndefined()
  })

  it('キャッシュ済みなら登録済みキーの Texture を返す (S1)', () => {
    const texture = new Texture()
    Assets.cache.set(HAND_ASSETS.rock, texture)
    expect(getHandTexture('rock')).toBe(texture)
  })

  it('preloadHandAssets() 経由で読み込まれた Texture を getHandTexture が返す (S1)', async () => {
    const texture = new Texture()
    const cache = new Map<string, Texture>()
    vi.spyOn(Assets, 'get').mockImplementation(((key: string) =>
      cache.get(key)) as typeof Assets.get)
    vi.spyOn(Assets, 'add').mockImplementation(() => undefined)
    vi.spyOn(Assets, 'load').mockImplementation((async (paths: string[]) => {
      for (const path of paths) cache.set(path, texture)
      return {}
    }) as typeof Assets.load)

    // 読込前はキャッシュが無いので undefined
    expect(getHandTexture('rock')).toBeUndefined()
    await preloadHandAssets(['rock'])
    // 読込後はキャッシュ済み Texture が返る
    expect(getHandTexture('rock')).toBe(texture)
  })

  it('isHandImageKey が登録済みキーだけを真にする', () => {
    expect(isHandImageKey('well')).toBe(true)
    expect(isHandImageKey('glico')).toBe(false)
  })
})

describe('preloadHandAssets (Issue #24, N2)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  function mockAssets(cached?: Map<string, Texture>) {
    const getSpy = vi
      .spyOn(Assets, 'get')
      .mockImplementation(((key: string) =>
        cached?.get(key)) as typeof Assets.get)
    const addSpy = vi.spyOn(Assets, 'add').mockImplementation(() => undefined)
    const loadSpy = vi
      .spyOn(Assets, 'load')
      .mockImplementation((async () => ({})) as typeof Assets.load)
    return { getSpy, addSpy, loadSpy }
  }

  it('未登録キーは除外し、登録済みキーだけを add / load する', async () => {
    const { addSpy, loadSpy } = mockAssets()
    await preloadHandAssets(['rock', 'no-such-key', 'paper', ''])
    expect(addSpy).toHaveBeenCalledTimes(2)
    expect(addSpy).toHaveBeenCalledWith({
      alias: '/assets/hands/rock.png',
      src: '/assets/hands/rock.png',
    })
    expect(addSpy).toHaveBeenCalledWith({
      alias: '/assets/hands/paper.png',
      src: '/assets/hands/paper.png',
    })
    expect(loadSpy).toHaveBeenCalledTimes(1)
    expect(loadSpy).toHaveBeenCalledWith([
      '/assets/hands/rock.png',
      '/assets/hands/paper.png',
    ])
  })

  it('空配列なら早期リターンし add / load を呼ばない', async () => {
    const { addSpy, loadSpy } = mockAssets()
    await preloadHandAssets([])
    expect(addSpy).not.toHaveBeenCalled()
    expect(loadSpy).not.toHaveBeenCalled()
  })

  it('未登録キーだけなら早期リターンし add / load を呼ばない', async () => {
    const { addSpy, loadSpy } = mockAssets()
    await preloadHandAssets(['no-such-key'])
    expect(addSpy).not.toHaveBeenCalled()
    expect(loadSpy).not.toHaveBeenCalled()
  })

  it('二重登録ガード: キャッシュ済みのパスは add しない', async () => {
    const cached = new Map<string, Texture>([
      ['/assets/hands/rock.png', new Texture()],
    ])
    const { addSpy, loadSpy } = mockAssets(cached)
    await preloadHandAssets(['rock', 'paper'])
    // rock はキャッシュ済みなので add せず、paper だけ add する
    expect(addSpy).toHaveBeenCalledTimes(1)
    expect(addSpy).toHaveBeenCalledWith({
      alias: '/assets/hands/paper.png',
      src: '/assets/hands/paper.png',
    })
    expect(loadSpy).toHaveBeenCalledWith([
      '/assets/hands/rock.png',
      '/assets/hands/paper.png',
    ])
  })

  it('二重登録ガード: Assets.add が重複で投げても握りつぶして load まで進む', async () => {
    const { addSpy, loadSpy } = mockAssets()
    addSpy.mockImplementation(() => {
      throw new Error('duplicate alias')
    })
    await expect(preloadHandAssets(['rock'])).resolves.toBeUndefined()
    expect(loadSpy).toHaveBeenCalledWith(['/assets/hands/rock.png'])
  })
})
