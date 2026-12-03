# Videos del panel

Dos tutoriales: uso general (Pato, Andrea, Javier, comerciales; 2:50) y superadministradores (1:41). Hechos el 3-dic-2026.
Estilo "producto": la ventana del panel sobre un fondo, cámara que se acerca a lo que se explica (amarrada a la frase de la
narración), mouse suave dibujado después de grabar con efecto de clic, subtítulos, capítulos, portada, cierre y música que
baja cuando habla la voz.

1. **Voz** (`tts.py`): ElevenLabs, voz "Catalina - Español Chileno" (`6Gr4AVmTax1pMJO0lHRK`; el usuario no quiso su propia
   voz), modelo `eleven_v4`, con tiempos por carácter (`voz/<video>-<escena>.mp3` y `.json`). El texto está en `guion.json`;
   "Alzatéc" va con tilde para que el acento quede al final (en los subtítulos se muestra "Alzatec").
   Música: ElevenLabs `/v1/music` (piano y sintetizador suaves, ~200 s) en `musica.mp3`.
2. **Grabación** (`grabar.js general|super`): el panel en modo demo (`cd panel && npm run build && env -u PANEL_SA_KEY -u
   SESSION_SECRET npx next start -p 3200`, con `panel/datos-demo/datos.json`). Antes del general, anotar un camión como
   comercial (POST a `/api/camiones` con la cookie `demo=mrojas@alzatec.com`: SALFA, jue 3-dic 14:00). Reiniciar el servidor
   entre videos (los cambios de la demo quedan en memoria). Captura cuadros al doble de resolución por CDP y registra
   escenas, cortes (cargas que no se muestran), mouse, clics y cámara (`toma-<video>/`). `hasta("frase")` espera a que la voz
   llegue a esa frase; `cam(locator…)` acerca la cámara; `cortar(fn)` saca del video lo que pasa adentro.
3. **Armado** (`render.py general|super`, con `--muestras 10,40` para revisar cuadros sueltos): necesita opencv y numpy, y
   las fuentes Barlow en `fuentes/` (google/fonts, ofl/barlow). Arma 1920x1080 a 30 cuadros, audio normalizado a −16 LUFS.

Los archivos de voz, música, tomas y videos no van al repositorio.
