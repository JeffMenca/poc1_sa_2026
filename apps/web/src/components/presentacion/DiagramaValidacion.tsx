/**
 * What the server does on every request, in both modes.
 *
 * The travelling dot is SVG `animateMotion`, so the diagram animates with no
 * JavaScript at all.
 */

function Caja({
  x,
  y,
  ancho = 108,
  etiqueta,
  detalle,
  color = "var(--outline-variant)",
  apagada = false,
}: {
  x: number;
  y: number;
  ancho?: number;
  etiqueta: string;
  detalle?: string;
  color?: string;
  apagada?: boolean;
}) {
  return (
    <g opacity={apagada ? 0.32 : 1}>
      <rect
        x={x}
        y={y}
        width={ancho}
        height={46}
        rx={10}
        fill="var(--surface-container-high)"
        stroke={color}
        strokeWidth="1.2"
        strokeDasharray={apagada ? "4 4" : undefined}
      />
      <text
        x={x + ancho / 2}
        y={detalle ? y + 20 : y + 27}
        textAnchor="middle"
        fill="var(--on-surface)"
        fontSize="12"
        fontFamily="var(--font-roboto)"
      >
        {etiqueta}
      </text>
      {detalle && (
        <text
          x={x + ancho / 2}
          y={y + 34}
          textAnchor="middle"
          fill="var(--on-surface-variant)"
          fontSize="10"
          fontFamily="var(--font-roboto-mono)"
        >
          {detalle}
        </text>
      )}
    </g>
  );
}

function Flecha({
  desde,
  hasta,
  y,
  texto,
  color = "var(--outline-variant)",
  animada = false,
}: {
  desde: number;
  hasta: number;
  y: number;
  texto?: string;
  color?: string;
  animada?: boolean;
}) {
  return (
    <g>
      <line
        x1={desde}
        y1={y}
        x2={hasta - 6}
        y2={y}
        stroke={color}
        strokeWidth="1.4"
        className={animada ? "flujo" : undefined}
      />
      <path d={`M${hasta} ${y} l-7 -4 v8 z`} fill={color} />
      {texto && (
        <text
          x={(desde + hasta) / 2}
          y={y - 8}
          textAnchor="middle"
          fill={color}
          fontSize="10"
          fontFamily="var(--font-roboto-mono)"
        >
          {texto}
        </text>
      )}
    </g>
  );
}

export function DiagramaValidacion() {
  return (
    <div className="space-y-3">
      {/* --- Session mode: the request reaches the database --- */}
      <div className="rounded-2xl border border-outline bg-surface-container p-4">
        <p className="mb-1 text-xs font-medium uppercase tracking-wider text-brand-blue">
          Sesión
        </p>
        <svg viewBox="0 0 620 90" className="w-full" role="img" aria-label="Flujo en modo sesión">
          <Caja x={0} y={22} etiqueta="Navegador" detalle="cookie" color="var(--brand-blue)" />
          <Flecha desde={112} hasta={216} y={45} texto="poc_sid" color="var(--brand-blue)" animada />
          <Caja x={220} y={22} etiqueta="Servidor" detalle="api-1 / api-2" />
          <Flecha desde={332} hasta={436} y={45} texto="SELECT" color="var(--brand-blue)" animada />
          <Caja x={440} y={22} ancho={120} etiqueta="Postgres" detalle="tabla sessions" color="var(--brand-blue)" />

          {/* The data travels there and back: that round trip is the cost */}
          <circle r="4" fill="var(--brand-blue)">
            <animateMotion
              dur="2.6s"
              repeatCount="indefinite"
              path="M112,45 L440,45 L440,72 L112,72 Z"
              keyPoints="0;0.5;1"
              keyTimes="0;0.55;1"
              calcMode="linear"
            />
          </circle>

          <text x="276" y="84" textAnchor="middle" fill="var(--on-surface-variant)" fontSize="10">
            1 consulta por petición
          </text>
        </svg>
      </div>

      {/* --- JWT mode: the database never gets involved --- */}
      <div className="rounded-2xl border border-outline bg-surface-container p-4">
        <p className="mb-1 text-xs font-medium uppercase tracking-wider text-brand-yellow">JWT</p>
        <svg viewBox="0 0 620 90" className="w-full" role="img" aria-label="Flujo en modo JWT">
          <Caja x={0} y={22} etiqueta="Navegador" detalle="token" color="var(--brand-yellow)" />
          <Flecha desde={112} hasta={216} y={45} texto="Bearer" color="var(--brand-yellow)" animada />
          <Caja x={220} y={22} etiqueta="Servidor" detalle="verifica firma" color="var(--brand-yellow)" />
          <Caja x={440} y={22} ancho={120} etiqueta="Postgres" detalle="sin usar" apagada />

          {/* Verification resolves on the server: it goes no further */}
          <circle cx="376" cy="45" r="18" fill="var(--brand-yellow)" opacity="0.14" className="late" />
          <path
            d="M368 45l5 5 9-10"
            fill="none"
            stroke="var(--brand-yellow)"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <text x="376" y="78" textAnchor="middle" fill="var(--brand-yellow)" fontSize="9" fontFamily="var(--font-roboto-mono)">
            firma ok
          </text>

          <text x="276" y="84" textAnchor="middle" fill="var(--on-surface-variant)" fontSize="10">
            0 consultas por petición
          </text>
        </svg>
      </div>
    </div>
  );
}
