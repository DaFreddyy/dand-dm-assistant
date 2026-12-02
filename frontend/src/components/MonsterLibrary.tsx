import { Check, Eye, FolderOpen, Library, Loader2, RefreshCw, Settings2, TriangleAlert, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import type { NPC } from '@/api/entities'
import { type LibraryMonster, openLibraryFolder, useMonsterLibrary, useSetLibraryFolder } from '@/api/library'
import { folderPicker } from '@/api/system'
import { type StatTemplate, useCreateStatTemplate, useNpcFromTemplate, useStatTemplates } from '@/api/statTemplates'
import { StatBlock } from '@/components/StatBlock'
import { Button, Input, Modal } from '@/components/ui'
import { matchesMonster, monsterToTemplate } from '@/lib/library'
import { templateSummary } from '@/lib/templates'
import { useToasts } from '@/stores/toast'

/** Bei großen Sammlungen nur so viele Karten zeigen – der Filter oben grenzt weiter ein */
const MAX_CARDS = 60

/**
 * Monster-Bibliothek auf der Vorlagen-Seite: eigene Monster aus dem lokalen JSON-Ordner, für alle
 * Kampagnen. „Als Vorlage“/„Als Gegner“ kopiert ein Monster in die aktuelle Kampagne.
 */
export function MonsterLibrary({ campaignId, filter }: { campaignId: number; filter: string }) {
  const { data: lib, isFetching, refetch, isError } = useMonsterLibrary()
  const { data: templates = [] } = useStatTemplates(campaignId)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [preview, setPreview] = useState<LibraryMonster | null>(null)
  const toast = useToasts((s) => s.show)

  const copies = new Map<string, StatTemplate>()
  for (const t of templates) if (t.source_rule_id) copies.set(t.source_rule_id, t)

  const needle = filter.trim().toLowerCase()
  const monsters = (lib?.monsters ?? []).filter((m) => matchesMonster(m, needle))
  const shown = monsters.slice(0, MAX_CARDS)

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
        „Als Vorlage“ kopiert ein Monster in diese Kampagne; Änderungen an der Datei wirken danach nicht zurück. Format: siehe
        LIESMICH.txt und die Beispieldatei im Ordner.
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
      {lib && lib.monsters.length > 0 && monsters.length === 0 && <p className="text-sm text-muted">Kein Monster passt zum Filter.</p>}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((m) => (
          <MonsterCard key={m.id} monster={m} campaignId={campaignId} copy={copies.get(m.id)} onPreview={() => setPreview(m)} />
        ))}
      </div>
      {monsters.length > shown.length && (
        <p className="text-sm text-muted">
          {monsters.length - shown.length} weitere – grenze die Liste mit dem Filter oben ein.
        </p>
      )}

      <Modal open={preview !== null} onClose={() => setPreview(null)} title={preview?.name} className="max-w-xl">
        {preview && (
          <div className="space-y-2 p-4">
            <StatBlock npc={{ ...preview, title: preview.creature_type } as unknown as NPC} />
            <p className="text-xs text-muted">
              Datei: <span className="font-mono">{preview.file}</span>
            </p>
          </div>
        )}
      </Modal>
    </section>
  )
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
  const create = useCreateStatTemplate(campaignId)
  const fromTemplate = useNpcFromTemplate()
  const navigate = useNavigate()
  const toast = useToasts((s) => s.show)
  const busy = create.isPending || fromTemplate.isPending

  async function template(): Promise<StatTemplate> {
    return copy ?? (await create.mutateAsync(monsterToTemplate(monster)))
  }

  async function asTemplate() {
    const t = await template()
    toast(`„${t.name}“ als Vorlage in die Kampagne kopiert`, { label: 'Öffnen', run: () => navigate(`/vorlagen/${t.id}`) })
  }

  async function asEnemy() {
    const t = await template()
    const npc = await fromTemplate.mutateAsync({ templateId: t.id, is_generic: true })
    toast(`Gegnertyp „${npc.name}“ angelegt`)
    navigate(`/npcs/${npc.id}#werte`)
  }

  return (
    <article className="flex flex-col rounded-lg border border-border bg-panel p-4" aria-label={monster.name}>
      <div className="flex items-baseline gap-2">
        <span className="truncate font-semibold">{monster.name}</span>
        {copy && (
          <span className="ml-auto shrink-0 text-xs text-success" title="Schon als Vorlage in dieser Kampagne">
            <Check className="mr-0.5 inline size-3" />
            in Kampagne
          </span>
        )}
      </div>
      {monster.creature_type && <div className="truncate text-xs text-muted italic">{monster.creature_type}</div>}
      <div className="mt-1 text-xs text-muted tabular-nums">{templateSummary(monster) || 'keine Werte'}</div>
      <div className="truncate font-mono text-[11px] text-muted" title={monster.file}>
        {monster.file}
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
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
        <Button size="icon" variant="ghost" onClick={onPreview} aria-label={`${monster.name} ansehen`} title="Stat-Block ansehen">
          <Eye className="size-4" />
        </Button>
      </div>
    </article>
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
