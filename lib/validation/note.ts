import { z } from 'zod';

export const NOTE_TITLE_MAX = 300;
export const NOTE_BODY_MAX = 100_000;
export const NOTE_TAGS_MAX = 30;

export const noteDraftSchema = z.object({
  title: z.string().max(NOTE_TITLE_MAX),
  body: z.string().max(NOTE_BODY_MAX),
  tags: z.array(z.string().trim().min(1).max(40)).max(NOTE_TAGS_MAX),
});

export type NoteDraft = z.infer<typeof noteDraftSchema>;

export function parseTags(raw: string): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];

  for (const part of raw.split(',')) {
    const tag = part.trim().replace(/^#/, '').slice(0, 40);
    if (tag.length === 0) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tags.push(tag);
    if (tags.length >= NOTE_TAGS_MAX) break;
  }

  return tags;
}

/** Uses the first non-empty line as a title when the title field is empty. */
export function deriveTitle(title: string, body: string): string {
  const trimmed = title.trim();
  if (trimmed.length > 0) return trimmed.slice(0, NOTE_TITLE_MAX);

  const firstLine = body
    .split('\n')
    .map((line) => line.trim())
    .find((line) => line.length > 0);

  return (firstLine ?? 'Untitled note').slice(0, NOTE_TITLE_MAX);
}
