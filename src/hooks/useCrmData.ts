import { useEffect, useMemo, useState } from 'react';
import {
  LocalStorageCrmStorage,
  loadInitialData,
  type CrmStorage,
} from '../services/storage';
import { SupabaseCrmStorage } from '../services/supabaseStorage';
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

/**
 * Selección del almacenamiento:
 *  - Si existen VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY (variables de
 *    entorno, ver `.env.example`), los datos viven en Supabase y se comparten.
 *  - Si no, se usa LocalStorage (cada navegador con su copia).
 * Cambiar de modo no requiere tocar ningún componente.
 */
export type StorageMode = 'supabase' | 'local';

function createStorage(): { storage: CrmStorage; mode: StorageMode } {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  if (url && anonKey) {
    return { storage: new SupabaseCrmStorage(url, anonKey), mode: 'supabase' };
  }
  return { storage: new LocalStorageCrmStorage(), mode: 'local' };
}

const selected = createStorage();
const storage = selected.storage;
const storageMode = selected.mode;

/**
 * Lógica del negocio + estado global de la aplicación.
 *
 * La carga es ASÍNCRONA (Supabase responde por red), por eso `data` empieza
 * en null y `ready` indica que ya se puede mostrar la interfaz.
 *
 * `commit` es el único camino para cambiar datos: actualiza el estado de
 * React y guarda en el almacenamiento elegido. Cada operación devuelve ''
 * si salió bien, o un mensaje de error para mostrarlo en la interfaz.
 */
export function useCrmData() {
  const [data, setData] = useState<CrmData | null>(null);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState<string>('');

  useEffect(() => {
    let active = true;
    loadInitialData(storage).then(({ data: initial, loadError }) => {
      if (!active) return;
      setData(initial);
      if (loadError !== '') setStorageError(loadError);
      setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  function commit(next: CrmData) {
    setData(next);
    void storage.save(next).then((error) => {
      if (error !== '') setStorageError(error);
    });
  }

  const loadingError = 'La aplicación todavía está cargando los datos…';

  // ---- Consultas derivadas (se calculan, no se almacenan) ----
  const contactById = useMemo(() => {
    const map = new Map<string, Contact>();
    for (const c of data?.contacts ?? []) map.set(c.id, c);
    return map;
  }, [data]);

  const conversationsByContactId = useMemo(() => {
    const map = new Map<string, Conversation[]>();
    for (const conv of data?.conversations ?? []) {
      const list = map.get(conv.contactId) ?? [];
      list.push(conv);
      map.set(conv.contactId, list);
    }
    return map;
  }, [data]);

  const opportunitiesByContactId = useMemo(() => {
    const map = new Map<string, Opportunity[]>();
    for (const opp of data?.opportunities ?? []) {
      const list = map.get(opp.contactId) ?? [];
      list.push(opp);
      map.set(opp.contactId, list);
    }
    return map;
  }, [data]);

  // ---- Contactos ----
  function addContact(input: ContactInput): string {
    if (data === null) return loadingError;
    const error = validateContact(input, data.contacts);
    if (error !== '') return error;
    const contact = buildContact(input, newId('contact'), new Date().toISOString());
    commit({ ...data, contacts: [contact, ...data.contacts] });
    return '';
  }

  function updateContact(id: string, input: ContactInput): string {
    if (data === null) return loadingError;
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
    if (data === null) return loadingError;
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
    if (data === null) return loadingError;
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
    if (data === null) return;
    commit({
      ...data,
      conversations: data.conversations.map((c) =>
        c.id === id ? { ...c, status } : c,
      ),
    });
  }

  function changeConversationPriority(id: string, priority: Priority) {
    if (data === null) return;
    commit({
      ...data,
      conversations: data.conversations.map((c) =>
        c.id === id ? { ...c, priority } : c,
      ),
    });
  }

  // ---- Oportunidades ----
  function addOpportunity(input: OpportunityInput): string {
    if (data === null) return loadingError;
    const error = validateOpportunity(input);
    if (error !== '') return error;
    const opportunity = buildOpportunity(input, newId('opportunity'), 'nuevo', new Date().toISOString());
    commit({ ...data, opportunities: [opportunity, ...data.opportunities] });
    return '';
  }

  function updateOpportunity(id: string, input: OpportunityInput): string {
    if (data === null) return loadingError;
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
    if (data === null) return;
    commit({
      ...data,
      opportunities: data.opportunities.map((o) =>
        o.id === id ? { ...o, stage } : o,
      ),
    });
  }

  return {
    data,
    ready,
    storageMode,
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
