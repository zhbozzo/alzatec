// Grabación "pro" del panel (modo demo en localhost:3200): captura cuadros al doble de resolución (CDP screencast)
// y deja un registro de escenas, cortes, mouse, clics y cámara para que render.py arme el video.
// Uso: node grabar.js general|super   → toma-<tipo>/ (cuadros/*.jpg, registro.json)
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const DIR = __dirname;
const TIPO = process.argv[2];
const URL = "http://localhost:3200";
const OUT = path.join(DIR, `toma-${TIPO}`);
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, "cuadros"), { recursive: true });

const ahora = () => Date.now() / 1000;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const VOZ = {};
for (const f of fs.readdirSync(path.join(DIR, "voz"))) if (f.startsWith(TIPO + "-") && f.endsWith(".json")) VOZ[f.slice(TIPO.length + 1, -5)] = JSON.parse(fs.readFileSync(path.join(DIR, "voz", f), "utf8"));
const ADELANTO = 0.35; // la voz parte 0,35 s después del inicio de la escena
const XF = 0.4; // fundido entre tramos (render.py usa lo mismo)

const reg = { escenas: [], cortes: [], mouse: [], clics: [], camara: [], cuadros: [] };

(async () => {
  const b = await chromium.launch({ args: ["--lang=es-CL"], env: { ...process.env, LANG: "es_CL.UTF-8", LANGUAGE: "es_CL:es" } });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: "es-CL", timezoneId: "America/Santiago" });
  const quien = async (correo) => ctx.addCookies([{ name: "demo", value: correo, url: URL }]);
  await quien(TIPO === "super" ? "abozzo@alzatec.com" : "pfarias@alzatec.com");
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  let n = 0;
  cdp.on("Page.screencastFrame", async ({ data, metadata, sessionId }) => {
    const f = `${String(n++).padStart(6, "0")}.jpg`;
    fs.writeFileSync(path.join(OUT, "cuadros", f), Buffer.from(data, "base64"));
    reg.cuadros.push([metadata.timestamp, f]);
    cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 88, maxWidth: 2880, maxHeight: 1800, everyNthFrame: 1 });

  // --- mouse: trayectoria suave (la misma curva la dibuja render.py) ---
  let mx = 720, my = 450;
  async function irA(x, y, dur) {
    const d = Math.hypot(x - mx, y - my);
    if (d < 2) return;
    dur = dur ?? Math.min(1.05, Math.max(0.5, 0.42 + d / 1500));
    const t0 = ahora();
    reg.mouse.push({ t0, t1: t0 + dur, x0: mx, y0: my, x1: x, y1: y });
    for (;;) {
      const k = (ahora() - t0) / dur;
      if (k >= 1) break;
      const e = ease(k);
      await p.mouse.move(mx + (x - mx) * e, my + (y - my) * e);
      await espera(14);
    }
    await p.mouse.move(x, y);
    mx = x; my = y;
  }
  async function caja(loc) {
    await loc.waitFor({ state: "visible", timeout: 15000 });
    return loc.boundingBox();
  }
  async function mover(loc, o = {}) {
    if (o.scroll) await loc.scrollIntoViewIfNeeded().catch(() => {});
    const bb = await caja(loc);
    await irA(bb.x + (o.dx ?? bb.width / 2), bb.y + (o.dy ?? bb.height / 2), o.dur);
    await espera(o.pausa ?? 150);
  }
  async function clic(loc, o = {}) {
    await mover(loc, { ...o, pausa: 90 });
    reg.clics.push({ t: ahora(), x: mx, y: my });
    await p.mouse.down(); await espera(70); await p.mouse.up();
    await espera(o.despues ?? 350);
  }
  async function escribir(loc, texto, ms = 45) { await clic(loc, { despues: 120 }); await loc.pressSequentially(texto, { delay: ms }); await espera(200); }

  // --- cámara: zona a la que acercarse (CSS px), o null para ver todo ---
  async function cam(...locs) {
    if (!locs.length || locs[0] === null) { reg.camara.push({ t: ahora(), rect: null }); return; }
    const opts = typeof locs[locs.length - 1] === "object" && !locs[locs.length - 1].boundingBox ? locs.pop() : {};
    const bbs = [];
    for (const l of locs) bbs.push(await caja(l));
    const x0 = Math.min(...bbs.map((r) => r.x)), y0 = Math.min(...bbs.map((r) => r.y));
    const x1 = Math.max(...bbs.map((r) => r.x + r.width)), y1 = Math.max(...bbs.map((r) => r.y + r.height));
    reg.camara.push({ t: ahora(), rect: [x0, y0, x1 - x0, y1 - y0], zmax: opts.zmax });
  }

  // --- escenas sincronizadas con la voz ---
  let actual = null;
  function hasta(frase) {
    const v = VOZ[actual.nombre];
    const i = v.texto.toLowerCase().indexOf(frase.toLowerCase());
    if (i < 0) throw new Error(`frase no encontrada en ${actual.nombre}: ${frase}`);
    const meta = actual.ini + ADELANTO + v.ini[i] + actual.quitado - 0.25;
    const falta = meta - ahora();
    return falta > 0 ? espera(falta * 1000) : Promise.resolve();
  }
  async function cortar(fn) { // lo que pasa adentro (cargas) no se ve en el video
    const a = ahora(); await fn(); await espera(250); const z = ahora();
    reg.cortes.push([a, z]); actual.quitado += z - a + XF;
  }
  async function escena(nombre, prep, accion) {
    if (prep) await prep();
    await espera(1150); // que la cámara termine de moverse antes de empezar a mostrar
    actual = { nombre, ini: ahora(), quitado: 0 };
    await accion();
    const fin = actual.ini + ADELANTO + VOZ[nombre].fin[VOZ[nombre].fin.length - 1] + actual.quitado + 0.9;
    if (fin > ahora()) await espera((fin - ahora()) * 1000);
    reg.escenas.push({ nombre, ini: actual.ini, fin: ahora() });
  }
  const ir = async (ruta) => { await p.goto(URL + ruta, { waitUntil: "networkidle" }); await espera(500); };
  const boton = (nombre, exact = true) => p.getByRole("button", { name: nombre, exact });

  if (TIPO === "general") {
    let modoEntrar = "codigo";
    await p.route("**/api/entrar", (r) => r.fulfill({ json: modoEntrar === "codigo" ? { paso: "codigo", nueva: true, nombre: "Pato" } : { paso: "clave", nombre: "Pato" } }));
    await p.route("**/api/entrar/codigo", (r) => r.fulfill({ json: { ok: true, inicio: "/pizarra" } }));
    const tarjeta = (texto) => p.locator(`section.vidrio button[title*="${texto}"]`).first();

    await escena("entrar", async () => { await ir("/entrar"); await cam(p.locator("main .vidrio").first(), { zmax: 1.75 }); }, async () => {
      await hasta("Para entrar");
      await escribir(p.locator("#correo"), "pfarias@alzatec.com", 38);
      await hasta("La primera vez");
      await clic(boton("Seguir"), { despues: 500 });
      await cam(p.locator("main .vidrio").first(), { zmax: 1.6 });
      await escribir(p.locator("#codigo"), "482915", 90);
      await hasta("creas tu clave");
      await escribir(p.locator("#clave"), "Bodega2026", 55);
      await hasta("Desde ahí");
      await clic(boton("Guardar clave y entrar"), { despues: 100 });
      await cortar(async () => { await p.waitForURL("**/pizarra"); await p.waitForLoadState("networkidle"); await espera(700); await cam(null); });
    });
    await escena("pizarra", null, async () => {
      await hasta("día por día");
      await cam(p.locator("section.vidrio").first(), { zmax: 1.15 });
      await mover(p.getByText("Lun 30 nov").first(), { pausa: 300 });
      await mover(p.getByText("Vie 4 dic").first());
      await hasta("con los horarios");
      await cam(p.getByText("08:00").first(), p.getByText("16:00").first(), { zmax: 1.6 });
      await mover(p.getByText("08:00").first(), { pausa: 300 });
      await mover(p.getByText("16:00").first(), { dur: 1.3 });
      await hasta("Cada tarjeta");
      await cam(tarjeta("INGEVEC"), { zmax: 2.1 });
      await mover(tarjeta("INGEVEC"), { pausa: 200 });
      await hasta("Los despachos van en azul");
      await cam(null);
      await clic(boton("Todos"), { despues: 400 });
      await hasta("A la derecha");
      await cam(p.getByText("Total", { exact: true }).first(), p.locator("section.vidrio .cifra").last(), { zmax: 1.9 });
      await mover(p.locator("section.vidrio .cifra").nth(1), { pausa: 300 });
      await mover(p.locator("section.vidrio .cifra").nth(3));
    });
    await escena("solos", async () => { await clic(boton("Despachos"), { despues: 500 }); await cam(null); }, async () => {
      await cam(tarjeta("VITAL"), { zmax: 2 });
      await mover(tarjeta("VITAL").locator("svg").last(), { pausa: 200 });
      await hasta("Si a un despacho");
      await cam(p.getByText("despachos no tienen").first(), { zmax: 1.7 });
      await mover(p.getByText("despachos no tienen").first());
      await hasta("aparece marcado");
      await cam(tarjeta("VITAL"), tarjeta("EBCO"), { zmax: 2 });
      await mover(tarjeta("VITAL").locator("span.chip", { hasText: "falta" }));
    });
    await escena("detalle", null, async () => {
      await clic(tarjeta("VITAL"), { despues: 600 });
      const cajon = p.locator("aside");
      await cam(cajon, { zmax: 1.5 });
      await hasta("Aquí marcas");
      await cam(cajon.getByRole("button", { name: "Llegó", exact: true }), cajon.getByRole("button", { name: "Anular" }), { zmax: 2 });
      await mover(cajon.getByRole("button", { name: "Llegó", exact: true }), { pausa: 250 });
      await mover(cajon.getByRole("button", { name: "No llegó", exact: true }));
      await hasta("escribes una nota");
      await cam(cajon.locator("textarea"), { zmax: 2 });
      await escribir(cajon.locator("textarea"), "Llegó con 15 min de atraso", 38);
      await hasta("y ves el correo");
      await cam(cajon.getByRole("button", { name: "Ver correo" }), cajon.getByText("Historial"), { zmax: 1.8 });
      await mover(cajon.getByRole("button", { name: "Ver correo" }));
      await hasta("Si marcas que no llegó");
      await cam(cajon, { zmax: 1.5 });
      await mover(cajon.getByRole("button", { name: "No llegó", exact: true }));
    });
    await escena("agregar", async () => { await p.keyboard.press("Escape"); await p.locator("aside button[aria-label=Cerrar]").click().catch(() => {}); await espera(400); await cam(null); }, async () => {
      const hueco = p.locator("button[aria-label^='Agregar el jue 3'][aria-label$='15:00']");
      await hasta("haz clic en un horario vacío");
      await cam(hueco, { zmax: 1.8 });
      await mover(hueco);
      await hasta("o en Agregar camión");
      await cam(boton("Agregar camión"), { zmax: 2 });
      await mover(boton("Agregar camión"));
      await clic(hueco, { despues: 600 });
      const f = p.locator("form").last();
      await cam(f.getByText("Fecha").first(), f.getByPlaceholder("EBCO, INARCO…"), { zmax: 1.9 });
      await escribir(f.getByPlaceholder("EBCO, INARCO…"), "CONSTRUCTORA EJEMPLO", 30);
      await cam(f.getByPlaceholder("EBCO, INARCO…"), f.getByPlaceholder("28870"), { zmax: 1.9 });
      await escribir(f.locator("input").nth(2), "EDIFICIO CENTRO", 30);
      await escribir(f.getByPlaceholder("28870"), "29150", 50);
      await cam(f.getByRole("button", { name: "Vendedor" }), f.locator("input[type=number]"), { zmax: 1.9 });
      await clic(f.getByRole("button", { name: "Vendedor" }), { despues: 350 });
      await clic(p.getByRole("option").nth(3), { despues: 300 });
      await clic(f.getByRole("button", { name: "Familia" }), { despues: 350 });
      await clic(p.getByRole("option", { name: "Multi" }), { despues: 300 });
      await escribir(f.locator("input[type=number]"), "4.5", 70);
      await hasta("y lo guardas");
      await cam(f.getByRole("button", { name: "Guardar" }), f.getByRole("button", { name: "Cancelar" }), { zmax: 2 });
      await clic(f.getByRole("button", { name: "Guardar" }), { despues: 500 });
      await cam(tarjeta("CONSTRUCTORA EJEMPLO"), { zmax: 1.8 });
      await mover(tarjeta("CONSTRUCTORA EJEMPLO"));
    });
    await escena("comercial", async () => { await cam(null); }, async () => {
      await cam(tarjeta("SALFA"), { zmax: 2 });
      await mover(tarjeta("SALFA"));
      await hasta("arriba de la pizarra");
      const aviso = p.getByText(/por validar esta semana/).first();
      await cam(aviso, { zmax: 1.7 });
      await mover(aviso);
      await hasta("Quien agenda");
      await clic(tarjeta("SALFA"), { despues: 600 });
      const caja2 = p.locator("aside").getByText("Lo anotó un comercial");
      await cam(caja2, { zmax: 2 });
      await hasta("toca Validar");
      await clic(p.getByRole("button", { name: "Validar: queda agendado" }), { despues: 700 });
    });
    await escena("hoy", async () => { await p.locator("aside button[aria-label=Cerrar]").click().catch(() => {}); await espera(300); await cam(null); }, async () => {
      await clic(p.getByRole("link", { name: "Hoy" }).first(), { despues: 500 });
      await hasta("en grande");
      await cam(p.getByText("Camiones", { exact: true }).first(), p.getByText("Toneladas", { exact: true }).first(), { zmax: 1.6 });
      await mover(p.getByText("Camiones", { exact: true }).first());
      await hasta("para marcarlos");
      const primera = p.getByRole("button", { name: "Llegó", exact: true }).first();
      await cam(primera.locator("xpath=ancestor::div[contains(@class,'rounded-[18px]')][1]"), { zmax: 2 });
      await clic(primera, { despues: 500 });
      await mover(p.getByRole("button", { name: "No llegó", exact: true }).first());
    });
    await escena("pendientes", async () => { await quien("asistentetecnico@alzatec.com"); await ir("/pendientes"); await cam(null); }, async () => {
      await hasta("Los correos del mismo pedido");
      const varios = p.getByText(/correos? anteriores? del mismo pedido/).first();
      const tarj = varios.locator("xpath=ancestor::div[contains(@class,'vidrio')][1]");
      await cam(tarj, { zmax: 1.7 });
      await clic(varios, { despues: 500 });
      await cam(tarj, { zmax: 1.7 });
      await hasta("Con Agendar y confirmar");
      await mover(tarj.getByRole("button", { name: "Agendar y confirmar" }));
      await hasta("con Cerrar");
      await mover(tarj.getByRole("button", { name: "Cerrar" }));
    });
    await escena("confirmar", async () => {
      await clic(p.getByRole("button", { name: "Agendar y confirmar" }).first(), { despues: 700 });
      const f = p.locator("form").last();
      if (!(await f.locator("input[type=date]").inputValue())) await f.locator("input[type=date]").fill("2026-12-04");
      await cam(f, { zmax: 1.45 });
    }, async () => {
      const f = p.locator("form").last();
      await clic(f.getByRole("button", { name: "Hora" }), { despues: 300 });
      await clic(p.getByRole("option", { name: "10:00" }), { despues: 300 });
      await clic(f.getByRole("button", { name: "Guardar" }), { despues: 800 });
      const m = p.getByRole("heading", { name: "Enviar confirmación por correo" }).locator("xpath=../..");
      await cam(m, { zmax: 1.5 });
      await hasta("con el día");
      await mover(m.locator("textarea"), { dy: 120 });
      const para = m.locator("input").first();
      if (!(await para.inputValue())) await escribir(para, "obra@cliente.cl", 40);
      await hasta("El envío directo");
      await clic(m.getByRole("button", { name: "Enviar", exact: true }), { despues: 500 });
      const aviso = m.getByText("Todavía no se puede usar");
      await cam(aviso.locator("xpath=../.."), { zmax: 2 });
      await hasta("abrirlo ya escrito");
      await mover(m.getByText("abrirlo ya escrito en tu correo"));
    });
    await escena("reportes", async () => { await quien("pfarias@alzatec.com"); await ir("/reportes"); await cam(null); }, async () => {
      await hasta("camiones, toneladas");
      await cam(p.getByText("Camiones hasta hoy").first().locator("xpath=ancestor::div[contains(@class,'grid')][1]"), { zmax: 1.5 });
      await mover(p.getByText("Camiones hasta hoy").first());
      await mover(p.getByText("Toneladas hasta hoy").first());
      await hasta("no asiste y sin hora");
      await p.mouse.wheel(0, 700); await espera(500);
      await cam(p.getByText("No asiste por vendedor"), p.getByText("Detalle por vendedor"), { zmax: 1.5 });
      await mover(p.getByText("No asiste por vendedor"));
      await hasta("por familia y por semana");
      await cam(p.getByText("Toneladas por semana").first(), { zmax: 1.4 });
      await mover(p.getByText("Toneladas por semana").first());
    });
    await escena("cierre", async () => {
      modoEntrar = "clave"; await ir("/entrar");
      await p.locator("#correo").fill("pfarias@alzatec.com"); await boton("Seguir").click(); await espera(700);
      await cam(p.locator("main .vidrio").first(), { zmax: 1.75 });
    }, async () => {
      await hasta("si olvidas tu clave");
      await cam(boton("Olvidé mi clave"), p.locator("#clave"), { zmax: 2.1 });
      await mover(boton("Olvidé mi clave"));
    });
  } else {
    await p.route("**/api/entrar", (r) => r.fulfill({ json: { paso: "solicitud", yaPedida: false } }));
    await p.route("**/api/solicitud", (r) => r.fulfill({ json: { ok: true } }));
    const seccion = (titulo) => p.locator("section").filter({ has: p.getByRole("heading", { name: titulo }) }).first();
    const modal = () => p.locator("form").last();

    await escena("equipo", async () => { await ir("/equipo"); await cam(null); }, async () => {
      await hasta("Ustedes deciden");
      await cam(seccion("Personas"), { zmax: 1.4 });
      await mover(seccion("Personas").getByRole("heading"));
      await hasta("Todo se maneja en Equipo");
      await cam(p.getByRole("link", { name: /Equipo/ }).first(), { zmax: 2.2 });
      await mover(p.getByRole("link", { name: /Equipo/ }).first());
    });
    await escena("solicitud", async () => { await ir("/entrar"); await cam(p.locator("main .vidrio").first(), { zmax: 1.75 }); }, async () => {
      await escribir(p.locator("#correo"), "jperez@alzatec.com", 32);
      await clic(boton("Seguir"), { despues: 500 });
      await escribir(p.locator("#nombre"), "Juan Pérez", 40);
      await clic(boton("Pedir acceso"), { despues: 300 });
      await hasta("A ustedes les llega");
      await cortar(async () => { await ir("/equipo"); await cam(seccion("Piden entrar"), { zmax: 1.6 }); await espera(1100); });
      await mover(p.getByText("Juan Pérez").first());
    });
    await escena("aprobar", null, async () => {
      await clic(boton("Aprobar"), { despues: 500 });
      await cam(modal(), { zmax: 1.35 });
      await hasta("por ejemplo Bodega");
      await clic(boton("Bodega"), { despues: 300 });
      await hasta("Puedes cambiar");
      await clic(p.getByRole("checkbox", { name: /Reportes/ }), { despues: 300 });
      await hasta("qué puede hacer");
      await mover(p.getByRole("checkbox", { name: /Marcar llegadas/ }));
      await hasta("Al dar acceso");
      await cam(boton("Dar acceso"), { zmax: 2 });
      await clic(boton("Dar acceso"), { despues: 600 });
      await cam(null);
    });
    await escena("comercial_plantilla", async () => {
      await boton("Agregar persona").click(); await espera(500);
      await p.getByPlaceholder("nombre@alzatec.com", { exact: true }).fill("mdiaz@alzatec.com");
      await p.getByPlaceholder("Cómo se va a ver en el panel").fill("María José");
      await cam(modal(), { zmax: 1.35 });
    }, async () => {
      await hasta("plantilla Comercial");
      await clic(boton("Comercial"), { despues: 300 });
      await hasta("ve la pizarra");
      await mover(p.getByRole("checkbox", { name: /Pizarra/ }));
      await hasta("puede anotar camiones");
      await cam(p.getByRole("checkbox", { name: /Anotar como comercial/ }), { zmax: 2 });
      await mover(p.getByRole("checkbox", { name: /Anotar como comercial/ }));
      await hasta("Si quieres");
      await cam(p.getByRole("checkbox", { name: /no necesitan validación/ }), { zmax: 2.1 });
      await mover(p.getByRole("checkbox", { name: /no necesitan validación/ }));
      await hasta("marca:");
      await clic(p.getByRole("checkbox", { name: /no necesitan validación/ }), { despues: 300 });
    });
    await escena("editar", async () => { await boton("Dar acceso").click(); await espera(800); await cam(null); }, async () => {
      const fila = seccion("Personas").getByRole("button", { name: /^Javier/ });
      await cam(fila, { zmax: 2 });
      await clic(fila, { despues: 500 });
      await cam(modal(), { zmax: 1.35 });
      await hasta("Los cambios valen");
      await clic(p.getByRole("checkbox", { name: /Marcar llegadas/ }), { despues: 300 });
      await clic(boton("Guardar"), { despues: 500 });
      await hasta("Y con el basurero");
      await cam(fila, p.getByRole("button", { name: "Sacar a Javier" }), { zmax: 2 });
      await mover(p.getByRole("button", { name: "Sacar a Javier" }));
    });
    await escena("vercomo", async () => { await cam(null); }, async () => {
      const yo = p.getByRole("button", { name: "Ver el panel como" });
      await cam(yo, { zmax: 2.2 });
      await clic(yo, { despues: 500 });
      await cam(p.getByRole("listbox"), { zmax: 1.8 });
      await clic(p.getByRole("option", { name: /Ver como Pato/ }).first(), { despues: 100, scroll: true });
      await cortar(async () => { await p.waitForLoadState("networkidle"); await espera(900); await cam(p.getByText("Estás viendo el panel como"), { zmax: 1.6 }); await espera(1100); });
      await hasta("Arriba aparece");
      await mover(p.getByText("Estás viendo el panel como"));
      await hasta("con Volver a lo mío");
      await mover(boton("Volver a lo mío"));
    });
    await escena("comerciales", async () => { await ctx.clearCookies({ name: "como" }).catch(async () => { await p.evaluate(() => { document.cookie = "como=; path=/; max-age=0"; }); }); await ir("/equipo"); await cam(seccion("Comerciales").getByText("MJD", { exact: true }), seccion("Comerciales").getByText("pgonzalez@alzatec.com"), { zmax: 1.9 }); }, async () => {
      await hasta("con el código");
      await mover(seccion("Comerciales").getByText("MR", { exact: true }));
      await hasta("Con el correo");
      await mover(seccion("Comerciales").getByText("mrojas@alzatec.com"));
    });
    await escena("cierre", async () => { await cam(null); }, async () => {
      await cam(seccion("Personas"), { zmax: 1.4 });
      await mover(seccion("Personas").getByText("Superadmin").first());
      await hasta("Por eso conviene");
      await cam(null);
    });
  }
  await espera(500);
  await cdp.send("Page.stopScreencast").catch(() => {});
  await espera(300);
  fs.writeFileSync(path.join(OUT, "registro.json"), JSON.stringify(reg));
  await b.close();
  console.log("listo", TIPO, reg.escenas.map((e) => `${e.nombre} ${(e.fin - e.ini).toFixed(1)}s`).join(" | "), "| cuadros", reg.cuadros.length, "| cortes", reg.cortes.length);
})().catch((e) => { console.error(e); process.exit(1); });
