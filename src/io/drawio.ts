/**
 * Import ed export draw.io (diagrams.net).
 *
 * Export: un file .drawio con una pagina per foglio. Ogni elemento porta con sé
 * i dati di ER Studio (proprietà `er` ed `erJson`), così il file si riapre senza perdite
 * anche dopo averlo spostato o rinominato in draw.io.
 *
 * Import: legge i file di ER Studio e anche diagrammi disegnati a mano in draw.io:
 * - notazione Chen (rettangoli, rombi, ellissi, doppie ellissi, frecce di generalizzazione);
 * - tabelle con le «zampe di gallina» (crow's foot), convertite in entità e associazioni.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */

type Obj = any;
export interface DrawioSheet { id: string; name: string; title: string; m: Obj }
export interface DrawioGeo {
  size(o: Obj, k: 'e' | 'r'): { w: number; h: number };
  notePos(n: Obj, m: Obj): { x: number; y: number };
}

/* ---------------- export ---------------- */

const xa = (s: unknown) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/\n/g, '&#10;');
const r1 = (n: number) => Math.round(n * 10) / 10;
// colori e forme scritti per esteso, così il file appare uguale in ogni versione di draw.io
const INK = 'strokeColor=#000000;fontColor=#000000;fontFamily=Helvetica;';
const ELL = 'shape=ellipse;perimeter=ellipsePerimeter;';
const RIGHT = 'labelPosition=right;verticalLabelPosition=middle;align=left;verticalAlign=middle;spacingLeft=2;';
const LEFT = 'labelPosition=left;verticalLabelPosition=middle;align=right;verticalAlign=middle;spacingRight=2;';

