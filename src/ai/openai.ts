import { reasonFor, type Adapter } from './adapter';
import { AiError } from './errors';
import { asList, asObject, asText, textOf } from './json';

/** OpenRouter copies OpenAI's way of asking, except for how to keep things private. */
const responses = (url: string, privacy: object): Adapter => ({
  request: ({ key, model, prompt, jpeg, schema, maxTokens }) => ({
    url,
    headers: { Authorization: `Bearer ${key}` },
    body: {
      model,
      input: [
        {
          role: 'user',
          content: [
            { type: 'input_text', text: prompt },
            ...(jpeg
              ? [
                  {
                    type: 'input_image',
                    image_url: `data:image/jpeg;base64,${jpeg}`,
                    detail: 'high',
                  },
                ]
              : []),
          ],
        },
      ],
      ...(schema && {
        text: { format: { type: 'json_schema', name: 'food_scan', strict: true, schema } },
      }),
      max_output_tokens: maxTokens,
      ...privacy,
    },
  }),

  readText: (reply) => {
    const { status, output } = asObject(reply);
    if (status !== 'completed') throw new AiError('unusable');
    const parts = asList(output).flatMap((item) => asList(item.content));
    if (parts.some((part) => part.type === 'refusal')) throw new AiError('refused');
    return textOf(parts, 'output_text');
  },

  readError: (status, reply) => {
    const error = asObject(asObject(reply).error);
    const code = asText(error.code) || asText(error.type);
    if (code === 'model_not_found') return 'model';
    const noCredit =
      code === 'credit_balance_exhausted' ||
      code === 'insufficient_quota' ||
      /_(spend|usage)_limit_exceeded$/.test(code);
    return noCredit ? 'credit' : reasonFor(status);
  },
});

export const openai = responses('https://api.openai.com/v1/responses', { store: false });

export const openrouter = responses('https://openrouter.ai/api/v1/responses', {
  provider: { data_collection: 'deny', require_parameters: true },
});
