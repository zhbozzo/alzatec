// Grabación de los videos del panel (modo demo en localhost:3200): cuadros al doble de resolución (CDP screencast) y un
// registro de escenas, cortes, mouse, clics y cámara para render.py.
// Uso: node grabar.js bodega|despachos|comerciales|super   → toma-<tipo>/ (cuadros/*.jpg, registro.json)
// Sincronía: la cámara llega a lo que se nombra justo cuando la voz lo dice (hasta() se adelanta 0,9 s, lo que tarda la
// cámara), y al abrir algo (panel lateral, ventana) la cámara parte en el mismo clic hacia lo que se abre.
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
const ADELANTO = 0.35, XF = 0.4, LLEGADA = 0.9;
const PERSONA = {
  bodega: { correo: "pfarias@alzatec.com", nombre: "Pato", inicio: "/pizarra" },
  despachos: { correo: "asistentetecnico@alzatec.com", nombre: "Andrea", inicio: "/pendientes" },
  comerciales: { correo: "mrojas@alzatec.com", nombre: "Magaly", inicio: "/pizarra" },
  super: { correo: "abozzo@alzatec.com", nombre: "Alejandro", inicio: "/equipo" },
}[TIPO];
const reg = { escenas: [], cortes: [], mouse: [], clics: [], camara: [], cuadros: [], atrasos: [] };

