import { Check, Eye, FolderOpen, Library, Loader2, RefreshCw, Settings2, TriangleAlert, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import type { NPC } from '@/api/entities'
import { type LibraryMonster, openLibraryFolder, useCopyFromLibrary, useMonsterLibrary, useSetLibraryFolder } from '@/api/library'
import { folderPicker } from '@/api/system'
import { type StatTemplate, useNpcFromTemplate, useStatTemplates } from '@/api/statTemplates'
import { MonsterLore } from '@/components/MonsterLore'
import { StatBlock } from '@/components/StatBlock'
import { Button, Input, Modal } from '@/components/ui'
import { SIZES } from '@/lib/battle'
import {
  asDetails,
  EMPTY_FILTER,
  facets,
  groupByFamily,
  libraryImageUrl,
  matchesFilter,
  type MonsterFilter,
  type MonsterSort,
  sortMonsters,
  sourceLabel,
} from '@/lib/monster'
import { templateSummary } from '@/lib/templates'
import { useToasts } from '@/stores/toast'

/** Bei großen Sammlungen nur so viele Karten zeigen – die Filter grenzen weiter ein */
const MAX_CARDS = 90
const selectClass = 'h-8 max-w-52 rounded-md border border-border bg-panel px-2 text-sm'

/**
 * Monster-Bibliothek auf der Vorlagen-Seite: eigene Monster aus dem lokalen JSON-Ordner, für alle
 * Kampagnen. „Als Vorlage“ macht ein Monster samt Bild zur (zentralen) Vorlage, „Als Gegner“ legt
 * zusätzlich einen Gegnertyp in der aktuellen Kampagne an.
 * `?bibliothek=<id>` in der Adresse öffnet die Vorschau (z. B. aus Strg+K).
 */
export function MonsterLibrary({ campaignId, filter: text }: { campaignId: number; filter: string }) {
  const { data: lib, isFetching, refetch, isError } = useMonsterLibrary()
  const { data: templates = [] } = useStatTemplates(campaignId)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [params, setParams] = useSearchParams()
  const [f, setF] = useState<Omit<MonsterFilter, 'text'>>(EMPTY_FILTER)
  const [sort, setSort] = useState<MonsterSort>('name')
  const toast = useToasts((s) => s.show)

  const copies = new Map<string, StatTemplate>()
  for (const t of templates) if (t.source_rule_id) copies.set(t.source_rule_id, t)

  const all = lib?.monsters ?? []
  const { types, habitats } = facets(all)
  const filtered = sortMonsters(
    all.filter((m) => matchesFilter(m, { ...f, text })),
    sort,
  )
  const shown = filtered.slice(0, MAX_CARDS)
  const groups = sort === 'name' ? groupByFamily(shown) : shown.map((m) => ({ family: m.name, monsters: [m] }))
  const previewId = params.get('bibliothek')
  const preview = previewId ? (all.find((m) => m.id === previewId) ?? null) : null
  const setPreview = (m: LibraryMonster | null) =>
    setParams(
      (p) => {
        if (m) p.set('bibliothek', m.id)
        else p.delete('bibliothek')
        return p
      },
      { replace: true },
    )
  const active = Object.values(f).some(Boolean)

  return (
    <section aria-labelledby="bibliothek-titel" className="space-y-3 border-t border-border pt-5">
      <header className="flex flex-wrap items-center gap-2">
        <h2 id="bibliothek-titel" className="mr-auto flex items-center gap-2 text-lg font-semibold">
          <Library className="size-5 text-accent" /> Bibliothek
          {lib && <span className="font-sans text-sm font-normal text-muted">({lib.monsters.length})</span>}
        </h2>
        <Button size="sm" onClick={() => void refetch()} disabled={isFetching} title="Ordner neu einlesen (nach Änderungen an den Dateien)">
          <RefreshCw className={isFetching ? 'size-4 animate-spin' : 'size-4'} /> Neu einlesen
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => openLibraryFolder().catch((e: Error) => toast(e.message))}
          title={lib?.folder ? `Ordner öffnen: ${lib.folder}` : 'Ordner öffnen'}
        >
          <FolderOpen className="size-4" /> Ordner öffnen
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setSettingsOpen((v) => !v)} aria-expanded={settingsOpen}>
          <Settings2 className="size-4" /> Ordner wählen
        </Button>
      </header>
      <p className="text-sm text-muted">
        Eigene Monster als JSON-Dateien in einem Ordner auf diesem Rechner – in allen Kampagnen verfügbar, nie im Repo oder online.
        „Als Vorlage“ übernimmt ein Monster samt Bild als Vorlage für alle Kampagnen; Änderungen an der Datei wirken danach nicht zurück.
      </p>

      {settingsOpen && lib && <FolderSettings folder={lib.folder} isDefault={lib.is_default} defaultFolder={lib.default_folder} />}
      {lib && !lib.exists && (
        <p className="flex items-center gap-2 text-sm text-amber-700 dark:text-amber-400">
          <TriangleAlert className="size-4" /> Ordner nicht gefunden: {lib.folder}
        </p>
      )}
      {isError && <p className="text-sm text-danger">Die Bibliothek ließ sich nicht laden.</p>}

      {lib && lib.errors.length > 0 && (
        <details className="rounded-md border border-danger/40 bg-panel px-3 py-2 text-sm">
          <summary className="cursor-pointer font-medium text-danger">
            {lib.errors.length} {lib.errors.length === 1 ? 'Eintrag' : 'Einträge'} mit Fehlern – werden übersprungen
          </summary>
          <ul className="mt-2 space-y-1">
            {lib.errors.map((e, i) => (
              <li key={i}>
                <span className="font-mono text-xs">{e.file}</span>: <span className="text-muted">{e.message}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {all.length > 0 && (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Bibliothek filtern">
          <select aria-label="Kreaturentyp" className={selectClass} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
            <option value="">Alle Typen</option>
            {types.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <select aria-label="Größe" className={selectClass} value={f.size} onChange={(e) => setF({ ...f, size: e.target.value })}>
            <option value="">Alle Größen</option>
            {SIZES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          {habitats.length > 0 && (
            <select aria-label="Habitat" className={selectClass} value={f.habitat} onChange={(e) => setF({ ...f, habitat: e.target.value })}>
              <option value="">Alle Habitate</option>
              {habitats.map((h) => (
                <option key={h}>{h}</option>
              ))}
            </select>
          )}
          <label className="flex items-center gap-1 text-sm text-muted">
            HG
            <Input aria-label="HG von" className="h-8 w-14 px-2" placeholder="von" value={f.hgMin} onChange={(e) => setF({ ...f, hgMin: e.target.value })} />
            –
            <Input aria-label="HG bis" className="h-8 w-14 px-2" placeholder="bis" value={f.hgMax} onChange={(e) => setF({ ...f, hgMax: e.target.value })} />
          </label>
          <select aria-label="Sortierung" className={selectClass} value={sort} onChange={(e) => setSort(e.target.value as MonsterSort)}>
            <option value="name">Nach Name (Familien)</option>
            <option value="hg">Nach HG</option>
            <option value="type">Nach Typ</option>
          </select>
          {active && (
            <Button size="sm" variant="ghost" onClick={() => setF(EMPTY_FILTER)}>
              Filter zurücksetzen
            </Button>
          )}
          <span className="ml-auto text-xs text-muted">
            {filtered.length} von {all.length}
          </span>
        </div>
      )}

      {!lib && !isError && (
        <p className="flex items-center gap-2 text-sm text-muted">
          <Loader2 className="size-4 animate-spin" /> Bibliothek wird gelesen…
        </p>
      )}
      {lib && lib.monsters.length === 0 && lib.exists && (
        <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted">
          Noch keine Monster im Ordner. Lege JSON-Dateien in <span className="font-mono text-xs">{lib.folder}</span> und klicke „Neu einlesen“.
        </p>
      )}
      {all.length > 0 && filtered.length === 0 && <p className="text-sm text-muted">Kein Monster passt zum Filter.</p>}

      <div className="space-y-4">
        {groups.map((g) =>
          g.monsters.length > 1 ? (
            <div key={g.monsters[0].id}>
              <h3 className="mb-2 text-base font-semibold">{g.family}</h3>
              <Cards monsters={g.monsters} campaignId={campaignId} copies={copies} onPreview={setPreview} />
            </div>
          ) : (
            <Cards key={g.monsters[0].id} monsters={g.monsters} campaignId={campaignId} copies={copies} onPreview={setPreview} />
          ),
        )}
      </div>
      {filtered.length > shown.length && (
        <p className="text-sm text-muted">{filtered.length - shown.length} weitere – grenze die Liste mit den Filtern ein.</p>
      )}

      <Modal open={preview !== null} onClose={() => setPreview(null)} title={preview?.name} className="max-w-5xl">
        {preview && <Preview monster={preview} campaignId={campaignId} copy={copies.get(preview.id)} />}
      </Modal>
    </section>
  )
}

function Cards({
  monsters,
  campaignId,
  copies,
  onPreview,
}: {
  monsters: LibraryMonster[]
  campaignId: number
  copies: Map<string, StatTemplate>
  onPreview: (m: LibraryMonster) => void
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {monsters.map((m) => (
        <MonsterCard key={m.id} monster={m} campaignId={campaignId} copy={copies.get(m.id)} onPreview={() => onPreview(m)} />
      ))}
    </div>
  )
}

function useLibraryActions(monster: LibraryMonster, campaignId: number) {
  const copy = useCopyFromLibrary(campaignId)
  const fromTemplate = useNpcFromTemplate()
  const navigate = useNavigate()
  const toast = useToasts((s) => s.show)

  async function asTemplate() {
    const t = await copy.mutateAsync(monster.id)
    toast(`„${t.name}“ als Vorlage übernommen`, { label: 'Öffnen', run: () => navigate(`/vorlagen/${t.id}`) })
  }

  async function asEnemy() {
    const t = await copy.mutateAsync(monster.id)
    const npc = await fromTemplate.mutateAsync({ templateId: t.id, is_generic: true })
    toast(`Gegnertyp „${npc.name}“ angelegt`)
    navigate(`/npcs/${npc.id}#werte`)
  }

  return { asTemplate, asEnemy, busy: copy.isPending || fromTemplate.isPending, error: copy.error }
}

function MonsterCard({
  monster,
  campaignId,
  copy,
  onPreview,
}: {
  monster: LibraryMonster
  campaignId: number
  copy?: StatTemplate
  onPreview: () => void
}) {
  const { asTemplate, asEnemy, busy } = useLibraryActions(monster, campaignId)
  const d = asDetails(monster.details)

  return (
    <article className="flex gap-3 rounded-lg border border-border bg-panel p-3" aria-label={monster.name}>
      <button
        type="button"
        onClick={onPreview}
        className="size-16 shrink-0 overflow-hidden rounded-md border border-border bg-panel-2"
        aria-label={`${monster.name} ansehen`}
        title="Stat-Block ansehen"
      >
        {monster.image ? (
          <img src={libraryImageUrl(monster.image)} alt="" loading="lazy" className="size-full object-cover object-top" />
        ) : (
          <Eye className="m-auto size-5 text-muted" />
        )}
      </button>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-baseline gap-2">
          <button type="button" onClick={onPreview} className="truncate text-left font-semibold hover:text-accent hover:underline">
            {monster.name}
          </button>
          {copy && (
            <span className="ml-auto shrink-0 text-xs text-success" title="Schon als Vorlage übernommen">
              <Check className="mr-0.5 inline size-3" />
              übernommen
            </span>
          )}
        </div>
        {monster.creature_type && <div className="truncate text-xs text-muted italic">{monster.creature_type}</div>}
        <div className="mt-0.5 truncate text-xs text-muted tabular-nums">
          {[templateSummary(monster), sourceLabel(d)].filter(Boolean).join(' · ') || 'keine Werte'}
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {copy ? (
            <Link
              to={`/vorlagen/${copy.id}`}
              className="inline-flex h-8 items-center rounded-md border border-border bg-panel-2 px-3 text-sm font-medium hover:bg-border/60"
            >
              Vorlage öffnen
            </Link>
          ) : (
            <Button size="sm" variant="primary" onClick={asTemplate} disabled={busy}>
              Als Vorlage
            </Button>
          )}
          <Button size="sm" onClick={asEnemy} disabled={busy} title="Gegnertyp anlegen (nutzt die Vorlage, legt sie bei Bedarf an)">
            <UserPlus className="size-4" /> Als Gegner
          </Button>
        </div>
      </div>
    </article>
  )
}

function Preview({ monster, campaignId, copy }: { monster: LibraryMonster; campaignId: number; copy?: StatTemplate }) {
  const { asTemplate, asEnemy, busy, error } = useLibraryActions(monster, campaignId)
  const d = asDetails(monster.details)
  return (
    <div className="grid gap-5 p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-3">
        {monster.image && (
          <figure>
            <img src={libraryImageUrl(monster.image)} alt={monster.name} className="max-h-80 w-full rounded-md object-contain" />
            {d?.image_caption && <figcaption className="mt-1 text-xs text-muted italic">{d.image_caption}</figcaption>}
          </figure>
        )}
        <StatBlock npc={{ ...monster, title: monster.creature_type } as unknown as NPC} details={d} />
        <div className="flex flex-wrap items-center gap-2">
          {copy ? (
            <Link to={`/vorlagen/${copy.id}`} className="text-sm text-accent hover:underline">
              Vorlage öffnen
            </Link>
          ) : (
            <Button size="sm" variant="primary" onClick={asTemplate} disabled={busy}>
              Als Vorlage
            </Button>
          )}
          <Button size="sm" onClick={asEnemy} disabled={busy}>
            <UserPlus className="size-4" /> Als Gegner
          </Button>
          <span className="ml-auto font-mono text-xs text-muted">{monster.file}</span>
        </div>
        {error && <p className="text-xs text-danger">{error.message}</p>}
      </div>
      <div className="min-w-0">
        <MonsterLore details={d} />
      </div>
    </div>
  )
}

function FolderSettings({ folder, isDefault, defaultFolder }: { folder: string; isDefault: boolean; defaultFolder: string }) {
  const setFolder = useSetLibraryFolder()
  const [path, setPath] = useState<string | null>(null)
  const pick = folderPicker()
  const value = path ?? (isDefault ? '' : folder)

  function save(next: string) {
    setFolder.mutate(next, { onSuccess: () => setPath(null) })
  }

  return (
    <div className="space-y-2 rounded-md border border-border bg-panel p-3">
      <div className="flex gap-2">
        <Input
          aria-label="Bibliotheksordner"
          value={value}
          placeholder={`Standard: ${defaultFolder}`}
          onChange={(e) => setPath(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') save(value)
          }}
          className="min-w-0 flex-1"
        />
        {pick && (
          <Button
            size="sm"
            onClick={async () => {
              const chosen = await pick()
              if (chosen) save(chosen)
            }}
          >
            <FolderOpen className="size-4" /> Wählen
          </Button>
        )}
        {path !== null && (
          <Button size="sm" variant="primary" onClick={() => save(value)} disabled={setFolder.isPending}>
            Speichern
          </Button>
        )}
      </div>
      {setFolder.isError && <p className="text-xs text-danger">{setFolder.error.message}</p>}
      <p className="text-xs text-muted">
        Aktuell: <span className="font-mono">{folder}</span>
        {!isDefault && (
          <>
            {' · '}
            <button className="text-accent hover:underline" onClick={() => save('')}>
              Standardordner verwenden
            </button>
          </>
        )}
      </p>
    </div>
  )
}
