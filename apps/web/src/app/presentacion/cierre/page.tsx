import Link from "next/link";
import { GoogleBar } from "@/components/GoogleBar";
import { Aparece, Etiqueta, TituloSlide } from "@/components/presentacion/Piezas";

const VEREDICTOS = [
  { punto: "Seguridad", color: "var(--brand-red)", gana: "Sesiones" },
  { punto: "Escalabilidad", color: "var(--brand-blue)", gana: "JWT" },
  { punto: "Revocación", color: "var(--brand-yellow)", gana: "Sesiones" },
  { punto: "Experiencia", color: "var(--brand-green)", gana: "Empate" },
];

export default function CierrePage() {
  return (
    <div className="space-y-8">
      <TituloSlide numero="Conclusión" titulo="No hay un ganador absoluto" />

      <div className="grid gap-3 sm:grid-cols-4">
        {VEREDICTOS.map((v, i) => (
          <Aparece key={v.punto} orden={1 + i}>
            <div className="rounded-2xl border border-outline bg-surface-container p-5">
              <span className="mb-3 block h-1 w-8 rounded-full" style={{ backgroundColor: v.color }} />
              <p className="text-xs text-on-surface-variant">{v.punto}</p>
              <p className="mt-1 text-base font-medium" style={{ color: v.color }}>
                {v.gana}
              </p>
            </div>
          </Aparece>
        ))}
      </div>

      <Etiqueta orden={5}>Cuándo usar cada uno</Etiqueta>

      <div className="grid gap-4 md:grid-cols-2">
        <Aparece orden={6}>
          <div className="h-full rounded-2xl border border-brand-blue/40 bg-brand-blue/5 p-5">
            <p className="text-sm font-medium text-brand-blue">Sesiones</p>
            <ul className="mt-3 space-y-2 text-sm text-on-surface-variant">
              <li>Aplicación web con navegador</li>
              <li>Cortar accesos al instante</li>
              <li>Un monolito con un Redis cerca</li>
            </ul>
          </div>
        </Aparece>

        <Aparece orden={7}>
          <div className="h-full rounded-2xl border border-brand-yellow/40 bg-brand-yellow/5 p-5">
            <p className="text-sm font-medium text-brand-yellow">JWT</p>
            <ul className="mt-3 space-y-2 text-sm text-on-surface-variant">
              <li>El cliente no es un navegador</li>
              <li>Muchos servicios sin base central</li>
              <li>Toleras segundos para revocar</li>
            </ul>
          </div>
        </Aparece>
      </div>

      <Aparece orden={8}>
        <div className="rounded-2xl border border-primary/30 bg-primary-container/40 p-6">
          <p className="text-xs uppercase tracking-[0.2em] text-primary">
            Lo que usa la industria
          </p>
          <p className="mt-3 text-lg leading-relaxed text-on-surface">
            Access token JWT corto + refresh token guardado en la base. Validación barata, y un
            punto donde todavía puedes cortar el acceso.
          </p>
          <div className="mt-5 w-24">
            <GoogleBar />
          </div>
        </div>
      </Aparece>

      <Aparece orden={9}>
        <div className="flex flex-wrap gap-3 pt-2">
          <Link
            href="/login"
            className="rounded-full bg-primary px-6 py-3 text-sm font-medium text-surface transition-colors hover:bg-primary-hover"
          >
            Ir a la demo →
          </Link>
          <Link
            href="/presentacion"
            className="rounded-full border border-outline px-6 py-3 text-sm text-on-surface-variant transition-colors hover:border-primary hover:text-primary"
          >
            Volver al inicio
          </Link>
        </div>
      </Aparece>
    </div>
  );
}
