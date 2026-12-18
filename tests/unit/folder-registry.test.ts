import { describe, expect, it } from 'vitest';
import { FolderRegistry } from '../../src/main/files/folder-registry';

describe('FolderRegistry', () => {
  const counter = () => {
    let n = 0;
    return () => `id${++n}`;
  };
  it('gives a handle to a chosen folder, the same one again for the same folder, and nothing for an unknown one', () => {
    const r = new FolderRegistry(counter());
    const a = r.register('/work/my project');
    expect(r.get(a)).toBe('/work/my project');
    expect(r.register('/work/my project')).toBe(a);
    expect(r.register('/work/other')).not.toBe(a);
    expect(r.get('/etc')).toBeUndefined(); // a path is not a handle
    expect(r.get('nope')).toBeUndefined();
  });
  it('forgets the oldest when full', () => {
    const r = new FolderRegistry(counter(), 2);
    const a = r.register('/a');
    r.register('/b');
    r.register('/c');
    expect(r.get(a)).toBeUndefined();
    expect(r.register('/a')).not.toBe(a);
  });
});
