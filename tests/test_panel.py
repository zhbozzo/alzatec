"""El panel (Firestore) con las mismas reglas de la agenda, sin red: la base es un diccionario."""
import datetime

from clasificador import agenda, panel
from clasificador.reglas import Decision
from clasificador.correo import leer
from tests.test_agenda import AHORA, acordado, correo_crudo, resultado
from tests.test_clasificador import cfg  # noqa: F401  (fixture)


class PanelFalso(panel.PanelFirestore):
    def __init__(self):
        super().__init__(token=lambda: "t", hoy=datetime.date(2026, 11, 5))
        self.docs = {}  # (coleccion, id) -> doc

    def camiones(self, desde):
        return [(i, dict(d)) for (c, i), d in self.docs.items() if c == "camiones" and (d.get("fecha", "") >= desde or not d.get("fecha"))]

    def crear(self, coleccion, id_doc, doc):
        self.docs[(coleccion, id_doc)] = dict(doc)

    def actualizar(self, cambios):
        for i, campos, nota in cambios:
            d = self.docs[("camiones", i)]
            d.update(campos)
            if nota:
                d["historial"] = list(d.get("historial") or []) + [nota]

    def _consulta(self, coleccion, filtro):
        claves = set(panel.de_valor(filtro["fieldFilter"]["value"]))
        return [(i, dict(d)) for (c, i), d in self.docs.items() if c == coleccion and claves & set(d.get("claves") or [])]

    def _escribir(self, escrituras):
        for w in escrituras:
            c, i = w["update"]["name"].rsplit("/", 2)[-2:]
            self.docs[(c, i)].update({k: panel.de_valor(v) for k, v in w["update"]["fields"].items()})

    def camiones_lista(self):
        return [d for (c, _), d in self.docs.items() if c == "camiones"]


def test_un_acordado_entra_al_panel_con_sus_datos():
    p = PanelFalso()
    assert agenda.registrar_acordado(p, leer(correo_crudo()), acordado(resumen="Se agenda con camión de 6 toneladas."), 7, ["c:27801"], AHORA) == "agregado"
    (d,) = p.camiones_lista()
    assert (d["fecha"], d["hora"], d["tipo"], d["estado"], d["uid"], d["origen"]) == ("2026-11-06", "10:00", "Despacho", "Agendado", "7", "correo")
    assert d["toneladas"] == 6 and d["bloques"] == 2 and d["historial"][0]["quien"] == "agente"
    # el mismo día del mismo hilo no se repite; si cambió la hora, la actualiza y lo anota en el historial
    assert agenda.registrar_acordado(p, leer(correo_crudo()), acordado("jue 06-11-2026 11:30"), 9, ["c:27801"], AHORA) == "repetido"
    (d,) = p.camiones_lista()
    assert d["hora"] == "11:30" and d["horaTexto"] == "11:30" and len(d["historial"]) == 2


def test_un_camion_anotado_a_mano_se_une_con_el_correo_en_vez_de_duplicarse():
    p = PanelFalso()
    p.crear("camiones", "m1", {"fecha": "2026-11-06", "hora": "", "tipo": "Despacho", "cliente": "Pato anotó", "cotizacion": "27801",
                               "estado": "Agendado", "uid": "", "origen": "manual", "vendedor": "PG", "historial": []})
    r = resultado("despacho_acordado", falta=())
    r.update(fecha_movimiento="jue 06-11-2026 10:00", resumen="Retiro de la cotización 27801.", n_cotizacion="27801")
    agenda.registrar_acordado(p, leer(correo_crudo()), Decision("despacho_acordado", r), 7, ["c:27801"], AHORA)
    (d,) = p.camiones_lista()
    assert d["uid"] == "7" and d["vendedor"] == "PG" and d["origen"] == "manual+correo" and d["hora"] == "10:00"
    assert d["historial"][-1]["texto"] == "confirmado por correo (UID 7)"


def test_no_llego_marcado_en_el_panel_se_avisa_una_sola_vez():
    p = PanelFalso()
    agenda.registrar_acordado(p, leer(correo_crudo()), acordado(), 7, ["c:1"], AHORA)
    p.crear("camiones", "viejo", {"fecha": "2026-11-04", "tipo": "Despacho", "estado": "No llegó", "aviso": "ya estaba al cargar el panel (no se avisa)"})
    (id_doc,) = [i for (c, i), d in p.docs.items() if c == "camiones" and d.get("uid") == "7"]
    p.docs[("camiones", id_doc)]["estado"] = "No llegó"
    pendientes = agenda.no_llegaron(p)
    assert len(pendientes) == 1  # el cargado de antes no se avisa
    n, fila = pendientes[0]
    assert agenda.reservar_aviso(p, n, fila, AHORA)
    agenda.marcar_avisado(p, n, fila, AHORA)
    assert p.docs[("camiones", id_doc)]["aviso"] and agenda.no_llegaron(p) == []


def test_los_pendientes_se_abren_y_se_cierran_con_el_acordado_del_mismo_hilo():
    p = PanelFalso()
    r = resultado(falta=("fecha_hora",), movimiento="despacho")
    r.update(cliente="EBCO", n_cotizacion="28870", resumen="El cliente aprueba y pide fecha.")
    p.abrir_pendiente(leer(correo_crudo()), Decision("pendiente", r), 5, ["c:28870", "h:x"])
    d = p.docs[("pendientes", "pend-5")]
    assert (d["estado"], d["tipo"], d["cotizacion"], d["falta"]) == ("abierto", "Despacho", "28870", ["fecha_hora"])
    assert p.cerrar_pendientes(["c:28870"], 9) == 1
    assert p.docs[("pendientes", "pend-5")]["estado"] == "cerrado" and "UID 9" in p.docs[("pendientes", "pend-5")]["cierre"]
    assert p.cerrar_pendientes(["c:999"], 10) == 0


def test_valores_de_firestore_ida_y_vuelta():
    for v in [None, True, 3, 2.5, "hola", [1, "a"], {"t": "01-12 10:00", "quien": "agente", "texto": "x"}]:
        assert panel.de_valor(panel.a_valor(v)) == v


def test_el_clasificador_escribe_en_el_panel_si_esta_activo(cfg, monkeypatch):
    from clasificador import principal
    from tests.test_clasificador import BuzonFalso, ModeloFalso
    p = PanelFalso()
    cfg.panel = True
    monkeypatch.setattr(principal, "_panel", lambda: p)
    r = resultado("despacho_acordado", falta=())
    r.update(fecha_movimiento="vie 07-11-2026 08:00")
    principal.procesar(cfg, BuzonFalso([correo_crudo()]), ModeloFalso(r), None, [].append)
    assert len(p.camiones_lista()) == 1 and [k for k in p.docs if k[0] == "correos"]
    pend = resultado(falta=("fecha_hora",), movimiento="despacho")
    principal.procesar(cfg, BuzonFalso([correo_crudo()]), ModeloFalso(pend), None, [].append)
    assert [d["estado"] for (c, _), d in p.docs.items() if c == "pendientes"] == ["abierto"]
