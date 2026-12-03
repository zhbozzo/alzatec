# Videos del panel

Cuatro tutoriales, uno completo por rol (3-dic-2026): bodega (Pato), despachos y devoluciones (Andrea, Javier), comerciales y superadministradores.
Estilo "producto": la ventana del panel sobre un fondo, cámara que se acerca a lo que se explica (amarrada a la frase de la
narración), mouse suave dibujado después de grabar con efecto de clic, subtítulos, capítulos, portada, cierre y música que
baja cuando habla la voz.

1. **Voz** (`tts.py`): ElevenLabs, voz "Catalina - Español Chileno" (`6Gr4AVmTax1pMJO0lHRK`; el usuario no quiso su propia
   voz), modelo `eleven_v4`, con tiempos por carácter (`voz/<video>-<escena>.mp3` y `.json`). El texto está en `guion.json`;
   "Alzatéc" va con tilde para que el acento quede al final (en los subtítulos se muestra "Alzatec").
   Música: ElevenLabs `/v1/music` (piano y sintetizador suaves, ~200 s) en `musica.mp3`.
2. **Grabación** (`grabar.js bodega|despachos|comerciales|super`; antes de cada uno `bash demo.sh`, que reinicia la demo y anota el camión del comercial): el panel en modo demo (`cd panel && npm run build && env -u PANEL_SA_KEY -u
   SESSION_SECRET npx next start -p 3200`, con `panel/datos-demo/datos.json`). Antes del general, anotar un camión como
   comercial (POST a `/api/camiones` con la cookie `demo=mrojas@alzatec.com`: SALFA, jue 3-dic 14:00). Reiniciar el servidor
   entre videos (los cambios de la demo quedan en memoria). Captura cuadros al doble de resolución por CDP y registra
   escenas, cortes (cargas que no se muestran), mouse, clics y cámara (`toma-<video>/`). `hasta("frase")` se adelanta 0,9 s a
   la frase (lo que tarda la cámara en llegar); `cam(locator…)` acerca la cámara; `abrir(clic, lo_que_aparece)` hace que la
   cámara parta en el clic hacia el panel o la ventana que se abre; `cortar(fn)` saca del video lo que pasa adentro. Al
   terminar imprime los **atrasos** (frases a las que la imagen llegó tarde): si uno pasa de ~1,5 s, alargar la narración o
   acortar la acción.
3. **Armado** (`render.py <video>`, con `--muestras 10,40` para revisar cuadros sueltos): necesita opencv y numpy, y
   las fuentes Barlow en `fuentes/` (google/fonts, ofl/barlow). Arma 1920x1080 a 30 cuadros, audio normalizado a −16 LUFS.

Los archivos de voz, música, tomas y videos no van al repositorio.
