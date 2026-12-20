import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { config, supabaseConfigured } from './config.js';

/**
 * Acceso a datos del CRM desde el servidor (Supabase con service_role).
 * La clave service_role vive SOLO aquí (variables del servidor) y salta
 * las políticas RLS: por eso todo lo que entra por internet debe pasar
 * por las validaciones de auth.ts y webhooks.ts antes de llegar aquí.
 *
 * Los tipos replican los modelos de la app (frontend) en snake_case
 * para las filas y camelCase para los objetos que devuelve la API.
 */

export type Channel =
  | 'WhatsApp' | 'Instagram' | 'Facebook' | 'Telegram' | 'Correo electrónico' | 'Web';
export type ContactOrigin = Channel | 'Referido' | 'Sitio web';

export interface Contact {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  company: string;
  origin: ContactOrigin;
  tags: string[];
  notes: string;
  createdAt: string;
}

export interface Message {
  id: string;
  sender: 'contact' | 'agent';
  body: string;
  createdAt: string;
}

export type ConversationStatus = 'abierta' | 'pendiente' | 'resuelta';
export type Priority = 'baja' | 'media' | 'alta';

export interface Conversation {
  id: string;
  contactId: string;
  channel: Channel;
  messages: Message[];
  lastMessageAt: string;
  status: ConversationStatus;
  priority: Priority;
  tags: string[];
}

export type OpportunityStage = 'nuevo' | 'contactado' | 'negociacion' | 'ganado' | 'perdido';

export interface Opportunity {
  id: string;
  name: string;
  contactId: string;
  value: number;
  stage: OpportunityStage;
  notes: string;
  createdAt: string;
}

export class NotConfiguredError extends Error {
  constructor() {
    super('Supabase no está configurado en el servidor (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).');
  }
}

let client: SupabaseClient | null = null;
function db(): SupabaseClient {
  if (!supabaseConfigured) throw new NotConfiguredError();
  client ??= createClient(config.supabaseUrl, config.supabaseServiceKey);
  return client;
}

function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

// ---------- mapeos fila <-> modelo ----------
function contactFromRow(r: Record<string, unknown>): Contact {
  return {
    id: String(r.id),
    fullName: String(r.full_name ?? ''),
    email: String(r.email ?? ''),
    phone: String(r.phone ?? ''),
    company: String(r.company ?? ''),
    origin: r.origin as ContactOrigin,
    tags: (r.tags as string[]) ?? [],
    notes: String(r.notes ?? ''),
    createdAt: String(r.created_at ?? ''),
  };
}

function opportunityFromRow(r: Record<string, unknown>): Opportunity {
  return {
    id: String(r.id),
    name: String(r.name ?? ''),
    contactId: String(r.contact_id ?? ''),
    value: Number(r.value ?? 0),
    stage: r.stage as OpportunityStage,
    notes: String(r.notes ?? ''),
    createdAt: String(r.created_at ?? ''),
  };
}

// ---------- contactos ----------
export async function listContacts(filters: { search?: string; origin?: string } = {}): Promise<Contact[]> {
  let query = db().from('contacts').select('*').order('created_at', { ascending: false });
  if (filters.origin) query = query.eq('origin', filters.origin);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  let contacts = (data ?? []).map(contactFromRow);
  if (filters.search) {
    const q = filters.search.toLowerCase();
    contacts = contacts.filter((c) =>
      c.fullName.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.company.toLowerCase().includes(q),
    );
  }
  return contacts;
}

export async function getContact(id: string): Promise<Contact | null> {
  const { data, error } = await db().from('contacts').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? contactFromRow(data as Record<string, unknown>) : null;
}

export interface ContactInput {
  fullName: string;
  email: string;
  phone?: string;
  company: string;
  origin?: ContactOrigin;
  tags?: string[];
  notes?: string;
}

