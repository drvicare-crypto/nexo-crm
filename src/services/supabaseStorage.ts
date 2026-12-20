import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { CrmStorage } from './storage';
import type {
  Channel,
  Contact,
  ContactOrigin,
  Conversation,
  ConversationStatus,
  CrmData,
  Message,
  Opportunity,
  OpportunityStage,
  Priority,
} from '../types/models';

/**
 * Almacenamiento en Supabase con TABLAS RELACIONALES:
 *
 *   contacts       (clients/prospectos)
 *   conversations  (contact_id → contacts)
 *   messages       (conversation_id → conversations)
 *   opportunities  (contact_id → contacts)
 *
 * La migración que crea estas tablas está en
 * `supabase/migrations/20261220171401_tablas_crm.sql` y se aplica con
 * Supabase CLI (`supabase migration up --remote` o `supabase db query`).
 *
 * Cómo se organiza el código:
 *  - `rowsToCrmData` / `crmDataToRows` son funciones PURAS que convierten
 *    entre las filas de la base (snake_case) y los modelos de la app
 *    (camelCase). Se pueden probar sin conexión.
 *  - La clase solo hace las llamadas de red usando esas conversiones.
 *
 * Guardar = upsert (insertar o actualizar) todas las filas, en orden de
 * dependencia (primero contacts, luego sus conversaciones/oportunidades y
 * al final los mensajes). En esta fase la app no elimina registros, por lo
 * que no se necesitan borrados.
 *
 * SEGURIDAD: solo se usa la clave PÚBLICA (anon / publishable), protegida
 * por reglas RLS de la tabla. La clave service_role/secreta NUNCA va aquí.
 */

// ---------- Forma de las filas en la base de datos (snake_case) ----------
export interface ContactRow {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  company: string;
  origin: string;
  tags: string[];
  notes: string;
  created_at: string;
}

export interface ConversationRow {
  id: string;
  contact_id: string;
  channel: string;
  status: string;
  priority: string;
  tags: string[];
  last_message_at: string;
}

export interface MessageRow {
  id: string;
  conversation_id: string;
  sender: string;
  body: string;
  created_at: string;
}

export interface OpportunityRow {
  id: string;
  name: string;
  contact_id: string;
  value: number;
  stage: string;
  notes: string;
  created_at: string;
}

export interface CrmRows {
  contacts: ContactRow[];
  conversations: ConversationRow[];
  messages: MessageRow[];
  opportunities: OpportunityRow[];
}

/** Filas de Supabase → modelos de la aplicación. */
export function rowsToCrmData(rows: CrmRows): CrmData {
  const contacts: Contact[] = rows.contacts.map((r) => ({
    id: r.id,
    fullName: r.full_name,
    email: r.email,
    phone: r.phone,
    company: r.company,
    origin: r.origin as ContactOrigin,
    tags: r.tags ?? [],
    notes: r.notes,
    createdAt: r.created_at,
  }));

  // Los mensajes llegan ordenados por fecha; se agrupan por conversación.
  const messagesByConversation = new Map<string, Message[]>();
  for (const r of rows.messages) {
    const message: Message = {
      id: r.id,
      sender: r.sender as Message['sender'],
      body: r.body,
      createdAt: r.created_at,
    };
    const list = messagesByConversation.get(r.conversation_id) ?? [];
    list.push(message);
    messagesByConversation.set(r.conversation_id, list);
  }

  const conversations: Conversation[] = rows.conversations.map((r) => ({
    id: r.id,
    contactId: r.contact_id,
    channel: r.channel as Channel,
    messages: messagesByConversation.get(r.id) ?? [],
    lastMessageAt: r.last_message_at,
    status: r.status as ConversationStatus,
    priority: r.priority as Priority,
    tags: r.tags ?? [],
  }));

  const opportunities: Opportunity[] = rows.opportunities.map((r) => ({
    id: r.id,
    name: r.name,
    contactId: r.contact_id,
    value: Number(r.value),
    stage: r.stage as OpportunityStage,
    notes: r.notes,
    createdAt: r.created_at,
  }));

  return { contacts, conversations, opportunities };
}

