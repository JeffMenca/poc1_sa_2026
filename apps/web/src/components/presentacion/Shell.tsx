"use client";

import Link from "next/link";
import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { GoogleBar, GoogleMark } from "@/components/GoogleBar";
import { usePuntero } from "@/components/PunteroPresentacion";
import { DIAPOSITIVAS, indiceDe } from "@/lib/presentacion";

/**
 * Frame for the presentation routes: progress bar, previous/next and arrow-key
 * navigation, so the whole video is recorded by moving through the app.
 */
export function PresentacionShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const indice = indiceDe(pathname);
  const [punteroActivo, alternarPuntero] = usePuntero();
  const anterior = DIAPOSITIVAS[indice - 1];
  const siguiente = DIAPOSITIVAS[indice + 1];

  // Arrow keys: recording with the keyboard keeps the cursor out of frame.
  useEffect(() => {
    function alPresionar(evento: KeyboardEvent) {
      if (evento.target instanceof HTMLInputElement) return;
      if (evento.key === "ArrowRight" && siguiente) router.push(siguiente.href);
      if (evento.key === "ArrowLeft" && anterior) router.push(anterior.href);
    }
    window.addEventListener("keydown", alPresionar);
    return () => window.removeEventListener("keydown", alPresionar);
  }, [router, anterior, siguiente]);

  return (
    <div className="flex min-h-screen flex-col">
      <GoogleBar className="h-0.75 rounded-none" />

      <header className="sticky top-0 z-20 flex h-14 items-center gap-4 border-b border-outline bg-surface/90 px-4 backdrop-blur-md sm:px-8">
        <Link href="/presentacion" className="flex items-center gap-2">
          <GoogleMark size={20} />
          <span className="text-sm text-on-surface-variant">Sesiones vs JWT</span>
        </Link>

        {/* Progress: one dot per slide */}
        <nav className="ml-auto hidden items-center gap-1.5 md:flex">
          {DIAPOSITIVAS.map((d, i) => (
            <Link
              key={d.slug}
              href={d.href}
              title={d.titulo}
              className={`h-1.5 rounded-full transition-all ${
                i === indice
                  ? "w-8 bg-primary"
                  : i < indice
                    ? "w-4 bg-outline-variant"
                    : "w-4 bg-outline hover:bg-outline-variant"
              }`}
            />
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2 md:ml-4">
          <button
            onClick={alternarPuntero}
            title="Resalta el cursor para grabar (Shift+P)"
            className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${
              punteroActivo
                ? "border-primary bg-primary-container text-primary"
                : "border-outline text-on-surface-variant hover:border-primary hover:text-primary"
            }`}
          >
            Puntero
          </button>
          <Link
            href="/login"
            className="rounded-full border border-outline px-3 py-1.5 text-xs text-on-surface-variant transition-colors hover:border-primary hover:text-primary"
          >
            Ir a la demo
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-10 sm:px-8">{children}</main>

      <footer className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-5 pb-10 sm:px-8">
        {anterior ? (
          <Link
            href={anterior.href}
            className="group flex items-center gap-2 text-sm text-on-surface-variant transition-colors hover:text-primary"
          >
            <span className="transition-transform group-hover:-translate-x-1">←</span>
            {anterior.titulo}
          </Link>
        ) : (
          <span />
        )}

        {siguiente ? (
          <Link
            href={siguiente.href}
            className="group flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-surface transition-colors hover:bg-primary-hover"
          >
            {siguiente.titulo}
            <span className="transition-transform group-hover:translate-x-1">→</span>
          </Link>
        ) : (
          <Link
            href="/login"
            className="rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-surface transition-colors hover:bg-primary-hover"
          >
            Probar la demo →
          </Link>
        )}
      </footer>
    </div>
  );
}
