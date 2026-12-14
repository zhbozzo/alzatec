"""El panel de agenda (panel/ en Vercel) guarda los camiones en Firestore (proyecto alzatec).

PanelFirestore habla con la base igual que agenda.Planilla habla con la planilla de Google (leer, agregar, escribir,
copias de correos), así las mismas reglas de agenda.py (recordatorios, reagendados, Revisar, avisos de "No llegó")
valen para el panel sin duplicarlas. Además lleva los pendientes por confirmar: se abren al reenviar un pendiente y
se cierran cuando llega el acordado del mismo hilo o cotización.

Lecturas: solo los camiones desde hace 60 días (y los sin fecha), para no gastar la cuota gratis de Firestore.
"""
import datetime
import json
import re
import urllib.error
import urllib.parse
import urllib.request

from . import agenda

PROYECTO = "alzatec"
BASE = f"https://firestore.googleapis.com/v1/projects/{PROYECTO}/databases/(default)/documents"
DIAS_ATRAS = 60
CAMPO = {  # columna de la agenda -> campo del documento
    "Fecha": "fecha", "Hora": "horaTexto", "Tipo": "tipo", "Cliente": "cliente", "Obra": "obra",
    "Cotización": "cotizacion", "Camión": "camion", "Toneladas": "toneladas", "Estado": "estado",
    "Nota de bodega": "nota", "Resumen": "resumen", "Correo": "correo", "Hilo": "hilo", "UID": "uid", "Aviso": "aviso",
}
HORA = re.compile(r"^\d{1,2}:\d{2}$")


def token_metadata():
    url = ("http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token"
           "?scopes=https://www.googleapis.com/auth/datastore")
    req = urllib.request.Request(url, headers={"Metadata-Flavor": "Google"})
    with urllib.request.urlopen(req, timeout=10) as r:
        return json.load(r)["access_token"]


# --- Valores de Firestore -------------------------------------------------------------------------------

def a_valor(v):
    if v is None:
        return {"nullValue": None}
    if isinstance(v, bool):
        return {"booleanValue": v}
    if isinstance(v, int):
        return {"integerValue": str(v)}
    if isinstance(v, float):
        return {"doubleValue": v}
    if isinstance(v, (list, tuple)):
        return {"arrayValue": {"values": [a_valor(x) for x in v]}}
    if isinstance(v, dict):
        return {"mapValue": {"fields": {k: a_valor(x) for k, x in v.items()}}}
    return {"stringValue": str(v)}


def de_valor(v):
    if "nullValue" in v:
        return None
    if "integerValue" in v:
        return int(v["integerValue"])
    if "doubleValue" in v:
        return v["doubleValue"]
    if "booleanValue" in v:
        return v["booleanValue"]
    if "arrayValue" in v:
        return [de_valor(x) for x in v["arrayValue"].get("values", [])]
    if "mapValue" in v:
        return {k: de_valor(x) for k, x in v["mapValue"].get("fields", {}).items()}
    return v.get("stringValue", v.get("timestampValue", ""))


# --- Camión (documento) <-> fila de la agenda ------------------------------------------------------------

def _texto(v):
    if v is None:
        return ""
    if isinstance(v, float) and v.is_integer():
        return str(int(v))
    return str(v)


def fila_de(doc):
    """Documento del panel -> fila con las columnas de la agenda (todo como texto, como lee la planilla)."""
    fila = [""] * len(agenda.COLUMNAS)
    for col, campo in CAMPO.items():
        fila[agenda.COL[col]] = _texto(doc.get(campo))
    if not fila[agenda.COL["Hora"]]:
        fila[agenda.COL["Hora"]] = _texto(doc.get("hora"))
    fila[agenda.COL[agenda.ENLACE]] = agenda.ENLACE
    fila[agenda.COL["Historial"]] = " | ".join(
        f"{h.get('t', '')} {h.get('texto', '')}" if h.get("quien", "agente") == "agente"
        else f"{h.get('t', '')} {h.get('quien')}: {h.get('texto', '')}" for h in (doc.get("historial") or []))
    return fila


def _nota_historial(texto):
    """"dd-mm HH:MM lo que pasó" -> entrada del historial del panel."""
    t = texto.strip()
    m = re.match(r"^(\d{2}-\d{2} \d{2}:\d{2}) (.*)$", t)
    return {"t": m.group(1), "quien": "agente", "texto": m.group(2)} if m else {"t": "", "quien": "agente", "texto": t}


