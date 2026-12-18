export const PANEL_MIN = 300;
export const PANEL_DEFAULT = 460;

/** The widest the panel may be: most of the window, never more than 900. */
export function panelMax(windowWidth: number): number {
  return Math.max(PANEL_MIN, Math.min(900, Math.floor(windowWidth * 0.7)));
}

export function clampPanel(width: number, windowWidth: number): number {
  if (!Number.isFinite(width)) return PANEL_DEFAULT;
  return Math.round(Math.min(panelMax(windowWidth), Math.max(PANEL_MIN, width)));
}

/**
 * The panel sits at the end of the page and is dragged by its start edge, so moving the pointer toward the
 * start makes it wider. `dir` is 1 for English-style pages and -1 for Persian-style (RTL) ones.
 */
export function widthAfterDrag(startWidth: number, startX: number, x: number, dir: 1 | -1, windowWidth: number): number {
  return clampPanel(startWidth + (startX - x) * dir, windowWidth);
}
