# CompanIA

Un petirrojo con IA que hace compañía a personas mayores desde una tablet. Ve, escucha, conversa, enseña fotos de su vida, recuerda medicinas y visitas y, con permiso, informa a la familia.

**Es un prototipo.** No vigila, no detecta caídas, no diagnostica y no sustituye a la teleasistencia, al médico ni a la familia.

## Cómo está hecho

| Parte | Dónde |
|---|---|
| Página, pájaro y conversación | `publico/index.html`, `publico/js/app.js` |
| Conexión con Supabase, IA y voz | `publico/js/puente.js` |
| Recordatorios, Google, informes, toses | `publico/js/familia.js` |
| Voz gratuita en el dispositivo (Kokoro) | `publico/js/voz.js`, `voz-worker.js`, `fonetica.js` |
| Servidor | `netlify/functions`, `netlify/lib` |
| Base de datos | `supabase/migrations` |

## Puesta en marcha

1. **Supabase:** aplica `supabase/migrations/0001_compania.sql`.
2. **Netlify:** Add new project > Import from GitHub > este repositorio. La configuración sale de `netlify.toml`.
3. **Variables:** copia las de `.env.example` en Netlify. La IA usa Netlify AI Gateway y no necesita clave propia.
4. **Primer administrador:** abre la web y crea tu cuenta. Después, en Supabase (con tu correo):
   `insert into public.cia_admins (usuario) select id from auth.users where email = 'TU_CORREO';`
   Recarga, crea tu hogar y se activará solo. Los hogares de otras personas los activas en Ajustes > Servicios.
5. **Google (opcional):** en Google Cloud activa Calendar API y Gmail API, crea un cliente OAuth web con la dirección de retorno `https://TU-WEB/api/google` y pon sus datos en Netlify. En modo Testing el permiso caduca a los 7 días.

## Papeles en un hogar

| Papel | Puede |
|---|---|
| Titular | Todo: invitar, conectar Google, privacidad |
| Familiar | Contenido, cuestionario, recordatorios e informes. No lee conversaciones |
| Solo informes | Leer los informes |
| Tablet | Conversar. No ve informes ni cambia medicinas |

## Decisiones que conviene no deshacer

- El informe se redacta con anotaciones, **no con la conversación**, y respeta lo que la persona pide que no se cuente.
- Los recordatorios de medicinas repiten lo que escribió la familia. Nunca dan dosis. «Dice que ya está» no significa que se lo haya tomado.
- Sin consentimiento registrado no se enciende la cámara.
- Cada hogar nuevo lo activa un administrador. Hay un tope diario de llamadas a la IA (`TOPE_DIARIO`).
- Conversaciones, anotaciones, avisos e informes se borran a los 90 días.

## Pruebas

`npm test`

## Licencias de terceros

Kokoro-82M y kokoro-js (Apache 2.0), face-api (MIT), MediaPipe (Apache 2.0), supabase-js (MIT).
