"use client";

/**
 * Admin panel — blocking users.
 *
 * Demo: block a user from here while they browse in another window with
 * polling on. Session mode locks them out on the next request; JWT keeps
 * working until the token expires, unless strict verification is enabled.
 */

import { useCallback, useEffect, useState } from "react";
import type { AdminUserRow } from "@poc/shared";
import { DashboardShell } from "@/components/dashboard/Shell";
import { ConsolaEventos } from "@/components/panel/ConsolaEventos";
import { LockIcon, UnlockIcon, UsersIcon } from "@/components/dashboard/icons";
import { ApiError, api } from "@/lib/apiClient";
import { useAuth } from "@/lib/AuthProvider";

interface RespuestaRevocacion {
  explain?: string;
  revocation?: {
    session: { revoked: string[]; effectiveInSeconds: number };
    jwt: { revoked: string[]; effectiveInSeconds: number };
    worstCaseSeconds: number;
  };
}

export default function AdminDashboardPage() {
  const { user } = useAuth();
  const [usuarios, setUsuarios] = useState<AdminUserRow[]>([]);
  const [ultima, setUltima] = useState<RespuestaRevocacion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      const data = await api<{ users: AdminUserRow[] }>("/api/admin/users");
      setUsuarios(data.users);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Error de red.");
    }
  }, []);

  // The `await` matters: keeping setState out of the effect's synchronous
  // body avoids cascading renders.
  useEffect(() => {
    let vivo = true;
    void (async () => {
      await cargar();
      if (!vivo) return;
    })();
    return () => {
      vivo = false;
    };
  }, [cargar]);

  async function accion(id: string, ruta: string) {
    setOcupado(id);
    try {
      const data = await api<RespuestaRevocacion>(`/api/admin/users/${id}/${ruta}`, {
        method: "POST",
      });
      setUltima(data);
      await cargar();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Error de red.");
    } finally {
      setOcupado(null);
    }
  }

  return (
    <DashboardShell>
      <div className="mx-auto max-w-6xl">
        <div className="flex items-center gap-3">
          <UsersIcon className="h-6 w-6 text-on-surface-variant" />
          <h1 className="text-2xl font-normal text-on-surface">Usuarios</h1>
        </div>
        <p className="mt-1 text-sm text-on-surface-variant">
          Bloquear a un usuario es el caso de revocación más exigente: la decisión la toma un
          tercero mientras la víctima está usando la app.
        </p>

        {error && (
          <p className="mt-4 rounded-xl border border-error/40 bg-error-container p-3 text-sm text-error">
            {error}
          </p>
        )}

        <div className="mt-6 overflow-hidden rounded-2xl border border-outline bg-surface-container">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="text-on-surface-variant">
                  <th className="px-5 py-3 font-medium">Nombre</th>
                  <th className="px-5 py-3 font-medium">Correo</th>
                  <th className="px-5 py-3 font-medium">Rol</th>
                  <th className="px-5 py-3 font-medium" title="Filas vivas en la tabla sessions">
                    Sesiones
                  </th>
                  <th
                    className="px-5 py-3 font-medium"
                    title="Contador que invalida los JWT emitidos antes"
                  >
                    token_version
                  </th>
                  <th className="px-5 py-3 font-medium">Fallidos</th>
                  <th className="px-5 py-3 font-medium">Estado</th>
                  <th className="px-5 py-3 text-right font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {usuarios.map((u) => (
                  <tr key={u.id} className="border-t border-outline">
                    <td className="px-5 py-3 text-on-surface">{u.nombre}</td>
                    <td className="px-5 py-3 text-on-surface-variant">{u.email}</td>
                    <td className="px-5 py-3 text-on-surface-variant">
                      {u.role === "admin" ? "Administrador" : "Usuario"}
                    </td>
                    <td className="px-5 py-3 font-mono text-on-surface-variant">
                      {u.activeSessions}
                    </td>
                    <td className="px-5 py-3 font-mono text-on-surface-variant">{u.tokenVersion}</td>
                    <td className="px-5 py-3 font-mono text-on-surface-variant">
                      {u.failedAttempts}
                      {u.lockedUntil && new Date(u.lockedUntil) > new Date() && (
                        <LockIcon className="ml-1 inline h-3.5 w-3.5 text-error" />
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <EstadoBadge bloqueado={u.status === "blocked"} />
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-1">
                        <button
                          disabled={ocupado === u.id || u.id === user?.id}
                          onClick={() =>
                            void accion(u.id, u.status === "blocked" ? "unblock" : "block")
                          }
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-40 ${
                            u.status === "blocked"
                              ? "text-primary hover:bg-primary-container"
                              : "text-error hover:bg-error-container"
                          }`}
                        >
                          {u.status === "blocked" ? (
                            <UnlockIcon className="h-3.5 w-3.5" />
                          ) : (
                            <LockIcon className="h-3.5 w-3.5" />
                          )}
                          {u.status === "blocked" ? "Desbloquear" : "Bloquear"}
                        </button>
                        <button
                          disabled={ocupado === u.id}
                          onClick={() => void accion(u.id, "revoke-sessions")}
                          className="rounded-full px-3 py-1.5 text-xs font-medium text-on-surface-variant transition-colors hover:bg-primary-container hover:text-primary disabled:opacity-40"
                          title="Cierra sus sesiones sin bloquear la cuenta"
                        >
                          Desconectar
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* The number that matters during the presentation. */}
        {ultima?.revocation && (
          <div className="mt-6 rounded-2xl border border-outline bg-surface-container p-5">
            <h2 className="text-sm font-medium text-on-surface">Efecto de la revocación</h2>
            {ultima.explain && (
              <p className="mt-1 text-xs text-on-surface-variant">{ultima.explain}</p>
            )}
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <TarjetaRevocacion
                titulo="Session-Based"
                segundos={ultima.revocation.session.effectiveInSeconds}
                items={ultima.revocation.session.revoked}
                nota="El estado vive en el servidor: la siguiente request ya falla."
              />
              <TarjetaRevocacion
                titulo="JWT"
                segundos={ultima.revocation.jwt.effectiveInSeconds}
                items={ultima.revocation.jwt.revoked}
                nota="Los access tokens ya firmados no se pueden enumerar: mueren al expirar."
              />
            </div>
          </div>
        )}

        <div className="mt-6">
          <ConsolaEventos />
        </div>
      </div>
    </DashboardShell>
  );
}

function TarjetaRevocacion({
  titulo,
  segundos,
  items,
  nota,
}: {
  titulo: string;
  segundos: number;
  items: string[];
  nota: string;
}) {
  return (
    <div className="rounded-xl border border-outline bg-surface-container-high p-4">
      <p className="text-xs font-medium text-on-surface">{titulo}</p>
      <p className={`mt-1 font-mono text-2xl ${segundos === 0 ? "text-success" : "text-brand-yellow"}`}>
        {segundos === 0 ? "inmediato" : `≤ ${segundos}s`}
      </p>
      <p className="mt-1 text-xs text-on-surface-variant">{nota}</p>
      <ul className="mt-2 space-y-0.5 font-mono text-[10px] text-on-surface-variant">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

function EstadoBadge({ bloqueado }: { bloqueado: boolean }) {
  return (
    <span
      className={`rounded-full px-3 py-1 text-xs font-medium ${
        bloqueado ? "bg-error-container text-error" : "bg-success-container text-success"
      }`}
    >
      {bloqueado ? "Bloqueado" : "Activo"}
    </span>
  );
}
