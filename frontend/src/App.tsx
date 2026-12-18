import { createContext, memo, useCallback, useContext, useDeferredValue, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Button, Chip } from '@mui/material'
import { AgGridReact } from 'ag-grid-react'
import { AllCommunityModule, ModuleRegistry, themeQuartz } from 'ag-grid-community'
import type { ColDef } from 'ag-grid-community'
import FormDesignerRemote from './FormDesignerRemote'
import { parseInventorySettings } from './inventory-settings'
import { fetchWithTimeout, useAppSettings } from './settings'
import SettingsPage from './SettingsPage'
import PortfolioChat from './PortfolioChat'
import { getActiveInventoryForm, type CatalogForm } from '../../shared/form-catalog'
import { PageIntro, StatusBanner } from '../../shared/react-primitives'
import { useEntraSession } from './entra-session'
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Link,
  Outlet,
  RouterProvider,
  createRootRoute,
  createRoute,
  createRouter,
  useRouterState,
} from '@tanstack/react-router'
import { MemoryRouter, Link as ReactRouterLink, Route, Routes } from 'react-router-dom'

ModuleRegistry.registerModules([AllCommunityModule])

type InventoryItem = {
  id: number
  name: string
  category: string
  stock: number
  status: string
}

type AppShellContextValue = {
  compact: boolean
  toggleCompact: () => void
  isAdmin: boolean
  getAccessToken: () => Promise<string | null>
}

const AppShellContext = createContext<AppShellContextValue | null>(null)

function useAppShell() {
  const context = useContext(AppShellContext)
  if (!context) throw new Error('useAppShell must be used inside AppShell')
  return context
}

const skillGroups = [
  { title: 'Frontend', items: ['React', 'TypeScript', 'JavaScript ES6+', 'TanStack Router', 'React Router', 'Microfrontends', 'React Hook Form', 'AG Grid', 'HTML5 / CSS3', 'WCAG'] },
  { title: 'Backend', items: ['Node.js', 'NestJS', 'Fastify', 'Express.js', 'REST', 'GraphQL', 'Clean Architecture', 'SOLID'] },
  { title: 'Data & cloud', items: ['Cosmos DB', 'PostgreSQL', 'SQL Server', 'MongoDB', 'AWS Lambda', 'API Gateway', 'CloudFront', 'Azure Functions'] },
  { title: 'Delivery', items: ['Docker', 'GitHub Actions', 'Azure DevOps', 'CI/CD', 'Oxlint', 'Linux / UNIX', 'Agile Scrum', 'Code Reviews', 'Mentoring'] },
]

const projects = [
  { number: '01', title: 'Enterprise Inventory', description: 'A practical operations dashboard with typed APIs, a live data grid, and a server-backed data model.', tags: ['React', 'Fastify', 'Cosmos DB', 'GraphQL'] },
  { number: '02', title: 'Dynamic Form Studio', description: 'A schema-first form designer that separates business configuration from rendering and validation.', tags: ['React Hook Form', 'TypeScript', 'Context API'] },
  { number: '03', title: 'Cloud Adapter Lab', description: 'Small AWS and Azure HTTP entry points over shared application capabilities.', tags: ['AWS Lambda', 'Azure Functions', 'Docker'] },
]

