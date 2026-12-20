import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { isCrmData, type CrmStorage } from './storage';
import type { CrmData } from '../types/models';

/**
 * Almacenamiento en Supabase (datos compartidos en la nube).
 *
 * En esta etapa de aprendizaje se usa UNA tabla sencilla con una sola fila:
 *
 *   crm_demo ( id = 1, data jsonb con todo el CRM, updated_at )
 *
 * El script para crearla está en `supabase/schema.sql`.
 * Esta simplificación permite reutilizar toda la lógica existente sin
 * reescribirla; más adelante se pueden separar contactos, conversaciones,
 * mensajes y oportunidades en tablas relacionadas.
 *
 * SEGURIDAD: aquí solo se usa la clave PÚBLICA (anon / publishable), que por
 * diseño puede ir en el navegador cuando la tabla tiene reglas RLS.
 * La clave service_role/secreta NUNCA debe llegar a esta aplicación.
 */

const TABLE = 'crm_demo';
const ROW_ID = 1;

export class SupabaseCrmStorage implements CrmStorage {
  lastError = '';
  private readonly client: SupabaseClient;

  constructor(url: string, anonKey: string) {
    this.client = createClient(url, anonKey);
  }

  async load(): Promise<CrmData | null> {
    this.lastError = '';
    const { data, error } = await this.client
      .from(TABLE)
      .select('data')
      .eq('id', ROW_ID)
      .maybeSingle();

    if (error !== null) {
      // Importante: lanzar (no devolver null) para no sobrescribir la nube
      // con datos de demostración si solo falló la lectura.
      throw new Error(`Supabase: ${error.message}`);
    }
    if (data === null) return null; // primera vez: aún no hay fila

    if (!isCrmData(data.data)) {
      throw new Error('Los datos guardados en Supabase no tienen el formato esperado.');
    }
    return data.data;
  }

  async save(data: CrmData): Promise<string> {
    const { error } = await this.client.from(TABLE).upsert(
      { id: ROW_ID, data, updated_at: new Date().toISOString() },
      { onConflict: 'id' },
    );
    return error !== null
      ? `No se pudo guardar en Supabase: ${error.message}`
      : '';
  }
}
