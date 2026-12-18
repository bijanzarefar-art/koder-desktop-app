// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseSecretList } from '../../src/main/cloud/openapi-client';
import { VaultView } from '../../src/renderer/src/features/vault/VaultView';
import { I18nProvider } from '../../src/renderer/src/i18n/I18nContext';
import type { WorkspaceRecord } from '../../src/shared/types';

afterEach(cleanup);

describe('parseSecretList', () => {
  it('keeps names, scope and sites and drops anything else, even a value', () => {
    const out = parseSecretList({ secrets: [{ name: 'A', scope: 'account', sites: ['api.x.com'], value: 'sk-LEAK' }, 'B', { nope: 1 }] });
    expect(out).toEqual([{ name: 'A', scope: 'account', sites: ['api.x.com'] }, { name: 'B', sites: [] }]);
    expect(JSON.stringify(out)).not.toContain('sk-LEAK');
    expect(parseSecretList([{ name: 'C' }])).toEqual([{ name: 'C', sites: [] }]);
    expect(parseSecretList(null)).toEqual([]);
  });
});

describe('VaultView', () => {
  const ws = { id: 'w1', name: 'shop', localPath: '/p' } as WorkspaceRecord;

  function setup() {
    const vault = {
      list: vi.fn().mockResolvedValue([{ name: 'STRIPE_KEY', scope: 'workspace', sites: ['api.stripe.com'] }]),
      set: vi.fn().mockResolvedValue({ ok: true }),
      delete: vi.fn().mockResolvedValue({ ok: true }),
    };
    (window as unknown as { koderApi: unknown }).koderApi = { vault };
    render(<I18nProvider initialLocale="en"><VaultView workspace={ws} /></I18nProvider>);
    return vault;
  }

  it('lists names masked, never a value', async () => {
    setup();
    const row = await screen.findByTestId('secret-STRIPE_KEY');
    expect(row.textContent).toContain('••••');
    expect(row.textContent).toContain('api.stripe.com');
  });

  it('saves a secret, then clears the value from the screen', async () => {
    const vault = setup();
    fireEvent.click(await screen.findByTestId('vault-add-btn'));
    const save = screen.getByTestId('vault-save-btn') as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.change(screen.getByTestId('vault-name'), { target: { value: 'NEW_KEY' } });
    fireEvent.change(screen.getByTestId('vault-value'), { target: { value: 'sk-secret-123' } });
    expect((screen.getByTestId('vault-value') as HTMLInputElement).type).toBe('password');
    fireEvent.click(save);
    await waitFor(() => expect(vault.set).toHaveBeenCalledWith({ workspaceName: 'shop', name: 'NEW_KEY', value: 'sk-secret-123' }));
    await waitFor(() => expect(screen.queryByTestId('vault-value')).toBeNull());
    expect(document.body.innerHTML).not.toContain('sk-secret-123');
  });

  it('rejects names that are not environment-variable shaped', async () => {
    setup();
    fireEvent.click(await screen.findByTestId('vault-add-btn'));
    fireEvent.change(screen.getByTestId('vault-name'), { target: { value: '1-bad name' } });
    fireEvent.change(screen.getByTestId('vault-value'), { target: { value: 'x' } });
    expect((screen.getByTestId('vault-save-btn') as HTMLButtonElement).disabled).toBe(true);
  });

  it('asks before deleting and can switch to account scope', async () => {
    const vault = setup();
    fireEvent.click(await screen.findByTestId('secret-remove-STRIPE_KEY'));
    expect(vault.delete).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByTestId('vault-remove-confirm'));
    await waitFor(() => expect(vault.delete).toHaveBeenCalledWith({ workspaceName: 'shop', name: 'STRIPE_KEY' }));
    fireEvent.click(screen.getByTestId('vault-scope-account'));
    await waitFor(() => expect(vault.list).toHaveBeenLastCalledWith(null));
  });
});
