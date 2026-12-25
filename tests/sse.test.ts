import { describe, expect, it } from 'vitest';
import { parseSSE, safeJsonParse } from '@/lib/ai/sse';

function streamFrom(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
}

async function collect(stream: ReadableStream<Uint8Array>): Promise<string[]> {
  const out: string[] = [];
  for await (const payload of parseSSE(stream)) out.push(payload);
  return out;
}

describe('parseSSE', () => {
  it('splits events on a blank line', async () => {
    const payloads = await collect(streamFrom(['data: {"a":1}\n\n', 'data: {"a":2}\n\n']));
    expect(payloads).toEqual(['{"a":1}', '{"a":2}']);
  });

  it('handles an event split across chunks', async () => {
    const payloads = await collect(streamFrom(['data: {"te', 'xt":"hi"}\n', '\n']));
    expect(payloads).toEqual(['{"text":"hi"}']);
  });

  it('ignores comments and event names', async () => {
    const payloads = await collect(streamFrom(['event: ping\n: keep-alive\n\ndata: x\n\n']));
    expect(payloads).toEqual(['x']);
  });

  it('joins multiple data lines', async () => {
    const payloads = await collect(streamFrom(['data: line1\ndata: line2\n\n']));
    expect(payloads).toEqual(['line1\nline2']);
  });

  it('emits a trailing event without a final blank line', async () => {
    const payloads = await collect(streamFrom(['data: tail']));
    expect(payloads).toEqual(['tail']);
  });

  it('handles CRLF line endings', async () => {
    const payloads = await collect(streamFrom(['data: a\r\n\r\ndata: b\r\n\r\n']));
    expect(payloads).toEqual(['a', 'b']);
  });
});

describe('safeJsonParse', () => {
  it('returns null for malformed JSON', () => {
    expect(safeJsonParse('{oops')).toBeNull();
  });

  it('parses valid JSON', () => {
    expect(safeJsonParse('{"ok":true}')).toEqual({ ok: true });
  });
});
