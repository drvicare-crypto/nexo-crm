import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireScope, rateLimit } from './auth.js';
import { integrationStatus } from './config.js';
import {
  addMessage,
  createContact,
  createConversation,
  createOpportunity,
  dashboardStats,
  emitEvent,
  findExternalId,
  getContact,
  getConversation,
  listContacts,
  listConversations,
  listOpportunities,
  logAiChat,
  NotConfiguredError,
  updateContact,
  updateConversation,
  updateOpportunity,
  type Channel,
} from './data.js';
import { sendChannelMessage } from './channels.js';
import { askCrmAssistant, AiNotConfiguredError } from './ai.js';

/**
 * API REST del CRM.
 *  - Lecturas: permiso "read"; cambios: "write"; IA: "write".
 *  - Cabecera: x-api-key: <clave>  (o Authorization: Bearer <clave>)
 * Ejemplo:
 *   GET  /api/contacts?search=ana
 *   POST /api/conversations/:id/replies   { "body": "hola" }  (también envía al canal)
 *   POST /api/chat { "question": "...", "contactId": "..." }
 */

export const apiRouter = Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function asyncHandler(fn: (req: Request, res: Response) => Promise<void>) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch((error: unknown) => {
      if (error instanceof NotConfiguredError) {
        res.status(503).json({ error: error.message });
        return;
      }
      if (error instanceof AiNotConfiguredError) {
        res.status(503).json({ error: error.message });
        return;
      }
      console.error('[api]', error);
      next(error);
    });
  };
}

function bodyRecord(req: Request): Record<string, unknown> {
  return (req.body ?? {}) as Record<string, unknown>;
}

function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}

/** Estado público de integraciones (solo booleanos; no requiere clave). */
apiRouter.get('/integrations/status', (_req: Request, res: Response) => {
  res.json({ ok: true, integrations: integrationStatus() });
});

// ----- Contactos -----
apiRouter.get('/contacts', requireScope('read'), asyncHandler(async (req, res) => {
  const contacts = await listContacts({
    search: str(req.query.search) || undefined,
    origin: str(req.query.origin) || undefined,
  });
  res.json({ contacts });
}));

apiRouter.get('/contacts/:id', requireScope('read'), asyncHandler(async (req, res) => {
  const contact = await getContact(req.params.id);
  if (!contact) { res.status(404).json({ error: 'Contacto no encontrado.' }); return; }
  res.json({ contact });
}));

apiRouter.post('/contacts', requireScope('write'), asyncHandler(async (req, res) => {
  const b = bodyRecord(req);
  const fullName = str(b.fullName);
  const email = str(b.email);
  const company = str(b.company);
  if (fullName.length < 2 || !EMAIL_RE.test(email) || company.length < 2) {
    res.status(400).json({ error: 'Faltan datos válidos: fullName, email (formato válido) y company son obligatorios.' });
    return;
  }
  const existing = await listContacts({ search: email });
  if (existing.some((c) => c.email.toLowerCase() === email.toLowerCase())) {
    res.status(409).json({ error: 'Ya existe un contacto con ese correo electrónico.' });
    return;
  }
  const contact = await createContact({
    fullName,
    email,
    phone: str(b.phone),
    company,
    origin: (b.origin as never) || undefined,
    tags: Array.isArray(b.tags) ? (b.tags as string[]) : undefined,
    notes: str(b.notes),
  });
  emitEvent('contact.created', { contact, channel: contact.origin });
  res.status(201).json({ contact });
}));

apiRouter.patch('/contacts/:id', requireScope('write'), asyncHandler(async (req, res) => {
  const b = bodyRecord(req);
  const contact = await updateContact(req.params.id, {
    fullName: str(b.fullName) || undefined,
    email: str(b.email) || undefined,
    phone: typeof b.phone === 'string' ? b.phone : undefined,
    company: str(b.company) || undefined,
    origin: (b.origin as never) || undefined,
    tags: Array.isArray(b.tags) ? (b.tags as string[]) : undefined,
    notes: typeof b.notes === 'string' ? b.notes : undefined,
  });
  if (!contact) { res.status(404).json({ error: 'Contacto no encontrado.' }); return; }
  res.json({ contact });
}));

// ----- Conversaciones -----
apiRouter.get('/conversations', requireScope('read'), asyncHandler(async (req, res) => {
  const conversations = await listConversations({
    status: str(req.query.status) || undefined,
    channel: str(req.query.channel) || undefined,
  });
  res.json({ conversations });
}));

apiRouter.get('/conversations/:id', requireScope('read'), asyncHandler(async (req, res) => {
  const conversation = await getConversation(req.params.id);
  if (!conversation) { res.status(404).json({ error: 'Conversación no encontrada.' }); return; }
  res.json({ conversation });
}));

