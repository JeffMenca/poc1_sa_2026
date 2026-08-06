import { Codigo } from "@/components/presentacion/Codigo";
import { DiagramaBalanceo } from "@/components/presentacion/DiagramaBalanceo";
import {
  Aparece,
  Etiqueta,
  Metrica,
  Resumen,
  TituloSlide,
} from "@/components/presentacion/Piezas";

export default function EscalabilidadPage() {
  return (
    <div className="space-y-8">
      <TituloSlide
        numero="Punto 2"
        titulo="Escalabilidad horizontal"
        pregunta="Si pongo dos servidores en vez de uno, ¿sigue funcionando?"
        color="var(--brand-blue)"
      />

      <Aparece orden={1}>
        <DiagramaBalanceo />
      </Aparece>

      <Etiqueta orden={2}>Consultas a la base por petición</Etiqueta>

      <div className="grid gap-3 sm:grid-cols-3">
        <Aparece orden={3}>
          <Metrica valor="1" etiqueta="Sesión" detalle="un SELECT" />
        </Aparece>
        <Aparece orden={4}>
          <Metrica valor="0" etiqueta="JWT" detalle="solo la firma" tono="bueno" />
        </Aparece>
        <Aparece orden={5}>
          <Metrica valor="1" etiqueta="JWT estricto" detalle="firma + revocación" tono="malo" />
        </Aparece>
      </div>

      <Aparece orden={6}>
        <Codigo
          archivo="apps/api/src/middleware/auth.ts"
          destacar={[3]}
          nota="De aquí sale el número que muestra el panel de la demo."
        >{`const antes = getQueryCount();

await getStrategy(req.authMode).authenticate(req, res);

credential.dbReadsForAuth = getQueryCount() - antes;`}</Codigo>
      </Aparece>

      <Etiqueta orden={7}>Dónde se guardan las sesiones</Etiqueta>

      <div className="grid gap-4 md:grid-cols-2">
        <Aparece orden={8}>
          <Codigo archivo="así no escala" nota="api-1 la guarda, api-2 no la ve.">{`const sesiones = new Map();`}</Codigo>
        </Aparece>
        <Aparece orden={9}>
          <Codigo
            archivo="apps/api/src/auth/session.strategy.ts"
            lenguaje="sql"
            nota="Almacén compartido: los dos servidores la ven."
          >{`INSERT INTO sessions (id_hash, user_id, ...)`}</Codigo>
        </Aparece>
      </div>

      <Resumen orden={10}>
        JWT escala sin infraestructura extra. Pero &ldquo;las sesiones no escalan&rdquo; es
        falso: lo que no escala es guardarlas en memoria.
      </Resumen>
    </div>
  );
}
