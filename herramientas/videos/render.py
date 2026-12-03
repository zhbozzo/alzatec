"""Arma el video "pro" a partir de toma-<tipo>/ (cuadros al doble de resolución + registro de grabar.js):
fondo con la ventana del panel, cámara que se acerca a lo que se explica, mouse suave dibujado con clics,
subtítulos sincronizados con la voz, capítulos, portada, cierre, fundidos y música que baja cuando habla la voz.
Uso: python3 render.py general|super [--muestras 5,30,60]  → <salida>.mp4 (o muestra-*.png)"""
import bisect, json, math, os, subprocess, sys
from functools import lru_cache
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

TIPO = sys.argv[1]
DIR = os.path.dirname(os.path.abspath(__file__))
TOMA = os.path.join(DIR, f"toma-{TIPO}")
REG = json.load(open(os.path.join(TOMA, "registro.json")))
GUION = dict(json.load(open(os.path.join(DIR, "guion.json")))[TIPO])
VOZ = {n: json.load(open(os.path.join(DIR, "voz", f"{TIPO}-{n}.json"))) for n in GUION}
FUENTE = os.path.join(DIR, "fuentes")
FPS, W, H = 30, 1920, 1080
WW, WH = 1600, 1000
WX, WY = (W - WW) // 2, (H - WH) // 2
S0 = WW / 1440
XF, ADELANTO, INTRO, OUTRO, XF_CARTA = 0.4, 0.35, 3.4, 3.8, 0.7
ACENTO = (234, 116, 36)  # BGR de #2474EA
SALIDA = {"bodega": "Agenda de camiones - bodega.mp4", "despachos": "Agenda de camiones - despachos y devoluciones.mp4",
          "comerciales": "Agenda de camiones - comerciales.mp4", "super": "Agenda de camiones - superadministradores.mp4"}[TIPO]
TITULOS = {
    "bodega": {"entrar": "Entrar", "pizarra": "La pizarra", "totales": "Totales del día", "avisos": "Avisos", "completar": "Completar datos",
               "marcar": "Llegó o no llegó", "agregar": "Agregar un camión", "comercial": "Validar a los comerciales", "hoy": "Hoy",
               "reportes": "Reportes", "cierre": "Para terminar"},
    "despachos": {"entrar": "Entrar", "pendientes": "Pendientes", "correo": "Ver el correo", "agendar": "Agendar", "confirmar": "Confirmar al cliente",
                  "cerrar": "Cerrar un pendiente", "filtros": "Filtros", "pizarra": "Cambiar un camión", "comercial": "Validar a los comerciales",
                  "nollego": "Camiones que no llegaron", "cierre": "Para terminar"},
    "comerciales": {"entrar": "Entrar", "pizarra": "La agenda", "anotar": "Anotar un camión", "violeta": "Por validar", "cambiar": "Cambiar o anular",
                    "hoy": "Hoy", "cierre": "Para terminar"},
    "super": {"equipo": "Equipo", "solicitud": "Solicitudes de acceso", "aprobar": "Aprobar y dar permisos", "comercial_plantilla": "Vendedores",
              "editar": "Cambiar permisos", "vercomo": "Ver como", "comerciales": "Lista de comerciales", "cierre": "Superadministradores"},
}[TIPO]
SUBTITULO = {"bodega": "Guía para bodega", "despachos": "Guía para despachos y devoluciones", "comerciales": "Guía para comerciales",
             "super": "Guía para superadministradores"}[TIPO]


def f(peso, tam):
    return ImageFont.truetype(os.path.join(FUENTE, f"Barlow-{peso}.ttf"), tam)


def ease(k):
    k = min(1.0, max(0.0, k))
    return 4 * k * k * k if k < 0.5 else 1 - (-2 * k + 2) ** 3 / 2


def suave(k):  # para fundidos
    k = min(1.0, max(0.0, k))
    return k * k * (3 - 2 * k)


