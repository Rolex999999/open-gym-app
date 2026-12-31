import { t } from '@/i18n';

const MESSAGES = {
  key: 'This key does not work. Check that you copied all of it, or make a new one.',
  workspace: 'This key needs a workspace. Make a key for one workspace, then try again.',
  credit:
    'This key has no credit left, or reached its spending limit. Check billing on the company’s website.',
  busy: 'The AI is busy, or you reached its limit for now. Wait a minute, then try again.',
  model: 'This model was not found. Choose another one in AI settings.',
  notAllowed:
    'The company does not allow this. The key may lack permission, or your country may not be supported.',
  refused: 'The AI did not want to answer this. Try it another way.',
  offline: 'The AI could not be reached. Check your internet connection. The rest of Photo Gym works without it.',
  slow: 'The AI took too long. Try again.',
  failed: 'The AI could not answer. Try again, or choose another model in AI settings.',
  unusable: 'The AI’s answer could not be used. Try again.',
  /** The person stopped it, so there is nothing to explain. */
  cancelled: '',
};

export type AiErrorReason = keyof typeof MESSAGES;

/** Holds only a reason. The original error could contain the key, so it is never attached. */
export class AiError extends Error {
  constructor(readonly reason: AiErrorReason) {
    super(`AI: ${reason}`);
    this.name = 'AiError';
  }
}

export const describeAiError = (error: unknown): string =>
  t(MESSAGES[error instanceof AiError ? error.reason : 'failed']);
