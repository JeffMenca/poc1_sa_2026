"use client";

/**
 * The switch, in two pieces so the login can place them separately:
 * `AuthModeToggle` is the segmented control, `AuthModeDetalle` spells out what
 * the choice means across the four axes.
 */

import type { AuthMode } from "@poc/shared";
import { useAuth } from "@/lib/AuthProvider";

interface ModoInfo {
  id: AuthMode;
  titulo: string;
  subtitulo: string;
  credencial: string;
  seguridad: string;
  escalabilidad: string;
  revocacion: string;
  ux: string;
}

const MODOS: ModoInfo[] = [
  {
    id: "session",
    titulo: "Session-Based",
    subtitulo: "estado en el servidor",
    credencial: "Cookie httpOnly con un id opaco",
    seguridad: "El JS de la página no puede leer la credencial (inmune a robo por XSS), pero necesita token CSRF.",
    escalabilidad: "1 lectura a base por request. Exige almacén compartido entre instancias.",
    revocacion: "Inmediata: revocar es un UPDATE de una fila.",
    ux: "Transparente. Se renueva sola con la actividad; el cliente no hace nada.",
  },
  {
    id: "jwt",
    titulo: "JWT",
    subtitulo: "estado en el cliente",
    credencial: "Access token firmado (60 s) + refresh en cookie httpOnly",
    seguridad: "El token es legible por JS: si se guarda mal, un XSS se lo lleva. Sin CSRF en el header Authorization.",
    escalabilidad: "0 lecturas a base: solo se verifica la firma. Cualquier instancia sirve.",
    revocacion: "Diferida: el token vale hasta su exp. Cortar antes exige volver a guardar estado.",
    ux: "Refresh silencioso en segundo plano. Más código en el cliente para que no se note.",
  },
];

/** The segmented control itself. */
export function AuthModeToggle() {
  const { mode, setMode } = useAuth();

  return (
    <div
      role="radiogroup"
      aria-label="Método de autenticación"
      className="grid grid-cols-2 gap-1 rounded-full border border-outline bg-surface-container-high p-1"
    >
      {MODOS.map((m) => {
        const activo = m.id === mode;
        return (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={activo}
            onClick={() => void setMode(m.id)}
            className={`rounded-full px-4 py-2.5 text-sm font-medium transition-colors ${
              activo
                ? "bg-primary text-surface"
                : "text-on-surface-variant hover:bg-primary-container hover:text-primary"
            }`}
          >
            {m.titulo}
          </button>
        );
      })}
    </div>
  );
}

/** What the selected mode implies, along the four axes of the comparison. */
export function AuthModeDetalle() {
  const { mode, tokenStorage, setTokenStorage, jwtStrict, setJwtStrict } = useAuth();
  const info = MODOS.find((m) => m.id === mode)!;

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="rounded-2xl border border-outline bg-surface-container-high p-4">
        <p className="text-xs uppercase tracking-wide text-on-surface-variant">
          {info.subtitulo}
        </p>
        <p className="mt-0.5 text-sm text-on-surface">{info.credencial}</p>

        <dl className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
          <Eje etiqueta="Seguridad" color="var(--brand-red)" valor={info.seguridad} />
          <Eje etiqueta="Escalabilidad" color="var(--brand-blue)" valor={info.escalabilidad} />
          <Eje etiqueta="Revocación" color="var(--brand-yellow)" valor={info.revocacion} />
          <Eje etiqueta="Experiencia" color="var(--brand-green)" valor={info.ux} />
        </dl>
      </div>

      {/* Only meaningful in JWT mode. */}
      {mode === "jwt" && (
        <div className="rounded-2xl border border-outline bg-surface-container-high p-4">
          <p className="text-xs uppercase tracking-wide text-on-surface-variant">
            Opciones de JWT
          </p>

          <div className="mt-1 space-y-1">
            <Opcion
              activo={tokenStorage === "localStorage"}
              onChange={(v) => setTokenStorage(v ? "localStorage" : "memory")}
              titulo="Guardar el token en localStorage"
              detalle={
                tokenStorage === "localStorage"
                  ? "Vulnerable a XSS: queda a la vista en DevTools → Application."
                  : "Recomendado: vive en memoria, se rehidrata con la cookie."
              }
              peligro={tokenStorage === "localStorage"}
            />

            <Opcion
              activo={jwtStrict}
              onChange={setJwtStrict}
              titulo="Verificación estricta en cada request"
              detalle={
                jwtStrict
                  ? "Revocación inmediata, pero +1 consulta a la base por request."
                  : "0 consultas. Un usuario bloqueado entra hasta que expire el token."
              }
            />
          </div>
        </div>
      )}
    </div>
  );
}

function Eje({ etiqueta, valor, color }: { etiqueta: string; valor: string; color: string }) {
  return (
    <div className="flex gap-2.5">
      <span
        aria-hidden
        className="mt-1 h-2 w-2 shrink-0 rounded-full"
        style={{ backgroundColor: color }}
      />
      <div>
        <dt className="font-medium text-on-surface">{etiqueta}</dt>
        <dd className="text-on-surface-variant">{valor}</dd>
      </div>
    </div>
  );
}

function Opcion({
  activo,
  onChange,
  titulo,
  detalle,
  peligro = false,
}: {
  activo: boolean;
  onChange: (value: boolean) => void;
  titulo: string;
  detalle: string;
  peligro?: boolean;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl px-1 py-1.5 hover:bg-primary-container/40">
      <input
        type="checkbox"
        checked={activo}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
      />
      <span className="text-xs">
        <span className={`block font-medium ${peligro ? "text-error" : "text-on-surface"}`}>
          {titulo}
        </span>
        <span className="text-on-surface-variant">{detalle}</span>
      </span>
    </label>
  );
}
