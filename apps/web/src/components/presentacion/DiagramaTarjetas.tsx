import { Aparece } from "./Piezas";

/**
 * The building-pass analogy: same building, two kinds of card.
 * It is the mental model the rest of the presentation keeps referring to.
 */
export function DiagramaTarjetas() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Aparece orden={1}>
        <figure className="h-full rounded-2xl border border-outline bg-surface-container p-5">
          <div className="relative flex aspect-[1.9] w-full flex-col overflow-hidden rounded-xl border border-brand-blue/40 bg-gradient-to-br from-brand-blue/15 to-transparent p-4">
            <p className="text-[10px] uppercase tracking-widest text-brand-blue">Visitante</p>
            <p className="mt-auto font-mono text-3xl tracking-[0.2em] text-on-surface">4821</p>
            <p className="text-[10px] text-on-surface-variant">(nada más impreso)</p>
            <span className="absolute -right-6 -bottom-8 h-20 w-20 rounded-full bg-brand-blue/10 late" />
          </div>

          <figcaption className="mt-4">
            <p className="text-sm font-medium text-on-surface">Sesión: solo un número</p>
            <p className="mt-1 text-sm text-on-surface-variant">
              La información está del lado del edificio.
            </p>
          </figcaption>
        </figure>
      </Aparece>

      <Aparece orden={2}>
        <figure className="h-full rounded-2xl border border-outline bg-surface-container p-5">
          <div className="relative flex aspect-[1.9] w-full flex-col overflow-hidden rounded-xl border border-brand-yellow/40 bg-gradient-to-br from-brand-yellow/15 to-transparent p-4">
            <p className="text-[10px] uppercase tracking-widest text-brand-yellow">Credencial</p>
            <p className="mt-auto text-sm text-on-surface">Ana Torres</p>
            <p className="text-xs text-on-surface-variant">Área: usuario</p>
            <p className="text-xs text-on-surface-variant">Vence: 17:43:03</p>

            {/* The seal: the only thing the guard checks */}
            <svg
              viewBox="0 0 48 48"
              className="absolute right-3 bottom-3 h-11 w-11"
              aria-label="sello"
            >
              <circle
                cx="24"
                cy="24"
                r="19"
                fill="none"
                stroke="var(--brand-yellow)"
                strokeWidth="1.5"
                strokeDasharray="4 3"
              />
              <circle cx="24" cy="24" r="12" fill="var(--brand-yellow)" opacity="0.18" />
              <path
                d="M17 24l5 5 9-10"
                fill="none"
                stroke="var(--brand-yellow)"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
          </div>

          <figcaption className="mt-4">
            <p className="text-sm font-medium text-on-surface">JWT: los datos impresos</p>
            <p className="mt-1 text-sm text-on-surface-variant">
              El guardia solo revisa el sello. No consulta nada.
            </p>
          </figcaption>
        </figure>
      </Aparece>
    </div>
  );
}
