"use client";

/**
 * "Which credential am I using right now": the three numbers that summarise
 * the comparison — seconds left (revocation window), stateful vs stateless,
 * and database reads per request (scalability).
 */

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/AuthProvider";
import { decodeJwtPayload, getAccessToken } from "@/lib/tokenStore";

/** At 2s, the session-mode cutoff reads as immediate on camera. */
const SONDEO_MS = 2000;

export function CredencialCard() {
  const { mode, credential, tokenStorage, jwtStrict, refresh } = useAuth();
  // On by default: an app only discovers it was blocked when it makes a
  // request. Without polling it makes none, and the two modes look the
  // same until someone reloads.
  const [sondeo, setSondeo] = useState(true);
  // `null` until the first tick: Date.now() during server render would cause
  // a hydration mismatch.
  const [ahora, setAhora] = useState<number | null>(null);

  // The countdown is derived from the server's expiry date rather than kept
  // in state and decremented.
  useEffect(() => {
    const id = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const restante = !credential
    ? 0
    : ahora === null
      ? credential.secondsLeft
      : Math.max(0, Math.round((new Date(credential.expiresAt).getTime() - ahora) / 1000));

  // Polling /api/auth/me is what makes blocking, expiry and load balancing
  // visible live.
  useEffect(() => {
    if (!sondeo) return;
    const id = setInterval(() => void refresh(), SONDEO_MS);
    return () => clearInterval(id);
  }, [sondeo, refresh]);

  const token = mode === "jwt" ? getAccessToken() : null;
  const payload = token ? decodeJwtPayload(token) : null;

  return (
    <section className="rounded-2xl border border-outline bg-surface-container p-5">
      <header className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-medium text-on-surface">Credencial actual</h2>
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-medium ${
            mode === "jwt" ? "bg-brand-yellow/15 text-brand-yellow" : "bg-brand-blue/15 text-brand-blue"
          }`}
        >
          {mode === "jwt" ? "JWT" : "Sesión"}
        </span>
      </header>

      {credential ? (
        <>
          <dl className="mt-4 grid grid-cols-3 gap-3 text-center">
            <Metrica
              valor={`${restante}s`}
              etiqueta="vida restante"
              tono={restante < 15 ? "alerta" : "normal"}
            />
            <Metrica
              valor={credential.validation === "stateless" ? "stateless" : "stateful"}
              etiqueta="validación"
            />
            <Metrica
              valor={String(credential.dbReadsForAuth)}
              etiqueta="lecturas a BD"
              tono={credential.dbReadsForAuth === 0 ? "ok" : "normal"}
            />
          </dl>

          <dl className="mt-4 space-y-1.5 text-xs">
            <Dato k="Tipo" v={credential.kind === "jwt-bearer" ? "Bearer token (header)" : "Cookie httpOnly"} />
            <Dato k="Referencia" v={credential.reference} mono />
            <Dato k="Emitida" v={new Date(credential.issuedAt).toLocaleTimeString("es")} />
            <Dato k="Expira" v={new Date(credential.expiresAt).toLocaleTimeString("es")} />
            {mode === "jwt" && (
              <>
                <Dato k="Almacenamiento" v={tokenStorage === "localStorage" ? "localStorage (riesgo XSS)" : "memoria (recomendado)"} />
                <Dato k="Verificación" v={jwtStrict ? "estricta (consulta BD)" : "solo firma"} />
              </>
            )}
          </dl>

          {/* Decoded in the browser with no key at all — hence no secrets inside. */}
          {payload && (
            <details className="mt-4">
              <summary className="cursor-pointer text-xs font-medium text-primary">
                Ver el contenido del token (base64, no cifrado)
              </summary>
              <pre className="mt-2 overflow-x-auto rounded-lg bg-surface-container-high p-3 font-mono text-[11px] leading-relaxed text-on-surface-variant">
                {JSON.stringify(payload, null, 2)}
              </pre>
            </details>
          )}
        </>
      ) : (
        <p className="mt-4 text-xs text-on-surface-variant">Sin credencial.</p>
      )}

      <label className="mt-5 flex cursor-pointer items-center gap-2 border-t border-outline pt-4 text-xs text-on-surface-variant">
        <input
          type="checkbox"
          checked={sondeo}
          onChange={(e) => setSondeo(e.target.checked)}
          className="h-4 w-4 accent-primary"
        />
        <span>
          Sondeo automático cada 2 s
          <span className="mt-0.5 block text-on-surface-variant/70">
            Simula que el usuario está navegando. Sin esto la app no hace peticiones y no se
            entera de nada.
          </span>
        </span>
      </label>
    </section>
  );
}

function Metrica({
  valor,
  etiqueta,
  tono = "normal",
}: {
  valor: string;
  etiqueta: string;
  tono?: "normal" | "ok" | "alerta";
}) {
  const color =
    tono === "alerta" ? "text-error" : tono === "ok" ? "text-success" : "text-on-surface";
  return (
    <div className="rounded-xl bg-surface-container-high py-3">
      <dd className={`font-mono text-lg ${color}`}>{valor}</dd>
      <dt className="mt-0.5 text-[10px] uppercase tracking-wide text-on-surface-variant">
        {etiqueta}
      </dt>
    </div>
  );
}

function Dato({ k, v, mono = false }: { k: string; v: string; mono?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-on-surface-variant">{k}</dt>
      <dd className={`text-right text-on-surface ${mono ? "font-mono" : ""}`}>{v}</dd>
    </div>
  );
}
