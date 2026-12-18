import { memo, type ReactNode } from 'react'

export type PageIntroProps = {
  eyebrow: string
  title: ReactNode
  description: string
}

export const PageIntro = memo(function PageIntro({ eyebrow, title, description }: PageIntroProps) {
  return <header className="page-intro">
    <div className="section-kicker">{eyebrow}</div>
    <h1>{title}</h1>
    <p>{description}</p>
  </header>
})

export type StatusBannerProps = {
  tone?: 'error' | 'success' | 'info'
  title: string
  children: ReactNode
}

export function StatusBanner({ tone = 'info', title, children }: StatusBannerProps) {
  return <div className={`status-banner status-banner-${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
    <strong>{title}</strong>
    <span>{children}</span>
  </div>
}

export type PanelProps = {
  id?: string
  eyebrow?: string
  title: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
}

export const Panel = memo(function Panel({ id, eyebrow, title, actions, children, className = '' }: PanelProps) {
  return <section id={id} className={`lab-panel ${className}`.trim()}>
    <div className="panel-heading">
      <div>{eyebrow && <span className="section-kicker">{eyebrow}</span>}<h2>{title}</h2></div>
      {actions}
    </div>
    {children}
  </section>
})
