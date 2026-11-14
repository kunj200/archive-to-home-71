import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { groupMaterials, type MaterialLike } from '../../utils/materialGroups';

const label = (m: MaterialLike) => {
  let n = m.name;
  if (/^1 KG Folding/i.test(n) && !/shared/i.test(n)) n = `${n} (Shared 2 KG & 1 KG)`;
  return `${n} (${m.isPatti ? 'KG' : m.unit}) • Stock: ${m.currentStock}`;
};

export function MaterialPicker({
  materials, value, onChange, className,
}: { materials: MaterialLike[]; value: string; onChange: (id: string) => void; className?: string }) {
  const [search, setSearch] = useState('');
  const groups = useMemo(() => groupMaterials(materials, search), [materials, search]);
  const total = groups.reduce((s, g) => s + g.items.length, 0);
  const selected = materials.find((m) => m.id === value);
  const selectedHidden = selected && !groups.some((g) => g.items.some((m) => m.id === value));
  return (
    <div className="min-w-0 max-w-full space-y-1.5">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search material / सामग्री खोजें"
          className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
        />
      </div>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={`w-full min-w-0 max-w-full ${className || ''}`}>
        {selectedHidden && <option value={selected.id}>{label(selected)}</option>}
        {groups.filter((g) => g.items.length).map((g) => (
          <optgroup key={g.key} label={g.label.toUpperCase()}>
            {g.items.map((m) => <option key={m.id} value={m.id}>{label(m)}</option>)}
          </optgroup>
        ))}
      </select>
      {search && total === 0 && (
        <p className="text-[11px] font-semibold text-amber-700">No matching material found / कोई सामग्री नहीं मिली</p>
      )}
    </div>
  );
}
