# App de escritorio offline (Tauri + react-native-web) — diseño

## Intención

La app de escritorio (Windows, macOS, Linux) debe hacer todo lo que hace el APK, sin conexión: tareas, subtareas, listas, etiquetas, cronómetros, eventos, clases, calendario, horario y notas. Guarda en una base SQLite local y sincroniza con el mismo servidor al volver la red, igual que el móvil.

Se logra reutilizando el código del móvil completo: dominio, aplicación, repositorios, motor de sincronización **y las pantallas** (`native-client/src/presentation`), compiladas para web con `react-native-web` y empaquetadas en Tauri.

## Metas

- Paridad de funciones con el móvil, offline.
- Un solo código de interfaz para móvil y escritorio. Un cambio en una pantalla llega a los dos.
- Mismos datos y mismo servidor: una cuenta puede usar móvil y escritorio.
- Instaladores para Linux, Windows y macOS desde el workflow de GitHub Actions que ya existe.

## No metas

- Offline en el navegador. La web de Vercel (Svelte) no cambia y sigue necesitando internet.
- Reescribir la sincronización o el servidor.
- Firmar los instaladores.
- Recordatorios con la app cerrada (ver "Decisiones mías").

## Anti-metas

- Que el escritorio pierda datos de la cola de envío al cerrar la app a mitad de una escritura.
- Que dos copias de la lógica (móvil y escritorio) se desvíen entre sí.
- Que mover Tauri rompa el workflow o los enlaces de descarga de la landing.

## Enfoques considerados

1. **Pantallas Svelte sobre el núcleo del móvil.** Reescribe las 8 rutas de la web (unas 3.400 líneas) y necesita un adaptador de Svelte. La interfaz queda con aspecto de escritorio, pero hay dos interfaces que mantener.
2. **Dos caminos** (REST para el navegador, núcleo para Tauri). Cada pantalla existe dos veces.
3. **Reescribir la sincronización en JavaScript.** Descartado: tira por tierra 1172 tests.
4. **react-native-web (elegido por el usuario).** Reutiliza también las pantallas; el escritorio se ve como el móvil salvo lo que se ajuste.

## Diseño

### Estructura

- Nueva carpeta `desktop/` con su `package.json`, un build de Vite y la app Tauri. Vite resuelve `react-native` como `react-native-web` y compila `native-client/src` sin copiarlo (alias `@` ya usado por el móvil).
- `web/src-tauri` se mueve a `desktop/src-tauri`. `web/` queda como el sitio de Vercel, sin Tauri.
- `native-client` no cambia de lugar. Los tests y el APK siguen igual.
- `.github/workflows/desktop.yml` pasa a `projectPath: desktop`.

### Adaptadores nuevos para escritorio

Cada uno cumple un puerto que ya existe; el núcleo no cambia.

| Puerto | Móvil | Escritorio |
|---|---|---|
| `SqlDatabase` | `OpSqliteDatabase` | `TauriSqlDatabase` |
| sesión | Keychain | llavero del sistema |
| conectividad | NetInfo | eventos `online`/`offline` del webview |
| ciclo de vida | AppState | `visibilitychange` y `focus` del webview |
| identificadores | `react-native-get-random-values` | `crypto.getRandomValues` |
| almacén de idioma | AsyncStorage | `localStorage` |
| recordatorios | `AndroidReminderNotifier` | notificación del sistema (ver abajo) |

**Base de datos.** `TauriSqlDatabase` extiende `BaseSqlDatabase` y solo implementa `run(sql, params)`, igual que `OpSqliteDatabase`. `run` llama a un comando de Tauri escrito en Rust sobre **una sola conexión** `rusqlite` (SQLite incluido, bajo un `Mutex`). Se usa una conexión única porque `BaseSqlDatabase` abre las transacciones con `BEGIN`/`COMMIT` en sentencias separadas; el plugin oficial `tauri-plugin-sql` usa un grupo de conexiones y no garantiza que esas sentencias vayan a la misma. El archivo de la base es por usuario, con el nombre que ya calcula `databaseFileName`, en el directorio de datos de la app.

### Pantallas

- Se reutilizan tal cual las de `presentation/`. Lo que no existe en web se reemplaza detrás de una importación con alias: `@react-native-community/datetimepicker` por un selector de fecha/hora HTML, y `react-native-keychain`, `netinfo`, `op-sqlite` y `get-random-values` por los adaptadores de arriba.
- Con anchos de escritorio, el contenido se limita a un ancho máximo y las pestañas se muestran como barra lateral (`RAIL_MIN_WIDTH` y `MAX_CONTENT_WIDTH` ya existen en el código del móvil y apuntan a esto).

### Orden de construcción

1. **Spike de viabilidad** (primera tarea de cualquier plan): compilar con Vite una pantalla real (Notas) bajo `react-native-web` y abrirla en Tauri. Si no funciona, se vuelve a este documento antes de seguir.
2. `TauriSqlDatabase` + comando Rust, con los tests de repositorios existentes ejecutados contra él.
3. Resto de adaptadores y arranque (`createAppServices` con los adaptadores de escritorio).
4. Todas las pantallas, ajuste de diseño ancho, selector de fecha.
5. Mover Tauri a `desktop/`, ajustar el workflow y comprobar que los instaladores se generan.
6. Prueba de punta a punta: crear datos sin red, reconectar, verlos en el servidor y en el móvil.

## Decisiones mías (para que las revises)

- **Llavero del sistema** con la biblioteca `keyring` de Rust vía comandos Tauri, en lugar de guardar el token en un archivo. Cuesta unos tres comandos y evita dejar la sesión en texto plano.
- **Recordatorios:** solo mientras la app está abierta, con notificación del sistema (`tauri-plugin-notification`). Una app de escritorio cerrada no puede avisar sin un servicio en segundo plano, que queda fuera de esta fase.
- **Barra lateral en anchos grandes** en vez de pestañas abajo.
- **Conservar `web/`** (landing, login y panel Svelte) como sitio en el navegador, sin cambios.

## Riesgos conocidos

- Algunas librerías del móvil pueden no compilar bajo `react-native-web` o pedir ajustes (`react-native-screens`, `react-native-svg`, el calendario). El spike lo mide primero.
- Los tres motores web (WebView2, WKWebView, WebKitGTK) renderizan distinto. Solo se ha visto Chromium y WebKitGTK en Linux.
- Primera vez que se compila Rust con `rusqlite` en macOS y Windows desde el workflow; puede pedir ajustes de CI.

## A cargo del implementador

Nombres de archivos y comandos Rust, versión exacta de `react-native-web`, forma del selector de fecha, orden de las pestañas en la barra lateral.
