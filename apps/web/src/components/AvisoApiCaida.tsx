"use client";

import { useAuth } from "@/lib/AuthProvider";

/**
 * Shown when the API cannot be reached. Without it the app just sits there
 * with an empty form and no explanation — the worst thing that can happen
 * while recording.
 */
export function AvisoApiCaida() {
  const { ready, apiEnLinea } = useAuth();

  if (!ready || apiEnLinea) return null;

  return (
    <div className="mb-6 rounded-2xl border border-error/40 bg-error-container p-4">
      <p className="text-sm font-medium text-error">La API no responde</p>
      <p className="mt-1 text-xs text-on-surface-variant">
        Levanta la infraestructura y recarga esta página:
      </p>
      <code className="mt-2 block rounded-lg bg-surface-container-high px-3 py-2 font-mono text-xs text-on-surface">
        npm run infra:up
      </code>
      <p className="mt-2 text-xs text-on-surface-variant">
        La explicación en <span className="font-mono">/presentacion</span> funciona sin la API.
      </p>
    </div>
  );
}
