"""Orquestación: procesar la casilla y enviar el resumen diario."""

import json
import re
import sys
import time
from email import message_from_bytes, policy

from . import agenda, memoria, modelos, panel
from .buzon import CLASIFICADO, DUPLICADO, NO_APLICA, RESUMIDO
from .modelos import ErrorServicio
from .correo import Correo, leer
from .envio import ETIQUETAS, armar_aviso, armar_correccion, armar_reagendamiento, armar_reenvio
from .reglas import Decision, VACIO, decidir

# US$ por millón de tokens: entrada, entrada en caché, salida
PRECIOS = {
    "gpt-6.1-sol": (2.0, 0.10, 10.0),
    "gpt-6.2-sol": (2.0, 0.10, 10.0),  # mismo precio que 6.1 según las fuentes del 24-nov-2026 (verificar en OpenAI)
    "claude-sonnet-5-5": (2.0, 0.20, 10.0),
    "claude-haiku-5-5": (0.10, 0.01, 0.50),
}


def costo(uso):
    p = PRECIOS.get(uso.modelo)
    if not p:
        return None
    sin_cache = max(uso.entrada - uso.entrada_cache, 0)
    return (sin_cache * p[0] + uso.entrada_cache * p[1] + uso.salida * p[2]) / 1e6


def registrar(**datos):
    """Una línea JSON por evento (Cloud Logging la indexa; "severity" marca los errores)."""
    if datos.get("evento") in ("error", "alerta"):
        datos.setdefault("severity", "ERROR")
    print(json.dumps(datos, ensure_ascii=False), flush=True)


def _correo_ilegible(crudo):
    return Correo(message_id="", asunto="(no se pudo leer el correo)", remitente="", remitente_correo="",
                  para="", cc="", fecha="", texto_nuevo="", texto_citado="", crudo=crudo, ilegible=True)


def _explicacion(resultado):
    """Lo que dijo el modelo, para poder revisar después por qué clasificó así."""
    campos = ("movimiento", "fecha_movimiento", "cliente", "obra", "falta", "resumen", "motivo")
    return {c: (resultado.get(c)[:300] if isinstance(resultado.get(c), str) else resultado.get(c)) for c in campos}


def _historial(buzon, correo, uid=None):
    """Lo que ya se reenvió en el hilo de este correo. Si la memoria falla, se sigue sin ella."""
    try:
        return memoria.anteriores(buzon.historial(memoria.claves_buscar(correo)), correo, uid)
    except Exception as e:
        registrar(evento="memoria_fallida", severity="WARNING", accion="leer", error=f"{type(e).__name__}: {e}")
        return []


def _recordar(buzon, correo, decision, uid):
    try:
        buzon.registrar_decision(memoria.claves_guardar(correo), memoria.entrada(correo, decision, uid))
    except Exception as e:
        registrar(evento="memoria_fallida", severity="WARNING", accion="guardar", error=f"{type(e).__name__}: {e}")


def simular(cfg, buzon, principal, desde=None, hasta=None):
    """Clasifica de nuevo, en orden de llegada y con memoria, los correos del rango. No reenvía, no marca y
    no escribe en la memoria real: sirve para probar cambios antes de subirlos."""
    local = memoria.MemoriaLocal()
    for uid in buzon.todos_desde(desde, hasta):
        try:
            correo = leer(buzon.leer(uid), cfg.max_imagenes)
        except Exception:
            continue
        if correo.remitente_correo == cfg.usuario.lower() or es_rebote_de_reenvio(cfg, correo):
            continue
        correo.historial = local.historial(memoria.claves_buscar(correo))
        decision = decidir(correo, principal)
        if cfg.destino(decision.categoria):
            local.registrar_decision(memoria.claves_guardar(correo), memoria.entrada(correo, decision, uid))
        registrar(evento="simulacion", uid=uid, asunto=correo.asunto[:200], remitente=correo.remitente_correo,
                  categoria=decision.categoria, fuente=decision.fuente, nota=decision.nota[:300],
                  historial=len(correo.historial), repite=decision.resultado.get("repite"),
                  confianza=decision.resultado.get("confianza"), **_explicacion(decision.resultado))


