import claudeReply from '@/test-support/aiReplies/claude.json';
import geminiReply from '@/test-support/aiReplies/gemini.json';
import openaiReply from '@/test-support/aiReplies/openai.json';

import { askChat, scanFood, testKey } from '../client';
import { AiError, type AiErrorReason } from '../errors';
import { FOOD_SCHEMA, promptFor } from '../foodSchema';
import { PROVIDER_IDS, type ProviderId } from '../providers';

const KEY = 'sk-SECRET';
const fetchMock = jest.fn();
const answer = (reply: unknown, status = 200) =>
  fetchMock.mockResolvedValue({ status, text: async () => JSON.stringify(reply) });
const access = (provider: ProviderId) => ({
  provider,
  key: KEY,
  model: 'some-model',
  signal: new AbortController().signal,
});
const scan = (provider: ProviderId) => scanFood({ ...access(provider), jpeg: 'PHOTO', note: '' });
const reasonOf = async (provider: ProviderId, reply: unknown, status = 200) => {
  answer(reply, status);
  const error: AiError = await scan(provider).then(
    () => Promise.reject(new Error('should have failed')),
    (e) => e,
  );
  expect(error).toBeInstanceOf(AiError);
  expect(`${error.message} ${error.stack} ${error.cause}`).not.toContain(KEY);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  return error.reason;
};
const sent = () => {
  const [url, options] = fetchMock.mock.calls[0];
  return { url, headers: options.headers, body: JSON.parse(options.body) };
};

/** The saved reply of each company, with another text or another ending. */
const replies: Record<ProviderId, (change: { text?: string; cutOff?: boolean }) => unknown> = {
  claude: ({ text, cutOff }) => ({
    ...claudeReply,
    content: text === undefined ? claudeReply.content : [{ type: 'text', text }],
    stop_reason: cutOff ? 'max_tokens' : 'end_turn',
  }),
  openai: ({ text, cutOff }) => ({
    ...openaiReply,
    output:
      text === undefined
        ? openaiReply.output
        : [{ type: 'message', content: [{ type: 'output_text', text }] }],
    ...(cutOff && { status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' } }),
  }),
  openrouter: (change) => replies.openai(change),
  gemini: ({ text, cutOff }) => ({
    ...geminiReply,
    steps:
      text === undefined
        ? geminiReply.steps
        : [{ type: 'model_output', content: [{ type: 'text', text }] }],
    status: cutOff ? 'incomplete' : 'completed',
  }),
};

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
});

describe.each(PROVIDER_IDS)('%s', (provider) => {
  test('the same meal gives the same foods', async () => {
    answer(replies[provider]({}));
    const { foods, leftOut } = await scan(provider);
    expect(foods.map(({ name, per }) => [name, per])).toEqual([
      ['Dal', 240],
      ['Rice', 180],
    ]);
    expect(leftOut).toBe(0);
  });

  test('chat sends one text, without a photo or a fixed format, and gives plain text', async () => {
    answer(replies[provider]({ text: '**Dal** or eggs.' }));
    expect(await askChat({ ...access(provider), prompt: 'Dinner?' })).toBe('Dal or eggs.');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.stringify(sent().body);
    expect(body).toContain('Dinner?');
    expect(body).not.toMatch(/image|json_schema/);
    if (provider === 'openai' || provider === 'gemini') expect(sent().body.store).toBe(false);
  });

  test('no food in the photo', async () => {
    answer(replies[provider]({ text: '{"foods":[]}' }));
    expect(await scan(provider)).toEqual({ foods: [], leftOut: 0 });
  });

  test('an answer that was cut off, or is empty, cannot be used', async () => {
    expect(await reasonOf(provider, replies[provider]({ cutOff: true }))).toBe('unusable');
    fetchMock.mockReset();
    expect(await reasonOf(provider, {})).toBe('unusable');
  });

  test('common errors mean the same', async () => {
    for (const [status, reason] of [[401, 'key'], [402, 'credit'], [403, 'notAllowed'], [404, 'model'], [429, 'busy'], [503, 'busy'], [500, 'failed']] as const) {
      fetchMock.mockReset();
      expect(await reasonOf(provider, { error: { message: KEY } }, status)).toBe(reason);
    }
  });

  test('a key works when the company answers, even if the answer is cut off', async () => {
    answer(replies[provider]({ cutOff: true }));
    await testKey(access(provider));
    const body = JSON.stringify(sent().body);
    expect(body).toMatch(/"max_(output_)?tokens":16\b/);
    expect(body).not.toMatch(/image|schema/);
  });
});

