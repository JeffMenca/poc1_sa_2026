import type { Metadata } from "next";
import { PresentacionShell } from "@/components/presentacion/Shell";

export const metadata: Metadata = {
  title: "Sesiones vs JWT · Comparación",
  description:
    "Comparación de autenticación por sesiones y por JWT en seguridad, escalabilidad, revocación y experiencia de usuario.",
};

export default function PresentacionLayout({ children }: { children: React.ReactNode }) {
  return <PresentacionShell>{children}</PresentacionShell>;
}
