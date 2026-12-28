import type { AiErrorReason } from './errors';

export type AiRequest = {
  key: string;
  model: string;
  prompt: string;
  /** Base64. */
  jpeg?: string;
  /** The JSON format the answer must have. */
  schema?: object;
  maxTokens: number;
};

/** What is different for each company. Sending, time limits and errors are shared. */
export type Adapter = {
  request(ask: AiRequest): { url: string; headers: Record<string, string>; body: object };
  /** The finished answer. Throws an `AiError` when there is none. */
  readText(reply: unknown): string;
  readError(status: number, reply: unknown): AiErrorReason;
};

/** Statuses that mean the same everywhere. */
export function reasonFor(status: number): AiErrorReason {
  switch (status) {
    case 401:
      return 'key';
    case 402:
      return 'credit';
    case 403:
      return 'notAllowed';
    case 404:
      return 'model';
    case 429:
    case 503:
    case 529:
      return 'busy';
    default:
      return 'failed';
  }
}
