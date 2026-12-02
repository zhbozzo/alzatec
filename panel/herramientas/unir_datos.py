"""Arma los datos del panel desde lo que ya existe (no escribe en ninguna parte salvo la carpeta de salida):
- la Agenda de Google Sheets exportada a .xlsx (filas que cargó el clasificador),
- la pizarra de despachos de Pato (.xlsx, una hoja por mes),
- los eventos "clasificado" de Cloud Logging (para los pendientes sin confirmar).
Uso: python3 -I unir_datos.py agenda.xlsx pizarra.xlsx clasificados.json [más.json…] carpeta_salida
Los datos reales no van al repositorio (panel/datos-demo/ está en .gitignore)."""
import datetime
import json
import re
import sys
import unicodedata

import openpyxl

AGENDA, PIZARRA, *LOGS, SALIDA = sys.argv[1:]
HOY = datetime.date.today().isoformat()
VENDEDORES = {"MJD": "María José", "PG": "Patricia", "MR": "Magaly", "AH": "AH", "JCF": "JCF", "OF": "Oficina", "MD": "MD"}
FAMILIAS = {"M": "Multi", "E": "Euro", "A": "Alzap"}


def numeros(*textos):
    return set(re.findall(r"(?<!\d)2\d{4}(?!\d)", " ".join(str(t) for t in textos if t)))


def clave(texto):
    t = unicodedata.normalize("NFD", str(texto or "").upper())
    return re.sub(r"[^A-Z]", "", "".join(c for c in t if unicodedata.category(c) != "Mn"))[:4]


def bloques(ton):
    """Medias horas de rampa según la carga (Pato: 300 kg menos de una hora, 5 t dos horarios, rampla más)."""
    if not isinstance(ton, (int, float)) or ton <= 2:
        return 1
    return 2 if ton <= 8 else 3


def fecha_iso(v):
    if isinstance(v, datetime.datetime):
        return v.date().isoformat()
    if isinstance(v, datetime.date):
        return v.isoformat()
    return ""


def texto(v):
    return "" if v is None else str(v).strip()


# --- Agenda (Google Sheets) ---------------------------------------------------------------------------
wb = openpyxl.load_workbook(AGENDA, data_only=True)
ws = wb["Agenda"]
cab = [texto(c.value) for c in ws[1]]
col = {n: i for i, n in enumerate(cab) if n}
camiones = []
for fila in ws.iter_rows(min_row=2, values_only=True):
    if not any(fila[:5]):
        continue
    g = lambda n: fila[col[n]] if n in col and col[n] < len(fila) else None  # noqa: E731
    ton = g("Toneladas")
    ton = ton if isinstance(ton, (int, float)) else None
    hist = [h.strip() for h in texto(g("Historial")).split(" | ") if h.strip()]
    camiones.append({
        "id": f"c{texto(g('UID'))}-{fecha_iso(g('Fecha')) or 'sinfecha'}-{texto(g('Tipo'))[:3].lower()}-{len(camiones)}",
        "fecha": fecha_iso(g("Fecha")), "hora": texto(g("Hora")) if re.match(r"^\d{1,2}:\d{2}$", texto(g("Hora"))) else "",
        "horaTexto": texto(g("Hora")), "bloques": bloques(ton), "tipo": texto(g("Tipo")), "cliente": texto(g("Cliente")),
        "obra": texto(g("Obra")), "cotizacion": texto(g("Cotización")), "oc": "", "vendedor": "", "familia": "",
        "toneladas": ton, "camion": texto(g("Camión")), "estado": texto(g("Estado")) or "Agendado",
        "nota": texto(g("Nota de bodega")), "resumen": texto(g("Resumen")), "correo": texto(g("Correo")),
        "uid": texto(g("UID")), "hilo": texto(g("Hilo")), "origen": "correo",
        "historial": [{"t": h[:11], "quien": "agente", "texto": h[12:]} for h in hist],
    })
print("agenda:", len(camiones), "filas")

# Copias de los correos (para "Ver correo")
correos = {}
wc = wb["Correos"]
for fila in wc.iter_rows(min_row=2, values_only=True):
    if fila and fila[0]:
        uid, fecha, de, para, cc, asunto, adjuntos, cuerpo = (list(fila) + [None] * 8)[:8]
        correos[texto(uid)] = {"fecha": texto(fecha), "de": texto(de), "para": texto(para), "cc": texto(cc),
                               "asunto": texto(asunto), "adjuntos": texto(adjuntos), "texto": texto(cuerpo)}
print("correos:", len(correos))

# --- Pizarra de Pato ----------------------------------------------------------------------------------
wp = openpyxl.load_workbook(PIZARRA, data_only=True)
pizarra = []
for hoja in wp.worksheets:
    horas = {}
    for r in range(1, hoja.max_row + 1):
        if isinstance(hoja.cell(r, 4).value, datetime.time):
            horas = {c: (hoja.cell(r, c).value.strftime("%H:%M") if isinstance(hoja.cell(r, c).value, datetime.time) else "")
                     for c in range(4, 22) if hoja.cell(r, c).value is not None}
        if hoja.cell(r, 3).value != "Cliente:" or not isinstance(hoja.cell(r, 2).value, datetime.datetime):
            continue
        fecha = hoja.cell(r, 2).value.date().isoformat()
        for c in range(4, 22):
            v = hoja.cell(r, c).value
            if v in (None, ""):
                continue
            g = lambda k: hoja.cell(r + k, c).value  # noqa: E731
            relleno = hoja.cell(r, c).fill
            color = relleno.fgColor.rgb if relleno is not None and relleno.fill_type else None
            ancho = 1  # celdas combinadas = más medias horas de rampa
            for rango in hoja.merged_cells.ranges:
                if rango.min_row == r and rango.min_col == c:
                    ancho = rango.max_col - rango.min_col + 1
            ton = g(6) if isinstance(g(6), (int, float)) else None
            pizarra.append({"fecha": fecha, "hora": horas.get(c, ""), "bloques": ancho if horas.get(c) else 1,
                            "cliente": texto(v), "obra": texto(g(1)), "cotizacion": texto(g(2)), "oc": texto(g(3)),
                            "vendedor": texto(g(4)).upper(), "familia": texto(g(5)).upper()[:1], "toneladas": ton,
                            "vino": {"FF92D050": True, "FFFFFF00": False}.get(color)})
