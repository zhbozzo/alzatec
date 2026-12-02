"""Arreglo del 2-dic-2026 en la base del panel (uso: python3 panel/herramientas/arreglar_vendedor.py [--escribir]).

1. En la pizarra de Pato de julio a octubre las filas venían en otro orden (vendedor bajo la cotización, después
   toneladas o familia) y la carga las dejó corridas: el vendedor quedó en "oc" y en "vendedor" quedaron la familia
   (M/E/A) o las toneladas. Se ponen en su lugar. Cuando en "familia" quedó un dígito eran las toneladas cortadas
   a un carácter: se borran (para recuperarlas hay que volver a cargar la pizarra original con unir_datos.py).
2. Los camiones que entraron por correo sin vendedor ni familia se completan con las mismas reglas que usa el
   clasificador (clasificador/panel.py: quién va en el correo, o un camión anterior con la misma cotización)."""
import json
import re
import subprocess
import sys
import types
import urllib.request

sys.path.insert(0, ".")
from clasificador.panel import _numeros, a_valor, de_valor, familia_de, vendedor_de  # noqa: E402

BASE = "https://firestore.googleapis.com/v1/projects/alzatec/databases/(default)/documents/"
VEND = {"MR", "MJD", "PG", "OF", "AH", "JCF"}
TOKEN = subprocess.check_output(["gcloud", "auth", "print-access-token"]).decode().strip()


def pedir(url, metodo="GET", cuerpo=None):
    r = urllib.request.Request(url, method=metodo, data=json.dumps(cuerpo).encode() if cuerpo else None,
                               headers={"Authorization": "Bearer " + TOKEN, "Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(r))


def todos(col):
    out, page = {}, ""
    while True:
        d = pedir(BASE + col + "?pageSize=300" + (f"&pageToken={page}" if page else ""))
        for doc in d.get("documents", []):
            out[doc["name"].split("/")[-1]] = {k: de_valor(v) for k, v in doc.get("fields", {}).items()}
        page = d.get("nextPageToken")
        if not page:
            return out


cam, cor = todos("camiones"), todos("correos")
cambios = {}
for i, x in cam.items():
    v = x.get("vendedor") or ""
    if v == "MD":
        cambios[i] = {"vendedor": "MJD"}
    elif v and v not in VEND:
        c = {"vendedor": x.get("oc") if x.get("oc") in VEND else "", "oc": ""}
        if v in ("M", "E", "A"):
            c.update(familia=v, toneladas=None)
        else:
            c.update(familia="", toneladas=float(v) if re.fullmatch(r"\d+(\.\d+)?", v) else None)
        cambios[i] = c
for i, c in cambios.items():
    cam[i].update(c)
completados = 0
for i, x in cam.items():
    if x.get("vendedor") and x.get("familia"):
        continue
    k = cor.get(str(x.get("uid") or ""))
    correo = types.SimpleNamespace(remitente=k["de"], para=k["para"], cc=k["cc"], asunto=k["asunto"], texto_nuevo=k["texto"],
                                   texto_citado="") if k else None
    n = _numeros(x.get("cotizacion"))
    antes = [d for d in cam.values() if n and n & _numeros(d.get("cotizacion")) and d.get("fecha", "") < x.get("fecha", "")]
    nuevo = {}
    for campo, dato in (("vendedor", vendedor_de(correo)), ("familia", familia_de(x.get("resumen"), correo and correo.asunto, correo and correo.texto_nuevo))):
        if x.get(campo):
            continue
        prev = {d.get(campo) for d in antes if d.get(campo)}
        valor = dato or (prev.pop() if len(prev) == 1 else "")
        if valor:
            nuevo[campo] = valor
    if nuevo:
        completados += 1
        cambios.setdefault(i, {}).update(nuevo)
        cambios[i]["_nota"] = "el agente anotó " + " y ".join(f"{a} {b}" for a, b in nuevo.items()) + "; revisar"
print(f"reordenados: {sum(1 for c in cambios.values() if 'oc' in c)} | completados: {completados} | total a escribir: {len(cambios)}")
sin = [x for x in cam.values() if x.get("tipo") == "Despacho" and x.get("fecha", "") >= "2026-11-01"]
print("despachos desde nov sin vendedor:", sum(1 for x in sin if not x.get("vendedor") and "vendedor" not in cambios.get(x.get("_id"), {})), "de", len(sin))
if "--escribir" in sys.argv:
    escrituras = []
    for i, c in cambios.items():
        nota = c.pop("_nota", None)
        campos = {k: a_valor(v) for k, v in c.items()}
        if nota:
            hist = list(cam[i].get("historial") or []) + [{"t": "02-12 00:00", "quien": "agente", "texto": nota}]
            campos["historial"] = a_valor(hist)
        escrituras.append({"update": {"name": f"projects/alzatec/databases/(default)/documents/camiones/{i}", "fields": campos},
                           "updateMask": {"fieldPaths": list(campos)}})
    for j in range(0, len(escrituras), 400):
        pedir(BASE.replace("/documents/", "/documents:commit"), "POST", {"writes": escrituras[j:j + 400]})
    print("escrito")
