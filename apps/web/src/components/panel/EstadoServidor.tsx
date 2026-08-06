"use client";

/**
 * "What the server stores on my behalf": rows in session mode, an empty
 * sessions table plus one refresh token in JWT mode, and the audit trail that
 * timestamps each revocation.
 */

import { useCallback, useEffect, useState } from "react";
import type { AuthStateSnapshot } from "@poc/shared";
import { api } from "@/lib/apiClient";
import { useAuth } from "@/lib/AuthProvider";

export function EstadoServidor() {
  const { mode, user } = useAuth();
  const [estado, setEstado] = useState<AuthStateSnapshot | null>(null);

  const cargar = useCallback(async () => {
    try {
      setEstado(await api<AuthStateSnapshot>("/api/state"));
    } catch {
      setEstado(null);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    let vivo = true;
    void (async () => {
      await cargar();
      if (!vivo) return;
    })();
    return () => {
      vivo = false;
    };
  }, [user, cargar]);

  if (!estado) {
    return (
      <section className="rounded-2xl border border-outline bg-surface-container p-5">
        <h2 className="text-sm font-medium text-on-surface">Estado en el servidor</h2>
        <p className="mt-3 text-xs text-on-surface-variant">Sin datos.</p>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-outline bg-surface-container p-5">
      <header className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-medium text-on-surface">Estado en el servidor</h2>
        <button
          onClick={() => void cargar()}
          className="rounded-full border border-outline px-3 py-1 text-xs text-on-surface-variant hover:border-primary hover:text-primary"
        >
          Actualizar
        </button>
      </header>

      <p className="mt-2 text-xs text-on-surface-variant">
        Respondió{" "}
        <strong className="font-mono text-primary">{estado.servedBy}</strong> · tabla{" "}
        <code className="font-mono">sessions</code> con {estado.session.totalRowsInDb} fila(s) en
        total
      </p>

      {/* State the session mode needs. */}
      <Bloque
        titulo="sessions"
        activo={mode === "session"}
        vacio="Ninguna. En modo JWT el servidor no guarda sesiones."
        items={estado.session.active.map((s) => ({
          id: s.id,
          titulo: `${s.id}${s.current ? " · esta pestaña" : ""}`,
          detalle: `inactividad hasta ${new Date(s.idleExpiresAt).toLocaleTimeString("es")} · máximo ${new Date(
            s.absoluteExpiresAt,
          ).toLocaleTimeString("es")}`,
        }))}
      />

      {/* State the JWT mode needs. */}
      <Bloque
        titulo={`refresh_tokens · token_version = ${estado.jwt.tokenVersion}`}
        activo={mode === "jwt"}
        vacio="Ninguno."
        items={estado.jwt.refreshTokens.map((t) => ({
          id: t.id,
          titulo: `${t.id} (familia ${t.familyId})`,
          detalle: t.revokedAt ? `revocado · ${t.reason ?? ""}` : `vive hasta ${new Date(t.expiresAt).toLocaleTimeString("es")}`,
          tachado: Boolean(t.revokedAt),
        }))}
      />

      {estado.jwt.denylist.length > 0 && (
        <Bloque
          titulo="access_denylist (el costo de revocar un JWT)"
          activo={mode === "jwt"}
          vacio=""
          items={estado.jwt.denylist.map((d) => ({
            id: d.jti,
            titulo: d.jti,
            detalle: `${d.reason} · se borra sola a las ${new Date(d.expiresAt).toLocaleTimeString("es")}`,
          }))}
        />
      )}

      <div className="mt-5 border-t border-outline pt-4">
        <p className="text-xs uppercase tracking-wide text-on-surface-variant">Bitácora</p>
        <ol className="mt-2 space-y-1.5">
          {estado.audit.slice(0, 8).map((evento) => (
            <li key={evento.id} className="flex items-baseline gap-2 text-xs">
              <span className="font-mono text-on-surface-variant">
                {new Date(evento.at).toLocaleTimeString("es", { hour12: false })}
              </span>
              <span className="font-mono text-on-surface">{evento.event}</span>
              {evento.mode && (
                <span className="text-[10px] uppercase text-on-surface-variant">{evento.mode}</span>
              )}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Bloque({
  titulo,
  activo,
  items,
  vacio,
}: {
  titulo: string;
  activo: boolean;
  vacio: string;
  items: { id: string; titulo: string; detalle: string; tachado?: boolean }[];
}) {
  return (
    <div className={`mt-4 rounded-xl border p-3 ${activo ? "border-primary/40 bg-primary-container/30" : "border-outline"}`}>
      <p className="font-mono text-xs text-on-surface">{titulo}</p>
      {items.length === 0 ? (
        <p className="mt-1 text-xs text-on-surface-variant">{vacio}</p>
      ) : (
        <ul className="mt-2 space-y-1.5">
          {items.map((item) => (
            <li key={item.id} className="text-xs">
              <span className={`font-mono ${item.tachado ? "text-on-surface-variant line-through" : "text-on-surface"}`}>
                {item.titulo}
              </span>
              <span className="block text-on-surface-variant">{item.detalle}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