export function toDrawio(sheets: DrawioSheet[], geo: DrawioGeo): string {
  const pages = sheets.map(sh => {
    const m = sh.m; const cells: string[] = [];
    const byId: Record<string, Obj> = {};
    m.ents.forEach((e: Obj) => (byId[e.id] = e)); m.rels.forEach((r: Obj) => (byId[r.id] = r));
    const vertex = (id: string, er: string, json: Obj, label: string, style: string, x: number, y: number, w: number, h: number, parent = '1') =>
      cells.push(`<object id="${xa(id)}" label="${xa(label)}" er="${er}" erJson="${xa(JSON.stringify(json))}">` +
        `<mxCell style="${style}" vertex="1" parent="${parent}"><mxGeometry x="${r1(x - w / 2)}" y="${r1(y - h / 2)}" width="${r1(w)}" height="${r1(h)}" as="geometry"/></mxCell></object>`);
    const edge = (id: string, er: string, json: Obj, label: string, style: string, src: string, tgt: string, lx?: number) =>
      cells.push(`<object id="${xa(id)}" label="${xa(label)}" er="${er}" erJson="${xa(JSON.stringify(json))}">` +
        `<mxCell style="${style}" edge="1" parent="1" source="${xa(src)}" target="${xa(tgt)}"><mxGeometry relative="1"${lx != null ? ` x="${lx}"` : ''} as="geometry"/></mxCell></object>`);

    m.ents.forEach((e: Obj) => {
      const s = geo.size(e, 'e');
      vertex(e.id, 'ent', e, e.name, `rounded=0;whiteSpace=wrap;html=1;fontStyle=1;fillColor=#ffffff;${INK}`, e.x, e.y, s.w, s.h);
    });
    m.rels.forEach((r: Obj) => {
      const s = geo.size(r, 'r');
      vertex(r.id, 'rel', r, r.name, `rhombus;shape=rhombus;perimeter=rhombusPerimeter;whiteSpace=wrap;html=1;fillColor=#ffffff;${INK}`, r.x, r.y, s.w, s.h);
    });
    m.links.forEach((l: Obj) => {
      if (!byId[l.ent] || !byId[l.rel]) return;
      edge(l.id, 'link', l, l.card || '', `endArrow=none;html=1;${l.part === 'fac' ? 'dashed=1;' : ''}fontStyle=1;labelBackgroundColor=#ffffff;${INK}`, l.ent, l.rel, -0.7);
    });
    m.attrs.forEach((a: Obj) => {
      const o = byId[a.owner]; if (!o) return;
      const x = o.x + a.dx, y = o.y + a.dy;
      const s = geo.size(o, o.id[0] === 'r' ? 'r' : 'e');
      const side = Math.abs(a.dx) / (s.w / 2 + 20) >= Math.abs(a.dy) / (s.h / 2 + 20) ? (a.dx >= 0 ? 'right' : 'left') : (a.dy < 0 ? 'top' : 'bottom');
      // attributo composto sopra o sotto: il nome va a sinistra, le componenti a destra
      const lab = a.kind === 'comp' && (side === 'top' || side === 'bottom') ? LEFT : side === 'right' ? RIGHT : side === 'left' ? LEFT
        : side === 'top' ? 'labelPosition=center;verticalLabelPosition=top;align=center;verticalAlign=bottom;'
        : 'labelPosition=center;verticalLabelPosition=bottom;align=center;verticalAlign=top;';
      const shape = a.kind === 'comp' ? 'rounded=0;' : a.kind === 'multi' ? 'ellipse;shape=doubleEllipse;perimeter=ellipsePerimeter;' : `ellipse;${ELL}`;
      const fill = a.kind === 'key' ? 'fillColor=#000000;' : 'fillColor=#ffffff;';
      const d = a.kind === 'multi' ? 13 : 10;
      vertex(a.id, 'attr', a, a.name, `${shape}html=1;${fill}${lab}fontSize=11;${INK}`, x, y, d, d);
      edge(a.id + '_e', 'attrEdge', {}, '', `endArrow=none;html=1;${INK}`, a.owner, a.id);
      (a.kind === 'comp' ? a.subs || [] : []).forEach((sub: string, k: number) => {
        const sid = `${a.id}_s${k}`;
        // le componenti in colonna sotto il quadratino, collegate «a pettine»
        const L = side === 'left', sx = x + (L ? -16 : 16), sy = y + 18 + k * 16;
        vertex(sid, 'sub', {}, sub, `ellipse;${ELL}html=1;fillColor=#ffffff;${L ? LEFT : RIGHT}fontSize=10;${INK}`, sx, sy, 8, 8);
        edge(sid + '_e', 'attrEdge', {}, '', `endArrow=none;html=1;edgeStyle=orthogonalEdgeStyle;rounded=0;exitX=0.5;exitY=1;exitDx=0;exitDy=0;entryX=${L ? 1 : 0};entryY=0.5;entryDx=0;entryDy=0;${INK}`, a.id, sid);
      });
    });
    m.isas.forEach((i: Obj) => {
      if (!byId[i.parent]) return;
      i.children.filter((c: string) => byId[c]).forEach((c: string, k: number) =>
        edge(`${i.id}_${k}`, 'isa', k === 0 ? i : { id: i.id }, k === 0 && i.cov ? `(${i.cov})` : '',
          `edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=block;endFill=0;endSize=10;labelBackgroundColor=#ffffff;${INK}`, c, i.parent, 0.6));
    });
    m.notes.forEach((n: Obj) => {
      const p = geo.notePos(n, m); const lines = String(n.text || '').split('\n');
      const w = Math.max(40, ...lines.map(l => l.length * 6)) + 10, h = lines.length * 15 + 8;
      vertex(n.id, 'note', n, n.text, `text;html=0;strokeColor=none;fillColor=none;whiteSpace=wrap;align=center;verticalAlign=middle;fontStyle=2;fontSize=10;fontColor=#333333;`, p.x, p.y, w, h);
    });
    return `<diagram id="${xa(sh.id)}" name="${xa(sh.name)}"><mxGraphModel dx="1123" dy="794" grid="1" gridSize="10" guides="1" page="1" pageScale="1" pageWidth="1123" pageHeight="794" math="0" shadow="0">` +
      `<root><object id="0" label="" erTitle="${xa(sh.title)}"><mxCell/></object><mxCell id="1" parent="0"/>${cells.join('')}</root></mxGraphModel></diagram>`;
  });
  return `<mxfile host="ER Studio" type="device">${pages.join('')}</mxfile>`;
}

/* ---------------- import ---------------- */

export function isDrawio(text: string): boolean {
  return /<mxfile[\s>]|<mxGraphModel[\s>]/.test(text);
}

