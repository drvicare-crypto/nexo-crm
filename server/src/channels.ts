import { createHmac, timingSafeEqual } from 'node:crypto';
import { config } from './config.js';
import type { Channel } from './data.js';

/**
 * Adaptadores de canales: traducen el formato propio de cada plataforma
 * a un mensaje normalizado, y envían respuestas usando la API oficial
 * de cada una. Si falta la credencial de un canal, su envío devuelve
 * { delivered: false, reason } — nunca finge que envió.
 */

export interface NormalizedMessage {
  channel: Channel;
  externalId: string; // chat_id (Telegram), wa_id (WhatsApp), PSID (Messenger/IG)
  contactName?: string;
  phone?: string;
  email?: string;
  text: string;
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/** Telegram: payload de update con message.text */
export function normalizeTelegram(payload: unknown): NormalizedMessage[] {
  const message = asRecord(asRecord(payload).message);
  const from = asRecord(message.from);
  const text = typeof message.text === 'string' ? message.text : '';
  const chatId = asRecord(message.chat).id ?? from.id;
  if (text === '' || chatId === undefined) return [];
  const name = [from.first_name, from.last_name].filter(Boolean).join(' ');
  return [{
    channel: 'Telegram',
    externalId: String(chatId),
    contactName: typeof name === 'string' && name !== '' ? name : undefined,
    text,
  }];
}

/**
 * Meta (WhatsApp Cloud API + Instagram + Facebook Messenger).
 * Un mismo webhook recibe los tres; se distinguen por la estructura.
 */
export function normalizeMeta(payload: unknown): NormalizedMessage[] {
  const out: NormalizedMessage[] = [];
  for (const entry of asArray(asRecord(payload).entry)) {
    const entryRec = asRecord(entry);

    // WhatsApp: entry.changes[].value.messages[]
    for (const change of asArray(entryRec.changes)) {
      const value = asRecord(asRecord(change).value);
      const contacts = asArray(value.contacts);
      const waName = (c: unknown) => {
        const profile = asRecord(asRecord(c).profile);
        return typeof profile.name === 'string' ? profile.name : undefined;
      };
      for (const msg of asArray(value.messages)) {
        const m = asRecord(msg);
        const textObj = asRecord(m.text);
        const text = typeof textObj.body === 'string' ? textObj.body : '';
        const from = typeof m.from === 'string' ? m.from : '';
        if (text === '' || from === '') continue;
        const contactProfile = contacts.find((c) => String(asRecord(c).wa_id ?? '') === from);
        out.push({
          channel: 'WhatsApp',
          externalId: from,
          phone: from,
          contactName: contactProfile ? waName(contactProfile) : undefined,
          text,
        });
      }
    }

    // Instagram/Facebook: entry.messaging[]
    for (const event of asArray(entryRec.messaging)) {
      const e = asRecord(event);
      const senderId = String(asRecord(e.sender).id ?? '');
      const message = asRecord(e.message);
      const text = typeof message.text === 'string' ? message.text : '';
      if (text === '' || senderId === '') continue;
      const isInstagram = String(entryRec.id ?? '').startsWith('1784') || Array.isArray(asRecord(payload).object) === false && String(asRecord(payload).object ?? '') === 'instagram';
      out.push({
        channel: isInstagram ? 'Instagram' : 'Facebook',
        externalId: senderId,
        text,
      });
    }
  }
  return out;
}

/** n8n u otro sistema que ya normalice: {channel, externalId, name?, phone?, email?, text} */
export function normalizeGeneric(payload: unknown): NormalizedMessage[] {
  const p = asRecord(payload);
  const channel = p.channel as Channel;
  const allowed: Channel[] = ['WhatsApp', 'Instagram', 'Facebook', 'Telegram', 'Correo electrónico', 'Web'];
  if (!allowed.includes(channel)) return [];
  const text = typeof p.text === 'string' ? p.text : '';
  const externalId = typeof p.externalId === 'string' ? p.externalId : '';
  if (text === '' || externalId === '') return [];
  return [{
    channel,
    externalId,
    contactName: typeof p.name === 'string' ? p.name : undefined,
    phone: typeof p.phone === 'string' ? p.phone : undefined,
    email: typeof p.email === 'string' ? p.email : undefined,
    text,
  }];
}

/** Verificación de firma de Meta: X-Hub-Signature-256 = sha256=HMAC(secret, body) */
export function verifyMetaSignature(rawBody: Buffer, signatureHeader: string | undefined): boolean {
  if (!config.metaAppSecret || !signatureHeader) return false;
  const expected = 'sha256=' + createHmac('sha256', config.metaAppSecret).update(rawBody).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(signatureHeader);
  return a.length === b.length && timingSafeEqual(a, b);
}

export interface SendResult {
  delivered: boolean;
  detail: string;
}

/** Envía una respuesta por el canal correspondiente (API oficial). */
export async function sendChannelMessage(channel: Channel, externalId: string, text: string): Promise<SendResult> {
  const version = config.metaGraphVersion;
  try {
    if (channel === 'Telegram') {
      if (!config.telegramBotToken) return { delivered: false, detail: 'Telegram no configurado (falta TELEGRAM_BOT_TOKEN).' };
      const resp = await fetch(`https://api.telegram.org/bot${config.telegramBotToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: externalId, text }),
      });
      return resp.ok
        ? { delivered: true, detail: 'Telegram OK' }
        : { delivered: false, detail: `Telegram respondió ${resp.status}: ${(await resp.text()).slice(0, 160)}` };
    }

    if (channel === 'WhatsApp') {
      if (!config.metaAccessToken || !config.whatsappPhoneNumberId) {
        return { delivered: false, detail: 'WhatsApp no configurado (faltan META_ACCESS_TOKEN o WHATSAPP_PHONE_NUMBER_ID).' };
      }
      const resp = await fetch(`https://graph.facebook.com/${version}/${config.whatsappPhoneNumberId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.metaAccessToken}` },
        body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to: externalId, type: 'text', text: { body: text } }),
      });
      return resp.ok
        ? { delivered: true, detail: 'WhatsApp OK' }
        : { delivered: false, detail: `WhatsApp respondió ${resp.status}: ${(await resp.text()).slice(0, 160)}` };
    }

    if (channel === 'Instagram' || channel === 'Facebook') {
      const targetId = channel === 'Instagram' ? config.instagramUserId : config.facebookPageId;
      if (!config.metaAccessToken || !targetId) {
        return { delivered: false, detail: `${channel} no configurado (faltan META_ACCESS_TOKEN o ${channel === 'Instagram' ? 'INSTAGRAM_USER_ID' : 'FACEBOOK_PAGE_ID'}).` };
      }
      const resp = await fetch(`https://graph.facebook.com/${version}/${targetId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.metaAccessToken}` },
        body: JSON.stringify({ recipient: { id: externalId }, messaging_type: 'RESPONSE', message: { text } }),
      });
      return resp.ok
        ? { delivered: true, detail: `${channel} OK` }
        : { delivered: false, detail: `${channel} respondió ${resp.status}: ${(await resp.text()).slice(0, 160)}` };
    }

    if (channel === 'Web') {
      // El widget web no tiene "push": el visitante ve la respuesta al
      // consultar su conversación. El mensaje ya quedó en el historial.
      return { delivered: false, detail: 'Canal Web: la respuesta queda en el historial; el visitante la ve al abrir el chat.' };
    }

    return { delivered: false, detail: `Envío por ${channel} no implementado en esta etapa (recepción sí, por webhook).` };
  } catch (error) {
    return { delivered: false, detail: `Error de red hacia ${channel}: ${error instanceof Error ? error.message : String(error)}` };
  }
}
