import { Codigo } from "@/components/presentacion/Codigo";
import { LineaDeTiempo } from "@/components/presentacion/LineaDeTiempo";
import { Aparece, Etiqueta, Resumen, TituloSlide } from "@/components/presentacion/Piezas";

const ESCENARIOS = [
  { nombre: "Cerrar sesión", sesion: "0 s", jwt: "hasta 60 s" },
  { nombre: "Timeout", sesion: "5 min sin actividad", jwt: "vence y se renueva" },
  { nombre: "Cambio de contraseña", sesion: "0 s", jwt: "hasta 60 s" },
  { nombre: "Bloqueo por admin", sesion: "0 s", jwt: "hasta 60 s" },
];

export default function RevocacionPage() {
  return (
    <div className="space-y-8">
      <TituloSlide
        numero="Punto 3"
        titulo="Estrategias de revocación"
        pregunta="Necesito sacar a alguien ahora mismo. ¿Puedo?"
        color="var(--brand-yellow)"
      />

      <Aparece orden={1}>
        <LineaDeTiempo />
      </Aparece>

      <Aparece orden={2}>
        <div className="overflow-hidden rounded-2xl border border-outline bg-surface-container">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-outline text-xs uppercase tracking-wider text-on-surface-variant">
                <th className="px-5 py-3 font-medium">Escenario</th>
                <th className="px-5 py-3 font-medium text-brand-blue">Sesión</th>
                <th className="px-5 py-3 font-medium text-brand-yellow">JWT</th>
              </tr>
            </thead>
            <tbody>
              {ESCENARIOS.map((e) => (
                <tr key={e.nombre} className="border-t border-outline">
                  <td className="px-5 py-3 text-on-surface">{e.nombre}</td>
                  <td className="px-5 py-3 font-mono text-success">{e.sesion}</td>
                  <td className="px-5 py-3 font-mono text-brand-yellow">{e.jwt}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Aparece>

      <Etiqueta orden={3}>Revocar con sesiones</Etiqueta>

      <Aparece orden={4}>
        <Codigo
          archivo="apps/api/src/auth/session.strategy.ts"
          lenguaje="sql"
          nota="Existe una lista de credenciales vivas y se puede recorrer."
        >{`UPDATE sessions
   SET revoked_at = now(), revoked_reason = $2
 WHERE user_id = $1 AND revoked_at IS NULL`}</Codigo>
      </Aparece>

      <Etiqueta orden={5}>Revocar con JWT</Etiqueta>

      <div className="grid gap-4 lg:grid-cols-2">
        <Aparece orden={6}>
          <Codigo
            archivo="apps/api/src/auth/jwt.strategy.ts"
            lenguaje="sql"
            nota="Guardar cada token revocado, y revisar la lista en cada petición."
          >{`INSERT INTO access_denylist
  (jti, user_id, reason, expires_at)
VALUES ($1, $2, $3, to_timestamp($4))`}</Codigo>
        </Aparece>

        <Aparece orden={7}>
          <Codigo
            archivo="apps/api/src/domain/users.ts"
            lenguaje="sql"
            destacar={[3]}
            nota="Un contador dentro del token: un +1 invalida todos los anteriores."
          >{`UPDATE users
   SET password_hash = $2,
       token_version = token_version + 1
 WHERE id = $1`}</Codigo>
        </Aparece>
      </div>

      <Resumen orden={8}>
        Con sesiones, revocar es un UPDATE y es instantáneo. Con JWT, o aceptas una ventana de
        tiempo, o vuelves a guardar estado y pierdes la ventaja.
      </Resumen>
    </div>
  );
}