const photoAndText = [
  {
    role: 'user',
    content: [
      { type: 'input_text', text: promptFor('') },
      { type: 'input_image', image_url: 'data:image/jpeg;base64,PHOTO', detail: 'high' },
    ],
  },
];
const format = { type: 'json_schema', name: 'food_scan', strict: true, schema: FOOD_SCHEMA };

test('OpenAI is asked not to store the photo', async () => {
  answer(openaiReply);
  await scan('openai');
  expect(sent()).toEqual({
    url: 'https://api.openai.com/v1/responses',
    headers: { 'content-type': 'application/json', Authorization: `Bearer ${KEY}` },
    body: {
      model: 'some-model',
      input: photoAndText,
      text: { format },
      max_output_tokens: 16000,
      store: false,
    },
  });
});

test('OpenRouter is asked to use only companies that do not collect data', async () => {
  answer(openaiReply);
  await scan('openrouter');
  expect(sent()).toEqual({
    url: 'https://openrouter.ai/api/v1/responses',
    headers: { 'content-type': 'application/json', Authorization: `Bearer ${KEY}` },
    body: {
      model: 'some-model',
      input: photoAndText,
      text: { format },
      max_output_tokens: 16000,
      provider: { data_collection: 'deny', require_parameters: true },
    },
  });
});

test('Gemini is asked not to store the photo', async () => {
  answer(geminiReply);
  await scan('gemini');
  expect(sent()).toEqual({
    url: 'https://generativelanguage.googleapis.com/v1beta/interactions',
    headers: {
      'content-type': 'application/json',
      'x-goog-api-key': KEY,
      'Api-Revision': '2026-05-20',
    },
    body: {
      model: 'some-model',
      input: [
        { type: 'text', text: promptFor('') },
        { type: 'image', data: 'PHOTO', mime_type: 'image/jpeg' },
      ],
      response_format: { type: 'text', mime_type: 'application/json', schema: FOOD_SCHEMA },
      generation_config: { max_output_tokens: 16000 },
      store: false,
    },
  });
});

const refusal = { status: 'completed', output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'No' }] }] };
test.each<[ProviderId, number, unknown, AiErrorReason]>([
  ['openai', 429, { error: { code: 'credit_balance_exhausted' } }, 'credit'],
  ['openai', 429, { error: { type: 'insufficient_quota', code: null } }, 'credit'],
  ['openai', 429, { error: { code: 'project_spend_limit_exceeded' } }, 'credit'],
  ['openai', 429, { error: { code: 'organization_usage_limit_exceeded' } }, 'credit'],
  ['openai', 429, { error: { code: 'rate_limit_exceeded' } }, 'busy'],
  ['openai', 400, { error: { code: 'model_not_found' } }, 'model'],
  ['openai', 200, refusal, 'refused'],
  ['openrouter', 200, refusal, 'refused'],
  ['openrouter', 200, { error: { code: 402, message: KEY } }, 'credit'],
  ['openrouter', 200, { error: { code: 401, message: KEY } }, 'key'],
  ['openrouter', 200, { error: { code: 'server_error' } }, 'failed'],
  ['gemini', 401, { error: { code: 'authentication' } }, 'key'],
  ['gemini', 400, { error: { message: 'API key not valid. Please pass a valid API key.' } }, 'key'],
  // What it really sent in December 2026, inside a list.
  ['gemini', 400, [{ error: { code: 400, message: 'API key not valid. Please pass a valid API key.' } }], 'key'],
  ['gemini', 400, { error: { code: 'invalid_request' } }, 'failed'],
  ['gemini', 429, { error: { code: 'quota_exceeded' } }, 'busy'],
])('%s status %s with %j means %s', async (provider, status, reply, reason) => {
  expect(await reasonOf(provider, reply, status)).toBe(reason);
});
