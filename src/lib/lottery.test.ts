import { describe, expect, it } from 'vitest'
import { decide, decideChoice, seededRandom, simulate } from './lottery'

const wins = (r: string[]) => r.filter((x) => x === 'win').length

describe('decide', () => {
  it('선착순 구간은 난수와 무관하게 당첨', () => {
    for (let done = 0; done < 5; done++) {
      expect(decide({ done, total: 20, remain: 10 - done, firstCome: 5 }, () => 0.999999)).toBe('win')
    }
  })

  it('남은 기프티콘이 없으면 선착순 구간이어도 미당첨', () => {
    expect(decide({ done: 0, total: 20, remain: 0, firstCome: 5 }, () => 0)).toBe('lose')
    expect(decide({ done: 12, total: 20, remain: 0, firstCome: 5 }, () => 0)).toBe('lose')
  })

  it('동적 확률: remain / (total - done) 경계를 따른다', () => {
    // done=5, total=20, remain=5 → 확률 5/15
    const state = { done: 5, total: 20, remain: 5, firstCome: 5 }
    expect(decide(state, () => 5 / 15 - 1e-9)).toBe('win')
    expect(decide(state, () => 5 / 15 + 1e-9)).toBe('lose')
  })

  it('남은 인원 수 == 남은 기프티콘 수이면 반드시 당첨', () => {
    expect(decide({ done: 17, total: 20, remain: 3, firstCome: 5 }, () => 0.999999)).toBe('win')
  })
})

describe('simulate (20명 초대 / 10장 / 선착순 5명)', () => {
  const input = { total: 20, gifticons: 10, firstCome: 5 }

  it('시드 2,000개 모두에서 선착순 5명 당첨 + 정확히 10장 소진', () => {
    for (let seed = 1; seed <= 2000; seed++) {
      const results = simulate(input, seededRandom(seed))
      expect(results).toHaveLength(20)
      expect(results.slice(0, 5)).toEqual(['win', 'win', 'win', 'win', 'win'])
      expect(wins(results)).toBe(10)
    }
  })

  it('난수가 극단값이어도 10장 소진이 보장된다', () => {
    expect(wins(simulate(input, () => 0))).toBe(10)
    expect(wins(simulate(input, () => 0.9999999999))).toBe(10)
  })

  it('랜덤 구간(6~20번째)의 당첨 확률은 순번과 무관하게 5/15로 공정하다', () => {
    const runs = 30000
    const counts = new Array(20).fill(0)
    const random = seededRandom(20261225)
    for (let i = 0; i < runs; i++) {
      simulate(input, random).forEach((r, idx) => {
        if (r === 'win') counts[idx]++
      })
    }
    for (let idx = 5; idx < 20; idx++) {
      expect(counts[idx] / runs).toBeGreaterThan(1 / 3 - 0.02)
      expect(counts[idx] / runs).toBeLessThan(1 / 3 + 0.02)
    }
  })

  it('일부만 참여해도 기프티콘 수를 넘겨 당첨되지 않는다', () => {
    for (let seed = 1; seed <= 500; seed++) {
      const results = simulate({ ...input, participants: 13 }, seededRandom(seed))
      expect(results.slice(0, 5).every((r) => r === 'win')).toBe(true)
      expect(wins(results)).toBeLessThanOrEqual(10)
    }
  })
})

describe('simulate (다양한 구성)', () => {
  it('전원 참여 시 항상 기프티콘이 정확히 소진된다', () => {
    const random = seededRandom(7772026)
    for (let total = 1; total <= 30; total++) {
      for (let gifticons = 0; gifticons <= total; gifticons++) {
        for (const firstCome of [0, 1, 5]) {
          if (gifticons < firstCome) continue
          const results = simulate({ total, gifticons, firstCome }, random)
          expect(wins(results)).toBe(gifticons)
          expect(results.slice(0, firstCome).every((r) => r === 'win')).toBe(true)
        }
      }
    }
  })
})

describe('decideChoice (확정 / 도전 캡슐 선택 모드)', () => {
  it('확정 캡슐은 재고가 남아 있으면 항상 당첨된다', () => {
    expect(decideChoice({ choice: 'guaranteed', remain: 1, chanceRate: 30 }, () => 0.99)).toBe('win')
    expect(decideChoice({ choice: 'guaranteed', remain: 0, chanceRate: 30 }, () => 0)).toBe('pool-empty')
  })

  it('도전 캡슐은 재고가 지급 장수 이상 남아 있을 때 설정된 확률로 추첨한다', () => {
    expect(decideChoice({ choice: 'chance', remain: 0, chanceRate: 100 }, () => 0)).toBe('pool-empty')
    expect(decideChoice({ choice: 'chance', remain: 1, chanceRate: 100, rewardCount: 2 }, () => 0)).toBe('pool-empty')
    expect(decideChoice({ choice: 'chance', remain: 2, chanceRate: 40, rewardCount: 2 }, () => 0.39)).toBe('win')
    expect(decideChoice({ choice: 'chance', remain: 2, chanceRate: 40, rewardCount: 2 }, () => 0.4)).toBe('lose')
  })
})
