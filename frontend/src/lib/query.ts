export type QueryValue = string | number | boolean | null | undefined;

// { status: 'ATIVO', tipo: undefined } → "?status=ATIVO". Vazio, nulo e indefinido ficam de fora.
export function toQuery(params: Record<string, QueryValue>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.append(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}
