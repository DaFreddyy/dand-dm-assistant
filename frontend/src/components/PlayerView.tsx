import { usePlayerState } from '@/api/world'

/**
 * Was die Spieler sehen. Bekommt ausschließlich Daten von /api/player/* –
 * verdeckte Kartenteile sind dort bereits serverseitig geschwärzt.
 */
export function PlayerView({ banner }: { banner?: React.ReactNode }) {
  const { data: state } = usePlayerState(1000)
  const m = state?.mode === 'map' ? state.map : null

  return (
    <div className="fixed inset-0 z-[100] grid place-items-center overflow-hidden bg-black text-white select-none">
      {m && (
        <div
          className="relative"
          style={{
            aspectRatio: `${m.width} / ${m.height}`,
            width: `min(100vw, calc(100vh * ${m.width} / ${m.height}))`,
          }}
        >
          <img
            src={`/api/player/map-image?v=${m.image_version}`}
            alt={m.name}
            draggable={false}
            className="absolute inset-0 size-full"
          />
          {m.show_grid && m.grid_size_px && (
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(255,255,255,.3) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,.3) 1px, transparent 1px)',
                backgroundSize: `${(m.grid_size_px / m.width) * 100}% ${(m.grid_size_px / m.height) * 100}%`,
                backgroundPosition: `${((m.grid_offset_x ?? 0) / m.width) * 100}% ${((m.grid_offset_y ?? 0) / m.height) * 100}%`,
              }}
            />
          )}
          {m.pins.map((p, i) => (
            <div key={i} className="absolute" style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}>
              <div
                className="-translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white"
                style={{ width: 18, height: 18, background: p.color || '#d0453b' }}
              />
              {p.label && (
                <div className="absolute top-3 left-1/2 -translate-x-1/2 text-sm font-semibold whitespace-nowrap [text-shadow:0_1px_3px_#000,0_0_2px_#000]">
                  {p.label}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {banner}
    </div>
  )
}

/** Eigenständige Seite für das zweite Fenster (Beamer, TV, zweiter Monitor). */
export function PresentationPage() {
  return (
    <div onDoubleClick={() => void document.documentElement.requestFullscreen?.().catch(() => {})} title="Doppelklick: Vollbild">
      <PlayerView />
    </div>
  )
}
