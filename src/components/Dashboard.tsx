import { useMemo } from 'react';
import { computeDashboardStats } from '../services/statistics';
import { formatDateTime, formatMoney } from '../utils/format';
import {
  OPPORTUNITY_STAGES,
  STAGE_LABELS,
  type Contact,
  type CrmData,
} from '../types/models';
import { ChannelBadge, PriorityBadge, StatusBadge } from './Badges';

interface DashboardProps {
  data: CrmData;
  contactById: Map<string, Contact>;
  onOpenConversation: (conversationId: string) => void;
  onGoPipeline: () => void;
}

interface Kpi {
  label: string;
  value: string;
  detail: string;
  icon: string;
}

export default function Dashboard({
  data,
  contactById,
  onOpenConversation,
  onGoPipeline,
}: DashboardProps) {
  const stats = useMemo(() => computeDashboardStats(data), [data]);

  const recentConversations = useMemo(
    () =>
      [...data.conversations]
        .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt))
        .slice(0, 5),
    [data.conversations],
  );

  const maxStageCount = Math.max(
    1,
    ...OPPORTUNITY_STAGES.map((s) => stats.opportunitiesByStage[s]),
  );

  const kpis: Kpi[] = [
    { label: 'Contactos registrados', value: String(stats.totalContacts), detail: 'Personas y empresas en el CRM', icon: '☺' },
    { label: 'Conversaciones abiertas', value: String(stats.openConversations), detail: 'Necesitan atención ahora', icon: '✉' },
    { label: 'Conversaciones pendientes', value: String(stats.pendingConversations), detail: 'En espera de respuesta o acción', icon: '◷' },
    { label: 'Conversaciones resueltas', value: String(stats.resolvedConversations), detail: 'Casos cerrados correctamente', icon: '✓' },
    { label: 'Oportunidades activas', value: String(stats.activeOpportunities), detail: 'En nuevo, contactado o negociación', icon: '▤' },
    { label: 'Valor estimado activo', value: formatMoney(stats.activeOpportunitiesValue), detail: 'Suma de oportunidades activas (MXN)', icon: '$' },
  ];

  return (
    <section aria-label="Panel general">
      <p className="module-intro">
        Todos los indicadores se calculan automáticamente desde los contactos,
        conversaciones y oportunidades guardados en el CRM.
      </p>

      <div className="kpi-grid">
        {kpis.map((kpi) => (
          <article className="kpi-card" key={kpi.label}>
            <span className="kpi-icon" aria-hidden="true">{kpi.icon}</span>
            <p className="kpi-value">{kpi.value}</p>
            <p className="kpi-label">{kpi.label}</p>
            <p className="kpi-detail">{kpi.detail}</p>
          </article>
        ))}
      </div>

      <div className="dashboard-grid">
        <article className="panel">
          <div className="panel-header">
            <h2>Conversaciones recientes</h2>
            <span className="panel-subtitle">Últimos mensajes recibidos</span>
          </div>
          {recentConversations.length === 0 ? (
            <p className="empty-state">Todavía no hay conversaciones registradas.</p>
          ) : (
            <ul className="recent-list">
              {recentConversations.map((conv) => {
                const contact = contactById.get(conv.contactId);
                const last = conv.messages[conv.messages.length - 1];
                return (
                  <li key={conv.id}>
                    <button
                      type="button"
                      className="recent-item"
                      onClick={() => onOpenConversation(conv.id)}
                    >
                      <span className="recent-main">
                        <span className="recent-name">
                          {contact?.fullName ?? 'Contacto no encontrado'}
                        </span>
                        <span className="recent-preview">
                          {last
                            ? `${last.sender === 'agent' ? 'Tú: ' : ''}${last.body}`
                            : 'Sin mensajes'}
                        </span>
                        <span className="recent-meta">
                          {formatDateTime(conv.lastMessageAt)}
                        </span>
                      </span>
                      <span className="recent-badges">
                        <ChannelBadge channel={conv.channel} />
                        <StatusBadge status={conv.status} />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </article>

        <article className="panel">
          <div className="panel-header">
            <h2>Resumen del pipeline</h2>
            <button type="button" className="btn btn-secondary btn-small" onClick={onGoPipeline}>
              Ir al pipeline
            </button>
          </div>
          <ul className="stage-summary">
            {OPPORTUNITY_STAGES.map((stage) => {
              const count = stats.opportunitiesByStage[stage];
              const width = Math.round((count / maxStageCount) * 100);
              return (
                <li key={stage}>
                  <div className="stage-summary-top">
                    <span>{STAGE_LABELS[stage]}</span>
                    <span>
                      {count} · {formatMoney(stats.valueByStage[stage])}
                    </span>
                  </div>
                  <div className="stage-bar-track" aria-hidden="true">
                    <div
                      className={`stage-bar stage-bar-${stage}`}
                      style={{ width: `${width}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="rail-note">
            <PriorityBadge priority="alta" />
            <span>Prioriza las conversaciones marcadas en <strong>alta</strong> dentro de la bandeja.</span>
          </div>
        </article>
      </div>
    </section>
  );
}
