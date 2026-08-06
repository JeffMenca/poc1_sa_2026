import type { ReactNode } from "react";

/** Staggered entrance. `orden` becomes the animation delay. */
export function Aparece({
  orden = 0,
  className = "",
  children,
}: {
  orden?: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`aparece ${className}`} style={{ "--d": `${orden * 0.09}s` } as React.CSSProperties}>
      {children}
    </div>
  );
}

export function TituloSlide({
  numero,
  titulo,
  pregunta,
  color = "var(--primary)",
}: {
  numero?: string;
  titulo: string;
  pregunta?: string;
  color?: string;
}) {
  return (
    <Aparece>
      <header className="mb-8">
        {numero && (
          <p className="mb-2 font-mono text-xs uppercase tracking-[0.2em]" style={{ color }}>
            {numero}
          </p>
        )}
        <h1 className="text-3xl font-normal text-on-surface sm:text-4xl">{titulo}</h1>
        {pregunta && (
          <p className="mt-3 max-w-2xl text-lg text-on-surface-variant">{pregunta}</p>
        )}
        <div className="mt-5 h-0.5 w-16 rounded-full" style={{ backgroundColor: color }} />
      </header>
    </Aparece>
  );
}

/** Side-by-side comparison. The whole presentation leans on this shape. */
export function Comparacion({
  sesion,
  jwt,
  orden = 1,
}: {
  sesion: { titulo: string; puntos: ReactNode[]; veredicto?: string };
  jwt: { titulo: string; puntos: ReactNode[]; veredicto?: string };
  orden?: number;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Aparece orden={orden}>
        <Columna
          etiqueta="Sesión"
          color="var(--brand-blue)"
          titulo={sesion.titulo}
          puntos={sesion.puntos}
          veredicto={sesion.veredicto}
        />
      </Aparece>
      <Aparece orden={orden + 1}>
        <Columna
          etiqueta="JWT"
          color="var(--brand-yellow)"
          titulo={jwt.titulo}
          puntos={jwt.puntos}
          veredicto={jwt.veredicto}
        />
      </Aparece>
    </div>
  );
}

function Columna({
  etiqueta,
  color,
  titulo,
  puntos,
  veredicto,
}: {
  etiqueta: string;
  color: string;
  titulo: string;
  puntos: ReactNode[];
  veredicto?: string;
}) {
  return (
    <div className="flex h-full flex-col rounded-2xl border border-outline bg-surface-container p-5">
      <div className="flex items-center gap-2">
        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
        <span className="text-xs font-medium uppercase tracking-wider" style={{ color }}>
          {etiqueta}
        </span>
      </div>

      <p className="mt-2 text-base text-on-surface">{titulo}</p>

      <ul className="mt-4 space-y-2.5 text-sm text-on-surface-variant">
        {puntos.map((punto, i) => (
          <li key={i} className="flex gap-2.5">
            <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-outline-variant" />
            <span>{punto}</span>
          </li>
        ))}
      </ul>

      {/* The verdict is not monospace: it is not code, it is the takeaway. */}
      {veredicto && (
        <p className="mt-auto flex items-center gap-2 pt-4 text-sm font-medium" style={{ color }}>
          <span aria-hidden>→</span>
          {veredicto}
        </p>
      )}
    </div>
  );
}

/**
 * Two- or three-word section marker. Replaces the explanatory paragraphs: the
 * argument belongs to the narration, the page only labels what is on screen.
 */
export function Etiqueta({ children, orden = 0 }: { children: ReactNode; orden?: number }) {
  return (
    <Aparece orden={orden}>
      <p className="pt-2 text-xs uppercase tracking-[0.2em] text-on-surface-variant">
        {children}
      </p>
    </Aparece>
  );
}

/** The takeaway of each slide. */
export function Resumen({ children, orden = 6 }: { children: ReactNode; orden?: number }) {
  return (
    <Aparece orden={orden}>
      <aside className="relative overflow-hidden rounded-2xl border border-primary/30 bg-primary-container/40 p-6">
        <p className="mb-2 text-xs uppercase tracking-[0.2em] text-primary">Resumen</p>
        <p className="text-lg leading-relaxed text-on-surface">{children}</p>
      </aside>
    </Aparece>
  );
}

/** Big number with a caption; used for the measured metrics. */
export function Metrica({
  valor,
  etiqueta,
  detalle,
  tono = "normal",
}: {
  valor: string;
  etiqueta: string;
  detalle?: string;
  tono?: "normal" | "bueno" | "malo";
}) {
  const color =
    tono === "bueno" ? "text-success" : tono === "malo" ? "text-error" : "text-on-surface";
  return (
    <div className="rounded-2xl border border-outline bg-surface-container p-5 text-center">
      <p className={`font-mono text-4xl ${color}`}>{valor}</p>
      <p className="mt-1 text-sm text-on-surface">{etiqueta}</p>
      {detalle && <p className="mt-1 text-xs text-on-surface-variant">{detalle}</p>}
    </div>
  );
}