function AppShell() {
  const [compact, setCompact] = useState(false)
  const entra = useEntraSession()
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const toggleCompact = () => setCompact((value) => !value)

  return (
    <AppShellContext.Provider value={{ compact, toggleCompact, isAdmin: entra.isAdmin, getAccessToken: entra.getAccessToken }}>
      <div className={`app-shell${compact ? ' is-compact' : ''}`}>
        <aside className="sidebar">
          <Link to="/" className="brand" aria-label="Sudip Mohanty home">
            <span className="brand-mark">S</span>
            <span className="brand-copy"><strong>SM.</strong><small>ENGINEERING PORTFOLIO</small></span>
          </Link>
          <div className="sidebar-label">WORKSPACE</div>
          <nav className="side-nav" aria-label="Main navigation">
            <NavItem to="/" label="Overview" icon="⌂" current={pathname === '/'} />
            <NavItem to="/projects" label="Projects" icon="▦" current={pathname === '/projects'} />
            <div className="sidebar-label lab-label">INTERACTIVE LAB</div>
            <NavItem to="/forms" label="Form designer" icon="▤" current={pathname === '/forms'} />
            <NavItem to="/inventory" label="Inventory app" icon="▥" current={pathname === '/inventory'} />
            <NavItem to="/architecture" label="Architecture" icon="⌘" current={pathname === '/architecture'} />
            <NavItem to="/settings" label="Settings" icon="⚙" current={pathname === '/settings'} />
          </nav>
          <div className="sidebar-bottom">
            <div className="availability"><span className="online-dot" /> Open to opportunities</div>
            <div className="sidebar-profile">
              <div className="avatar">SM</div>
              <div><strong>Sudip Mohanty</strong><small>Senior Full Stack Developer</small></div>
            </div>
          </div>
        </aside>

        <main className="workspace">
          <header className="topbar">
            <div className="breadcrumb"><span>Portfolio</span><span className="crumb-slash">/</span><strong>{pageTitle(pathname)}</strong></div>
            <div className="topbar-actions">
              <span className="topbar-location"><span>⌖</span> Bhubaneswar, India</span>
              <button className="icon-button" type="button" onClick={toggleCompact} aria-label="Toggle compact layout" title="Toggle compact layout">◐</button>
              {entra.ready && (!entra.isAdmin ? <button type="button" className="resume-link" disabled={entra.busy} onClick={() => { void entra.signIn() }}>{entra.busy ? 'Signing in…' : 'Admin sign in'}</button> : <button type="button" className="resume-link" disabled={entra.busy} onClick={() => { void entra.signOut() }}>Sign out</button>)}
              <a className="resume-link" href="mailto:sudipmhnt@gmail.com">Contact <span>↗</span></a>
            </div>
          </header>
          <div className="page-content"><Outlet /></div>
          <footer className="page-footer"><span>Designed & built with React + TypeScript</span><span>© 2026 · Sudip Mohanty</span></footer>
        </main>
      </div>
    </AppShellContext.Provider>
  )
}

function NavItem({ to, label, icon, current }: { to: '/' | '/projects' | '/forms' | '/inventory' | '/architecture' | '/settings'; label: string; icon: string; current: boolean }) {
  return (
    <Link to={to} aria-label={label} aria-current={current ? 'page' : undefined} className={`nav-item${current ? ' active' : ''}`}>
      <span className="nav-icon" aria-hidden="true">{icon}</span><span>{label}</span>
      {current && <span className="active-indicator" />}
    </Link>
  )
}

function pageTitle(pathname: string) {
  return ({ '/': 'Overview', '/projects': 'Selected projects', '/forms': 'Form designer', '/inventory': 'Inventory app', '/architecture': 'Architecture lab', '/settings': 'Settings' } as Record<string, string>)[pathname] ?? 'Overview'
}

