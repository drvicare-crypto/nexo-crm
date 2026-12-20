import 'dotenv/config';

/**
 * Configuración del servidor desde variables de entorno.
 * Todo es opcional a propósito: el servidor arranca igual y cada
 * integración se reporta como "no configurada" hasta tener su clave.
 */
function env(name: string): string {
  return (process.env[name] ?? '').trim();
}

export const config = {
  port: Number(env('PORT') || 8787),
  supabaseUrl: env('SUPABASE_URL'),
  supabaseServiceKey: env('SUPABASE_SERVICE_ROLE_KEY'),
  apiKeysRaw: env('CRM_API_KEYS'),

  telegramBotToken: env('TELEGRAM_BOT_TOKEN'),
  telegramWebhookSecret: env('TELEGRAM_WEBHOOK_SECRET'),

  metaAccessToken: env('META_ACCESS_TOKEN'),
  metaAppSecret: env('META_APP_SECRET'),
  metaVerifyToken: env('META_VERIFY_TOKEN'),
  whatsappPhoneNumberId: env('WHATSAPP_PHONE_NUMBER_ID'),
  instagramUserId: env('INSTAGRAM_USER_ID'),
  facebookPageId: env('FACEBOOK_PAGE_ID'),
  metaGraphVersion: env('META_GRAPH_VERSION') || 'v21.0',

  n8nWebhookUrl: env('N8N_WEBHOOK_URL'),
  n8nWebhookSecret: env('N8N_WEBHOOK_SECRET'),

  aiProvider: env('AI_PROVIDER').toLowerCase() || 'openai',
  openAiKey: env('OPENAI_API_KEY'),
  openAiModel: env('OPENAI_MODEL') || 'gpt-4o-mini',
  anthropicKey: env('ANTHROPIC_API_KEY'),
  anthropicModel: env('ANTHROPIC_MODEL') || 'claude-3-5-haiku-latest',
  metaAiKey: env('META_AI_API_KEY'),
  metaAiBaseUrl: env('META_AI_BASE_URL'),
  metaAiModel: env('META_AI_MODEL'),
};

export const supabaseConfigured = Boolean(
  config.supabaseUrl && config.supabaseServiceKey,
);

export interface ChannelStatus {
  telegram: boolean;
  whatsapp: boolean;
  instagram: boolean;
  facebook: boolean;
  web: boolean;
  n8n: boolean;
  ai: Record<string, boolean>;
}

/** Estado público (solo booleanos, jamás valores) para el panel del CRM. */
export function integrationStatus(): ChannelStatus {
  return {
    telegram: Boolean(config.telegramBotToken),
    whatsapp: Boolean(config.metaAccessToken && config.whatsappPhoneNumberId),
    instagram: Boolean(config.metaAccessToken && config.instagramUserId),
    facebook: Boolean(config.metaAccessToken && config.facebookPageId),
    // El widget web solo necesita la base de datos (formulario público).
    web: supabaseConfigured,
    n8n: Boolean(config.n8nWebhookUrl),
    ai: {
      openai: Boolean(config.openAiKey),
      anthropic: Boolean(config.anthropicKey),
      meta: Boolean(config.metaAiKey && config.metaAiBaseUrl && config.metaAiModel),
    },
  };
}
