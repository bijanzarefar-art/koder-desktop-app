import { useCallback, useEffect, useState } from 'react';
import { Copy, Loader2, RefreshCw, Trash2, UserPlus } from 'lucide-react';
import type { TeamInviteResult, TeamRole, TeamSnapshot } from '@shared/types';
import { useI18n } from '@renderer/i18n/I18nContext';
import { Badge } from '@renderer/components/ui/badge';
import { Button } from '@renderer/components/ui/button';
import { Input } from '@renderer/components/ui/input';
import { Dialog, DialogContent } from '@renderer/components/ui/primitives';

const ROLES: TeamRole[] = ['viewer', 'editor', 'admin'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function TeamView() {
  const { t } = useI18n();
  const [team, setTeam] = useState<TeamSnapshot>({ members: [], invites: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<TeamRole>('editor');
  const [projects, setProjects] = useState('');
  const [send, setSend] = useState(true);
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState<TeamInviteResult | null>(null);
  const [removing, setRemoving] = useState<{ id: string; email: string } | null>(null);

  const refresh = useCallback(async () => {
    if (!window.koderApi) return;
    setLoading(true);
    try {
      setTeam(await window.koderApi.team.get());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const guard = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      setError(null);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
    }
  };

  const closeInvite = () => {
    setInviting(false);
    setEmail('');
    setProjects('');
    setRole('editor');
    setSend(true);
    setIssued(null);
  };

  const invite = async () => {
    if (!window.koderApi) return;
    setBusy(true);
    try {
      const list = projects.split(',').map((p) => p.trim()).filter(Boolean);
      const res = await window.koderApi.team.invite({ email, role, ...(list.length ? { workspaces: list } : {}), send });
      setIssued(res);
      setError(null);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
      setInviting(false);
    } finally {
      setBusy(false);
    }
  };

  const pending = team.invites.filter((i) => i.status === 'pending');

  return (
    <div className="space-y-4 text-start" data-testid="team-view">
      <div className="flex items-center gap-2">
        <h3 className="text-sm font-semibold">{t.team.members}</h3>
        <div className="ms-auto flex gap-1.5">
          <Button type="button" size="icon" variant="ghost" aria-label={t.common.refresh} onClick={() => void refresh()}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          </Button>
          <Button type="button" size="sm" data-testid="team-invite-btn" onClick={() => setInviting(true)}>
            <UserPlus className="h-3.5 w-3.5" />
            <span>{t.team.invite}</span>
          </Button>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-700 dark:text-red-300">{error}</p>
      )}

      <ul className="divide-y divide-border rounded-xl border border-border bg-card">
        {team.members.length === 0 && !loading && <li className="p-3 text-xs text-muted-foreground">{t.team.none}</li>}
        {team.members.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center gap-2 px-3 py-2" data-testid={`member-${m.email}`}>
            <bdi dir="ltr" className="text-xs font-medium">{m.email}</bdi>
            <span className="text-[11px] text-muted-foreground">
              {m.workspaces === null ? t.team.allProjects : m.workspaces.join(', ')}
            </span>
            <div className="ms-auto flex items-center gap-1.5">
              {m.role === 'owner' ? (
                <Badge variant="success">{t.team.owner}</Badge>
              ) : (
                <>
                  <select
                    aria-label={t.team.role}
                    data-testid={`role-${m.email}`}
                    value={m.role}
                    onChange={(e) => void guard(() => window.koderApi!.team.setRole({ id: m.id, role: e.target.value as TeamRole }))}
                    className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                  >
                    {ROLES.map((r) => <option key={r} value={r}>{t.team.roles[r]}</option>)}
                  </select>
                  <Button type="button" size="icon" variant="ghost" aria-label={t.team.remove} data-testid={`remove-${m.email}`} onClick={() => setRemoving({ id: m.id, email: m.email })}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>

      {pending.length > 0 && (
        <>
          <h3 className="text-sm font-semibold">{t.team.pending}</h3>
          <ul className="divide-y divide-border rounded-xl border border-border bg-card">
            {pending.map((i) => (
              <li key={i.id} className="flex items-center gap-2 px-3 py-2" data-testid={`invite-${i.id}`}>
                <bdi dir="ltr" className="text-xs">{i.email ?? t.team.anyoneWithLink}</bdi>
                <Badge variant="outline">{i.role}</Badge>
                <Button type="button" size="sm" variant="outline" className="ms-auto" data-testid={`revoke-${i.id}`} onClick={() => void guard(() => window.koderApi!.team.revokeInvite(i.id))}>
                  {t.team.revoke}
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="text-[11px] text-muted-foreground">{t.team.note}</p>

      <Dialog open={inviting} onOpenChange={(o) => !o && closeInvite()}>
        <DialogContent title={t.team.invite}>
          {issued ? (
            <div className="space-y-2" data-testid="invite-issued">
              <p className="text-sm text-start">{issued.sent ? t.team.sentMail : t.team.notSent}</p>
              {issued.sendError && <p className="text-xs text-amber-700 dark:text-amber-300">{issued.sendError}</p>}
              {issued.link && (
                <div className="flex items-center gap-2">
                  <Input dir="ltr" readOnly value={issued.link} data-testid="invite-link" onFocus={(e) => e.currentTarget.select()} />
                  <Button type="button" size="icon" variant="outline" aria-label={t.team.copy} onClick={() => void navigator.clipboard?.writeText(issued.link)}>
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
              )}
              <p className="text-[11px] text-muted-foreground">{t.team.linkOnce}</p>
              <div className="flex justify-end"><Button type="button" onClick={closeInvite}>{t.team.done}</Button></div>
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <Input dir="ltr" type="email" data-testid="invite-email" placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value.trim())} />
                <select aria-label={t.team.role} data-testid="invite-role" value={role} onChange={(e) => setRole(e.target.value as TeamRole)} className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm">
                  {ROLES.map((r) => <option key={r} value={r}>{t.team.roles[r]} — {t.team.roleHelp[r]}</option>)}
                </select>
                <Input dir="ltr" data-testid="invite-projects" placeholder={t.team.projectsPlaceholder} value={projects} onChange={(e) => setProjects(e.target.value)} />
                <label className="flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={send} onChange={(e) => setSend(e.target.checked)} />
                  <span>{t.team.sendMail}</span>
                </label>
              </div>
              <div className="mt-4 flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={closeInvite}>{t.common.cancel}</Button>
                <Button type="button" data-testid="invite-send-btn" disabled={!EMAIL_RE.test(email) || busy} onClick={() => void invite()}>
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{t.team.invite}</span>
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={removing !== null} onOpenChange={(o) => !o && setRemoving(null)}>
        <DialogContent title={t.team.removeTitle}>
          <p className="mb-4 text-sm text-muted-foreground text-start">
            <bdi dir="ltr">{removing?.email}</bdi> — {t.team.removeBody}
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setRemoving(null)}>{t.common.cancel}</Button>
            <Button type="button" variant="destructive" data-testid="remove-confirm" onClick={() => { const id = removing?.id; setRemoving(null); if (id) void guard(() => window.koderApi!.team.remove(id)); }}>
              {t.team.remove}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
