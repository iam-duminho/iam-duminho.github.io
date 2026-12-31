import { describe, expect, it } from 'vitest'
import { chapters, links, person } from '../src/content/profile'
import html from '../index.html?raw'

function section(id: string): string {
  const match = new RegExp(`<section[^>]*id="${id}"[\\s\\S]*?</section>`).exec(html)
  if (!match) throw new Error(`no section #${id}`)
  return match[0]
}

describe('index.html matches src/content/profile.ts', () => {
  it('carries the name, role and pitch', () => {
    expect(html).toContain(`<h1 class="name">${person.name}</h1>`)
    expect(html).toContain(`>${person.role}<`)
    expect(html).toContain(`>${person.pitch}<`)
  })

  it.each(chapters)('carries chapter $id in full', (chapter) => {
    const part = section(chapter.id)
    expect(part).toContain(`<h2>${chapter.title}</h2>`)
    expect(part).toContain(`<p>${chapter.body}</p>`)
    for (const tool of chapter.tools) expect(part).toContain(`<li>${tool}</li>`)
    expect(part.match(/<li>/g)).toHaveLength(chapter.tools.length)
  })

  it('lists the chapters in the same order as the route', () => {
    const ids = [...html.matchAll(/<section class="chapter" id="(\w+)"/g)].map((m) => m[1])
    expect(ids).toEqual(chapters.map((c) => c.id))
    const route = [...html.matchAll(/<li><a href="#(\w+)">/g)].map((m) => m[1])
    expect(route).toEqual(chapters.map((c) => c.id))
  })

  it('puts each card on the side the camera leaves free', () => {
    const sides = [...html.matchAll(/<section class="chapter" id="\w+" data-side="(\w+)"/g)].map((m) => m[1])
    expect(sides).toEqual(['left', 'right', 'left', 'right'])
  })

  it('offers a contact link, in a row that stays hidden until the script fills it', () => {
    expect(links.length).toBeGreaterThan(0)
    for (const link of links) expect(new URL(link.href).protocol).toBe('https:')
    expect(html).toMatch(/<ul class="contact" id="contact"[^>]*\bhidden\b/)
  })

  it('has the page metadata', () => {
    for (const needle of ['<title>', 'name="description"', 'name="theme-color"', 'property="og:title"', 'property="og:description"', 'rel="icon"']) {
      expect(html).toContain(needle)
    }
  })
})
