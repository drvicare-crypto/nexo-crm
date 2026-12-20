import { createHash, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { config } from './config.js';

/**
 * Autenticación por claves API con permisos (scopes).
 *
 * Formato en CRM_API_KEYS (separar llaves con ";"):
 *   claveEditora:read,write; claveDeReportes:read; claveAdmin:admin
 *
 * Jerarquía: read (1) < write (2) < admin (3).
 * Las claves se comparan por hash SHA-256 y en tiempo constante;
 * el servidor nunca guarda las claves "en claro" más allá del env.
 *
 * Esto sustituye, a futuro, por usuarios reales con sesión (auth);
 * por eso cada ruta declara el permiso mínimo que necesita.
 */

export type Scope = 'read' | 'write' | 'admin';
const RANK: Record<Scope, number> = { read: 1, write: 2, admin: 3 };

interface KeyRecord {
  hash: string;
  scopes: Scope[];
}

let cachedKeys: KeyRecord[] | null = null;

function loadKeys(): KeyRecord[] {
  if (cachedKeys !== null) return cachedKeys;
  const records: KeyRecord[] = [];
  for (const part of config.apiKeysRaw.split(';')) {
    const trimmed = part.trim();
    if (trimmed === '') continue;
    const sep = trimmed.indexOf(':');
    if (sep < 1) continue;
    const key = trimmed.slice(0, sep).trim();
    const scopes = trimmed
      .slice(sep + 1)
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter((s): s is Scope => s === 'read' || s === 'write' || s === 'admin');
    if (scopes.length === 0) continue;
    records.push({ hash: hashKey(key), scopes });
  }
  cachedKeys = records;
  return records;
}

function hashKey(key: string): string {
  return createHash('sha256').update(key).digest('hex');
}

function extractKey(req: Request): string {
  const header = req.header('x-api-key') ?? '';
  if (header !== '') return header.trim();
  const auth = req.header('authorization') ?? '';
  return auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : '';
}

export function apiKeysConfigured(): boolean {
  return loadKeys().length > 0;
}

/** Middleware: exige una clave válida con al menos el permiso indicado. */
export function requireScope(minimum: Scope) {
  return (req: Request, res: Response, next: NextFunction) => {
    const keys = loadKeys();
    if (keys.length === 0) {
      res.status(503).json({
        error:
          'API sin configurar: define CRM_API_KEYS en el servidor (ver server/.env.example).',
      });
      return;
    }
    const presented = extractKey(req);
    if (presented === '') {
      res.status(401).json({ error: 'Falta la clave API (x-api-key o Authorization: Bearer).' });
      return;
    }
    const presentedHash = Buffer.from(hashKey(presented), 'hex');
    for (const record of keys) {
      const expected = Buffer.from(record.hash, 'hex');
      if (
        expected.length === presentedHash.length &&
        timingSafeEqual(expected, presentedHash)
      ) {
        const maxRank = Math.max(...record.scopes.map((s) => RANK[s]));
        if (maxRank < RANK[minimum]) {
          res.status(403).json({
            error: `Esta clave no tiene el permiso "${minimum}" (tiene: ${record.scopes.join(', ')}).`,
          });
          return;
        }
        next();
        return;
      }
    }
    res.status(401).json({ error: 'Clave API no válida.' });
  };
}

/** Límite simple en memoria (peticiones por minuto por IP) para rutas públicas. */
export function rateLimit(maxPerMinute: number) {
  const hits = new Map<string, number[]>();
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const ip = req.ip ?? 'desconocida';
    const windowStart = now - 60_000;
    const list = (hits.get(ip) ?? []).filter((t) => t > windowStart);
    if (list.length >= maxPerMinute) {
      res.status(429).json({ error: 'Demasiadas peticiones. Intenta de nuevo en un minuto.' });
      return;
    }
    list.push(now);
    hits.set(ip, list);
    next();
  };
}
