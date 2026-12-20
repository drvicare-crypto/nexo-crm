import { createSeedData } from '../data/seed';
import type { CrmData } from '../types/models';

/**
 * Servicio de almacenamiento (persistencia).
 *
 * La interfaz usa este servicio y NO habla directamente con localStorage.
 * Así, en una etapa futura se puede crear otro servicio que guarde en una
 * base de datos real (p. ej. Supabase) sin reescribir la interfaz.
 */

export interface CrmStorage {
  /** Devuelve los datos guardados, NULL si es la primera ejecución. Si hay error de lectura, `loadError` > '' y tampoco devuelve datos (para no borrar lo guardado). */
  load(): CrmData | null;
  /** Guarda los datos. Devuelve '' si todo salió bien, o un mensaje de error. */
  save(data: CrmData): string;
  lastError: string;
}

const STORAGE_KEY = 'nexo-crm-data-v1';
const BACKUP_KEY = 'nexo-crm-data-v1-respaldo-error';

function isCrmData(value: unknown): value is CrmData {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    Array.isArray(v.contacts) &&
    Array.isArray(v.conversations) &&
    Array.isArray(v.opportunities)
  );
}

export class LocalStorageCrmStorage implements CrmStorage {
  lastError = '';

  load(): CrmData | null {
    this.lastError = '';
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw === null) return null; // primera ejecución: aún no hay datos

      const parsed: unknown = JSON.parse(raw);
      if (!isCrmData(parsed)) {
        throw new Error('El formato de los datos guardados no es válido.');
      }
      return parsed;
    } catch (error) {
      // No borramos lo guardado: primero dejamos una copia de respaldo.
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw !== null && localStorage.getItem(BACKUP_KEY) === null) {
          localStorage.setItem(BACKUP_KEY, raw);
        }
      } catch {
        /* si tampoco se puede respaldar, el error se reporta abajo */
      }
      this.lastError =
        error instanceof Error
          ? `No se pudieron leer los datos guardados: ${error.message}`
          : 'No se pudieron leer los datos guardados.';
      return null;
    }
  }

  save(data: CrmData): string {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      return '';
    } catch (error) {
      return error instanceof Error
        ? `No se pudieron guardar los cambios: ${error.message}`
        : 'No se pudieron guardar los cambios.';
    }
  }
}

/**
 * Carga inicial: si ya existen datos del usuario, se usan tal cual.
 * Solo en la primera ejecución se crean los datos de demostración.
 * Devuelve también un error de lectura si ocurrió (para avisar en pantalla).
 */
export function loadInitialData(storage: CrmStorage): {
  data: CrmData;
  loadError: string;
} {
  const saved = storage.load();
  if (saved !== null) return { data: saved, loadError: storage.lastError };
  const seed = createSeedData();
  // persistenceError no se muestra si solo falló el respaldo del seed:
  // se avisa únicamente si hubo un error de lectura previo.
  storage.save(seed);
  return { data: seed, loadError: storage.lastError };
}