def doc_de(fila):
    """Fila nueva de la agenda -> documento del panel (los datos de la pizarra de Pato quedan vacíos)."""
    g = lambda col: fila[agenda.COL[col]]  # noqa: E731
    ton = g("Toneladas")
    ton = ton if isinstance(ton, (int, float)) and not isinstance(ton, bool) else None
    hora = str(g("Hora") or "")
    return {
        "fecha": str(g("Fecha") or ""), "hora": hora if HORA.match(hora) else "", "horaTexto": hora or "sin hora",
        "bloques": 1 if ton is None or ton <= 2 else 2 if ton <= 8 else 3,
        "tipo": g("Tipo"), "cliente": g("Cliente"), "obra": g("Obra"), "cotizacion": str(g("Cotización") or ""),
        "oc": "", "vendedor": "", "familia": "", "toneladas": ton, "camion": g("Camión"), "estado": g("Estado"),
        "nota": g("Nota de bodega"), "resumen": g("Resumen"), "correo": g("Correo"), "uid": str(g("UID")),
        "hilo": g("Hilo"), "aviso": g("Aviso"), "origen": "correo",
        "historial": [_nota_historial(h) for h in str(g("Historial") or "").split(" | ") if h.strip()],
    }


# Vendedor y familia (los anota Pato en su pizarra; el correo no los trae) -----------------------------------
# Probado el 2-dic con 56 camiones que Pato anotó a mano y también llegaron por correo: el vendedor según quién
# va en el correo acierta 51 (91%); la familia casi nunca está escrita y se copia de un camión anterior con la
# misma cotización (17 de 20). Lo que no se sabe queda vacío y el panel le pide a Pato completarlo.
# Los comerciales se manejan en el panel (Equipo → colección "comerciales": código, nombre, correo); esta lista es
# solo por si no se puede leer.
VENDEDORES = {"mrojas@alzatec.com": "MR", "mdiaz@alzatec.com": "MJD", "pgonzalez@alzatec.com": "PG"}
_FAMILIAS = [("A", r"alzaprim|puntal"), ("E", r"europe|\beuro\b"), ("M", r"multidirec|\bmulti\b")]


