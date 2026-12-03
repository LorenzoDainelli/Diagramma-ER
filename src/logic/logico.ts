/**
 * Traduzione di un diagramma ER in schema logico relazionale,
 * con le regole di docs/progetto/REGOLE-LOGICO.md.
 */

export type Tipo = 'testo' | 'intero' | 'decimale' | 'data' | 'booleano';
export type StradaIsa = 'padre' | 'figlie' | 'uno';

export interface MEnt { id: string; name: string }
export interface MRel { id: string; name: string }
export interface MLink { id: string; ent: string; rel: string; card?: string; part?: string }
export interface MAttr { id: string; owner: string; kind: string; name: string; subs?: string[] }
export interface MIsa { id: string; parent: string; children: string[]; cov?: string }
export interface Logico {
  nomi?: Record<string, string>;
  tipi?: Record<string, Tipo>;
  isa?: Record<string, StradaIsa>;
  lato?: Record<string, string>;
}
export interface MModel { ents: MEnt[]; rels: MRel[]; links: MLink[]; attrs: MAttr[]; isas: MIsa[]; logico?: Logico }

export interface Col { key: string; name: string; pk: boolean; fk: boolean; notNull: boolean; unique: boolean; tipo: Tipo }
export interface Table { key: string; name: string; cols: Col[] }
export interface Fk { table: string; cols: string[]; ref: string; refCols: string[]; notNull: boolean }
export interface UnoAUno { rel: string; relName: string; ents: [string, string]; names: [string, string]; side: string }
export interface Schema {
  tables: Table[];
  fks: Fk[];
  problems: string[];
  /** generalizzazioni per cui l'utente deve ancora scegliere la strada */
  pendingIsa: MIsa[];
  /** associazioni 1:1: la chiave esterna può stare da una parte o dall'altra */
  unoAUno: UnoAUno[];
}

export const TIPI: Record<Tipo, string> = {
  testo: 'Testo', intero: 'Numero intero', decimale: 'Numero decimale', data: 'Data', booleano: 'Sì/No'
};
export const STRADE: Record<StradaIsa, string> = {
  padre: 'Figlie nel padre', figlie: 'Padre nelle figlie', uno: 'Associazioni 1:1'
};

