/** Small choices the app remembers on this computer. They sit behind a storage object so they can be tested. */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const ASSISTANT_DEFAULT_KEY = 'koder.assistantDefault';
const BUDGET_KEY = 'koder.budgetUsd';
const TERMINAL_WIDTH_KEY = 'koder.terminalWidth';
const SIDEBAR_COLLAPSED_KEY = 'koder.sidebarCollapsed';

/** The browser's storage, or nothing when it is unavailable (private mode, a test with no window). */
export function browserStorage(): KeyValueStorage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function readAssistantDefault(storage: KeyValueStorage | null = browserStorage()): boolean {
  try {
    return storage?.getItem(ASSISTANT_DEFAULT_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeAssistantDefault(value: boolean, storage: KeyValueStorage | null = browserStorage()): void {
  try {
    storage?.setItem(ASSISTANT_DEFAULT_KEY, value ? '1' : '0');
  } catch {
    // storage unavailable: the choice lasts until the app closes
  }
}

/** The spending cap in dollars, or null when none is set. */
export function readBudget(storage: KeyValueStorage | null = browserStorage()): number | null {
  try {
    const n = Number(storage?.getItem(BUDGET_KEY));
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

export function writeBudget(usd: number | null, storage: KeyValueStorage | null = browserStorage()): void {
  try {
    if (usd === null) storage?.removeItem(BUDGET_KEY);
    else storage?.setItem(BUDGET_KEY, String(usd));
  } catch {
    // storage unavailable
  }
}

/** The terminal panel's width in pixels, or null when the person never changed it. */
export function readTerminalWidth(storage: KeyValueStorage | null = browserStorage()): number | null {
  try {
    const n = Number(storage?.getItem(TERMINAL_WIDTH_KEY));
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

export function writeTerminalWidth(px: number | null, storage: KeyValueStorage | null = browserStorage()): void {
  try {
    if (px === null) storage?.removeItem(TERMINAL_WIDTH_KEY);
    else storage?.setItem(TERMINAL_WIDTH_KEY, String(Math.round(px)));
  } catch {
    // storage unavailable
  }
}

/** Whether the sidebar is folded to its icon rail (the Figma-style panel). */
export function readSidebarCollapsed(storage: KeyValueStorage | null = browserStorage()): boolean {
  try {
    return storage?.getItem(SIDEBAR_COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeSidebarCollapsed(value: boolean, storage: KeyValueStorage | null = browserStorage()): void {
  try {
    storage?.setItem(SIDEBAR_COLLAPSED_KEY, value ? '1' : '0');
  } catch {
    // storage unavailable: the choice lasts until the app closes
  }
}
