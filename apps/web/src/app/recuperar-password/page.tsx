"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AuthCard } from "@/components/AuthCard";
import { Input } from "@/components/Input";
import { Button } from "@/components/Button";
import { ApiError, api } from "@/lib/apiClient";

interface RespuestaOlvido {
  message: string;
  explain: string;
  /** Outside production only; a real app emails this. */
  devToken?: string;
}

export default function RecuperarPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [respuesta, setRespuesta] = useState<RespuestaOlvido | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      setRespuesta(
        await api<RespuestaOlvido>("/api/auth/forgot-password", {
          method: "POST",
          body: { email },
        }),
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Error de red.");
    } finally {
      setEnviando(false);
    }
  }

  if (respuesta) {
    return (
      <AuthCard>
        <div className="flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-success-container">
            <MailIcon />
          </div>
          <h1 className="mt-6 text-2xl font-normal text-on-surface">Revisa tu correo</h1>
          <p className="mt-2 text-sm text-on-surface-variant">{respuesta.message}</p>
        </div>

        {/* Same response whether or not the account exists. */}
        <p className="mt-6 rounded-xl border border-outline bg-surface-container-high p-3 text-xs text-on-surface-variant">
          {respuesta.explain}
        </p>

        {respuesta.devToken && (
          <div className="mt-4 rounded-xl border border-brand-yellow/40 bg-brand-yellow/10 p-3">
            <p className="text-xs font-medium text-brand-yellow">
              Atajo de desarrollo (no existe en producción)
            </p>
            <p className="mt-1 text-xs text-on-surface-variant">
              El enlace se enviaría por correo. Acá se devuelve para poder seguir la demo:
            </p>
            <Link
              href={`/restablecer?token=${respuesta.devToken}`}
              className="mt-2 block break-all font-mono text-xs text-primary hover:underline"
            >
              /restablecer?token={respuesta.devToken.slice(0, 24)}…
            </Link>
          </div>
        )}

        <div className="mt-8 flex justify-center">
          <Link href="/login">
            <Button>Volver a iniciar sesión</Button>
          </Link>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard>
      <form onSubmit={handleSubmit} noValidate>
        <h1 className="text-2xl font-normal text-on-surface">Recuperar contraseña</h1>
        <p className="mt-2 text-sm text-on-surface-variant">
          Te enviamos un enlace de un solo uso, válido por 15 minutos.
        </p>

        <div className="mt-8">
          <Input
            label="Correo electrónico"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={error ?? undefined}
          />
        </div>

        <div className="mt-10 flex items-center justify-between">
          <Link href="/login" className="text-sm font-medium text-primary hover:underline">
            Volver
          </Link>
          <Button type="submit" disabled={enviando}>
            {enviando ? "Enviando…" : "Enviar enlace"}
          </Button>
        </div>
      </form>
    </AuthCard>
  );
}

function MailIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M3 6.5C3 5.67 3.67 5 4.5 5h15c.83 0 1.5.67 1.5 1.5v11c0 .83-.67 1.5-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-11Z"
        stroke="var(--success)"
        strokeWidth="1.5"
      />
      <path d="M4 6.5 12 13l8-6.5" stroke="var(--success)" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
