import { FileDiff } from 'lucide-react';
import type { PendingDiffBundle } from '@shared/types';
import { useI18n } from '@renderer/i18n/I18nContext';
import { Badge } from '@renderer/components/ui/badge';
import { Button } from '@renderer/components/ui/button';
import { ChatView } from '../chat/ChatView';
import { DiffApprovalDrawer } from './DiffApprovalDrawer';

type ChatViewProps = Parameters<typeof ChatView>[0];

interface CodeViewProps extends Omit<ChatViewProps, 'mode'> {
  pendingDiff: PendingDiffBundle | null;
  diffDrawerOpen: boolean;
  onOpenDiffDrawer: () => void;
  onCloseDiffDrawer: () => void;
  onApproveDiff: (sessionId: string) => void;
  onRejectDiff: (sessionId: string) => void;
}

export function CodeView({
  pendingDiff,
  diffDrawerOpen,
  onOpenDiffDrawer,
  onCloseDiffDrawer,
  onApproveDiff,
  onRejectDiff,
  ...chatProps
}: CodeViewProps) {
  const { t } = useI18n();
  const changedCount = pendingDiff?.files.length ?? 0;

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-border bg-muted/35 px-4 py-1.5 text-xs">
        <span className="text-muted-foreground">{t.code.headerTitle}</span>
        <Button
          type="button"
          size="sm"
          variant={changedCount > 0 ? 'default' : 'outline'}
          data-testid="open-diff-drawer-btn"
          onClick={onOpenDiffDrawer}
        >
          <FileDiff className="h-3.5 w-3.5" />
          <span>{t.common.inspectDiff}</span>
          {changedCount > 0 && <Badge variant="secondary">{changedCount}</Badge>}
        </Button>
      </div>

      <ChatView mode="code" {...chatProps} />

      <DiffApprovalDrawer
        open={diffDrawerOpen}
        diffBundle={pendingDiff}
        onClose={onCloseDiffDrawer}
        onApprove={onApproveDiff}
        onReject={onRejectDiff}
      />
    </div>
  );
}
