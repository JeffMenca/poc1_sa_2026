import { Codigo } from "@/components/presentacion/Codigo";
import { DiagramaTarjetas } from "@/components/presentacion/DiagramaTarjetas";
import { DiagramaValidacion } from "@/components/presentacion/DiagramaValidacion";
import { Aparece, Etiqueta, Resumen, TituloSlide } from "@/components/presentacion/Piezas";

export default function ComoFuncionaPage() {
  return (
    <div className="space-y-8">
      <TituloSlide
        numero="Punto de partida"
        titulo="Cómo funciona cada uno"
        pregunta="¿Qué hace el servidor cuando le llega una petición?"
      />

      <DiagramaTarjetas />

      <Etiqueta orden={3}>La diferencia, en código</Etiqueta>

      <div className="grid gap-4 lg:grid-cols-2">
        <Aparece orden={4}>
          <Codigo
            archivo="apps/api/src/auth/session.strategy.ts"
            lenguaje="sql"
            nota="Consulta la base en cada petición."
          >{`SELECT s.idle_expires_at, s.revoked_at,
       u.id, u.role, u.status
  FROM sessions s
  JOIN users u ON u.id = s.user_id
 WHERE s.id_hash = $1`}</Codigo>
        </Aparece>

        <Aparece orden={5}>
          <Codigo
            archivo="apps/api/src/auth/jwt.strategy.ts"
            nota="Verifica una firma. No toca la base."
          >{`const { payload } = await jwtVerify(token, secretKey, {
  algorithms: ['HS256'],
  issuer: JWT_ISSUER,
  audience: JWT_AUDIENCE,
});`}</Codigo>
        </Aparece>
      </div>

      <Aparece orden={6}>
        <DiagramaValidacion />
      </Aparece>

      <Etiqueta orden={7}>Una interfaz, dos implementaciones</Etiqueta>

      <Aparece orden={8}>
        <Codigo archivo="apps/api/src/auth/strategy.ts" destacar={[2, 4, 6, 8]}>{`export interface AuthStrategy {
  issue()              // login: crear la credencial

  authenticate()       // cada petición: ¿esta credencial vale?

  revokeCurrent()      // cerrar sesión en este dispositivo

  revokeAllForUser()   // cerrar sesión en todos
}`}</Codigo>
      </Aparece>

      <Resumen orden={9}>
        Todo lo que sigue es consecuencia de una sola diferencia:{" "}
        <strong>quién guarda la información</strong>.
      </Resumen>
    </div>
  );
}
