# Panel de agenda (Vercel)

Pedido del 2-dic-2026: un panel web (Vercel, estilo vidrio con animaciones) donde Pato, Andrea y Javier manejan cada uno su agenda, que tenga lo de la pizarra de Pato ("PIZARRA DESPACHOS 2026") y que la reemplace. Lo automático (correos confirmados) sigue entrando solo. Cambia lo decidido antes ("todo solo en Google Sheets"): la planilla sigue en paralelo hasta que se use el panel.

Código en `panel/` (Next.js 15, Tailwind 3, framer-motion). `npm run dev` (puerto 3100).

Diseño: el sistema "vidrio" del panel de Duemint (`duemint-ops/templates-duemint`, `vidrio.css` y `reporteria.css`): claro por defecto y oscuro según el equipo o el botón de tema; fondo con luces fijas; tarjetas translúcidas con filo de luz; la opción elegida como pastilla blanca que se desliza; botón principal azul; barras de gráficos de vidrio; letra Barlow. Los colores están como variables en `panel/app/globals.css`.

## Vistas
- **Pizarra** (Pato): días por horarios como su Excel (8:00 a 12:00 y 14:00 a 16:00, más "sin hora"); cada camión ocupa medias horas según su carga y no cruza la hora de almuerzo; avisa en amarillo si dos del mismo tipo comparten horario; total del día por familia (Multi, Euro, Alzap). Clic en un horario vacío agrega un camión; clic en un camión abre el detalle (estado, nota, editar, ver correo, historial).
- **Hoy**: lo de hoy en grande para marcar Llegó / No llegó desde el celular.
- **Pendientes** (Andrea despachos, Javier devoluciones): lo que el cliente pidió y nadie confirmó; "Agendar" crea el camión y cierra el pendiente; "Cerrar" pide el motivo.
- **Reportes**: lo de la reunión comercial de Pato: no asiste y sin hora por vendedor, toneladas por semana y familia.

## Datos (desde el 2-dic)
- **Base Firestore** `(default)` del proyecto `alzatec`, en southamerica-west1, plan gratis. Colecciones: `camiones`, `pendientes`, `correos` (copias para "Ver correo"), `usuarios` (quién entra y con qué perfil), `codigos` (códigos de entrada, solo su huella) y `config`.
- Se cargó con `panel/herramientas/unir_datos.py` (agenda exportada + pizarra de Pato desde julio + eventos `clasificado`) y `panel/herramientas/cargar_firestore.py`: 1.150 camiones, 270 pendientes, 393 correos. Los 163 que ya estaban en "No llegó" quedaron con `aviso` lleno para que no se avisen de nuevo.
- Cuentas: `panel-agenda` (la usa el panel; su llave está en el secreto `panel-sa-key`), `clasificador` y `claude-operador` con `roles/datastore.user`. A `claude-operador` se le dieron además (2-dic) Cloud Datastore Owner, Service Account Admin, Service Account Key Admin, Project IAM Admin y Secret Manager Admin, para crear todo esto.
- El panel lee y escribe en `panel/lib/repo.ts` (con `PANEL_SA_KEY`; sin ella usa `datos-demo/datos.json`, que no va al repositorio). Usa el transporte web de Firestore (`preferRest`) y la librería fuera del paquete de Next (`serverExternalPackages`); sin transacciones: escritura condicionada a que nadie haya escrito entremedio.
- **El clasificador** (`clasificador/panel.py`, con `PANEL=1` en el job): `PanelFirestore` tiene la misma forma que la planilla, así que `registrar_acordado`, `marcar_cambio`, `anular_uid` y los avisos de "No llegó" funcionan igual en el panel. Además abre un pendiente por cada pendiente reenviado y lo cierra cuando llega el acordado del mismo hilo o cotización. Si llega por correo un camión que ya estaba anotado a mano ese día (misma cotización o cliente), lo une con ese en vez de duplicarlo. Lee solo los últimos 60 días.

## Entrada
- Correo autorizado (colección `usuarios`: Pato bodega, Andrea despachos, Javier devoluciones, gerencia, Lorenzo admin) + código de 6 dígitos enviado desde agente@ (SMTP de mail.alzatec.com), válido 10 minutos y 5 intentos. Sesión firmada en una cookie por 30 días (`SESSION_SECRET`). Sin `SESSION_SECRET` el panel queda abierto en modo demo. Lorenzo (admin) puede "ver como" otro perfil.

## Publicado (2-dic-2026)
- **URL: https://alzatec-agenda.vercel.app** (proyecto `alzatec-agenda` en Vercel, cuenta `lbozzo-3986`, equipo `lorenzo-vercel1`). Se entra con el correo autorizado y el código de 6 dígitos que llega desde agente@.
- Variables de producción (cargadas sin mostrarlas): `PANEL_SA_KEY` (secreto `panel-sa-key`), `SMTP_PASS` (secreto `agente-pw`), `SESSION_SECRET` (al azar), `SMTP_USER`, `SMTP_HOST`, `SMTP_PORT`. Si se cambia `SESSION_SECRET`, todos tienen que volver a entrar.
- Token de Vercel: secreto de red del entorno (host `api.vercel.com`). En la API mandar `Authorization: Bearer proxy-injected`; en la CLI `--token proxyinjected` (la CLI no acepta guiones) y el proxy pone el real.
- **Volver a desplegar** (desde la raíz del repo): `npx -y vercel@latest deploy --prod --yes --token proxyinjected --cwd panel`. `panel/.vercel/project.json` (fuera del repo) lleva `{"projectId":"prj_oGk2ini8WRdjdC360o6yJ287neag","orgId":"team_BKuOUMMJapKvJFLxPnUe795H"}`; si falta, crearlo con eso. `panel/.vercelignore` deja fuera `datos-demo`, `herramientas`, `node_modules` y `.next`.
- Vercel rechaza versiones de Next.js con vulnerabilidades conocidas: se subió a 15.5.29. Si vuelve a pasar, `npm install next@15` (última 15.x) en `panel/` y desplegar de nuevo.
- Verificado: `/entrar` carga (200); sin sesión `/pizarra` lleva a `/entrar` y `/api/pendientes` da 401.
