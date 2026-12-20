import type { MessageRecord, SessionRecord } from '@shared/types';

export interface PaletteItem {
  id: string;
  label: string;
  group: string;
  /** Extra words that also match. */
  keywords?: string;
  run: () => void;
}

/** Every word typed must appear in the label, group or keywords (any case). Empty query keeps the order. */
export function filterPalette(items: PaletteItem[], query: string): PaletteItem[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return items;
  return items.filter((it) => {
    const hay = `${it.label} ${it.group} ${it.keywords ?? ''}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

const FENCE = '```';

/** A readable Markdown copy of a chat. Tool output is not included; it can hold file contents. */
export function exportChatMarkdown(session: SessionRecord | null, messages: MessageRecord[]): string {
  const title = session?.title?.trim() || 'Chat';
  const lines: string[] = [`# ${title}`, ''];
  for (const m of messages) {
    if (m.role === 'system') continue;
    lines.push(`## ${m.role === 'user' ? 'You' : 'koder'}`, '');
    const atts = m.content.attachments ?? [];
    if (atts.length) lines.push(...atts.map((a) => `- attached: \`${a}\``), '');
    const text = (m.content.text ?? '').trim();
    lines.push(text || '_(empty)_', '');
    if (m.content.error) lines.push(`${FENCE}\n${m.content.error}\n${FENCE}`, '');
  }
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}

export function exportFileName(session: SessionRecord | null): string {
  const base = (session?.title ?? 'chat').trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
  return `${(base || 'chat').slice(0, 60)}.md`;
}

/** The context window the meter measures against. */
export const CONTEXT_WINDOW_TOKENS = 200_000;

/**
 * A rough size of the conversation: about four characters a token. koder's stream does not report
 * token counts, so this is an estimate and the screen says so.
 */
export function estimateContextTokens(messages: MessageRecord[], draft = ''): number {
  let chars = draft.length;
  for (const m of messages) {
    chars += (m.content.text ?? '').length;
    for (const ev of m.toolEvents) chars += (ev.inputPreview?.length ?? 0) + (ev.outputPreview?.length ?? 0);
  }
  return Math.ceil(chars / 4);
}

export type ContextLevel = 'ok' | 'high' | 'full';

export function contextLevel(tokens: number, windowTokens = CONTEXT_WINDOW_TOKENS): { pct: number; level: ContextLevel } {
  const pct = Math.min(100, Math.round((tokens / windowTokens) * 100));
  return { pct, level: pct >= 95 ? 'full' : pct >= 75 ? 'high' : 'ok' };
}

/** What the person sent in this chat, oldest first; the same text sent twice in a row is kept once. */
export function sentHistory(messages: MessageRecord[]): string[] {
  const out: string[] = [];
  for (const m of messages) {
    if (m.role !== 'user') continue;
    const text = (m.content.text ?? '').trim();
    if (text && out[out.length - 1] !== text) out.push(text);
  }
  return out;
}

/**
 * One step through the sent history. `pos` is null while the person types a new message, else an index
 * into `history`. Up goes to an older message, down to a newer one and past the newest back to the
 * message being typed (`pos` null, `text` null: the caller restores its own draft).
 */
export function stepHistory(
  history: string[],
  pos: number | null,
  dir: 'up' | 'down',
): { pos: number | null; text: string | null } | null {
  if (history.length === 0) return null;
  if (dir === 'up') {
    const next = pos === null ? history.length - 1 : Math.max(pos - 1, 0);
    return { pos: next, text: history[next] };
  }
  if (pos === null) return null;
  if (pos >= history.length - 1) return { pos: null, text: null };
  return { pos: pos + 1, text: history[pos + 1] };
}
