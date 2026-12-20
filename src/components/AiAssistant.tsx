import { useState } from 'react';
import type { Contact } from '../types/models';
import { askAssistant, backendConfigured } from '../services/backend';

/**
 * Asistente IA del CRM: un chat contra TU servidor, que responde
 * usando solo contactos, conversaciones y oportunidades de la base.
 * Si el backend no está configurado en este despliegue, no finge
 * respuestas: muestra cómo conectarlo.
 */

interface AiAssistantProps {
  contacts: Contact[];
}

interface ChatLine {
  role: 'user' | 'assistant' | 'error';
  text: string;
  meta?: string;
}

const QUICK_PROMPTS = [
  'Resume las oportunidades activas y su valor total',
  '¿Cuántas conversaciones están abiertas y pendientes?',
  '¿Qué contacto tiene la oportunidad de mayor valor?',
];

export default function AiAssistant({ contacts }: AiAssistantProps) {
  const configured = backendConfigured();
  const [lines, setLines] = useState<ChatLine[]>([]);
  const [input, setInput] = useState('');
  const [contactId, setContactId] = useState('');
  const [sending, setSending] = useState(false);

  async function send(question: string) {
    const trimmed = question.trim();
    if (trimmed === '' || sending) return;
    setLines((prev) => [...prev, { role: 'user', text: trimmed }]);
    setInput('');
    setSending(true);
    try {
      const answer = await askAssistant(trimmed, contactId === '' ? null : contactId);
      setLines((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: answer.answer || '(El asistente no devolvió texto.)',
          meta: `${answer.provider} · ${answer.model}`,
        },
      ]);
    } catch (error) {
      setLines((prev) => [
        ...prev,
        {
          role: 'error',
          text:
            error instanceof Error
              ? error.message
              : 'No se pudo contactar al asistente.',
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  return (
    <section aria-label="Asistente IA">
      <p className="module-intro">
        Este asistente responde <strong>únicamente con información de Nexo CRM</strong>{' '}
        (contactos, conversaciones y oportunidades). Si un dato no está en el CRM,
        debe decir que no lo tiene. Cada respuesta queda registrada en el servidor
        para auditoría.
      </p>

      {!configured ? (
        <div className="panel">
          <h2>Backend no configurado en este despliegue</h2>
          <p>
            Para activar el asistente necesitas el servidor del proyecto
            corriendo (<code>server/</code>) con Supabase y al menos un
            proveedor de IA configurado, y definir <code>VITE_BACKEND_URL</code> al
            desplegar este sitio. Pasos completos en <code>server/README.md</code>.
          </p>
          <p className="panel-subtitle">
            Este aviso es intencional: la versión pública estática no puede
            guardar claves de IA de forma segura, por lo que no se fingen
            respuestas.
          </p>
        </div>
      ) : (
        <div className="panel chat-panel">
          <div className="thread-controls">
            <label className="field field-inline">
              <span>Contexto opcional</span>
              <select value={contactId} onChange={(e) => setContactId(e.target.value)}>
                <option value="">Todo el CRM (sin contacto específico)</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName} — {c.company}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="quick-prompts">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                className="btn btn-secondary btn-small"
                disabled={sending}
                onClick={() => void send(prompt)}
              >
                {prompt}
              </button>
            ))}
          </div>

          <div className="chat-messages" aria-live="polite">
            {lines.length === 0 ? (
              <p className="empty-state">
                Escribe una pregunta, por ejemplo: “¿Qué oportunidades están en negociación?”.
                Si eliges un contacto, el asistente usará su historial y sus oportunidades.
              </p>
            ) : (
              lines.map((line, index) => (
                <div
                  key={index}
                  className={
                    line.role === 'user'
                      ? 'chat-line chat-line-user'
                      : line.role === 'error'
                        ? 'chat-line chat-line-error'
                        : 'chat-line chat-line-assistant'
                  }
                >
                  <p className="chat-bubble">{line.text}</p>
                  {line.meta && <p className="message-meta">{line.meta}</p>}
                </div>
              ))
            )}
            {sending && <p className="panel-subtitle">Consultando tus datos del CRM…</p>}
          </div>

          <form
            className="reply-form"
            onSubmit={(e) => {
              e.preventDefault();
              void send(input);
            }}
          >
            <label className="field">
              <span>Tu pregunta</span>
              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Pregunta sobre contactos, conversaciones u oportunidades…"
              />
            </label>
            <div>
              <button type="submit" className="btn btn-primary" disabled={sending || input.trim() === ''}>
                {sending ? 'Pensando…' : 'Preguntar al asistente'}
              </button>
            </div>
            <p className="simulated-note">
              Verifica respuestas importantes en los módulos del CRM:
              el asistente puede equivocarse y solo debe afirmar datos presentes
              en el contexto que recibió.
            </p>
          </form>
        </div>
      )}
    </section>
  );
}
