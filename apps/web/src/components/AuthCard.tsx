import type { ReactNode } from "react";
import { AnimatedBackground } from "./AnimatedBackground";
import { Logo } from "./Logo";

/** `ancho` exists because only the login has to fit the switch, its explanation and the form. */
export function AuthCard({
  children,
  ancho = "estrecho",
}: {
  children: ReactNode;
  ancho?: "estrecho" | "ancho";
}) {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center gap-5 px-4 py-6">
      <AnimatedBackground />
      <Logo />
      <div
        className={`relative w-full rounded-[28px] border border-outline bg-surface-container px-6 py-8 sm:px-10 ${
          ancho === "ancho" ? "max-w-240" : "max-w-120"
        }`}
      >
        {children}
      </div>
    </div>
  );
}