export async function createContact(input: ContactInput): Promise<Contact> {
  const row = {
    id: newId('contact'),
    full_name: input.fullName,
    email: input.email,
    phone: input.phone ?? '',
    company: input.company,
    origin: input.origin ?? 'Sitio web',
    tags: input.tags ?? [],
    notes: input.notes ?? '',
    created_at: new Date().toISOString(),
  };
  const { data, error } = await db().from('contacts').insert(row).select('*').single();
  if (error) throw new Error(error.message);
  return contactFromRow(data as Record<string, unknown>);
}

export async function updateContact(id: string, patch: Partial<ContactInput>): Promise<Contact | null> {
  const row: Record<string, unknown> = {};
  if (patch.fullName !== undefined) row.full_name = patch.fullName;
  if (patch.email !== undefined) row.email = patch.email;
  if (patch.phone !== undefined) row.phone = patch.phone;
  if (patch.company !== undefined) row.company = patch.company;
  if (patch.origin !== undefined) row.origin = patch.origin;
  if (patch.tags !== undefined) row.tags = patch.tags;
  if (patch.notes !== undefined) row.notes = patch.notes;
  const { data, error } = await db().from('contacts').update(row).eq('id', id).select('*').maybeSingle();
  if (error) throw new Error(error.message);
  return data ? contactFromRow(data as Record<string, unknown>) : null;
}

// ---------- conversaciones y mensajes ----------
async function loadMessages(conversationIds: string[]): Promise<Map<string, Message[]>> {
  const map = new Map<string, Message[]>();
  if (conversationIds.length === 0) return map;
  const { data, error } = await db()
    .from('messages')
    .select('*')
    .in('conversation_id', conversationIds)
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  for (const r of data ?? []) {
    const row = r as Record<string, unknown>;
    const list = map.get(String(row.conversation_id)) ?? [];
    list.push({
      id: String(row.id),
      sender: row.sender as Message['sender'],
      body: String(row.body ?? ''),
      createdAt: String(row.created_at ?? ''),
    });
    map.set(String(row.conversation_id), list);
  }
  return map;
}

function conversationFromRow(r: Record<string, unknown>, messages: Message[]): Conversation {
  return {
    id: String(r.id),
    contactId: String(r.contact_id ?? ''),
    channel: r.channel as Channel,
    messages,
    lastMessageAt: String(r.last_message_at ?? ''),
    status: r.status as ConversationStatus,
    priority: r.priority as Priority,
    tags: (r.tags as string[]) ?? [],
  };
}

export async function listConversations(filters: { status?: string; channel?: string } = {}): Promise<Conversation[]> {
  let query = db().from('conversations').select('*').order('last_message_at', { ascending: false });
  if (filters.status) query = query.eq('status', filters.status);
  if (filters.channel) query = query.eq('channel', filters.channel);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as Record<string, unknown>[];
  const messages = await loadMessages(rows.map((r) => String(r.id)));
  return rows.map((r) => conversationFromRow(r, messages.get(String(r.id)) ?? []));
}

export async function getConversation(id: string): Promise<Conversation | null> {
  const { data, error } = await db().from('conversations').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const messages = await loadMessages([id]);
  return conversationFromRow(data as Record<string, unknown>, messages.get(id) ?? []);
}

export async function createConversation(input: {
  contactId: string;
  channel: Channel;
  priority?: Priority;
  firstMessage?: { sender: Message['sender']; body: string };
}): Promise<Conversation> {
  const now = new Date().toISOString();
  const row = {
    id: newId('conversation'),
    contact_id: input.contactId,
    channel: input.channel,
    status: 'abierta' as const,
    priority: input.priority ?? 'media',
    tags: [] as string[],
    last_message_at: now,
  };
  const { data, error } = await db().from('conversations').insert(row).select('*').single();
  if (error) throw new Error(error.message);
  let messages: Message[] = [];
  if (input.firstMessage) {
    messages = [await insertMessage(String((data as Record<string, unknown>).id), input.firstMessage.sender, input.firstMessage.body, now)];
  }
  return conversationFromRow(data as Record<string, unknown>, messages);
}

