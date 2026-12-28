import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { useAi } from './AiProvider';
import { AiError, describeAiError } from './errors';
import { readKey } from './keyStore';
import type { ProviderId } from './providers';

type Access = { provider: ProviderId; key: string; model: string; signal: AbortSignal };
type Answer<T> = { value: T; error?: undefined } | { error: string };

async function getKey(provider: ProviderId): Promise<string> {
  const key = await readKey(provider).catch(() => null);
  if (key === null) throw new AiError('key');
  return key;
}

type Options = {
  /** The person agreed to send this kind of request to the chosen company. */
  allowed: boolean;
  /** Leaving the page stops the request. */
  stopOnLeave: boolean;
};

const stops = new Set<() => void>();

/** Stops every request in the app, so that no late answer is saved. */
export const stopAiRequests = () => stops.forEach((stop) => stop());

/** One request at a time, and only after agreeing. */
export function useAiRequest({ allowed, stopOnLeave }: Options) {
  const { provider, model } = useAi();
  /** The request whose answer counts. */
  const latest = useRef<AbortController | null>(null);
  const [running, setRunning] = useState(false);

  const stop = useCallback(() => {
    latest.current?.abort();
    latest.current = null;
    setRunning(false);
  }, []);

  useFocusEffect(
    useCallback(() => (stopOnLeave ? stop : undefined), [stop, stopOnLeave]),
  );

  // Switching tabs does not remove a page, so that keeps the request.
  useEffect(() => {
    stops.add(stop);
    return () => {
      stops.delete(stop);
      stop();
    };
  }, [stop]);

  /** Null when the answer no longer counts, or nothing was sent. */
  const ask = async <T>(work: (access: Access) => Promise<T>): Promise<Answer<T> | null> => {
    if (latest.current || !provider || !allowed) return null;
    const request = new AbortController();
    latest.current = request;
    setRunning(true);
    let answer: Answer<T>;
    try {
      const key = await getKey(provider);
      answer = { value: await work({ provider, key, model, signal: request.signal }) };
    } catch (error) {
      answer = { error: describeAiError(error) };
    }
    if (request !== latest.current) return null;
    latest.current = null;
    setRunning(false);
    return answer;
  };

  return { ask, stop, running };
}
