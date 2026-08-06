import { Codigo } from "@/components/presentacion/Codigo";
import {
  Aparece,
  Comparacion,
  Etiqueta,
  Resumen,
  TituloSlide,
} from "@/components/presentacion/Piezas";

export default function SeguridadPage() {
  return (
    <div className="space-y-8">
      <TituloSlide
        numero="Punto 1"
        titulo="Seguridad"
        pregunta="Si alguien inyecta JavaScript en la página, ¿puede robarse la credencial?"
        color="var(--brand-red)"
      />

      <Comparacion
        sesion={{
          titulo: "Cookie httpOnly",
          puntos: ["El JavaScript no la puede leer", "Pero necesita defensa contra CSRF"],
          veredicto: "no hay nada que robar",
        }}
        jwt={{
          titulo: "Token en el header Authorization",
          puntos: [
            "El JavaScript tiene que poder leerlo",
            "En localStorage, una línea lo exfiltra",
          ],
          veredicto: "se lo lleva en una línea",
        }}
      />

      <Etiqueta orden={3}>Dónde se guarda el token</Etiqueta>

      <Aparece orden={4}>
        <Codigo archivo="apps/web/src/lib/tokenStore.ts" destacar={[6]}>{`let enMemoria: string | null = null;   // se pierde al recargar

export function setAccessToken(token: string | null) {
  enMemoria = token;

  if (runtime.tokenStorage === "localStorage" && token) {
    window.localStorage.setItem(LS_KEY, token);   // <- lo lee cualquier script
  }
}`}</Codigo>
      </Aparece>

      <Etiqueta orden={5}>La defensa contra CSRF</Etiqueta>

      <Aparece orden={6}>
        <Codigo
          archivo="apps/api/src/middleware/csrf.ts"
          destacar={[4]}
          nota="El mismo valor por dos caminos: uno que el atacante no controla."
        >{`const cookieToken = req.cookies?.[CSRF_COOKIE];   // el navegador la manda sola
const headerToken = req.get(CSRF_HEADER);         // lo pone NUESTRO JavaScript

if (!safeEqual(cookieToken, headerToken)) {
  throw new ApiError(403, 'csrf_failed');
}`}</Codigo>
      </Aparece>

      <Resumen orden={7}>
        En sesiones la credencial es inalcanzable para el JavaScript. En JWT no puede serlo,
        porque el JavaScript es quien tiene que enviarla.
      </Resumen>
    </div>
  );
}