print("pizarra:", len(pizarra), "camiones", min(p["fecha"] for p in pizarra), "a", max(p["fecha"] for p in pizarra))

# Unir: la misma fecha y cotización (o cliente) es el mismo camión
usados = set()
for p in pizarra:
    n = numeros(p["cotizacion"])
    par = next((c for c in camiones if c["tipo"] == "Despacho" and c["fecha"] == p["fecha"] and id(c) not in usados and
                ((n and n & numeros(c["cotizacion"], c["correo"], c["resumen"])) or clave(c["cliente"]) == clave(p["cliente"]))), None)
    estado = "Llegó" if p["vino"] is True else "No llegó" if p["vino"] is False else None
    if par:
        usados.add(id(par))
        par.update({k: p[k] for k in ("oc", "vendedor", "familia") if p[k]})
        if p["hora"]:
            par["hora"], par["bloques"] = p["hora"], p["bloques"]
        if p["toneladas"] is not None:
            par["toneladas"] = p["toneladas"]
        par["cotizacion"] = par["cotizacion"] or p["cotizacion"]
        if estado and par["estado"] not in ("Anulado", "Reagendado"):
            par["estado"] = estado
        par["origen"] = "correo+pizarra"
    else:
        camiones.append({"id": f"p{len(camiones)}", "fecha": p["fecha"], "hora": p["hora"], "horaTexto": p["hora"] or "sin hora",
                         "bloques": p["bloques"], "tipo": "Despacho", "cliente": p["cliente"], "obra": p["obra"],
                         "cotizacion": p["cotizacion"], "oc": p["oc"], "vendedor": p["vendedor"], "familia": p["familia"],
                         "toneladas": p["toneladas"], "camion": "", "estado": estado or "Agendado", "nota": "", "resumen": "",
                         "correo": "", "uid": "", "hilo": "", "origen": "pizarra",
                         "historial": [{"t": "", "quien": "Pato", "texto": "cargado desde la pizarra de despachos"}]})
print("unidos con la pizarra:", len(usados), "| total camiones:", len(camiones))

# --- Pendientes sin confirmar (de los registros del clasificador) --------------------------------------
eventos = []
for p in LOGS:
    eventos += [e["jsonPayload"] for e in json.load(open(p))]
eventos.sort(key=lambda e: e.get("fecha") or "")
grupos = {}
for e in eventos:
    n = sorted(numeros(e.get("n_cotizacion"), e.get("asunto")))
    k = n[0] if n else re.sub(r"^(re|rv|fw|fwd)\s*:\s*", "", (e.get("asunto") or "").lower()).strip()[:60]
    grupos.setdefault(k, []).append(e)
pendientes = []
desde = (datetime.date.today() - datetime.timedelta(days=21)).isoformat()
for k, es in grupos.items():
    ult = [e for e in es if e.get("categoria") == "pendiente"]
    if not ult:
        continue
    p = ult[-1]
    despues = [e for e in es if (e.get("fecha") or "") > (p.get("fecha") or "") and e.get("categoria") in ("despacho_acordado", "recepcion_acordada")]
    con_camion = any(numeros(c["cotizacion"], c["correo"]) & numeros(k) and c["fecha"] >= (p.get("fecha") or "")[:10] for c in camiones)
    if (p.get("fecha") or "")[:10] < desde:
        continue
    pendientes.append({
        "id": f"pend-{p.get('uid')}", "uid": str(p.get("uid") or ""), "fecha": (p.get("fecha") or "")[:16],
        "tipo": "Devolución" if p.get("movimiento") == "recepcion" else "Despacho", "cliente": p.get("cliente") or "",
        "obra": p.get("obra") or "", "cotizacion": p.get("n_cotizacion") or (k if k.isdigit() else ""),
        "falta": p.get("falta") or [], "resumen": p.get("resumen") or "", "asunto": p.get("asunto") or "",
        "remitente": p.get("remitente") or "", "fechaPropuesta": p.get("fecha_movimiento") or "",
        "estado": "cerrado" if (despues or con_camion) else "abierto",
        "cierre": ("confirmado por correo" if despues else "ya tiene camión en la agenda") if (despues or con_camion) else "",
    })
print("pendientes últimos 21 días:", len(pendientes), "| abiertos:", sum(p["estado"] == "abierto" for p in pendientes))

# lo que ya estaba en "No llegó" al cargar no se vuelve a avisar (el clasificador avisa solo si "aviso" está vacío)
for c in camiones:
    if c["estado"] == "No llegó" and not c.get("aviso"):
        c["aviso"] = "ya estaba al cargar el panel (no se avisa)"

json.dump({"generado": HOY, "camiones": camiones, "pendientes": pendientes, "correos": correos,
           "vendedores": VENDEDORES, "familias": FAMILIAS}, open(f"{SALIDA}/datos.json", "w"), ensure_ascii=False)
print("listo", f"{SALIDA}/datos.json")
