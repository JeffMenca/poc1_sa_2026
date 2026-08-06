/**
 * Client-side network log, rendered in the UI so the silent refresh, the
 * round-robin between instances and the moment of revocation are visible
 * without opening DevTools.
 */
import type { AuthMode } from "@poc/shared";

export interface NetEvent {
  id: number;
  at: string;
  method: string;
  path: string;
  status: number;
  ok: boolean;
  mode: AuthMode;
  servedBy: string;
  /** SQL queries the server needed to authenticate; 0 means stateless. */
  dbReads?: number;
  note?: string;
}

type Listener = () => void;

let events: NetEvent[] = [];
let nextId = 1;
const listeners = new Set<Listener>();

export function pushEvent(event: Omit<NetEvent, "id" | "at">): void {
  events = [
    { ...event, id: nextId++, at: new Date().toLocaleTimeString("es", { hour12: false }) },
    ...events,
  ].slice(0, 60);
  listeners.forEach((listener) => listener());
}

export function clearEvents(): void {
  events = [];
  listeners.forEach((listener) => listener());
}

export function subscribeEvents(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getEvents(): NetEvent[] {
  return events;
}

/** Server snapshot; must keep a stable reference or hydration re-renders forever. */
export const EMPTY_EVENTS: NetEvent[] = [];
