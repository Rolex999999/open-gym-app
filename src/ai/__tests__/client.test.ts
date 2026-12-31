import claudeReply from '@/test-support/aiReplies/claude.json';

import { scanFood, testKey } from '../client';
import { AiError, describeAiError, type AiErrorReason } from '../errors';
import { FOOD_SCHEMA, promptFor } from '../foodSchema';

const KEY = 'sk-SECRET';
const fetchMock = jest.fn();
const answer = (reply: unknown, status = 200) =>
  fetchMock.mockResolvedValue({
    status,
    text: async () => (typeof reply === 'string' ? reply : JSON.stringify(reply)),
  });
const scan = (signal = new AbortController().signal) =>
  scanFood({ provider: 'claude', key: KEY, model: 'claude-opus-5-6', jpeg: 'PHOTO', note: 'no sugar', signal });
const failure = (work: Promise<unknown>): Promise<AiError> =>
  work.then(
    () => Promise.reject(new Error('should have failed')),
    (error) => error,
  );
const sent = () => {
  const [url, options] = fetchMock.mock.calls[0];
  return { url, headers: options.headers, method: options.method, body: JSON.parse(options.body) };
};

let logs: jest.SpyInstance[];
beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
  logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map((name) => jest.spyOn(console, name));
});
afterEach(() => {
  logs.forEach((log) => {
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });
  jest.useRealTimers();
});

test('Claude gets the photo, then the instructions, and nothing else', async () => {
  answer(claudeReply);
  const result = await scan();
  expect(result.foods.map((food) => food.name)).toEqual(['Dal', 'Rice']);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(sent()).toEqual({
    url: 'https://api.anthropic.com/v1/messages',
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': KEY,
      'anthropic-version': '2026-10-21',
    },
    body: {
      model: 'claude-opus-5-6',
      max_tokens: 16000,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'PHOTO' } },
            { type: 'text', text: promptFor('no sugar') },
          ],
        },
      ],
      output_config: { format: { type: 'json_schema', schema: FOOD_SCHEMA } },
    },
  });
});

test('testing a key sends no photo and asks for almost nothing', async () => {
  answer({ ...claudeReply, stop_reason: 'max_tokens', content: [] });
  await testKey({ provider: 'claude', key: KEY, model: 'm', signal: new AbortController().signal });
  const { body } = sent();
  expect(body.max_tokens).toBe(16);
  expect(JSON.stringify(body)).not.toMatch(/image|json_schema/);
});

const apiError = (type: string, message = '', details = {}) => ({
  type: 'error',
  error: { type, message: `${message} ${KEY}`, details },
});
test.each<[number, unknown, AiErrorReason]>([
  [401, apiError('authentication_error'), 'key'],
  [402, apiError('billing_error'), 'credit'],
  [403, apiError('permission_error'), 'notAllowed'],
  [404, apiError('not_found_error'), 'model'],
  [400, apiError('invalid_request_error', 'Send the anthropic-workspace-id header.'), 'workspace'],
  [400, apiError('invalid_request_error', 'Your credit balance is too low'), 'credit'],
  [400, apiError('invalid_request_error', 'bad'), 'failed'],
  [429, apiError('rate_limit_error', '', { error_code: 'enforced_spend_limit_reached' }), 'credit'],
  [429, apiError('rate_limit_error'), 'busy'],
  [429, 'not json', 'busy'],
  [503, '', 'busy'],
  [529, apiError('overloaded_error'), 'busy'],
  [500, apiError('api_error'), 'failed'],
  [302, '<html>', 'failed'],
])('Claude status %s with %j means %s', async (status, reply, reason) => {
  answer(reply, status);
  const error = await failure(scan());
  expect(error).toBeInstanceOf(AiError);
  expect(error.reason).toBe(reason);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(`${error.message} ${error.stack} ${error.cause} ${describeAiError(error)}`).not.toContain(KEY);
});

test.each([
  ['refusal', 'refused'],
  ['max_tokens', 'unusable'],
  ['schema_enforcement_failed', 'unusable'],
])('a Claude answer that ends with %s is %s', async (stop_reason, reason) => {
  answer({ ...claudeReply, stop_reason });
  expect((await failure(scan())).reason).toBe(reason);
});

test('a sign-in page of a public Wi-Fi network is not an answer', async () => {
  answer('<html>Welcome</html>');
  expect((await failure(scan())).reason).toBe('failed');
});

test('no internet never repeats the key', async () => {
  fetchMock.mockRejectedValue(new TypeError(`Unexpected char in x-api-key value: ${KEY}`));
  const error = await failure(scan());
  expect(error.reason).toBe('offline');
  expect(`${error.message} ${error.stack} ${error.cause} ${JSON.stringify(error)}`).not.toContain(KEY);
  expect(describeAiError(error)).toBe(
    'The AI could not be reached. Check your internet connection. The rest of Photo Gym works without it.',
  );
});

/** Like the real one, stops when it is told to. */
const neverAnswer = () =>
  fetchMock.mockImplementation(
    (_, { signal }: { signal: AbortSignal }) =>
      new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new Error('Aborted')))),
  );

test('90 seconds without an answer is too long', async () => {
  jest.useFakeTimers();
  neverAnswer();
  const waiting = failure(scan());
  await jest.advanceTimersByTimeAsync(89_000);
  expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(false);
  await jest.advanceTimersByTimeAsync(1_000);
  expect((await waiting).reason).toBe('slow');
});

test('cancelling stops the request and has nothing to show', async () => {
  neverAnswer();
  const controller = new AbortController();
  const waiting = failure(scan(controller.signal));
  controller.abort();
  const error = await waiting;
  expect(error.reason).toBe('cancelled');
  expect(describeAiError(error)).toBe('');
});

test('a request cancelled before it starts is never sent', async () => {
  const controller = new AbortController();
  controller.abort();
  expect((await failure(scan(controller.signal))).reason).toBe('cancelled');
  expect(fetchMock).not.toHaveBeenCalled();
});

test('the key never follows a redirect to another address', async () => {
  fetchMock.mockResolvedValue({ status: 307, text: async () => '' });
  expect((await failure(scan())).reason).toBe('failed');
  expect(fetchMock.mock.calls[0][1].redirect).toBe('manual');
});