# ---------- fondo (al doble) con la sombra de la ventana ----------
def fondo2x(con_sombra=True):
    h, w = H * 2, W * 2
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    base = np.zeros((h, w, 3), np.float32)
    c1, c2 = np.array([250, 236, 226], np.float32), np.array([246, 226, 236], np.float32)  # BGR: celeste claro → lavanda
    k = (x / w * 0.65 + y / h * 0.35)[..., None]
    base[:] = c1 * (1 - k) + c2 * k
    for (cx, cy, r, col, a) in [(0.18, 0.2, 0.55, (255, 196, 150), 0.35), (0.85, 0.15, 0.45, (220, 200, 255), 0.30),
                                (0.75, 0.9, 0.6, (255, 190, 210), 0.28), (0.1, 0.95, 0.4, (200, 230, 255), 0.25)]:
        d = ((x / w - cx) ** 2 + (y / h - cy) ** 2) / (r * r)
        g = np.exp(-d * 2.2)[..., None] * a
        base = base * (1 - g) + np.array(col, np.float32) * g
    img = base.clip(0, 255).astype(np.uint8)
    if not con_sombra:
        return img
    sombra = np.zeros((h, w), np.uint8)
    cv2.rectangle(sombra, ((WX + 10) * 2, (WY + 28) * 2), ((WX + WW - 10) * 2, (WY + WH + 18) * 2), 255, -1)
    sombra = cv2.GaussianBlur(sombra, (0, 0), 46).astype(np.float32)[..., None] / 255 * 0.30
    img = (img * (1 - sombra)).astype(np.uint8)
    return img


BG2 = fondo2x()
BG1 = cv2.resize(fondo2x(False), (W, H), interpolation=cv2.INTER_AREA)  # portada y cierre, sin la sombra de la ventana


def mascara(w, h, r):
    m = np.zeros((h, w), np.uint8)
    cv2.rectangle(m, (r, 0), (w - r, h), 255, -1)
    cv2.rectangle(m, (0, r), (w, h - r), 255, -1)
    for cx, cy in [(r, r), (w - r, r), (r, h - r), (w - r, h - r)]:
        cv2.circle(m, (cx, cy), r, 255, -1, lineType=cv2.LINE_AA)
    return m


MASK = {2: mascara(2880, 1800, 36), 1: mascara(1440, 900, 18)}

# ---------- cuadros grabados ----------
CUADROS = sorted(REG["cuadros"])
TS = [c[0] for c in CUADROS]


@lru_cache(maxsize=6)
def cuadro(i, mitad):
    img = cv2.imread(os.path.join(TOMA, "cuadros", CUADROS[i][1]))
    if img.shape[1] != 2880:
        img = cv2.resize(img, (2880, 1800), interpolation=cv2.INTER_CUBIC)
    return cv2.resize(img, (1440, 900), interpolation=cv2.INTER_AREA) if mitad else img


def indice(r):
    return max(0, bisect.bisect_right(TS, r) - 1)


# ---------- cámara ----------
def vista_de(rect, zmax):
    if rect is None:
        return (1.0, W / 2, H / 2)
    x, y, w, h = rect
    X, Y, Wc, Hc = WX + x * S0, WY + y * S0, w * S0, h * S0
    z = min(W / (Wc * 1.28 + 1), H / (Hc * 1.5 + 1), zmax or 2.2)
    z = max(1.0, z)
    hw, hh = W / (2 * z), H / (2 * z)
    cx = min(max(X + Wc / 2, hw), W - hw)
    cy = min(max(Y + Hc / 2, hh), H - hh)
    return (z, cx, cy)


KF = []
for k in sorted(REG["camara"], key=lambda k: k["t"]):
    # "desde": al abrir algo, el movimiento parte en el clic (antes de que se pudiera medir lo que se abrió)
    KF.append({"t": k.get("desde") or k["t"], "fin": vista_de(k["rect"], k.get("zmax"))})
KF.sort(key=lambda k: k["t"])


def _mezcla(a, b, e):
    za, zb = math.log(a[0]), math.log(b[0])
    z = math.exp(za + (zb - za) * e)
    # si el salto es largo, la cámara se aleja un poco a mitad de camino (como un operador de cámara)
    dist = math.hypot(b[1] - a[1], b[2] - a[2])
    z = max(1.0, z * (1 - min(0.38, dist / 1400) * math.sin(math.pi * e)))
    return (z, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e)


DUR_CAM = 1.0
estado = (1.0, W / 2, H / 2)
for i, k in enumerate(KF):  # dónde estaba la cámara al empezar cada movimiento
    if i == 0:
        k["ini"] = estado
    else:
        p = KF[i - 1]
        k["ini"] = _mezcla(p["ini"], p["fin"], ease((k["t"] - p["t"]) / DUR_CAM))


def vista(r):
    i = bisect.bisect_right([k["t"] for k in KF], r) - 1
    if i < 0:
        return (1.0, W / 2, H / 2)
    k = KF[i]
    z, cx, cy = _mezcla(k["ini"], k["fin"], ease((r - k["t"]) / DUR_CAM))
    hw, hh = W / (2 * z), H / (2 * z)  # nunca mostrar fuera del cuadro
    return (z, min(max(cx, hw), W - hw), min(max(cy, hh), H - hh))


