import { GoogleBar, GoogleMark } from "./GoogleBar";

export function Logo() {
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex items-center gap-2.5">
        <GoogleMark />
        <span className="text-2xl font-normal tracking-tight text-on-surface">
          Software avanzado
        </span>
      </div>
      <GoogleBar className="w-16" />
    </div>
  );
}
