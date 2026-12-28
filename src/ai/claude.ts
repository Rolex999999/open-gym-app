import { reasonFor, type Adapter } from './adapter';
import { AiError } from './errors';
import { asObject, asText, textOf } from './json';

export const claude: Adapter = {
  request: ({ key, model, prompt, jpeg, schema, maxTokens }) => ({
    url: 'https://api.anthropic.com/v1/messages',
    headers: { 'x-api-key': key, 'anthropic-version': '2026-10-21' },
    body: {
      model,
      max_tokens: maxTokens,
      messages: [
        {
          role: 'user',
          content: [
            ...(jpeg
              ? [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: jpeg } }]
              : []),
            { type: 'text', text: prompt },
          ],
        },
      ],
      ...(schema && { output_config: { format: { type: 'json_schema', schema } } }),
    },
  }),

  readText: (reply) => {
    const { stop_reason: ended, content } = asObject(reply);
    if (ended === 'refusal') throw new AiError('refused');
    if (ended !== 'end_turn') throw new AiError('unusable');
    return textOf(content, 'text');
  },

  readError: (status, reply) => {
    const error = asObject(asObject(reply).error);
    const message = asText(error.message);
    if (status === 400) {
      if (/anthropic-workspace-id|not scoped to a workspace/i.test(message)) return 'workspace';
      if (/credit balance|spend(ing)? limit|usage limit/i.test(message)) return 'credit';
    }
    if (status === 429 && asObject(error.details).error_code === 'enforced_spend_limit_reached') {
      return 'credit';
    }
    return reasonFor(status);
  },
};
