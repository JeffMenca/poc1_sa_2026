"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AuthCard } from "@/components/AuthCard";
import { AvisoApiCaida } from "@/components/AvisoApiCaida";
import { AuthModeDetalle, AuthModeToggle } from "@/components/AuthModeSwitch";
import { Input } from "@/components/Input";
import { Button } from "@/components/Button";
import { ApiError } from "@/lib/apiClient";
import { useAuth } from "@/lib/AuthProvider";

/** Seeded by the API — see apps/api/src/db/seed.ts. */
const CUENTAS = [
  { etiqueta: "Administrador", email: "admin@poc.com", password: "Admin12345" },
  { etiqueta: "Usuario", email: "ana@poc.com", password: "Usuario1234" },
  { etiqueta: "Bloqueado", email: "diego@poc.com", password: "Usuario1234" },
];

export default function LoginPage() {
  const router = useRouter();
  const { login, user, ready } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<ApiError | null>(null);
  const [enviando, setEnviando] = useState(false);

  // A valid credential already means there is nothing to log in to.
  useEffect(() => {
    if (ready && user) {
      router.replace(user.role === "admin" ? "/dashboard/admin" : "/dashboard/usuario");
    }
  }, [ready, user, router]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      const logueado = await login(email, password);
      router.push(logueado.role === "admin" ? "/dashboard/admin" : "/dashboard/usuario");
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError(0, "internal_error", "Error de red."));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <AuthCard ancho="ancho">
      <AvisoApiCaida />

      {/* Title and switch share a row so everything fits without scrolling,
          down to 1366x768 on a projector. */}
      <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between md:gap-8">
        <div className="min-w-0">
          <h1 className="text-2xl font-normal text-on-surface">Iniciar sesión</h1>
          <p className="mt-1 text-sm text-on-surface-variant">
            La aplicación es la misma en los dos métodos. Lo que cambia es cómo se emite, se
            valida y se revoca tu credencial.
          </p>
        </div>
        <div className="w-full shrink-0 md:w-96">
          <AuthModeToggle />
        </div>
      </header>

      {/* Form on the left, consequences of the mode on the right. */}
      <div className="mt-6 grid gap-6 md:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <form onSubmit={handleSubmit} noValidate className="flex flex-col">
          <div className="flex flex-col gap-5">
            <Input
              label="Correo electrónico"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Input
              label="Contraseña"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-error/40 bg-error-container p-3">
              <p className="text-sm font-medium text-error">{error.message}</p>
              {error.explain && (
                <p className="mt-1 text-xs text-on-surface-variant">{error.explain}</p>
              )}
            </div>
          )}

          <div className="mt-4 flex items-center justify-between gap-4">
            <Link
              href="/recuperar-password"
              className="text-sm font-medium text-primary hover:underline"
            >
              ¿Olvidaste tu contraseña?
            </Link>
            <Button type="submit" disabled={enviando}>
              {enviando ? "Verificando…" : "Siguiente"}
            </Button>
          </div>

          {/* Seeded credentials: this is a classroom POC, not a real app. */}
          <div className="mt-8">
            <div className="mb-4 flex items-center justify-between gap-3 border-b border-outline pb-4">
              <p className="text-xs text-on-surface-variant">
                ¿Quieres entender la comparación primero?
              </p>
              <Link
                href="/presentacion"
                className="shrink-0 rounded-full border border-outline px-3 py-1.5 text-xs text-primary transition-colors hover:border-primary"
              >
                Ver la explicación →
              </Link>
            </div>
            <p className="text-xs uppercase tracking-wide text-on-surface-variant">
              Cuentas de prueba
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {CUENTAS.map((cuenta) => (
                <button
                  key={cuenta.email}
                  type="button"
                  onClick={() => {
                    setEmail(cuenta.email);
                    setPassword(cuenta.password);
                  }}
                  className="rounded-full border border-outline px-3 py-1.5 text-xs text-on-surface-variant transition-colors hover:border-primary hover:text-primary"
                >
                  {cuenta.etiqueta}
                </button>
              ))}
            </div>
          </div>
        </form>

        <AuthModeDetalle />
      </div>
    </AuthCard>
  );
}
