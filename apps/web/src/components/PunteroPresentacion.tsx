"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

/**
 * Presentation pointer: a halo that follows the cursor, plus a ring on click.
 *
 * A recorded cursor is a few pixels wide and viewers lose track of it. The halo
 * makes it followable, and the click ring shows *when* something was pressed —
 * which a screen recording otherwise hides completely.
 *
 * Toggle with Shift+P. The preference is remembered.
 */

const CLAVE = "poc.puntero";
/** Higher follows the cursor more tightly; lower trails more. */
const SUAVIZADO = 0.28;

// Preference read with useSyncExternalStore: it is state external to the
// React tree, so no setState inside an effect is needed.
const oyentes = new Set<() => void>();

function suscribir(oyente: () => void) {
  oyentes.add(oyente);
  return () => oyentes.delete(oyente);
}

function leer(): boolean {
  return window.localStorage.getItem(CLAVE) === "1";
}

/** No preference during server rendering: the halo appears on hydration. */
function leerEnServidor(): boolean {
  return false;
}

function guardar(valor: boolean) {
  window.localStorage.setItem(CLAVE, valor ? "1" : "0");
  oyentes.forEach((oyente) => oyente());
}

/** Lets the presentation header expose the same toggle. */
export function usePuntero(): [boolean, () => void] {
  const activo = useSyncExternalStore(suscribir, leer, leerEnServidor);
  return [activo, () => guardar(!leer())];
}

export function PunteroPresentacion() {
  const activo = useSyncExternalStore(suscribir, leer, leerEnServidor);
  const [pulsando, setPulsando] = useState(false);
  const haloRef = useRef<HTMLDivElement>(null);
  const destino = useRef({ x: -200, y: -200 });
  const actual = useRef({ x: -200, y: -200 });

  // Shift+P, ignoring text fields so typing is never interrupted.
  useEffect(() => {
    function alPresionarTecla(evento: KeyboardEvent) {
      const foco = evento.target as HTMLElement | null;
      if (foco?.tagName === "INPUT" || foco?.tagName === "TEXTAREA") return;
      if (evento.shiftKey && evento.key.toLowerCase() === "p") {
        evento.preventDefault();
        guardar(!leer());
      }
    }
    window.addEventListener("keydown", alPresionarTecla);
    return () => window.removeEventListener("keydown", alPresionarTecla);
  }, []);

  // The halo moves by writing the transform directly: a React re-render on
  // every pixel of mouse movement would feel heavy.
  useEffect(() => {
    if (!activo) return;

    function alMover(evento: PointerEvent) {
      destino.current = { x: evento.clientX, y: evento.clientY };
    }

    let cuadro = 0;
    function animar() {
      actual.current.x += (destino.current.x - actual.current.x) * SUAVIZADO;
      actual.current.y += (destino.current.y - actual.current.y) * SUAVIZADO;
      if (haloRef.current) {
        haloRef.current.style.transform = `translate3d(${actual.current.x}px, ${actual.current.y}px, 0) translate(-50%, -50%)`;
      }
      cuadro = requestAnimationFrame(animar);
    }

    window.addEventListener("pointermove", alMover);
    cuadro = requestAnimationFrame(animar);

    return () => {
      window.removeEventListener("pointermove", alMover);
      cancelAnimationFrame(cuadro);
    };
  }, [activo]);

  useEffect(() => {
    if (!activo) return;

    const presionar = () => setPulsando(true);
    const soltar = () => setPulsando(false);

    window.addEventListener("pointerdown", presionar);
    window.addEventListener("pointerup", soltar);
    return () => {
      window.removeEventListener("pointerdown", presionar);
      window.removeEventListener("pointerup", soltar);
    };
  }, [activo]);

  if (!activo) return null;

  return (
    <div
      ref={haloRef}
      aria-hidden
      className={`puntero-halo ${pulsando ? "puntero-halo--activo" : ""}`}
    />
  );
}