function OverviewPage() {
  const [apiStatus, setApiStatus] = useState<'checking' | 'online' | 'offline'>('checking')
  useEffect(() => {
    const controller = new AbortController()
    fetchWithTimeout('/api/health', 10000, controller.signal)
      .then((response) => {
        if (!response.ok) throw new Error(`API returned ${response.status}`)
        return response.json()
      })
      .then(() => setApiStatus('online'))
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return
        setApiStatus('offline')
      })
    return () => controller.abort()
  }, [])

  return (
    <>
      <section className="hero-panel">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> FULL-STACK ENGINEER <span className="eyebrow-dot">·</span> 10+ YEARS</div>
          <h1>Building thoughtful<br /><em>digital experiences.</em></h1>
          <p>I turn complex business needs into reliable, user-friendly products — from reusable React systems to cloud-ready APIs.</p>
          <div className="hero-actions">
            <Link to="/projects" className="button-primary">Explore my work <span>↗</span></Link>
            <a href="mailto:sudipmhnt@gmail.com" className="button-secondary">Get in touch</a>
          </div>
          <div className="hero-meta"><span><span className="online-dot" /> Available for the right opportunity</span><span>INDIA · IST (UTC+5:30)</span></div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="orbit orbit-one" /><div className="orbit orbit-two" />
          <div className="hero-monogram">SM<span>.</span></div>
          <div className="float-card float-card-top"><span className="float-icon">⌘</span><span>10+ years<br /><strong>building for the web</strong></span></div>
          <div className="float-card float-card-bottom"><span className="float-spark">✳</span><span>Frontend-first<br /><strong>full-stack capable</strong></span></div>
          <div className="hero-coordinate">20°17'N<br />85°49'E</div>
        </div>
      </section>

      <section className="stats-row" aria-label="Career highlights">
        <Stat value="10+" label="Years in software" />
        <Stat value="03" label="Enterprise teams" />
        <Stat value="12+" label="Core technologies" />
        <div className="stat-card api-stat"><span className={`status-pip ${apiStatus}`} /><div><strong>{apiStatus === 'checking' ? 'Checking API' : apiStatus === 'online' ? 'API connected' : 'API offline'}</strong><small>{apiStatus === 'online' ? 'NestJS · Fastify · Cosmos DB' : 'Retry the API connection'}</small></div></div>
      </section>

      <section className="content-section">
        <SectionHeading kicker="A LITTLE ABOUT ME" title="Engineering with intention." action="More about me" to="/architecture" />
        <div className="intro-grid">
          <p className="intro-lead">I’m a senior full-stack developer focused on creating <strong>scalable, maintainable products</strong> that feel simple to use.</p>
          <p className="intro-detail">From enterprise form platforms to modular banking experiences, I bring a frontend mindset to the whole stack: thoughtful architecture, dependable APIs, and collaborative delivery.</p>
        </div>
      </section>

      <section className="content-section projects-section">
        <SectionHeading kicker="SELECTED WORK" title="A few things I’ve built." action="View all projects" to="/projects" />
        <div className="project-grid">
          {projects.map((project) => <ProjectCard key={project.number} project={project} />)}
        </div>
      </section>

      <section className="content-section skills-section">
        <SectionHeading kicker="TOOLKIT" title="The right tool for the job." />
        <div className="skill-groups">
          {skillGroups.map((group) => (
            <div className="skill-group" key={group.title}>
              <h3>{group.title}</h3>
              <div className="skill-chips">{group.items.map((skill) => <span className="skill-chip" key={skill}>{skill}</span>)}</div>
            </div>
          ))}
        </div>
      </section>
      <section className="content-section"><PortfolioChat /></section>
    </>
  )
}

const Stat = memo(function Stat({ value, label }: { value: string; label: string }) {
  return <div className="stat-card"><strong>{value}</strong><small>{label}</small></div>
})

function SectionHeading({ kicker, title, action, to }: { kicker: string; title: string; action?: string; to?: '/' | '/projects' | '/architecture' }) {
  return <div className="section-heading"><div><div className="section-kicker">{kicker}</div><h2>{title}</h2></div>{action && to && <Link to={to} className="text-link">{action} <span>→</span></Link>}</div>
}

