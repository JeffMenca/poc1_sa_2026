"use client";

/**
 * Network console: every API call with the instance that answered and the
 * database reads it cost. Makes three things visible during the presentation —
 * the round-robin between api-1 and api-2, the silent refresh
 * (401 -> refresh -> retry) and the exact moment a revoked credential fails.
 */

import { useSyncExternalStore } from "react";
import { EMPTY_EVENTS, clearEvents, getEvents, subscribeEvents } from "@/lib/eventLog";

export function ConsolaEventos() {
  const eventos = useSyncExternalStore(subscribeEvents, getEvents, () => EMPTY_EVENTS);

  return (
    <section className="rounded-2xl border border-outline bg-surface-container p-5">
      <header className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-medium text-on-surface">Consola de red</h2>
        <button
          onClick={clearEvents}
          className="rounded-full border border-outline px-3 py-1 text-xs text-on-surface-variant hover:border-primary hover:text-primary"
        >
          Limpiar
        </button>
      </header>

      <div className="mt-3 max-h-80 overflow-y-auto">
        {eventos.length === 0 ? (
          <p className="text-xs text-on-surface-variant">Sin actividad todavía.</p>
        ) : (
          <ul className="space-y-1.5 font-mono text-[11px] leading-relaxed">
            {eventos.map((evento) => (
              <li key={evento.id} className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-on-surface-variant">{evento.at}</span>
                <span className={evento.ok ? "text-success" : "text-error"}>
                  {evento.status || "···"}
                </span>
                <span className="text-on-surface">
                  {evento.method} {evento.path}
                </span>
                <span className="text-primary">{evento.servedBy}</span>
                {evento.dbReads !== undefined && (
                  <span
                    className={evento.dbReads === 0 ? "text-success" : "text-on-surface-variant"}
                    title="Consultas SQL necesarias para autenticar"
                  >
                    {evento.dbReads} lectura(s)
                  </span>
                )}
                {evento.note && (
                  <span className="w-full pl-4 font-sans text-on-surface-variant">
                    ↳ {evento.note}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