/** «è nato» → «ÈNato»: iniziali maiuscole, senza spazi, accenti mantenuti. */
export function nomeTabella(s: string): string {
  const w = String(s || '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return w.map(x => x.charAt(0).toLocaleUpperCase('it-IT') + x.slice(1)).join('') || 'Tabella';
}

const senzaAccenti = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Tipo proposto dal nome del campo; si può sempre cambiare. */
export function tipoDaNome(name: string): Tipo {
  const s = senzaAccenti(name).toLowerCase();
  if (/^(data|giorno)|nascita$/.test(s)) return 'data';
  if (/(importo|prezzo|costo|stipendio|superficie|peso|altezza|media|saldo|tariffa|totale)/.test(s)) return 'decimale';
  if (/^(num|quant|anno|eta|reti|posti|piano|vani|pagine|durata|ore|minuti|livello|copie)/.test(s)) return 'intero';
  return 'testo';
}

interface WCol { key: string; name: string; pk: boolean; src: string }
interface WEnt { id: string; key: string; name: string; cols: WCol[]; mv: MAttr[] }

export function toLogical(m: MModel): Schema {
  const lg = m.logico || {};
  const nomi = lg.nomi || {};
  const problems: string[] = [];
  const ent = new Map<string, MEnt>(m.ents.map(e => [e.id, e]));

  // 1. entità → tabelle con i loro attributi (composti scomposti, multipli a parte)
  const W = new Map<string, WEnt>();
  for (const e of m.ents) {
    const w: WEnt = { id: e.id, key: 't:' + e.id, name: nomeTabella(e.name), cols: [], mv: [] };
    for (const a of m.attrs.filter(a => a.owner === e.id)) {
      if (a.kind === 'multi') w.mv.push(a);
      else if (a.kind === 'comp') {
        const subs = (a.subs || []).length ? a.subs! : [a.name];
        subs.forEach((s, i) => w.cols.push({ key: `c:${a.id}:${i}`, name: s, pk: false, src: s }));
      } else w.cols.push({ key: 'c:' + a.id, name: a.name, pk: a.kind === 'key', src: a.name });
    }
    W.set(e.id, w);
  }

  // 2. generalizzazioni, dalla radice verso il basso
  const pendingIsa: MIsa[] = [];
  const alias = new Map<string, string>();      // figlia assorbita → padre
  const expand = new Map<string, string[]>();   // padre assorbito → figlie
  const isaFk: { child: string; parent: string; isa: string }[] = [];
  const depth = (id: string, seen = new Set<string>()): number => {
    const up = m.isas.find(i => i.children.includes(id));
    if (!up || seen.has(id)) return 0;
    seen.add(id);
    return 1 + depth(up.parent, seen);
  };
  const isas = m.isas.filter(i => ent.has(i.parent) && i.children.some(c => ent.has(c)))
    .slice().sort((a, b) => depth(a.parent) - depth(b.parent));
  for (const i of isas) {
    const st = lg.isa?.[i.id];
    if (!st) pendingIsa.push(i);
    const strada: StradaIsa = st || 'uno';
    const P = W.get(i.parent);
    if (!P) continue;
    const kids = i.children.map(c => W.get(c)).filter((x): x is WEnt => !!x);
    if (strada === 'padre') {
      for (const k of kids) {
        for (const c of k.cols) P.cols.push({ ...c, pk: false });
        P.mv.push(...k.mv);
        alias.set(k.id, P.id);
        W.delete(k.id);
      }
    } else if (strada === 'figlie') {
      for (const k of kids) {
        const inh = P.cols.map(c => ({ ...c, key: `${k.id}|${c.key}`, pk: c.pk && !k.cols.some(x => x.pk) }));
        k.cols = [...inh, ...k.cols];
        k.mv = [...P.mv, ...k.mv];
      }
      expand.set(P.id, kids.map(k => k.id));
      W.delete(P.id);
    } else {
      for (const k of kids) isaFk.push({ child: k.id, parent: P.id, isa: i.id });
    }
  }
  const resolve = (id: string): string[] => {
    let cur = id;
    const seen = new Set<string>();
    while (alias.has(cur) && !seen.has(cur)) { seen.add(cur); cur = alias.get(cur)!; }
    if (expand.has(cur)) return expand.get(cur)!.flatMap(resolve);
    return W.has(cur) ? [cur] : [];
  };

  // tabelle finali (senza chiavi esterne)
  const tables: Table[] = [];
  const tByKey = new Map<string, Table>();
  const colByKey = new Map<string, { t: Table; c: Col }>();
  const addTable = (key: string, name: string, after?: Table): Table => {
    const t: Table = { key, name: nomi[key] ?? name, cols: [] };
    if (after) tables.splice(tables.indexOf(after) + 1, 0, t); else tables.push(t);
    tByKey.set(key, t);
    return t;
  };
  const addCol = (t: Table, key: string, name: string, o: Partial<Col> & { src?: string } = {}): Col => {
    const c: Col = {
      key, name: nomi[key] ?? name, pk: !!o.pk, fk: !!o.fk, notNull: !!o.notNull || !!o.pk, unique: !!o.unique,
      tipo: lg.tipi?.[key] ?? o.tipo ?? tipoDaNome(o.src ?? name)
    };
    t.cols.push(c);
    colByKey.set(key, { t, c });
    return c;
  };
  for (const w of W.values()) {
    const t = addTable(w.key, w.name);
    for (const c of w.cols) addCol(t, c.key, c.name, { pk: c.pk, src: c.src });
  }
  const pkOf = (t: Table) => t.cols.filter(c => c.pk);

  // chiavi esterne da aggiungere: prima si raccolgono, poi si danno i nomi
  interface FkSpec { holder: Table; ref: Table; keyBase: string; relName: string; pk: boolean; notNull: boolean; unique: boolean; self: boolean }
  const specs: FkSpec[] = [];
  const later: (() => void)[] = [];

  // 2b. figlie con associazione 1:1 verso il padre: chiave del padre = chiave della figlia
  for (const f of isaFk) {
    for (const cid of resolve(f.child)) for (const pid of resolve(f.parent)) {
      const holder = tByKey.get('t:' + cid)!, ref = tByKey.get('t:' + pid)!;
      if (!holder || !ref || holder === ref) continue;
      const own = holder.cols.some(c => c.pk);
      specs.push({ holder, ref, keyBase: `isa:${f.isa}:${cid}`, relName: '', pk: !own, notNull: true, unique: own, self: false });
    }
  }

  // 3. associazioni
  const unoAUno: UnoAUno[] = [];
  const many = (c?: string) => c === 'N' || c === 'M';
  for (const r of m.rels) {
    const ls = m.links.filter(l => l.rel === r.id && ent.has(l.ent));
    const rAttrs = m.attrs.filter(a => a.owner === r.id && a.kind !== 'multi');
    if (ls.length < 2) { problems.push(`L'associazione «${r.name}» ha meno di due lati: non è tradotta.`); continue; }
    if (ls.length === 2 && ls.some(l => !l.card)) { problems.push(`Manca la molteplicità in «${r.name}»: non è tradotta.`); continue; }
    // con «padre nelle figlie» un lato può diventare più tabelle: una copia dell'associazione per ognuna
    const sides = ls.map(l => resolve(l.ent));
    if (sides.some(s => !s.length)) continue;
    let combos: string[][] = [[]];
    for (const s of sides) combos = combos.flatMap(c => s.map(x => [...c, x]));
    combos.forEach((ids, vi) => {
      const v = combos.length > 1 ? `:${vi}` : '';
      const T = ids.map(id => tByKey.get('t:' + id)!);
      const relName = combos.length > 1 ? r.name + ' ' + T.filter((t, i) => ids[i] !== ls[i].ent).map(t => t.name).join(' ') : r.name;
      const attrsInto = (t: Table) => rAttrs.forEach(a => addCol(t, `c:${a.id}${v}`, a.name, { src: a.name }));
      if (ls.length === 2) {
        const [a, b] = ls;
        if (many(a.card) && many(b.card)) {
          const t = addTable(`t:${r.id}${v}`, nomeTabella(relName));
          T.forEach((ref, i) => specs.push({ holder: t, ref, keyBase: `fk:${r.id}${v}:${i}`, relName, pk: true, notNull: true, unique: false, self: T[0] === T[1] }));
          later.push(() => attrsInto(t));
        } else if (many(a.card) || many(b.card)) {
          const hi = many(a.card) ? 0 : 1;
          const holder = T[hi], ref = T[1 - hi];
          specs.push({ holder, ref, keyBase: `fk:${r.id}${v}:${hi}`, relName, pk: false, notNull: ls[hi].part === 'obb', unique: false, self: holder === ref });
          later.push(() => attrsInto(holder));
        } else {
          // 1:1 — scelta dell'utente, altrimenti la parte con partecipazione obbligatoria
          const chosen = lg.lato?.[r.id];
          let hi = chosen === a.ent ? 0 : chosen === b.ent ? 1 : -1;
          if (hi < 0) hi = a.part !== 'obb' && b.part === 'obb' ? 1 : 0;
          if (!v) unoAUno.push({ rel: r.id, relName: r.name, ents: [a.ent, b.ent], names: [T[0].name, T[1].name], side: ls[hi].ent });
          const holder = T[hi], ref = T[1 - hi];
          specs.push({ holder, ref, keyBase: `fk:${r.id}${v}:${hi}`, relName, pk: false, notNull: ls[hi].part === 'obb', unique: true, self: holder === ref });
          later.push(() => attrsInto(holder));
        }
      } else {
        const t = addTable(`t:${r.id}${v}`, nomeTabella(relName));
        T.forEach((ref, i) => specs.push({ holder: t, ref, keyBase: `fk:${r.id}${v}:${i}`, relName, pk: true, notNull: true, unique: false, self: false }));
        later.push(() => attrsInto(t));
      }
    });
  }

  // 4. attributi multipli → nuova tabella (valore + chiave esterna)
  for (const w of [...W.values()]) {
    const owner = tByKey.get(w.key)!;
    let after = owner;
    for (const a of w.mv) {
      const k = `mv:${a.id}${w.id === a.owner ? '' : ':' + w.id}`;
      const t = addTable('t:' + k, nomeTabella(a.name), after);
      after = t;
      addCol(t, 'v:' + k, a.name, { pk: true, src: a.name });
      specs.push({ holder: t, ref: owner, keyBase: 'fk:' + k, relName: '', pk: true, notNull: true, unique: false, self: false });
    }
  }

  // nomi delle chiavi esterne: il nome dell'entità; se più chiavi della stessa tabella
  // puntano alla stessa entità, si aggiunge il nome dell'associazione (e poi un numero)
  const fks: Fk[] = [];
  const count = new Map<string, number>();
  specs.forEach(s => { const k = s.holder.key + '>' + s.ref.key; count.set(k, (count.get(k) || 0) + 1); });
  for (const s of specs) {
    const refPk = pkOf(s.ref);
    if (!refPk.length) continue; // segnalato sotto
    const clash = (count.get(s.holder.key + '>' + s.ref.key) || 0) > 1 || s.self;
    const isIsa = s.keyBase.startsWith('isa:');
    const cols: string[] = [];
    refPk.forEach((rc, i) => {
      let name = isIsa ? rc.name : refPk.length > 1 ? s.ref.name + rc.name : s.ref.name;
      if (clash && s.relName) name += nomeTabella(s.relName);
      const taken = new Set(s.holder.cols.map(c => c.name));
      let n = name, k = 2;
      while (taken.has(n)) n = name + k++;
      const key = `${s.keyBase}:${i}`;
      const col = addCol(s.holder, key, n, { pk: s.pk, fk: true, notNull: s.notNull, unique: s.unique && refPk.length === 1, tipo: rc.tipo });
      // nelle figlie la chiave ereditata dal padre va per prima
      if (isIsa && s.pk) { s.holder.cols.pop(); s.holder.cols.splice(i, 0, col); }
      cols.push(key);
    });
    fks.push({ table: s.holder.key, cols, ref: s.ref.key, refCols: refPk.map(c => c.key), notNull: s.notNull });
  }
  later.forEach(f => f());

  // 5. controlli
  for (const t of tables) {
    if (!pkOf(t).length) problems.push(`La tabella ${t.name} non ha una chiave primaria: aggiungi un attributo chiave (pallino pieno).`);
    const seen = new Set<string>();
    for (const c of t.cols) {
      if (seen.has(c.name)) problems.push(`Nella tabella ${t.name} ci sono due campi «${c.name}»: rinominane uno.`);
      seen.add(c.name);
    }
  }
  const tn = new Set<string>();
  for (const t of tables) { if (tn.has(t.name)) problems.push(`Ci sono due tabelle «${t.name}»: rinominane una.`); tn.add(t.name); }

  return { tables, fks, problems, pendingIsa, unoAUno };
}

/** Vincoli di integrità referenziale, nella forma usata a lezione. */
export function vincoli(s: Schema): string[] {
  const T = new Map(s.tables.map(t => [t.key, t]));
  const C = new Map(s.tables.flatMap(t => t.cols.map(c => [c.key, c] as const)));
  return s.fks.map((f, i) => {
    const t = T.get(f.table)!, r = T.get(f.ref)!;
    const a = f.cols.map(k => `${t.name}.${C.get(k)!.name}`), b = f.refCols.map(k => `${r.name}.${C.get(k)!.name}`);
    const eq = a.length === 1 ? `${a[0]} = ${b[0]}` : `(${a.join(', ')}) = (${b.join(', ')})`;
    return `V${i + 1}(${t.name}): ${eq}`;
  });
}

/** Chiavi esterne obbligatorie che non fanno già parte della chiave primaria. */
export function obbligatorie(s: Schema): string[] {
  return s.tables.flatMap(t => t.cols.filter(c => c.fk && c.notNull && !c.pk).map(c => `${t.name}.${c.name}`));
}
