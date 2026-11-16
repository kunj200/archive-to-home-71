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

// Invoice edits may change their entry date or updatedAt, but never their original
// creation time or list position. Legacy rows without createdAt fall back to entry date.
export function compareInvoiceEntryDesc(a: Entry, b: Entry): number {
  const aCreated = time(a.createdAt);
  const bCreated = time(b.createdAt);
  if (aCreated || bCreated) {
    return bCreated - aCreated || String(b.id ?? '').localeCompare(String(a.id ?? ''));
  }
  return time(b.date) - time(a.date) || String(b.id ?? '').localeCompare(String(a.id ?? ''));
}
