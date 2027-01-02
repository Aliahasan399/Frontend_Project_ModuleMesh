/**
 * Shared test helpers for the ModuleMesh workspace.
 *
 * Deliberately small: deterministic fixtures for the shapes used in unit tests. Rendering
 * helpers live here too so component tests do not each re-create providers or cleanup.
 */

export const FIXED_DATE = '2027-01-01T00:00:00.000Z';

export function createFixedDate(iso: string = FIXED_DATE): Date {
  return new Date(iso);
}

/** Strip undefined recursively so comparisons with `toEqual` stay predictable. */
export function compact<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(value).filter(([, item]) => item !== undefined),
  ) as Partial<T>;
}
