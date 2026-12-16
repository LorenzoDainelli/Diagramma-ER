// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest';
import { toDrawio, fromDrawio, isDrawio } from '../../src/io/drawio';

let n = 0;
const uid = (p: string) => `${p}_t${n++}`;
const geo = { size: (_o: unknown, k: 'e' | 'r') => (k === 'r' ? { w: 110, h: 58 } : { w: 110, h: 46 }), notePos: (o: any) => ({ x: o.x, y: o.y }) };

function sample() {
  return {
    ents: [{ id: 'e_ag', name: 'Agenzia', x: 200, y: 200 }, { id: 'e_tr', name: 'Transazione', x: 600, y: 200 },
      { id: 'e_im', name: 'Immobile', x: 600, y: 500 }, { id: 'e_ab', name: 'Abitazione', x: 500, y: 650 }],
    rels: [{ id: 'r_ef', name: 'effettua', x: 400, y: 200, dir: 'r' }],
    links: [{ id: 'l_1', ent: 'e_ag', rel: 'r_ef', card: '1', part: 'fac' }, { id: 'l_2', ent: 'e_tr', rel: 'r_ef', card: 'N', part: 'obb' }],
    attrs: [
      { id: 'a_1', owner: 'e_ag', kind: 'key', name: 'CodAgenzia', dx: 0, dy: -62, lx: null, ly: null, subs: [] },
      { id: 'a_2', owner: 'e_ag', kind: 'comp', name: 'Indirizzo', dx: -60, dy: 64, lx: null, ly: null, subs: ['Via', 'Città'] },
      { id: 'a_3', owner: 'e_ag', kind: 'multi', name: 'Telefoni', dx: 70, dy: 64, lx: null, ly: null, subs: [] },
      { id: 'a_4', owner: 'r_ef', kind: 'simple', name: 'Data', dx: 0, dy: -50, lx: null, ly: null, subs: [] },
    ],
    isas: [{ id: 'i_1', parent: 'e_im', children: ['e_ab'], cov: 'p,e' }],
    notes: [{ id: 'n_1', text: 'Una nota\nsu due righe', x: 300, y: 400 }],
    k: 1, tx: 0, ty: 0,
  };
}