# ---------- mouse ----------
MOV = sorted(REG["mouse"], key=lambda m: m["t0"])
T0S = [m["t0"] for m in MOV]
CLICS = sorted(c["t"] for c in REG["clics"])


def mouse(r):
    i = bisect.bisect_right(T0S, r) - 1
    if i < 0:
        return (720.0, 450.0)
    m = MOV[i]
    if r >= m["t1"]:
        return (m["x1"], m["y1"])
    e = ease((r - m["t0"]) / (m["t1"] - m["t0"]))
    dx, dy = m["x1"] - m["x0"], m["y1"] - m["y0"]
    d = math.hypot(dx, dy) or 1
    arco = math.sin(math.pi * e) * min(40, d * 0.08)  # curva leve, como una mano
    return (m["x0"] + dx * e - dy / d * arco, m["y0"] + dy * e + dx / d * arco)


def sprite_cursor():
    s = 4
    pts = [(0, 0), (0, 21.5), (5.6, 16.6), (9.4, 25.2), (12.8, 23.7), (9.1, 15.3), (16.4, 15.3)]
    pts = [(x * s + 12, y * s + 8) for x, y in pts]
    img = Image.new("RGBA", (110, 140), (0, 0, 0, 0))
    sh = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ImageDraw.Draw(sh).polygon([(x + 3, y + 6) for x, y in pts], fill=(0, 0, 0, 110))
    img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(6)))
    d = ImageDraw.Draw(img)
    d.polygon(pts, fill=(20, 20, 24, 255), outline=(255, 255, 255, 255), width=7)
    d.polygon(pts, fill=(20, 20, 24, 255))
    a = np.array(img)
    return cv2.cvtColor(a, cv2.COLOR_RGBA2BGRA), (12, 8)


CURSOR, PUNTA = sprite_cursor()


@lru_cache(maxsize=64)
def cursor_escalado(esc):
    e = esc / 100 * 0.25  # el sprite está a 4x de un cursor de ~26 px
    return cv2.resize(CURSOR, None, fx=e, fy=e, interpolation=cv2.INTER_AREA), (PUNTA[0] * e, PUNTA[1] * e)


def pegar(out, rgba, x, y, alpha=1.0):
    h, w = rgba.shape[:2]
    x, y = int(round(x)), int(round(y))
    x0, y0, x1, y1 = max(0, x), max(0, y), min(W, x + w), min(H, y + h)
    if x1 <= x0 or y1 <= y0:
        return
    s = rgba[y0 - y:y1 - y, x0 - x:x1 - x]
    a = (s[..., 3:4].astype(np.float32) / 255) * alpha
    roi = out[y0:y1, x0:x1].astype(np.float32)
    out[y0:y1, x0:x1] = (roi * (1 - a) + s[..., :3].astype(np.float32) * a).astype(np.uint8)


