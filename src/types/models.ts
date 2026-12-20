/**
 * Modelos de datos de Nexo CRM.
 *
 * Idea clave para principiantes: las entidades se relacionan por `id`,
 * no copiando los datos completos de una entidad dentro de otra.
 * Ejemplo: una Conversation guarda `contactId`, y para mostrar el nombre
 * del contacto se busca ese id en la lista de contactos.
 */

/**
 * Canales de conversación.
 * WhatsApp/Instagram/Facebook/Telegram/Correo se alimentan de los
 * webhooks del servidor (server/); "Web" es el widget de la página.
 * En la interfaz cada conversación guardada puede venir de cualquiera.
 */
export type Channel =
  | 'WhatsApp'
  | 'Instagram'
  | 'Facebook'
  | 'Telegram'
  | 'Correo electrónico'
  | 'Web';

export const CHANNELS: Channel[] = [
  'WhatsApp',
  'Instagram',
  'Facebook',
  'Telegram',
  'Correo electrónico',
  'Web',
];

/** Origen por el que llegó un contacto al CRM. */
export type ContactOrigin =
  | 'WhatsApp'
  | 'Instagram'
  | 'Facebook'
  | 'Telegram'
  | 'Correo electrónico'
  | 'Referido'
  | 'Sitio web';

export const CONTACT_ORIGINS: ContactOrigin[] = [
  'WhatsApp',
  'Instagram',
  'Facebook',
  'Telegram',
  'Correo electrónico',
  'Referido',
  'Sitio web',
];

export interface Contact {
  id: string;
  fullName: string;
  email: string;
  phone: string; // opcional: puede ser ''
  company: string;
  origin: ContactOrigin;
  tags: string[];
  notes: string;
  createdAt: string; // ISO 8601
}

export type MessageSender = 'contact' | 'agent';

export interface Message {
  id: string;
  sender: MessageSender;
  body: string;
  createdAt: string; // ISO 8601
}

export type ConversationStatus = 'abierta' | 'pendiente' | 'resuelta';
export type Priority = 'baja' | 'media' | 'alta';

export const CONVERSATION_STATUSES: ConversationStatus[] = [
  'abierta',
  'pendiente',
  'resuelta',
];

export const PRIORITIES: Priority[] = ['baja', 'media', 'alta'];

export interface Conversation {
  id: string;
  contactId: string; // relación con Contact
  channel: Channel;
  messages: Message[]; // relación 1 a N con Message
  lastMessageAt: string; // ISO 8601, se actualiza con cada mensaje
  status: ConversationStatus;
  priority: Priority;
  tags: string[];
}

export type OpportunityStage =
  | 'nuevo'
  | 'contactado'
  | 'negociacion'
  | 'ganado'
  | 'perdido';

export const OPPORTUNITY_STAGES: OpportunityStage[] = [
  'nuevo',
  'contactado',
  'negociacion',
  'ganado',
  'perdido',
];

export const STAGE_LABELS: Record<OpportunityStage, string> = {
  nuevo: 'Nuevo prospecto',
  contactado: 'Contactado',
  negociacion: 'En negociación',
  ganado: 'Ganado',
  perdido: 'Perdido',
};

/** Etapas que cuentan como "activas" en el dashboard. */
export const ACTIVE_STAGES: OpportunityStage[] = [
  'nuevo',
  'contactado',
  'negociacion',
];

export interface Opportunity {
  id: string;
  name: string;
  contactId: string; // relación con Contact
  value: number; // pesos mexicanos (MXN)
  stage: OpportunityStage;
  notes: string;
  createdAt: string; // ISO 8601
}

/** Forma completa de los datos que se guardan en LocalStorage. */
export interface CrmData {
  contacts: Contact[];
  conversations: Conversation[];
  opportunities: Opportunity[];
}
