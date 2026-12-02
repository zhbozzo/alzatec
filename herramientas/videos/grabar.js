// Graba un video del panel (modo demo en localhost:3200) siguiendo el guion; cada escena dura lo que su voz.
// Uso: node grabar.js general|super   (deja video-<tipo>.webm y tiempos-<tipo>.json en esta carpeta)
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const DIR = __dirname;
const TIPO = process.argv[2];
const DUR = JSON.parse(fs.readFileSync(path.join(DIR, "duraciones.json"), "utf8"));
const URL = "http://localhost:3200";
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

const CURSOR = `
window.addEventListener('DOMContentLoaded', () => {
  const c = document.createElement('div');
  c.id = '__cursor';
  c.style.cssText = 'position:fixed;left:-40px;top:-40px;width:22px;height:22px;z-index:2147483647;pointer-events:none;transition:transform .12s';
  c.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24"><path d="M4 2l15 9.5-6.6 1.3 3.9 7.4-3 1.5-3.8-7.4L4 19z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  document.body.appendChild(c);
  const r = document.createElement('div');
  r.style.cssText = 'position:fixed;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;background:rgba(36,116,234,.35);z-index:2147483646;pointer-events:none;opacity:0;transform:scale(.3);transition:opacity .35s,transform .35s';
  document.body.appendChild(r);
  document.addEventListener('mousemove', (e) => { c.style.left = e.clientX - 3 + 'px'; c.style.top = e.clientY - 2 + 'px'; r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px'; }, true);
  document.addEventListener('mousedown', () => { c.style.transform = 'scale(.85)'; r.style.transition = 'none'; r.style.opacity = '1'; r.style.transform = 'scale(.3)';
    requestAnimationFrame(() => { r.style.transition = 'opacity .45s, transform .45s'; r.style.opacity = '0'; r.style.transform = 'scale(1.4)'; }); }, true);
  document.addEventListener('mouseup', () => { c.style.transform = ''; }, true);
});`;

