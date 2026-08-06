# POC · Session-Based vs JWT

Proof of concept que compara **autenticación por sesiones** contra **autenticación por
JWT**. Una sola aplicación con un switch en el login que cambia el método; todo lo demás
—pantallas, API, base de datos— es idéntico.

```
apps/web        Next.js 16 · el switch, los dashboards, el panel
apps/api        Express + TypeScript · las dos estrategias de autenticación
packages/shared Tipos compartidos (el contrato entre ambos)
infra           docker compose: Postgres + 2 instancias de API + nginx como balanceador
```

Video explicativo: [Google Drive](https://drive.google.com/file/d/1nzeh3ueE1SgC1ZuBD6PjyV9z2U0epVxx/view) · [YouTube](https://youtu.be/iGdLRryti58).

---

## 1. Cómo levantar el proyecto

Requisitos: **Node 22+** y **Docker** (con `docker compose`).

```bash
cp .env.example .env      # tiempos, secretos y política de bloqueo
npm install
npm run infra:up          # Postgres + api-1 + api-2 + nginx (:8080)
npm run dev                # Next.js en http://localhost:3000
```

Dos entradas:

- <http://localhost:3000/presentacion> — la explicación con diagramas. Funciona sin la API
  levantada.
- <http://localhost:3000/login> — la demo real, con el switch.

Cuentas sembradas automáticamente:

| Rol           | Correo          | Contraseña    |
| ------------- | --------------- | ------------- |
| Administrador | `admin@poc.com` | `Admin12345`  |
| Usuario       | `ana@poc.com`   | `Usuario1234` |
| Usuario       | `carla@poc.com` | `Usuario1234` |
| Bloqueado     | `diego@poc.com` | `Usuario1234` |

Comandos útiles:

```bash
npm run infra:logs        # logs de api-1 y api-2
npm run db:psql           # consola SQL contra la base
npm run demo:scale-down   # apaga api-1  -> demo de failover
npm run demo:scale-up     # la vuelve a levantar
npm run infra:reset       # borra el volumen y empieza de cero
```

### Sin Docker

`infra/sin-docker.mjs` levanta la misma topología (dos instancias de API + balanceador
round-robin en `:8080`) con Node puro. Solo hace falta un Postgres:

```bash
# Terminal 1 — con un Postgres ya instalado
createdb poc_auth && psql poc_auth -f infra/db/init.sql
DATABASE_URL=postgres://usuario:clave@localhost:5432/poc_auth node infra/sin-docker.mjs

# Terminal 2
npm run dev
```

Sin Postgres instalado, `infra/db-local.mjs` baja los binarios oficiales a `node_modules` y
lo corre desde ahí, sin tocar el sistema:

```bash
npm i -D embedded-postgres
node infra/db-local.mjs        # terminal 1 — deja la base lista en :5433
node infra/sin-docker.mjs      # terminal 2 — api-1, api-2 y balanceador
npm run dev                     # terminal 3 — Next.js
```

### Tests

Pruebas unitarias con **Vitest** en `apps/api` (mockeando `db/pool.ts`, sin Postgres real) y
en `apps/web` (jsdom + Testing Library). No requieren `npm run infra:up`.

```bash
npm run test                 # ambos paquetes, vía turbo
npm run test --workspace=@poc/api   # solo backend
npm run test --workspace=@poc/web   # solo frontend
```

---

## 2. Teoría: Session-Based vs JWT

### Conceptos

**Stateful vs Stateless**

- **Sesión (stateful):** el servidor guarda el estado ("¿quién tiene la sesión X?"). El
  cliente solo lleva un identificador opaco: un número aleatorio que no significa nada por
  sí mismo.
- **JWT (stateless):** el estado vive en el propio token, firmado. El servidor no guarda
  nada; solo verifica que la firma sea válida.

**HTTP y el problema del estado**

HTTP es un protocolo sin memoria: cada petición es independiente y el servidor no sabe si es
la primera o la número mil de un usuario. Para simular una "sesión de uso" continua hace
falta algo que viaje en cada petición y permita reconstruir "quién eres" — o consultando un
almacén (sesión) o leyendo datos autocontenidos y firmados (JWT).

**El trilema de autenticación**

Todo diseño de autenticación negocia entre tres ejes, y no se puede maximizar los tres a la
vez:

| Eje | Sesión | JWT |
|---|---|---|
| **Seguridad** | Credencial inalcanzable para JS (cookie `httpOnly`) | Expuesta si se guarda mal (`localStorage`) |
| **Experiencia de usuario / desarrollador** | Trivial: 1 línea, el navegador hace todo | ~120 líneas: guardar, adjuntar, detectar expiración, renovar |
| **Performance / escalabilidad** | 1 consulta a BD por petición | 0 consultas; solo verificar una firma |

Sesión gana seguridad y simplicidad de cliente; JWT gana en no depender de infraestructura
compartida. No hay combinación gratuita: revocación instantánea con JWT exige volver a
consultar estado (perdiendo la ventaja stateless).

---

### Seguridad en ambos métodos

**Dónde vive la credencial:** la sesión es un número que no dice nada; el JWT lleva los
datos del usuario codificados en base64 y **firmado, no cifrado** — cualquiera puede leerlo,
solo no puede modificarlo sin invalidar la firma. Nunca debe llevar datos sensibles.

**Ataque XSS (inyectan JavaScript en la página):**
- *Sesión:* la cookie es `httpOnly` → el JS del atacante no puede leerla. No se la puede
  llevar.
- *JWT en `localStorage`:* `localStorage.getItem(...)` y se lo lleva completo, usable desde
  cualquier máquina hasta que expire.
- *JWT en memoria:* no persiste tras recargar; mitiga bastante el robo, no lo elimina.
- **Conclusión:** sesión gana claramente este punto.

**Ataque CSRF (te hacen enviar una petición sin querer):**
- *Sesión:* vulnerable, porque el navegador adjunta la cookie solo, sin que el JS de la
  página tenga que hacer nada. Se resuelve con **double-submit token**: una cookie no
  `httpOnly` (`csrf`) más un header que solo el JS propio puede poner; si no coinciden, se
  rechaza.
- *JWT:* casi inmune en el token de acceso, porque viaja en un header `Authorization` que el
  navegador no agrega solo. **Pero** el refresh token sí suele ir en cookie, así que
  `/auth/refresh` y `/auth/logout` necesitan la misma defensa CSRF.

**Defensas iguales en los dos métodos:** hash de contraseñas lento (`scrypt` + salt),
respuesta uniforme para no filtrar qué correos existen, hash de los tokens guardados (no se
guardan en texto plano), bloqueo tras intentos fallidos (contador en BD, no en memoria de
proceso), rate limit por IP, y validación estricta de todo lo que entra.

**Riesgos exclusivos de JWT:** dejar que el atacante elija el algoritmo de firma (fijar
siempre `algorithms: ['HS256']` al verificar), usar la misma clave para firmar y verificar en
sistemas con varios servicios (ahí conviene RS256, clave privada firma / pública verifica), y
que los datos del payload (p. ej. el rol) queden desactualizados hasta que el token expira.

---

### Escalabilidad en ambos métodos — Escalabilidad horizontal

Escalar horizontalmente es agregar servidores en vez de agrandar uno. El problema aparece
cuando el servidor que atiende una petición no es el mismo que atendió la anterior.

- **Sesión:** escala perfectamente bien **si el almacén de sesiones es compartido** (Redis o
  Postgres). Lo que no escala es guardar la sesión en la memoria del proceso — con dos
  servidores, la mitad de las peticiones caerían en un servidor que nunca vio esa sesión.
  Alternativa (peor): *sticky sessions*, que desbalancea carga y pierde sesiones si el
  servidor se cae.
- **JWT:** escala sin infraestructura compartida — verificar una firma es trabajo local del
  procesador, cuesta 0 consultas a la base. Pero deja de ser 100% *stateless* en cuanto se
  necesita revocar: el refresh token se consulta en cada renovación, y si se activa
  verificación estricta (chequear una lista negra), vuelve a costar 1 consulta por petición.
- **Costo real medido:** sesión = 1 consulta SQL por petición; JWT = 0 (o 1 con verificación
  estricta). A cambio, el JWT pesa más en la red (300–800 caracteres vs ~44 de un id de
  sesión) porque viaja completo en cada petición.

**Conclusión:** JWT escala sin infraestructura extra —su ventaja genuina—, pero "las
sesiones no escalan" es un mito: lo único que no escala es guardarlas en memoria local.

---

### Estrategias de revocación en ambos métodos

Revocar es quitarle validez a una credencial antes de que venza sola. Es donde más se
diferencian los dos métodos, porque **el servidor JWT nunca guardó los tokens que firmó** y
por lo tanto no puede invalidarlos uno por uno sin volver a guardar estado.

| Escenario | Sesión | JWT (simple) | JWT + verificación estricta |
|---|---|---|---|
| Logout manual | Inmediato (`UPDATE revoked_at`) | Hasta que expire el access token | Inmediato (consulta denylist) |
| Logout por timeout | Inactividad y máximo absoluto, dos relojes independientes | Solo vence el token; el refresh define el "sin actividad" | Igual |
| Usuario cambia contraseña | Inmediato: se revocan todas las sesiones del usuario | Hasta que expire, salvo el refresh (se mata al instante) | Inmediato con `token_version` |
| Admin bloquea usuario | Inmediato: el mismo `SELECT` que valida trae el estado | Hasta que expire o se renueve | Inmediato (consulta estado real) |

Puntos clave por escenario:

- **Logout manual:** con sesión es un `UPDATE`. Con JWT, el refresh token sí se puede matar
  (vive en BD), pero el access token sigue siendo válido hasta expirar salvo que se lo anote
  en una *denylist* consultada en cada petición — es decir, para revocar de verdad, JWT tiene
  que volver a guardar estado.
- **Logout por timeout:** la sesión tiene dos relojes (inactividad + absoluto); el JWT tiene
  uno solo (expiración fija), y el equivalente al timeout por inactividad es la duración del
  refresh token.
- **Cambio de contraseña:** debe cerrar todas las sesiones en todos los dispositivos. Con
  sesión es un `UPDATE` a todas las filas del usuario. Con JWT se usa el truco de
  **`token_version`**: un contador dentro del token; al incrementarlo en BD, todos los tokens
  viejos (que llevan el número anterior) dejan de coincidir — pero comparar ese número exige
  leer la base, o sea solo funciona con verificación estricta.
- **Bloqueo por administrador:** el caso más exigente porque la decisión la toma otra
  persona mientras la víctima sigue navegando. Con sesión es gratis (mismo `SELECT`). Con
  JWT llega por el camino más rápido disponible: verificación estricta (inmediato), la
  próxima renovación (máximo la vida del access token), o en última instancia su
  expiración — que por eso nunca es un número arbitrario, es la ventana de revocación que se
  está dispuesto a aceptar.

**Conclusión:** con sesiones, revocar es un `UPDATE` instantáneo porque existe una lista de
credenciales vivas. Con JWT, o se acepta una ventana de tiempo igual a la vida del token, o
se vuelve a guardar estado y se pierde la ventaja que motivó elegirlo. No hay tercera opción.

---

### Experiencia de usuario en ambos métodos

Para el usuario final, bien implementados, **los dos se sienten igual**. La diferencia
grande está del lado del desarrollador:

- **Sesión:** `fetch(url, { credentials: "include" })` y ya — el navegador adjunta la
  cookie, el servidor la renueva con cada petición.
- **JWT:** el cliente tiene que guardar el token, ponerlo en cada header, detectar cuándo
  expiró, pedir uno nuevo, reintentar la petición fallida y evitar disparar varias
  renovaciones a la vez. Es el precio de que el usuario no note nada; mal hecho, se ve un
  parpadeo al login cada vez que expira.

Momentos donde el usuario sí nota diferencia:

| Momento | Sesión | JWT |
|---|---|---|
| Recargar la página (F5) | Nada, la cookie sigue ahí | Si el token está en memoria, se pierde y hay que renovar (una petición extra) |
| Varias pestañas abiertas | Coordinado solo (cookie compartida) | Cada pestaña renueva por su cuenta; coordinar el logout entre pestañas exige código extra |
| Expira la credencial | Se renueva con la actividad, corte predecible | Renovación silenciosa constante; el corte real llega al vencer el refresh, más brusco |
| Cerrar sesión | Inmediato y real | Inmediato en pantalla; si alguien capturó el token, le sirve hasta que expire |
| Ver "mis dispositivos conectados" | Sí, el servidor tiene la lista completa | Solo se pueden listar los refresh tokens; los access tokens vivos son invisibles |

Un mito común: "JWT es más rápido". La diferencia entre verificar una firma (microsegundos) y
consultar un almacén (~1 ms) es imperceptible para una persona. JWT gana en **costo de
infraestructura**, no en velocidad percibida por el usuario.

**Conclusión:** para una app web con navegador, las sesiones dan la misma experiencia con
mucho menos código. JWT vale la pena cuando el cliente no es un navegador (app móvil, otro
servicio, un script) o cuando varios servicios necesitan verificar identidad sin depender de
una base central.
