import type {
  Contact,
  Conversation,
  CrmData,
  Message,
  Opportunity,
  Priority,
  ConversationStatus,
  Channel,
  ContactOrigin,
} from '../types/models';

/**
 * Datos ficticios de demostración.
 *
 * Solo se cargan la PRIMERA vez que se abre la aplicación (ver storage.ts).
 * Todas las fechas se calculan hacia atrás desde "hoy", así la demostración
 * siempre se ve reciente sin importar cuándo la ejecutes.
 * Correos con dominios de ejemplo: no pertenece a ninguna persona real.
 */

function hoursAgo(now: Date, hours: number): string {
  const d = new Date(now.getTime() - hours * 60 * 60 * 1000);
  return d.toISOString();
}

function daysAgo(now: Date, days: number): string {
  return hoursAgo(now, days * 24);
}

interface ContactSeed {
  fullName: string;
  email: string;
  phone: string;
  company: string;
  origin: ContactOrigin;
  tags: string[];
  notes: string;
  createdDaysAgo: number;
}

const CONTACTS: ContactSeed[] = [
  { fullName: 'Mariana López Garza', email: 'mariana.lopez@ejemplo.com', phone: '55 2140 8831', company: 'Café Aroma Norte', origin: 'WhatsApp', tags: ['cliente frecuente'], notes: 'Compra insumos cada mes; prefiere mensajes por WhatsApp.', createdDaysAgo: 64 },
  { fullName: 'Diego Ramírez Soto', email: 'diego.ramirez@ejemplo.com', phone: '33 1876 2045', company: 'Taller Ramírez', origin: 'Instagram', tags: ['prospecto'], notes: 'Preguntó por precios para taller mecánico en Guadalajara.', createdDaysAgo: 58 },
  { fullName: 'Lucía Fernández Mora', email: 'lucia.fernandez@ejemplo-de-correo.mx', phone: '', company: 'Papelería La Esquina', origin: 'Correo electrónico', tags: ['empresa pequeña'], notes: 'Pidió cotización por correo. Responde en horario de oficina.', createdDaysAgo: 52 },
  { fullName: 'Andrés Castillo Vega', email: 'andres.castillo@ejemplo.com', phone: '81 2456 9902', company: 'Grupo Castillo', origin: 'Referido', tags: ['empresa mediana', 'vip'], notes: 'Referido por un cliente actual. Interesado en licencias para todo el equipo.', createdDaysAgo: 47 },
  { fullName: 'Valeria Torres Luna', email: 'valeria.torres@ejemplo.com', phone: '55 9032 1176', company: 'Botique Luna', origin: 'Facebook', tags: ['prospecto'], notes: 'Escribió por Facebook Messenger; negocio de ropa en línea.', createdDaysAgo: 41 },
  { fullName: 'Santiago Herrera Paz', email: 'santiago.herrera@ejemplo.com', phone: '222 614 7780', company: 'Herrera Logística', origin: 'Telegram', tags: ['empresa mediana'], notes: 'Usa Telegram para temas operativos urgentes.', createdDaysAgo: 36 },
  { fullName: 'Fernanda Morales Ruiz', email: 'fernanda.morales@ejemplo-de-correo.mx', phone: '', company: 'Clínica Sonríe', origin: 'Sitio web', tags: ['servicios'], notes: 'Llenó el formulario de contacto del sitio web.', createdDaysAgo: 30 },
  { fullName: 'Ricardo Navarro Gil', email: 'ricardo.navarro@ejemplo.com', phone: '618 204 5539', company: 'Navarro Alimentos', origin: 'WhatsApp', tags: ['cliente frecuente'], notes: 'Cliente desde hace meses; pide seguimiento de pedidos.', createdDaysAgo: 25 },
  { fullName: 'Carolina Peña Ordaz', email: 'carolina.pena@ejemplo.com', phone: '55 7810 4428', company: 'Estudio Peña', origin: 'Instagram', tags: ['prospecto', 'redes sociales'], notes: 'Studio de diseño; interesada en plan mensual de redes.', createdDaysAgo: 19 },
  { fullName: 'Héctor Vargas León', email: 'hector.vargas@ejemplo.com', phone: '664 300 9187', company: 'Vargas Distribuciones', origin: 'Correo electrónico', tags: ['empresa mediana'], notes: 'Evaluando migración de su sistema actual.', createdDaysAgo: 14 },
  { fullName: 'Daniela Ríos Campos', email: 'daniela.rios@ejemplo-de-correo.mx', phone: '', company: 'Editorial Ríos', origin: 'Referido', tags: ['empresa pequeña'], notes: 'Referida por Carolina Peña.', createdDaysAgo: 9 },
  { fullName: 'Emilio Serrano Bravo', email: 'emilio.serrano@ejemplo.com', phone: '55 3365 2091', company: 'Serrano Eventos', origin: 'WhatsApp', tags: ['prospecto'], notes: 'Organiza eventos; preguntó por un proyecto piloto.', createdDaysAgo: 4 },
];

