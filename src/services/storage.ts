import { createSeedData } from '../data/seed';
import type { CrmData } from '../types/models';

/**
 * Servicio de almacenamiento (persistencia).
 *
 * La interfaz usa este servicio y NO habla directamente con la fuente de
 * datos. Existen (o pueden existir) dos implementaciones con la misma
 * interfaz:
 *
 *  - LocalStorageCrmStorage  → datos solo en este navegador (respaldo/demo).
 *  - SupabaseCrmStorage      → datos compartidos en la nube (supabaseStorage.ts).
 *
 * La interfaz es ASÍNCRONA porque Supabase responde por red; LocalStorage
 * simplemente envuelve sus llamadas síncronas en promesas.
 */

export interface CrmStorage {
  /**
   * Datos guardados, o NULL si es la primera ejecución (todavía no hay nada).
   * Si la lectura FALLA, debe lanzar un error (no devolver null), para que
   * nunca se sobreescriba información real por accidente.
   */
  load(): Promise<CrmData | null>;
  /** Guarda los datos. Devuelve '' si todo salió bien, o un mensaje de error. */
  save(data: CrmData): Promise<string>;
  lastError: string;
}

const STORAGE_KEY = 'nexo-crm-data-v1';
const BACKUP_KEY = 'nexo-crm-data-v1-respaldo-error';

export function isCrmData(value: unknown): value is CrmData {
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

  async load(): Promise<CrmData | null> {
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
      // En local: tras respaldar, se devuelve null y se siembra de nuevo.
      return null;
    }
  }

  async save(data: CrmData): Promise<string> {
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

let initialPromise: Promise<{ data: CrmData; loadError: string }> | null = null;

/**
 * Carga inicial única para toda la app:
 *  - Si ya existen datos (locales o en Supabase), se usan tal cual.
 *  - Solo en la primera ejecución se crean los datos de demostración.
 *  - Si la lectura falla, se devuelve la semilla SOLO en memoria (sin
 *    guardarla, para no pisar datos reales) junto con el error para avisar.
 * El resultado se cachea: no se repite la carga aunque React monte dos veces.
 */
export function loadInitialData(
  storage: CrmStorage,
): Promise<{ data: CrmData; loadError: string }> {
  initialPromise ??= (async () => {
    try {
      const saved = await storage.load();
      if (saved !== null) return { data: saved, loadError: storage.lastError };

      const seed = createSeedData();
      const saveError = await storage.save(seed);
      return { data: seed, loadError: storage.lastError || saveError };
    } catch (error) {
      return {
        data: createSeedData(),
        loadError:
          error instanceof Error
            ? `No se pudieron leer los datos guardados: ${error.message}`
            : 'No se pudieron leer los datos guardados.',
      };
    }
  })();
  return initialPromise;
}
