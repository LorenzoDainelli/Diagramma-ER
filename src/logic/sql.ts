import type { Schema, Tipo, Table } from './logico';

export type Dialetto = 'mysql' | 'postgresql';
export const DIALETTI: Record<Dialetto, string> = { mysql: 'MySQL', postgresql: 'PostgreSQL' };

const TIPO_SQL: Record<Dialetto, Record<Tipo, string>> = {
  mysql: { testo: 'VARCHAR(100)', intero: 'INT', decimale: 'DECIMAL(10,2)', data: 'DATE', booleano: 'BOOLEAN' },
  postgresql: { testo: 'VARCHAR(100)', intero: 'INTEGER', decimale: 'NUMERIC(10,2)', data: 'DATE', booleano: 'BOOLEAN' }
};
const RISERVATE = new Set(['order', 'group', 'key', 'select', 'table', 'user', 'desc', 'asc', 'from', 'where', 'index',
  'check', 'references', 'primary', 'foreign', 'unique', 'default', 'column', 'constraint', 'create', 'limit', 'range', 'values', 'to', 'by', 'in', 'is', 'not', 'null', 'and', 'or', 'as', 'on', 'all']);

/** Nome valido per SQL: senza accenti né spazi; tra virgolette se è una parola riservata. */
export function ident(name: string, d: Dialetto): string {
  let s = name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
  if (!s) s = 'campo';
  if (/^[0-9]/.test(s)) s = '_' + s;
  if (RISERVATE.has(s.toLowerCase())) return d === 'mysql' ? '`' + s + '`' : '"' + s + '"';
  return s;
}

export function toSql(s: Schema, d: Dialetto): string {
  const T = new Map(s.tables.map(t => [t.key, t]));
  const C = new Map(s.tables.flatMap(t => t.cols.map(c => [c.key, c] as const)));
  const id = (n: string) => ident(n, d);
  // ordine: prima le tabelle a cui le altre puntano
  const order: Table[] = [];
  const state = new Map<string, number>();
  const visit = (t: Table) => {
    if (state.get(t.key) === 2 || state.get(t.key) === 1) return;
    state.set(t.key, 1);
    for (const f of s.fks) if (f.table === t.key && f.ref !== t.key) visit(T.get(f.ref)!);
    state.set(t.key, 2);
    order.push(t);
  };
  s.tables.forEach(visit);
  const pos = new Map(order.map((t, i) => [t.key, i]));
  const out: string[] = [`-- Schema generato da ER Studio (${DIALETTI[d]})`, ''];
  const alter: string[] = [];
  for (const t of order) {
    const lines = t.cols.map(c => `  ${id(c.name)} ${TIPO_SQL[d][c.tipo]}${c.notNull || c.pk ? ' NOT NULL' : ''}`);
    const pk = t.cols.filter(c => c.pk);
    if (pk.length) lines.push(`  PRIMARY KEY (${pk.map(c => id(c.name)).join(', ')})`);
    for (const c of t.cols) if (c.unique && !c.pk) lines.push(`  UNIQUE (${id(c.name)})`);
    for (const f of s.fks.filter(f => f.table === t.key)) {
      const r = T.get(f.ref)!;
      const fk = `FOREIGN KEY (${f.cols.map(k => id(C.get(k)!.name)).join(', ')}) REFERENCES ${id(r.name)} (${f.refCols.map(k => id(C.get(k)!.name)).join(', ')})`;
      // riferimento a una tabella creata dopo (cicli): si aggiunge alla fine
      if (pos.get(f.ref)! > pos.get(t.key)!) alter.push(`ALTER TABLE ${id(t.name)} ADD ${fk};`);
      else lines.push('  ' + fk);
    }
    out.push(`CREATE TABLE ${id(t.name)} (`, lines.join(',\n'), ');', '');
  }
  if (alter.length) out.push(...alter, '');
  return out.join('\n');
}
