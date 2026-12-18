import { describe, expect, it } from 'vitest';
import { clampPanel, PANEL_DEFAULT, PANEL_MIN, panelMax, widthAfterDrag } from '../../src/renderer/src/lib/panel-size';
import { readTerminalWidth, writeTerminalWidth, type KeyValueStorage } from '../../src/renderer/src/lib/preferences';

describe('panel size', () => {
  it('widens when dragged toward the start, in both directions of writing', () => {
    expect(widthAfterDrag(400, 800, 700, 1, 1600)).toBe(500);
    expect(widthAfterDrag(400, 800, 900, 1, 1600)).toBe(300);
    expect(widthAfterDrag(400, 200, 300, -1, 1600)).toBe(500); // RTL: the start is toward larger x
    expect(widthAfterDrag(400, 200, 100, -1, 1600)).toBe(300);
  });
  it('stays between the minimum and most of the window', () => {
    expect(clampPanel(10, 1600)).toBe(PANEL_MIN);
    expect(clampPanel(5000, 1600)).toBe(900);
    expect(clampPanel(5000, 1000)).toBe(panelMax(1000));
    expect(panelMax(200)).toBe(PANEL_MIN);
    expect(clampPanel(NaN, 1600)).toBe(PANEL_DEFAULT);
  });
  it('remembers the width', () => {
    const d = new Map<string, string>();
    const st: KeyValueStorage = { getItem: (k) => d.get(k) ?? null, setItem: (k, v) => void d.set(k, v), removeItem: (k) => void d.delete(k) };
    expect(readTerminalWidth(st)).toBeNull();
    writeTerminalWidth(512.4, st);
    expect(readTerminalWidth(st)).toBe(512);
    writeTerminalWidth(null, st);
    expect(readTerminalWidth(st)).toBeNull();
  });
});