(async () => {
  const b = await chromium.launch({ args: ["--lang=es-CL"], env: { ...process.env, LANG: "es_CL.UTF-8", LANGUAGE: "es_CL:es" } });
  const ctx = await b.newContext({ locale: "es-CL", timezoneId: "America/Santiago", viewport: { width: 1440, height: 900 }, recordVideo: { dir: path.join(DIR, "crudo-" + TIPO), size: { width: 1440, height: 900 } } });
  await ctx.addInitScript(CURSOR);
  const quien = async (correo) => { await ctx.addCookies([{ name: "demo", value: correo, url: URL }]); };
  await quien(TIPO === "super" ? "abozzo@alzatec.com" : "pfarias@alzatec.com");
  const p = await ctx.newPage();
  const inicio = Date.now();
  const tiempos = [];
  let x0 = 720, y0 = 450;

  async function mover(loc, opts = {}) {
    await loc.waitFor({ state: "visible", timeout: 15000 });
    await loc.scrollIntoViewIfNeeded().catch(() => {});
    const bb = await loc.boundingBox();
    const x = bb.x + (opts.dx ?? bb.width / 2), y = bb.y + (opts.dy ?? bb.height / 2);
    const pasos = Math.max(12, Math.round(Math.hypot(x - x0, y - y0) / 18));
    await p.mouse.move(x, y, { steps: pasos });
    x0 = x; y0 = y;
    await espera(opts.pausa ?? 250);
  }
  async function clic(loc, opts = {}) { await mover(loc, opts); await p.mouse.down(); await espera(70); await p.mouse.up(); await espera(opts.despues ?? 500); }
  async function escribir(loc, texto, ms = 55) { await clic(loc, { despues: 150 }); await loc.pressSequentially(texto, { delay: ms }); await espera(250); }
  async function escena(nombre, fn) {
    const t0 = (Date.now() - inicio) / 1000;
    tiempos.push({ nombre, t: t0 });
    await fn();
    const fin = t0 + DUR[`${TIPO}-${nombre}`] + 0.8;
    const falta = fin - (Date.now() - inicio) / 1000;
    if (falta > 0) await espera(falta * 1000);
  }
  const ir = async (ruta) => { await p.goto(URL + ruta, { waitUntil: "networkidle" }); await espera(400); };

  if (TIPO === "general") {
    let modoEntrar = "codigo";
    await p.route("**/api/entrar", (r) => r.fulfill({ json: modoEntrar === "codigo" ? { paso: "codigo", nueva: true, nombre: "Pato" } : { paso: "clave", nombre: "Pato" } }));
    await p.route("**/api/entrar/codigo", (r) => r.fulfill({ json: { ok: true, inicio: "/pizarra" } }));

    await escena("entrar", async () => {
      await ir("/entrar");
      await escribir(p.locator("#correo"), "pfarias@alzatec.com", 45);
      await clic(p.getByRole("button", { name: "Seguir" }), { despues: 900 });
      await escribir(p.locator("#codigo"), "482915", 110);
      await escribir(p.locator("#clave"), "Bodega2026", 70);
      await espera(1200);
      await clic(p.getByRole("button", { name: "Guardar clave y entrar" }), { despues: 300 });
      await p.waitForURL("**/pizarra"); await p.waitForLoadState("networkidle");
    });
    await escena("pizarra", async () => {
      await espera(1500);
      await mover(p.getByText("08:00").first(), { pausa: 900 });
      await mover(p.getByText("16:00").first(), { pausa: 1200 });
      const tarjetas = p.locator("section.vidrio button[title]");
      await mover(tarjetas.nth(1), { pausa: 1800 });
      await mover(tarjetas.nth(4), { pausa: 1800 });
      await clic(p.getByRole("button", { name: "Todos", exact: true }), { despues: 1800 });
      await clic(p.getByRole("button", { name: "Despachos", exact: true }), { despues: 800 });
      await mover(p.getByText("Total").first(), { pausa: 600 });
      await mover(p.locator("section.vidrio .cifra").nth(2), { pausa: 1500 });
    });
    await escena("solos", async () => {
      await mover(p.locator("section.vidrio button[title]").first(), { pausa: 1500 });
      await mover(p.getByText("despachos no tienen").first(), { pausa: 1800 });
      await mover(p.locator("section.vidrio span.chip", { hasText: "falta" }).first(), { pausa: 2000 });
    });
    await escena("detalle", async () => {
      await clic(p.locator("section.vidrio button[title*='falta']").first(), { despues: 1500 });
      const cajon = p.locator("aside");
      await mover(cajon.getByRole("button", { name: "Llegó", exact: true }), { pausa: 1200 });
      await mover(cajon.getByRole("button", { name: "No llegó", exact: true }), { pausa: 1000 });
      await escribir(cajon.locator("textarea"), "Llegó con 15 min de atraso", 45);
      await mover(cajon.getByRole("button", { name: "Ver correo" }).or(cajon.getByRole("button", { name: "Editar datos" })).first(), { pausa: 1000 });
      await mover(cajon.getByText("Historial"), { pausa: 1500 });
      await clic(cajon.getByRole("button", { name: "Cerrar" }), { despues: 600 });
    });
    await escena("agregar", async () => {
      await clic(p.locator("button[aria-label^='Agregar el jue 3'][aria-label$='15:00']"), { despues: 1000 });
      const f = p.locator("form").last();
      await escribir(f.getByPlaceholder("EBCO, INARCO…"), "CONSTRUCTORA EJEMPLO", 40);
      await escribir(f.locator("input").nth(2), "EDIFICIO CENTRO", 40);
      await escribir(f.getByPlaceholder("28870"), "29150", 60);
      await clic(f.getByRole("button", { name: "Vendedor" }), { despues: 600 });
      await clic(p.getByRole("option").nth(3), { despues: 500 });
      await clic(f.getByRole("button", { name: "Familia" }), { despues: 600 });
      await clic(p.getByRole("option", { name: "Multi" }), { despues: 500 });
      await escribir(f.locator("input[type=number]"), "4.5", 80);
      await espera(600);
      await clic(f.getByRole("button", { name: "Guardar" }), { despues: 1500 });
    });
    await escena("comercial", async () => {
      await clic(p.getByRole("link", { name: "Pizarra" }).first(), { despues: 1200 });
      await mover(p.locator("button[title*='sin validar']").first(), { pausa: 1800 });
      await clic(p.getByText(/por validar esta semana/).first(), { despues: 1500 });
      await mover(p.getByText("Lo anotó un comercial"), { pausa: 1500 });
      await clic(p.getByRole("button", { name: "Validar: queda agendado" }), { despues: 1500 });
      await clic(p.locator("aside").getByRole("button", { name: "Cerrar" }), { despues: 600 });
    });
    await escena("hoy", async () => {
      await clic(p.getByRole("link", { name: "Hoy" }).first(), { despues: 1500 });
      await mover(p.getByText("Camiones", { exact: true }).first(), { pausa: 900 });
      const llego = p.getByRole("button", { name: "Llegó", exact: true });
      await clic(llego.nth(0), { despues: 900 });
      await clic(llego.nth(1), { despues: 900 });
      await mover(p.getByRole("button", { name: "No llegó", exact: true }).nth(2), { pausa: 800 });
    });
    await escena("pendientes", async () => {
      await quien("asistentetecnico@alzatec.com");
      await ir("/pendientes");
      await mover(p.getByRole("heading", { name: "Pendientes por confirmar" }), { pausa: 1500 });
      const varios = p.getByText(/correos? anteriores? del mismo pedido/).first();
      await clic(varios, { despues: 1800 });
      await mover(p.getByRole("button", { name: "Cerrar" }).first(), { pausa: 1000 });
      await clic(p.getByRole("button", { name: "Agendar y confirmar" }).first(), { despues: 1200 });
    });
    await escena("confirmar", async () => {
      const f = p.locator("form").last();
      if (!(await f.locator("input[type=date]").inputValue())) await f.locator("input[type=date]").fill("2026-12-04");
      await clic(f.getByRole("button", { name: "Hora" }), { despues: 500 });
      await clic(p.getByRole("option", { name: "10:00" }), { despues: 500 });
      await clic(f.getByRole("button", { name: "Guardar" }), { despues: 1600 });
      const m = p.getByRole("heading", { name: "Enviar confirmación por correo" }).locator("xpath=../..");
      const para = m.locator("input").first();
      if (!(await para.inputValue())) await escribir(para, "obra@cliente.cl", 45); else await mover(para, { pausa: 1200 });
      await mover(m.locator("textarea"), { pausa: 2200 });
      await clic(m.getByRole("button", { name: "Enviar", exact: true }), { despues: 1500 });
      await mover(m.getByText("abrirlo ya escrito en tu correo"), { pausa: 1800 });
      await clic(m.getByRole("button", { name: "Cancelar" }), { despues: 500 });
    });
    await escena("reportes", async () => {
      await quien("pfarias@alzatec.com");
      await ir("/reportes");
      await mover(p.getByText("No asistieron").first(), { pausa: 1200 });
      await mover(p.getByText("Sin hora", { exact: true }).first(), { pausa: 1200 });
      await p.mouse.wheel(0, 650); await espera(1200);
      await mover(p.getByText("No asiste por vendedor"), { pausa: 1500 });
    });
    await escena("cierre", async () => {
      modoEntrar = "clave";
      await ir("/entrar");
      await escribir(p.locator("#correo"), "pfarias@alzatec.com", 40);
      await clic(p.getByRole("button", { name: "Seguir" }), { despues: 900 });
      await mover(p.getByRole("button", { name: "Olvidé mi clave" }), { pausa: 2500 });
    });
  } else {
    await p.route("**/api/entrar", (r) => r.fulfill({ json: { paso: "solicitud", yaPedida: false } }));
    await p.route("**/api/solicitud", (r) => r.fulfill({ json: { ok: true } }));
    await escena("equipo", async () => {
      await ir("/equipo");
      await mover(p.getByRole("link", { name: /Equipo/ }).first(), { pausa: 1500 });
      await mover(p.getByRole("heading", { name: "Personas" }), { pausa: 1500 });
      await mover(p.getByRole("heading", { name: "Comerciales" }), { pausa: 1200 });
    });
    await escena("solicitud", async () => {
      await ir("/entrar");
      await escribir(p.locator("#correo"), "jperez@alzatec.com", 35);
      await clic(p.getByRole("button", { name: "Seguir" }), { despues: 700 });
      await escribir(p.locator("#nombre"), "Juan Pérez", 45);
      await clic(p.getByRole("button", { name: "Pedir acceso" }), { despues: 900 });
      await ir("/equipo");
      await mover(p.getByText("Juan Pérez").first(), { pausa: 1500 });
    });
    await escena("aprobar", async () => {
      await clic(p.getByRole("button", { name: "Aprobar" }), { despues: 900 });
      await clic(p.getByRole("button", { name: "Bodega", exact: true }), { despues: 1200 });
      await clic(p.getByRole("checkbox", { name: /Reportes/ }), { despues: 900 });
      await mover(p.getByRole("checkbox", { name: /Marcar llegadas/ }), { pausa: 1200 });
      await mover(p.getByRole("checkbox", { name: /Superadministrador/ }), { pausa: 1000 });
      await clic(p.getByRole("button", { name: "Dar acceso" }), { despues: 1500 });
    });
    await escena("comercial_plantilla", async () => {
      await clic(p.getByRole("button", { name: "Agregar persona" }), { despues: 900 });
      await escribir(p.getByPlaceholder("nombre@alzatec.com", { exact: true }), "mdiaz@alzatec.com", 40);
      await escribir(p.getByPlaceholder("Cómo se va a ver en el panel"), "María José", 50);
      await clic(p.getByRole("button", { name: "Comercial", exact: true }), { despues: 1200 });
      await mover(p.getByRole("checkbox", { name: /Anotar como comercial/ }), { pausa: 1200 });
      await mover(p.getByRole("checkbox", { name: /no necesitan validación/ }), { pausa: 1800 });
      await clic(p.getByRole("button", { name: "Dar acceso" }), { despues: 1200 });
    });
    await escena("editar", async () => {
      await clic(p.getByRole("button", { name: /^Javier/ }), { despues: 1000 });
      await clic(p.getByRole("checkbox", { name: /Marcar llegadas/ }), { despues: 800 });
      await clic(p.getByRole("button", { name: "Guardar" }), { despues: 1200 });
      await mover(p.getByRole("button", { name: "Sacar a Javier" }), { pausa: 1500 });
    });
    await escena("vercomo", async () => {
      await clic(p.getByRole("button", { name: "Ver el panel como" }), { despues: 800 });
      await clic(p.getByRole("option", { name: /Ver como Pato/ }).first(), { despues: 300 });
      await p.waitForLoadState("networkidle"); await espera(1200);
      await mover(p.getByText("Estás viendo el panel como"), { pausa: 2200 });
      await clic(p.getByRole("button", { name: "Volver a lo mío" }), { despues: 300 });
      await p.waitForLoadState("networkidle"); await espera(800);
    });
    await escena("comerciales", async () => {
      await ir("/equipo");
      await mover(p.getByRole("heading", { name: "Comerciales" }), { pausa: 1000 });
      const com = p.locator("section").filter({ has: p.getByRole("heading", { name: "Comerciales" }) });
      await mover(com.getByText("mrojas@alzatec.com"), { pausa: 1500 });
      await clic(p.getByRole("button", { name: "Editar AH" }), { despues: 800 });
      await mover(p.getByPlaceholder("nombre@alzatec.com (opcional)"), { pausa: 1500 });
      await clic(p.getByRole("button", { name: "Cancelar" }), { despues: 500 });
    });
    await escena("cierre", async () => {
      await mover(p.getByText("Superadmin").first(), { pausa: 2000 });
      await mover(p.getByRole("button", { name: "Agregar persona" }), { pausa: 2000 });
    });
  }
  await espera(800);
  fs.writeFileSync(path.join(DIR, `tiempos-${TIPO}.json`), JSON.stringify(tiempos));
  const v = p.video();
  await ctx.close();
  fs.renameSync(await v.path(), path.join(DIR, `video-${TIPO}.webm`));
  await b.close();
  console.log("listo", TIPO, tiempos.map((t) => `${t.nombre}@${t.t.toFixed(1)}`).join(" "));
})().catch((e) => { console.error(e); process.exit(1); });
