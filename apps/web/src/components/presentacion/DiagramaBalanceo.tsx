/**
 * Two identical servers behind a round-robin balancer.
 *
 * The dots alternate between api-1 and api-2 to show there are no sticky
 * sessions: any request can land anywhere.
 */
export function DiagramaBalanceo() {
  return (
    <div className="rounded-2xl border border-outline bg-surface-container p-5">
      <svg viewBox="0 0 620 210" className="w-full" role="img" aria-label="Balanceo entre dos servidores">
        {/* Browser */}
        <rect x="0" y="82" width="104" height="46" rx="10" fill="var(--surface-container-high)" stroke="var(--outline-variant)" strokeWidth="1.2" />
        <text x="52" y="100" textAnchor="middle" fill="var(--on-surface)" fontSize="12">Navegador</text>
        <text x="52" y="114" textAnchor="middle" fill="var(--on-surface-variant)" fontSize="10" fontFamily="var(--font-roboto-mono)">:3000</text>

        {/* Load balancer */}
        <rect x="164" y="82" width="112" height="46" rx="10" fill="var(--surface-container-high)" stroke="var(--primary)" strokeWidth="1.4" />
        <text x="220" y="100" textAnchor="middle" fill="var(--on-surface)" fontSize="12">Balanceador</text>
        <text x="220" y="114" textAnchor="middle" fill="var(--primary)" fontSize="10" fontFamily="var(--font-roboto-mono)">:8080</text>

        {/* Servers */}
        <rect x="342" y="26" width="104" height="46" rx="10" fill="var(--surface-container-high)" stroke="var(--brand-green)" strokeWidth="1.2" />
        <text x="394" y="49" textAnchor="middle" fill="var(--on-surface)" fontSize="12" fontFamily="var(--font-roboto-mono)">api-1</text>

        <rect x="342" y="138" width="104" height="46" rx="10" fill="var(--surface-container-high)" stroke="var(--brand-green)" strokeWidth="1.2" />
        <text x="394" y="161" textAnchor="middle" fill="var(--on-surface)" fontSize="12" fontFamily="var(--font-roboto-mono)">api-2</text>

        {/* Postgres: the shared state */}
        <rect x="506" y="82" width="112" height="46" rx="10" fill="var(--surface-container-high)" stroke="var(--brand-blue)" strokeWidth="1.2" />
        <text x="562" y="100" textAnchor="middle" fill="var(--on-surface)" fontSize="12">Postgres</text>
        <text x="562" y="114" textAnchor="middle" fill="var(--brand-blue)" fontSize="10" fontFamily="var(--font-roboto-mono)">compartido</text>

        {/* Connections */}
        <line x1="104" y1="105" x2="162" y2="105" stroke="var(--outline-variant)" strokeWidth="1.4" className="flujo" />
        <path d="M276 100 C310 100 310 49 340 49" fill="none" stroke="var(--outline-variant)" strokeWidth="1.4" />
        <path d="M276 110 C310 110 310 161 340 161" fill="none" stroke="var(--outline-variant)" strokeWidth="1.4" />
        <path d="M446 49 C476 49 476 100 504 100" fill="none" stroke="var(--brand-blue)" strokeWidth="1.2" strokeDasharray="3 4" opacity="0.6" />
        <path d="M446 161 C476 161 476 110 504 110" fill="none" stroke="var(--brand-blue)" strokeWidth="1.2" strokeDasharray="3 4" opacity="0.6" />

        {/* Requests alternating: one to api-1, the next to api-2 */}
        <circle r="4.5" fill="var(--primary)">
          <animateMotion dur="3s" repeatCount="indefinite" path="M104,105 L162,105 L276,100 C310,100 310,49 340,49" />
        </circle>
        <circle r="4.5" fill="var(--primary)">
          <animateMotion dur="3s" begin="1.5s" repeatCount="indefinite" path="M104,105 L162,105 L276,110 C310,110 310,161 340,161" />
        </circle>

        <text x="220" y="146" textAnchor="middle" fill="var(--on-surface-variant)" fontSize="10">
          round-robin, sin sticky sessions
        </text>
      </svg>

      <p className="mt-2 text-center text-xs text-on-surface-variant">
        Los dos servidores corren el mismo código. Lo único distinto es su nombre.
      </p>
    </div>
  );
}
