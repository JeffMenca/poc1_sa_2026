import Link from "next/link";
import { GoogleBar } from "@/components/GoogleBar";
import { Aparece } from "@/components/presentacion/Piezas";
import { DIAPOSITIVAS } from "@/lib/presentacion";

const PUNTOS = DIAPOSITIVAS.filter((d) =>
  ["seguridad", "escalabilidad", "revocacion", "experiencia"].includes(d.slug),
);

export default function PortadaPage() {
  return (
    <div className="py-6">
      <Aparece>
        <p className="font-mono text-xs uppercase tracking-[0.25em] text-on-surface-variant">
          Proof of concept · Software avanzado
        </p>
        <h1 className="mt-4 text-4xl font-normal leading-tight text-on-surface sm:text-6xl">
          Autenticación por <span className="text-brand-blue">sesiones</span>
          <br />
          contra <span className="text-brand-yellow">JWT</span>
        </h1>
        <div className="mt-6 w-28">
          <GoogleBar />
        </div>
      </Aparece>

      <Aparece orden={2}>
        <p className="mt-8 max-w-2xl text-lg text-on-surface-variant">
          Una sola aplicación con un switch que cambia el método. Lo único que cambia es cómo se
          crea, se valida y se anula la credencial.
        </p>
      </Aparece>

      <Aparece orden={3}>
        <p className="mt-10 text-xs uppercase tracking-[0.2em] text-on-surface-variant">
          Cuatro puntos a comparar
        </p>
      </Aparece>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {PUNTOS.map((punto, i) => (
          <Aparece key={punto.slug} orden={4 + i}>
            <Link
              href={punto.href}
              className="group flex h-full flex-col rounded-2xl border border-outline bg-surface-container p-5 transition-colors hover:border-primary/50"
            >
              <div className="flex items-center gap-2.5">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: punto.color }}
                />
                <span className="font-mono text-xs text-on-surface-variant">0{i + 1}</span>
                <span className="text-base text-on-surface">{punto.titulo}</span>
                <span className="ml-auto text-on-surface-variant transition-transform group-hover:translate-x-1">
                  →
                </span>
              </div>
              <p className="mt-2 text-sm text-on-surface-variant">{punto.pregunta}</p>
            </Link>
          </Aparece>
        ))}
      </div>

      <Aparece orden={9}>
        <div className="mt-10">
          <Link
            href="/presentacion/como-funciona"
            className="rounded-full bg-primary px-6 py-3 text-sm font-medium text-surface transition-colors hover:bg-primary-hover"
          >
            Empezar →
          </Link>
        </div>
      </Aparece>
    </div>
  );
}
