/**
 * The revocation window, drawn to scale.
 *
 * An administrator blocks a user at t=0. The session bar stops there; the JWT
 * bar keeps going until the token expires. That gap is the whole argument.
 */
export function LineaDeTiempo() {
  const marcas = [0, 15, 30, 45, 60];

  return (
    <div className="rounded-2xl border border-outline bg-surface-container p-5">
      <div className="flex items-baseline justify-between">
        <p className="text-sm text-on-surface">Un admin bloquea al usuario en el segundo 0</p>
        <p className="font-mono text-xs text-on-surface-variant">acceso todavía válido →</p>
      </div>

      <div className="mt-6 space-y-5">
        <Barra
          etiqueta="Sesión"
          color="var(--brand-blue)"
          anchoPorcentaje={1.5}
          resultado="afuera al instante"
          tono="ok"
          orden={1}
        />
        <Barra
          etiqueta="JWT"
          color="var(--brand-yellow)"
          anchoPorcentaje={100}
          resultado="sigue entrando 60 s"
          tono="alerta"
          orden={2}
        />
        <Barra
          etiqueta="JWT estricto"
          color="var(--brand-green)"
          anchoPorcentaje={1.5}
          resultado="afuera al instante, +1 consulta por petición"
          tono="ok"
          orden={3}
        />
      </div>

      {/* Time axis */}
      <div className="relative mt-6 ml-[104px] border-t border-outline pt-2">
        {marcas.map((s) => (
          <span
            key={s}
            className="absolute -top-1 font-mono text-[10px] text-on-surface-variant"
            style={{ left: `${(s / 60) * 100}%`, transform: "translateX(-50%)" }}
          >
            <span className="mb-1 block h-1.5 w-px bg-outline-variant" />
            {s}s
          </span>
        ))}
      </div>
    </div>
  );
}

function Barra({
  etiqueta,
  color,
  anchoPorcentaje,
  resultado,
  tono,
  orden,
}: {
  etiqueta: string;
  color: string;
  anchoPorcentaje: number;
  resultado: string;
  tono: "ok" | "alerta";
  orden: number;
}) {
  const ancho = Math.max(anchoPorcentaje, 1.5);
  const adentro = ancho > 60;

  return (
    <div className="flex items-center gap-3">
      <span className="w-[92px] shrink-0 text-right text-xs" style={{ color }}>
        {etiqueta}
      </span>

      <div className="relative h-7 flex-1 overflow-hidden rounded-md bg-surface-container-high">
        <div
          className="crece-x h-full rounded-md"
          style={
            {
              width: `${ancho}%`,
              backgroundColor: color,
              opacity: 0.75,
              "--d": `${orden * 0.15}s`,
            } as React.CSSProperties
          }
        />
        {/* If the bar takes up most of the width, the label goes inside; otherwise to its right. */}
        {adentro ? (
          <span className="absolute top-1/2 right-3 -translate-y-1/2 whitespace-nowrap text-xs font-medium text-surface">
            {resultado}
          </span>
        ) : (
          <span
            className={`absolute top-1/2 -translate-y-1/2 whitespace-nowrap pl-2 text-xs ${
              tono === "ok" ? "text-success" : "text-brand-yellow"
            }`}
            style={{ left: `${ancho}%` }}
          >
            {resultado}
          </span>
        )}
      </div>
    </div>
  );
}
