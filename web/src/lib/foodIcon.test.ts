import { describe, expect, it } from 'vitest'
import { foodIconKey } from './foodIcon'

describe('foodIconKey — 이름 낱말로 묶음 고르기', () => {
  it('사료', () => {
    expect(foodIconKey('feed', '로얄캐닌 미니 인도어 어덜트')).toBe('feed_dry')
    expect(foodIconKey('feed', '한끼뚝딱 말랑말랑 소프트 황태와 연어')).toBe('feed_soft')
  })
  it('간식 — kind 가 먼저라 고구마말이는 채소가 아니다', () => {
    expect(foodIconKey('treat', '퍼피즈 오래 먹는 한우 롱츄 고구마')).toBe('treat_chew')
    expect(foodIconKey('treat', '포켄스 덴티페어리')).toBe('treat_dental')
    expect(foodIconKey('treat', '치킨 고구마말이')).toBe('treat_jerky')
    expect(foodIconKey('treat', '홈쿡 그릴 스테이크')).toBe('treat_jerky')
    expect(foodIconKey('treat', '뭔지 모를 간식')).toBe('treat_default')
  })
  it('사람 음식', () => {
    expect(foodIconKey('human', '고등어(구운 것)')).toBe('human_fish')
    expect(foodIconKey('human', '닭가슴살(삶은 것)')).toBe('human_meat')
    expect(foodIconKey('human', '고구마(찐 것)')).toBe('human_veg')
    expect(foodIconKey('human', '배(생것)')).toBe('human_fruit')
    expect(foodIconKey('human', '달걀(삶은 것)')).toBe('human_egg')
    expect(foodIconKey('human', '플레인 요거트(호상, 떠먹는 것)')).toBe('human_dairy')
    expect(foodIconKey('human', '흰쌀밥')).toBe('human_grain')
    expect(foodIconKey('human', '다크 초콜릿')).toBe('human_default')
  })
  it('kind 없으면 사료', () => { expect(foodIconKey(undefined, 'x')).toBe('feed_dry') })
})
