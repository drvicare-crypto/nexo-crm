# Nexo CRM — Servidor de integraciones

Backend Node (Express + TypeScript) que conecta el CRM con el mundo real:
webhooks de canales, API REST con permisos, asistente de IA y eventos hacia
n8n. El sitio del CRM (GitHub Pages) es estático y **no puede** hacer este
trabajo; por eso existe este servidor.

```
Frontend (Pages) ──consulta estado/IA──▶ Servidor ──Supabase (service_role)
Telegram / Meta / n8n / Web ──webhooks──▶ Servidor ──eventos──▶ n8n
```

## Ejecutarlo en local

Requisitos: Node.js 18+ y el proyecto Supabase ya creado con las migraciones
aplicadas (la integración GitHub→Supabase ya las despliega solas).

```powershell
cd server
npm.cmd install
Copy-Item .env.example .env   # luego rellena los valores en tu editor
npm.cmd run dev               # http://localhost:8787
```

Comprueba: abre `http://localhost:8787/health` → debe decir `"ok": true`
y qué integraciones están configuradas (solo `true/false`, nunca valores).

> ⚠️ `.env` es secreto (service_role, tokens). Está ignorado por Git:
> verifícalo con `git status` antes de cualquier push. Nunca lo pegues en un chat.

## Variables (server/.env)

| Variable | Para qué |
|---|---|
| `PORT` | Puerto (8787 por defecto) |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Acceso servidor→base de datos (solo servidor) |
| `CRM_API_KEYS` | Tus claves API: `clave:read; otra:read,write; admin:admin` |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` | Bot de Telegram |
| `META_ACCESS_TOKEN`, `META_APP_SECRET`, `META_VERIFY_TOKEN` | Meta (WhatsApp/Instagram/Facebook) |
| `WHATSAPP_PHONE_NUMBER_ID`, `INSTAGRAM_USER_ID`, `FACEBOOK_PAGE_ID` | IDs de cada canal Meta |
| `N8N_WEBHOOK_URL`, `N8N_WEBHOOK_SECRET` | Eventos CRM→n8n y protección de entrada |
| `AI_PROVIDER` + claves `OPENAI_*` / `ANTHROPIC_*` / `META_AI_*` | Proveedor del asistente |

## Despliegue en producción (gratis para empezar)

Los webhooks exigen **HTTPS pública**. Opciones sencillas:

- **Render** (recomendado para empezar): repo → New → Web Service →
  elige carpeta `server/` (ya hay `render.yaml` y `Dockerfile`). Pega las
  variables de entorno en el panel de Render. URL final:
  `https://tu-servicio.onrender.com`.
- Alternativas: Fly.io, Railway o un VPS con Docker (`docker build`).

Tras desplegar, en el frontend define `VITE_BACKEND_URL=https://…` (local en
`.env.local`; en GitHub Pages como variable del repo) y se activan los
paneles **Integraciones** y **Asistente IA**.

## Canales: cómo activarlos paso a paso

### Telegram
1. Habla con **@BotFather** en Telegram → `/newbot` → guarda el token.
2. En `server/.env`: `TELEGRAM_BOT_TOKEN` y `TELEGRAM_WEBHOOK_SECRET`
   (un texto secreto inventado por ti).
3. Registra el webhook (reemplaza valores):
   `https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://TU-SERVIDOR/webhooks/telegram&secret_token=<TU_SECRETO>`
4. Escríbele al bot: el mensaje aparecerá como conversación en el CRM.
   Responder desde el **servidor API** (`POST /api/conversations/:id/replies`)
   lo envía de vuelta por Telegram.

### WhatsApp / Instagram / Facebook (Meta)
Requieren una **app de Meta para desarrolladores** (developers.facebook.com):
1. Crea la app → productos: WhatsApp (Cloud API), Instagram y/o Messenger.
2. Obtén: token de acceso con permisos del canal, `App Secret`,
   un `META_VERIFY_TOKEN` inventado por ti, y los IDs (número de WhatsApp,
   usuario de Instagram, página de Facebook).
3. En la app de Meta configura el webhook a
   `https://TU-SERVIDOR/webhooks/meta` y suscríbete a eventos
   `messages` (por producto). Meta hará la verificación GET automática.
4. Las respuestas desde la API del CRM salen por el canal real si la
   credencial está presente; si no, quedan solo registradas en el CRM
   (la respuesta del endpoint siempre dice `delivered: true/false` y por qué).

