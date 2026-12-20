import { Router, type Request, type Response } from 'express';
import { config } from './config.js';
import {
  contactIdForIdentity,
  createConversation,
  emitEvent,
  findOrCreateContactByIdentity,
  listConversations,
  NotConfiguredError,
  addMessage,
} from './data.js';
import {
  normalizeGeneric,
  normalizeMeta,
  normalizeTelegram,
  verifyMetaSignature,
  type NormalizedMessage,
} from './channels.js';
import { rateLimit } from './auth.js';

/**
 * Webhooks entrantes: así entra un mensaje de cada canal al CRM.
 * Cada plataforma llama a UNA url pública distinta:
 *   Telegram → POST /webhooks/telegram
 *   WhatsApp / Instagram / Facebook → POST /webhooks/meta (+ GET verify)
 *   n8n → POST /webhooks/n8n
 *   Widget web → POST /webhooks/web
 * Todos normalizan a lo mismo: buscar/crear contacto, reutilizar la
 * conversación abierta del canal o crear una nueva, guardar el mensaje.
 */

export const webhooksRouter = Router();

async function processInbound(msg: NormalizedMessage): Promise<{ contactId: string; conversationId: string }> {
  const existedBefore = (await contactIdForIdentity(msg.channel, msg.externalId)) !== null;
  const contact = await findOrCreateContactByIdentity(msg.channel, msg.externalId, {
    name: msg.contactName,
    phone: msg.phone,
    email: msg.email,
  });
  if (!existedBefore) emitEvent('contact.created', { contact, channel: msg.channel });

  const conversations = await listConversations({ channel: msg.channel });
  const reusable = conversations.find(
    (c) => c.contactId === contact.id && c.status !== 'resuelta',
  );

  let conversationId: string;
  if (reusable) {
    const updated = await addMessage(reusable.id, 'contact', msg.text);
    conversationId = updated?.id ?? reusable.id;
  } else {
    const created = await createConversation({
      contactId: contact.id,
      channel: msg.channel,
      firstMessage: { sender: 'contact', body: msg.text },
    });
    conversationId = created.id;
    emitEvent('conversation.created', { conversation: created });
  }

  emitEvent('message.received', { channel: msg.channel, externalId: msg.externalId, contactId: contact.id, conversationId, text: msg.text });
  return { contactId: contact.id, conversationId };
}

function handleError(res: Response, error: unknown) {
  if (error instanceof NotConfiguredError) {
    res.status(503).json({ error: error.message });
    return;
  }
  console.error('[webhooks]', error);
  res.status(500).json({ error: error instanceof Error ? error.message : 'Error interno' });
}

// ----- Telegram -----
webhooksRouter.post('/telegram', async (req: Request, res: Response) => {
  try {
    if (!config.telegramWebhookSecret) {
      res.status(503).json({ error: 'Telegram no configurado: falta TELEGRAM_WEBHOOK_SECRET.' });
      return;
    }
    if (req.header('x-telegram-bot-api-secret-token') !== config.telegramWebhookSecret) {
      res.status(401).json({ error: 'Secreto de webhook inválido.' });
      return;
    }
    const messages = normalizeTelegram(req.body);
    const results = [];
    for (const msg of messages) results.push(await processInbound(msg));
    res.json({ ok: true, processed: results.length, results });
  } catch (error) {
    handleError(res, error);
  }
});

// ----- Meta (WhatsApp + Instagram + Facebook) -----
webhooksRouter.get('/meta', (req: Request, res: Response) => {
  const mode = String(req.query['hub.mode'] ?? '');
  const token = String(req.query['hub.verify_token'] ?? '');
  const challenge = String(req.query['hub.challenge'] ?? '');
  if (mode === 'subscribe' && token !== '' && token === config.metaVerifyToken) {
    res.status(200).send(challenge);
    return;
  }
  res.status(403).json({ error: 'Verificación no válida (hub.verify_token no coincide con META_VERIFY_TOKEN).' });
});

webhooksRouter.post('/meta', async (req: Request, res: Response) => {
  try {
    if (!config.metaAppSecret) {
      res.status(503).json({ error: 'Meta no configurado: falta META_APP_SECRET (sin él no se puede verificar la firma).' });
      return;
    }
    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody ?? Buffer.alloc(0);
    if (!verifyMetaSignature(rawBody, req.header('x-hub-signature-256'))) {
      res.status(401).json({ error: 'Firma de Meta no válida.' });
      return;
    }
    const messages = normalizeMeta(req.body);
    const results = [];
    for (const msg of messages) results.push(await processInbound(msg));
    res.json({ ok: true, processed: results.length, results });
  } catch (error) {
    handleError(res, error);
  }
});

// ----- n8n (o cualquier sistema que ya normalice el mensaje) -----
webhooksRouter.post('/n8n', async (req: Request, res: Response) => {
  try {
    if (!config.n8nWebhookSecret) {
      res.status(503).json({ error: 'n8n no configurado: falta N8N_WEBHOOK_SECRET.' });
      return;
    }
    if (req.header('x-nexo-secret') !== config.n8nWebhookSecret) {
      res.status(401).json({ error: 'Secreto x-nexo-secret inválido.' });
      return;
    }
    const messages = normalizeGeneric(req.body);
    const results = [];
    for (const msg of messages) results.push(await processInbound(msg));
    res.json({ ok: true, processed: results.length, results });
  } catch (error) {
    handleError(res, error);
  }
});

// ----- Widget Web (formulario/chat en una página externa) -----
webhooksRouter.post('/web', rateLimit(10), async (req: Request, res: Response) => {
  try {
    const body = req.body as Record<string, unknown>;
    const name = typeof body.nombre === 'string' ? body.nombre.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim() : '';
    const phone = typeof body.telefono === 'string' ? body.telefono.trim() : '';
    const text = typeof body.mensaje === 'string' ? body.mensaje.trim() : '';
    if (name === '' || text === '') {
      res.status(400).json({ error: 'Faltan campos obligatorios: nombre y mensaje.' });
      return;
    }
    // Identidad estable cuando el visitante deja correo/teléfono; si no,
    // cada envío es un hilo nuevo (el widget puede enviar su propio visitorId).
    const visitorId = typeof body.visitorId === 'string' && body.visitorId !== '' ? body.visitorId : null;
    const externalId = visitorId ?? (email !== '' ? email : phone !== '' ? phone : `web-${Date.now()}`);
    const result = await processInbound({
      channel: 'Web',
      externalId,
      contactName: name,
      email: email !== '' ? email : undefined,
      phone: phone !== '' ? phone : undefined,
      text,
    });
    res.status(201).json({ ok: true, ...result });
  } catch (error) {
    handleError(res, error);
  }
});
