# Notificaciones de eventos en Android (parte de M6)

Aprobado el 2026-12-14.

**Intención:** que el teléfono avise de un evento (p. ej. "se acaba la suscripción") sin abrir la app.

**Alcance:** eventos con "Recordar en inicio". Dos avisos, a las 9:00 hora local: el día anterior y el mismo día. Sin red. Hora aproximada (alarma inexacta, sin permiso de alarma exacta).

**No incluye:** web, iOS, recordatorios de tareas (resto de M6), elegir hora o días.

**Enfoques:** A) módulo Kotlin propio con `AlarmManager` (elegido: sin dependencias). B) `react-native-notify-kit` (fork de terceros).

**Cómo:** `ReminderSync` sigue la sesión, los datos y el idioma, calcula las alarmas y las entrega completas a `ReminderNotifier.replace`. El lado nativo las guarda y las reprograma al reiniciar. Cerrar sesión las borra; sesión expirada las conserva. Los cambios hechos en la web se programan al abrir la app y sincronizar.
