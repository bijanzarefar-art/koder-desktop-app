import { describe, expect, it } from 'vitest';
import { MAX_TERMINAL_PASTE, sanitizeForTerminal } from '../../src/renderer/src/lib/terminal-input';

describe('sanitizeForTerminal', () => {
  it('keeps ordinary text, tabs and new lines (also Persian and spaces in paths)', () => {
    expect(sanitizeForTerminal('cd "پروژه من"\n\tnpm run build')).toBe('cd "پروژه من"\n\tnpm run build');
  });
  it('removes the escape character, the bell, backspace, carriage returns and other terminal controls', () => {
    expect(sanitizeForTerminal('a\u001b[31mb\u0007c\u0008d\re\u007ff\u009bg')).toBe('a[31mbcd\nefg');
  });
  it('turns Windows line ends into new lines and never ends with one (so Enter is never pressed)', () => {
    expect(sanitizeForTerminal('one\r\ntwo\r\n\r\n')).toBe('one\ntwo');
  });
  it('limits the length', () => {
    expect(sanitizeForTerminal('x'.repeat(MAX_TERMINAL_PASTE + 500))).toHaveLength(MAX_TERMINAL_PASTE);
  });
});
