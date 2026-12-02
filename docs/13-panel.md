# Panel de agenda (Vercel)

Pedido del 2-dic-2026: un panel web (Vercel, estilo vidrio con animaciones) donde Pato, Andrea y Javier manejan cada uno su agenda, que tenga lo de la pizarra de Pato ("PIZARRA DESPACHOS 2026") y que la reemplace. Lo automático (correos confirmados) sigue entrando solo. Cambia lo decidido antes ("todo solo en Google Sheets"): la planilla sigue en paralelo hasta que se use el panel.

Código en `panel/` (Next.js 15, Tailwind 3, framer-motion). `npm run dev` (puerto 3100).

Diseño: el sistema "vidrio" del panel de Duemint (`duemint-ops/templates-duemint`, `vidrio.css` y `reporteria.css`): claro por defecto y oscuro según el equipo o el botón de tema; fondo con luces fijas; tarjetas translúcidas con filo de luz; la opción elegida como pastilla blanca que se desliza; botón principal azul; barras de gráficos de vidrio; letra Barlow. Los colores están como variables en `panel/app/globals.css`.

## Vistas
- **Pizarra** (Pato): días por horarios como su Excel (8:00 a 12:00 y 14:00 a 16:00, más "sin hora"); cada camión ocupa medias horas según su carga y no cruza la hora de almuerzo; avisa en amarillo si dos del mismo tipo comparten horario; total del día por familia (Multi, Euro, Alzap). Clic en un horario vacío agrega un camión; clic en un camión abre el detalle (estado, nota, editar, ver correo, historial).
- **Hoy**: lo de hoy en grande para marcar Llegó / No llegó desde el celular.
- **Pendientes** (Andrea despachos, Javier devoluciones): lo que el cliente pidió y nadie confirmó; "Agendar" crea el camión y cierra el pendiente; "Cerrar" pide el motivo.
- **Reportes**: lo de la reunión comercial de Pato: no asiste y sin hora por vendedor, toneladas por semana y familia.

## Datos
- Por ahora `panel/datos-demo/datos.json` (no va al repositorio), armado con `panel/herramientas/unir_datos.py` desde la Agenda exportada, la pizarra de Pato y los eventos `clasificado` de Cloud Logging. Los cambios quedan en memoria.
- Toda lectura y escritura pasa por `panel/lib/repo.ts`, para cambiar a la base de datos en un solo lugar.

## Falta
1. **Base de datos**: Firestore en `alzatec` (southamerica-west1). Crearla quedó bloqueado hasta que el usuario lo autorice.
2. **Vercel**: falta el token (secreto de red `api.vercel.com`, `Authorization: Bearer …`).
3. **Entrada**: correo de Alzatec + código de 6 dígitos enviado desde agente@ (sin contraseñas). Hoy hay un selector "Ver como" de demo.
4. **Clasificador**: escribir también en la base (acordados y pendientes) y leer de ahí los "No llegó" para avisar.