(async () => {
  const b = await chromium.launch({ args: ["--lang=es-CL"], env: { ...process.env, LANG: "es_CL.UTF-8", LANGUAGE: "es_CL:es" } });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: "es-CL", timezoneId: "America/Santiago" });
  const quien = async (correo) => ctx.addCookies([{ name: "demo", value: correo, url: URL }]);
  await quien(PERSONA.correo);
  const p = await ctx.newPage();
  p.on("dialog", (d) => { console.log("DIALOGO:", d.message()); d.dismiss().catch(() => {}); });
  const cdp = await ctx.newCDPSession(p);
  let n = 0;
  cdp.on("Page.screencastFrame", async ({ data, metadata, sessionId }) => {
    const f = `${String(n++).padStart(6, "0")}.jpg`;
    fs.writeFileSync(path.join(OUT, "cuadros", f), Buffer.from(data, "base64"));
    reg.cuadros.push([metadata.timestamp, f]);
    cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 88, maxWidth: 2880, maxHeight: 1800, everyNthFrame: 1 });

  // --- mouse ---
  let mx = 720, my = 450;
  async function irA(x, y, dur) {
    const d = Math.hypot(x - mx, y - my);
    if (d < 2) return;
    dur = dur ?? Math.min(0.95, Math.max(0.45, 0.38 + d / 1600));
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
  async function caja(loc) { await loc.waitFor({ state: "visible", timeout: 15000 }); return loc.boundingBox(); }
  async function mover(loc, o = {}) {
    if (o.scroll) await loc.scrollIntoViewIfNeeded().catch(() => {});
    const bb = await caja(loc);
    await irA(bb.x + (o.dx ?? bb.width / 2), bb.y + (o.dy ?? bb.height / 2), o.dur);
    await espera(o.pausa ?? 120);
  }
  async function clic(loc, o = {}) {
    await mover(loc, { ...o, pausa: 80 });
    const t = ahora();
    reg.clics.push({ t, x: mx, y: my });
    await p.mouse.down(); await espera(60); await p.mouse.up();
    await espera(o.despues ?? 250);
    return t;
  }
  async function escribir(loc, texto, ms = 22) { await clic(loc, { despues: 80 }); await loc.pressSequentially(texto, { delay: ms }); await espera(100); }
  async function elegir(f, selector, opcion) {
    await clic(f.getByRole("button", { name: selector }), { despues: 200 });
    await clic(p.getByRole("option", { name: opcion, exact: true }).first(), { despues: 160, scroll: true });
  }

  // --- cámara ---
  async function cam(...locs) {
    if (!locs.length || locs[0] === null) { reg.camara.push({ t: ahora(), rect: null, desde: locs[1]?.desde }); return; }
    const opts = typeof locs[locs.length - 1] === "object" && !locs[locs.length - 1].boundingBox ? locs.pop() : {};
    const bbs = [];
    for (const l of locs) bbs.push(await caja(l));
    const x0 = Math.min(...bbs.map((r) => r.x)), y0 = Math.min(...bbs.map((r) => r.y));
    const x1 = Math.max(...bbs.map((r) => r.x + r.width)), y1 = Math.max(...bbs.map((r) => r.y + r.height));
    reg.camara.push({ t: ahora(), rect: [x0, y0, x1 - x0, y1 - y0], zmax: opts.zmax, desde: opts.desde });
  }
  // abrir algo: la cámara sale en el mismo clic hacia lo que aparece (se mide cuando terminó de aparecer)
  async function abrir(locClic, nuevo, opts = {}) {
    const t = await clic(locClic, { despues: 60 });
    let locs = typeof nuevo === "function" ? nuevo() : nuevo;
    locs = Array.isArray(locs) ? locs : [locs];
    await locs[0].waitFor({ state: "visible", timeout: 15000 });
    await espera(420);
    await cam(...locs, { ...opts, desde: t });
  }

  // --- escenas ---
  let actual = null;
  function hasta(frase, antes = LLEGADA) {
    const v = VOZ[actual.nombre];
    const i = v.texto.toLowerCase().indexOf(frase.toLowerCase());
    if (i < 0) throw new Error(`frase no encontrada en ${actual.nombre}: ${frase}`);
    const meta = actual.ini + ADELANTO + v.ini[i] + actual.quitado - antes;
    const falta = meta - ahora();
    if (falta < -0.35) reg.atrasos.push({ escena: actual.nombre, frase, atraso: +(-falta).toFixed(2) });
    return falta > 0 ? espera(falta * 1000) : Promise.resolve();
  }
  async function cortar(fn) { const a = ahora(); await fn(); await espera(250); const z = ahora(); reg.cortes.push([a, z]); actual.quitado += z - a + XF; }
  async function escena(nombre, prep, accion) {
    if (prep) await prep();
    await espera(1150);
    actual = { nombre, ini: ahora(), quitado: 0 };
    await accion();
    const fin = actual.ini + ADELANTO + VOZ[nombre].fin[VOZ[nombre].fin.length - 1] + actual.quitado + 0.9;
    if (fin > ahora()) await espera((fin - ahora()) * 1000);
    reg.escenas.push({ nombre, ini: actual.ini, fin: ahora() });
  }
  const ir = async (ruta) => { await p.goto(URL + ruta, { waitUntil: "networkidle" }); await espera(500); };
  const boton = (nombre, exact = true) => p.getByRole("button", { name: nombre, exact });
  const tarjeta = (texto) => p.locator(`section.vidrio button[title*="${texto}"]`).first();
  const cajon = () => p.locator("aside");
  const form = () => p.locator("form").last();
  const tarjetaLogin = () => p.locator("main .vidrio").first();
  const cerrarCajon = async () => { const x = p.locator("aside button[aria-label=Cerrar]"); if (await x.count()) { await x.click({ timeout: 2000 }).catch(() => {}); await espera(350); } };

  // --- entrada (primera vez, con código) y cierre ("Olvidé mi clave"), iguales en los tres videos de uso ---
  let modoEntrar = TIPO === "super" ? "solicitud" : "codigo";
  await p.route("**/api/entrar", (r) => r.fulfill({ json: modoEntrar === "codigo" ? { paso: "codigo", nueva: true, nombre: PERSONA.nombre }
    : modoEntrar === "clave" ? { paso: "clave", nombre: PERSONA.nombre } : { paso: "solicitud", yaPedida: false } }));
  await p.route("**/api/entrar/codigo", (r) => r.fulfill({ json: { ok: true, inicio: PERSONA.inicio } }));
  await p.route("**/api/solicitud", (r) => r.fulfill({ json: { ok: true } }));

  async function escenaEntrar() {
    await escena("entrar", async () => { await ir("/entrar"); await cam(tarjetaLogin(), { zmax: 1.75 }); }, async () => {
      await hasta("escribe tu correo");
      await escribir(p.locator("#correo"), PERSONA.correo, 30);
      await hasta("te llega un código", 0.4);
      const t = await clic(boton("Seguir"), { despues: 450 });
      await cam(tarjetaLogin(), { zmax: 1.6, desde: t });
      await escribir(p.locator("#codigo"), "482915", 80);
      await hasta("creas tu clave", 0.5);
      await escribir(p.locator("#clave"), "Alzatec2026", 45);
      await hasta("Desde ahí", 0.3);
      await clic(boton("Guardar clave y entrar"), { despues: 100 });
      await cortar(async () => { await p.waitForURL("**" + PERSONA.inicio); await p.waitForLoadState("networkidle"); await espera(700); await cam(null); await espera(1100); });
    });
  }
  async function aOlvide() {
    await cortar(async () => {
      modoEntrar = "clave"; await ir("/entrar");
      await p.locator("#correo").fill(PERSONA.correo); await boton("Seguir").click(); await espera(700);
      await cam(boton("Olvidé mi clave"), p.locator("#clave"), { zmax: 2.1 }); await espera(1100);
    });
    await hasta("Olvidé mi clave", 0.4);
    await mover(boton("Olvidé mi clave"));
  }
  async function escenaCierre(prep) {
    await escena("cierre", prep, async () => {
      await hasta("Todo lo que se acuerda por correo");
      await cam(tarjeta("VITAL"), { zmax: 2.1 });
      await mover(tarjeta("VITAL").locator("svg").last());
      await hasta("si olvidas tu clave", 1.6);
      await aOlvide();
    });
  }

  if (TIPO === "bodega") {
    await escenaEntrar();
    await escena("pizarra", null, async () => {
      await hasta("Cada fila es un día");
      await cam(p.getByText("Lun 30 nov").first(), p.getByText("Vie 4 dic").first(), { zmax: 1.7 });
      await mover(p.getByText("Lun 30 nov").first(), { pausa: 200 });
      await mover(p.getByText("Vie 4 dic").first());
      await hasta("con los horarios");
      await cam(p.getByText("08:00").first(), p.getByText("16:00").first(), { zmax: 1.6 });
      await mover(p.getByText("08:00").first(), { pausa: 200 });
      await mover(p.getByText("16:00").first(), { dur: 1.2 });
      await hasta("Cada tarjeta");
      await cam(tarjeta("INGEVEC"), { zmax: 2.1 });
      await mover(tarjeta("INGEVEC"));
      await hasta("Con las flechas");
      await cam(p.getByRole("button", { name: "Semana anterior" }), p.getByRole("button", { name: "Semana siguiente" }), { zmax: 2.2 });
      await mover(p.getByRole("button", { name: "Semana siguiente" }));
      await hasta("arriba eliges");
      await cam(boton("Despachos"), boton("Todos"), { zmax: 2.2 });
      await mover(boton("Devoluciones"));
    });
    await escena("totales", async () => { await cam(p.getByText("Total", { exact: true }).first(), p.locator("section.vidrio .cifra").last(), { zmax: 1.9 }); }, async () => {
      await hasta("A la derecha", 0.2);
      await mover(p.locator("section.vidrio .cifra").nth(1));
      await hasta("separado por familia");
      await mover(p.locator("section.vidrio .cifra").first().locator("xpath=..").locator(".chip").first());
      await hasta("Los despachos van en azul");
      await cam(null);
      await clic(boton("Todos"), { despues: 300 });
    });
    await escena("avisos", async () => { await clic(boton("Despachos"), { despues: 400 }); await cam(p.getByText(/despachos? no tienen/).first(), p.getByText("comparten horario").first(), { zmax: 1.7 }); }, async () => {
      await hasta("Arriba aparecen los avisos", 0.2);
      await mover(p.getByText("comparten horario").first());
      await hasta("borde ámbar");
      await cam(tarjeta("Enaco"), tarjeta("INARCO · "), { zmax: 2 });
      await mover(tarjeta("Enaco"));
      await hasta("le falta el vendedor");
      await cam(tarjeta("VITAL"), { zmax: 2.1 });
      await mover(tarjeta("VITAL").locator("span.chip", { hasText: "falta" }));
    });
    await escena("completar", null, async () => {
      await hasta("haz clic en el camión");
      await abrir(tarjeta("VITAL"), cajon, { zmax: 1.5 });
      await hasta("luego en Editar datos");
      await abrir(cajon().getByRole("button", { name: "Editar datos" }), () => [form().getByRole("button", { name: "Vendedor" }), form().getByRole("button", { name: "Familia" })], { zmax: 1.9 });
      await hasta("Eliges la familia", 0.5);
      await elegir(form(), "Familia", "Multi");
      await hasta("guardas", 0.4);
      await clic(form().getByRole("button", { name: "Guardar" }), { despues: 500, scroll: true });
      await cerrarCajon();
      await cam(tarjeta("VITAL"), { zmax: 2.1 });
    });
    await escena("marcar", async () => { await cerrarCajon(); await cam(null); }, async () => {
      await abrir(tarjeta("EBCO"), cajon, { zmax: 1.5 });
      await hasta("marcas si llegó");
      await cam(cajon().getByRole("button", { name: "Llegó", exact: true }), cajon().getByRole("button", { name: "Anular" }), { zmax: 2 });
      await mover(cajon().getByRole("button", { name: "Llegó", exact: true }), { pausa: 200 });
      await mover(cajon().getByRole("button", { name: "No llegó", exact: true }));
      await hasta("escribir una nota");
      await cam(cajon().locator("textarea"), { zmax: 2 });
      await escribir(cajon().locator("textarea"), "Llegó con 15 min de atraso", 30);
      await hasta("ver el correo original");
      await cam(cajon().getByRole("button", { name: "Ver correo" }), cajon().getByText("Historial"), { zmax: 1.8 });
      await mover(cajon().getByRole("button", { name: "Ver correo" }));
    });
    await escena("agregar", async () => { await cerrarCajon(); await cam(null); }, async () => {
      await hasta("toca Agregar camión");
      await cam(boton("Agregar camión"), { zmax: 2 });
      await abrir(boton("Agregar camión"), () => [form().locator("input[type=date]"), form().getByRole("button", { name: "Hora" })], { zmax: 1.9 });
      await hasta("Eliges el día y la hora", 0.6);
      await mover(form().locator("input[type=date]"), { pausa: 150 });
      await form().locator("input[type=date]").fill("2026-12-03");
      await elegir(form(), "Hora", "09:00");
      await cam(form().getByText("A esa hora ya está"), form().getByRole("button", { name: "Hora" }), { zmax: 2 });
      await hasta("te avisa", 0.3);
      await mover(form().getByText("A esa hora ya está"), { pausa: 60 });
      await hasta("y eliges otra", 0.6);
      await elegir(form(), "Hora", "15:00");
      await cam(form().getByPlaceholder("EBCO, INARCO…"), form().locator("input[type=number]"), { zmax: 1.6 });
      await escribir(form().getByPlaceholder("EBCO, INARCO…"), "EJEMPLO SPA", 28);
      await escribir(form().locator("input").nth(2), "CENTRO", 28);
      await escribir(form().getByPlaceholder("28870"), "29150", 40);
      await elegir(form(), "Vendedor", "MR · Magaly Rojas");
      await elegir(form(), "Familia", "Euro");
      await escribir(form().locator("input[type=number]"), "4.5", 50);
      await hasta("y guardas", 0.4);
      await clic(form().getByRole("button", { name: "Guardar" }), { despues: 450, scroll: true });
      await cam(tarjeta("EJEMPLO SPA"), { zmax: 1.9 });
    });
    await escena("comercial", async () => { await cam(null); }, async () => {
      await hasta("salen en violeta");
      await cam(tarjeta("SALFA"), { zmax: 2 });
      await mover(tarjeta("SALFA"));
      await hasta("arriba se avisa");
      const aviso = p.getByText(/por validar esta semana/).first();
      await cam(aviso, { zmax: 1.7 });
      await mover(aviso);
      await hasta("Los revisas");
      await abrir(tarjeta("SALFA"), () => cajon().getByText("Lo anotó un comercial"), { zmax: 2 });
      await hasta("tocas Validar", 0.4);
      await clic(p.getByRole("button", { name: "Validar: queda agendado" }), { despues: 600 });
    });
    await escena("hoy", async () => { await cerrarCajon(); await cam(null); }, async () => {
      await clic(p.getByRole("link", { name: "Hoy" }).first(), { despues: 500 });
      await hasta("en grande");
      await cam(p.getByText("Camiones", { exact: true }).first(), p.getByText("Toneladas", { exact: true }).first(), { zmax: 1.6 });
      await mover(p.getByText("Camiones", { exact: true }).first());
      await hasta("para marcarlos");
      const llego = p.getByRole("button", { name: "Llegó", exact: true }).first();
      await cam(llego.locator("xpath=ancestor::div[contains(@class,'rounded-[18px]')][1]"), { zmax: 2 });
      await clic(llego, { despues: 400 });
    });
    await escena("reportes", async () => { await ir("/reportes"); await cam(null); }, async () => {
      await hasta("camiones y toneladas hasta hoy");
      await cam(p.getByText("Camiones hasta hoy").first().locator("xpath=ancestor::div[contains(@class,'grid')][1]"), { zmax: 1.5 });
      await mover(p.getByText("Camiones hasta hoy").first());
      await hasta("comparados con los mismos días");
      await cam(p.getByText("Camiones hasta hoy").first().locator("xpath=ancestor::div[contains(@class,'vidrio')][1]"), { zmax: 2.2 });
      await mover(p.getByText(/vs 1–/).first());
      await hasta("Más abajo", 1.2);
      await p.mouse.wheel(0, 700); await espera(450);
      await cam(p.getByText("No asiste por vendedor"), p.getByText("Detalle por vendedor"), { zmax: 1.5 });
      await mover(p.getByText("No asiste por vendedor"));
      await hasta("por familia y por semana");
      await cam(p.getByText("Toneladas por semana").first(), p.getByText("Detalle por semana").first(), { zmax: 1.4 });
      await mover(p.getByText("Toneladas por semana").first());
    });
    await escenaCierre(async () => { await ir("/pizarra"); await cam(null); });
  } else if (TIPO === "despachos") {
    const tarjetaP = (i) => p.locator("main .grid > div.vidrio").nth(i);
    const ventana = (titulo) => p.getByRole("heading", { name: titulo, exact: true }).locator("xpath=../..");
    await escenaEntrar();
    await escena("pendientes", null, async () => {
      await hasta("lo que un cliente pidió");
      await cam(tarjetaP(0), { zmax: 1.7 });
      await mover(tarjetaP(0).locator(".text-\\[15px\\]").first());
      await hasta("Cada uno dice qué falta");
      await cam(tarjetaP(0).locator("span.chip").first(), tarjetaP(0).locator(".text-\\[15px\\]").first(), { zmax: 2.2 });
      await mover(tarjetaP(0).locator("span.chip").first());
      await hasta("los correos del mismo pedido");
      const varios = p.getByText(/correos? anteriores? del mismo pedido/).first();
      await clic(varios, { despues: 450 });
      await cam(varios.locator("xpath=ancestor::div[contains(@class,'vidrio')][1]"), { zmax: 1.7 });
    });
    await escena("correo", null, async () => {
      await hasta("Con Ver correo");
      const vc = p.getByText(/correos? anteriores? del mismo pedido/).first().locator("xpath=ancestor::div[contains(@class,'vidrio')][1]").getByRole("button", { name: "Ver correo", exact: true });
      await abrir(vc, () => ventana("Correo"), { zmax: 1.3 });
      await mover(ventana("Correo"), { dy: 320 });
    });
    await escena("agendar", async () => { await p.locator("button[aria-label=Cerrar]").last().click({ timeout: 2000 }).catch(() => {}); await espera(400); await cam(tarjetaP(0), { zmax: 1.7 }); }, async () => {
      await hasta("toca Agendar y confirmar");
      await abrir(tarjetaP(0).getByRole("button", { name: "Agendar y confirmar" }), () => [form().getByPlaceholder("EBCO, INARCO…"), form().getByText("Fecha").first()], { zmax: 1.6 });
      await hasta("viene lleno");
      await mover(form().getByPlaceholder("EBCO, INARCO…"));
      await hasta("completas la hora", 0.5);
      await cam(form().getByRole("button", { name: "Hora" }), form().locator("input[type=date]"), { zmax: 2 });
      await elegir(form(), "Hora", "10:00");
      await hasta("y guardas", 0.4);
      await abrir(form().getByRole("button", { name: "Guardar" }), () => ventana("Enviar confirmación por correo"), { zmax: 1.5 });
    });
    await escena("confirmar", null, async () => {
      const m = ventana("Enviar confirmación por correo");
      await hasta("con el día");
      await mover(m.locator("textarea"), { dy: 110 });
      const para = m.locator("input").first();
      if (!(await para.inputValue())) await escribir(para, "obra@cliente.cl", 32);
      await hasta("El envío directo", 0.4);
      await clic(m.getByRole("button", { name: "Enviar", exact: true }), { despues: 450 });
      await cam(m.getByText("Todavía no se puede usar").locator("xpath=../.."), { zmax: 2 });
      await hasta("lo abres ya escrito", 0.5);
      await mover(m.getByText("abrirlo ya escrito en tu correo"));
    });
    await escena("cerrar", async () => { await boton("Cancelar").click({ timeout: 2000 }).catch(() => {}); await espera(400); await cam(tarjetaP(0), { zmax: 1.7 }); }, async () => {
      await hasta("toca Cerrar");
      await abrir(tarjetaP(0).getByRole("button", { name: "Cerrar" }), () => ventana("Cerrar pendiente"), { zmax: 1.9 });
      await hasta("elige el motivo", 0.5);
      await clic(boton("Se confirmó por teléfono o WhatsApp"), { despues: 500 });
      await hasta("En Cerrados");
      await cam(boton("Abiertos"), boton("Cerrados"), { zmax: 2.2 });
      await clic(boton("Cerrados"), { despues: 450 });
      await cam(tarjetaP(0), { zmax: 1.7 });
      await hasta("puedes reabrirlos", 0.5);
      await mover(tarjetaP(0).getByRole("button", { name: "Reabrir" }));
    });
    await escena("filtros", async () => { await boton("Abiertos").click(); await espera(400); await cam(null); }, async () => {
      await hasta("Arriba eliges");
      await cam(boton("Despachos"), boton("Todos"), { zmax: 2.2 });
      await mover(boton("Devoluciones"));
      await hasta("hace más de dos semanas", 1.4);
      const plegado = p.getByRole("button", { name: /de hace más de 2 semanas/ });
      await plegado.scrollIntoViewIfNeeded(); await espera(400);
      await cam(plegado, { zmax: 1.8 });
      await mover(plegado);
    });
    await escena("pizarra", async () => { await p.evaluate(() => window.scrollTo(0, 0)); await espera(300); await clic(p.getByRole("link", { name: "Pizarra" }).first(), { despues: 700 }); await cam(null); }, async () => {
      await hasta("ábrelo");
      await abrir(tarjeta("INGEVEC"), cajon, { zmax: 1.5 });
      await hasta("toca Editar datos", 0.6);
      await abrir(cajon().getByRole("button", { name: "Editar datos" }), () => [form().locator("input[type=date]"), form().getByRole("button", { name: "Hora" })], { zmax: 1.9 });
      await hasta("moverlo de hora", 0.5);
      await elegir(form(), "Hora", "15:00");
      await hasta("Guardas", 0.4);
      await clic(form().getByRole("button", { name: "Guardar" }), { despues: 450, scroll: true });
      await cam(tarjeta("INGEVEC"), { zmax: 2 });
      await hasta("desde el mismo detalle", 1.2);
      await cerrarCajon();
      await abrir(tarjeta("INGEVEC"), () => [cajon().getByRole("button", { name: "Anular" }), cajon().getByRole("button", { name: "Llegó", exact: true })], { zmax: 2 });
      await mover(cajon().getByRole("button", { name: "Anular" }));
    });
    await escena("comercial", async () => { await cerrarCajon(); await cam(null); }, async () => {
      await cam(tarjeta("SALFA"), { zmax: 2 });
      await mover(tarjeta("SALFA"));
      await hasta("lo revisas");
      await abrir(tarjeta("SALFA"), () => cajon().getByText("Lo anotó un comercial"), { zmax: 2 });
      await hasta("tocas Validar", 0.4);
      await clic(p.getByRole("button", { name: "Validar: queda agendado" }), { despues: 600 });
    });
    await escena("nollego", async () => { await cerrarCajon(); await cam(null); }, async () => {
      await clic(p.getByRole("button", { name: "Semana anterior" }), { despues: 900 });
      await hasta("sale en rojo");
      await cam(tarjeta("OHL"), { zmax: 2 });
      await mover(tarjeta("OHL"));
      await hasta("te llega un correo");
      await cam(tarjeta("ALTIUS"), { zmax: 2 });
      await mover(tarjeta("ALTIUS"));
    });
    await escenaCierre(async () => { await boton("Esta semana").click(); await espera(900); await cam(null); });
  } else if (TIPO === "comerciales") {
    await escenaEntrar();
    await escena("pizarra", null, async () => {
      await hasta("la semana día por día");
      await cam(p.getByText("Lun 30 nov").first(), p.getByText("Vie 4 dic").first(), { zmax: 1.7 });
      await mover(p.getByText("Lun 30 nov").first(), { pausa: 200 });
      await mover(p.getByText("Vie 4 dic").first());
      await hasta("Cada tarjeta");
      await cam(tarjeta("INGEVEC"), { zmax: 2.1 });
      await mover(tarjeta("INGEVEC"));
    });
    await escena("anotar", async () => { await cam(null); }, async () => {
      await hasta("anótalo aquí");
      await cam(boton("Agregar camión"), { zmax: 2 });
      await hasta("Toca Agregar camión", 0.5);
      await abrir(boton("Agregar camión"), () => [form().locator("p").first(), form().getByRole("button", { name: "Hora" })], { zmax: 1.7 });
      await hasta("y elige el día y la hora", 0.5);
      await mover(form().locator("input[type=date]"), { pausa: 150 });
      await form().locator("input[type=date]").fill("2026-12-04");
      await elegir(form(), "Hora", "11:30");
      await hasta("Completa el cliente", 0.6);
      await cam(form().getByPlaceholder("EBCO, INARCO…"), form().locator("input[type=number]"), { zmax: 1.6 });
      await escribir(form().getByPlaceholder("EBCO, INARCO…"), "ARMAS", 30);
      await escribir(form().locator("input").nth(2), "TORRE NORTE", 28);
      await escribir(form().getByPlaceholder("28870"), "29230", 40);
      await escribir(form().locator("input[type=number]"), "4", 50);
      await hasta("y guarda", 0.4);
      await clic(form().getByRole("button", { name: "Guardar" }), { despues: 450, scroll: true });
      await hasta("Tu código de vendedor", 0.6);
      await cam(tarjeta("ARMAS"), { zmax: 2.2 });
      await mover(tarjeta("ARMAS").locator("span.chip").first());
    });
    await escena("violeta", null, async () => {
      await hasta("hasta que quien agenda");
      await cam(tarjeta("ARMAS"), tarjeta("SALFA"), { zmax: 1.8 });
      await mover(tarjeta("SALFA"));
    });
    await escena("cambiar", null, async () => {
      await hasta("puedes cambiarlo o anularlo", 1.2);
      await abrir(tarjeta("ARMAS"), () => [cajon().getByRole("button", { name: "Editar datos" }), cajon().getByRole("button", { name: "Anular" })], { zmax: 1.9 });
      await mover(cajon().getByRole("button", { name: "Anular" }));
      await hasta("Los camiones de otros", 1.2);
      await cerrarCajon();
      await abrir(tarjeta("INGEVEC"), () => cajon().getByText(/Solo lectura/), { zmax: 2 });
    });
    await escena("hoy", async () => { await cerrarCajon(); await cam(null); }, async () => {
      await clic(p.getByRole("link", { name: "Hoy" }).first(), { despues: 400 });
    });
    await escena("cierre", null, async () => {
      await hasta("si olvidas tu clave", 1.6);
      await aOlvide();
    });
  } else {
    const seccion = (titulo) => p.locator("section").filter({ has: p.getByRole("heading", { name: titulo }) }).first();
    await escena("equipo", async () => { await ir("/equipo"); await cam(null); }, async () => {
      await hasta("Ustedes deciden");
      await cam(seccion("Personas"), { zmax: 1.4 });
      await mover(seccion("Personas").getByRole("heading"));
      await hasta("Todo se maneja en Equipo");
      await cam(p.getByRole("link", { name: /Equipo/ }).first(), { zmax: 2.2 });
      await mover(p.getByRole("link", { name: /Equipo/ }).first());
    });
    await escena("solicitud", async () => { await ir("/entrar"); await cam(tarjetaLogin(), { zmax: 1.75 }); }, async () => {
      await escribir(p.locator("#correo"), "jperez@alzatec.com", 30);
      await clic(boton("Seguir"), { despues: 450 });
      await escribir(p.locator("#nombre"), "Juan Pérez", 38);
      await clic(boton("Pedir acceso"), { despues: 300 });
      await hasta("A ustedes les llega", 1.4);
      await cortar(async () => { await ir("/equipo"); await cam(seccion("Piden entrar"), { zmax: 1.6 }); await espera(1100); });
      await mover(p.getByText("Juan Pérez").first());
    });
    await escena("aprobar", null, async () => {
      await abrir(boton("Aprobar"), form, { zmax: 1.35 });
      await hasta("por ejemplo Bodega", 0.5);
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
      await cam(form(), { zmax: 1.35 });
    }, async () => {
      await hasta("plantilla Comercial", 0.5);
      await clic(boton("Comercial"), { despues: 300 });
      await hasta("ve la pizarra");
      await mover(p.getByRole("checkbox", { name: /Pizarra/ }));
      await hasta("puede anotar camiones");
      await cam(p.getByRole("checkbox", { name: /Anotar como comercial/ }), { zmax: 2 });
      await mover(p.getByRole("checkbox", { name: /Anotar como comercial/ }));
      await hasta("Si quieres");
      await cam(p.getByRole("checkbox", { name: /no necesitan validación/ }), { zmax: 2.1 });
      await mover(p.getByRole("checkbox", { name: /no necesitan validación/ }));
      await hasta("marca:", 0.4);
      await clic(p.getByRole("checkbox", { name: /no necesitan validación/ }), { despues: 300 });
    });
    await escena("editar", async () => { await boton("Dar acceso").click(); await espera(800); await cam(null); }, async () => {
      const fila = seccion("Personas").getByRole("button", { name: /^Javier/ });
      await cam(fila, { zmax: 2 });
      await hasta("haz clic en su nombre", 0.5);
      await abrir(fila, form, { zmax: 1.35 });
      await hasta("Los cambios valen", 0.5);
      await clic(p.getByRole("checkbox", { name: /Marcar llegadas/ }), { despues: 300 });
      await clic(boton("Guardar"), { despues: 500 });
      await hasta("Y con el basurero");
      await cam(fila, p.getByRole("button", { name: "Sacar a Javier" }), { zmax: 2 });
      await mover(p.getByRole("button", { name: "Sacar a Javier" }));
    });
    await escena("vercomo", async () => { await cam(null); }, async () => {
      const yo = p.getByRole("button", { name: "Ver el panel como" });
      await cam(yo, { zmax: 2.2 });
      await abrir(yo, () => p.getByRole("listbox"), { zmax: 1.8 });
      await clic(p.getByRole("option", { name: /Ver como Pato/ }).first(), { despues: 100, scroll: true });
      await cortar(async () => { await p.waitForLoadState("networkidle"); await espera(900); await cam(p.getByText("Estás viendo el panel como"), { zmax: 1.6 }); await espera(1100); });
      await hasta("Arriba aparece");
      await mover(p.getByText("Estás viendo el panel como"));
      await hasta("con Volver a lo mío");
      await mover(boton("Volver a lo mío"));
    });
    await escena("comerciales", async () => { await ctx.clearCookies({ name: "como" }).catch(() => {}); await ir("/equipo"); await cam(seccion("Comerciales").getByText("MJD", { exact: true }), seccion("Comerciales").getByText("pgonzalez@alzatec.com"), { zmax: 1.9 }); }, async () => {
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
  console.log("listo", TIPO, reg.escenas.map((e) => `${e.nombre} ${(e.fin - e.ini).toFixed(1)}s`).join(" | "), "| cuadros", reg.cuadros.length);
  console.log("atrasos:", reg.atrasos.length ? reg.atrasos.map((a) => `${a.escena}/"${a.frase}" ${a.atraso}s`).join("; ") : "ninguno");
})().catch((e) => { console.error(e); process.exit(1); });
