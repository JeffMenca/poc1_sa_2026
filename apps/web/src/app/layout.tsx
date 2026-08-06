import type { Metadata } from "next";
import { Roboto, Roboto_Mono } from "next/font/google";
import { AuthProvider } from "@/lib/AuthProvider";
import { PunteroPresentacion } from "@/components/PunteroPresentacion";
import "./globals.css";

const roboto = Roboto({
  variable: "--font-roboto",
  subsets: ["latin"],
  weight: ["400", "500", "700"],
});

// Monospace for the technical panel: tokens, network events, SQL.
const robotoMono = Roboto_Mono({
  variable: "--font-roboto-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  title: "POC · Session-Based vs JWT",
  description:
    "Proof of concept comparativo de autenticación por sesiones y por JWT: seguridad, escalabilidad, revocación y experiencia de usuario.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className={`${roboto.variable} ${robotoMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-surface text-on-surface">
        <AuthProvider>{children}</AuthProvider>
        <PunteroPresentacion />
      </body>
    </html>
  );
}
