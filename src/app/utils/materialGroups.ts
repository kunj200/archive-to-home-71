export type MaterialLike = { id: string; name: string; unit?: string; sellingUnit?: string; isPatti?: boolean; currentStock?: number; size?: string; sourcingType?: 'MANUFACTURED' | 'READY_MADE' };

export const MATERIAL_GROUPS = [
  { key: 'BOTTOM', label: 'Bottom', word: 'bottom', sizes: ['2 KG', '1 KG', '1/2 KG', '1/4 KG'] },
  { key: 'FOLDING', label: 'Folding', word: 'folding', sizes: ['1 KG', '1/2 KG', '1/4 KG'] },
  { key: 'PATTI', label: 'Patti', word: 'patti', sizes: ['2 KG', '1 KG', '1/2 KG', '1/4 KG'] },
] as const;

const sizeOf = (name: string) => {
  const m = name.trim().toUpperCase().match(/^(1\/2|1\/4|2|1)\s*KG\b/);
  return m ? `${m[1]} KG` : null;
};

/** Groups materials into Bottom / Folding / Patti (fixed size order) and Other. */
export function groupMaterials<T extends MaterialLike>(materials: T[], search = '') {
  const q = search.trim().toLowerCase();
  const matches = (m: T) => !q || `${m.name} ${m.size ?? ''}`.toLowerCase().includes(q);
  const used = new Set<string>();
  const groups = MATERIAL_GROUPS.map((g) => {
    const items: T[] = [];
    for (const size of g.sizes) {
      for (const m of materials) {
        if (used.has(m.id)) continue;
        if (sizeOf(m.name) === size && m.name.toLowerCase().includes(g.word)) {
          used.add(m.id);
          items.push(m);
        }
      }
    }
    return { key: g.key, label: g.label, items: items.filter(matches) };
  });
  const other = materials.filter((m) => !used.has(m.id)).sort((a, b) => a.name.localeCompare(b.name));
  groups.push({ key: 'OTHER', label: 'Other Materials', items: other.filter(matches) } as any);
  return groups;
}
