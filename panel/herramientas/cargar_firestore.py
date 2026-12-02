"""Carga datos.json (de unir_datos.py) en Firestore: camiones, pendientes, correos y config/vendedores.
Usa el token de gcloud (cuenta con roles/datastore.user). Uso: python3 cargar_firestore.py datos.json [--solo camiones,pendientes]
Se puede correr de nuevo: escribe cada documento completo con su mismo id."""
import json
import subprocess
import sys
import urllib.request

BASE = "https://firestore.googleapis.com/v1/projects/alzatec/databases/(default)/documents"


def valor(v):
    if v is None:
        return {"nullValue": None}
    if isinstance(v, bool):
        return {"booleanValue": v}
    if isinstance(v, int):
        return {"integerValue": str(v)}
    if isinstance(v, float):
        return {"doubleValue": v}
    if isinstance(v, str):
        return {"stringValue": v}
    if isinstance(v, list):
        return {"arrayValue": {"values": [valor(x) for x in v]}}
    if isinstance(v, dict):
        return {"mapValue": {"fields": {k: valor(x) for k, x in v.items()}}}
    raise TypeError(type(v))


def escribir(docs, token):
    """docs: [(ruta, dict)] en lotes de 400 con batchWrite."""
    for i in range(0, len(docs), 400):
        cuerpo = {"writes": [{"update": {"name": f"projects/alzatec/databases/(default)/documents/{ruta}",
                                         "fields": {k: valor(v) for k, v in d.items()}}} for ruta, d in docs[i:i + 400]]}
        req = urllib.request.Request(BASE + ":batchWrite", data=json.dumps(cuerpo).encode(), method="POST",
                                     headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"})
        r = json.load(urllib.request.urlopen(req, timeout=120))
        malos = [s for s in r.get("status", []) if s.get("code")]
        print(f"  {min(i + 400, len(docs))}/{len(docs)}", "errores:" if malos else "", malos[:2] if malos else "", flush=True)


datos = json.load(open(sys.argv[1]))
solo = sys.argv[sys.argv.index("--solo") + 1].split(",") if "--solo" in sys.argv else ["camiones", "pendientes", "correos", "config"]
token = subprocess.run(["gcloud", "auth", "print-access-token"], capture_output=True, text=True).stdout.strip()
if "camiones" in solo:
    print("camiones", len(datos["camiones"]))
    escribir([(f"camiones/{c['id']}", c) for c in datos["camiones"]], token)
if "pendientes" in solo:
    print("pendientes", len(datos["pendientes"]))
    escribir([(f"pendientes/{p['id']}", p) for p in datos["pendientes"]], token)
if "correos" in solo:
    print("correos", len(datos["correos"]))
    escribir([(f"correos/{uid}", dict(c, uid=uid)) for uid, c in datos["correos"].items()], token)
if "config" in solo:
    escribir([("config/vendedores", {"lista": datos.get("vendedores", {})})], token)
print("listo")
