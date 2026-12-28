export type Json = Record<string, unknown>;

/** An empty object when the value is something else, so reading a reply never crashes. */
export const asObject = (value: unknown): Json =>
  typeof value === 'object' && value !== null ? (value as Json) : {};

export const asList = (value: unknown): Json[] =>
  Array.isArray(value) ? value.map(asObject) : [];

export const asText = (value: unknown): string => (typeof value === 'string' ? value : '');

/** Joins the texts of the parts that have this type. */
export const textOf = (parts: unknown, type: string): string =>
  asList(parts)
    .filter((part) => part.type === type)
    .map((part) => asText(part.text))
    .join('');
