import { isFood, type Food } from './food';

/** Reads a stored food. Null when it is damaged. */
export function parseFood(json: string): Food | null {
  try {
    const value: unknown = JSON.parse(json);
    return isFood(value) ? value : null;
  } catch {
    return null;
  }
}