# ---------- una escena en el instante r (tiempo de grabación) ----------
def escena(r):
    z, cx, cy = vista(r)
    out = cv2.warpAffine(BG2, np.float32([[z / 2, 0, W / 2 - z * cx], [0, z / 2, H / 2 - z * cy]]), (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    a = z * S0 / 2
    mitad = a < 0.8
    src = cuadro(indice(r), mitad)
    esc = a * (2 if mitad else 1)
    M = np.float32([[esc, 0, W / 2 + z * (WX - cx)], [0, esc, H / 2 + z * (WY - cy)]])
    ven = cv2.warpAffine(src, M, (W, H), flags=cv2.INTER_CUBIC if esc > 1 else cv2.INTER_LINEAR)
    m = cv2.warpAffine(MASK[1 if mitad else 2], M, (W, H), flags=cv2.INTER_LINEAR).astype(np.float32)[..., None] / 255
    out = (out * (1 - m) + ven * m).astype(np.uint8)
    # mouse y clics
    mx, my = mouse(r)
    u, v = W / 2 + z * (WX + mx * S0 - cx), H / 2 + z * (WY + my * S0 - cy)
    presion = 1.0
    j = bisect.bisect_right(CLICS, r) - 1
    if j >= 0 and r - CLICS[j] < 0.55:
        k = (r - CLICS[j]) / 0.55
        capa = out.copy()
        rad = int((10 + 34 * ease(k)) * (0.6 + 0.4 * z))
        cv2.circle(capa, (int(u), int(v)), rad, ACENTO, max(2, int(4 * (1 - k)) + 1), lineType=cv2.LINE_AA)
        cv2.circle(capa, (int(u), int(v)), max(1, int(rad * 0.55)), ACENTO, -1, lineType=cv2.LINE_AA)
        al = 0.45 * (1 - k)
        out = cv2.addWeighted(capa, al, out, 1 - al, 0)
        if r - CLICS[j] < 0.16:
            presion = 0.86
    spr, (px, py) = cursor_escalado(int(round(100 * (0.8 + 0.22 * z) * presion)))
    pegar(out, spr, u - px, v - py)
    return out


# ---------- línea de tiempo: tramos (escenas sin los cortes) con fundidos ----------
TRAMOS, NARR = [], []
t = INTRO - XF_CARTA
for e in REG["escenas"]:
    a = e["ini"]
    piezas = []
    for c0, c1 in sorted(REG["cortes"]):
        if e["ini"] <= c0 < e["fin"]:
            piezas.append((a, c0)); a = c1
    piezas.append((a, e["fin"]))
    NARR.append((e["nombre"], t + ADELANTO))
    for k, (p0, p1) in enumerate(piezas):
        TRAMOS.append({"ini": t, "fin": t + (p1 - p0), "r0": p0, "escena": e["nombre"], "nuevo": k == 0})
        t = t + (p1 - p0) - XF
FIN_ESCENAS = TRAMOS[-1]["fin"]
TOTAL = FIN_ESCENAS - XF_CARTA + OUTRO
CAP_INI = {n: t0 - ADELANTO for n, t0 in NARR}
ORDEN = [n for n, _ in NARR]


# ---------- portada, cierre, capítulos y subtítulos ----------
def capa_texto(texto, fuente, color=(255, 255, 255, 255)):
    bb = fuente.getbbox(texto)
    img = Image.new("RGBA", (bb[2] - bb[0] + 4, bb[3] - bb[1] + 8), (0, 0, 0, 0))
    ImageDraw.Draw(img).text((2 - bb[0], 4 - bb[1]), texto, font=fuente, fill=color)
    return cv2.cvtColor(np.array(img), cv2.COLOR_RGBA2BGRA)


def logo(tam):
    img = Image.new("RGBA", (tam + 60, tam + 60), (0, 0, 0, 0))
    sh = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle((34, 44, 26 + tam, 36 + tam), radius=int(tam * 0.26), fill=(196, 36, 46, 150))
    img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(14)))
    grad = Image.new("RGBA", (tam, tam))
    gd = ImageDraw.Draw(grad)
    for yy in range(tam):
        k = yy / tam
        gd.line([(0, yy), (tam, yy)], fill=(int(242 - 46 * k), int(84 - 48 * k), int(93 - 47 * k), 255))
    m = Image.new("L", (tam, tam), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, tam - 1, tam - 1), radius=int(tam * 0.26), fill=255)
    img.paste(grad, (30, 30), m)
    fa = f("Bold", int(tam * 0.5))
    bb = fa.getbbox("A")
    ImageDraw.Draw(img).text((30 + (tam - (bb[2] - bb[0])) / 2 - bb[0], 30 + (tam - (bb[3] - bb[1])) / 2 - bb[1]), "A", font=fa, fill=(255, 255, 255, 255))
    return cv2.cvtColor(np.array(img), cv2.COLOR_RGBA2BGRA)


TINTA = (15, 23, 42, 255)
L_GRANDE = logo(150)
T_TITULO = capa_texto("Agenda de camiones", f("Bold", 92), TINTA)
T_SUB = capa_texto(SUBTITULO, f("Medium", 44), (71, 85, 105, 255))
T_MARCA = capa_texto("ALZATEC", f("SemiBold", 26), (100, 116, 139, 255))
L_CHICO = logo(96)
T_FIN1 = capa_texto("alzatec-agenda.vercel.app", f("SemiBold", 54), TINTA)
T_FIN2 = capa_texto("Entra con tu correo y tu clave", f("Medium", 36), (71, 85, 105, 255))


