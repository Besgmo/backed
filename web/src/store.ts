// Small stores, and reads kept by key so that a screen shows at once what it
// showed before and refreshes behind.
import { useEffect, useState, useSyncExternalStore } from 'react';

export interface Store<T> {
  get(): T;
  set(next: T | ((prev: T) => T)): void;
  subscribe(fn: () => void): () => void;
}

export function createStore<T>(initial: T): Store<T> {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(next) {
      value = typeof next === 'function' ? (next as (p: T) => T)(value) : next;
      listeners.forEach((fn) => fn());
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
  };
}

export const useStore = <T>(store: Store<T>) => useSyncExternalStore(store.subscribe, store.get, store.get);

/** Bumped after every transaction, so that screens read again. */
export const dataVersion = createStore(0);

const cache = new Map<string, unknown>();
const running = new Map<string, Promise<unknown>>();

// A read asked before a transaction answers with the state before it: nobody joins it afterwards.
dataVersion.subscribe(() => running.clear());

export function fetchKey<T>(key: string, load: () => Promise<T>): Promise<T> {
  let p = running.get(key) as Promise<T> | undefined;
  if (!p) {
    const asked = dataVersion.get();
    const mine: Promise<T> = load().then((v) => {
      // Arriving late, it must not write over what was read since the transaction.
      if (asked === dataVersion.get() || !cache.has(key)) cache.set(key, v);
      return v;
    }).finally(() => { if (running.get(key) === mine) running.delete(key); });
    running.set(key, (p = mine));
  }
  return p;
}

export interface Read<T> {
  data: T | undefined;
  error: string;
  reload: () => void;
}

export function useRead<T>(key: string, load: () => Promise<T>): Read<T> {
  const version = useStore(dataVersion);
  const [tick, setTick] = useState(0);
  const [, setSeen] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!key) return;
    let live = true;
    const run = () =>
      fetchKey(key, load).then(
        () => live && (setError(''), setSeen((n) => n + 1)),
        (e: Error) => live && setError(e.message),
      );
    void run();
    const timer = setInterval(() => document.visibilityState === 'visible' && void run(), 15000);
    return () => {
      live = false;
      clearInterval(timer);
    };
    // load is rebuilt on every render; the key names it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, version, tick]);

  return { data: cache.get(key) as T | undefined, error, reload: () => setTick((n) => n + 1) };
}
