import { Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { type HouseRule, type HouseRulePatch, useHouseRules, useUpdateHouseRule } from '@/api/houseRules'
import { Button, Input, Label, Modal, SaveIndicator, Textarea } from '@/components/ui'
import { useAutosave } from '@/hooks/useAutosave'
import { CATEGORY_LABEL } from '@/rules/labels'
import { CATEGORY_FROM_DB } from '@/rules/houseRules'
import { useRulebooks } from '@/rules/useRulebooks'
import { useApp } from '@/stores/app'
import { useRules } from '@/stores/rules'
import { useHouseRuleActions } from './useHouseRuleActions'

const SELECT = 'h-9 w-full rounded-md border border-border bg-panel px-2 text-sm'

/** Editor für eine Hausregel (Autosave). Geöffnet über useRules().editHouseRule(id). */
export function HouseRuleEditor() {
  const cid = useApp((s) => s.campaignId)
  const { editing, editHouseRule } = useRules()
  const { data = [] } = useHouseRules(cid)
  const rule = data.find((r) => r.id === editing)
  return (
    <Modal open={!!rule} onClose={() => editHouseRule(null)} title="Hausregel" className="max-w-2xl">
      {rule && <EditorForm key={rule.id} rule={rule} />}
    </Modal>
  )
}

type Draft = Required<Pick<HouseRule, 'title' | 'lang' | 'category' | 'override_mode'>> & {
  subcategory: string
  summary: string
  details: string
  aliases: string
  overrides: string | null
}

function EditorForm({ rule }: { rule: HouseRule }) {
  const update = useUpdateHouseRule(rule.id)
  const actions = useHouseRuleActions()
  const [draft, setDraft] = useState<Draft>({
    title: rule.title,
    lang: rule.lang ?? 'de',
    category: rule.category ?? 'other',
    override_mode: rule.override_mode ?? 'supplement',
    subcategory: rule.subcategory ?? '',
    summary: rule.summary ?? '',
    details: rule.details ?? '',
    aliases: (rule.aliases ?? []).join(', '),
    overrides: rule.overrides ?? null,
  })
  const autosave = useAutosave<Draft>((d) => {
    const body: HouseRulePatch = {
      title: d.title.trim() || rule.title,
      lang: d.lang,
      category: d.category,
      override_mode: d.override_mode,
      subcategory: d.subcategory.trim() || null,
      summary: d.summary.trim() || null,
      details: d.details.trim() || null,
      aliases: d.aliases.split(',').map((a) => a.trim()).filter(Boolean),
      overrides: d.overrides,
    }
    return update.mutateAsync(body)
  })
  function change<K extends keyof Draft>(key: K, value: Draft[K]) {
    const next = { ...draft, [key]: value }
    setDraft(next)
    autosave.schedule(next)
  }

  return (
    <div className="space-y-3 p-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto]">
        <div>
          <Label htmlFor="hr-title">Titel</Label>
          <Input id="hr-title" autoFocus value={draft.title} onChange={(e) => change('title', e.target.value)} />
        </div>
        <div>
          <Label htmlFor="hr-lang">Sprache</Label>
          <select id="hr-lang" className={SELECT} value={draft.lang} onChange={(e) => change('lang', e.target.value as Draft['lang'])}>
            <option value="de">Deutsch</option>
            <option value="en">Englisch</option>
          </select>
        </div>
        <div>
          <Label htmlFor="hr-cat">Kategorie</Label>
          <select
            id="hr-cat"
            className={SELECT}
            value={draft.category}
            onChange={(e) => change('category', e.target.value as Draft['category'])}
          >
            {Object.entries(CATEGORY_FROM_DB).map(([db, cat]) => (
              <option key={db} value={db}>
                {CATEGORY_LABEL.de[cat]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <OverrideField
        value={draft.overrides}
        mode={draft.override_mode}
        onChange={(v) => change('overrides', v)}
        onMode={(m) => change('override_mode', m)}
      />

      <div>
        <Label htmlFor="hr-summary">Kurzfassung – ein Stichpunkt pro Zeile</Label>
        <Textarea id="hr-summary" className="min-h-24" value={draft.summary} onChange={(e) => change('summary', e.target.value)} />
      </div>
      <div>
        <Label htmlFor="hr-details">Details (Markdown, optional)</Label>
        <Textarea id="hr-details" className="min-h-24 font-mono text-xs" value={draft.details} onChange={(e) => change('details', e.target.value)} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="hr-aliases">Suchbegriffe / Aliase (Komma-getrennt)</Label>
          <Input id="hr-aliases" value={draft.aliases} onChange={(e) => change('aliases', e.target.value)} />
        </div>
        <div>
          <Label htmlFor="hr-sub">Unterkategorie</Label>
          <Input id="hr-sub" value={draft.subcategory} onChange={(e) => change('subcategory', e.target.value)} />
        </div>
      </div>
      <div className="flex items-center gap-2 border-t border-border pt-3">
        <SaveIndicator state={autosave.state} />
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto text-danger"
          onClick={async () => {
            await autosave.flush()
            await actions.remove(rule.id, draft.title)
          }}
        >
          <Trash2 className="size-4" /> In den Papierkorb
        </Button>
      </div>
    </div>
  )
}

/** Bezug auf eine SRD-Regel wählen (Suche) und festlegen, ob ergänzt oder ersetzt wird */
function OverrideField({
  value,
  mode,
  onChange,
  onMode,
}: {
  value: string | null
  mode: Draft['override_mode']
  onChange: (id: string | null) => void
  onMode: (m: Draft['override_mode']) => void
}) {
  const books = useRulebooks()
  const lang = useRules((s) => s.lang)
  const [query, setQuery] = useState('')
  const target = value ? (books[lang].rules.get(value) ?? books.de.rules.get(value)) : undefined
  const hits = query.trim() ? books[lang].search.search(query, { limit: 6 }).filter((h) => !h.house) : []

  return (
    <div className="rounded-md border border-border p-3">
      <Label>Bezieht sich auf (optional)</Label>
      {value ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-medium">{target?.titel ?? value}</span>
          <Button variant="ghost" size="icon" aria-label="Bezug entfernen" onClick={() => onChange(null)}>
            <X className="size-4" />
          </Button>
          <div className="ml-auto flex gap-3 text-sm">
            {(['supplement', 'replace'] as const).map((m) => (
              <label key={m} className="flex items-center gap-1.5">
                <input type="radio" name="override-mode" checked={mode === m} onChange={() => onMode(m)} />
                {m === 'supplement' ? 'ergänzt' : 'ersetzt'}
              </label>
            ))}
          </div>
        </div>
      ) : (
        <div className="relative">
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="SRD-Regel suchen, z. B. „Deckung“" aria-label="SRD-Regel suchen" />
          {hits.length > 0 && (
            <ul className="mt-1 rounded-md border border-border bg-panel p-1">
              {hits.map((h) => (
                <li key={h.id}>
                  <button
                    className="w-full rounded px-2 py-1 text-left text-sm hover:bg-panel-2"
                    onClick={() => {
                      onChange(h.id)
                      setQuery('')
                    }}
                  >
                    {h.titel} <span className="text-xs text-muted">{CATEGORY_LABEL[lang][h.kategorie]}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