const ENT: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&apos;': "'", '&nbsp;': ' ' };
function plain(v: string): string {
  return v.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(div|p|li)>/gi, '\n').replace(/<[^>]*>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&[a-z]+;|&#39;/gi, s => ENT[s.toLowerCase()] ?? s)
    .split('\n').map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
}
function styleMap(s: string): Record<string, string> {
  const o: Record<string, string> = {};
  (s || '').split(';').forEach((p, k) => {
    if (!p) return;
    const i = p.indexOf('=');
    if (i >= 0) { o[p.slice(0, i)] = p.slice(i + 1); return; }
    o[p] = '1';
    if (k === 0) o._shape = p; // la prima parola senza «=» è la forma (ellipse, rhombus, text…)
  });
  return o;
}

async function inflate(b64: string): Promise<string> {
  const bin = Uint8Array.from(atob(b64.trim()), c => c.charCodeAt(0));
  const ds = new (globalThis as any).DecompressionStream('deflate-raw');
  const out = await new Response(new Blob([bin]).stream().pipeThrough(ds)).text();
  return decodeURIComponent(out);
}

interface Cell { id: string; vertex: boolean; edge: boolean; parent: string; source: string; target: string;
  label: string; html: string; st: Record<string, string>; x: number; y: number; w: number; h: number;
  er: string; json: Obj; props: Record<string, string>; sp: [number, number] | null; tp: [number, number] | null }

function readCells(model: Element): Cell[] {
  const out: Cell[] = [];
  const root = model.getElementsByTagName('root')[0]; if (!root) return out;
  for (const el of Array.from(root.children)) {
    const isWrap = el.tagName === 'object' || el.tagName === 'UserObject';
    const c = isWrap ? el.getElementsByTagName('mxCell')[0] : el;
    if (!c) continue;
    const g = c.getElementsByTagName('mxGeometry')[0];
    const raw = (isWrap ? el.getAttribute('label') : c.getAttribute('value')) || '';
    let json: Obj = null;
    if (isWrap && el.getAttribute('erJson')) { try { json = JSON.parse(el.getAttribute('erJson')!); } catch { json = null; } }
    const pt = (as: string): [number, number] | null => {
      const q = g && Array.from(g.getElementsByTagName('mxPoint')).find(x => x.getAttribute('as') === as);
      return q ? [+(q.getAttribute('x') || 0), +(q.getAttribute('y') || 0)] : null;
    };
    const props: Record<string, string> = {};
    if (isWrap) for (const a of Array.from(el.attributes)) props[a.name] = a.value;
    out.push({
      id: (isWrap ? el.getAttribute('id') : c.getAttribute('id')) || '',
      vertex: c.getAttribute('vertex') === '1', edge: c.getAttribute('edge') === '1',
      parent: c.getAttribute('parent') || '', source: c.getAttribute('source') || '', target: c.getAttribute('target') || '',
      label: plain(raw), html: raw, st: styleMap(c.getAttribute('style') || ''),
      x: +(g?.getAttribute('x') || 0), y: +(g?.getAttribute('y') || 0), w: +(g?.getAttribute('width') || 0), h: +(g?.getAttribute('height') || 0),
      er: (isWrap && el.getAttribute('er')) || '', json, props, sp: pt('sourcePoint'), tp: pt('targetPoint'),
    });
  }
  return out;
}

type Uid = (p: string) => string;
const CARD_MANY = /^(n|m|\*|many)$/i;

function parseCard(lbl: string): { card: string | null; part: string | null } {
  const t = lbl.replace(/\s/g, '');
  let mm = /^\(?([01]),([1nNmM*])\)?$/.exec(t) || /^([01])\.\.([1nNmM*])$/.exec(t);
  if (mm) return { card: mm[2] === '1' ? '1' : mm[2] === '*' ? 'N' : mm[2].toUpperCase(), part: mm[1] === '0' ? 'fac' : 'obb' };
  mm = /^([1nNmM*])$/.exec(t);
  if (mm) return { card: mm[1] === '*' ? 'N' : mm[1].toUpperCase(), part: null };
  return { card: null, part: null };
}
function crowsFoot(arrow: string | undefined): { card: string | null; opt: boolean | null } {
  if (!arrow || !/^ER/.test(arrow)) return { card: null, opt: null };
  const many = /many/i.test(arrow);
  const opt = /zero/i.test(arrow) ? true : /mandOne|oneToMany/i.test(arrow) ? false : null;
  return { card: many ? 'N' : '1', opt };
}

