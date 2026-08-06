/**
 * Order of the presentation routes. The shell uses it for the progress bar and
 * for previous/next navigation, so adding a slide means editing only this list.
 */
export interface Diapositiva {
  slug: string;
  href: string;
  titulo: string;
  /** Shown under the title; one line, no more. */
  pregunta?: string;
  color?: string;
}

export const DIAPOSITIVAS: Diapositiva[] = [
  {
    slug: "portada",
    href: "/presentacion",
    titulo: "Sesiones vs JWT",
  },
  {
    slug: "como-funciona",
    href: "/presentacion/como-funciona",
    titulo: "Cómo funciona cada uno",
    pregunta: "¿Qué hace el servidor cuando le llega una petición?",
    color: "var(--primary)",
  },
  {
    slug: "seguridad",
    href: "/presentacion/seguridad",
    titulo: "Seguridad",
    pregunta: "Si me inyectan JavaScript, ¿pueden robarse la credencial?",
    color: "var(--brand-red)",
  },
  {
    slug: "escalabilidad",
    href: "/presentacion/escalabilidad",
    titulo: "Escalabilidad",
    pregunta: "Si pongo dos servidores en vez de uno, ¿sigue funcionando?",
    color: "var(--brand-blue)",
  },
  {
    slug: "revocacion",
    href: "/presentacion/revocacion",
    titulo: "Revocación",
    pregunta: "Necesito sacar a alguien ahora mismo, ¿puedo?",
    color: "var(--brand-yellow)",
  },
  {
    slug: "experiencia",
    href: "/presentacion/experiencia",
    titulo: "Experiencia de usuario",
    pregunta: "¿El usuario nota la diferencia? ¿Y el desarrollador?",
    color: "var(--brand-green)",
  },
  {
    slug: "cierre",
    href: "/presentacion/cierre",
    titulo: "Conclusión",
  },
];

export function indiceDe(pathname: string): number {
  const limpio = pathname.replace(/\/$/, "") || "/presentacion";
  const exacto = DIAPOSITIVAS.findIndex((d) => d.href === limpio);
  return exacto >= 0 ? exacto : 0;
}