def vendedor_de(correo, comerciales=None):
    """El comercial que va en el correo: primero el remitente, después Para, CC y el texto. Si hay dos en el
    mismo lugar no se adivina. comerciales: {correo: código}."""
    comerciales = comerciales or VENDEDORES
    if correo is None:
        return ""
    for t in (correo.remitente, correo.para, correo.cc, correo.texto_nuevo, correo.texto_citado):
        v = {comerciales[m] for m in re.findall(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+", str(t or "").lower()) if m in comerciales}
        if v:
            return v.pop() if len(v) == 1 else ""
    return ""


def familia_de(*textos):
    t = " ".join(str(x or "") for x in textos).lower()
    f = [k for k, r in _FAMILIAS if re.search(r, t)]
    return f[0] if len(f) == 1 else ""


def _numeros(*t):
    return set(re.findall(r"(?<!\d)2\d{4}(?!\d)", " ".join(str(x) for x in t if x)))


def id_nuevo(fila):
    tipo = (fila[agenda.COL["Tipo"]] or "x")[:3].lower()
    tipo = {"dev": "dev", "des": "des"}.get(tipo, "x")
    fecha = fila[agenda.COL["Fecha"]] or "sinfecha"
    return f"c{fila[agenda.COL['UID']]}-{fecha}-{tipo}-{datetime.datetime.now().strftime('%H%M%S%f')}"


# --- La base ---------------------------------------------------------------------------------------------

class PanelFirestore:
    """Misma forma que agenda.Planilla, contra la colección "camiones" de Firestore."""

    def __init__(self, token=token_metadata, hoy=None):
        self._token = token
        self._valor_token = None
        self._ids = []
        self._docs = []
        self._hoy = hoy

    # Lo que hace la red (las pruebas lo cambian por un diccionario) ------------------------------------
    def _pedir(self, metodo, url, cuerpo=None):
        if self._valor_token is None:
            self._valor_token = self._token()
        datos = json.dumps(cuerpo).encode() if cuerpo is not None else None
        for intento in range(4):
            req = urllib.request.Request(url, data=datos, method=metodo, headers={
                "Authorization": f"Bearer {self._valor_token}", "Content-Type": "application/json"})
            try:
                with urllib.request.urlopen(req, timeout=30) as r:
                    return json.load(r)
            except urllib.error.HTTPError as e:
                if (e.code not in (409, 429) and e.code < 500) or intento == 3:  # 409: choque con otra escritura
                    raise
                agenda.Planilla._esperar(2 ** intento * 2)

    def _consulta(self, coleccion, filtro):
        cuerpo = {"structuredQuery": {"from": [{"collectionId": coleccion}], "where": filtro}}
        r = self._pedir("POST", f"{BASE}:runQuery", cuerpo) or []
        return [(x["document"]["name"].rsplit("/", 1)[1], {k: de_valor(v) for k, v in x["document"].get("fields", {}).items()})
                for x in r if "document" in x]

    def _escribir(self, escrituras):
        for i in range(0, len(escrituras), 400):
            self._pedir("POST", f"{BASE}:commit", {"writes": escrituras[i:i + 400]})

    @staticmethod
    def _nombre(coleccion, id_doc):
        return f"projects/{PROYECTO}/databases/(default)/documents/{coleccion}/{id_doc}"

    def camiones(self, desde):
        """[(id, documento)] con fecha desde `desde` (y los sin fecha)."""
        mayor = {"fieldFilter": {"field": {"fieldPath": "fecha"}, "op": "GREATER_THAN_OR_EQUAL", "value": {"stringValue": desde}}}
        vacia = {"fieldFilter": {"field": {"fieldPath": "fecha"}, "op": "EQUAL", "value": {"stringValue": ""}}}
        return self._consulta("camiones", mayor) + self._consulta("camiones", vacia)

    def crear(self, coleccion, id_doc, doc):
        self._escribir([{"update": {"name": self._nombre(coleccion, id_doc), "fields": {k: a_valor(v) for k, v in doc.items()}}}])

    def actualizar(self, cambios):
        """cambios: [(id, {campo: valor}, entrada_de_historial_o_None)]."""
        escrituras = []
        for id_doc, campos, nota in cambios:
            w = {"update": {"name": self._nombre("camiones", id_doc), "fields": {k: a_valor(v) for k, v in campos.items()}},
                 "updateMask": {"fieldPaths": list(campos)}, "currentDocument": {"exists": True}}
            if nota:
                w["updateTransforms"] = [{"fieldPath": "historial", "appendMissingElements": {"values": [a_valor(nota)]}}]
            escrituras.append(w)
        if escrituras:
            self._escribir(escrituras)

    # Lo que usa agenda.py -----------------------------------------------------------------------------
    def leer(self):
        hoy = self._hoy or datetime.datetime.now(agenda.CHILE).date()
        docs = sorted(self.camiones((hoy - datetime.timedelta(days=DIAS_ATRAS)).isoformat()),
                      key=lambda x: (x[1].get("fecha") or "", x[0]))
        self._ids = [i for i, _ in docs]
        self._docs = docs
        return [fila_de(d) for _, d in docs]

    def comerciales(self):
        """{correo: código} de la colección "comerciales" (la maneja Equipo en el panel), leída una vez por corrida."""
        if getattr(self, "_comerciales", None) is None:
            try:
                d = self._pedir("GET", f"{BASE}/comerciales?pageSize=300") or {}
                self._comerciales = {de_valor(x["fields"]["correo"]).lower(): x["name"].rsplit("/", 1)[-1]
                                     for x in d.get("documents", []) if de_valor(x.get("fields", {}).get("correo", {"stringValue": ""}))}
            except Exception:  # noqa: BLE001  si no se puede leer, la lista de siempre
                self._comerciales = {}
        return self._comerciales or VENDEDORES

    def _completar(self, nuevo, correo):
        """Vendedor y familia: del correo, o de un camión anterior con la misma cotización."""
        n = _numeros(nuevo["cotizacion"])
        antes = [d for _, d in self._docs if n and n & _numeros(d.get("cotizacion"))]
        sacado = []
        for campo, del_correo in (("vendedor", vendedor_de(correo, self.comerciales())),
                                  ("familia", familia_de(nuevo["resumen"], correo and correo.asunto, correo and correo.texto_nuevo))):
            valor = del_correo or (lambda v: v.pop() if len(v) == 1 else "")({d.get(campo) for d in antes if d.get(campo)})
            if valor:
                nuevo[campo] = valor
                sacado.append(f"{campo} {valor}")
        if sacado:
            nuevo["historial"] = list(nuevo["historial"]) + [{"t": nuevo["historial"][-1]["t"] if nuevo["historial"] else "",
                                                               "quien": "agente", "texto": "el agente anotó " + " y ".join(sacado) + "; revisar"}]

    def agregar(self, filas, correo=None):
        """Un camión confirmado por correo que Pato ya había anotado a mano ese día (misma cotización o cliente) se une
        al suyo: se le agregan el correo, el hilo y el resumen, sin duplicarlo."""
        if not self._docs:
            self.leer()
        for f in filas:
            nuevo = doc_de(f)
            self._completar(nuevo, correo)
            par = self._a_mano(nuevo)
            if par:
                id_par, viejo = par
                campos = {"uid": nuevo["uid"], "hilo": nuevo["hilo"], "resumen": nuevo["resumen"], "correo": nuevo["correo"],
                          "origen": f"{viejo.get('origen') or 'manual'}+correo"}
                for k in ("camion", "cotizacion", "obra", "toneladas", "vendedor", "familia"):
                    if not viejo.get(k) and nuevo.get(k):
                        campos[k] = nuevo[k]
                if not viejo.get("hora") and nuevo["hora"]:
                    campos.update(hora=nuevo["hora"], horaTexto=nuevo["horaTexto"])
                self.actualizar([(id_par, campos, {"t": nuevo["historial"][-1]["t"] if nuevo["historial"] else "", "quien": "agente",
                                                   "texto": f"confirmado por correo (UID {nuevo['uid']})"})])
                viejo.update(campos)
            else:
                id_doc = id_nuevo(f)
                self.crear("camiones", id_doc, nuevo)
                self._docs.append((id_doc, nuevo))

    def _a_mano(self, nuevo):
        if not nuevo["fecha"]:
            return None
        numeros = lambda *t: set(re.findall(r"(?<!\d)2\d{4}(?!\d)", " ".join(str(x) for x in t if x)))  # noqa: E731
        clave = lambda t: re.sub(r"[^A-Z]", "", str(t or "").upper())[:4]  # noqa: E731
        n = numeros(nuevo["cotizacion"], nuevo["correo"], nuevo["resumen"])
        for id_doc, d in self._docs:
            if d.get("uid") or d.get("fecha") != nuevo["fecha"] or d.get("tipo") != nuevo["tipo"]:
                continue
            if d.get("estado") in ("Anulado", "Reagendado"):
                continue
            if (n and n & numeros(d.get("cotizacion"))) or (clave(d.get("cliente")) and clave(d.get("cliente")) == clave(nuevo["cliente"])):
                return id_doc, d
        return None

    def escribir(self, celdas):
        """celdas: {(n_fila, columna): valor}, con n_fila contando desde 2 como en la planilla (según el último leer)."""
        por_fila = {}
        for (n, col), v in celdas.items():
            campos, nota = por_fila.setdefault(n, ({}, [None]))
            if col == "Historial":
                nota[0] = _nota_historial(str(v).split(" | ")[-1])
            elif col == "Hora":
                campos["horaTexto"] = v or "sin hora"
                campos["hora"] = v if HORA.match(str(v or "")) else ""
            elif col in CAMPO:
                campos[CAMPO[col]] = v
        self.actualizar([(self._ids[n - 2], campos, nota[0]) for n, (campos, nota) in por_fila.items()])

    def uids_con_correo(self):
        return set()  # guardar una copia que ya estaba solo la reescribe igual; así no se lee toda la colección

    def agregar_correos(self, filas):
        for f in filas:
            uid, fecha, de, para, cc, asunto, adjuntos, texto = (list(f) + [""] * 8)[:8]
            self.crear("correos", str(uid), {"uid": str(uid), "fecha": fecha, "de": de, "para": para, "cc": cc,
                                             "asunto": asunto, "adjuntos": adjuntos, "texto": texto})

    # Pendientes por confirmar --------------------------------------------------------------------------
    def abrir_pendiente(self, correo, decision, uid, claves):
        r = decision.resultado
        self.crear("pendientes", f"pend-{uid}", {
            "uid": str(uid), "fecha": (correo.fecha or "")[:16],
            "tipo": "Devolución" if r.get("movimiento") == "recepcion" else "Despacho",
            "cliente": r.get("cliente") or "", "obra": r.get("obra") or "", "cotizacion": r.get("n_cotizacion") or "",
            "falta": list(r.get("falta") or []), "resumen": r.get("resumen") or "", "asunto": correo.asunto or "",
            "remitente": correo.remitente_correo or "", "fechaPropuesta": r.get("fecha_movimiento") or "",
            "estado": "abierto", "cierre": "", "claves": list(claves),
        })

    def cerrar_pendientes(self, claves, uid, motivo="confirmado por correo"):
        """Cierra los pendientes abiertos del mismo hilo o cotización. Devuelve cuántos cerró."""
        if not claves:
            return 0
        hallados = {}
        for i in range(0, len(claves), 30):
            filtro = {"fieldFilter": {"field": {"fieldPath": "claves"}, "op": "ARRAY_CONTAINS_ANY",
                                      "value": a_valor(list(claves[i:i + 30]))}}
            hallados.update(dict(self._consulta("pendientes", filtro)))
        abiertos = [i for i, d in hallados.items() if d.get("estado") == "abierto" and i != f"pend-{uid}"]
        self._escribir([{"update": {"name": self._nombre("pendientes", i),
                                    "fields": {"estado": a_valor("cerrado"), "cierre": a_valor(f"{motivo} (UID {uid})")}},
                         "updateMask": {"fieldPaths": ["estado", "cierre"]}} for i in abiertos])
        return len(abiertos)
