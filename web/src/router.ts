// Hash routes, so the built app can be served from any folder.
import { useSyncExternalStore } from 'react';

export type Route =
  | { name: 'explore' }
  | { name: 'charity' }
  | { name: 'campaign'; id: number }
  | { name: 'create' }
  | { name: 'passes' }
  | { name: 'studio' };

export function parse(hash: string): Route {
  const [head = '', arg = ''] = hash.replace(/^#\/?/, '').split('/');
  if (head === 'c' && /^\d+$/.test(arg)) return { name: 'campaign', id: Number(arg) };
  if (head === 'charity' || head === 'create' || head === 'passes' || head === 'studio') return { name: head };
  return { name: 'explore' };
}

const subscribe = (fn: () => void) => {
  window.addEventListener('hashchange', fn);
  return () => window.removeEventListener('hashchange', fn);
};

export const useHash = () => useSyncExternalStore(subscribe, () => location.hash, () => '');

export const href = (route: Route) => (route.name === 'explore' ? '#/' : route.name === 'campaign' ? `#/c/${route.id}` : `#/${route.name}`);
