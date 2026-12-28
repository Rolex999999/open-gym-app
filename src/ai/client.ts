import { tidyAnswer } from '@/chat/chatPrompt';

import type { Adapter, AiRequest } from './adapter';
import { claude } from './claude';
import { AiError } from './errors';
import { FOOD_SCHEMA, promptFor, readScan, type Scan } from './foodSchema';
import { gemini } from './gemini';
import { asObject } from './json';
import { openai, openrouter } from './openai';
import type { ProviderId } from './providers';

const TIMEOUT_MS = 90_000;
/** Thinking counts too, so this is far more than an answer needs. */
const ANSWER_TOKENS = 16_000;
const TEST_TOKENS = 16;

const ADAPTERS: Record<ProviderId, Adapter> = { openai, claude, gemini, openrouter };

type Access = { provider: ProviderId; key: string; model: string; signal: AbortSignal };

/**
 * Sends exactly one request, because each one costs the person money. Never logs, and never passes
 * on the original error or reply, because they can contain the key.
 */
async function send(adapter: Adapter, ask: AiRequest, signal: AbortSignal): Promise<unknown> {
  if (signal.aborted) throw new AiError('cancelled');
  const { url, headers, body } = adapter.request(ask);
  const controller = new AbortController();
  const stop = () => controller.abort();
  let late = false;
  const timer = setTimeout(() => {
    late = true;
    stop();
  }, TIMEOUT_MS);
  signal.addEventListener('abort', stop);
  let status: number;
  let text: string;
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: controller.signal,
      // The key and the photo must never be passed on to another address.
      redirect: 'manual',
    });
    status = response.status;
    text = await response.text();
  } catch {
    throw new AiError(signal.aborted ? 'cancelled' : late ? 'slow' : 'offline');
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', stop);
  }
  if (signal.aborted) throw new AiError('cancelled');

  let reply: unknown;
  try {
    reply = JSON.parse(text);
  } catch {
    // Not JSON, such as the sign-in page of a public Wi-Fi network.
  }
  if (status !== 200) throw new AiError(adapter.readError(status, reply));
  if (typeof reply !== 'object' || reply === null) throw new AiError('failed');
  const { error } = asObject(reply);
  if (error) {
    // Some companies answer 200 and put the real status inside.
    throw new AiError(adapter.readError(Number(asObject(error).code), reply));
  }
  return reply;
}

/** Sends the photo, the note and the fixed instructions to the chosen company. */
export async function scanFood({
  provider,
  key,
  model,
  jpeg,
  note,
  signal,
}: Access & { jpeg: string; note: string }): Promise<Scan> {
  const adapter = ADAPTERS[provider];
  const prompt = promptFor(note);
  const ask = { key, model, prompt, jpeg, schema: FOOD_SCHEMA, maxTokens: ANSWER_TOKENS };
  return readScan(adapter.readText(await send(adapter, ask, signal)));
}

/** Sends one prepared text and gives the answer as plain text. */
export async function askChat({
  provider,
  key,
  model,
  prompt,
  signal,
}: Access & { prompt: string }): Promise<string> {
  const adapter = ADAPTERS[provider];
  const ask = { key, model, prompt, maxTokens: ANSWER_TOKENS };
  const answer = tidyAnswer(adapter.readText(await send(adapter, ask, signal)));
  if (!/[\p{L}\p{N}]/u.test(answer)) throw new AiError('unusable');
  return answer;
}

/** Resolves when the company accepts the key and the model. What it answers does not matter. */
export async function testKey({ provider, key, model, signal }: Access): Promise<void> {
  const ask = { key, model, prompt: 'Answer with OK.', maxTokens: TEST_TOKENS };
  await send(ADAPTERS[provider], ask, signal);
}
