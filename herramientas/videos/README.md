# Videos del panel

Dos tutoriales del panel de agenda: uso general (Pato, Andrea, Javier, comerciales) y superadministradores.

1. Narración: `guion.json` (escena → texto). Se genera con ElevenLabs, voz "Catalina - Español Chileno" (`6Gr4AVmTax1pMJO0lHRK`; el usuario no quiso su propia voz), modelo `eleven_v4`; "Alzatéc" va con tilde para que el acento quede al final, mp3 (`voz-<video>-<escena>.mp3`), y `duraciones.json` con lo que dura cada una.
2. Grabación: el panel en modo demo (`cd panel && npm run build && env -u PANEL_SA_KEY -u SESSION_SECRET npx next start -p 3200`, con `panel/datos-demo/datos.json`). Antes del video general, anotar un camión como comercial (POST a `/api/camiones` con la cookie `demo=mrojas@alzatec.com`) para la escena de Validar. `node grabar.js general|super`: cada escena dura al menos lo que su voz; el navegador va en español (`--lang=es-CL`) para que las fechas salgan 03/12/2026.
3. Si una narración no cabe en su escena (por décimas), acelerarla con `atempo` (hasta ~3%) antes de mezclar.
4. Mezcla: `python3 mezclar.py general "salida.mp4"` pone cada voz al inicio de su escena (`tiempos-<video>.json`) y exporta MP4 (H.264 + AAC).

Hechos el 2-dic-2026 (3:09 y 1:45). Los archivos de voz y video no van al repositorio.