def precargar(cfg, buzon, decisiones):
    """Carga en la memoria decisiones ya revisadas (uid, categoria, movimiento, fecha_movimiento, resumen)."""
    from .reglas import Decision as D
    for d in decisiones:
        correo = leer(buzon.leer(int(d["uid"])), cfg.max_imagenes)
        decision = D(d["categoria"], {k: d.get(k, "") for k in ("movimiento", "fecha_movimiento", "n_cotizacion", "resumen")})
        buzon.registrar_decision(memoria.claves_guardar(correo), memoria.entrada(correo, decision, int(d["uid"])))
    registrar(evento="precarga", decisiones=len(decisiones))


def explicar(cfg, buzon, principal, texto="", uids=None, maximo=5):
    """Vuelve a clasificar los correos indicados (por UID, o los últimos cuyo asunto contiene `texto`)
    y registra el detalle.

    No reenvía ni marca nada: sirve para revisar a distancia por qué un correo quedó como quedó y para
    la prueba de regresión.
    """
    uids = uids or buzon.buscar_asunto(texto)[-maximo:]
    for uid in uids:
        correo = leer(buzon.leer(uid), cfg.max_imagenes)
        correo.historial = _historial(buzon, correo, uid)
        decision = decidir(correo, principal)
        registrar(evento="explicacion", uid=uid, asunto=correo.asunto[:200], remitente=correo.remitente_correo,
                  fecha=correo.fecha, categoria=decision.categoria, revisar=decision.revisar, nota=decision.nota[:300],
                  confianza=decision.resultado.get("confianza"), **_explicacion(decision.resultado),
                  texto=correo.texto_nuevo[:1500], citado=correo.texto_citado[:800],
                  adjuntos=correo.adjuntos[:10], imagenes=len(correo.imagenes))
    return len(uids)


AVISO_REBOTE = "aviso_reenvio_rebotado"  # los tipos "aviso_" no esperan un "resuelto"


def es_rebote_de_reenvio(cfg, correo):
    """El servidor devolvió un reenvío del propio clasificador (no llegó a su casilla)."""
    if not correo.remitente_correo.startswith(("mailer-daemon@", "postmaster@")):
        return False
    texto = f"{correo.asunto}\n{correo.texto_nuevo}\n{correo.texto_citado}".lower()
    return any(d.lower() in texto for d in cfg.destinos.values())


def corregir(cfg, buzon, principal, enviar, uid, ahora, antes, nota=""):
    """Corrige un correo mal clasificado, después de revisarlo.

    Lo reenvía a la casilla correcta con [CORREGIDO] y, si antes se reenvió a otra casilla, manda ahí
    un aviso para ignorar ese reenvío.
    """
    if ahora not in ETIQUETAS or antes not in ETIQUETAS or ahora == antes:
        raise ValueError(f"Corrección no válida: {antes} -> {ahora}")
    correo = leer(buzon.leer(uid), cfg.max_imagenes)
    base = decidir(correo, principal).resultado  # fecha, resumen y datos para el reenvío
    resultado = dict(base, categoria=ahora, falta=base.get("falta", []) if ahora == "pendiente" else [])
    decision = Decision(ahora, resultado, fuente="correccion",
                        nota=f"se había clasificado como {ETIQUETAS[antes]}. {nota}".strip())
    destino, destino_antes = cfg.destino(ahora), cfg.destino(antes)
    if destino:
        enviar(armar_reenvio(cfg, correo, decision, destino))
    if destino_antes:
        enviar(armar_correccion(cfg, correo, antes, ahora, destino, nota))
    buzon.marcar(uid, CLASIFICADO, *([NO_APLICA] if ahora == "no_aplica" else []))
    if ahora != "no_aplica":
        buzon.desmarcar(uid, NO_APLICA)
        _recordar(buzon, correo, decision, uid)
    if cfg.agenda_id:
        try:
            if antes in agenda.TIPOS and antes != ahora:  # salió de acordado o cambió despacho <-> devolución
                agenda.anular_uid(_planilla(cfg), uid, f"corregido: ahora es {ETIQUETAS[ahora]}", agenda.TIPOS[antes])
            if ahora in agenda.TIPOS:
                if agenda.registrar_acordado(_planilla(cfg), correo, decision, uid, _claves_agenda(correo)) != "agenda_diaria":
                    agenda.guardar_correos(_planilla(cfg), [(correo, uid)])
        except Exception as e:
            _agenda_fallida(cfg, buzon, enviar, e, "corregir")
    if cfg.panel:
        try:
            if antes in agenda.TIPOS and antes != ahora:
                agenda.anular_uid(_panel(), uid, f"corregido: ahora es {ETIQUETAS[ahora]}", agenda.TIPOS[antes])
            if ahora in agenda.TIPOS:
                if agenda.registrar_acordado(_panel(), correo, decision, uid, _claves_agenda(correo)) != "agenda_diaria":
                    agenda.guardar_correos(_panel(), [(correo, uid)])
        except Exception as e:
            _panel_fallido(cfg, buzon, enviar, e, "corregir")
    registrar(evento="correccion", uid=uid, asunto=correo.asunto[:200], antes=antes, ahora=ahora,
              destino=destino, aviso_a=destino_antes, nota=nota[:300])