describe('draw.io', () => {
  it('export e reimport senza perdite', async () => {
    const m = sample();
    const xml = toDrawio([{ id: 's1', name: 'Foglio A', title: 'Titolo', m }], geo);
    expect(isDrawio(xml)).toBe(true);
    const r = (await fromDrawio(xml, uid))!;
    expect(r.foreign).toBe(false);
    const s = r.sheets[0];
    expect(s.name).toBe('Foglio A');
    expect(s.title).toBe('Titolo');
    const b = s.m;
    expect(b.ents.map((e: any) => [e.id, e.name, e.x, e.y])).toEqual(m.ents.map(e => [e.id, e.name, e.x, e.y]));
    expect(b.rels[0]).toMatchObject({ id: 'r_ef', name: 'effettua', dir: 'r', x: 400, y: 200 });
    expect(b.links).toEqual(m.links);
    expect(b.attrs.map((a: any) => [a.id, a.owner, a.kind, a.name, a.dx, a.dy, a.subs])).toEqual(m.attrs.map(a => [a.id, a.owner, a.kind, a.name, a.dx, a.dy, a.subs]));
    expect(b.isas).toEqual(m.isas);
    expect(b.notes[0]).toMatchObject({ text: 'Una nota\nsu due righe', x: 300, y: 400 });
  });

  it('le modifiche fatte in draw.io arrivano nel diagramma', async () => {
    let xml = toDrawio([{ id: 's1', name: 'F', title: '', m: sample() }], geo);
    xml = xml.replace('label="Agenzia"', 'label="Filiale"').replace(/(<object id="l_1" label=")1"/, '$1N"');
    const b = (await fromDrawio(xml, uid))!.sheets[0].m;
    expect(b.ents[0].name).toBe('Filiale');
    expect(b.links[0].card).toBe('N');
  });

  it('diagramma Chen disegnato a mano in draw.io', async () => {
    const xml = `<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>
      <mxCell id="p" value="Persona" style="whiteSpace=wrap;html=1;align=center;" vertex="1" parent="1"><mxGeometry x="100" y="100" width="100" height="40" as="geometry"/></mxCell>
      <mxCell id="c" value="Comune" style="whiteSpace=wrap;html=1;align=center;" vertex="1" parent="1"><mxGeometry x="400" y="100" width="100" height="40" as="geometry"/></mxCell>
      <mxCell id="r" value="abita" style="shape=rhombus;perimeter=rhombusPerimeter;whiteSpace=wrap;html=1;align=center;" vertex="1" parent="1"><mxGeometry x="250" y="95" width="100" height="50" as="geometry"/></mxCell>
      <mxCell id="k" value="&lt;u&gt;CF&lt;/u&gt;" style="ellipse;whiteSpace=wrap;html=1;align=center;" vertex="1" parent="1"><mxGeometry x="100" y="0" width="80" height="40" as="geometry"/></mxCell>
      <mxCell id="t" value="Telefono" style="ellipse;shape=doubleEllipse;whiteSpace=wrap;html=1;" vertex="1" parent="1"><mxGeometry x="0" y="0" width="80" height="40" as="geometry"/></mxCell>
      <mxCell id="i" value="Indirizzo" style="ellipse;whiteSpace=wrap;html=1;" vertex="1" parent="1"><mxGeometry x="0" y="200" width="80" height="40" as="geometry"/></mxCell>
      <mxCell id="v" value="Via" style="ellipse;whiteSpace=wrap;html=1;" vertex="1" parent="1"><mxGeometry x="0" y="300" width="60" height="30" as="geometry"/></mxCell>
      <mxCell id="s" value="Studente" style="whiteSpace=wrap;html=1;" vertex="1" parent="1"><mxGeometry x="100" y="300" width="100" height="40" as="geometry"/></mxCell>
      <mxCell id="e1" value="(1,1)" style="endArrow=none;html=1;" edge="1" parent="1" source="p" target="r"><mxGeometry relative="1" as="geometry"/></mxCell>
      <mxCell id="e2" value="(0,N)" style="endArrow=none;html=1;" edge="1" parent="1" source="r" target="c"><mxGeometry relative="1" as="geometry"/></mxCell>
      <mxCell id="e3" style="endArrow=none;html=1;" edge="1" parent="1" source="p" target="k"><mxGeometry relative="1" as="geometry"/></mxCell>
      <mxCell id="e4" style="endArrow=none;html=1;" edge="1" parent="1" source="t" target="p"><mxGeometry relative="1" as="geometry"/></mxCell>
      <mxCell id="e5" style="endArrow=none;html=1;" edge="1" parent="1" source="p" target="i"><mxGeometry relative="1" as="geometry"/></mxCell>
      <mxCell id="e6" style="endArrow=none;html=1;" edge="1" parent="1" source="i" target="v"><mxGeometry relative="1" as="geometry"/></mxCell>
      <mxCell id="e7" value="(t,e)" style="endArrow=block;endFill=0;html=1;" edge="1" parent="1" source="s" target="p"><mxGeometry relative="1" as="geometry"/></mxCell>
      </root></mxGraphModel>`;
    const r = (await fromDrawio(xml, uid))!;
    expect(r.foreign).toBe(true);
    const m = r.sheets[0].m;
    expect(m.ents.map((e: any) => e.name).sort()).toEqual(['Comune', 'Persona', 'Studente']);
    expect(m.rels.map((e: any) => e.name)).toEqual(['abita']);
    const pid = m.ents.find((e: any) => e.name === 'Persona').id;
    expect(m.links.find((l: any) => l.ent === pid)).toMatchObject({ card: '1', part: 'obb' });
    expect(m.links.find((l: any) => l.ent !== pid)).toMatchObject({ card: 'N', part: 'fac' });
    const at = Object.fromEntries(m.attrs.map((a: any) => [a.name, a]));
    expect(at.CF.kind).toBe('key');
    expect(at.Telefono.kind).toBe('multi');
    expect(at.Indirizzo).toMatchObject({ kind: 'comp', subs: ['Via'] });
    expect(at.Via).toBeUndefined();
    expect(m.isas).toEqual([expect.objectContaining({ parent: pid, children: [m.ents.find((e: any) => e.name === 'Studente').id], cov: 't,e' })]);
  });

  it('tabelle crow\'s foot e file compresso', async () => {
    const model = `<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>
      <mxCell id="a" value="Cliente" style="shape=table;startSize=30;container=1;" vertex="1" parent="1"><mxGeometry x="0" y="0" width="180" height="90" as="geometry"/></mxCell>
      <mxCell id="a1" value="" style="shape=tableRow;" vertex="1" parent="a"><mxGeometry y="30" width="180" height="30" as="geometry"/></mxCell>
      <mxCell id="a1a" value="PK" style="shape=partialRectangle;" vertex="1" parent="a1"><mxGeometry width="30" height="30" as="geometry"/></mxCell>
      <mxCell id="a1b" value="id" style="shape=partialRectangle;fontStyle=5;" vertex="1" parent="a1"><mxGeometry x="30" width="150" height="30" as="geometry"/></mxCell>
      <mxCell id="a2" value="" style="shape=tableRow;" vertex="1" parent="a"><mxGeometry y="60" width="180" height="30" as="geometry"/></mxCell>
      <mxCell id="a2b" value="nome VARCHAR(50)" style="shape=partialRectangle;" vertex="1" parent="a2"><mxGeometry x="30" width="150" height="30" as="geometry"/></mxCell>
      <mxCell id="b" value="Ordine" style="swimlane;childLayout=stackLayout;" vertex="1" parent="1"><mxGeometry x="400" y="0" width="160" height="90" as="geometry"/></mxCell>
      <mxCell id="b1" value="PK numero&lt;br&gt;FK cliente" style="text;" vertex="1" parent="b"><mxGeometry y="30" width="160" height="60" as="geometry"/></mxCell>
      <mxCell id="x" value="fa" style="edgeStyle=entityRelationEdgeStyle;endArrow=ERzeroToMany;startArrow=ERmandOne;" edge="1" parent="1" source="a" target="b"><mxGeometry relative="1" as="geometry"/></mxCell>
      </root></mxGraphModel>`;
    // compressione come draw.io: encodeURIComponent → deflate-raw → base64
    const cs = new CompressionStream('deflate-raw');
    const buf = new Uint8Array(await new Response(new Blob([encodeURIComponent(model)]).stream().pipeThrough(cs)).arrayBuffer());
    const b64 = btoa(String.fromCharCode(...buf));
    const r = (await fromDrawio(`<mxfile><diagram name="ER">${b64}</diagram></mxfile>`, uid))!;
    const m = r.sheets[0].m;
    expect(r.sheets[0].name).toBe('ER');
    expect(m.ents.map((e: any) => e.name)).toEqual(['Cliente', 'Ordine']);
    const [cl, or] = m.ents.map((e: any) => e.id);
    expect(m.attrs.filter((a: any) => a.owner === cl).map((a: any) => [a.name, a.kind])).toEqual([['id', 'key'], ['nome', 'simple']]);
    expect(m.attrs.filter((a: any) => a.owner === or).map((a: any) => [a.name, a.kind])).toEqual([['numero', 'key']]);
    expect(m.rels.map((x: any) => x.name)).toEqual(['fa']);
    expect(m.links.find((l: any) => l.ent === cl)).toMatchObject({ card: '1', part: 'fac' });
    expect(m.links.find((l: any) => l.ent === or)).toMatchObject({ card: 'N', part: 'obb' });
  });

  it('file non draw.io', async () => {
    expect(isDrawio('{"a":1}')).toBe(false);
    expect(await fromDrawio('<html><body/></html>', uid)).toBeNull();
  });
});