function sheetFrom(cells: Cell[], uid: Uid): { m: Obj; title: string; foreign: boolean } {
  const m: Obj = { ents: [], rels: [], links: [], attrs: [], isas: [], notes: [], k: 1, tx: 0, ty: 0 };
  const byId = new Map(cells.map(c => [c.id, c]));
  const root0 = cells.find(c => c.id === '0');
  const title = root0?.props.erTitle || '';
  // posizione assoluta (gruppi e tabelle hanno coordinate relative)
  const abs = (c: Cell): [number, number] => {
    let x = c.x, y = c.y, p = byId.get(c.parent);
    while (p && p.vertex) { x += p.x; y += p.y; p = byId.get(p.parent); }
    return [x + c.w / 2, y + c.h / 2];
  };
  const isTable = (c: Cell) => c.vertex && (c.st._shape === 'swimlane' || c.st.shape === 'table' || c.st.shape === 'swimlane');
  const inTable = (c: Cell) => { let p = byId.get(c.parent); while (p) { if (isTable(p)) return p; p = byId.get(p.parent); } return null; };
  const labelOfEdge = (e: Cell) => [e.label, ...cells.filter(c => c.parent === e.id && c.vertex).map(c => c.label)].filter(Boolean).join(' ');

  const kindOf = new Map<string, string>();
  let foreign = false;
  for (const c of cells) {
    if (!c.vertex || c.id === '0' || c.id === '1') continue;
    if (c.er) { kindOf.set(c.id, c.er); continue; }
    if (byId.get(c.parent)?.edge) continue; // etichetta di una linea
    if (inTable(c)) continue;
    foreign = true;
    const sh = c.st._shape, shape = c.st.shape || '';
    if (isTable(c)) kindOf.set(c.id, 'ent');
    else if (sh === 'text' || shape === 'text' || c.st.text || sh === 'edgeLabel'
      || (c.st.strokeColor === 'none' && (c.st.fillColor === 'none' || !c.st.fillColor) && sh !== 'ellipse' && sh !== 'rhombus')) kindOf.set(c.id, 'note');
    else if (sh === 'rhombus' || shape === 'rhombus') kindOf.set(c.id, 'rel');
    else if (sh === 'ellipse' || shape === 'ellipse' || shape === 'doubleEllipse') kindOf.set(c.id, 'attr');
    else if (c.label) kindOf.set(c.id, 'ent');
  }
  const idMap = new Map<string, string>();
  const newId = (c: Cell, p: string) => {
    const want = c.json?.id; const id = want && want[0] === p && !idMap.has(c.id) && ![...idMap.values()].includes(want) ? want : uid(p);
    idMap.set(c.id, id); return id;
  };
  const pos = new Map<string, [number, number]>();
  const noteOf = new Map<string, Obj>();
  for (const c of cells) {
    const k = kindOf.get(c.id); if (!k) continue;
    const [x, y] = abs(c); pos.set(c.id, [x, y]);
    if (k === 'ent') {
      const e: Obj = { ...(c.json || {}), id: newId(c, 'e'), name: c.label || 'Entità', x, y };
      if (!c.json) { delete e.w; delete e.h; }
      m.ents.push(e);
    } else if (k === 'rel') {
      m.rels.push({ dir: '', ...(c.json || {}), id: newId(c, 'r'), name: c.label || 'associazione', x, y });
    } else if (k === 'note') {
      const n: Obj = { ...(c.json || {}), id: newId(c, 'n'), text: c.label, x, y };
      delete n.anchor; delete n.dx; delete n.dy;
      if (n.text) { m.notes.push(n); noteOf.set(c.id, n); }
    }
  }
  const ent = (cid: string) => (kindOf.get(cid) === 'ent' ? idMap.get(cid) : undefined);
  const rel = (cid: string) => (kindOf.get(cid) === 'rel' ? idMap.get(cid) : undefined);
  const objPos = (id: string) => { const o = m.ents.find((e: Obj) => e.id === id) || m.rels.find((r: Obj) => r.id === id); return o ? [o.x, o.y] : null; };

  // ---- linee: estremi agganciati oppure solo appoggiati vicino a una forma ----
  const offOf = (pid: string): [number, number] => { let x = 0, y = 0, p = byId.get(pid); while (p && p.vertex) { x += p.x; y += p.y; p = byId.get(p.parent); } return [x, y]; };
  const box = (c: Cell) => { const [cx, cy] = abs(c); return { x1: cx - c.w / 2, y1: cy - c.h / 2, x2: cx + c.w / 2, y2: cy + c.h / 2, cx, cy }; };
  const distBox = (c: Cell, x: number, y: number) => { const b = box(c); return Math.hypot(Math.max(b.x1 - x, 0, x - b.x2), Math.max(b.y1 - y, 0, y - b.y2)); };
  const shapes = cells.filter(c => ['ent', 'rel', 'attr'].includes(kindOf.get(c.id) || ''));
  const shapeAt = (x: number, y: number, tol = 14) => {
    let best: Cell | null = null, bd = Infinity;
    for (const c of shapes) { const d = distBox(c, x, y); const dc = Math.hypot(abs(c)[0] - x, abs(c)[1] - y); if (d <= tol && d * 1000 + dc < bd) { bd = d * 1000 + dc; best = c; } }
    return best;
  };
  // un estremo agganciato al testo dentro un gruppo vale per la forma del gruppo
  const lift = (id: string) => { let c = byId.get(id); while (c && !kindOf.has(c.id)) c = byId.get(c.parent); return c && c.vertex ? c.id : id; };
  const edges = cells.filter(c => c.edge);
  const freeEnd = new Map<string, { end: 'source' | 'target'; x: number; y: number }>();
  for (const e of edges) {
    const [ox, oy] = offOf(e.parent);
    for (const end of ['source', 'target'] as const) {
      if (e[end]) { e[end] = lift(e[end]); continue; }
      const p = end === 'source' ? e.sp : e.tp; if (!p) continue;
      const hit = shapeAt(p[0] + ox, p[1] + oy);
      if (hit) e[end] = hit.id; else freeEnd.set(e.id, { end, x: p[0] + ox, y: p[1] + oy });
    }
  }
  // testo libero vicino a un punto (per i pallini senza nome e le linee «a lecca-lecca»)
  const usedNotes = new Set<string>();
  const textNear = (x: number, y: number, max = 90) => {
    let best: Cell | null = null, bd = max;
    for (const c of cells) {
      if (kindOf.get(c.id) !== 'note' || usedNotes.has(c.id) || !c.label) continue;
      const d = distBox(c, x, y); if (d < bd) { bd = d; best = c; }
    }
    if (best) usedNotes.add(best.id);
    return best?.label || '';
  };

  // attributi: collegati con una linea al loro proprietario, o almeno vicini
  const neigh = (id: string) => edges.filter(e => e.source === id || e.target === id).map(e => (e.source === id ? e.target : e.source)).filter(Boolean);
  for (const c of cells) {
    if (kindOf.get(c.id) !== 'attr') continue;
    const ns = neigh(c.id);
    let ownerCell = ns.find(n => ent(n) || rel(n));
    if (!ownerCell) {
      if (ns.some(n => kindOf.get(n) === 'attr')) continue; // componente di un attributo composto
      // nessuna linea: il proprietario è l'entità o l'associazione più vicina
      const [x, y] = abs(c);
      let bd = 260;
      for (const o of cells) { if (!ent(o.id) && !rel(o.id)) continue; const d = distBox(o, x, y); if (d < bd) { bd = d; ownerCell = o.id; } }
      if (!ownerCell) continue;
    }
    if (!c.label && !c.json) { const [x, y] = abs(c); c.label = textNear(x, y, 60); }
    const owner = idMap.get(ownerCell)!;
    const subs = ns.filter(n => n !== ownerCell && (kindOf.get(n) === 'attr' || kindOf.get(n) === 'sub' || (!kindOf.has(n) && byId.get(n)?.vertex)))
      .map(n => byId.get(n)!).filter(s => s.label).sort((a, b) => abs(a)[1] - abs(b)[1] || abs(a)[0] - abs(b)[0]);
    subs.forEach(s => kindOf.set(s.id, 'sub'));
    let k: string = c.json?.kind || '';
    if (!c.json) {
      const fill = (c.st.fillColor || '').toLowerCase();
      if (/<u>|text-decoration:\s*underline/i.test(c.html) || (+c.st.fontStyle & 4) || fill === '#000000' || fill === 'black') k = 'key';
      else if (c.st.shape === 'doubleEllipse' || c.st.double === '1') k = 'multi';
      else k = 'simple';
    }
    if (subs.length && owner[0] === 'e') k = 'comp';
    else if (k === 'comp' && !subs.length && !c.json) k = 'simple';
    if (owner[0] === 'r') k = 'simple';
    const [x, y] = abs(c); const op = objPos(owner)!;
    const a: Obj = { lx: null, ly: null, ...(c.json || {}), id: newId(c, 'a'), owner, kind: k, name: c.label || 'attributo', dx: x - op[0], dy: y - op[1],
      subs: k === 'comp' ? (subs.length ? subs.map(s => s.label) : c.json?.subs || []) : [] };
    m.attrs.push(a);
  }
  // linee da un'entità a una casella di testo, di solito con il pallino in fondo: il testo è il nome
  // dell'attributo (pallino pieno = chiave)
  for (const e of edges) {
    if (e.er) continue;
    for (const [tEnd, oEnd] of [['target', 'source'], ['source', 'target']] as const) {
      const t = byId.get(e[tEnd]); const owner = ent(e[oEnd]) || rel(e[oEnd]);
      if (!t || !owner || kindOf.get(t.id) !== 'note' || usedNotes.has(t.id) || !t.label) continue;
      const arrow = (tEnd === 'target' ? e.st.endArrow : e.st.startArrow) || '';
      const fill = tEnd === 'target' ? e.st.endFill : e.st.startFill;
      const dot = /oval|circle|dot/i.test(arrow);
      if (!dot && arrow && arrow !== 'none') continue;
      usedNotes.add(t.id);
      const [x, y] = abs(t); const op = objPos(owner)!;
      const key = (dot && fill !== '0') || /<u>|text-decoration:\s*underline/i.test(t.html) || (+t.st.fontStyle & 4);
      t.label.split('\n').forEach((name, k) => m.attrs.push({ id: uid('a'), owner, kind: key && k === 0 && owner[0] === 'e' ? 'key' : 'simple', name, dx: x - op[0], dy: y - op[1] + k * 16, lx: null, ly: null, subs: [] }));
      break;
    }
  }
  // linee che partono da un'entità e finiscono nel vuoto (spesso con un pallino in fondo): attributi
  for (const e of edges) {
    const f = freeEnd.get(e.id); if (!f || e.er) continue;
    const other = f.end === 'source' ? e.target : e.source;
    const owner = ent(other) || rel(other); if (!owner) continue;
    const arrow = f.end === 'source' ? e.st.startArrow : e.st.endArrow;
    const fill = f.end === 'source' ? e.st.startFill : e.st.endFill;
    const name = labelOfEdge(e) || textNear(f.x, f.y, 60);
    if (!name) continue;
    const op = objPos(owner)!;
    const key = /oval|circle|dot/i.test(arrow || '') && fill !== '0' || /<u>/i.test(e.html);
    m.attrs.push({ id: uid('a'), owner, kind: key && owner[0] === 'e' ? 'key' : 'simple', name, dx: f.x - op[0], dy: f.y - op[1], lx: null, ly: null, subs: [] });
  }
  // tabelle (crow's foot): ogni riga diventa un attributo; le chiavi esterne si saltano,
  // perché diventano associazioni (le linee tra le tabelle)
  for (const t of cells.filter(c => isTable(c) && ent(c.id))) {
    const owner = ent(t.id)!;
    const leaves = cells.filter(c => c.vertex && c.label && inTable(c) === t && !cells.some(x => x.parent === c.id && x.vertex && x.label));
    const rows = new Map<string, Cell[]>(); // le tabelle nuove hanno righe di più celle («PK» | «id»)
    leaves.forEach(c => {
      const k = c.parent === t.id ? c.id : c.parent;
      if (!rows.has(k)) rows.set(k, []);
      rows.get(k)!.push(c);
    });
    const list = [...rows.values()].flatMap(cs => {
      cs.sort((a, b) => abs(a)[0] - abs(b)[0]);
      const y = abs(cs[0])[1];
      const lines = cs.length === 1 ? cs[0].label.split('\n') : [cs.map(c => c.label).join(' ')];
      const under = cs.some(c => +c.st.fontStyle & 4 || /<u>/i.test(c.html));
      return lines.map((line, k) => ({ line, y: y + k, under }));
    }).sort((a, b) => a.y - b.y);
    for (const r of list) {
      const flags = /\b(PK|FK)\b/gi;
      const isKey = /\bPK\b/i.test(r.line) || r.under;
      if (/\bFK\b/i.test(r.line) && !/\bPK\b/i.test(r.line)) continue;
      const name = r.line.replace(flags, '').replace(/^[\s,|+#-]+/, '')
        .replace(/\s*:.*$/, '') // «nome: tipo»
        .replace(/\s+(int|integer|bigint|smallint|serial|varchar|char|text|date|datetime|timestamp|time|decimal|numeric|float|double|real|bool|boolean)\b.*$/i, '') // «nome TIPO»
        .trim();
      if (name) m.attrs.push({ id: uid('a'), owner, kind: isKey ? 'key' : 'simple', name, dx: 0, dy: 0, lx: null, ly: null, subs: [], _auto: 1 });
    }
  }

  // linee entità–associazione, generalizzazioni, crow's foot entità–entità
  const isaBy = new Map<string, Obj>();
  for (const e of edges) {
    const er = e.er; const lbl = labelOfEdge(e);
    const sE = ent(e.source), tE = ent(e.target), sR = rel(e.source), tR = rel(e.target);
    if (er === 'link' || (!er && ((sE && tR) || (sR && tE)))) {
      const eId = (sE || tE)!, rId = (sR || tR)!; if (!eId || !rId) continue;
      const pc = parseCard(lbl);
      const l: Obj = { ...(e.json || {}), id: e.json?.id && !m.links.some((x: Obj) => x.id === e.json.id) ? e.json.id : uid('l'), ent: eId, rel: rId };
      if (e.json) { l.card = pc.card ?? (lbl ? l.card : null); l.part = e.st.dashed === '1' ? 'fac' : e.json.part == null ? null : 'obb'; }
      else { l.card = pc.card; l.part = pc.part ?? (e.st.dashed === '1' ? 'fac' : null); }
      m.links.push(l);
      continue;
    }
    const isIsa = er === 'isa' || (!er && sE && tE && /block|classic|open|triangle/.test(e.st.endArrow || 'classic') && !/^ER/.test(e.st.endArrow || '') && !/^ER/.test(e.st.startArrow || '') && e.st.endArrow !== 'none');
    if (isIsa && sE && tE) {
      const key = e.json?.id ? 'id:' + e.json.id : 'p:' + tE;
      let i = isaBy.get(key);
      if (!i) { i = { cov: 't,e', ...(e.json?.parent ? e.json : {}), id: e.json?.id && e.json.id[0] === 'i' ? e.json.id : uid('i'), parent: tE, children: [] }; isaBy.set(key, i); }
      if (e.json?.parent) Object.assign(i, { ...e.json, parent: tE, children: i.children });
      const cv = /\(\s*([tp])\s*,\s*([es])\s*\)/i.exec(lbl); if (cv) i.cov = `${cv[1].toLowerCase()},${cv[2].toLowerCase()}`;
      if (!i.children.includes(sE)) i.children.push(sE);
      continue;
    }
    if (!er && sE && tE && sE !== tE) {
      // crow's foot: una nuova associazione a metà strada
      const a = crowsFoot(e.st.startArrow), b = crowsFoot(e.st.endArrow);
      const ps = objPos(sE)!, pt = objPos(tE)!;
      const r = { id: uid('r'), name: lbl || 'associazione', x: (ps[0] + pt[0]) / 2, y: (ps[1] + pt[1]) / 2, dir: '' };
      m.rels.push(r);
      const cs = a.card, ct = b.card === 'N' && cs === 'N' ? 'M' : b.card;
      m.links.push({ id: uid('l'), ent: sE, rel: r.id, card: cs, part: b.opt == null ? null : b.opt ? 'fac' : 'obb' });
      m.links.push({ id: uid('l'), ent: tE, rel: r.id, card: ct, part: a.opt == null ? null : a.opt ? 'fac' : 'obb' });
    }
  }
  isaBy.forEach(i => { if (i.children.length) m.isas.push(i); });
  // nei file disegnati a mano: se qualche linea è tratteggiata, quelle continue sono obbligatorie
  if (foreign && edges.some(e => !e.er && e.st.dashed === '1')) m.links.forEach((l: Obj) => { if (l.part == null) l.part = 'obb'; });
  // copertura scritta in un testo vicino alla generalizzazione: «T, D», «(p,s)», «totale, esclusiva»…
  if (foreign && m.isas.length) {
    for (const [cid, n] of noteOf) {
      if (usedNotes.has(cid)) continue;
      const mm = /^\(?\s*([tp])[a-z]*\s*[,;]\s*([deso])[a-z]*\s*\)?$/i.exec(n.text); if (!mm) continue;
      let best: Obj = null, bd = Infinity;
      for (const i of m.isas) {
        const p = objPos(i.parent)!; const cs = i.children.map((c: string) => objPos(c)!);
        const mx = (p[0] + cs.reduce((s: number, c: number[]) => s + c[0], 0) / cs.length) / 2, my = (p[1] + cs.reduce((s: number, c: number[]) => s + c[1], 0) / cs.length) / 2;
        const d = Math.min(Math.hypot(n.x - mx, n.y - my), Math.hypot(n.x - p[0], n.y - p[1]));
        if (d < bd) { bd = d; best = i; }
      }
      if (best && bd < 400) { best.cov = `${mm[1].toLowerCase()},${/[de]/i.test(mm[2]) ? 'e' : 's'}`; usedNotes.add(cid); }
    }
  }
  if (usedNotes.size) m.notes = m.notes.filter((n: Obj) => ![...usedNotes].some(id => noteOf.get(id) === n));
  return { m, title, foreign };
}

/** Legge un file draw.io (.drawio, .xml o .drawio.svg). Restituisce i fogli, o null. */
export async function fromDrawio(text: string, uid: Uid): Promise<{ sheets: DrawioSheet[]; foreign: boolean } | null> {
  const P = new DOMParser();
  let xml = text;
  if (/^\s*(<\?xml[^>]*>\s*)?(<!DOCTYPE[^>]*>\s*)?<svg/i.test(text)) {
    const svg = P.parseFromString(text, 'image/svg+xml').documentElement;
    xml = svg.getAttribute('content') || '';
  }
  const d = P.parseFromString(xml, 'text/xml');
  if (d.getElementsByTagName('parsererror').length) return null;
  const models: { name: string; id: string; model: Element }[] = [];
  const diagrams = Array.from(d.getElementsByTagName('diagram'));
  if (diagrams.length) {
    for (const g of diagrams) {
      let model = g.getElementsByTagName('mxGraphModel')[0];
      if (!model) {
        const body = (g.textContent || '').trim(); if (!body) continue;
        try { model = P.parseFromString(await inflate(body), 'text/xml').getElementsByTagName('mxGraphModel')[0]; } catch { continue; }
      }
      if (model) models.push({ name: g.getAttribute('name') || '', id: g.getAttribute('id') || '', model });
    }
  } else {
    const model = d.getElementsByTagName('mxGraphModel')[0]; if (model) models.push({ name: '', id: '', model });
  }
  if (!models.length) return null;
  let foreign = false;
  const sheets = models.map((g, i) => {
    const s = sheetFrom(readCells(g.model), uid); foreign = foreign || s.foreign;
    return { id: uid('s'), name: g.name || `Foglio ${i + 1}`, title: s.title, m: s.m };
  });
  return { sheets, foreign };
}
