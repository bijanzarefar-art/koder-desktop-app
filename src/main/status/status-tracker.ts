import type {
  KoderStreamEvent,
  PendingDiffBundle,
  RendererStreamPacket,
  StatusNotice,
  StatusSessionState,
  StatusSnapshot,
} from '../../shared/types';

interface Entry {
  state: StatusSessionState;
  msg: string;
  costUsd: number;
}

/**
 * Keeps one live picture of every chat: running, waiting for an approval, or idle,
 * with the cost so far. Pure logic: the caller sends the snapshot and shows notices.
 */
export class StatusTracker {
  private readonly sessions = new Map<string, Entry>();
  private budgetUsd: number | null = null;

  constructor(
    private readonly emit: (snapshot: StatusSnapshot) => void,
    private readonly notify: (notice: StatusNotice) => void,
  ) {}

  setBudgetUsd(budget: number | null): void {
    this.budgetUsd = budget && budget > 0 ? budget : null;
    this.publish();
  }

  onStream(packet: RendererStreamPacket): void {
    const entry = this.entry(packet.sessionId);
    const ev: KoderStreamEvent = packet.event;
    if (ev.type === 'system' || ev.type === 'message' || ev.type === 'tool_call') {
      if (entry.state !== 'waiting') entry.state = 'running';
      if (ev.type === 'message') entry.msg = ev.text.slice(0, 120);
      if (ev.type === 'tool_call') entry.msg = ev.tool;
    } else if (ev.type === 'error') {
      entry.msg = ev.text.slice(0, 120);
    } else if (ev.type === 'result') {
      if (typeof ev.cost_usd === 'number') entry.costUsd += ev.cost_usd;
      const wasWaiting = entry.state === 'waiting';
      entry.state = wasWaiting ? 'waiting' : 'idle';
      entry.msg = ev.result.slice(0, 120);
      if (ev.status === 'failed' || ev.is_error) {
        this.notify({ kind: 'failed', sessionId: packet.sessionId, text: ev.error ?? ev.result });
      } else if (ev.status === 'completed') {
        this.notify({ kind: 'completed', sessionId: packet.sessionId, text: ev.result });
      }
    }
    this.publish();
  }

  onDiffReady(bundle: PendingDiffBundle): void {
    this.entry(bundle.sessionId).state = 'waiting';
    this.notify({
      kind: 'approval',
      sessionId: bundle.sessionId,
      text: `${bundle.files.length}`,
    });
    this.publish();
  }

  onDiffResolved(sessionId: string): void {
    const e = this.sessions.get(sessionId);
    if (e && e.state === 'waiting') e.state = 'idle';
    this.publish();
  }

  forget(sessionId: string): void {
    this.sessions.delete(sessionId);
    this.publish();
  }

  snapshot(): StatusSnapshot {
    let running = 0;
    let waiting = 0;
    let costUsd = 0;
    const sessions: StatusSnapshot['sessions'] = [];
    for (const [sessionId, e] of this.sessions) {
      if (e.state === 'running') running += 1;
      if (e.state === 'waiting') waiting += 1;
      costUsd += e.costUsd;
      sessions.push({ sessionId, state: e.state, msg: e.msg, costUsd: e.costUsd });
    }
    const budgetUsd = this.budgetUsd;
    return {
      total: this.sessions.size,
      running,
      waiting,
      costUsd,
      budgetUsd,
      budgetLevel:
        budgetUsd === null ? 'none' : costUsd >= budgetUsd ? 'over' : costUsd >= budgetUsd * 0.8 ? 'near' : 'ok',
      sessions,
    };
  }

  private entry(id: string): Entry {
    let e = this.sessions.get(id);
    if (!e) {
      e = { state: 'idle', msg: '', costUsd: 0 };
      this.sessions.set(id, e);
    }
    return e;
  }

  private publish(): void {
    this.emit(this.snapshot());
  }
}
