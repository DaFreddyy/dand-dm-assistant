import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { isPresented, type PresentationState, type PresentationTarget } from '@/api/world'
import { PlayerContent } from './PlayerContent'

describe('PlayerContent', () => {
  afterEach(cleanup)

  it('zeigt Porträt mit Bild von /api/player/image', () => {
    const state: PresentationState = {
      mode: 'portrait',
      version: 7,
      portrait: { name: 'Unbekannte Gestalt', description: 'Trägt eine Kapuze', has_image: true },
    }
    render(<PlayerContent state={state} />)
    expect(screen.getByText('Unbekannte Gestalt')).toBeInTheDocument()
    expect(screen.getByText('Trägt eine Kapuze')).toBeInTheDocument()
    expect(screen.getByRole('img')).toHaveAttribute('src', '/api/player/image?v=7')
  })

  it('zeigt Vorlesetext in Absätzen', () => {
    const state: PresentationState = {
      mode: 'read_aloud',
      version: 1,
      read_aloud: { title: 'Taverne', text: 'Rauch hängt in der Luft.\nEin Barde spielt.' },
    }
    render(<PlayerContent state={state} />)
    const article = screen.getByRole('article', { name: 'Vorlesetext' })
    expect(article.querySelectorAll('p')).toHaveLength(2)
    expect(screen.getByRole('heading', { name: 'Taverne' })).toBeInTheDocument()
  })

  it('zeigt Handout ohne Bild nur mit Text', () => {
    const state: PresentationState = {
      mode: 'handout',
      version: 2,
      handout: { title: 'Brief', text: 'Mitternacht am Brunnen', has_image: false },
    }
    render(<PlayerContent state={state} />)
    expect(screen.queryByRole('img')).toBeNull()
    expect(screen.getByText('Mitternacht am Brunnen')).toBeInTheDocument()
  })

  it('zeigt Quests mit Art und Status, auch eine leere Liste', () => {
    const state: PresentationState = {
      mode: 'quests',
      version: 3,
      quests: [{ title: 'Rettet Gundren', type: 'main', status: 'active', text: 'Findet den Zwerg' }],
    }
    render(<PlayerContent state={state} />)
    expect(screen.getByText('Rettet Gundren')).toBeInTheDocument()
    expect(screen.getByText('Hauptquest · aktiv')).toBeInTheDocument()
    cleanup()
    render(<PlayerContent state={{ mode: 'quests', version: 4, quests: [] }} />)
    expect(screen.getByText('Gerade keine aktiven Quests.')).toBeInTheDocument()
  })
})

describe('isPresented', () => {
  const target: PresentationTarget = { mode: 'portrait', npc_id: 5, version: 3 }
  it('erkennt genau das gesendete Ziel', () => {
    expect(isPresented(target, { mode: 'portrait', npc_id: 5 })).toBe(true)
    expect(isPresented(target, { mode: 'portrait', npc_id: 6 })).toBe(false)
    expect(isPresented(target, { mode: 'portrait', pc_id: 5 })).toBe(false)
    expect(isPresented(target, { mode: 'handout', handout_id: 5 })).toBe(false)
    expect(isPresented({ mode: 'blank', version: 0 }, { mode: 'blank' })).toBe(false)
    expect(isPresented(undefined, { mode: 'portrait', npc_id: 5 })).toBe(false)
  })
  it('unterscheidet alle aktiven Quests von einer einzelnen', () => {
    const quests: PresentationTarget = { mode: 'quests', campaign_id: 1, version: 1 }
    expect(isPresented(quests, { mode: 'quests', campaign_id: 1 })).toBe(true)
    expect(isPresented(quests, { mode: 'quests', quest_id: 4 })).toBe(false)
  })
})
