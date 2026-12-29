export const YEAR_END_FORTUNES = [
  '이번 연말정산, 뱉어내는 일 없이 13월의 월급으로 돌아오리라.',
  '송년회가 끝난 밤, 부른 택시가 1분 만에 눈앞에 나타나리라.',
  '연말 모임 식당마다 줄 서지 않고 명당 자리를 차지하리라.',
  '올해 마지막으로 깐 귤에서 역대급 단맛을 보게 되리라.',
  '길 위에서 마주친 붕어빵 수레에 딱 원하던 맛이 남아 있으리라.',
  '오늘 퇴근길, 마주치는 모든 신호등이 초록빛으로 열리리라.',
] as const

/** 같은 참여자가 새로고침해도 동일한 문구가 보이도록 시드 문자열로 고정 선택한다. */
export function pickFortune(seed: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return YEAR_END_FORTUNES[(hash >>> 0) % YEAR_END_FORTUNES.length]
}
