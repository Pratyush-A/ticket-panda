type Category = string;

/**
 * Each category has one shared picture. So the same picture never shows twice in one
 * list, the second and later events of a category without their own image get a
 * type poster instead (name and date on the category colour).
 */
export function typePosterIds(events: { id: string | number; category: Category; imageUrl?: string | null }[]): Set<string | number> {
  const seen = new Set<Category>();
  const out = new Set<string | number>();
  for (const e of events) {
    if (e.imageUrl) continue;
    if (seen.has(e.category)) out.add(e.id);
    else seen.add(e.category);
  }
  return out;
}