TRASPASO = ("Ya se había reenviado a retirosconfirmados@. Desde el 19-oct las devoluciones acordadas "
            "llegan a esta casilla.")


def traspasar(cfg, buzon, principal, enviar, uids, nota=TRASPASO):
    """Reenvía a la casilla actual de recepciones acordadas las que ya se habían reenviado a la anterior
    (cambio de casilla). Usa los datos que guardó la memoria en ese reenvío; si no están, vuelve a
    resumir el correo. No cambia marcas ni memoria."""
    destino = cfg.destino("recepcion_acordada")
    for uid in uids:
        correo = leer(buzon.leer(uid), cfg.max_imagenes)
        previo = next((h for h in buzon.historial(memoria.claves_guardar(correo), maximo=50)
                       if h.get("uid") == uid and h.get("categoria") == "recepcion_acordada"), None)
        if previo:
            resultado = dict(VACIO, categoria="recepcion_acordada", movimiento="recepcion",
                             **{k: previo.get(k, "") for k in ("fecha_movimiento", "n_cotizacion", "resumen")})
        else:
            resultado = dict(decidir(correo, principal).resultado, categoria="recepcion_acordada", falta=[])
        enviar(armar_reenvio(cfg, correo, Decision("recepcion_acordada", resultado, fuente="traspaso", nota=nota),
                             destino))
        registrar(evento="traspaso", uid=uid, asunto=correo.asunto[:200], destino=destino, memoria=bool(previo),
                  fecha_movimiento=resultado.get("fecha_movimiento"))


def exportar(cfg, buzon, desde=None, hasta=None):
    """Registra el texto de los correos (desde la fecha de inicio, o del rango dado en formato IMAP:
    19-Oct-2026), para revisar a distancia la clasificación. No llama al modelo ni marca nada.
    """
    uids = buzon.todos_desde(desde, hasta)
    for uid in uids:
        try:
            correo = leer(buzon.leer(uid), cfg.max_imagenes)
        except Exception as e:
            registrar(evento="export", uid=uid, error=f"{type(e).__name__}: {e}")
            continue
        registrar(evento="export", uid=uid, message_id=correo.message_id, fecha=correo.fecha,
                  remitente=correo.remitente, para=correo.para[:300], cc=correo.cc[:300], asunto=correo.asunto[:200],
                  marcas=[m for m in buzon.marcas(uid) if not m.startswith("\\")],
                  texto=correo.texto_nuevo[:4000], citado=correo.texto_citado[:2500],
                  adjuntos=correo.adjuntos[:10], imagenes=len(correo.imagenes))
    return len(uids)


