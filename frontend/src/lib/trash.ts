/** Wann gelöscht – heute mit Uhrzeit, sonst mit Datum */
export function deletedLabel(iso: string, now = new Date()): string {
  // der Server speichert UTC, teils ohne Zeitzonen-Angabe
  const d = new Date(/[zZ]|[+-]\d\d:\d\d$/.test(iso) ? iso : `${iso}Z`)
  const time = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
  if (d.toDateString() === now.toDateString()) return `heute, ${time}`
  return `${d.toLocaleDateString('de-DE')}, ${time}`
}
