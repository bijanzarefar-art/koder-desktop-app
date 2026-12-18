import { describe, expect, it } from 'vitest';
import { applySlash, buildSlashItems, slashQueryOf } from '../../src/renderer/src/features/chat/slash-commands';
import type { SkillSummary } from '../../src/shared/types';

const labels = { newChat: 'New chat', settings: 'Settings', command: 'Command', skill: 'Skill' };
const sk = (name: string, over: Partial<SkillSummary> = {}) =>
  ({ name, description: `${name} helper`, path: `skills/${name}`, scope: 'local', ...over }) as SkillSummary;

describe('slash commands', () => {
  it('finds the slash word only at the end of a word', () => {
    expect(slashQueryOf('/')).toBe('');
    expect(slashQueryOf('hello /Rev')).toBe('rev');
    expect(slashQueryOf('path/to/file')).toBeNull();
    expect(slashQueryOf('/done and more')).toBeNull();
    expect(slashQueryOf('')).toBeNull();
  });

  it('lists local skills and the two app commands, filtered by name or description', () => {
    expect(buildSlashItems(null, [sk('a')], labels)).toEqual([]);
    const all = buildSlashItems('', [sk('review'), sk('cloud-only', { scope: 'cloud' } as never)], labels);
    expect(all.map((i) => i.name)).toEqual(['review', 'new', 'settings']); // cloud skills are left out
    expect(buildSlashItems('hel', [sk('review')], labels).map((i) => i.name)).toEqual(['review']); // by description
    expect(buildSlashItems('set', [sk('review')], labels).map((i) => i.name)).toEqual(['settings']);
    expect(buildSlashItems('', [sk('x', { kind: 'command' } as never)], labels)[0]?.badge).toBe('Command');
  });

  it('completes a skill into the draft and turns an app command into an action', () => {
    const [skill] = buildSlashItems('rev', [sk('review')], labels);
    expect(applySlash('please /rev', skill!)).toEqual({ draft: 'please /review ' });
    const [, , settings] = buildSlashItems('', [sk('review')], labels);
    expect(applySlash('open /set', settings!)).toEqual({ draft: 'open', run: 'settings' });
  });
});
