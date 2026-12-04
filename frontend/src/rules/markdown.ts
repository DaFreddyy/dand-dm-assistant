import DOMPurify from 'dompurify'
import { marked } from 'marked'

/** Regeltext (Markdown) als bereinigtes HTML */
export function renderMarkdown(md: string): string {
  return DOMPurify.sanitize(marked.parse(md, { async: false }))
}