def carta(tt, inicio):
    out = BG1.copy()
    def aparecer(t0, d=0.6):
        k = suave((tt - t0) / d)
        return k, (1 - k) * 26
    if inicio:
        k, dy = aparecer(0.15)
        pegar(out, L_GRANDE, W / 2 - L_GRANDE.shape[1] / 2, 250 + dy, k)
        k, dy = aparecer(0.45)
        pegar(out, T_TITULO, W / 2 - T_TITULO.shape[1] / 2, 470 + dy, k)
        k, dy = aparecer(0.75)
        pegar(out, T_SUB, W / 2 - T_SUB.shape[1] / 2, 590 + dy, k)
        k, _ = aparecer(1.05)
        pegar(out, T_MARCA, W / 2 - T_MARCA.shape[1] / 2, 690, k)
    else:
        k, dy = aparecer(0.1)
        pegar(out, L_CHICO, W / 2 - L_CHICO.shape[1] / 2, 300 + dy, k)
        k, dy = aparecer(0.35)
        pegar(out, T_FIN1, W / 2 - T_FIN1.shape[1] / 2, 480 + dy, k)
        k, dy = aparecer(0.6)
        pegar(out, T_FIN2, W / 2 - T_FIN2.shape[1] / 2, 570 + dy, k)
    return out


def pastilla(texto, fuente, fondo, color, padx, pady, radio, extra=None):
    bb = fuente.getbbox(texto)
    tw, th = bb[2] - bb[0], bb[3] - bb[1]
    ex = (fuente.getbbox(extra)[2] + 14) if extra else 0
    w, h = tw + 2 * padx + ex, th + 2 * pady
    img = Image.new("RGBA", (w + 40, h + 40), (0, 0, 0, 0))
    sh = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle((20, 26, 20 + w, 26 + h), radius=radio, fill=(15, 23, 42, 60))
    img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(10)))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((20, 20, 20 + w, 20 + h), radius=radio, fill=fondo)
    if extra:
        d.text((20 + padx - bb[0], 20 + pady - bb[1]), extra, font=fuente, fill=(36, 116, 234, 255))
    d.text((20 + padx + ex - bb[0], 20 + pady - bb[1]), texto, font=fuente, fill=color)
    return cv2.cvtColor(np.array(img), cv2.COLOR_RGBA2BGRA)


CAPITULOS = {n: pastilla(TITULOS[n], f("SemiBold", 30), (255, 255, 255, 235), TINTA, 24, 14, 22, extra=f"{i + 1:02d}")
             for i, n in enumerate(ORDEN)}


def trozos(n):
    """Subtítulos: la narración en trozos cortos con su tiempo (según los tiempos de cada carácter)."""
    v = VOZ[n]
    tx, out, ini = v["texto"], [], 0
    i = 0
    while i < len(tx):
        j = min(len(tx), i + 58)
        if j < len(tx):
            corte = max(tx.rfind(c, i + 18, j) for c in ".,:;")
            j = corte + 1 if corte > 0 else tx.rfind(" ", i, j)
            if j <= i:
                j = min(len(tx), i + 58)
        pedazo = tx[i:j].strip()
        if pedazo:
            k0 = i + (len(tx[i:j]) - len(tx[i:j].lstrip()))
            k1 = k0 + len(pedazo) - 1
            out.append((v["ini"][k0], v["fin"][k1], pedazo))
        i = j + 1 if j < len(tx) and tx[j:j + 1] == " " else j
    return out


def a_pantalla(t):  # la voz lee "Alzatéc" (acento al final) y "agente arroba…"; en pantalla va escrito normal
    return t.replace("agente arroba alzatéc punto com", "agente@alzatec.com").replace("Alzatéc", "Alzatec").replace("alzatéc", "alzatec")


crudos = []
for n, t0 in NARR:
    for a, b, texto in trozos(n):
        crudos.append([t0 + a, t0 + b + 0.3, a_pantalla(texto.rstrip(",;:"))])
for i in range(len(crudos) - 1):
    crudos[i][1] = min(crudos[i][1], crudos[i + 1][0] - 0.3)
SUBS = [(a, b, pastilla(t, f("Medium", 36), (15, 23, 42, 205), (255, 255, 255, 255), 28, 16, 20)) for a, b, t in crudos]


def overlays(out, T):
    # capítulo arriba a la izquierda (cambia con un fundido)
    for i, n in enumerate(ORDEN):
        a = CAP_INI[n] + 0.3
        b = CAP_INI[ORDEN[i + 1]] + 0.3 if i + 1 < len(ORDEN) else FIN_ESCENAS - 0.6
        if a - 0.3 <= T <= b + 0.3:
            k = min(suave((T - a) / 0.35), 1 - suave((T - b) / 0.35))
            if k > 0:
                pegar(out, CAPITULOS[n], 14 - (1 - k) * 18, 0, k)
    for a, b, img in SUBS:
        if a - 0.12 <= T <= b + 0.12:
            k = min(suave((T - a + 0.12) / 0.18), 1 - suave((T - b) / 0.18))
            pegar(out, img, W / 2 - img.shape[1] / 2, H - img.shape[0] - 26, k)
    return out


