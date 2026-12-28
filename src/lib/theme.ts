export type UnboxingTheme = 'capsule' | 'silver' | 'black'

export const DEFAULT_UNBOXING_THEME: UnboxingTheme = 'capsule'

export interface UnboxingThemeMeta {
  id: UnboxingTheme
  name: string
  badge: string
  description: string
  previewImage: string
  demoQuery: string
}

export const UNBOXING_THEMES: UnboxingThemeMeta[] = [
  {
    id: 'capsule',
    name: '프로스트 글래스 캡슐',
    badge: '기본 · 시안 4',
    description: '반투명 유리 캡슐을 비틀거나 눌러 여는 미니멀 언박싱',
    previewImage: '/mockups/concept-4.png',
    demoQuery: 'capsule',
  },
  {
    id: 'silver',
    name: '매트 실버 은박팩',
    badge: '시안 1',
    description: '오프화이트 위 브러시드 알루미늄 포일을 옆으로 뜯는 언박싱',
    previewImage: '/mockups/concept-1.png',
    demoQuery: 'zip',
  },
  {
    id: 'black',
    name: '매트 블랙 티타늄 팩',
    badge: '시안 2',
    description: '다크 옵시디언과 실버 엠보싱 포일 팩을 옆으로 뜯는 언박싱',
    previewImage: '/mockups/concept-2.png',
    demoQuery: 'black',
  },
]

export function normalizeUnboxingTheme(value: unknown): UnboxingTheme {
  return value === 'silver' || value === 'black' || value === 'capsule' ? value : DEFAULT_UNBOXING_THEME
}
