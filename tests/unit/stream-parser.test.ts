import { describe, expect, it } from 'vitest';
import { parseStreamLine, StreamJsonParser } from '../../src/main/koder/stream-parser';

describe('stream-json NDJSON parser', () => {
  it('parses chunked UTF-8 lines across boundaries including Persian text', () => {
    const parser = new StreamJsonParser();
    const line1 = JSON.stringify({
      type: 'system',
      subtype: 'init',
      schema: 1,
      session_id: 'ctx_1',
      where: 'local',
    });
    const line2 = JSON.stringify({
      type: 'message',
      agent: 'coder',
      text: 'سلام دنیا! فایل `src/index.ts` بررسی شد.',
    });
    const line3 = JSON.stringify({
      type: 'result',
      schema: 1,
      status: 'completed',
      is_error: false,
      result: 'تمام شد',
      cost_usd: 0.012,
    });

    const combined = Buffer.from(`${line1}\n${line2}\n${line3}\n`, 'utf8');
    const partA = combined.subarray(0, 25);
    const partB = combined.subarray(25, 95);
    const partC = combined.subarray(95);

    const events = [
      ...parser.push(partA),
      ...parser.push(partB),
      ...parser.push(partC),
      ...parser.flush(),
    ];

    expect(events).toHaveLength(3);
    expect(events[0].type).toBe('system');
    expect(events[1]).toMatchObject({
      type: 'message',
      text: 'سلام دنیا! فایل `src/index.ts` بررسی شد.',
    });
    expect(events[2]).toMatchObject({ type: 'result', status: 'completed', cost_usd: 0.012 });
  });

  it('ignores malformed lines or non-schema objects gracefully', () => {
    expect(parseStreamLine('')).toBeNull();
    expect(parseStreamLine('not json')).toBeNull();
    expect(parseStreamLine('{"type":"unknown_type"}')).toBeNull();
    expect(
      parseStreamLine('{"type":"tool_call","agent":"coder","tool":"Edit","call":"c1"}'),
    ).toMatchObject({ type: 'tool_call', tool: 'Edit' });
  });
});
