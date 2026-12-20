import { useCallback, useEffect, useState } from 'react';
import {
  backendBaseUrl,
  backendConfigured,
  fetchIntegrationsStatus,
  type IntegrationsStatus,
} from '../services/backend';

/**
 * Panel de Integraciones: muestra el estado REAL de cada canal según
 * lo que responde el servidor (server/). Aquí no hay interruptores
 * decorativos: un canal aparece como "Configurado" solo cuando el
 * servidor tiene sus credenciales; si no, dice exactamente qué falta.
 */

interface IntegrationsProps {
  onToast: (text: string, kind: 'success' | 'error') => void;
}

interface ChannelCard {
  key: string;
  name: string;
  icon: string;
  description: string;
  webhookPath: string | null;
  needs: string;
}

const CHANNEL_CARDS: ChannelCard[] = [
  {
    key: 'whatsapp',
    name: 'WhatsApp',
    icon: '☎',
    description: 'Mensajes entrantes y respuestas desde la API oficial de WhatsApp Business (Cloud API).',
    webhookPath: '/webhooks/meta',
    needs: 'App de Meta para desarrolladores, token con whatsapp_business_messaging e ID de número de teléfono.',
  },
  {
    key: 'instagram',
    name: 'Instagram',
    icon: '◎',
    description: 'Mensajes directos de Instagram recibidos y respondidos vía la API de Meta.',
    webhookPath: '/webhooks/meta',
    needs: 'Cuenta profesional de Instagram vinculada a Meta, token con instagram_manage_messages e ID de usuario.',
  },
  {
    key: 'facebook',
    name: 'Facebook Messenger',
    icon: 'f',
    description: 'Conversaciones de la Página de Facebook (Messenger) vía la API de Meta.',
    webhookPath: '/webhooks/meta',
    needs: 'Página de Facebook, token con pages_messaging y ID de página.',
  },
  {
    key: 'telegram',
    name: 'Telegram',
    icon: '➤',
    description: 'Bot de Telegram: recibe mensajes del bot y puede responder usando su API.',
    webhookPath: '/webhooks/telegram',
    needs: 'Token del bot (de @BotFather) y un secreto de webhook.',
  },
  {
    key: 'web',
    name: 'Página web (widget)',
    icon: '▣',
    description: 'Formulario/chat en cualquier sitio web que envíe leads como contacto + conversación.',
    webhookPath: '/webhooks/web',
    needs: 'Tu servidor con Supabase configurado (no requiere credenciales de terceros).',
  },
  {
    key: 'n8n',
    name: 'n8n (webhooks)',
    icon: '⇄',
    description: 'Eventos salientes del CRM hacia tus automatizaciones en n8n, y mensajes entrantes normalizados desde n8n.',
    webhookPath: '/webhooks/n8n',
    needs: 'URL de un webhook de producción en tu n8n y el secreto compartido.',
  },
];

const AI_PROVIDERS: Array<{ key: string; name: string; detail: string }> = [
  { key: 'openai', name: 'OpenAI (ChatGPT)', detail: 'OPENAI_API_KEY' },
  { key: 'anthropic', name: 'Claude (Anthropic)', detail: 'ANTHROPIC_API_KEY' },
  { key: 'meta', name: 'Meta / Muse y modelos abiertos', detail: 'Endpoint compatible (META_AI_API_KEY + URL + modelo)' },
];