async function insertMessage(conversationId: string, sender: Message['sender'], body: string, at: string): Promise<Message> {
  const row = { id: newId('message'), conversation_id: conversationId, sender, body, created_at: at };
  const { error } = await db().from('messages').insert(row);
  if (error) throw new Error(error.message);
  return { id: row.id, sender, body, createdAt: at };
}

/** Agrega un mensaje y actualiza la conversación (misma regla que la app). */
export async function addMessage(conversationId: string, sender: Message['sender'], body: string): Promise<Conversation | null> {
  const current = await getConversation(conversationId);
  if (!current) return null;
  const now = new Date().toISOString();
  await insertMessage(conversationId, sender, body, now);
  const patch: Record<string, unknown> = { last_message_at: now };
  if (sender === 'agent' && current.status === 'resuelta') patch.status = 'pendiente';
  const { error } = await db().from('conversations').update(patch).eq('id', conversationId);
  if (error) throw new Error(error.message);
  return getConversation(conversationId);
}

export async function updateConversation(
  id: string,
  patch: { status?: ConversationStatus; priority?: Priority; tags?: string[] },
): Promise<Conversation | null> {
  const row: Record<string, unknown> = {};
  if (patch.status !== undefined) row.status = patch.status;
  if (patch.priority !== undefined) row.priority = patch.priority;
  if (patch.tags !== undefined) row.tags = patch.tags;
  const { error } = await db().from('conversations').update(row).eq('id', id);
  if (error) throw new Error(error.message);
  return getConversation(id);
}

// ---------- oportunidades ----------
export async function listOpportunities(filters: { stage?: string; contactId?: string } = {}): Promise<Opportunity[]> {
  let query = db().from('opportunities').select('*').order('created_at', { ascending: false });
  if (filters.stage) query = query.eq('stage', filters.stage);
  if (filters.contactId) query = query.eq('contact_id', filters.contactId);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return ((data ?? []) as Record<string, unknown>[]).map(opportunityFromRow);
}

export async function createOpportunity(input: {
  name: string;
  contactId: string;
  value: number;
  stage?: OpportunityStage;
  notes?: string;
}): Promise<Opportunity> {
  const row = {
    id: newId('opportunity'),
    name: input.name,
    contact_id: input.contactId,
    value: input.value,
    stage: input.stage ?? 'nuevo',
    notes: input.notes ?? '',
    created_at: new Date().toISOString(),
  };
  const { data, error } = await db().from('opportunities').insert(row).select('*').single();
  if (error) throw new Error(error.message);
  return opportunityFromRow(data as Record<string, unknown>);
}

export async function updateOpportunity(
  id: string,
  patch: { name?: string; value?: number; stage?: OpportunityStage; notes?: string; contactId?: string },
): Promise<Opportunity | null> {
  const row: Record<string, unknown> = {};
  if (patch.name !== undefined) row.name = patch.name;
  if (patch.value !== undefined) row.value = patch.value;
  if (patch.stage !== undefined) row.stage = patch.stage;
  if (patch.notes !== undefined) row.notes = patch.notes;
  if (patch.contactId !== undefined) row.contact_id = patch.contactId;
  const { data, error } = await db().from('opportunities').update(row).eq('id', id).select('*').maybeSingle();
  if (error) throw new Error(error.message);
  return data ? opportunityFromRow(data as Record<string, unknown>) : null;
}

// ---------- identidad de canal (contacto externo <-> contacto CRM) ----------
const CHANNEL_ORIGIN: Record<Channel, ContactOrigin> = {
  WhatsApp: 'WhatsApp',
  Instagram: 'Instagram',
  Facebook: 'Facebook',
  Telegram: 'Telegram',
  'Correo electrónico': 'Correo electrónico',
  Web: 'Sitio web',
};

/**
 * Busca el contacto de un usuario externo; si no existe, lo crea y liga
 * su identidad (chat_id / wa_id / PSID). Es el corazón de todos los
 * webhooks entrantes: sin esto, cada canal hablaría de contactos distintos.
 */