interface MessageSeed { sender: 'contact' | 'agent'; body: string; hoursAgo: number }

interface ConversationSeed {
  contactIndex: number; // 0-based
  channel: Channel;
  status: ConversationStatus;
  priority: Priority;
  tags: string[];
  messages: MessageSeed[];
}

const CONVERSATIONS: ConversationSeed[] = [
  {
    contactIndex: 0, channel: 'WhatsApp', status: 'abierta', priority: 'alta', tags: ['pedido'],
    messages: [
      { sender: 'contact', body: 'Hola, buen día. Necesito confirmar el pedido de café de este mes, ¿sigue en $4,800?', hoursAgo: 6 },
      { sender: 'agent', body: 'Hola Mariana, sí, el pedido está confirmado y sale mañana a primera hora.', hoursAgo: 5 },
      { sender: 'contact', body: 'Perfecto, ¿me pueden mandar la factura cuando esté lista? Gracias.', hoursAgo: 2 },
    ],
  },
  {
    contactIndex: 1, channel: 'Instagram', status: 'pendiente', priority: 'media', tags: ['cotización'],
    messages: [
      { sender: 'contact', body: 'Hola, vi su publicación. ¿Cuánto cuesta un paquete de herramientas para taller?', hoursAgo: 30 },
      { sender: 'agent', body: 'Hola Diego, el paquete completo cuesta $12,500. ¿Quiere que le mande el detalle por correo?', hoursAgo: 28 },
      { sender: 'contact', body: 'Sí, por favor envíenmelo a diego.ramirez@ejemplo.com', hoursAgo: 5 },
    ],
  },
  {
    contactIndex: 2, channel: 'Correo electrónico', status: 'resuelta', priority: 'baja', tags: ['cotización'],
    messages: [
      { sender: 'contact', body: 'Buen día, solicito cotización de papelería para oficina (50 paquetes).', hoursAgo: 72 },
      { sender: 'agent', body: 'Buen día Lucía, le enviamos la cotización adjunta. Quedo atento a sus comentarios.', hoursAgo: 70 },
      { sender: 'contact', body: 'Recibida, gracias. La revisamos y le confirmamos esta semana.', hoursAgo: 50 },
      { sender: 'agent', body: 'Quedo al pendiente. Que tenga buen día.', hoursAgo: 49 },
    ],
  },
  {
    contactIndex: 3, channel: 'WhatsApp', status: 'abierta', priority: 'alta', tags: ['licencias'],
    messages: [
      { sender: 'contact', body: 'Hola, somos 15 personas en el equipo. ¿El precio por licencia baja si contratamos las 15?', hoursAgo: 3 },
      { sender: 'agent', body: 'Hola Andrés, sí, a partir de 10 licencias hay descuento. Le preparo la propuesta hoy.', hoursAgo: 1 },
    ],
  },
  {
    contactIndex: 4, channel: 'Facebook', status: 'pendiente', priority: 'media', tags: ['capacitación'],
    messages: [
      { sender: 'contact', body: 'Hola, ¿tienen capacitación para equipo de ventas? Somos 6 personas.', hoursAgo: 26 },
      { sender: 'agent', body: 'Hola Valeria, sí tenemos una opción de 4 sesiones. ¿Prefiere en línea o presencial?', hoursAgo: 24 },
      { sender: 'contact', body: 'En línea está bien, ¿me mandas fechas disponibles?', hoursAgo: 20 },
    ],
  },
  {
    contactIndex: 5, channel: 'Telegram', status: 'abierta', priority: 'media', tags: ['operativo'],
    messages: [
      { sender: 'contact', body: '¿Ya salió la unidad de Puebla? El cliente espera hoy.', hoursAgo: 9 },
      { sender: 'agent', body: 'Sí, salió a las 8:00 am. Llega estimada a las 13:30.', hoursAgo: 7 },
      { sender: 'contact', body: 'Enterado, gracias por avisar.', hoursAgo: 3 },
    ],
  },
  {
    contactIndex: 6, channel: 'WhatsApp', status: 'resuelta', priority: 'baja', tags: ['cita'],
    messages: [
      { sender: 'contact', body: 'Hola, quiero agendar una cita de valoración la próxima semana.', hoursAgo: 150 },
      { sender: 'agent', body: 'Claro, tenemos martes 10:00 y jueves 12:00. ¿Cuál le conviene?', hoursAgo: 148 },
      { sender: 'contact', body: 'El jueves a las 12:00, por favor. Gracias.', hoursAgo: 144 },
    ],
  },
  {
    contactIndex: 7, channel: 'Instagram', status: 'pendiente', priority: 'alta', tags: ['pedido', 'urgente'],
    messages: [
      { sender: 'contact', body: 'Hola, mi pedido de ayer aún no aparece como enviado. ¿Pueden revisarlo?', hoursAgo: 12 },
      { sender: 'agent', body: 'Hola Ricardo, lo reviso de inmediato y le confirmo en unos minutos.', hoursAgo: 8 },
    ],
  },
  {
    contactIndex: 9, channel: 'Correo electrónico', status: 'abierta', priority: 'media', tags: ['migración'],
    messages: [
      { sender: 'contact', body: 'Buen día, adjunto el inventario actual para evaluar la migración.', hoursAgo: 10 },
      { sender: 'agent', body: 'Recibido, Héctor. Lo revisamos y le enviamos propuesta el viernes.', hoursAgo: 4 },
    ],
  },
  {
    contactIndex: 10, channel: 'Telegram', status: 'resuelta', priority: 'media', tags: ['editorial'],
    messages: [
      { sender: 'contact', body: '¿Me pueden confirmar el costo de impresión de 500 ejemplares?', hoursAgo: 80 },
      { sender: 'agent', body: 'Claro, el costo es de $18,900 con entrega en 10 días hábiles.', hoursAgo: 76 },
      { sender: 'contact', body: 'Perfecto, lo autorizo. Muchas gracias.', hoursAgo: 72 },
    ],
  },
];

