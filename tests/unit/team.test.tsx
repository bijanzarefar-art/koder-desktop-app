// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseTeamInvites, parseTeamMembers } from '../../src/main/cloud/openapi-client';
import { TeamView } from '../../src/renderer/src/features/team/TeamView';
import { I18nProvider } from '../../src/renderer/src/i18n/I18nContext';

afterEach(cleanup);

describe('team parsing', () => {
  it('reads members and marks the owner, ignoring unknown roles and bad rows', () => {
    const out = parseTeamMembers({ members: [
      { id: 'u1', email: 'a@x.com', role: 'admin', owner: true, projects: null },
      { id: 'u2', email: 'b@x.com', role: 'editor', projects: ['shop'] },
      { id: 'u3', email: 'c@x.com', role: 'weird' },
      { id: 'u4', email: 'd@x.com', role: 'editor', projects: ['legacy'] },
      { email: 'no-id@x.com' },
    ] });
    expect(out.map((m) => [m.email, m.role, m.projects])).toEqual([
      ['a@x.com', 'owner', null],
      ['b@x.com', 'editor', ['shop']],
      ['c@x.com', 'viewer', null],
      ['d@x.com', 'editor', ['legacy']],
    ]);
  });

  it('keeps invites without any link or token', () => {
    const out = parseTeamInvites({ invites: [{ id: 'i1', email: null, role: 'viewer', status: 'pending', path: '/join/SECRET', token: 'SECRET' }] });
    expect(out).toEqual([{ id: 'i1', email: null, role: 'viewer', projects: null, status: 'pending' }]);
    expect(JSON.stringify(out)).not.toContain('SECRET');
  });
});

describe('TeamView', () => {
  function setup() {
    const team = {
      get: vi.fn().mockResolvedValue({
        members: [
          { id: 'u1', email: 'owner@x.com', role: 'owner', projects: null },
          { id: 'u2', email: 'ed@x.com', role: 'editor', projects: ['shop'] },
        ],
        invites: [{ id: 'i1', email: 'new@x.com', role: 'viewer', projects: null, status: 'pending' }, { id: 'i2', email: 'old@x.com', role: 'viewer', projects: null, status: 'revoked' }],
      }),
      invite: vi.fn().mockResolvedValue({ id: 'i3', link: 'https://x/join/abc', sent: true }),
      revokeInvite: vi.fn().mockResolvedValue({ ok: true }),
      setRole: vi.fn().mockResolvedValue({ ok: true }),
      remove: vi.fn().mockResolvedValue({ ok: true }),
    };
    (window as unknown as { koderApi: unknown }).koderApi = { team };
    render(<I18nProvider initialLocale="en"><TeamView /></I18nProvider>);
    return team;
  }

  it('shows members, no controls on the owner, only pending invites', async () => {
    setup();
    await screen.findByTestId('member-ed@x.com');
    expect(screen.queryByTestId('role-owner@x.com')).toBeNull();
    expect(screen.queryByTestId('remove-owner@x.com')).toBeNull();
    expect(screen.getByTestId('invite-i1')).toBeTruthy();
    expect(screen.queryByTestId('invite-i2')).toBeNull();
  });

  it('changes a role, revokes an invite, and asks before removing', async () => {
    const team = setup();
    fireEvent.change(await screen.findByTestId('role-ed@x.com'), { target: { value: 'admin' } });
    await waitFor(() => expect(team.setRole).toHaveBeenCalledWith({ id: 'u2', role: 'admin' }));
    fireEvent.click(screen.getByTestId('revoke-i1'));
    await waitFor(() => expect(team.revokeInvite).toHaveBeenCalledWith('i1'));
    fireEvent.click(screen.getByTestId('remove-ed@x.com'));
    expect(team.remove).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByTestId('remove-confirm'));
    await waitFor(() => expect(team.remove).toHaveBeenCalledWith('u2'));
  });

  it('invites with a valid email only, and shows the one-time link', async () => {
    const team = setup();
    fireEvent.click(await screen.findByTestId('team-invite-btn'));
    const send = screen.getByTestId('invite-send-btn') as HTMLButtonElement;
    fireEvent.change(screen.getByTestId('invite-email'), { target: { value: 'not-an-email' } });
    expect(send.disabled).toBe(true);
    fireEvent.change(screen.getByTestId('invite-email'), { target: { value: 'p@x.com' } });
    fireEvent.change(screen.getByTestId('invite-projects'), { target: { value: 'shop, blog' } });
    fireEvent.click(send);
    await waitFor(() => expect(team.invite).toHaveBeenCalledWith({ email: 'p@x.com', role: 'editor', projects: ['shop', 'blog'], send: true }));
    expect(((await screen.findByTestId('invite-link')) as HTMLInputElement).value).toBe('https://x/join/abc');
  });
});
