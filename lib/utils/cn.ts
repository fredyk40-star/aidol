export type ClassValue = string | false | null | undefined;

/** Joins truthy class names. Small and dependency free on purpose. */
export function cn(...values: ClassValue[]): string {
  return values.filter(Boolean).join(' ');
}
