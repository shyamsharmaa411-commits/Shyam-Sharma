export function formatInr(paise: number): string {
  const rupees = (paise || 0) / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: rupees % 1 === 0 ? 0 : 2,
  }).format(rupees);
}

export function formatDateTime(iso: string | undefined | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(d);
}

export function calcDiscountPercent(originalPaise: number, sellingPaise: number): number {
  if (!originalPaise || originalPaise <= sellingPaise) return 0;
  return Math.round(((originalPaise - sellingPaise) / originalPaise) * 100);
}

export function safeHref(url: string | undefined | null): string {
  const val = String(url || '').trim();
  if (!val) return '#';
  if (val.startsWith('/') || val.startsWith('#')) return val;
  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return val;
    return '#';
  } catch {
    return '#';
  }
}