/** Modelos de la aplicación → filas de Supabase. */
export function crmDataToRows(data: CrmData): CrmRows {
  const contacts: ContactRow[] = data.contacts.map((c) => ({
    id: c.id,
    full_name: c.fullName,
    email: c.email,
    phone: c.phone,
    company: c.company,
    origin: c.origin,
    tags: c.tags,
    notes: c.notes,
    created_at: c.createdAt,
  }));

  const conversations: ConversationRow[] = data.conversations.map((conv) => ({
    id: conv.id,
    contact_id: conv.contactId,
    channel: conv.channel,
    status: conv.status,
    priority: conv.priority,
    tags: conv.tags,
    last_message_at: conv.lastMessageAt,
  }));

  const messages: MessageRow[] = data.conversations.flatMap((conv) =>
    conv.messages.map((m) => ({
      id: m.id,
      conversation_id: conv.id,
      sender: m.sender,
      body: m.body,
      created_at: m.createdAt,
    })),
  );

  const opportunities: OpportunityRow[] = data.opportunities.map((o) => ({
    id: o.id,
    name: o.name,
    contact_id: o.contactId,
    value: o.value,
    stage: o.stage,
    notes: o.notes,
    created_at: o.createdAt,
  }));

  return { contacts, conversations, messages, opportunities };
}

// ---------- Cliente de Supabase ----------
export class SupabaseCrmStorage implements CrmStorage {
  lastError = '';
  private readonly client: SupabaseClient;

  constructor(url: string, anonKey: string) {
    this.client = createClient(url, anonKey);
  }

  async load(): Promise<CrmData | null> {
    this.lastError = '';

    const [contactsRes, conversationsRes, messagesRes, opportunitiesRes] =
      await Promise.all([
        this.client.from('contacts').select('*'),
        this.client.from('conversations').select('*'),
        this.client
          .from('messages')
          .select('*')
          .order('created_at', { ascending: true }),
        this.client.from('opportunities').select('*'),
      ]);

    const firstError =
      contactsRes.error ??
      conversationsRes.error ??
      messagesRes.error ??
      opportunitiesRes.error;
    if (firstError !== null) {
      // Lanzar (no devolver null): que un fallo de lectura nunca se
      // confunda con "base vacía" y sobrescriba datos reales.
      throw new Error(`Supabase: ${firstError.message}`);
    }

    const rows: CrmRows = {
      contacts: (contactsRes.data ?? []) as ContactRow[],
      conversations: (conversationsRes.data ?? []) as ConversationRow[],
      messages: (messagesRes.data ?? []) as MessageRow[],
      opportunities: (opportunitiesRes.data ?? []) as OpportunityRow[],
    };

    const isEmpty =
      rows.contacts.length === 0 &&
      rows.conversations.length === 0 &&
      rows.messages.length === 0 &&
      rows.opportunities.length === 0;
    if (isEmpty) return null; // primera vez: aún no hay datos

    return rowsToCrmData(rows);
  }

  async save(data: CrmData): Promise<string> {
    const rows = crmDataToRows(data);

    // Orden de dependencia: contacts → conversations/opportunities → messages
    const steps: Array<{ table: string; rows: unknown[] }> = [
      { table: 'contacts', rows: rows.contacts },
      { table: 'conversations', rows: rows.conversations },
      { table: 'opportunities', rows: rows.opportunities },
      { table: 'messages', rows: rows.messages },
    ];

    for (const step of steps) {
      if (step.rows.length === 0) continue;
      const { error } = await this.client
        .from(step.table)
        .upsert(step.rows, { onConflict: 'id' });
      if (error !== null) {
        return `No se pudo guardar en Supabase (tabla ${step.table}): ${error.message}`;
      }
    }
    return '';
  }
}
