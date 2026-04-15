import { datasets } from '@/lib/datasets';

export const runtime = 'nodejs';

export async function GET(_req, { params }) {
  const ds = datasets.get(params.id);
  if (!ds) return new Response(JSON.stringify({ error: 'Dataset not found' }), { status: 404, headers: { 'Content-Type': 'application/json' } });
  const cols = Object.keys(ds.data[0] || {});
  const rows = ds.data.map((r) =>
    cols.map((c) => {
      const v = String(r[c] ?? '');
      return v.includes(',') || v.includes('"') || v.includes('\n') ? `"${v.replace(/"/g, '""')}"` : v;
    }).join(',')
  );
  const body = [cols.join(','), ...rows].join('\n');
  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv',
      'Content-Disposition': `attachment; filename="cleaned_${ds.fileName}"`,
    },
  });
}
