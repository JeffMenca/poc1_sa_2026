import { Codigo } from "@/components/presentacion/Codigo";
import { SecuenciaRefresh } from "@/components/presentacion/SecuenciaRefresh";
import { Aparece, Etiqueta, Resumen, TituloSlide } from "@/components/presentacion/Piezas";

const MOMENTOS = [
  { momento: "Iniciar sesión", sesion: "Igual", jwt: "Igual" },
  { momento: "Navegar", sesion: "Transparente", jwt: "Transparente" },
  { momento: "Recargar (F5)", sesion: "Nada", jwt: "Una petición extra" },
  { momento: "Varias pestañas", sesion: "Se coordinan solas", jwt: "Hay que coordinarlas" },
  { momento: "Cerrar sesión", sesion: "Inmediato y real", jwt: "Hasta 60 s en el servidor" },
  { momento: "Ver mis dispositivos", sesion: "Sale gratis", jwt: "Solo los refresh tokens" },
];

export default function ExperienciaPage() {
  return (
    <div className="space-y-8">
      <TituloSlide
        numero="Punto 4"
        titulo="Experiencia de usuario"
        pregunta="¿El usuario nota la diferencia? ¿Y el desarrollador?"
        color="var(--brand-green)"
      />

      <SecuenciaRefresh />

      <Etiqueta orden={4}>Quién escribe ese código</Etiqueta>

      <div className="grid gap-4 lg:grid-cols-2">
        <Aparece orden={5}>
          <Codigo archivo="apps/web/src/lib/apiClient.ts · modo JWT" nota="~120 líneas.">{`if (response.status === 401 &&
    body?.error === "token_expired") {
  if (await refreshAccessToken()) {
    response = await rawRequest(path, {
      ...options,
      noRetry: true,
    });
  }
}

// y para que 5 peticiones no disparen
// 5 renovaciones a la vez:
let refreshInFlight: Promise<boolean> | null = null;`}</Codigo>
        </Aparece>

        <Aparece orden={6}>
          <Codigo
            archivo="apps/web/src/lib/apiClient.ts · modo sesión"
            nota="1 línea."
          >{`fetch(url, { credentials: "include" });`}</Codigo>
        </Aparece>
      </div>

      <Aparece orden={7}>
        <div className="overflow-hidden rounded-2xl border border-outline bg-surface-container">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-outline text-xs uppercase tracking-wider text-on-surface-variant">
                <th className="px-5 py-3 font-medium">Momento</th>
                <th className="px-5 py-3 font-medium text-brand-blue">Sesión</th>
                <th className="px-5 py-3 font-medium text-brand-yellow">JWT</th>
              </tr>
            </thead>
            <tbody>
              {MOMENTOS.map((m) => (
                <tr key={m.momento} className="border-t border-outline">
                  <td className="px-5 py-3 text-on-surface">{m.momento}</td>
                  <td className="px-5 py-3 text-on-surface-variant">{m.sesion}</td>
                  <td className="px-5 py-3 text-on-surface-variant">{m.jwt}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Aparece>

      <Resumen orden={8}>
        Para el usuario final, los dos se sienten igual. Para el desarrollador, las sesiones son
        muchísimo menos código.
      </Resumen>
    </div>
  );
}