def frame(T):
    if T < INTRO - XF_CARTA:
        return carta(T, True)
    capas = []
    for tr in TRAMOS:
        if tr["ini"] <= T < tr["fin"]:
            capas.append((tr, escena(tr["r0"] + (T - tr["ini"]))))
    if not capas:
        out = carta(T - (FIN_ESCENAS - XF_CARTA), False)
    else:
        out = capas[0][1]
        if len(capas) > 1:
            k = suave((T - capas[1][0]["ini"]) / XF)
            out = cv2.addWeighted(capas[1][1], k, out, 1 - k, 0)
        out = overlays(out, T)
    if T < INTRO:  # fundido portada → primera escena
        k = suave((T - (INTRO - XF_CARTA)) / XF_CARTA)
        out = cv2.addWeighted(out, k, carta(T, True), 1 - k, 0)
    if FIN_ESCENAS - XF_CARTA <= T < FIN_ESCENAS and capas:
        k = suave((T - (FIN_ESCENAS - XF_CARTA)) / XF_CARTA)
        out = cv2.addWeighted(carta(T - (FIN_ESCENAS - XF_CARTA), False), k, out, 1 - k, 0)
    if T > TOTAL - 0.8:
        out = (out.astype(np.float32) * max(0, (TOTAL - T) / 0.8)).astype(np.uint8)
    return out


def audio(destino):
    cmd = ["ffmpeg", "-v", "error", "-y"]
    filtros, voces = [], []
    for i, (n, t0) in enumerate(NARR):
        cmd += ["-i", os.path.join(DIR, "voz", f"{TIPO}-{n}.mp3")]
        ms = int(t0 * 1000)
        filtros.append(f"[{i}:a]adelay={ms}|{ms},aresample=48000,aformat=channel_layouts=stereo[v{i}]")
        voces.append(f"[v{i}]")
    cmd += ["-i", os.path.join(DIR, "musica.mp3")]
    m = len(NARR)
    filtros.append(f"{''.join(voces)}amix=inputs={m}:normalize=0,apad=whole_dur={TOTAL:.2f}[voz]")
    filtros.append("[voz]asplit=2[vozA][vozB]")
    filtros.append(f"[{m}:a]aresample=48000,aformat=channel_layouts=stereo,atrim=0:{TOTAL:.2f},volume=0.30,"
                   f"afade=t=in:st=0:d=1.5,afade=t=out:st={TOTAL - 3:.2f}:d=3[mus]")
    filtros.append("[mus][vozA]sidechaincompress=threshold=0.02:ratio=8:attack=30:release=600[musb]")
    filtros.append(f"[musb][vozB]amix=inputs=2:normalize=0:duration=longest,atrim=0:{TOTAL:.2f},loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[a]")
    cmd += ["-filter_complex", ";".join(filtros), "-map", "[a]", "-c:a", "aac", "-b:a", "192k", destino]
    subprocess.run(cmd, check=True)


if __name__ == "__main__":
    if "--muestras" in sys.argv:
        for t in sys.argv[sys.argv.index("--muestras") + 1].split(","):
            cv2.imwrite(os.path.join(DIR, f"muestra-{TIPO}-{t}.png"), frame(float(t)))
        print("total", round(TOTAL, 1), "s;", " ".join(f"{n}@{t0:.1f}" for n, t0 in NARR))
        sys.exit()
    tmp_v, tmp_a = os.path.join(DIR, f"_v-{TIPO}.mp4"), os.path.join(DIR, f"_a-{TIPO}.m4a")
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                            "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", tmp_v], stdin=subprocess.PIPE)
    n = int(TOTAL * FPS)
    for i in range(n):
        enc.stdin.write(frame(i / FPS).tobytes())
        if i % 600 == 0:
            print(f"{i}/{n}", flush=True)
    enc.stdin.close(); enc.wait()
    audio(tmp_a)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", tmp_v, "-i", tmp_a, "-c", "copy", "-movflags", "+faststart", os.path.join(DIR, SALIDA)], check=True)
    os.remove(tmp_v); os.remove(tmp_a)
    print("listo", SALIDA, round(TOTAL, 1), "s")
