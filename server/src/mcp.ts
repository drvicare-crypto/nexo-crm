#!/usr/bin/env node
/**
 * Nexo CRM — Servidor MCP (Model Context Protocol).
 *
 * Pone los datos del CRM a disposición de agentes (Claude Desktop,
 * Cursor y cualquier cliente MCP) como herramientas tipadas:
 *
 *   crm.list_contacts / crm.search_contacts / crm.get_contact
 *   crm.create_contact
 *   crm.list_conversations / crm.get_conversation / crm.reply_conversation
 *   crm.list_opportunities / crm.create_opportunity / crm.move_opportunity
 *   crm.dashboard_stats
 *
 * Transporte: stdio (el cliente lanza este proceso). Es para uso LOCAL
 * del dueño del CRM: el proceso tiene acceso total porque corre en tu
 * máquina con tu .env — no lo expongas tal cual a internet. Para uso
 * remoto se recomienda el transporte HTTP con autenticación detrás de
 * un proxy (los permisos por herramienta se pueden restringir entonces).
 *
 * Uso:
 *   npm run build && npm run mcp        (o: npm run dev:mcp)
 * Configuración de ejemplo para un cliente MCP en server/README.md.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { supabaseConfigured } from './config.js';
import {
  addMessage,
  createContact,
  createOpportunity,
  dashboardStats,
  emitEvent,
  getContact,
  getConversation,
  listContacts,
  listConversations,
  listOpportunities,
  updateOpportunity,
} from './data.js';

if (!supabaseConfigured) {
  console.error(
    '[mcp] Supabase no está configurado. Copia server/.env.example como server/.env y completa SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY.',
  );
  process.exit(1);
}

const server = new McpServer({ name: 'nexo-crm', version: '0.1.0' });

function json(data: unknown) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }] };
}

server.tool(
  'crm.list_contacts',
  'Lista los contactos del CRM (clientes y prospectos).',
  { search: z.string().optional().describe('Texto para buscar por nombre, correo o empresa') },
  async ({ search }) => json({ contacts: await listContacts({ search }) }),
);

server.tool(
  'crm.search_contacts',
  'Busca contactos por nombre, correo electrónico o empresa.',
  { query: z.string().describe('Texto a buscar') },
  async ({ query }) => json({ contacts: await listContacts({ search: query }) }),
);

server.tool(
  'crm.get_contact',
  'Obtiene el detalle de un contacto y sus conversaciones/oportunidades.',
  { contactId: z.string() },
  async ({ contactId }) => {
    const contact = await getContact(contactId);
    if (!contact) return json({ error: 'Contacto no encontrado' });
    const [conversations, opportunities] = await Promise.all([
      listConversations(),
      listOpportunities({ contactId }),
    ]);
    return json({
      contact,
      conversations: conversations.filter((c) => c.contactId === contactId),
      opportunities,
    });
  },
);

server.tool(
  'crm.create_contact',
  'Crea un contacto nuevo en el CRM. Falla si el correo ya existe.',
  {
    fullName: z.string(),
    email: z.string(),
    company: z.string(),
    phone: z.string().optional(),
    origin: z.string().optional(),
    notes: z.string().optional(),
  },
  async (input) => {
    const existing = await listContacts({ search: input.email });
    if (existing.some((c) => c.email.toLowerCase() === input.email.toLowerCase())) {
      return json({ error: `Ya existe un contacto con el correo ${input.email}` });
    }
    const contact = await createContact(input as never);
    emitEvent('contact.created', { contact, channel: contact.origin, via: 'mcp' });
    return json({ contact });
  },
);

server.tool(
  'crm.list_conversations',
  'Lista conversaciones recientes del CRM; filtra por estado (abierta|pendiente|resuelta) o canal.',
  {
    status: z.enum(['abierta', 'pendiente', 'resuelta']).optional(),
    channel: z.string().optional(),
  },
  async ({ status, channel }) => json({ conversations: await listConversations({ status, channel }) }),
);

server.tool(
  'crm.get_conversation',
  'Lee una conversación completa con su historial de mensajes.',
  { conversationId: z.string() },
  async ({ conversationId }) => {
    const conversation = await getConversation(conversationId);
    return conversation ? json({ conversation }) : json({ error: 'Conversación no encontrada' });
  },
);

server.tool(
  'crm.reply_conversation',
  'Registra una respuesta del equipo en una conversación. Ojo: por MCP solo queda en el CRM; el envío al canal externo lo hace el servidor HTTP cuando está configurado.',
  { conversationId: z.string(), body: z.string() },
  async ({ conversationId, body }) => {
    const updated = await addMessage(conversationId, 'agent', body);
    if (!updated) return json({ error: 'Conversación no encontrada' });
    emitEvent('message.sent', { conversationId, text: body, via: 'mcp' });
    return json({ conversation: updated });
  },
);

server.tool(
  'crm.list_opportunities',
  'Lista oportunidades comerciales; filtra por etapa o por contacto.',
  {
    stage: z.enum(['nuevo', 'contactado', 'negociacion', 'ganado', 'perdido']).optional(),
    contactId: z.string().optional(),
  },
  async ({ stage, contactId }) => json({ opportunities: await listOpportunities({ stage, contactId }) }),
);

server.tool(
  'crm.create_opportunity',
  'Crea una oportunidad comercial (nace en etapa "nuevo").',
  {
    name: z.string(),
    contactId: z.string(),
    value: z.number().nonnegative(),
    notes: z.string().optional(),
  },
  async (input) => {
    const opportunity = await createOpportunity(input);
    emitEvent('opportunity.created', { opportunity, via: 'mcp' });
    return json({ opportunity });
  },
);

server.tool(
  'crm.move_opportunity',
  'Cambia la etapa de una oportunidad: nuevo, contactado, negociacion, ganado o perdido.',
  {
    opportunityId: z.string(),
    stage: z.enum(['nuevo', 'contactado', 'negociacion', 'ganado', 'perdido']),
  },
  async ({ opportunityId, stage }) => {
    const opportunity = await updateOpportunity(opportunityId, { stage });
    if (!opportunity) return json({ error: 'Oportunidad no encontrada' });
    emitEvent('opportunity.stage_changed', { opportunity, via: 'mcp' });
    return json({ opportunity });
  },
);

server.tool(
  'crm.dashboard_stats',
  'Indicadores actuales del negocio: contactos, conversaciones por estado, oportunidades activas y su valor.',
  {},
  async () => json({ stats: await dashboardStats() }),
);

const transport = new StdioServerTransport();
await server.connect(transport);
console.error('[mcp] Nexo CRM MCP listo (stdio). Herramientas: crm.*');
