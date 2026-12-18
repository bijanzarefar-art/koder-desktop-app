import { z } from 'zod';
import type { KoderStreamEvent } from '../../shared/types';

const SystemEventSchema = z.object({
  type: z.literal('system'),
  subtype: z.string(),
  schema: z.number().optional(),
  session_id: z.string().optional(),
  project: z.string().optional(),
  agent: z.string().optional(),
  folder: z.string().optional(),
  where: z.enum(['local', 'cloud']).optional(),
  version: z.string().optional(),
});

const MessageEventSchema = z.object({
  type: z.literal('message'),
  agent: z.string().default('coder'),
  subagent: z.boolean().optional(),
  t: z.string().optional(),
  text: z.string(),
});

const ToolCallEventSchema = z.object({
  type: z.literal('tool_call'),
  agent: z.string().default('coder'),
  subagent: z.boolean().optional(),
  t: z.string().optional(),
  call: z.string().optional(),
  tool: z.string(),
  input: z.unknown().optional(),
});

const ToolResultEventSchema = z.object({
  type: z.literal('tool_result'),
  agent: z.string().default('coder'),
  subagent: z.boolean().optional(),
  t: z.string().optional(),
  call: z.string().optional(),
  tool: z.string(),
  ms: z.number().default(0),
  error: z.boolean().optional(),
  output: z.unknown().optional(),
});

const ErrorEventSchema = z.object({
  type: z.literal('error'),
  agent: z.string().optional(),
  t: z.string().optional(),
  text: z.string(),
});

const ResultEventSchema = z.object({
  type: z.literal('result'),
  schema: z.number().optional(),
  status: z.enum(['completed', 'failed', 'cancelled']),
  is_error: z.boolean(),
  result: z.string().default(''),
  session_id: z.string().optional(),
  run_id: z.string().optional(),
  cost_usd: z.number().optional(),
  applied: z.boolean().optional(),
  where: z.enum(['local', 'cloud']).optional(),
  error: z.string().optional(),
});

const StreamEventSchema = z.discriminatedUnion('type', [
  SystemEventSchema,
  MessageEventSchema,
  ToolCallEventSchema,
  ToolResultEventSchema,
  ErrorEventSchema,
  ResultEventSchema,
]);

export function parseStreamLine(line: string): KoderStreamEvent | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(trimmed);
  } catch {
    return null;
  }

  const res = StreamEventSchema.safeParse(parsedJson);
  if (!res.success) {
    return null;
  }
  return res.data as KoderStreamEvent;
}

export class StreamJsonParser {
  private buffer = '';

  push(chunk: Buffer | string): KoderStreamEvent[] {
    const text = typeof chunk === 'string' ? chunk : chunk.toString('utf8');
    this.buffer += text;
    const events: KoderStreamEvent[] = [];

    let newlineIdx = this.buffer.indexOf('\n');
    while (newlineIdx !== -1) {
      const line = this.buffer.slice(0, newlineIdx);
      this.buffer = this.buffer.slice(newlineIdx + 1);
      const ev = parseStreamLine(line);
      if (ev) {
        events.push(ev);
      }
      newlineIdx = this.buffer.indexOf('\n');
    }
    return events;
  }

  flush(): KoderStreamEvent[] {
    if (!this.buffer.trim()) {
      this.buffer = '';
      return [];
    }
    const ev = parseStreamLine(this.buffer);
    this.buffer = '';
    return ev ? [ev] : [];
  }
}
