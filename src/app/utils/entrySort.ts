// Latest-first ordering for transaction lists: original entry date, then original
// creation time, then id as a stable tiebreaker. Never uses invoice numbers or updatedAt.
type Entry = { date?: string; createdAt?: string; id?: string };

const time = (v?: string) => {
  const t = v ? new Date(v).getTime() : NaN;
  return Number.isFinite(t) ? t : 0;
};

export function compareEntryDesc(a: Entry, b: Entry): number {
  return (
    time(b.date) - time(a.date) ||
    time(b.createdAt) - time(a.createdAt) ||
    String(b.id ?? '').localeCompare(String(a.id ?? ''))
  );
}

export const compareEntryAsc = (a: Entry, b: Entry) => compareEntryDesc(b, a);
