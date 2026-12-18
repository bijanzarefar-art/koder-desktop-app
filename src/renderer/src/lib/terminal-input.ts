/** The most a single "send to terminal" may carry. */
export const MAX_TERMINAL_PASTE = 20000;

/**
 * Text that is safe to put at a terminal's prompt: terminal control characters (the escape character, backspace,
 * a bell, a carriage return) are removed, so text from a chat message cannot move the cursor, hide itself or press
 * Enter. New lines and tabs stay; the terminal turns a new line into the keys a paste would send.
 */
export function sanitizeForTerminal(text: string): string {
  let out = '';
  for (const ch of text.replace(/\r\n?/g, '\n')) {
    const c = ch.codePointAt(0) ?? 0;
    const control = c < 0x20 || c === 0x7f || (c >= 0x80 && c <= 0x9f);
    if (!control || ch === '\n' || ch === '\t') out += ch;
  }
  return out.slice(0, MAX_TERMINAL_PASTE).replace(/\n+$/, '');
}