> Nota: WhatsApp exige ventana de 24 h y plantillas aprobadas para
> mensajes iniciados por la empresa; responder mensajes del usuario dentro
> de la ventana es el flujo soportado aquí.

### Web (widget en tu página)
Cualquier formulario puede hacer `POST https://TU-SERVIDOR/webhooks/web`
con `{ nombre, email, telefono, mensaje, visitorId? }`. Crea contacto y
conversación `Web`. Límite de abuso: 10/min por IP.

### n8n
- **CRM → n8n:** pon en `N8N_WEBHOOK_URL` la URL de un nodo Webhook de
  producción en n8n. El CRM enviará eventos JSON
  (`message.received`, `opportunity.stage_changed`…) con cabecera
  `x-nexo-secret` si defines `N8N_WEBHOOK_SECRET`.
- **n8n → CRM:** nodo HTTP Request hacia `POST /webhooks/n8n` con cabecera
  `x-nexo-secret: <secreto>` y cuerpo
  `{ channel, externalId, name?, phone?, email?, text }`.
  Ejemplo importable del workflow: `n8n/ejemplo-workflow.json`.

### Correo electrónico
La **recepción** se hace conectando un procesador de correo entrante
(SendGrid/Mailgun/Zapier/n8n) que reenvíe al webhook genérico de arriba
con `channel: "Correo electrónico"`. El **envío** saliente por SMTP no
está implementado en esta etapa (queda registrado en el CRM y el endpoint
lo reporta honestamente como no entregado al canal).

## API REST (con permisos)

Cabecera en cada llamada: `x-api-key: <clave>` (o `Authorization: Bearer`).

| Permiso | Endpoints |
|---|---|
| `read` | `GET /api/contacts`, `/api/contacts/:id`, `/api/conversations`, `/api/conversations/:id`, `/api/opportunities`, `/api/stats` |
| `write` | además: `POST/PATCH` de contactos, conversaciones (y `/:id/replies` que **envía al canal**), oportunidades, y `POST /api/chat` |
| `admin` | todo lo anterior (pensado para tu propio servidor, no para terceros) |

Público sin clave: `GET /health` y `GET /api/integrations/status`
(solo booleanos). Ejemplos con curl/PowerShell en la sección de pruebas
del README general del proyecto.

> Seguridad: reparte claves con el **mínimo permiso** necesario
> (“todos los permisos” para un tercero = poder borrar tu operación).
> Si una clave se filtra, cámbiala en `CRM_API_KEYS` y reinicia.

## Asistente IA (solo datos del CRM)

`POST /api/chat` `{ "question": "...", "contactId": "...?" }` (permiso
`write`). El servidor arma contexto exclusivo del CRM (contacto, sus
conversaciones y oportunidades, o el resumen general) y fuerza al modelo
a no afirmar nada fuera de ese contexto. Cada respuesta se guarda en
`ai_chat_logs`. Proveedores: `openai`, `anthropic` (Claude) o `meta`
(cualquier modelo compatible con OpenAI: Llama/Muse vía
Together/Fireworks/OpenRouter… con su base URL, clave y modelo).

## MCP (agentes)

Servidor MCP por **stdio** (uso local): herramientas `crm.*` para listar/
crear contactos, leer y responder conversaciones, mover oportunidades y
ver estadísticas. Compila y regístralo en tu cliente MCP, por ejemplo
Claude Desktop (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "nexo-crm": {
      "command": "node",
      "args": ["C:/ruta/a/nexo-crm/server/dist/mcp.js"],
      "env": {
        "SUPABASE_URL": "https://TU_PROYECTO.supabase.co",
        "SUPABASE_SERVICE_ROLE_KEY": "tu-clave-de-servidor"
      }
    }
  }
}
```

El proceso MCP tiene acceso total a la base (corre en tu máquina): trátalo
como una herramienta de administrador local, no lo expongas a internet sin
autenticación adicional.

## Scripts

| Comando (en `server/`) | Qué hace |
|---|---|
| `npm.cmd run dev` | Desarrollo con recarga (tsx) |
| `npm.cmd run build` | Compila a `dist/` |
| `npm.cmd run start` | Sirve lo compilado |
| `npm.cmd run dev:mcp` / `npm.cmd run mcp` | Servidor MCP (dev / compilado) |
