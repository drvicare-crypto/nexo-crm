import { useMemo, useState } from 'react';
import type {
  Contact,
  ContactOrigin,
  Conversation,
  Opportunity,
} from '../types/models';
import { CONTACT_ORIGINS, STAGE_LABELS } from '../types/models';
import {
  contactToInput,
  type ContactInput,
} from '../services/validation';
import { formatDate, formatDateTime, formatMoney } from '../utils/format';
import { ChannelBadge, StatusBadge } from './Badges';

interface ContactsProps {
  contacts: Contact[];
  conversationsByContactId: Map<string, Conversation[]>;
  opportunitiesByContactId: Map<string, Opportunity[]>;
  onAdd: (input: ContactInput) => string;
  onUpdate: (id: string, input: ContactInput) => string;
  onToast: (text: string, kind: 'success' | 'error') => void;
  onGoConversations: () => void;
  onGoPipeline: () => void;
}

const EMPTY_INPUT: ContactInput = {
  fullName: '',
  email: '',
  phone: '',
  company: '',
  origin: 'WhatsApp',
  tagsText: '',
  notes: '',
};

export default function Contacts({
  contacts,
  conversationsByContactId,
  opportunitiesByContactId,
  onAdd,
  onUpdate,
  onToast,
  onGoConversations,
  onGoPipeline,
}: ContactsProps) {
  const [search, setSearch] = useState('');
  const [originFilter, setOriginFilter] = useState<'todos' | ContactOrigin>('todos');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ContactInput>(EMPTY_INPUT);
  const [formError, setFormError] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts.filter((c) => {
      if (originFilter !== 'todos' && c.origin !== originFilter) return false;
      if (q === '') return true;
      return (
        c.fullName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.company.toLowerCase().includes(q)
      );
    });
  }, [contacts, search, originFilter]);

  const selected = contacts.find((c) => c.id === selectedId) ?? null;
  const selectedConversations = selected
    ? [...(conversationsByContactId.get(selected.id) ?? [])].sort((a, b) =>
        b.lastMessageAt.localeCompare(a.lastMessageAt),
      )
    : [];
  const selectedOpportunities = selected
    ? opportunitiesByContactId.get(selected.id) ?? []
    : [];

  function openCreate() {
    setEditingId(null);
    setForm(EMPTY_INPUT);
    setFormError('');
    setFormOpen(true);
  }

  function openEdit(contact: Contact) {
    setEditingId(contact.id);
    setForm(contactToInput(contact));
    setFormError('');
    setFormOpen(true);
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const error =
      editingId !== null ? onUpdate(editingId, form) : onAdd(form);
    if (error !== '') {
      setFormError(error);
      onToast(error, 'error');
      return;
    }
    onToast(
      editingId !== null
        ? 'Contacto actualizado correctamente.'
        : 'Contacto registrado correctamente.',
      'success',
    );
    setFormOpen(false);
    setFormError('');
  }

  function setField<K extends keyof ContactInput>(key: K, value: ContactInput[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  return (
    <section aria-label="Gestión de contactos">
      <p className="module-intro">
        Registra clientes y prospectos, busca por nombre o empresa y consulta
        sus conversaciones y oportunidades asociadas.
      </p>

      <div className="toolbar">
        <label className="field field-grow">
          <span>Buscar</span>
          <input
            type="search"
            placeholder="Nombre, correo o empresa…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <label className="field">
          <span>Canal de origen</span>
          <select
            value={originFilter}
            onChange={(e) =>
              setOriginFilter(e.target.value as 'todos' | ContactOrigin)
            }
          >
            <option value="todos">Todos</option>
            {CONTACT_ORIGINS.map((origin) => (
              <option key={origin} value={origin}>{origin}</option>
            ))}
          </select>
        </label>
        <button type="button" className="btn btn-primary" onClick={openCreate}>
          + Nuevo contacto
        </button>
      </div>

      {formOpen && (
        <form className="panel form-panel" onSubmit={handleSubmit} noValidate>
          <h2>{editingId !== null ? 'Editar contacto' : 'Registrar contacto nuevo'}</h2>
          {formError !== '' && (
            <p className="alert alert-error" role="alert">{formError}</p>
          )}
          <div className="form-grid">
            <label className="field">
              <span>Nombre completo *</span>
              <input value={form.fullName} onChange={(e) => setField('fullName', e.target.value)} placeholder="Ej. María Hernández" />
            </label>
            <label className="field">
              <span>Correo electrónico *</span>
              <input type="email" value={form.email} onChange={(e) => setField('email', e.target.value)} placeholder="nombre@ejemplo.com" />
            </label>
            <label className="field">
              <span>Teléfono (opcional)</span>
              <input value={form.phone} onChange={(e) => setField('phone', e.target.value)} placeholder="55 0000 0000" />
            </label>
            <label className="field">
              <span>Empresa *</span>
              <input value={form.company} onChange={(e) => setField('company', e.target.value)} placeholder="Nombre de la empresa" />
            </label>
            <label className="field">
              <span>Canal de origen</span>
              <select value={form.origin} onChange={(e) => setField('origin', e.target.value as ContactOrigin)}>
                {CONTACT_ORIGINS.map((origin) => (
                  <option key={origin} value={origin}>{origin}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Etiquetas (separadas por coma)</span>
              <input value={form.tagsText} onChange={(e) => setField('tagsText', e.target.value)} placeholder="prospecto, cliente frecuente" />
            </label>
            <label className="field field-full">
              <span>Notas</span>
              <textarea rows={3} value={form.notes} onChange={(e) => setField('notes', e.target.value)} placeholder="Contexto útil sobre este contacto…" />
            </label>
          </div>
          <div className="form-actions">
            <button type="submit" className="btn btn-primary">
              {editingId !== null ? 'Guardar cambios' : 'Guardar contacto'}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => { setFormOpen(false); setFormError(''); }}
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      <div className="contacts-layout">
        <article className="panel panel-flush">
          <div className="panel-header panel-header-pad">
            <h2>{filtered.length} contacto{filtered.length === 1 ? '' : 's'}</h2>
            <span className="panel-subtitle">Haz clic en un contacto para ver el detalle</span>
          </div>
          {filtered.length === 0 ? (
            <p className="empty-state">
              No se encontraron contactos con ese criterio. Prueba con otro texto o limpia el filtro de origen.
            </p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Contacto</th>
                    <th>Empresa</th>
                    <th>Origen</th>
                    <th>Registro</th>
                    <th aria-label="Acciones" />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((contact) => (
                    <tr
                      key={contact.id}
                      className={contact.id === selectedId ? 'row-selected' : ''}
                      onClick={() => setSelectedId(contact.id)}
                    >
                      <td>
                        <span className="cell-name">{contact.fullName}</span>
                        <span className="cell-sub">{contact.email}</span>
                      </td>
                      <td>{contact.company}</td>
                      <td><ChannelBadge channel={contact.origin} /></td>
                      <td>{formatDate(contact.createdAt)}</td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-secondary btn-small"
                          onClick={(e) => { e.stopPropagation(); openEdit(contact); }}
                        >
                          Editar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </article>

        <article className="panel" aria-label="Detalle del contacto">
          {selected === null ? (
            <>
              <h2>Detalle del contacto</h2>
              <p className="empty-state">Selecciona un contacto de la lista para ver su información completa, conversaciones y oportunidades.</p>
            </>
          ) : (
            <>
              <div className="panel-header">
                <div>
                  <h2>{selected.fullName}</h2>
                  <p className="panel-subtitle">{selected.company} · Registrado el {formatDate(selected.createdAt)}</p>
                </div>
                <button type="button" className="btn btn-secondary btn-small" onClick={() => openEdit(selected)}>
                  Editar
                </button>
              </div>

              <dl className="detail-list">
                <div><dt>Correo</dt><dd>{selected.email}</dd></div>
                <div><dt>Teléfono</dt><dd>{selected.phone !== '' ? selected.phone : '—'}</dd></div>
                <div><dt>Canal de origen</dt><dd>{selected.origin}</dd></div>
                <div>
                  <dt>Etiquetas</dt>
                  <dd>{selected.tags.length > 0 ? selected.tags.map((t) => <span key={t} className="tag">{t}</span>) : '—'}</dd>
                </div>
                <div><dt>Notas</dt><dd>{selected.notes !== '' ? selected.notes : '—'}</dd></div>
              </dl>

              <h3 className="detail-section-title">Conversaciones asociadas ({selectedConversations.length})</h3>
              {selectedConversations.length === 0 ? (
                <p className="empty-state">Este contacto aún no tiene conversaciones.</p>
              ) : (
                <ul className="mini-list">
                  {selectedConversations.map((conv) => (
                    <li key={conv.id}>
                      <span>
                        <ChannelBadge channel={conv.channel} />{' '}
                        <StatusBadge status={conv.status} />
                      </span>
                      <span className="mini-meta">Último mensaje: {formatDateTime(conv.lastMessageAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
              <button type="button" className="btn btn-ghost btn-small" onClick={onGoConversations}>
                Ir a la bandeja de conversaciones →
              </button>

              <h3 className="detail-section-title">Oportunidades asociadas ({selectedOpportunities.length})</h3>
              {selectedOpportunities.length === 0 ? (
                <p className="empty-state">Este contacto aún no tiene oportunidades comerciales.</p>
              ) : (
                <ul className="mini-list">
                  {selectedOpportunities.map((opp) => (
                    <li key={opp.id}>
                      <span className="mini-name">{opp.name}</span>
                      <span className="mini-meta">
                        {STAGE_LABELS[opp.stage]} · {formatMoney(opp.value)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <button type="button" className="btn btn-ghost btn-small" onClick={onGoPipeline}>
                Ir al pipeline comercial →
              </button>
            </>
          )}
        </article>
      </div>
    </section>
  );
}
