export type Tipo = "Despacho" | "Devolución";
export type Estado = "Agendado" | "Llegó" | "No llegó" | "Reagendado" | "Anulado" | "Revisar";
export const ESTADOS: Estado[] = ["Agendado", "Llegó", "No llegó", "Revisar", "Reagendado", "Anulado"];
export const FAMILIAS: Record<string, string> = { M: "Multi", E: "Euro", A: "Alzap" };

export type Nota = { t: string; quien: string; texto: string };

export type Camion = {
  id: string;
  fecha: string; // AAAA-MM-DD ("" si no se entendió)
  hora: string; // HH:MM ("" = sin hora)
  horaTexto: string; // como vino ("AM", "sobrecupo"…)
  bloques: number; // medias horas de rampa
  tipo: Tipo;
  cliente: string;
  obra: string;
  cotizacion: string;
  oc: string; // OC, EEPP, saldo…
  vendedor: string; // código de la pizarra (MJD, PG, MR…)
  familia: string; // M, E o A
  toneladas: number | null;
  camion: string;
  estado: Estado;
  nota: string;
  resumen: string;
  correo: string;
  uid: string;
  hilo: string;
  origen: string; // correo, pizarra, correo+pizarra, manual, comercial
  creadoPor?: string; // correo de quien lo agregó en el panel
  validado?: boolean; // lo anotado por un comercial: true cuando quien agenda lo valida (o el comercial no necesita validación)
  aviso?: string; // lo anota el clasificador al avisar "No llegó"
  historial: Nota[];
};

export type Pendiente = {
  id: string;
  uid: string;
  fecha: string;
  tipo: Tipo;
  cliente: string;
  obra: string;
  cotizacion: string;
  falta: string[];
  resumen: string;
  asunto: string;
  remitente: string;
  fechaPropuesta: string;
  estado: "abierto" | "cerrado";
  cierre: string;
};

export type Correo = { fecha: string; de: string; para: string; cc: string; asunto: string; adjuntos: string; texto: string };

/** Quién entra al panel (colección "usuarios", id = correo). Los permisos y "super" los marcan los superadministradores
 *  en Equipo; "cargo" es solo una etiqueta (Bodega, Despachos…). La huella de la clave nunca sale del servidor. */
export type Usuario = { nombre: string; correo: string; cargo: string; permisos: string[]; super: boolean; tieneClave?: boolean };
/** Alguien que pidió entrar con un correo que nadie había autorizado. */
export type Solicitud = { correo: string; nombre: string; mensaje: string; fecha: string };
/** Comercial (vendedor de la pizarra de bodega). El clasificador lo reconoce en los correos por su correo. */
export type Comercial = { codigo: string; nombre: string; correo: string };


export const FALTA: Record<string, string> = {
  fecha_hora: "Falta fecha",
  confirmacion: "Falta confirmar",
  orden_compra: "Falta OC",
  condicion_comercial: "Condición comercial",
  stock: "Falta stock",
  cotizacion_final: "Falta cotización final",
  cambio_o_anulacion: "Cambio o anulación",
  otro: "Otro",
};
