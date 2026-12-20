import { useMemo, useState } from 'react';
import type {
  Contact,
  Opportunity,
  OpportunityStage,
} from '../types/models';
import { OPPORTUNITY_STAGES, STAGE_LABELS } from '../types/models';
import type { OpportunityInput } from '../services/validation';
import { formatDate, formatMoney } from '../utils/format';

interface PipelineProps {
  opportunities: Opportunity[];
  contacts: Contact[];
  contactById: Map<string, Contact>;
  onCreate: (input: OpportunityInput) => string;
  onUpdate: (id: string, input: OpportunityInput) => string;
  onChangeStage: (id: string, stage: OpportunityStage) => void;
  onToast: (text: string, kind: 'success' | 'error') => void;
}

const EMPTY_FORM = { name: '', contactId: '', valueText: '', notes: '' };

export default function Pipeline({
  opportunities,
  contacts,
  contactById,
  onCreate,
  onUpdate,
  onChangeStage,
  onToast,
}: PipelineProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');

  const byStage = useMemo(() => {
    const map = new Map<OpportunityStage, Opportunity[]>();
    for (const stage of OPPORTUNITY_STAGES) map.set(stage, []);
    for (const opp of opportunities) map.get(opp.stage)?.push(opp);
    // Más recientes primero dentro de cada columna.
    for (const list of map.values()) {
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    return map;
  }, [opportunities]);

  function openCreate() {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, contactId: contacts[0]?.id ?? '' });
    setFormError('');
    setFormOpen(true);
  }

  function openEdit(opp: Opportunity) {
    setEditingId(opp.id);
    setForm({
      name: opp.name,
      contactId: opp.contactId,
      valueText: String(opp.value),
      notes: opp.notes,
    });
    setFormError('');
    setFormOpen(true);
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const error =
      editingId !== null ? onUpdate(editingId, form) : onCreate(form);
    if (error !== '') {
      setFormError(error);
      onToast(error, 'error');
      return;
    }
    onToast(
      editingId !== null
        ? 'Oportunidad actualizada correctamente.'
        : 'Oportunidad creada en “Nuevo prospecto”.',
      'success',
    );
    setFormOpen(false);
    setFormError('');
  }

  return (
    <section aria-label="Pipeline comercial">
      <p className="module-intro">
        Mueve cada oportunidad entre etapas con el selector de la tarjeta. El
        panel general se actualiza automáticamente con los nuevos totales.
      </p>

      <div className="toolbar toolbar-end">
        <button type="button" className="btn btn-primary" onClick={openCreate}>
          + Nueva oportunidad
        </button>
      </div>

      {formOpen && (
        <form className="panel form-panel" onSubmit={handleSubmit} noValidate>
          <h2>{editingId !== null ? 'Editar oportunidad' : 'Crear oportunidad'}</h2>
          {formError !== '' && (
            <p className="alert alert-error" role="alert">{formError}</p>
          )}
          <div className="form-grid">
            <label className="field">
              <span>Nombre de la oportunidad *</span>
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Ej. Licencias anuales para el equipo"
              />
            </label>
            <label className="field">
              <span>Valor estimado (MXN) *</span>
              <input
                type="number"
                min="0"
                step="any"
                value={form.valueText}
                onChange={(e) => setForm({ ...form, valueText: e.target.value })}
                placeholder="Ej. 25000"
              />
            </label>
            <label className="field">
              <span>Contacto asociado *</span>
              <select
                value={form.contactId}
                onChange={(e) => setForm({ ...form, contactId: e.target.value })}
              >
                <option value="">Selecciona un contacto…</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>{c.fullName} — {c.company}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Notas</span>
              <input
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Contexto, próximos pasos…"
              />
            </label>
          </div>
          <div className="form-actions">
            <button type="submit" className="btn btn-primary">
              {editingId !== null ? 'Guardar cambios' : 'Crear oportunidad'}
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

      <div className="pipeline-board">
        {OPPORTUNITY_STAGES.map((stage) => {
          const items = byStage.get(stage) ?? [];
          const total = items.reduce((sum, o) => sum + o.value, 0);
          return (
            <section
              key={stage}
              className={`pipeline-column pipeline-column-${stage}`}
              aria-label={STAGE_LABELS[stage]}
            >
              <header className="pipeline-column-header">
                <h2>{STAGE_LABELS[stage]}</h2>
                <p>
                  {items.length} oport. · {formatMoney(total)}
                </p>
              </header>

              {items.length === 0 ? (
                <p className="empty-state empty-state-compact">
                  Sin oportunidades en esta etapa.
                </p>
              ) : (
                <ul className="pipeline-cards">
                  {items.map((opp) => {
                    const contact = contactById.get(opp.contactId);
                    return (
                      <li key={opp.id} className="opp-card">
                        <p className="opp-name">{opp.name}</p>
                        <p className="opp-contact">
                          {contact?.fullName ?? 'Contacto no encontrado'}
                          {contact ? ` · ${contact.company}` : ''}
                        </p>
                        <p className="opp-value">{formatMoney(opp.value)}</p>
                        <p className="opp-date">Creada el {formatDate(opp.createdAt)}</p>
                        {opp.notes !== '' && <p className="opp-notes">{opp.notes}</p>}

                        <label className="field field-inline opp-move">
                          <span>Mover a</span>
                          <select
                            value={opp.stage}
                            onChange={(e) => {
                              onChangeStage(opp.id, e.target.value as OpportunityStage);
                              onToast(
                                `“${opp.name}” se movió a ${STAGE_LABELS[e.target.value as OpportunityStage]}.`,
                                'success',
                              );
                            }}
                            aria-label={`Mover ${opp.name} a otra etapa`}
                          >
                            {OPPORTUNITY_STAGES.map((s) => (
                              <option key={s} value={s}>{STAGE_LABELS[s]}</option>
                            ))}
                          </select>
                        </label>

                        <button
                          type="button"
                          className="btn btn-secondary btn-small"
                          onClick={() => openEdit(opp)}
                        >
                          Editar
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </section>
  );
}
