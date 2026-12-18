import type { SkillSummary } from '@shared/types';

/** Typing "/" at the start of a word in the chat box lists the person's skills and the app's own commands. */

export type AppSlashCommand = 'new' | 'settings' | 'settings:connectors' | 'settings:skills' | 'settings:gallery' | 'settings:files';

export interface SlashItem {
  id: string;
  name: string;
  description: string;
  badge: string;
  hint?: string;
  app?: AppSlashCommand;
}

export interface SlashLabels {
  newChat: string;
  settings: string;
  command: string;
  skill: string;
}

/** The text typed after a trailing "/" (lower-cased), or null when the draft does not end in a slash word. */
export function slashQueryOf(draft: string): string | null {
  const m = /(?:^|\s)\/([^\s]*)$/.exec(draft);
  return m ? (m[1] ?? '').toLowerCase() : null;
}

export function buildSlashItems(query: string | null, skills: SkillSummary[], labels: SlashLabels): SlashItem[] {
  if (query === null) return [];
  const builtins: SlashItem[] = [
    { id: 'app:new', name: 'new', description: labels.newChat, badge: labels.command, app: 'new' },
    { id: 'app:settings', name: 'settings', description: labels.settings, badge: labels.command, app: 'settings' },
  ];
  const fromSkills: SlashItem[] = skills
    .filter((sk) => sk.scope === 'local')
    .map((sk) => ({
      id: `${sk.kind ?? 'skill'}:${sk.path}`,
      name: sk.name,
      description: sk.description,
      hint: sk.argumentHint,
      badge: sk.kind === 'command' ? labels.command : labels.skill,
    }));
  return [...fromSkills, ...builtins].filter(
    (it) => it.name.toLowerCase().includes(query) || it.description.toLowerCase().includes(query),
  );
}

/** What the draft becomes when an item is chosen: an app command clears the slash word, a skill completes it. */
export function applySlash(draft: string, item: SlashItem): { draft: string; run?: AppSlashCommand } {
  const stripped = draft.replace(/\/[^\s]*$/, '');
  return item.app ? { draft: stripped.trimEnd(), run: item.app } : { draft: `${stripped}/${item.name} ` };
}