export async function findOrCreateContactByIdentity(
  channel: Channel,
  externalId: string,
  profile: { name?: string; phone?: string; email?: string } = {},
): Promise<Contact> {
  const { data: identity, error } = await db()
    .from('channel_identities')
    .select('contact_id')
    .eq('channel', channel)
    .eq('external_id', externalId)
    .maybeSingle();
  if (error) throw new Error(error.message);

  if (identity) {
    const existing = await getContact(String((identity as Record<string, unknown>).contact_id));
    if (existing) return existing;
  }

  const contact = await createContact({
    fullName: profile.name?.trim() || `Usuario de ${channel}`,
    email: profile.email?.trim() || `${channel.toLowerCase().replace(/[^a-z]+/g, '')}-${externalId}@sin-correo.local`,
    phone: profile.phone ?? '',
    company: '',
    origin: CHANNEL_ORIGIN[channel],
    notes: `Creado automáticamente desde ${channel} (id externo ${externalId}).`,
  });

  const { error: linkError } = await db().from('channel_identities').insert({
    channel,
    external_id: externalId,
    contact_id: contact.id,
  });
  if (linkError) throw new Error(linkError.message);
  return contact;
}

/** Inverso: dado un contacto del CRM y un canal, su id externo (chat_id, wa_id, PSID…). */
export async function findExternalId(contactId: string, channel: Channel): Promise<string | null> {
  const { data, error } = await db()
    .from('channel_identities')
    .select('external_id')
    .eq('channel', channel)
    .eq('contact_id', contactId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? String((data as Record<string, unknown>).external_id) : null;
}

export async function contactIdForIdentity(channel: Channel, externalId: string): Promise<string | null> {
  const { data, error } = await db()
    .from('channel_identities')
    .select('contact_id')
    .eq('channel', channel)
    .eq('external_id', externalId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? String((data as Record<string, unknown>).contact_id) : null;
}

// ---------- estadísticas e IA (contexto) ----------
export async function dashboardStats() {
  const [contacts, conversations, opportunities] = await Promise.all([
    listContacts(),
    listConversations(),
    listOpportunities(),
  ]);
  const activeStages: OpportunityStage[] = ['nuevo', 'contactado', 'negociacion'];
  const active = opportunities.filter((o) => activeStages.includes(o.stage));
  return {
    totalContacts: contacts.length,
    openConversations: conversations.filter((c) => c.status === 'abierta').length,
    pendingConversations: conversations.filter((c) => c.status === 'pendiente').length,
    resolvedConversations: conversations.filter((c) => c.status === 'resuelta').length,
    activeOpportunities: active.length,
    activeOpportunitiesValue: active.reduce((sum, o) => sum + o.value, 0),
  };
}

export async function logAiChat(entry: {
  provider: string;
  model: string;
  question: string;
  answer: string;
  contactId: string | null;
}): Promise<void> {
  try {
    await db().from('ai_chat_logs').insert({
      provider: entry.provider,
      model: entry.model,
      question: entry.question,
      answer: entry.answer,
      contact_id: entry.contactId,
    });
  } catch {
    // El registro de auditoría nunca debe romper la respuesta al usuario.
  }
}

// ---------- eventos salientes hacia n8n ----------
export type CrmEvent =
  | 'message.received'
  | 'message.sent'
  | 'contact.created'
  | 'conversation.created'
  | 'conversation.status_changed'
  | 'opportunity.created'
  | 'opportunity.stage_changed';

/**
 * Avisa a n8n (webhook saliente) cuando algo pasa en el CRM, para que
 * puedas automatizar: correos, mensajes, alertas, hojas de cálculo…
 * Si N8N_WEBHOOK_URL no está configurado, no hace nada.
 */
export function emitEvent(type: CrmEvent, payload: unknown): void {
  if (!config.n8nWebhookUrl) return;
  void fetch(config.n8nWebhookUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(config.n8nWebhookSecret ? { 'x-nexo-secret': config.n8nWebhookSecret } : {}),
    },
    body: JSON.stringify({ event: type, at: new Date().toISOString(), data: payload }),
  }).catch(() => {
    // Un fallo de n8n jamás debe tumbar la operación principal del CRM.
  });
}
