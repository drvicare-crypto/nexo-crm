import { useEffect, useMemo, useState } from 'react';
import type {
  Channel,
  Contact,
  Conversation,
  ConversationStatus,
  Priority,
} from '../types/models';
import {
  CHANNELS,
  CONVERSATION_STATUSES,
  PRIORITIES,
} from '../types/models';
import { formatDateTime } from '../utils/format';
import { ChannelBadge, PriorityBadge, StatusBadge } from './Badges';

interface ConversationsProps {
  conversations: Conversation[];
  contacts: Contact[];
  contactById: Map<string, Contact>;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onReply: (conversationId: string, body: string) => string;
  onChangeStatus: (id: string, status: ConversationStatus) => void;
  onChangePriority: (id: string, priority: Priority) => void;
  onCreate: (input: {
    contactId: string;
    channel: Channel;
    priority: Priority;
    firstMessage: string;
  }) => string;
  onToast: (text: string, kind: 'success' | 'error') => void;
}

const STATUS_LABELS: Record<ConversationStatus, string> = {
  abierta: 'Abierta',
  pendiente: 'Pendiente',
  resuelta: 'Resuelta',
};

export default function Conversations({
  conversations,
  contacts,
  contactById,
  selectedId,
  onSelect,
  onReply,
  onChangeStatus,
  onChangePriority,
  onCreate,
  onToast,
}: ConversationsProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'todas' | ConversationStatus>('todas');
  const [channelFilter, setChannelFilter] = useState<'todos' | Channel>('todos');
  const [replyText, setReplyText] = useState('');

  const [newOpen, setNewOpen] = useState(false);
  const [newContactId, setNewContactId] = useState('');
  const [newChannel, setNewChannel] = useState<Channel>('WhatsApp');
  const [newPriority, setNewPriority] = useState<Priority>('media');
  const [newFirstMessage, setNewFirstMessage] = useState('');
  const [newError, setNewError] = useState('');

  const sorted = useMemo(
    () =>
      [...conversations].sort((a, b) =>
        b.lastMessageAt.localeCompare(a.lastMessageAt),
      ),
    [conversations],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sorted.filter((conv) => {
      if (statusFilter !== 'todas' && conv.status !== statusFilter) return false;
      if (channelFilter !== 'todos' && conv.channel !== channelFilter) return false;
      if (q === '') return true;
      const contact = contactById.get(conv.contactId);
      const last = conv.messages[conv.messages.length - 1];
      return (
        contact?.fullName.toLowerCase().includes(q) ||
        contact?.company.toLowerCase().includes(q) ||
        last?.body.toLowerCase().includes(q)
      );
    });
  }, [sorted, search, statusFilter, channelFilter, contactById]);

  const selected = conversations.find((c) => c.id === selectedId) ?? null;
  const selectedContact = selected ? contactById.get(selected.contactId) : undefined;

  // Si no hay selección válida, se selecciona automáticamente la primera.
  useEffect(() => {
    if (selected === null && filtered.length > 0) {
      onSelect(filtered[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, filtered.length]);

  function handleReply(event: React.FormEvent) {
    event.preventDefault();
    if (selected === null) return;
    const error = onReply(selected.id, replyText);
    if (error !== '') {
      onToast(error, 'error');
      return;
    }
    setReplyText('');
    onToast('Respuesta guardada en la conversación (simulada, no enviada).', 'success');
  }

  function openNewConversation(contactId?: string) {
    setNewContactId(contactId ?? contacts[0]?.id ?? '');
    setNewChannel('WhatsApp');
    setNewPriority('media');
    setNewFirstMessage('');
    setNewError('');
    setNewOpen(true);
  }

  function handleCreate(event: React.FormEvent) {
    event.preventDefault();
    const error = onCreate({
      contactId: newContactId,
      channel: newChannel,
      priority: newPriority,
      firstMessage: newFirstMessage,
    });
    if (error !== '') {
      setNewError(error);
      onToast(error, 'error');
      return;
    }
    setNewOpen(false);
    setNewError('');
    onToast('Conversación nueva creada correctamente.', 'success');
  }

  return (
    <section aria-label="Bandeja de conversaciones">
      <p className="module-intro">
        Bandeja simulada: los canales WhatsApp, Instagram, Facebook, Telegram y
        correo <strong>no están conectados</strong>. Nada se envía a plataformas
        externas; todo se guarda en este navegador.
      </p>

      {newOpen && (
        <form className="panel form-panel" onSubmit={handleCreate} noValidate>
          <h2>Registrar nueva conversación</h2>
          {newError !== '' && <p className="alert alert-error" role="alert">{newError}</p>}
          <div className="form-grid">
            <label className="field">
              <span>Contacto existente *</span>
              <select value={newContactId} onChange={(e) => setNewContactId(e.target.value)}>
                <option value="">Selecciona un contacto…</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>{c.fullName} — {c.company}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Canal (simulado)</span>
              <select value={newChannel} onChange={(e) => setNewChannel(e.target.value as Channel)}>
                {CHANNELS.map((ch) => <option key={ch} value={ch}>{ch}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Prioridad</span>
              <select value={newPriority} onChange={(e) => setNewPriority(e.target.value as Priority)}>
                {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </label>
            <label className="field field-full">
              <span>Primer mensaje del contacto *</span>
              <textarea
                rows={3}
                value={newFirstMessage}
                onChange={(e) => setNewFirstMessage(e.target.value)}
                placeholder="Escribe el mensaje inicial tal como llegaría por el canal simulado…"
              />
            </label>
          </div>
          <div className="form-actions">
            <button type="submit" className="btn btn-primary">Crear conversación</button>
            <button type="button" className="btn btn-secondary" onClick={() => setNewOpen(false)}>
              Cancelar
            </button>
          </div>
        </form>
      )}

      <div className="inbox-layout">
        {/* Columna 1: lista */}
        <article className="panel panel-flush inbox-list" aria-label="Lista de conversaciones">
          <div className="inbox-list-controls">
            <label className="field">
              <span>Buscar</span>
              <input
                type="search"
                placeholder="Contacto, empresa o texto…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            <div className="filter-row">
              <label className="field field-grow">
                <span>Estado</span>
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'todas' | ConversationStatus)}>
                  <option value="todas">Todos</option>
                  {CONVERSATION_STATUSES.map((s) => (
                    <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                  ))}
                </select>
              </label>
              <label className="field field-grow">
                <span>Canal</span>
                <select value={channelFilter} onChange={(e) => setChannelFilter(e.target.value as 'todos' | Channel)}>
                  <option value="todos">Todos</option>
                  {CHANNELS.map((ch) => <option key={ch} value={ch}>{ch}</option>)}
                </select>
              </label>
            </div>
            <button type="button" className="btn btn-primary btn-block" onClick={() => openNewConversation()}>
              + Nueva conversación
            </button>
          </div>

          {filtered.length === 0 ? (
            <p className="empty-state">No hay conversaciones con ese criterio de búsqueda/filtro.</p>
          ) : (
            <ul className="conversation-list">
              {filtered.map((conv) => {
                const contact = contactById.get(conv.contactId);
                const last = conv.messages[conv.messages.length - 1];
                return (
                  <li key={conv.id}>
                    <button
                      type="button"
                      className={
                        conv.id === selectedId
                          ? 'conversation-item conversation-item-active'
                          : 'conversation-item'
                      }
                      onClick={() => onSelect(conv.id)}
                      aria-current={conv.id === selectedId ? 'true' : undefined}
                    >
                      <span className="conversation-top">
                        <span className="conversation-name">
                          {contact?.fullName ?? 'Contacto no encontrado'}
                        </span>
                        <span className="conversation-date">
                          {formatDateTime(conv.lastMessageAt)}
                        </span>
                      </span>
                      <span className="conversation-preview">
                        {last ? `${last.sender === 'agent' ? 'Tú: ' : ''}${last.body}` : 'Sin mensajes'}
                      </span>
                      <span className="conversation-badges">
                        <ChannelBadge channel={conv.channel} />
                        <StatusBadge status={conv.status} />
                        <PriorityBadge priority={conv.priority} />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </article>

        {/* Columna 2: historial + respuesta */}
        <article className="panel inbox-thread" aria-label="Historial de la conversación">
          {selected === null || selectedContact === undefined ? (
            <p className="empty-state">Selecciona una conversación de la lista para ver su historial.</p>
          ) : (
            <>
              <div className="panel-header thread-header">
                <div>
                  <h2>{selectedContact.fullName}</h2>
                  <p className="panel-subtitle">
                    {selected.channel} · {selectedContact.company}
                  </p>
                </div>
                <div className="thread-controls">
                  <label className="field field-inline">
                    <span>Estado</span>
                    <select
                      value={selected.status}
                      onChange={(e) => {
                        onChangeStatus(selected.id, e.target.value as ConversationStatus);
                        onToast('Estado de la conversación actualizado.', 'success');
                      }}
                    >
                      {CONVERSATION_STATUSES.map((s) => (
                        <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                      ))}
                    </select>
                  </label>
                  <label className="field field-inline">
                    <span>Prioridad</span>
                    <select
                      value={selected.priority}
                      onChange={(e) => {
                        onChangePriority(selected.id, e.target.value as Priority);
                        onToast('Prioridad actualizada.', 'success');
                      }}
                    >
                      {PRIORITIES.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>

              <div className="thread-badges">
                <StatusBadge status={selected.status} />
                <PriorityBadge priority={selected.priority} />
                {selected.tags.map((tag) => (
                  <span key={tag} className="tag">{tag}</span>
                ))}
              </div>

              <ol className="message-list">
                {selected.messages.map((msg) => (
                  <li
                    key={msg.id}
                    className={
                      msg.sender === 'agent' ? 'message-row message-row-agent' : 'message-row'
                    }
                  >
                    <div className="bubble bubble-contact">
                      {msg.body}
                    </div>
                    <p className="message-meta">
                      {msg.sender === 'agent' ? 'Tú (respuesta simulada)' : selectedContact.fullName}
                      {' · '}
                      {formatDateTime(msg.createdAt)}
                    </p>
                  </li>
                ))}
              </ol>

              <form className="reply-form" onSubmit={handleReply}>
                <label className="field">
                  <span>Responder (simulado)</span>
                  <textarea
                    rows={3}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Escribe tu respuesta…"
                  />
                </label>
                <p className="simulated-note">
                  ⚠ Respuesta simulada: no se enviará ningún mensaje a {selected.channel}.
                  Solo se guardará en el historial local.
                  {selected.status === 'resuelta' &&
                    ' Esta conversación está resuelta: al responder pasará a “pendiente”.'}
                </p>
                <button type="submit" className="btn btn-primary" disabled={replyText.trim() === ''}>
                  Guardar respuesta simulada
                </button>
              </form>
            </>
          )}
        </article>

        {/* Columna 3: contacto */}
        <article className="panel inbox-contact" aria-label="Información del contacto">
          {selected === null || selectedContact === undefined ? (
            <p className="empty-state">Sin conversación seleccionada no hay contacto que mostrar.</p>
          ) : (
            <>
              <h2>Contacto</h2>
              <dl className="detail-list">
                <div><dt>Nombre</dt><dd>{selectedContact.fullName}</dd></div>
                <div><dt>Empresa</dt><dd>{selectedContact.company}</dd></div>
                <div><dt>Correo</dt><dd>{selectedContact.email}</dd></div>
                <div><dt>Teléfono</dt><dd>{selectedContact.phone !== '' ? selectedContact.phone : '—'}</dd></div>
                <div><dt>Origen</dt><dd>{selectedContact.origin}</dd></div>
                <div>
                  <dt>Etiquetas</dt>
                  <dd>{selectedContact.tags.length > 0 ? selectedContact.tags.map((t) => <span key={t} className="tag">{t}</span>) : '—'}</dd>
                </div>
                <div><dt>Notas</dt><dd>{selectedContact.notes !== '' ? selectedContact.notes : '—'}</dd></div>
              </dl>
              <button
                type="button"
                className="btn btn-secondary btn-block"
                onClick={() => openNewConversation(selectedContact.id)}
              >
                + Nueva conversación con este contacto
              </button>
            </>
          )}
        </article>
      </div>
    </section>
  );
}
