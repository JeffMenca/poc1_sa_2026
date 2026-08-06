const SEGMENTS = [
  "var(--brand-blue)",
  "var(--brand-red)",
  "var(--brand-yellow)",
  "var(--brand-green)",
];

export function GoogleBar({ className = "" }: { className?: string }) {
  return (
    <div className={`flex h-1 w-full overflow-hidden rounded-full ${className}`}>
      {SEGMENTS.map((color) => (
        <span key={color} className="flex-1" style={{ backgroundColor: color }} />
      ))}
    </div>
  );
}

export function GoogleMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
      <rect width="13" height="13" x="0" y="0" rx="3" fill="var(--brand-blue)" />
      <rect width="13" height="13" x="15" y="0" rx="3" fill="var(--brand-red)" />
      <rect width="13" height="13" x="0" y="15" rx="3" fill="var(--brand-green)" />
      <rect width="13" height="13" x="15" y="15" rx="3" fill="var(--brand-yellow)" />
    </svg>
  );
}