export default function Integrations({ onToast }: IntegrationsProps) {
  const configured = backendConfigured();
  const [status, setStatus] = useState<IntegrationsStatus | null>(null);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(configured);

  const refresh = useCallback(async () => {
    if (!configured) return;
    try {
      setStatus(await fetchIntegrationsStatus());
      setLoadError('');
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? `No se pudo contactar al servidor (${error.message}). Revisa que esté corriendo y que VITE_BACKEND_URL sea correcta.`
          : 'No se pudo contactar al servidor.',
      );
      setStatus(null);
    } finally {
      setLoading(false);
    }
  }, [configured]);

  useEffect(() => {
    if (!configured) return;
    let active = true;
    (async () => {
      try {
        const data = await fetchIntegrationsStatus();
        if (!active) return;
        setStatus(data);
        setLoadError('');
      } catch (error) {
        if (!active) return;
        setLoadError(
          error instanceof Error
            ? `No se pudo contactar al servidor (${error.message}). Revisa que esté corriendo y que VITE_BACKEND_URL sea correcta.`
            : 'No se pudo contactar al servidor.',
        );
        setStatus(null);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [configured]);

  async function copyWebhook(path: string) {
    try {
      await navigator.clipboard.writeText(`${backendBaseUrl()}${path}`);
      onToast('URL del webhook copiada al portapapeles.', 'success');
    } catch {
      onToast('No se pudo copiar automáticamente; copia la dirección manualmente.', 'error');
    }
  }

  function channelState(key: string): { label: string; tone: 'ok' | 'off' | 'unknown' } {
    if (!configured) return { label: 'Sin backend', tone: 'unknown' };
    if (loading && status === null) return { label: 'Consultando…', tone: 'unknown' };
    if (status === null) return { label: 'Sin conexión', tone: 'unknown' };
    const active = (status as unknown as Record<string, unknown>)[key] === true;
    return active
      ? { label: 'Configurado', tone: 'ok' }
      : { label: 'No configurado', tone: 'off' };
  }

  return (
    <section aria-label="Integraciones">
      <p className="module-intro">
        Las integraciones viven en el <strong>servidor</strong> del proyecto
        (<code>server/</code>): este sitio es estático y no puede guardar
        secretos ni recibir webhooks de forma segura. Aquí ves el estado real
        que reporta tu servidor; las credenciales se ponen solo en sus
        variables de entorno.
      </p>

      {!configured && (
        <div className="alert alert-error" role="alert">
          <strong>Backend no configurado en este despliegue.</strong> Define la
          variable <code>VITE_BACKEND_URL</code> con la dirección pública de tu
          servidor (ver <code>server/README.md</code>) y vuelve a desplegar.
          Mientras tanto, los canales siguen funcionando en modo simulado dentro
          del CRM.
        </div>
      )}

      {loadError !== '' && (
        <div className="alert alert-error" role="alert">
          {loadError}{' '}
          <button type="button" className="btn btn-secondary btn-small" onClick={() => { setLoading(true); void refresh(); }}>
            Reintentar
          </button>
        </div>
      )}

      {configured && (
        <div className="toolbar">
          <button type="button" className="btn btn-secondary" onClick={() => { setLoading(true); void refresh(); }} disabled={loading}>
            {loading ? 'Consultando…' : 'Actualizar estados'}
          </button>
          <span className="panel-subtitle">Servidor: {backendBaseUrl()}</span>
        </div>
      )}

      <div className="integration-grid">
        {CHANNEL_CARDS.map((card) => {
          const state = channelState(card.key);
          return (
            <article className="panel integration-card" key={card.key}>
              <div className="integration-head">
                <span className="kpi-icon" aria-hidden="true">{card.icon}</span>
                <div>
                  <h2>{card.name}</h2>
                  <span className={`badge badge-integration-${state.tone}`}>{state.label}</span>
                </div>
              </div>
              <p className="integration-desc">{card.description}</p>
              <p className="integration-needs"><strong>Para activarlo:</strong> {card.needs}</p>
              {card.webhookPath && configured && (
                <button
                  type="button"
                  className="btn btn-secondary btn-small"
                  onClick={() => void copyWebhook(card.webhookPath as string)}
                >
                  Copiar URL de webhook
                </button>
              )}
            </article>
          );
        })}

        <article className="panel integration-card">
          <div className="integration-head">
            <span className="kpi-icon" aria-hidden="true">✦</span>
            <div>
              <h2>Asistente de IA</h2>
              <span className="badge badge-channel">Solo responde con datos del CRM</span>
            </div>
          </div>
          <p className="integration-desc">
            Proveedores listos en el servidor. Elige uno con <code>AI_PROVIDER</code> en
            <code> server/.env</code>; el resto queda en espera de su clave.
          </p>
          <ul className="mini-list">
            {AI_PROVIDERS.map((provider) => {
              const active = status?.ai?.[provider.key] === true;
              return (
                <li key={provider.key}>
                  <span className="mini-name">{provider.name}</span>
                  <span className="mini-meta">
                    {active ? 'Configurado' : `Falta: ${provider.detail}`}
                  </span>
                </li>
              );
            })}
          </ul>
        </article>

        <article className="panel integration-card">
          <div className="integration-head">
            <span className="kpi-icon" aria-hidden="true">⚙</span>
            <div>
              <h2>MCP y API REST</h2>
              <span className="badge badge-channel">Para agentes y sistemas externos</span>
            </div>
          </div>
          <p className="integration-desc">
            El servidor incluye una <strong>API REST</strong> con claves por permisos
            (lectura / escritura / admin) y un <strong>servidor MCP</strong> con
            herramientas del CRM para agentes como Claude. Guías completas en
            <code> server/README.md</code>. Nunca entregues una clave con permisos
            “totales” salvo que sea para tu propio servidor: usa el permiso mínimo.
          </p>
        </article>
      </div>
    </section>
  );
}
