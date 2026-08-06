"use client";

import Link from "next/link";
import { Suspense, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { AuthCard } from "@/components/AuthCard";
import { Input } from "@/components/Input";
import { Button } from "@/components/Button";
import { ApiError, api } from "@/lib/apiClient";

interface RespuestaReset {
  explain: string;
  revocation: {
    session: { revoked: string[]; effectiveInSeconds: number };
    jwt: { revoked: string[]; effectiveInSeconds: number };
    worstCaseSeconds: number;
  };
}

export default function RestablecerPage() {
  return (
    <Suspense fallback={null}>
      <Formulario />
    </Suspense>
  );
}

function Formulario() {
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [resultado, setResultado] = useState<RespuestaReset | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      setResultado(
        await api<RespuestaReset>("/api/auth/reset-password", {
          method: "POST",
          body: { token, newPassword: password },
        }),
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Error de red.");
    } finally {
      setEnviando(false);
    }
  }

  if (resultado) {
    return (
      <AuthCard>
        <h1 className="text-2xl font-normal text-on-surface">Contraseña actualizada</h1>
        <p className="mt-2 text-sm text-on-surface-variant">{resultado.explain}</p>

        <div className="mt-6 grid grid-cols-2 gap-3 text-xs">
          <Resumen
            titulo="Sesión"
            segundos={resultado.revocation.session.effectiveInSeconds}
            cantidad={resultado.revocation.session.revoked.length}
          />
          <Resumen
            titulo="JWT"
            segundos={resultado.revocation.jwt.effectiveInSeconds}
            cantidad={resultado.revocation.jwt.revoked.length}
          />
        </div>

        <div className="mt-8 flex justify-center">
          <Link href="/login">
            <Button>Iniciar sesión</Button>
          </Link>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard>
      <form onSubmit={handleSubmit} noValidate>
        <h1 className="text-2xl font-normal text-on-surface">Nueva contraseña</h1>
        <p className="mt-2 text-sm text-on-surface-variant">
          Mínimo 10 caracteres, con mayúsculas, minúsculas y números. Al guardarla se cierran todas
          las sesiones abiertas.
        </p>

        {!token && (
          <p className="mt-4 rounded-xl border border-error/40 bg-error-container p-3 text-xs text-error">
            Falta el token del enlace. Vuelve a pedir la recuperación.
          </p>
        )}

        <div className="mt-8">
          <Input
            label="Contraseña nueva"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={error ?? undefined}
          />
        </div>

        <div className="mt-10 flex items-center justify-between">
          <Link href="/login" className="text-sm font-medium text-primary hover:underline">
            Volver
          </Link>
          <Button type="submit" disabled={enviando || !token}>
            {enviando ? "Guardando…" : "Guardar"}
          </Button>
        </div>
      </form>
    </AuthCard>
  );
}

function Resumen({
  titulo,
  segundos,
  cantidad,
}: {
  titulo: string;
  segundos: number;
  cantidad: number;
}) {
  return (
    <div className="rounded-xl border border-outline bg-surface-container-high p-3">
      <p className="font-medium text-on-surface">{titulo}</p>
      <p className={`font-mono text-lg ${segundos === 0 ? "text-success" : "text-brand-yellow"}`}>
        {segundos === 0 ? "inmediato" : `≤ ${segundos}s`}
      </p>
      <p className="text-on-surface-variant">{cantidad} credencial(es) revocada(s)</p>
    </div>
  );
}
