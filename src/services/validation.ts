import type { Contact, Opportunity } from '../types/models';

/** Reglas de negocio de validación, separadas de la interfaz. */

export interface ContactInput {
  fullName: string;
  email: string;
  phone: string;
  company: string;
  origin: Contact['origin'];
  tagsText: string; // etiquetas escritas separadas por comas
  notes: string;
}

export function parseTags(text: string): string[] {
  return text
    .split(',')
    .map((t) => t.trim())
    .filter((t) => t.length > 0);
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Valida un contacto. `excludeId` se usa al editar, para que el propio
 * registro no se considere "duplicado". Devuelve '' si todo está bien.
 */
export function validateContact(
  input: ContactInput,
  existing: Contact[],
  excludeId?: string,
): string {
  if (input.fullName.trim().length < 2) {
    return 'Escribe el nombre completo del contacto.';
  }
  const email = input.email.trim();
  if (!EMAIL_REGEX.test(email)) {
    return 'Escribe un correo electrónico válido (ejemplo: nombre@ejemplo.com).';
  }
  if (input.company.trim().length < 2) {
    return 'Escribe el nombre de la empresa.';
  }
  const duplicated = existing.some(
    (c) =>
      c.id !== excludeId &&
      c.email.trim().toLowerCase() === email.toLowerCase(),
  );
  if (duplicated) {
    return 'Ya existe un contacto registrado con ese correo electrónico.';
  }
  return '';
}

export interface OpportunityInput {
  name: string;
  contactId: string;
  valueText: string;
  notes: string;
}

export function validateOpportunity(input: OpportunityInput): string {
  if (input.name.trim().length < 3) {
    return 'Escribe el nombre de la oportunidad.';
  }
  if (!input.contactId) {
    return 'Selecciona el contacto asociado a la oportunidad.';
  }
  const value = Number(input.valueText);
  if (!Number.isFinite(value) || value < 0) {
    return 'Escribe un valor comercial válido (número mayor o igual a 0).';
  }
  return '';
}

export function contactToInput(contact: Contact): ContactInput {
  return {
    fullName: contact.fullName,
    email: contact.email,
    phone: contact.phone,
    company: contact.company,
    origin: contact.origin,
    tagsText: contact.tags.join(', '),
    notes: contact.notes,
  };
}

export function buildContact(
  input: ContactInput,
  id: string,
  createdAt: string,
): Contact {
  return {
    id,
    fullName: input.fullName.trim(),
    email: input.email.trim(),
    phone: input.phone.trim(),
    company: input.company.trim(),
    origin: input.origin,
    tags: parseTags(input.tagsText),
    notes: input.notes.trim(),
    createdAt,
  };
}

export function buildOpportunity(
  input: OpportunityInput,
  id: string,
  stage: Opportunity['stage'],
  createdAt: string,
): Opportunity {
  return {
    id,
    name: input.name.trim(),
    contactId: input.contactId,
    value: Number(input.valueText),
    stage,
    notes: input.notes.trim(),
    createdAt,
  };
}