interface OpportunitySeed {
  name: string;
  contactIndex: number;
  value: number;
  stage: Opportunity['stage'];
  notes: string;
  createdDaysAgo: number;
}

const OPPORTUNITIES: OpportunitySeed[] = [
  { name: 'Renovación trimestral de inventario', contactIndex: 0, value: 48000, stage: 'negociacion', notes: 'Esperando confirmación de presupuesto del siguiente trimestre.', createdDaysAgo: 12 },
  { name: 'Sitio web para tienda en línea', contactIndex: 1, value: 35000, stage: 'contactado', notes: 'Se envió propuesta inicial; agendar llamada de seguimiento.', createdDaysAgo: 20 },
  { name: 'Licencias anuales para todo el equipo', contactIndex: 3, value: 120000, stage: 'negociacion', notes: 'Propuesta de 15 licencias enviada. Decisión esta semana.', createdDaysAgo: 15 },
  { name: 'Capacitación equipo de ventas', contactIndex: 4, value: 18500, stage: 'nuevo', notes: 'Primer contacto por Facebook; falta enviar fechas.', createdDaysAgo: 3 },
  { name: 'Plan mensual de redes sociales', contactIndex: 8, value: 9500, stage: 'ganado', notes: 'Contrato firmado. Inicio el próximo mes.', createdDaysAgo: 22 },
  { name: 'Migración a nuevo sistema de gestión', contactIndex: 9, value: 67000, stage: 'contactado', notes: 'Recibido inventario actual; preparando propuesta formal.', createdDaysAgo: 6 },
  { name: 'Auditoría de inventario de oficina', contactIndex: 2, value: 22000, stage: 'perdido', notes: 'La empresa decidió hacerlo internamente este año.', createdDaysAgo: 30 },
  { name: 'Proyecto piloto para eventos', contactIndex: 11, value: 15000, stage: 'nuevo', notes: 'Recién registrado; primer contacto realizado por WhatsApp.', createdDaysAgo: 2 },
];

export function createSeedData(now: Date = new Date()): CrmData {
  const contacts: Contact[] = CONTACTS.map((c, i) => ({
    id: `seed-contact-${i + 1}`,
    fullName: c.fullName,
    email: c.email,
    phone: c.phone,
    company: c.company,
    origin: c.origin,
    tags: c.tags,
    notes: c.notes,
    createdAt: daysAgo(now, c.createdDaysAgo),
  }));

  const conversations: Conversation[] = CONVERSATIONS.map((conv, i) => {
    const messages: Message[] = conv.messages.map((m, j) => ({
      id: `seed-message-${i + 1}-${j + 1}`,
      sender: m.sender,
      body: m.body,
      createdAt: hoursAgo(now, m.hoursAgo),
    }));
    // El orden cronológico es el orden en que están escritos (de más antiguo a más nuevo).
    return {
      id: `seed-conversation-${i + 1}`,
      contactId: contacts[conv.contactIndex].id,
      channel: conv.channel,
      messages,
      lastMessageAt: messages[messages.length - 1].createdAt,
      status: conv.status,
      priority: conv.priority,
      tags: conv.tags,
    };
  });

  const opportunities: Opportunity[] = OPPORTUNITIES.map((o, i) => ({
    id: `seed-opportunity-${i + 1}`,
    name: o.name,
    contactId: contacts[o.contactIndex].id,
    value: o.value,
    stage: o.stage,
    notes: o.notes,
    createdAt: daysAgo(now, o.createdDaysAgo),
  }));

  return { contacts, conversations, opportunities };
}
