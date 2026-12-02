import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useApp } from '@/stores/app'
import { CampaignImport } from './CampaignImport'

function renderImport() {
  const qc = new QueryClient()
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <CampaignImport />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function choose(file: File) {
  fireEvent.change(screen.getByLabelText('Exportdatei wählen'), { target: { files: [file] } })
}

describe('CampaignImport', () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('lädt die Datei hoch und wechselt zur neuen Kampagne', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: 42, name: 'Neu' }), { status: 201 }))
    vi.stubGlobal('fetch', fetchMock)
    renderImport()
    choose(new File(['{}'], 'kampagne.zip', { type: 'application/zip' }))
    await waitFor(() => expect(useApp.getState().campaignId).toBe(42))
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/campaign-import')
    expect((init.body as FormData).get('file')).toBeInstanceOf(File)
  })

  it('zeigt die Fehlermeldung des Servers', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ detail: 'Keine Kampagnen-Exportdatei' }), { status: 422 })))
    renderImport()
    choose(new File(['x'], 'falsch.json'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Keine Kampagnen-Exportdatei')
  })
})
