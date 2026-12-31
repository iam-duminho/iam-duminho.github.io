/** Every fact on the site comes from my-profile.md. Edit the copy here. */

export type CargoId = 'react' | 'nextjs' | 'vue' | 'nodejs' | 'go' | 'claude' | 'codex'
export type ChapterId = 'frontend' | 'backend' | 'ai' | 'cicd'

export interface Cargo {
  readonly id: CargoId
  readonly label: string
  readonly chapter: Exclude<ChapterId, 'cicd'>
  /** Crate accent colour, also used by the HUD slot. */
  readonly color: string
  /** Shown when the crate is picked up. */
  readonly note: string
}

export interface Chapter {
  readonly id: ChapterId
  readonly title: string
  readonly body: string
  readonly tools: readonly string[]
}

export interface ContactLink {
  readonly label: string
  readonly href: string
}

export const person = {
  name: 'Minh Hoang',
  role: 'AI-ready fullstack engineer',
  pitch: 'I design, build and ship whole systems, with AI in the loop.',
} as const

export const chapters = [
  {
    id: 'frontend',
    title: 'The side people see',
    body: 'I build interfaces in TypeScript with React, Next.js and Vue.',
    tools: ['TypeScript', 'React', 'Next.js', 'Vue.js', 'Pinia'],
  },
  {
    id: 'backend',
    title: 'The side they don’t',
    body: 'I design and write the services behind the interface, in Go and Node.js. APIs, event streams and long-running workflows.',
    tools: ['Go', 'Node.js', 'Fastify', 'Kafka', 'Temporal', 'DynamoDB', 'PostgreSQL'],
  },
  {
    id: 'ai',
    title: 'Extra hands',
    body: 'I put Claude Code and Codex to work on planning, building and review. I own the design, and tests decide what ships.',
    tools: ['Claude Code', 'Codex', 'Claude Agent SDK', 'Multi-agent workflows'],
  },
  {
    id: 'cicd',
    title: 'Then it ships',
    body: 'I set up the pipeline and the cloud it runs on, then watch it with dashboards and alerts.',
    tools: ['GitHub Actions', 'Docker', 'Terraform', 'AWS', 'Datadog', 'Prometheus', 'Vitest', 'Playwright'],
  },
] as const satisfies readonly Chapter[]

export const cargo = [
  { id: 'react', label: 'React', chapter: 'frontend', color: '#38c6f4', note: 'Frontend. Interfaces built from components.' },
  { id: 'nextjs', label: 'Next.js', chapter: 'frontend', color: '#11162b', note: 'Frontend. React, rendered on the server too.' },
  { id: 'vue', label: 'Vue.js', chapter: 'frontend', color: '#2fb87a', note: 'Frontend. The other framework I reach for.' },
  { id: 'nodejs', label: 'Node.js', chapter: 'backend', color: '#7bbf3a', note: 'Backend. JavaScript on the server.' },
  { id: 'go', label: 'Go', chapter: 'backend', color: '#19a9c9', note: 'Backend. Small, compiled services.' },
  { id: 'claude', label: 'Claude', chapter: 'ai', color: '#e0744f', note: 'AI. Part of how I write software.' },
  { id: 'codex', label: 'Codex', chapter: 'ai', color: '#8b6cf0', note: 'AI. A second pair of hands.' },
] as const satisfies readonly Cargo[]

/** The contact row stays hidden while this is empty. */
export const links: readonly ContactLink[] = [{ label: 'GitHub', href: 'https://github.com/iam-duminho' }]
