import type { AppSettings, ResourceProfile } from './types';

/** What a project stores to say "use the app's default profile". */
export const DEFAULT_RESOURCES = 'default';

const SPEC_RE = /^(?:balanced|off|(?:cpu=\d{1,3}(?:\.\d{1,2})?(?:,memory=\d{1,5}(?:Mi|Gi))?|memory=\d{1,5}(?:Mi|Gi)(?:,cpu=\d{1,3}(?:\.\d{1,2})?)?))$/;

/** `balanced`, `off`, or `cpu=2,memory=4Gi` (either part alone is fine): what koder's --resources takes. */
export function isResourceSpec(spec: string): boolean {
  return SPEC_RE.test(spec);
}

/** The profiles every install has. Names are shown translated; the specs are what koder receives. */
export const BUILTIN_PROFILES: Array<{ id: 'light' | 'balanced' | 'most' | 'off'; spec: string }> = [
  { id: 'light', spec: 'cpu=1,memory=2Gi' },
  { id: 'balanced', spec: 'balanced' },
  { id: 'most', spec: 'cpu=4,memory=8Gi' },
  { id: 'off', spec: 'off' },
];

export function isValidProfileName(name: string): boolean {
  return /^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,39}$/u.test(name);
}

type ResourceSettings = Pick<AppSettings, 'defaultResources'>;

/** The spec koder gets for a project: its own, or the default profile's when it says "default". */
export function resolveResources(preset: string | undefined, settings: ResourceSettings): string {
  const fallback = isResourceSpec(settings.defaultResources) ? settings.defaultResources : 'balanced';
  if (!preset || preset === DEFAULT_RESOURCES) return fallback;
  return isResourceSpec(preset) ? preset : fallback;
}

export function sameProfileList(a: ResourceProfile[], b: ResourceProfile[]): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
