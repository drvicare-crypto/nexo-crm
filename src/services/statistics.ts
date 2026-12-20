import { ACTIVE_STAGES, type CrmData, type OpportunityStage } from '../types/models';

/**
 * Indicadores del dashboard.
 * Todo se CALCULA desde los datos reales del CRM en cada render;
 * nunca se guardan números "congelados".
 */
export interface DashboardStats {
  totalContacts: number;
  openConversations: number;
  pendingConversations: number;
  resolvedConversations: number;
  activeOpportunities: number;
  activeOpportunitiesValue: number;
  opportunitiesByStage: Record<OpportunityStage, number>;
  valueByStage: Record<OpportunityStage, number>;
}

export function computeDashboardStats(data: CrmData): DashboardStats {
  const byStage: Record<OpportunityStage, number> = {
    nuevo: 0,
    contactado: 0,
    negociacion: 0,
    ganado: 0,
    perdido: 0,
  };
  const valueByStage: Record<OpportunityStage, number> = {
    nuevo: 0,
    contactado: 0,
    negociacion: 0,
    ganado: 0,
    perdido: 0,
  };

  for (const opp of data.opportunities) {
    byStage[opp.stage] += 1;
    valueByStage[opp.stage] += opp.value;
  }

  const active = data.opportunities.filter((o) =>
    ACTIVE_STAGES.includes(o.stage),
  );

  return {
    totalContacts: data.contacts.length,
    openConversations: data.conversations.filter((c) => c.status === 'abierta')
      .length,
    pendingConversations: data.conversations.filter(
      (c) => c.status === 'pendiente',
    ).length,
    resolvedConversations: data.conversations.filter(
      (c) => c.status === 'resuelta',
    ).length,
    activeOpportunities: active.length,
    activeOpportunitiesValue: active.reduce((sum, o) => sum + o.value, 0),
    opportunitiesByStage: byStage,
    valueByStage,
  };
}
