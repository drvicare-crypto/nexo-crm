import { useMemo, useState } from 'react';
import {
  LocalStorageCrmStorage,
  loadInitialData,
} from '../services/storage';
import {
  buildContact,
  buildOpportunity,
  validateContact,
  validateOpportunity,
  type ContactInput,
  type OpportunityInput,
} from '../services/validation';
import { newId } from '../utils/format';
import type {
  Channel,
  Contact,
  Conversation,
  ConversationStatus,
  CrmData,
  Opportunity,
  OpportunityStage,
  Priority,
} from '../types/models';

// Una sola instancia para toda la app (el navegador tiene un solo LocalStorage).
const storage = new LocalStorageCrmStorage();

/**
 * Lógica del negocio + estado global de la aplicación.
 *
 * Todos los módulos leen/escriben los datos a través de este hook.
 * Cada operación devuelve '' si salió bien, o un mensaje de error para
 * mostrarlo en la interfaz.
 *
 * `commit` es el único camino para cambiar datos: actualiza el estado de
 * React y guarda al instante en LocalStorage. Así, nunca puede haber una
 * pantalla "actualizada pero no guardada".
 */
export function useCrmData() {
  const [data, setData] = useState<CrmData>(() => {
    // `loadInitialData` usa los datos guardados si existen; solo siembra
    // datos de demostración en la primera ejecución.
    const { data: initial } = loadInitialData(storage);
    return initial;
  });
  const [storageError, setStorageError] = useState<string>(() => {
    // El error de lectura, si lo hubo, ya quedó registrado al cargar.
    return storage.lastError;
  });

  function commit(next: CrmData) {
    setData(next);
    const error = storage.save(next);
    if (error !== '') setStorageError(error);
  }

  // ---- Consultas derivadas (se calculan, no se almacenan) ----
  const contactById = useMemo(() => {
    const map = new Map<string, Contact>();
    for (const c of data.contacts) map.set(c.id, c);
    return map;
  }, [data.contacts]);

  const conversationsByContactId = useMemo(() => {
    const map = new Map<string, Conversation[]>();
    for (const conv of data.conversations) {
      const list = map.get(conv.contactId) ?? [];
      list.push(conv);
      map.set(conv.contactId, list);
    }
    return map;
  }, [data.conversations]);

  const opportunitiesByContactId = useMemo(() => {
    const map = new Map<string, Opportunity[]>();
    for (const opp of data.opportunities) {
      const list = map.get(opp.contactId) ?? [];
      list.push(opp);
      map.set(opp.contactId, list);
    }
    return map;
  }, [data.opportunities]);

  // ---- Contactos ----
  function addContact(input: ContactInput): string {
    const error = validateContact(input, data.contacts);
    if (error !== '') return error;
    const contact = buildContact(input, newId('contact'), new Date().toISOString());
    commit({ ...data, contacts: [contact, ...data.contacts] });
    return '';
  }

  function updateContact(id: string, input: ContactInput): string {
    const error = validateContact(input, data.contacts, id);
    if (error !== '') return error;
    commit({
      ...data,
      contacts: data.contacts.map((c) =>
        c.id === id ? buildContact(input, c.id, c.createdAt) : c,
      ),
    });
    return '';
  }

  // ---- Conversaciones ----
  function addConversation(input: {
    contactId: string;
    channel: Channel;
    priority: Priority;
    firstMessage: string;
  }): string {
    if (!input.contactId) return 'Selecciona un contacto para la conversación.';
    if (input.firstMessage.trim().length < 2) {
      return 'Escribe el primer mensaje de la conversación.';
    }
    const now = new Date().toISOString();
    const conversation: Conversation = {
      id: newId('conversation'),
      contactId: input.contactId,
      channel: input.channel,
      messages: [
        {
          id: newId('message'),
          sender: 'contact',
          body: input.firstMessage.trim(),
          createdAt: now,
        },
      ],
      lastMessageAt: now,
      status: 'abierta',
      priority: input.priority,
      tags: [],
    };
    commit({ ...data, conversations: [conversation, ...data.conversations] });
    return '';
  }

  function replyToConversation(conversationId: string, body: string): string {
    if (body.trim().length < 1) return 'Escribe una respuesta antes de enviar.';
    const now = new Date().toISOString();
    commit({
      ...data,
      conversations: data.conversations.map((conv) => {
        if (conv.id !== conversationId) return conv;
        return {
          ...conv,
          messages: [
            ...conv.messages,
            { id: newId('message'), sender: 'agent' as const, body: body.trim(), createdAt: now },
          ],
          lastMessageAt: now,
          // Regla de negocio: responder una conversación resuelta la
          // regresa a "pendiente" para que reciba seguimiento.
          status: conv.status === 'resuelta' ? 'pendiente' : conv.status,
        };
      }),
    });
    return '';
  }

  function changeConversationStatus(id: string, status: ConversationStatus) {
    commit({
      ...data,
      conversations: data.conversations.map((c) =>
        c.id === id ? { ...c, status } : c,
      ),
    });
  }

  function changeConversationPriority(id: string, priority: Priority) {
    commit({
      ...data,
      conversations: data.conversations.map((c) =>
        c.id === id ? { ...c, priority } : c,
      ),
    });
  }

  // ---- Oportunidades ----
  function addOpportunity(input: OpportunityInput): string {
    const error = validateOpportunity(input);
    if (error !== '') return error;
    const opportunity = buildOpportunity(input, newId('opportunity'), 'nuevo', new Date().toISOString());
    commit({ ...data, opportunities: [opportunity, ...data.opportunities] });
    return '';
  }

  function updateOpportunity(id: string, input: OpportunityInput): string {
    const error = validateOpportunity(input);
    if (error !== '') return error;
    commit({
      ...data,
      opportunities: data.opportunities.map((o) =>
        o.id === id
          ? buildOpportunity(input, o.id, o.stage, o.createdAt)
          : o,
      ),
    });
    return '';
  }

  function changeOpportunityStage(id: string, stage: OpportunityStage) {
    commit({
      ...data,
      opportunities: data.opportunities.map((o) =>
        o.id === id ? { ...o, stage } : o,
      ),
    });
  }

  return {
    data,
    storageError,
    setStorageError,
    contactById,
    conversationsByContactId,
    opportunitiesByContactId,
    addContact,
    updateContact,
    addConversation,
    replyToConversation,
    changeConversationStatus,
    changeConversationPriority,
    addOpportunity,
    updateOpportunity,
    changeOpportunityStage,
  };
}
