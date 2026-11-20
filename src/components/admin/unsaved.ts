import { useEffect, useId, useRef } from 'react';
import { confirmOperation } from './confirm';
const dirty = new Map<string, boolean>();
export function useUnsaved(value: unknown) {
  const key = useId();
  const baseline = useRef(JSON.stringify(value));
  const serialized = JSON.stringify(value);
  useEffect(() => {
    dirty.set(key, baseline.current !== serialized);
    const warn = (e: BeforeUnloadEvent) => { if (dirty.get(key)) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => { dirty.delete(key); window.removeEventListener('beforeunload', warn); };
  }, [key, serialized]);
  return (next: unknown = value) => { baseline.current = JSON.stringify(next); dirty.set(key, false); };
}
export async function allowNavigation() {
  return ![...dirty.values()].some(Boolean) || confirmOperation('Abandonner les modifications non enregistrées de cette page ?', 'Changements non enregistrés');
}