const ProjectCard = memo(function ProjectCard({ project }: { project: typeof projects[number] }) {
  return (
    <article className={`project-card project-${project.number}`}>
      <div className="project-card-top"><span>PROJECT / {project.number}</span><span className="project-arrow">↗</span></div>
      <div className="project-visual"><span>{project.number === '01' ? '▤' : project.number === '02' ? '✳' : '⌘'}</span><div className="visual-lines"><i /><i /><i /></div></div>
      <h3>{project.title}</h3><p>{project.description}</p>
      <div className="project-tags">{project.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>
    </article>
  )
})

function ProjectsPage() {
  return <div className="inner-page">
    <PageIntro eyebrow="SELECTED WORK" title={<>Proof of work,<br /><em>not just words.</em></>} description="A set of practical projects that bring architecture, product thinking, and implementation together." />
    <div className="project-grid project-grid-page">{projects.map((project) => <ProjectCard key={project.number} project={project} />)}</div>
    <section className="experience-block">
      <SectionHeading kicker="CAREER" title="Experience shaped by delivery." />
      {[
        ['2024 — NOW', 'Senior Software Engineer', 'Cognizant', 'Building enterprise tax workflows and microfrontend experiences for US Bank.'],
        ['2023 — 2024', 'Senior Consultant', 'Capgemini', 'Delivered a healthcare platform with React, Node.js, PostgreSQL, and AWS serverless.'],
        ['2014 — 2018', 'Software Engineer', 'Tech Mahindra', 'Built enterprise web applications and supported production UNIX/Linux systems.'],
      ].map(([dates, role, company, text]) => <div className="experience-row" key={company}><span>{dates}</span><div><h3>{role} <span>· {company}</span></h3><p>{text}</p></div></div>)}
      <div className="experience-row"><span>2018 — 2023</span><div><h3>Independent learning & project work</h3><p>Expanded full-stack and cloud-native skills through hands-on applications and continued engineering practice.</p></div></div>
    </section>
  </div>
}

const inventoryColumns: ColDef<InventoryItem>[] = [
  { field: 'name', headerName: 'ITEM', flex: 1, minWidth: 170 },
  { field: 'category', headerName: 'CATEGORY', flex: 1, minWidth: 130 },
  { field: 'stock', headerName: 'IN STOCK', width: 120 },
  { field: 'status', headerName: 'STATUS', width: 130, cellRenderer: (params: { value: string }) => <span className={`inventory-status ${params.value === 'Healthy' ? 'healthy' : 'low'}`}><i />{params.value}</span> },
]

function InventoryPage() {
  const [activeForm, setActiveForm] = useState<CatalogForm | null>(() => getActiveInventoryForm())
  const [formValues, setFormValues] = useState<Record<string, string>>({})
  const deferredFormValues = useDeferredValue(formValues)
  const [mutationError, setMutationError] = useState('')
  const settings = useAppSettings()
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [category, setCategory] = useState('')
  const [stock, setStock] = useState('10')
  const { compact, isAdmin, getAccessToken } = useAppShell()

  const inventory = useQuery({
    queryKey: ['inventory', settings.data?.queryTimeoutMs],
    enabled: Boolean(settings.data),
    retry: false,
    queryFn: async ({ signal }) => {
      if (!settings.data) throw new Error('Application settings unavailable')
      const [response, settingsResponse] = await Promise.all([
        fetchWithTimeout('/api/inventory', settings.data.queryTimeoutMs, signal),
        fetchWithTimeout('/api/inventory/settings', settings.data.queryTimeoutMs, signal),
      ])
      const items: InventoryItem[] = await response.json()
      return { items, writesEnabled: parseInventorySettings(await settingsResponse.json()).writesEnabled }
    },
  })
  const items = inventory.data?.items ?? []
  const writesEnabled = inventory.data?.writesEnabled
  const loading = settings.isPending || inventory.isLoading
  const error = mutationError || settings.error?.message || inventory.error?.message || ''

  async function addItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!isAdmin) { setMutationError('Administrator sign-in is required to add inventory.') ; return }
    setMutationError('')
    try {
      if (!settings.data) throw new Error('Application settings unavailable')
      const accessToken = await getAccessToken()
      if (!accessToken) throw new Error('Administrator sign-in is required.')
      await fetchWithTimeout('/api/inventory', settings.data.queryTimeoutMs, undefined, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ name, category, stock: Number(stock) }),
      })
      setName('')
      setCategory('')
      setStock('10')
      await queryClient.invalidateQueries({ queryKey: ['inventory'] })
    } catch (cause) {
      setMutationError(cause instanceof Error ? cause.message : 'Could not add inventory item.')
    }
  }

  const lowStock = useMemo(() => items.filter((item) => item.stock < 10).length, [items])

  const refreshActiveForm = useCallback(async () => {
    try {
      const response = await fetchWithTimeout('/api/forms/active', 10000)
      const form = await response.json() as unknown
      if (form && typeof form === 'object' && 'formId' in form && 'fields' in form && Array.isArray(form.fields)) {
        setActiveForm(form as CatalogForm)
      }
      else setActiveForm(getActiveInventoryForm())
    } catch {
      setActiveForm(getActiveInventoryForm())
    }
  }, [])

  useEffect(() => {
    void refreshActiveForm()
  }, [refreshActiveForm])

  async function submitDesignedForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!isAdmin) { setMutationError('Administrator sign-in is required to use form values.') ; return }
    const requiredFields = activeForm?.fields.filter((field) => field.required) ?? []
    const missing = requiredFields.find((field) => !formValues[field.id]?.trim())
    if (missing) {
      setMutationError(`${missing.label} is required.`)
      return
    }
    const labelField = activeForm?.fields.find((field) => field.type === 'text')
    const name = labelField ? formValues[labelField.id]?.trim() : 'Designed form item'
    if (!name) {
      setMutationError('Complete the form before adding inventory.')
      return
    }
    try {
      if (activeForm) {
        const accessToken = await getAccessToken()
        if (!accessToken) throw new Error('Administrator sign-in is required.')
        await fetchWithTimeout('/api/forms/submissions', 10000, undefined, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
          body: JSON.stringify({ formId: activeForm.formId, values: formValues }),
        })
      }
    } catch {
      setMutationError('The form values could not be saved to the database. They are still available to review below.')
      return
    }
    setName(name)
    setCategory(activeForm?.title ?? 'Designed form')
    setStock('10')
    setMutationError('Designed form values are ready. Review the inventory fields, then add the item.')
  }

  return <div className="inner-page">
    <PageIntro eyebrow="INTERACTIVE LAB / 02" title={<>Operations, at a<br /><em>glance.</em></>} description="A working inventory screen backed by Azure Cosmos DB, Fastify REST endpoints, and forms created in the form designer." />
    <div className="inventory-toolbar">
      <div className="inventory-metrics"><div><strong>{items.length}</strong><small>CATALOG ITEMS</small></div><div><strong>{lowStock}</strong><small>NEEDS ATTENTION</small></div><div><strong>{activeForm ? activeForm.title : 'Cosmos DB'}</strong><small>{activeForm ? 'ACTIVE FORM' : 'DATA STORE'}</small></div></div>
      {writesEnabled && isAdmin ? <form className="add-item-form" onSubmit={(event) => { void addItem(event) }}>
        <input aria-label="Item name" value={name} onChange={(event) => setName(event.target.value)} placeholder="New item name" required />
        <input aria-label="Category" value={category} onChange={(event) => setCategory(event.target.value)} placeholder="Category" required />
        <input aria-label="Stock quantity" type="number" min="0" value={stock} onChange={(event) => setStock(event.target.value)} className="stock-input" required />
        <Button type="submit" variant="contained" disableElevation className="mui-button">Add item <span>＋</span></Button>
      </form> : <p>Inventory is read-only for this account.</p>}
    </div>
    {activeForm && isAdmin && <section className="designed-form-panel" aria-labelledby="designed-form-title">
      <div className="grid-heading"><div><span className="section-kicker">FORM DESIGNER</span><h2 id="designed-form-title">{activeForm.title}</h2></div><button type="button" onClick={refreshActiveForm}>Refresh form</button></div>
      <form className="designer-form" onSubmit={submitDesignedForm}>
        {activeForm.fields.map((field) => <label key={field.id} htmlFor={`inventory-${field.id}`}>
          {field.label}{field.required && <span className="required-star" aria-hidden="true"> *</span>}
          {field.type === 'select' ? <select id={`inventory-${field.id}`} required={field.required} value={deferredFormValues[field.id] ?? ''} onChange={(event) => setFormValues((current) => ({ ...current, [field.id]: event.target.value }))}><option value="">Choose {field.label}</option>{field.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select> : <input id={`inventory-${field.id}`} type={field.type === 'computed' ? 'text' : field.type} required={field.required} disabled={field.type === 'computed'} value={deferredFormValues[field.id] ?? ''} onChange={(event) => setFormValues((current) => ({ ...current, [field.id]: event.target.value }))} />}
        </label>)}
        <button className="mui-button" type="submit">Use form values</button>
      </form>
    </section>}
    {error && <StatusBanner tone="error" title="API error"><>{error}. Verify the Fastify API and Cosmos DB connection, then refresh.</><button type="button" onClick={() => { setMutationError(''); void settings.refetch(); if (settings.data) void inventory.refetch() }}>Retry</button></StatusBanner>}
    <section className={`grid-panel${compact ? ' grid-compact' : ''}`}>
      <div className="grid-heading"><div><span className="section-kicker">LIVE DATA</span><h2>Inventory catalog</h2></div><span className="grid-records">{loading ? 'LOADING…' : `${items.length} RECORDS`}</span></div>
      {loading ? <div className="grid-loading">Connecting to the API…</div> : items.length === 0 && !error ? <div className="empty-state">{writesEnabled ? 'No inventory items yet. Add one above to create the first record.' : 'No inventory items available.'}</div> : <div className="inventory-grid"><AgGridReact rowData={items} columnDefs={inventoryColumns} theme={themeQuartz} domLayout="autoHeight" animateRows /></div>}
    </section>
    <div className="lab-note"><span>API ROUTES</span><p><code>GET /api/inventory</code><code>POST /api/inventory</code><code>POST /graphql</code></p></div>
  </div>
}

