// Which sections a filter picks. Plain data in and out.
//
// A filter has keywords, matched in any case against the heading, and
// against the section's own text too when `body` is on; and tags, of which
// a section needs any one. A section must pass both parts that are set.
// With nothing set, every section passes.

export const emptyFilter = () => ({ keywords: '', body: false, tags: [], hide: false });

export const keywordsOf = (filter) => filter.keywords
  .split(',')
  .map((k) => k.trim().toLowerCase())
  .filter(Boolean);

export const isActive = (filter) => keywordsOf(filter).length > 0 || filter.tags.length > 0;

// {matched: Set of ids, visible: Set of ids or null}. `visible` is null
// unless the filter hides what does not match; then it holds the matches
// and every section above one, so the tree stays whole.
export function applyFilter(sections, texts, filter) {
  const keywords = keywordsOf(filter);
  const matched = new Set();
  for (const s of sections) {
    const info = texts.get(s.id);
    if (keywords.length) {
      const hay = (filter.body ? `${s.text}\n${info?.text ?? ''}` : s.text).toLowerCase();
      if (!keywords.some((k) => hay.includes(k))) continue;
    }
    if (filter.tags.length && !filter.tags.some((t) => info?.tags.includes(t))) continue;
    matched.add(s.id);
  }
  if (!filter.hide || !isActive(filter)) return { matched, visible: null };
  const visible = new Set();
  for (const s of sections) {
    if (!matched.has(s.id)) continue;
    for (let x = s; x && !visible.has(x.id); x = x.parent) visible.add(x.id);
  }
  return { matched, visible };
}