def procesar(cfg, buzon, principal, verificador, enviar):
    """Procesa los correos nuevos de agente@. Devuelve cuántos procesó."""
    todos = buzon.pendientes()
    uids = todos[: cfg.max_por_corrida]
    vistos = set()
    rebotes = []
    t0 = time.time()
    hechos = 0
    for uid in uids:
        if time.time() - t0 > cfg.max_segundos:
            registrar(evento="corte_por_tiempo", procesados=hechos, pendientes=len(uids) - hechos)
            break
        if not buzon.tomar(uid, int(time.time() // 60)):
            continue
        hechos += 1
        crudo = buzon.leer(uid)
        try:
            correo = leer(crudo, cfg.max_imagenes)
        except Exception:
            correo = _correo_ilegible(crudo)

        mid = correo.message_id
        if mid and (mid in vistos or buzon.ya_procesado(mid)):
            buzon.marcar(uid, CLASIFICADO, DUPLICADO)
            registrar(evento="duplicado", uid=uid, message_id=mid)
            continue
        vistos.add(mid)

        if correo.remitente_correo == cfg.usuario.lower():
            buzon.marcar(uid, CLASIFICADO)  # nunca reprocesar lo que envía el propio agente
            continue

        if es_rebote_de_reenvio(cfg, correo):
            buzon.marcar(uid, CLASIFICADO, RESUMIDO)  # no va al resumen diario: se avisa aparte
            rebotes.append(f"{correo.fecha}: {' '.join(correo.texto_nuevo.split())[:400]}")
            registrar(evento="rebote_reenvio", severity="WARNING", uid=uid, asunto=correo.asunto[:200],
                      texto=correo.texto_nuevo[:500])
            continue

        inicio = time.time()
        if correo.ilegible:
            decision = Decision("pendiente", dict(VACIO), revisar=True, fuente="error",
                                nota="No se pudo leer el formato del correo. Revisar a mano.")
        else:
            correo.historial = _historial(buzon, correo, uid)
            try:
                decision = decidir(correo, principal, verificador)
            except ErrorServicio:
                buzon.soltar(uid)  # el servicio no está disponible: el correo espera en agente@
                raise
            except Exception as e:  # cualquier error inesperado con este correo: a pendientes, nunca se pierde
                decision = Decision("pendiente", dict(VACIO), revisar=True, fuente="error",
                                    nota=f"Error interno del clasificador ({type(e).__name__}: {e}). Revisar a mano.")

        destino = cfg.destino(decision.categoria)
        if destino:
            try:
                enviar(armar_reenvio(cfg, correo, decision, destino))
            except Exception:
                buzon.soltar(uid)  # si falla el envío, no se marca y se reintenta en la próxima corrida
                raise
        buzon.marcar(uid, CLASIFICADO, *([NO_APLICA] if decision.categoria == "no_aplica" else []))
        if destino:
            _recordar(buzon, correo, decision, uid)
            _a_la_agenda(cfg, buzon, enviar, correo, decision, uid)
            _al_panel(cfg, buzon, enviar, correo, decision, uid)

        costos = [costo(u) for u in decision.usos]
        registrar(
            evento="clasificado", uid=uid, message_id=mid, fecha=correo.fecha,
            remitente=correo.remitente_correo, asunto=correo.asunto[:200],
            categoria=decision.categoria, revisar=decision.revisar, fuente=decision.fuente,
            nota=decision.nota[:300], confianza=decision.resultado.get("confianza"),
            n_cotizacion=decision.resultado.get("n_cotizacion"), destino=destino,
            historial=len(correo.historial), repite=decision.resultado.get("repite"),
            **_explicacion(decision.resultado),
            modelos=[u.modelo for u in decision.usos],
            tokens=[[u.entrada, u.entrada_cache, u.salida] for u in decision.usos],
            costo_usd=round(sum(c for c in costos if c), 5),
            segundos=round(time.time() - inicio, 1),
        )
    registrar(evento="corrida", procesados=hechos, en_espera=len(todos) - hechos)
    _reagendamientos(cfg, buzon, enviar)
    if rebotes:
        avisar(cfg, buzon, enviar, AVISO_REBOTE, f"{len(rebotes)} reenvíos fueron devueltos por el servidor",
               "Esos correos NO llegaron a su casilla. Avisar al mantenedor para revisar el motivo y volver a "
               "enviarlos (siguen en agente@).", "\n\n".join(rebotes[:5]), "procesar",
               pie="Este aviso no se repite por 3 horas.")
    return hechos


_planillas = {}


def _planilla(cfg):
    if cfg.agenda_id not in _planillas:
        _planillas[cfg.agenda_id] = agenda.Planilla(cfg.agenda_id)
    return _planillas[cfg.agenda_id]


def _panel():
    if "panel" not in _planillas:
        _planillas["panel"] = panel.PanelFirestore()
    return _planillas["panel"]


def _panel_fallido(cfg, buzon, enviar, e, accion):
    registrar(evento="panel_fallido", severity="WARNING", accion=accion, error=f"{type(e).__name__}: {e}")
    try:
        avisar(cfg, buzon, enviar, "panel", "No se pudo escribir en el panel de agenda",
               "Revisar que la cuenta clasificador@alzatec.iam.gserviceaccount.com tenga el rol Cloud Datastore User "
               "en el proyecto alzatec. Los correos se siguen reenviando y la planilla sigue igual.",
               f"{type(e).__name__}: {e}", accion, pie="Este aviso no se repite por 3 horas.")
    except Exception:
        pass


def _al_panel(cfg, buzon, enviar, correo, decision, uid):
    """Lo mismo que la planilla, en la base del panel; además abre y cierra los pendientes por confirmar."""
    if not cfg.panel:
        return
    try:
        p, claves = _panel(), _claves_agenda(correo)
        if decision.categoria in agenda.TIPOS:
            resultado = agenda.registrar_acordado(p, correo, decision, uid, claves)
            if resultado != "agenda_diaria":
                agenda.guardar_correos(p, [(correo, uid)])
            cerrados = p.cerrar_pendientes(claves, uid)
            registrar(evento="panel", uid=uid, accion=resultado, pendientes_cerrados=cerrados)
        elif decision.categoria == "pendiente":
            p.abrir_pendiente(correo, decision, uid, claves)
            agenda.guardar_correos(p, [(correo, uid)])  # para "Ver correo" en Pendientes
            n = agenda.marcar_cambio(p, correo, decision, uid, claves) if "cambio_o_anulacion" in (decision.resultado.get("falta") or []) else 0
            registrar(evento="panel", uid=uid, accion="pendiente", filas_revisar=n)
    except Exception as e:
        _panel_fallido(cfg, buzon, enviar, e, "agregar")


def _claves_agenda(correo):
    return sorted(set(memoria.claves_guardar(correo)) | set(memoria.claves_buscar(correo)))


def _agenda_fallida(cfg, buzon, enviar, e, accion):
    """La agenda nunca frena la clasificación: si falla, se registra y se avisa (como máximo cada 3 horas)."""
    registrar(evento="agenda_fallida", severity="WARNING", accion=accion, error=f"{type(e).__name__}: {e}")
    try:
        avisar(cfg, buzon, enviar, "agenda", "No se pudo escribir en la agenda de camiones",
               "Revisar que la planilla siga compartida como Editor con clasificador@alzatec.iam.gserviceaccount.com "
               "y que no le hayan cambiado el nombre a la hoja Agenda. Los correos se siguen reenviando igual.",
               f"{type(e).__name__}: {e}", accion, pie="Este aviso no se repite por 3 horas.")
    except Exception:
        pass


def _a_la_agenda(cfg, buzon, enviar, correo, decision, uid):
    if not cfg.agenda_id:
        return
    try:
        if decision.categoria in agenda.TIPOS:
            resultado = agenda.registrar_acordado(_planilla(cfg), correo, decision, uid, _claves_agenda(correo))
            if resultado != "agenda_diaria":
                agenda.guardar_correos(_planilla(cfg), [(correo, uid)])  # para el enlace "Ver correo"
            registrar(evento="agenda", uid=uid, accion=resultado)
        elif decision.categoria == "pendiente" and "cambio_o_anulacion" in (decision.resultado.get("falta") or []):
            n = agenda.marcar_cambio(_planilla(cfg), correo, decision, uid, _claves_agenda(correo))
            registrar(evento="agenda", uid=uid, accion="revisar", filas=n)
    except Exception as e:
        _agenda_fallida(cfg, buzon, enviar, e, "agregar")


def cargar_agenda(cfg, buzon, uids, desde_cero=False):
    """Carga en la agenda acordados que ya se habían reenviado, con los datos que guardó la memoria en ese
    reenvío (sin volver a llamar al modelo). Con desde_cero borra antes las filas, solo si bodega no ha
    marcado nada todavía."""
    planilla = _planilla(cfg)
    if desde_cero:
        if agenda.tocada_por_bodega(planilla.leer()):
            registrar(evento="agenda", accion="no_vaciada", motivo="bodega ya marcó filas")
            return
        planilla.vaciar()
    for uid in uids:
        correo = leer(buzon.leer(uid), cfg.max_imagenes)
        previo = next((h for h in buzon.historial(memoria.claves_guardar(correo), maximo=50)
                       if h.get("uid") == uid and h.get("categoria") in agenda.TIPOS), None)
        if not previo:
            registrar(evento="agenda", uid=uid, accion="sin_memoria")
            continue
        resultado = dict(VACIO, categoria=previo["categoria"], **{k: previo.get(k, "") for k in (
            "movimiento", "fecha_movimiento", "n_cotizacion", "resumen", "cliente", "obra")})
        accion = agenda.registrar_acordado(planilla, correo, Decision(previo["categoria"], resultado), uid,
                                           _claves_agenda(correo))
        if accion != "agenda_diaria":
            agenda.guardar_correos(planilla, [(correo, uid)])
        registrar(evento="agenda", uid=uid, accion=accion)


def correos_faltantes(cfg, buzon, lote=10):
    """Copia en la pestaña Correos los correos de la Agenda que todavía no están (para el enlace "Ver correo").
    Sin imágenes y de a poco: guardarlos todos juntos en memoria hacía que el job se quedara sin memoria."""
    planilla = _planilla(cfg)
    ya = planilla.uids_con_correo()
    uids = sorted({f[agenda.COL["UID"]] for f in planilla.leer() if f[agenda.COL["UID"]].isdigit()} - ya, key=int)
    filas, total = [], 0
    for u in uids:
        try:
            filas.append(agenda.fila_correo(leer(buzon.leer(int(u)), 0), int(u)))
        except Exception as e:
            registrar(evento="agenda", uid=u, accion="correo_no_leido", error=f"{type(e).__name__}: {e}")
        if len(filas) >= lote or (filas and u == uids[-1]):
            planilla.agregar_correos(filas)
            total, filas = total + len(filas), []
    if filas:
        planilla.agregar_correos(filas)
        total += len(filas)
    registrar(evento="agenda", accion="correos_guardados", cantidad=total)


def correos_al_panel(buzon, uids, lote=10):
    """Copia en el panel (colección correos) los correos de estos UID, para "Ver correo". De a poco, sin imágenes."""
    p, filas, total = _panel(), [], 0
    for u in uids:
        try:
            filas.append(agenda.fila_correo(leer(buzon.leer(int(u)), 0), int(u)))
        except Exception as e:
            registrar(evento="panel", uid=u, accion="correo_no_leido", error=f"{type(e).__name__}: {e}")
        if len(filas) >= lote:
            p.agregar_correos(filas)
            total, filas = total + len(filas), []
    if filas:
        p.agregar_correos(filas)
        total += len(filas)
    registrar(evento="panel", accion="correos_guardados", cantidad=total)


def _reagendamientos(cfg, buzon, enviar):
    """Lo que bodega marcó "No llegó" en la agenda (o en el panel) vuelve a pendientes con [REAGENDAMIENTO]."""
    if cfg.agenda_id:
        _reagendar(cfg, buzon, enviar, lambda: _planilla(cfg), _agenda_fallida, "planilla")
    if cfg.panel:
        _reagendar(cfg, buzon, enviar, _panel, _panel_fallido, "panel")


def _reagendar(cfg, buzon, enviar, abrir, fallido, donde):
    try:
        planilla = abrir()
        for n, fila in agenda.no_llegaron(planilla):
            if not agenda.reservar_aviso(planilla, n, fila):
                continue
            crudo, asunto = None, fila[agenda.COL["Correo"]].split(" · ")[0]
            try:
                crudo = buzon.leer(int(fila[agenda.COL["UID"]]))
            except Exception:
                pass
            try:
                enviar(armar_reagendamiento(cfg, fila[agenda.COL["Tipo"]], asunto, agenda.texto_aviso(fila), crudo))
            except Exception:
                agenda.soltar_aviso(planilla, n, fila)
                raise
            agenda.marcar_avisado(planilla, n, fila)
            registrar(evento="reagendamiento", donde=donde, fila=n, uid=fila[agenda.COL["UID"]], tipo=fila[agenda.COL["Tipo"]])
    except Exception as e:
        fallido(cfg, buzon, enviar, e, "reagendar")


def resumen_diario(cfg, buzon, enviar):
    """Manda la lista de lo descartado como "no aplica" desde el último resumen."""
    uids = buzon.descartados_sin_resumir()
    if not uids:
        return 0
    lineas = []
    for uid in uids:
        h = message_from_bytes(buzon.encabezados(uid), policy=policy.default)
        lineas.append(f"- {h.get('Date', '')} | {h.get('From', '')} | {h.get('Subject', '')}")
    texto = (
        f"Estos {len(uids)} correos se clasificaron como \"no aplica\" y NO se reenviaron.\n"
        "Si alguno era un despacho o una devolución, avisar al mantenedor.\n\n" + "\n".join(lineas)
    )
    prefijo = "[SOMBRA] " if cfg.modo == "sombra" else ""
    enviar(armar_aviso(cfg, cfg.resumen_a, f"{prefijo}Resumen diario: {len(uids)} correos descartados", texto))
    for uid in uids:
        buzon.marcar(uid, RESUMIDO)
    registrar(evento="resumen", correos=len(uids))
    return len(uids)


def _destinatarios(cfg):
    return ", ".join(cfg.alertas_a)


PIE_ALERTA = ("Los correos NO se pierden: quedan en agente@ y se procesan apenas se arregle. "
              "Este aviso no se repite por 3 horas; cuando se resuelva llega un correo de confirmación.")


def avisar(cfg, buzon, enviar, tipo, titulo, que_hacer, detalle, accion, pie=PIE_ALERTA):
    """Manda una alerta con qué pasó y qué hacer. El mismo problema se avisa como máximo cada 3 horas."""
    ahora = time.time()
    try:
        if buzon.alerta_reciente(tipo, ahora):
            registrar(evento="alerta_omitida", tipo=tipo)
            return
    except Exception:
        # Sin acceso al registro de alertas no se puede llevar la cuenta: para no mandar un correo
        # cada 3 minutos, se avisa solo en la primera corrida de cada hora (la alerta de Google Cloud
        # avisa de inmediato igual).
        if (ahora // 60) % 60 >= 3:
            registrar(evento="alerta_omitida", tipo=tipo, motivo="sin registro de alertas")
            return
    texto = (
        f"Qué pasó: {titulo}.\n\n"
        f"Qué hacer: {que_hacer}\n\n"
        f"{pie}\n\n"
        f"Detalle técnico ({accion}): {detalle}"
    )
    enviar(armar_aviso(cfg, _destinatarios(cfg), f"[ALERTA] Clasificador de correos: {titulo}", texto))
    registrar(evento="alerta", tipo=tipo, titulo=titulo)
    try:
        buzon.registrar_alerta(tipo, ahora)
    except Exception:
        pass


def avisar_si_se_resolvio(cfg, buzon, enviar):
    abiertas = [t for t in buzon.alertas_abiertas() if not t.startswith("aviso_")]
    if not abiertas:
        return
    enviar(armar_aviso(cfg, _destinatarios(cfg), "[RESUELTO] Clasificador de correos funcionando de nuevo",
                       "El clasificador volvió a funcionar y está procesando los correos que quedaron esperando.\n\n"
                       f"Problemas resueltos: {', '.join(abiertas)}"))
    buzon.cerrar_alertas(abiertas)
    registrar(evento="resuelto", tipos=abiertas)


def main(argv=None):
    from .buzon import Buzon
    from .config import Config
    from .envio import EnviadorSMTP

    argv = argv if argv is not None else sys.argv[1:]
    accion = argv[0] if argv else "procesar"
    cfg = Config.desde_entorno()
    buzon = Buzon(cfg)
    enviar = EnviadorSMTP(cfg)
    try:
        try:
            buzon.conectar()
        except Exception as e:
            raise ErrorServicio(
                "correo_imap", "No se pudo entrar a la casilla agente@",
                "Revisar si cambió la contraseña de agente@ y, si cambió, actualizar el secreto 'agente-pw' en "
                "Google Cloud. Si la contraseña está bien, puede ser una caída del hosting (HostingPlus).",
                f"{type(e).__name__}: {e}") from e
        if accion == "procesar":
            principal = modelos.crear(cfg.modelo, cfg.esfuerzo)
            verificador = modelos.crear(cfg.verificador, cfg.esfuerzo)
            procesar(cfg, buzon, principal, verificador, enviar)
        elif accion == "resumen":
            resumen_diario(cfg, buzon, enviar)
        elif accion == "estado":  # solo informa, no toca ningún correo
            registrar(evento="estado", desde=cfg.desde, **buzon.estado())
            return
        elif accion == "agenda_cargar":  # agenda_cargar [desde_cero] UID UID...: acordados ya reenviados, en orden
            cargar_agenda(cfg, buzon, [int(a) for a in argv[1:] if a.isdigit()], desde_cero="desde_cero" in argv[1:])
            return
        elif accion == "agenda_marcar":  # agenda_marcar,UID,AAAA-MM-DD,Estado,motivo: arreglar una fila a mano
            n = agenda.marcar_a_mano(_planilla(cfg), argv[1], argv[2], argv[3], "corregido: " + ",".join(argv[4:]))
            registrar(evento="agenda", uid=argv[1], accion="marcada_a_mano", fecha=argv[2], estado=argv[3], filas=n)
            return
        elif accion == "agenda_correos":  # copia en la pestaña Correos los correos de la Agenda que falten
            correos_faltantes(cfg, buzon)
            return
        elif accion == "panel_correos":  # panel_correos,UID,UID,…: copia esos correos en el panel ("Ver correo")
            correos_al_panel(buzon, [u for u in argv[1:] if u.strip().isdigit()])
            return
        elif accion == "agenda_ver":  # solo lectura: hojas, filas por estado, últimas filas y vistas
            registrar(evento="agenda_ver", **agenda.ver(_planilla(cfg)))
            return
        elif accion == "agenda_vistas":  # "Ver correo" junto a Nota de bodega, enlaces y vistas filtradas por semana
            registrar(evento="agenda_vistas", **agenda.vistas_filtradas(_planilla(cfg)))
            return
        elif accion == "agenda_preparar":  # títulos, lista de estados, colores y hojas Hoy / Próximos 7 días
            agenda.preparar(_planilla(cfg))
            registrar(evento="agenda_preparada", id=cfg.agenda_id)
            return
        elif accion == "buscar":  # buscar DESDE termino...: en todas las carpetas, solo lectura
            registrar(evento="busqueda", desde=argv[1], terminos=argv[2:],
                      carpetas=buzon.buscar_en_carpetas(argv[1], argv[2:]))
            return
        elif accion == "marcas":  # mantención: marcas +Resumido -Clasificado 120 121 ...
            cambios = [a for a in argv[1:] if a[:1] in "+-"]
            uids = [int(a) for a in argv[1:] if a.isdigit()]
            buzon.cambiar_marcas(cambios, uids)
            registrar(evento="marcas", cambios=cambios, uids=uids)
            return
        elif accion == "exportar":  # exportar [desde] [hasta]: registra el texto, sin llamar al modelo ni marcar
            exportar(cfg, buzon, *(argv[1:3]))
            return
        elif accion == "explicar":  # explicar UID UID... | explicar TEXTO DEL ASUNTO (sin reenviar ni marcar)
            principal = modelos.crear(cfg.modelo, cfg.esfuerzo)
            if argv[1:] and all(a.isdigit() for a in argv[1:]):
                explicar(cfg, buzon, principal, uids=[int(a) for a in argv[1:]])
            else:
                explicar(cfg, buzon, principal, " ".join(argv[1:]))
            return
        elif accion == "simular":  # simular [desde] [hasta]: reclasifica con memoria sin reenviar ni marcar
            simular(cfg, buzon, modelos.crear(cfg.modelo, cfg.esfuerzo), *(argv[1:3]))
            return
        elif accion == "precargar":  # precargar BASE64(JSON con decisiones revisadas)
            import base64
            precargar(cfg, buzon, json.loads(base64.b64decode("".join(argv[1:])).decode()))
            return
        elif accion == "traspasar":  # traspasar UID UID...: recepciones ya reenviadas, a la casilla actual
            traspasar(cfg, buzon, modelos.crear(cfg.modelo, cfg.esfuerzo), enviar,
                      [int(a) for a in argv[1:] if a.isdigit()])
            return
        elif accion == "corregir":  # corregir UID CATEGORIA_CORRECTA CATEGORIA_ANTERIOR [motivo]
            corregir(cfg, buzon, modelos.crear(cfg.modelo, cfg.esfuerzo), enviar,
                     int(argv[1]), argv[2], argv[3], ", ".join(argv[4:]))
            return
        else:
            raise SystemExit(f"Acción desconocida: {accion} (usar 'procesar', 'resumen' o 'estado')")
        try:
            avisar_si_se_resolvio(cfg, buzon, enviar)
        except Exception as e:  # el registro de alertas no debe frenar la clasificación
            registrar(evento="aviso_resuelto_fallido", severity="WARNING", error=f"{type(e).__name__}: {e}")
    except Exception as e:
        registrar(evento="error", accion=accion, error=f"{type(e).__name__}: {e}")
        if isinstance(e, ErrorServicio):
            tipo, titulo, que_hacer, detalle = e.tipo, e.titulo, e.que_hacer, e.detalle
        else:
            tipo, titulo = f"otro_{type(e).__name__}", "Error inesperado del clasificador"
            que_hacer = ("Revisar los registros en Google Cloud (Cloud Run → Jobs → clasificador → Registros) "
                         "o avisar al mantenedor.")
            detalle = f"{type(e).__name__}: {e}"
        try:
            avisar(cfg, buzon, enviar, tipo, titulo, que_hacer, detalle, accion)
        except Exception:
            pass  # si tampoco se puede enviar correo, avisa la alerta de Google Cloud
        raise
    finally:
        enviar.cerrar()
        buzon.cerrar()