apiRouter.post('/conversations', requireScope('write'), asyncHandler(async (req, res) => {
  const b = bodyRecord(req);
  const contactId = str(b.contactId);
  const channel = str(b.channel) as Channel;
  const text = str(b.firstMessage);
  if (!contactId || !channel || text.length < 2) {
    res.status(400).json({ error: 'Faltan datos: contactId, channel y firstMessage son obligatorios.' });
    return;
  }
  const conversation = await createConversation({
    contactId,
    channel,
    priority: (b.priority as never) || undefined,
    firstMessage: { sender: 'contact', body: text },
  });
  emitEvent('conversation.created', { conversation });
  res.status(201).json({ conversation });
}));

/** Respuesta del equipo: guarda el mensaje y lo envía por el canal real si está configurado. */
apiRouter.post('/conversations/:id/replies', requireScope('write'), asyncHandler(async (req, res) => {
  const text = str(bodyRecord(req).body);
  if (text === '') { res.status(400).json({ error: 'Escribe el texto de la respuesta (body).' }); return; }
  const updated = await addMessage(req.params.id, 'agent', text);
  if (!updated) { res.status(404).json({ error: 'Conversación no encontrada.' }); return; }

  const externalId = await findExternalId(updated.contactId, updated.channel);
  const delivery = externalId
    ? await sendChannelMessage(updated.channel, externalId, text)
    : { delivered: false, detail: 'Este contacto no tiene identidad externa en este canal; el mensaje quedó solo en el CRM.' };
  emitEvent('message.sent', { conversationId: updated.id, channel: updated.channel, text, delivery });
  res.status(201).json({ conversation: updated, delivery });
}));

apiRouter.patch('/conversations/:id', requireScope('write'), asyncHandler(async (req, res) => {
  const b = bodyRecord(req);
  const conversation = await updateConversation(req.params.id, {
    status: (b.status as never) || undefined,
    priority: (b.priority as never) || undefined,
    tags: Array.isArray(b.tags) ? (b.tags as string[]) : undefined,
  });
  if (!conversation) { res.status(404).json({ error: 'Conversación no encontrada.' }); return; }
  if (b.status) emitEvent('conversation.status_changed', { conversation });
  res.json({ conversation });
}));

// ----- Oportunidades -----
apiRouter.get('/opportunities', requireScope('read'), asyncHandler(async (req, res) => {
  const opportunities = await listOpportunities({
    stage: str(req.query.stage) || undefined,
    contactId: str(req.query.contactId) || undefined,
  });
  res.json({ opportunities });
}));

apiRouter.post('/opportunities', requireScope('write'), asyncHandler(async (req, res) => {
  const b = bodyRecord(req);
  const name = str(b.name);
  const contactId = str(b.contactId);
  const value = Number(b.value);
  if (name.length < 3 || !contactId || !Number.isFinite(value) || value < 0) {
    res.status(400).json({ error: 'Faltan datos válidos: name, contactId y value (>= 0) son obligatorios.' });
    return;
  }
  const opportunity = await createOpportunity({
    name,
    contactId,
    value,
    stage: (b.stage as never) || undefined,
    notes: str(b.notes),
  });
  emitEvent('opportunity.created', { opportunity });
  res.status(201).json({ opportunity });
}));

apiRouter.patch('/opportunities/:id', requireScope('write'), asyncHandler(async (req, res) => {
  const b = bodyRecord(req);
  const before = await listOpportunities();
  const opportunity = await updateOpportunity(req.params.id, {
    name: str(b.name) || undefined,
    value: b.value === undefined ? undefined : Number(b.value),
    stage: (b.stage as never) || undefined,
    notes: typeof b.notes === 'string' ? b.notes : undefined,
    contactId: str(b.contactId) || undefined,
  });
  if (!opportunity) { res.status(404).json({ error: 'Oportunidad no encontrada.' }); return; }
  const previous = before.find((o) => o.id === opportunity.id);
  if (b.stage && previous && previous.stage !== opportunity.stage) {
    emitEvent('opportunity.stage_changed', { opportunity, from: previous.stage });
  }
  res.json({ opportunity });
}));

// ----- Indicadores -----
apiRouter.get('/stats', requireScope('read'), asyncHandler(async (_req, res) => {
  res.json({ stats: await dashboardStats() });
}));

// ----- Asistente de IA (solo responde con datos del CRM) -----
apiRouter.post('/chat', requireScope('write'), rateLimit(20), asyncHandler(async (req, res) => {
  const b = bodyRecord(req);
  const question = str(b.question) || str(b.message);
  if (question === '') { res.status(400).json({ error: 'Escribe tu pregunta (question).' }); return; }
  const contactId = str(b.contactId) || null;
  const answer = await askCrmAssistant(question, contactId);
  await logAiChat({
    provider: answer.provider,
    model: answer.model,
    question,
    answer: answer.reply,
    contactId,
  });
  res.json({ answer: answer.reply, provider: answer.provider, model: answer.model });
}));
