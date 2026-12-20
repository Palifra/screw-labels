import type { IncomingMessage } from 'node:http';
import type { Message, MessageKey } from '../core/i18n.ts';

const MAX_BODY = 2_000_000;

/** An error with a message for the user. */
export class HttpError extends Error {
  readonly status: number;
  readonly text: Message;
  constructor(status: number, key: MessageKey, params?: Message['params']) {
    super(key);
    this.status = status;
    this.text = params ? { key, params } : { key };
  }
}

export async function readJson(req: IncomingMessage): Promise<unknown> {
  if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) throw new HttpError(415, 'error.request');
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    // The rest is read and thrown away, so that the client gets the answer.
    if (size <= MAX_BODY) chunks.push(chunk);
  }
  if (size > MAX_BODY) throw new HttpError(413, 'error.request');
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'error.request');
  }
}
