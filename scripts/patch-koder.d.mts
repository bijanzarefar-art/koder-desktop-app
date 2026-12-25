/** Types for scripts/patch-koder.mjs (tests import its pure helpers). */
export const OUTSIDE_ENV: string;
export const TOOL_IO_ENV: string;
export function patchCommandsSource(source: string): { source: string; changed: boolean };
export function patchCodeSessionSource(source: string): { source: string; changed: boolean };
export function patchCoreEngineCommonSource(source: string): { source: string; changed: boolean };
export function patchCoreEngineLoopSource(source: string): { source: string; changed: boolean };
export function patchKoderDir(dir: string): { file: string; changed: boolean; files: string[] };
