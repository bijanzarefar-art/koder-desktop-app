import { useCallback, useEffect, useState } from 'react';
import { FileEdit, FolderInput, ShieldAlert, ShieldCheck, Sparkles, Upload } from 'lucide-react';
import type { SkillImportDryRunResult, SkillSummary } from '@shared/types';
import { useI18n } from '@renderer/i18n/I18nContext';
import { Badge } from '@renderer/components/ui/badge';
import { BdiToken } from '@renderer/components/ui/bidi';
import { Button } from '@renderer/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@renderer/components/ui/card';
import { Input, Textarea } from '@renderer/components/ui/input';
import { Dialog, DialogContent } from '@renderer/components/ui/primitives';

interface SkillsViewProps {
  workspaceId: string | null;
}

export function SkillsView({ workspaceId }: SkillsViewProps) {
  const { t } = useI18n();
  const [skills, setSkills] = useState<SkillSummary[]>([]);
  const [importSource, setImportSource] = useState('');
  const [dryRun, setDryRun] = useState<SkillImportDryRunResult | null>(null);
  const [importResult, setImportResult] = useState<string | null>(null);
  const [editingSkill, setEditingSkill] = useState<{ name: string; content: string } | null>(null);

  const loadSkills = useCallback(async () => {
    if (!window.koderApi) return;
    const list = await window.koderApi.skills.list(workspaceId);
    setSkills(list);
  }, [workspaceId]);

  useEffect(() => {
    void loadSkills();
  }, [loadSkills]);

  const handlePickArchive = async () => {
    if (!window.koderApi) return;
    const picked = await window.koderApi.skills.pickArchive();
    if (picked) {
      setImportSource(picked);
      setDryRun(null);
    }
  };

  const handleDryRun = async () => {
    if (!window.koderApi || !importSource.trim()) return;
    setImportResult(null);
    const res = await window.koderApi.skills.importDryRun({
      workspaceId,
      source: importSource.trim(),
    });
    setDryRun(res);
  };

  const handleInstall = async () => {
    if (!window.koderApi || !importSource.trim()) return;
    const res = await window.koderApi.skills.importApply({
      workspaceId,
      source: importSource.trim(),
      overwrite: true,
    });
    setImportResult(res.output);
    setDryRun(null);
    await loadSkills();
  };

  const handleSaveSkill = async () => {
    if (!window.koderApi || !workspaceId || !editingSkill) return;
    await window.koderApi.skills.saveLocal({
      workspaceId,
      name: editingSkill.name,
      content: editingSkill.content,
    });
    setEditingSkill(null);
    await loadSkills();
  };

  const localSkills = skills.filter((s) => s.scope === 'local');
  const cloudSkills = skills.filter((s) => s.scope === 'cloud');

  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <h2 className="text-lg font-semibold text-start">{t.skills.title}</h2>
          <p className="text-xs text-muted-foreground text-start">{t.moduleDescriptions.skills}</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Upload className="h-4 w-4 text-primary" />
              <span>{t.skills.importSkill}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-muted-foreground text-start">{t.skills.importHint}</p>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                dir="ltr"
                data-testid="skill-import-input"
                value={importSource}
                onChange={(e) => setImportSource(e.target.value)}
                placeholder="/path/to/my.skill | claude:skill-name | codex:skill-name"
                className="min-w-64 flex-1"
              />
              <Button type="button" size="sm" variant="outline" onClick={() => void handlePickArchive()}>
                <FolderInput className="h-3.5 w-3.5" />
                <span>.skill / .zip</span>
              </Button>
              <Button
                type="button"
                size="sm"
                data-testid="skill-dry-run-btn"
                disabled={!importSource.trim()}
                onClick={() => void handleDryRun()}
              >
                {t.skills.dryRunButton}
              </Button>
            </div>

            {dryRun && (
              <div
                data-testid="skill-dry-run-results"
                className="space-y-3 rounded-lg border border-border bg-muted/40 p-3 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold">
                    {t.skills.findingsTitle}: <BdiToken>{dryRun.name}</BdiToken>
                  </span>
                  <Badge variant={dryRun.installable ? 'success' : 'destructive'}>
                    {dryRun.installable ? (
                      <ShieldCheck className="h-3.5 w-3.5" />
                    ) : (
                      <ShieldAlert className="h-3.5 w-3.5" />
                    )}
                    <span>{dryRun.installable ? 'Installable' : 'Blocked'}</span>
                  </Badge>
                </div>

                <div className="space-y-1.5">
                  {dryRun.findings.map((f, idx) => (
                    <div key={idx} className="flex items-start justify-between gap-2 rounded bg-card p-2">
                      <div className="space-y-0.5">
                        <BdiToken>{f.rule}</BdiToken>
                        <span className="ms-2 text-foreground">{f.message}</span>
                      </div>
                      <Badge
                        variant={
                          f.level === 'block'
                            ? 'destructive'
                            : f.level === 'confirm'
                              ? 'warning'
                              : 'outline'
                        }
                      >
                        {f.level}
                      </Badge>
                    </div>
                  ))}
                </div>

                {dryRun.installable && (
                  <div className="flex justify-end">
                    <Button type="button" size="sm" onClick={() => void handleInstall()}>
                      {t.skills.installButton}
                    </Button>
                  </div>
                )}
              </div>
            )}

            {importResult && (
              <div className="rounded border border-emerald-500/30 bg-emerald-500/10 p-2 text-xs">
                <BdiToken>{importResult}</BdiToken>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-primary" />
                  <span>{t.skills.localSkills}</span>
                </span>
                {workspaceId && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setEditingSkill({
                        name: 'new-skill',
                        content: '---\nname: new-skill\ndescription: Custom local skill\n---\n\n# Instructions\n',
                      })
                    }
                  >
                    + SKILL.md
                  </Button>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {localSkills.length === 0 ? (
                <p className="text-xs text-muted-foreground">{t.skills.noSkills}</p>
              ) : (
                localSkills.map((sk) => (
                  <div
                    key={sk.path}
                    className="flex items-center justify-between rounded-lg border border-border p-2.5 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <BdiToken>{sk.name}</BdiToken>
                      <p className="truncate text-muted-foreground">{sk.description}</p>
                    </div>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() => setEditingSkill({ name: sk.name, content: sk.content })}
                    >
                      <FileEdit className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t.skills.cloudLibrary}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {cloudSkills.length === 0 ? (
                <p className="text-xs text-muted-foreground">{t.skills.noSkills}</p>
              ) : (
                cloudSkills.map((sk) => (
                  <div
                    key={sk.path}
                    className="flex items-center justify-between rounded-lg border border-border p-2.5 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <BdiToken>{sk.name}</BdiToken>
                      <p className="truncate text-muted-foreground">{sk.description}</p>
                    </div>
                    <Badge variant="outline">cloud</Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog open={editingSkill !== null} onOpenChange={(o) => !o && setEditingSkill(null)}>
        <DialogContent title={t.skills.editSkill}>
          {editingSkill && (
            <div className="space-y-3">
              <Input
                dir="ltr"
                value={editingSkill.name}
                onChange={(e) => setEditingSkill({ ...editingSkill, name: e.target.value })}
              />
              <Textarea
                dir="ltr"
                rows={10}
                value={editingSkill.content}
                onChange={(e) => setEditingSkill({ ...editingSkill, content: e.target.value })}
                className="font-mono text-xs"
              />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setEditingSkill(null)}>
                  {t.common.cancel}
                </Button>
                <Button type="button" onClick={() => void handleSaveSkill()}>
                  {t.common.save}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
