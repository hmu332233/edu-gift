import type { ReactNode } from 'react'

interface InteractiveCardProps {
  children: ReactNode
  className?: string
  'aria-label'?: string
}

/** 0px 정합으로 착지하는 기프티콘/연말 예언 카드 컨테이너 */
export default function InteractiveCard({ children, className = '', 'aria-label': ariaLabel }: InteractiveCardProps) {
  return (
    <article aria-label={ariaLabel} className={`cps-card ${className}`.trim()}>
      {children}
    </article>
  )
}
