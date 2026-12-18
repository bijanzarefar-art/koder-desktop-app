import { describe, expect, it } from 'vitest';
import { parseModelConfig, redactSecrets } from '../../src/main/koder/cli-ops';

describe('model config', () => {
  it('redacts a known key and key-shaped tokens', () => {
    expect(redactSecrets('bad key sk-ant-abcdefgh1234', 'sk-ant-abcdefgh1234')).not.toContain('abcdefgh');
    expect(redactSecrets('token sk-proj_ABCDEFGHIJ')).toBe('token ••••');
  });
  it('parses own-key config and BYOK flag', () => {
    const c = parseModelConfig({ source: 'own', provider: 'openai', keyLast4: '9f2a', byok: false, choiceVersion: 3 });
    expect(c).toMatchObject({ source: 'own', provider: 'openai', keyLast4: '9f2a', byokEnabled: false, choiceVersion: 3 });
  });
  it('survives unknown shapes', () => {
    expect(parseModelConfig(null).ok).toBe(true);
    expect(parseModelConfig({}).source).toBeUndefined();
  });
});
