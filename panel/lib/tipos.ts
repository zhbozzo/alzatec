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
  origen: string; // correo, pizarra, correo+pizarra, manual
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

export type Rol = "bodega" | "despachos" | "devoluciones" | "gerencia" | "admin";
export type Usuario = { nombre: string; correo: string; rol: Rol; super?: boolean };
/** Comercial (vendedor de la pizarra de Pato). El clasificador lo reconoce en los correos por su correo. */
export type Comercial = { codigo: string; nombre: string; correo: string };

export const ROLES: Record<Rol, { nombre: string; quien: string; tipo: Tipo | "Todos"; inicio: string; edita: Tipo[] }> = {
  bodega: { nombre: "Bodega", quien: "Pato", tipo: "Despacho", inicio: "/pizarra", edita: ["Despacho", "Devolución"] },
  despachos: { nombre: "Despachos", quien: "Andrea", tipo: "Despacho", inicio: "/pendientes", edita: ["Despacho"] },
  devoluciones: { nombre: "Devoluciones", quien: "Javier", tipo: "Devolución", inicio: "/pendientes", edita: ["Devolución"] },
  gerencia: { nombre: "Gerencia", quien: "Gerencia", tipo: "Todos", inicio: "/reportes", edita: [] },
  admin: { nombre: "Administración", quien: "Lorenzo", tipo: "Todos", inicio: "/pizarra", edita: ["Despacho", "Devolución"] },
};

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
