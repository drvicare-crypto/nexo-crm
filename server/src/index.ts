import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import { config, integrationStatus, supabaseConfigured } from './config.js';
import { apiRouter } from './api.js';
import { webhooksRouter } from './webhooks.js';

/**
 * Nexo CRM — servidor (backend).
 *
 * Expone en un solo proceso:
 *   GET  /health                    estado general (sin secretos)
 *   GET  /api/integrations/status   qué canales/IA están configurados
 *   /api/*                          API REST del CRM (claves con scopes)
 *   /webhooks/*                     Telegram, Meta, n8n, Web
 *
 * En producción debe correr detrás de HTTPS (Render, Fly.io, VPS…):
 * Meta y Telegram exigen URLs públicas con TLS para los webhooks.
 * CORS_ORIGIN permite restringir qué orígenes web pueden llamarlo.
 */

const app = express();

app.use(
  cors({
    origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',').map((s) => s.trim()) : '*',
  }),
);

// Guardar el cuerpo crudo: la firma de Meta se verifica sobre los bytes exactos.
app.use(
  express.json({
    limit: '1mb',
    verify: (req: Request, _res: Response, buf: Buffer) => {
      (req as Request & { rawBody?: Buffer }).rawBody = buf;
    },
  }),
);

app.get('/', (_req: Request, res: Response) => {
  res.json({
    name: 'Nexo CRM Server',
    ok: true,
    docs: 'Ver server/README.md',
    integrations: integrationStatus(),
  });
});

app.get('/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    supabase: supabaseConfigured,
    integrations: integrationStatus(),
    uptimeSeconds: Math.round(process.uptime()),
  });
});

app.use('/api', apiRouter);
app.use('/webhooks', webhooksRouter);

app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: 'Ruta no encontrada.' });
});

// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (error instanceof SyntaxError) {
    res.status(400).json({ error: 'El cuerpo de la petición no es JSON válido.' });
    return;
  }
  console.error('[server]', error);
  res.status(500).json({
    error: error instanceof Error ? error.message : 'Error interno del servidor',
  });
});

app.listen(config.port, () => {
  console.log(`Nexo CRM Server escuchando en http://localhost:${config.port}`);
  console.log(`  Supabase: ${supabaseConfigured ? 'configurado' : 'NO configurado (revisa server/.env)'}`);
  const status = integrationStatus();
  console.log(
    `  Canales activos: ${Object.entries(status)
      .filter(([k, v]) => k !== 'ai' && v)
      .map(([k]) => k)
      .join(', ') || 'ninguno todavía'}`,
  );
});
