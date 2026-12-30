// supabase/schema.sql 의 claim_gift() 추첨 규칙과 1:1로 대응하는 순수 함수.
// 실제 추첨은 항상 DB(SECURITY DEFINER RPC)에서만 수행되며,
// 이 모듈은 규칙 검증(단위 테스트)과 데모 화면용이다.

export type DrawResult = 'win' | 'lose'

export interface DrawState {
  /** 지금까지 참여한 인원 수 */
  done: number
  /** 초대 명단 전체 인원 수 */
  total: number
  /** 아직 배정되지 않은 기프티콘 수 */
  remain: number
  /** 선착순 확정 당첨 인원 */
  firstCome: number
}

export function decide(state: DrawState, random: () => number = Math.random): DrawResult {
  const { done, total, remain, firstCome } = state
  if (done < firstCome && remain > 0) return 'win'
  if (remain > 0 && random() * (total - done) < remain) return 'win'
  return 'lose'
}

export interface ChoiceDrawState {
  choice: 'guaranteed' | 'chance'
  remain: number
  /** 도전 캡슐 당첨 확률 (1~100) */
  chanceRate: number
  /** 도전 캡슐 당첨 시 지급 장수 (기본 1) */
  rewardCount?: number
}

/** 캡슐 선택 모드(choice)의 추첨 규칙 — schema.sql claim_gift(p_choice)와 1:1 대응 */
export function decideChoice(
  state: ChoiceDrawState,
  random: () => number = Math.random,
): DrawResult | 'pool-empty' {
  const needed = state.choice === 'chance' ? Math.max(1, state.rewardCount ?? 1) : 1
  if (state.remain < needed) return 'pool-empty'
  if (state.choice === 'guaranteed') return 'win'
  return random() * 100 < state.chanceRate ? 'win' : 'lose'
}

export interface SimulationInput {
  /** 초대 인원 */
  total: number
  /** 기프티콘 수 */
  gifticons: number
  firstCome: number
  /** 실제 참여 인원(기본: 전원) */
  participants?: number
}

/** 참여 순서대로의 결과 배열을 돌려준다. */
export function simulate(input: SimulationInput, random: () => number = Math.random): DrawResult[] {
  const participants = input.participants ?? input.total
  let remain = input.gifticons
  const results: DrawResult[] = []
  for (let done = 0; done < participants; done++) {
    const result = decide({ done, total: input.total, remain, firstCome: input.firstCome }, random)
    if (result === 'win') remain--
    results.push(result)
  }
  return results
}

/** 테스트용 시드 고정 난수 (mulberry32) */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
