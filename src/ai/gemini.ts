import { reasonFor, type Adapter } from './adapter';
import { AiError } from './errors';
import { asList, asObject, asText, textOf } from './json';

export const gemini: Adapter = {
  request: ({ key, model, prompt, jpeg, schema, maxTokens }) => ({
    url: 'https://generativelanguage.googleapis.com/v1beta/interactions',
    headers: { 'x-goog-api-key': key, 'Api-Revision': '2026-05-20' },
    body: {
      model,
      input: [
        { type: 'text', text: prompt },
        ...(jpeg ? [{ type: 'image', data: jpeg, mime_type: 'image/jpeg' }] : []),
      ],
      ...(schema && {
        response_format: { type: 'text', mime_type: 'application/json', schema },
      }),
      generation_config: { max_output_tokens: maxTokens },
      store: false,
    },
  }),

  readText: (reply) => {
    const { status, steps } = asObject(reply);
    if (status !== 'completed') throw new AiError('unusable');
    // The other steps are its thinking.
    const answers = asList(steps).filter((step) => step.type === 'model_output');
    return answers.map((step) => textOf(step.content, 'text')).join('');
  },

  readError: (status, reply) => {
    // Errors about the request itself come inside a list.
    const { error } = asObject(Array.isArray(reply) ? reply[0] : reply);
    const message = asText(asObject(error).message);
    return status === 400 && /api key/i.test(message) ? 'key' : reasonFor(status);
  },
};
