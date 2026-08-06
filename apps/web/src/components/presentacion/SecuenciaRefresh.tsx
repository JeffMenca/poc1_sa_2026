import { Aparece } from "./Piezas";

/**
 * The silent refresh as the user's own console shows it: three requests, no
 * interruption. Reproduced here so the slide matches what the demo prints.
 */
const PASOS = [
  {
    hora: "17:42:03",
    estado: "401",
    ok: false,
    metodo: "GET",
    ruta: "/api/auth/me",
    nota: "el token venció",
  },
  {
    hora: "17:42:03",
    estado: "200",
    ok: true,
    metodo: "POST",
    ruta: "/api/auth/refresh",
    nota: "pide uno nuevo, solo",
  },
  {
    hora: "17:42:03",
    estado: "200",
    ok: true,
    metodo: "GET",
    ruta: "/api/auth/me",
    nota: "reintenta, y funciona",
  },
];

export function SecuenciaRefresh() {
  return (
    <div className="rounded-2xl border border-outline bg-[#1b1c1e] p-5">
      <p className="mb-3 text-xs uppercase tracking-wider text-on-surface-variant">
        Consola de red
      </p>

      <ul className="space-y-2 font-mono text-[13px]">
        {PASOS.map((paso, i) => (
          <Aparece key={i} orden={i * 3 + 1}>
            <li className="flex flex-wrap items-baseline gap-x-3">
              <span className="text-on-surface-variant">{paso.hora}</span>
              <span className={paso.ok ? "text-success" : "text-error"}>{paso.estado}</span>
              <span className="text-on-surface">
                {paso.metodo} {paso.ruta}
              </span>
              <span className="font-sans text-xs text-on-surface-variant">← {paso.nota}</span>
            </li>
          </Aparece>
        ))}
      </ul>

      <Aparece orden={10}>
        <p className="mt-4 border-t border-outline pt-3 text-sm text-on-surface">
          Tres peticiones, y el usuario{" "}
          <strong className="font-medium text-success">no vio absolutamente nada</strong>.
        </p>
      </Aparece>
    </div>
  );
}