function ArchitecturePage() {
  const { compact } = useAppShell()
  return <div className="inner-page">
    <PageIntro eyebrow="ENGINEERING NOTES" title={<>One product.<br /><em>Many boundaries.</em></>} description="A practical map of how the resume technologies fit together. Core runtime components are working; optional services remain isolated labs, not pretend integrations." />
    <section className="architecture-flow">
      <div className="flow-label">REQUEST PATH <span>01 — 04</span></div>
      <div className="flow-steps"><div><span>01</span><strong>React shell</strong><small>TypeScript · TanStack Router</small></div><b>→</b><div><span>02</span><strong>Feature modules</strong><small>Forms · Inventory · Portfolio</small></div><b>→</b><div><span>03</span><strong>API services</strong><small>Fastify · Express · GraphQL</small></div><b>→</b><div><span>04</span><strong>Data & cloud</strong><small>Postgres · AWS · Azure</small></div></div>
    </section>
    <div className="architecture-grid">
      <section className="stack-panel"><div className="panel-heading"><div><span className="section-kicker">FRONTEND SYSTEM</span><h2>Composable by design</h2></div><span className="stack-symbol">◈</span></div>
        <p>The shell uses TanStack Router; the form designer is a separately built Module Federation remote with its own React root. Other pages remain in the shell.</p>
        <TechList items={['React + TypeScript', 'TanStack Router shell', 'Context API shared state', 'React Hook Form designer', 'MUI · Bootstrap · AG Grid']} />
        <div className="router-demo"><span className="section-kicker">LEGACY ROUTER MODULE</span><LegacyRouterDemo /></div>
      </section>
      <section className="stack-panel"><div className="panel-heading"><div><span className="section-kicker">BACKEND SYSTEM</span><h2>APIs with clear contracts</h2></div><span className="stack-symbol">⌘</span></div>
        <p>NestJS uses the Fastify adapter for the primary REST and GraphQL API. An Express service demonstrates a separate legacy integration boundary.</p>
        <TechList items={['NestJS + Fastify REST + GraphQL', 'Express compatibility service', 'PostgreSQL primary store', 'MongoDB & SQL Server lab profiles', 'Docker Compose local runtime']} />
      </section>
    </div>
    <section className="cloud-panel"><div><span className="section-kicker">CLOUD ADAPTERS</span><h2>Portable entry points, not vendor lock-in.</h2><p>Thin serverless adapters keep transport concerns outside the application core.</p></div>
      <div className="cloud-cards"><div><span className="cloud-logo aws">aws</span><strong>AWS Lambda</strong><small>API Gateway HTTP adapter</small><span className="adapter-status">EXAMPLE ADAPTER</span></div><div><span className="cloud-logo azure">▦</span><strong>Azure Functions</strong><small>Functions v4 · Node.js model v4</small><span className="adapter-status">EXAMPLE ADAPTER</span></div></div>
    </section>
    <section className="stack-panel ci-panel"><span className="section-kicker">DELIVERY PIPELINE</span><h2>Repeatable from commit to build.</h2><div className="pipeline-row"><span>Commit</span><b>→</b><span>Oxlint</span><b>→</b><span>Type-check</span><b>→</b><span>Build</span><b>→</b><span>Container</span></div><div className="pipeline-badges"><Chip label="GitHub Actions" size="small" /><Chip label="Azure DevOps" size="small" /><Chip label="Docker" size="small" /></div></section>
    <div className="lab-note"><span>IMPLEMENTATION STATUS</span><p>{compact ? 'Compact layout is enabled.' : 'The Fastify + PostgreSQL path is functional. Cloud adapters and secondary database profiles are samples that can be activated independently.'}</p></div>
  </div>
}

