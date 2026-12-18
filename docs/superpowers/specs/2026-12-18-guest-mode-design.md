# Modo sin cuenta ("Continuar sin iniciar sesión") — diseño

## Intención

Poder usar Planner en el móvil y en el escritorio sin crear una cuenta. Todo se guarda solo en el equipo. Si después la persona inicia sesión o crea una cuenta, lo que guardó pasa a su cuenta y se sincroniza; no pierde nada.

Decidido por el usuario: en móvil y escritorio (mismas pantallas), y los datos se suben a la cuenta al entrar.

## Metas

- Botón "Continuar sin iniciar sesión" en la pantalla de inicio de sesión.
- El invitado usa todas las funciones locales: tareas, cronómetros, eventos, clases, notas.
- Al reabrir la app, sigue en modo invitado con sus datos.
- Desde Ajustes, el invitado puede iniciar sesión o crear cuenta; sus datos se copian a la cuenta y se suben.

## No metas

- Sincronizar entre equipos sin cuenta.
- Mezclar los datos de invitado con una cuenta sin que la persona entre a esa cuenta.
- Modo invitado en la web de Vercel.

## Anti-metas

- Perder datos del invitado al entrar a una cuenta, o al fallar a mitad de la copia.
- Que el modo invitado intente hablar con el servidor (sincronización, plan) y muestre errores.

## Diseño

**Sesión.** Nuevo estado `{ status: 'guest' }` en `SessionState`. `SessionService.continueAsGuest()` guarda en el almacén de sesión una marca de invitado (sin tokens) y abre la base `planner_guest.db` con el mismo `UserContainers`. `restore()` reconoce la marca y vuelve al estado `guest`. `logout()` desde invitado vuelve a la pantalla de inicio de sesión y conserva `planner_guest.db`.

**Sin servidor.** `SyncCoordinator` ya sincroniza solo con `signedIn`, así que el invitado no sincroniza. `PlanService` no consulta el plan en modo invitado; la app aplica los límites del plan Free (los mismos que impone el servidor) para que nada quede rechazado al subirlo. La línea de estado de sincronización no se muestra.

**Al entrar a una cuenta.** Lo que escribe el invitado ya pasa por la cola de envío (`outbox`) como altas, igual que con cuenta. Al iniciar sesión o crear cuenta desde invitado, antes de adoptar la sesión nueva:

1. Se abre la base de la cuenta (`planner_<userId>.db`), con sus migraciones.
2. En una transacción se copian todas las filas de las tablas de datos y de `outbox` de la base de invitado a la de la cuenta. Los ids son aleatorios, así que no chocan; si alguno ya existe, se conserva el de la cuenta.
3. Solo si la transacción confirma, se borra el contenido de `planner_guest.db` y la marca de invitado.
4. Se adopta la sesión y la sincronización sube la cola.

Si algo falla, la base de invitado queda intacta y la sesión no cambia; se muestra un error y se puede reintentar.

**Pantallas.** `AuthScreen`: enlace "Continuar sin iniciar sesión". `ConfigScreen` en invitado: en lugar de la cuenta, un aviso "Tus datos solo están en este equipo" y un botón "Iniciar sesión o crear cuenta". Textos en español e inglés.

## Decisiones mías (para revisar)

- Límites del plan Free también para el invitado, para que la subida no se rechace.
- "Cerrar sesión" del invitado no borra sus datos; al volver a "Continuar sin iniciar sesión" los recupera.
- Si la cuenta ya tiene más elementos de los que permite Free, la subida puede rechazar algunos con 402; quedan en la cola y se ven en el aviso de sincronización que ya existe.

## Riesgos

- La copia depende de que el esquema de las dos bases sea igual; las dos se abren con las mismas migraciones antes de copiar.
- Cambia `SessionState`, que usan varias pantallas; cada `switch` sobre el estado tiene que contemplar `guest`.
