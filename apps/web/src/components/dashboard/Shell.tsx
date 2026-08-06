"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { GoogleBar, GoogleMark } from "@/components/GoogleBar";
import { useAuth } from "@/lib/AuthProvider";

/**
 * Private-area frame. Client-side route protection is UX only: the API
 * validates the credential on every request. Hiding a button authorises nothing.
 */
export function DashboardShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { ready, user, mode, logout, logoutAll } = useAuth();
  const [menuAbierto, setMenuAbierto] = useState(false);

  useEffect(() => {
    if (ready && !user) router.replace("/login");
  }, [ready, user, router]);

  if (!ready || !user) return null;

  return (
    <div className="flex min-h-screen flex-col">
      <GoogleBar className="h-0.75 rounded-none" />

      <header className="flex h-16 items-center gap-4 border-b border-outline bg-surface-container-high px-4 sm:px-6">
        <div className="flex items-center gap-2">
          <GoogleMark size={22} />
          <span className="text-lg text-on-surface">Software avanzado</span>
        </div>

        {/* Permanent reminder of the mode in use. */}
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-medium ${
            mode === "jwt"
              ? "bg-brand-yellow/15 text-brand-yellow"
              : "bg-brand-blue/15 text-brand-blue"
          }`}
        >
          {mode === "jwt" ? "JWT" : "Sesión"}
        </span>

        <nav className="hidden gap-1 sm:flex">
          <Link
            href="/presentacion"
            className="rounded-full px-3 py-1.5 text-sm text-on-surface-variant hover:bg-primary-container hover:text-primary"
          >
            Explicación
          </Link>
        </nav>

        {user.role === "admin" && (
          <nav className="hidden gap-1 sm:flex">
            <Link
              href="/dashboard/admin"
              className="rounded-full px-3 py-1.5 text-sm text-on-surface-variant hover:bg-primary-container hover:text-primary"
            >
              Usuarios
            </Link>
            <Link
              href="/dashboard/usuario"
              className="rounded-full px-3 py-1.5 text-sm text-on-surface-variant hover:bg-primary-container hover:text-primary"
            >
              Mi cuenta
            </Link>
          </nav>
        )}

        <div className="relative ml-auto">
          <button
            onClick={() => setMenuAbierto((v) => !v)}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-sm font-medium text-surface"
            aria-label="Cuenta"
          >
            {user.nombre.charAt(0).toUpperCase()}
          </button>

          {menuAbierto && (
            <div className="absolute right-0 top-11 z-10 w-72 rounded-2xl border border-outline bg-surface-container-high py-4 shadow-lg">
              <div className="px-4 pb-3">
                <p className="text-sm font-medium text-on-surface">{user.nombre}</p>
                <p className="text-xs text-on-surface-variant">{user.email}</p>
                <p className="mt-1 text-xs text-on-surface-variant">
                  {user.role === "admin" ? "Administrador" : "Usuario"}
                </p>
              </div>

              <div className="space-y-1 border-t border-outline px-2 pt-2">
                {/* Revokes this device's credential only. */}
                <button
                  onClick={async () => {
                    await logout();
                    router.replace("/login");
                  }}
                  className="w-full rounded-lg px-3 py-2 text-left text-sm text-on-surface hover:bg-primary-container"
                >
                  Cerrar sesión
                  <span className="block text-xs text-on-surface-variant">
                    solo este dispositivo
                  </span>
                </button>

                {/* Global revocation: the "my account was stolen" case. */}
                <button
                  onClick={async () => {
                    await logoutAll();
                    router.replace("/login");
                  }}
                  className="w-full rounded-lg px-3 py-2 text-left text-sm text-error hover:bg-error-container"
                >
                  Cerrar en todos los dispositivos
                  <span className="block text-xs text-on-surface-variant">
                    revoca sesiones y refresh tokens
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      <main className="min-w-0 flex-1 p-6 md:p-8">{children}</main>
    </div>
  );
}
