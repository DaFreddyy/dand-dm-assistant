import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { formatBytes } from '@/lib/updates'
import { FullBackupPanel } from './FullBackupPanel'

vi.mock('@/api/client', () => ({
  api: {
    GET: vi.fn(async () => ({
      data: {
        database_bytes: 2 * 1024 * 1024,
        campaigns: 3,
        media: { files: 40, bytes: 30 * 1024 * 1024, path: null },
        music: { files: 12, bytes: 2 * 1024 ** 3, path: null },
        monsters: { files: 5, bytes: 512 * 1024, path: null },
        assets: { files: 0, bytes: 0, path: null },
      },
    })),
    POST: vi.fn(),
  },
  unwrap: (r: { data: unknown }) => r.data,
}))

afterEach(cleanup)

describe('Komplett-Export', () => {
  it('zeigt Inhalt und Größe, Musik und Monster abwählbar', async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <FullBackupPanel />
      </QueryClientProvider>,
    )
    expect(await screen.findByText(/3 Kampagnen/)).toBeInTheDocument()
    const link = screen.getByRole('link', { name: /Komplett-Export herunterladen/ })
    expect(link).toHaveAttribute('href', '/api/export?music=true&monsters=true&assets=true')
    expect(link).toHaveTextContent('ca. 2,03 GB')
    fireEvent.click(screen.getByLabelText(/Musik: 12 Dateien/))
    expect(link).toHaveAttribute('href', '/api/export?music=false&monsters=true&assets=true')
    expect(link).toHaveTextContent('ca. 32,5 MB')
  })

  it('Größen bis GB', () => {
    expect(formatBytes(500)).toBe('1 KB')
    expect(formatBytes(3 * 1024 ** 3)).toBe('3,00 GB')
  })
})
