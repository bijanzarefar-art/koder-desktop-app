import type { RendererStreamPacket, ToolEventRecord } from '@shared/types';
import { toolInputPreview, toolOutputPreview } from '@shared/tool-preview';

/** What the chat shows while a turn is running. */
export interface LiveStreamState {
  streaming: boolean;
  liveText: string;
  liveTools: ToolEventRecord[];
}

export type LiveBySession = Record<string, LiveStreamState>;

export const EMPTY_LIVE: LiveStreamState = { streaming: false, liveText: '', liveTools: [] };

/** One streamed event of koder's turn, folded into the live state of its session. Pure: no React, no clock but `now`. */
export function applyStreamEvent(
  prev: LiveBySession,
  packet: RendererStreamPacket,
  now: () => number = Date.now,
): LiveBySession {
  const { sessionId, event } = packet;
  const current = prev[sessionId] ?? { streaming: true, liveText: '', liveTools: [] };
  if (event.type === 'message') {
    return {
      ...prev,
      [sessionId]: {
        ...current,
        streaming: true,
        liveText: current.liveText ? `${current.liveText}\n\n${event.text}` : event.text,
      },
    };
  }
  if (event.type === 'tool_call') {
    const nextTool: ToolEventRecord = {
      id: event.call ?? `${event.tool}-${now()}`,
      callId: event.call,
      tool: event.tool,
      agent: event.agent,
      subagent: event.subagent,
      status: 'running',
      timestamp: event.t ?? new Date(now()).toISOString(),
      inputPreview: toolInputPreview(event.input),
    };
    return { ...prev, [sessionId]: { ...current, streaming: true, liveTools: [...current.liveTools, nextTool] } };
  }
  if (event.type === 'tool_result') {
    const outputPreview = toolOutputPreview(event.output);
    const liveTools = current.liveTools.map((tool) =>
      (event.call && tool.callId === event.call) || (tool.tool === event.tool && tool.status === 'running')
        ? {
            ...tool,
            status: (event.error ? 'error' : 'completed') as ToolEventRecord['status'],
            ms: event.ms,
            ...(outputPreview !== undefined ? { outputPreview } : {}),
          }
        : tool,
    );
    return { ...prev, [sessionId]: { ...current, streaming: true, liveTools } };
  }
  if (event.type === 'result') {
    return { ...prev, [sessionId]: { ...EMPTY_LIVE } };
  }
  return prev;
}
