/**
 * Cliente del backend de integraciones (carpeta server/).
 *
 * La interfaz es un sitio ESTÁTICO (GitHub Pages): no puede guardar
 * secretos ni recibir webhooks. Por eso las integraciones viven en el
 * servidor y desde aquí solo se consulta su estado y el asistente IA.
 *
 * VITE_BACKEND_URL: dirección pública del servidor (https://…).
 * VITE_BACKEND_API_KEY: clave API (solo local/demo; en producción se
 * debe usar sesión de usuario en lugar de una clave en el navegador).
 */

const BASE = ((import.meta.env.VITE_BACKEND_URL as string | undefined) ?? '')
  .trim()
  .replace(/\/$/, '');

const API_KEY = ((import.meta.env.VITE_BACKEND_API_KEY as string | undefined) ?? '').trim();

export function backendConfigured(): boolean {
  return BASE !== '';
}

export function backendBaseUrl(): string {
  return BASE;
}

export interface IntegrationsStatus {
  telegram: boolean;
  whatsapp: boolean;
  instagram: boolean;
  facebook: boolean;
  web: boolean;
  n8n: boolean;
  ai: Record<string, boolean>;
}

export async function fetchIntegrationsStatus(): Promise<IntegrationsStatus> {
  const resp = await fetch(`${BASE}/api/integrations/status`);
  if (!resp.ok) throw new Error(`El servidor respondió ${resp.status}`);
  const json = (await resp.json()) as { integrations: IntegrationsStatus };
  return json.integrations;
}

export interface ChatAnswer {
  answer: string;
  provider: string;
  model: string;
}

export async function askAssistant(question: string, contactId: string | null): Promise<ChatAnswer> {
  const resp = await fetch(`${BASE}/api/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(API_KEY !== '' ? { 'x-api-key': API_KEY } : {}),
    },
    body: JSON.stringify({ question, contactId }),
  });
  const json = (await resp.json().catch(() => ({}))) as {
    answer?: string;
    provider?: string;
    model?: string;
    error?: string;
  };
  if (!resp.ok) {
    throw new Error(json.error ?? `El servidor respondió ${resp.status}`);
  }
  return {
    answer: json.answer ?? '',
    provider: json.provider ?? '',
    model: json.model ?? '',
  };
}
