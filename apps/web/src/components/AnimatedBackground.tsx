export function AnimatedBackground() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
      <span className="blob blob-blue" />
      <span className="blob blob-red" />
      <span className="blob blob-yellow" />
      <span className="blob blob-green" />
    </div>
  );
}
