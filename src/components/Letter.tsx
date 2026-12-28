import type { ReactNode } from 'react'

export function Shell({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className="page">
      <p className="page-brand">EDU Gift</p>
      <main className={`page-main ${className}`}>{children}</main>
    </div>
  )
}

export function Spinner({ label = '불러오는 중이에요' }: { label?: string }) {
  return (
    <Shell className="items-center justify-center">
      <i className="spinner" />
      <p className="mt-4 text-sm text-muted" role="status">
        {label}
      </p>
    </Shell>
  )
}

interface ResultCardProps {
  name: string
  title: string
  message: string
  children?: ReactNode
  settle?: boolean
}

export default function LetterCard({ name, title, message, children, settle = false }: ResultCardProps) {
  return (
    <article className={settle ? 'letter letter-in' : 'letter'}>
      <h1>
        {name} 님,
        <br />
        {children ? '선물에 당첨됐어요!' : '올해도 고생했어요!'}
      </h1>
      {children ? <div className="panel letter-prize">{children}</div> : null}
      <section className="panel letter-message">
        <h2>{title}</h2>
        <p>{message}</p>
      </section>
    </article>
  )
}
