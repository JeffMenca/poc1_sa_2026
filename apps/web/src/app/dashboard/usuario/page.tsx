"use client";

import { useState, type FormEvent } from "react";
import { DashboardShell } from "@/components/dashboard/Shell";
import { CredencialCard } from "@/components/panel/CredencialCard";
import { ConsolaEventos } from "@/components/panel/ConsolaEventos";
import { EstadoServidor } from "@/components/panel/EstadoServidor";
import { Button } from "@/components/Button";
import { Input } from "@/components/Input";
import { ApiError, api } from "@/lib/apiClient";
import { useAuth } from "@/lib/AuthProvider";
import { setAccessToken } from "@/lib/tokenStore";

interface CambioResultado {
  explain: string;
  reissued: { accessToken?: string };
  revocation: {
    session: { revoked: string[]; effectiveInSeconds: number };
    jwt: { revoked: string[]; effectiveInSeconds: number };
  };
}

export default function UsuarioDashboardPage() {
  const { user, refresh } = useAuth();

  return (
    <DashboardShell>
      <div className="mx-auto max-w-6xl">
        <h1 className="text-3xl font-normal text-on-surface">
          Hola{user?.nombre ? `, ${user.nombre.split(" ")[0]}` : ""}
        </h1>
        <p className="mt-1 text-sm text-on-surface-variant">
          Todo lo de abajo es la misma aplicación con la misma API. Cambia el método en el login y
          compara los números.
        </p>

        <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="space-y-6">
            <CredencialCard />
            <CambiarPassword onDone={() => void refresh()} />
          </div>
          <div className="space-y-6">
            <EstadoServidor />
            <ConsolaEventos />
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}

/**
 * Changing the password is a global revocation event. The result reports, per
 * mode, what was revoked and how many seconds until it bites — the most direct
 * comparison in the whole demo.
 */
function CambiarPassword({ onDone }: { onDone: () => void }) {
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [resultado, setResultado] = useState<CambioResultado | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setResultado(null);
    setEnviando(true);
    try {
      const data = await api<CambioResultado>("/api/auth/change-password", {
        method: "POST",
        body: { currentPassword: actual, newPassword: nueva },
      });
      // The server re-issued a credential for this device, so changing your
      // password does not log you out of the session you did it from.
      if (data.reissued.accessToken) setAccessToken(data.reissued.accessToken);
      setResultado(data);
      setActual("");
      setNueva("");
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Error de red.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="rounded-2xl border border-outline bg-surface-container p-5">
      <h2 className="text-sm font-medium text-on-surface">Cambiar contraseña</h2>
      <p className="mt-1 text-xs text-on-surface-variant">
        Revoca todas las credenciales emitidas antes, en los dos modos.
      </p>

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <Input
          label="Contraseña actual"
          type="password"
          autoComplete="current-password"
          value={actual}
          onChange={(e) => setActual(e.target.value)}
        />
        <Input
          label="Contraseña nueva"
          type="password"
          autoComplete="new-password"
          value={nueva}
          onChange={(e) => setNueva(e.target.value)}
          error={error ?? undefined}
        />
        <div className="flex justify-end">
          <Button type="submit" disabled={enviando}>
            {enviando ? "Guardando…" : "Actualizar"}
          </Button>
        </div>
      </form>

      {resultado && (
        <div className="mt-4 space-y-3 rounded-xl border border-success/40 bg-success-container p-3 text-xs">
          <p className="text-on-surface">{resultado.explain}</p>
          <div className="grid grid-cols-2 gap-3">
            <ResumenRevocacion
              titulo="Sesión"
              revoked={resultado.revocation.session.revoked}
              segundos={resultado.revocation.session.effectiveInSeconds}
            />
            <ResumenRevocacion
              titulo="JWT"
              revoked={resultado.revocation.jwt.revoked}
              segundos={resultado.revocation.jwt.effectiveInSeconds}
            />
          </div>
        </div>
      )}
    </section>
  );
}

function ResumenRevocacion({
  titulo,
  revoked,
  segundos,
}: {
  titulo: string;
  revoked: string[];
  segundos: number;
}) {
  return (
    <div className="rounded-lg bg-surface-container-high p-2.5">
      <p className="font-medium text-on-surface">{titulo}</p>
      <p className={`font-mono text-base ${segundos === 0 ? "text-success" : "text-brand-yellow"}`}>
        {segundos === 0 ? "inmediato" : `≤ ${segundos}s`}
      </p>
      <ul className="mt-1 space-y-0.5 font-mono text-[10px] text-on-surface-variant">
        {revoked.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}