function TechList({ items }: { items: string[] }) {
  return <ul className="tech-list">{items.map((item) => <li key={item}><span>✓</span>{item}</li>)}</ul>
}

function LegacyRouterDemo() {
  return <MemoryRouter initialEntries={['/']}>
    <div className="legacy-demo"><div className="legacy-nav"><ReactRouterLink to="/">Home</ReactRouterLink><ReactRouterLink to="/module">Module route</ReactRouterLink></div><Routes><Route path="/" element={<p>React Router module mounted inside the TanStack shell.</p>} /><Route path="/module" element={<p>Independent microfrontend route is active.</p>} /></Routes></div>
  </MemoryRouter>
}


const rootRoute = createRootRoute({ component: AppShell })
const indexRoute = createRoute({ getParentRoute: () => rootRoute, path: '/', component: OverviewPage })
const projectsRoute = createRoute({ getParentRoute: () => rootRoute, path: '/projects', component: ProjectsPage })
const formsRoute = createRoute({ getParentRoute: () => rootRoute, path: '/forms', component: FormDesignerRemote })
const inventoryRoute = createRoute({ getParentRoute: () => rootRoute, path: '/inventory', component: InventoryPage })
const architectureRoute = createRoute({ getParentRoute: () => rootRoute, path: '/architecture', component: ArchitecturePage })
const settingsRoute = createRoute({ getParentRoute: () => rootRoute, path: '/settings', component: SettingsPage })
const routeTree = rootRoute.addChildren([indexRoute, projectsRoute, formsRoute, inventoryRoute, architectureRoute, settingsRoute])
const router = createRouter({ routeTree })
const queryClient = new QueryClient()

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

export default function App() {
  return <QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>
}
