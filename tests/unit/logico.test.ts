import { describe, it, expect } from 'vitest';
import { toLogical, vincoli, obbligatorie, nomeTabella, type MModel, type Schema } from '../../src/logic/logico';
import { toSql, ident } from '../../src/logic/sql';

let n = 0;
const mk = (): MModel => ({ ents: [], rels: [], links: [], attrs: [], isas: [] });
const E = (m: MModel, id: string, name: string, attrs: [string, string, string[]?][] = []) => {
  m.ents.push({ id, name });
  attrs.forEach(([kind, nm, subs]) => m.attrs.push({ id: 'a' + n++, owner: id, kind, name: nm, subs }));
};
const R = (m: MModel, id: string, name: string, ends: [string, string, string][], attrs: string[] = []) => {
  m.rels.push({ id, name });
  ends.forEach(([ent, card, part]) => m.links.push({ id: 'l' + n++, ent, rel: id, card, part }));
  attrs.forEach(nm => m.attrs.push({ id: 'a' + n++, owner: id, kind: 'simple', name: nm }));
};
/** «Tabella(_pk_, campo, *fk*)» per confrontare in modo compatto */
const show = (s: Schema) => s.tables.map(t => `${t.name}(${t.cols.map(c => (c.pk ? '_' : '') + (c.fk ? '*' : '') + c.name).join(', ')})`);

describe('elementi a traduzione immediata', () => {
  const m = mk();
  E(m, 'e_p', 'Persona', [['key', 'CF'], ['simple', 'Nome'], ['simple', 'Cognome']]);
  E(m, 'e_c', 'Comune', [['key', 'Codice'], ['simple', 'Nome']]);
  R(m, 'r_a', 'abita', [['e_p', 'N', 'obb'], ['e_c', '1', 'fac']]);
  R(m, 'r_n', 'è nato', [['e_p', 'N', 'obb'], ['e_c', '1', 'fac']], ['DataNascita']);

  it('1:N → chiave esterna nel lato N, attributi con la chiave esterna', () => {
    const s = toLogical(m);
    expect(show(s)).toEqual([
      'Persona(_CF, Nome, Cognome, *ComuneAbita, *ComuneÈNato, DataNascita)',
      'Comune(_Codice, Nome)'
    ]);
    expect(vincoli(s)).toEqual([
      'V1(Persona): Persona.ComuneAbita = Comune.Codice',
      'V2(Persona): Persona.ComuneÈNato = Comune.Codice'
    ]);
    expect(obbligatorie(s)).toEqual(['Persona.ComuneAbita', 'Persona.ComuneÈNato']);
    expect(s.problems).toEqual([]);
  });

  it('i nomi si possono cambiare (come Residenza e ComuneNascita nelle slide)', () => {
    const s0 = toLogical(m);
    const fks = s0.tables[0].cols.filter(c => c.fk).map(c => c.key);
    const s = toLogical({ ...m, logico: { nomi: { [fks[0]]: 'Residenza', [fks[1]]: 'ComuneNascita' } } });
    expect(show(s)[0]).toBe('Persona(_CF, Nome, Cognome, *Residenza, *ComuneNascita, DataNascita)');
    expect(vincoli(s)[0]).toBe('V1(Persona): Persona.Residenza = Comune.Codice');
  });

  it('partecipazione facoltativa: chiave esterna che può restare vuota', () => {
    const m2 = mk();
    E(m2, 'e_a', 'Agenzia', [['key', 'CodAgenzia']]);
    E(m2, 'e_t', 'Transazione', [['key', 'CodTransazione']]);
    R(m2, 'r', 'effettua', [['e_a', '1', 'fac'], ['e_t', 'N', 'fac']]);
    const s = toLogical(m2);
    expect(show(s)[1]).toBe('Transazione(_CodTransazione, *Agenzia)');
    expect(obbligatorie(s)).toEqual([]);
  });

  it('1:1: chiave esterna dal lato obbligatorio, oppure dove sceglie l\'utente', () => {
    const m2 = mk();
    E(m2, 'e_p', 'Preside', [['key', 'CF']]);
    E(m2, 'e_s', 'Scuola', [['key', 'Codice']]);
    R(m2, 'r', 'dirige', [['e_p', '1', 'fac'], ['e_s', '1', 'obb']]);
    let s = toLogical(m2);
    expect(show(s)).toEqual(['Preside(_CF)', 'Scuola(_Codice, *Preside)']);
    expect(s.unoAUno[0].side).toBe('e_s');
    expect(s.tables[1].cols[1].unique).toBe(true);
    s = toLogical({ ...m2, logico: { lato: { r: 'e_p' } } });
    expect(show(s)).toEqual(['Preside(_CF, *Scuola)', 'Scuola(_Codice)']);
  });
});

describe('elementi da ristrutturare', () => {
  it('N:M → nuova tabella con le due chiavi esterne come chiave primaria', () => {
    const m = mk();
    E(m, 'e_p', 'Proprietario', [['key', 'CF'], ['simple', 'Cognome'], ['simple', 'Nome']]);
    E(m, 'e_a', 'Automobile', [['key', 'Targa']]);
    R(m, 'r', 'possiede', [['e_p', 'M', 'fac'], ['e_a', 'N', 'obb']], ['DataAcquisto']);
    const s = toLogical(m);
    expect(show(s)).toEqual([
      'Proprietario(_CF, Cognome, Nome)', 'Automobile(_Targa)', 'Possiede(_*Proprietario, _*Automobile, DataAcquisto)'
    ]);
    expect(vincoli(s)).toEqual([
      'V1(Possiede): Possiede.Proprietario = Proprietario.CF', 'V2(Possiede): Possiede.Automobile = Automobile.Targa'
    ]);
  });

  it('attributo composto → un campo per ogni parte', () => {
    const m = mk();
    E(m, 'e', 'Persona', [['key', 'CF'], ['comp', 'Indirizzo', ['Via', 'Civico', 'Località', 'CAP']]]);
    expect(show(toLogical(m))).toEqual(['Persona(_CF, Via, Civico, Località, CAP)']);
  });

  it('attributo multiplo → nuova tabella subito dopo, chiave = valore + chiave esterna', () => {
    const m = mk();
    E(m, 'e', 'Persona', [['key', 'CF'], ['multi', 'Telefono']]);
    E(m, 'e2', 'Comune', [['key', 'Codice']]);
    const s = toLogical(m);
    expect(show(s)).toEqual(['Persona(_CF)', 'Telefono(_Telefono, _*Persona)', 'Comune(_Codice)']);
    expect(vincoli(s)).toEqual(['V1(Telefono): Telefono.Persona = Persona.CF']);
  });

  it('associazione di grado 3 → nuova tabella con tre chiavi esterne e gli attributi', () => {
    const m = mk();
    E(m, 'e_c', 'Calciatore', [['key', 'CodCalciatore']]);
    E(m, 'e_s', 'Squadra', [['key', 'Nome']]);
    E(m, 'e_r', 'Ruolo', [['key', 'Nome']]);
    R(m, 'r', 'gioca', [['e_c', 'N', 'fac'], ['e_s', 'M', 'fac'], ['e_r', '', 'fac']], ['Anno', 'Reti']);
    const s = toLogical(m);
    expect(show(s)[3]).toBe('Gioca(_*Calciatore, _*Squadra, _*Ruolo, Anno, Reti)');
    expect(s.tables[3].cols.find(c => c.name === 'Reti')!.tipo).toBe('intero');
  });

  describe('generalizzazione', () => {
    const base = () => {
      const m = mk();
      E(m, 'e_i', 'Immobile', [['key', 'CodImmobile'], ['simple', 'Superficie']]);
      E(m, 'e_a', 'Abitazione', [['simple', 'NumVani']]);
      E(m, 'e_u', 'Ufficio', [['simple', 'NumPostazioni']]);
      E(m, 'e_t', 'Transazione', [['key', 'CodTransazione']]);
      R(m, 'r', 'riguarda', [['e_t', 'N', 'obb'], ['e_i', '1', 'fac']]);
      m.isas.push({ id: 'i', parent: 'e_i', children: ['e_a', 'e_u'], cov: 't,e' });
      return m;
    };
    it('senza scelta: chiede all\'utente', () => {
      expect(toLogical(base()).pendingIsa.map(i => i.id)).toEqual(['i']);
    });
    it('associazioni 1:1: la chiave del padre è chiave e chiave esterna delle figlie', () => {
      const s = toLogical({ ...base(), logico: { isa: { i: 'uno' } } });
      expect(s.pendingIsa).toEqual([]);
      expect(show(s)).toEqual([
        'Immobile(_CodImmobile, Superficie)', 'Abitazione(_*CodImmobile, NumVani)', 'Ufficio(_*CodImmobile, NumPostazioni)',
        'Transazione(_CodTransazione, *Immobile)'
      ]);
      expect(vincoli(s)[0]).toBe('V1(Abitazione): Abitazione.CodImmobile = Immobile.CodImmobile');
    });
    it('figlie nel padre: resta solo il padre', () => {
      const s = toLogical({ ...base(), logico: { isa: { i: 'padre' } } });
      expect(show(s)).toEqual(['Immobile(_CodImmobile, Superficie, NumVani, NumPostazioni)', 'Transazione(_CodTransazione, *Immobile)']);
    });
    it('padre nelle figlie: le associazioni del padre si copiano per ogni figlia', () => {
      const s = toLogical({ ...base(), logico: { isa: { i: 'figlie' } } });
      expect(show(s)).toEqual([
        'Abitazione(_CodImmobile, Superficie, NumVani)', 'Ufficio(_CodImmobile, Superficie, NumPostazioni)',
        'Transazione(_CodTransazione, *Abitazione, *Ufficio)'
      ]);
    });
  });
});

describe('controlli', () => {
  it('segnala tabelle senza chiave e molteplicità mancanti', () => {
    const m = mk();
    E(m, 'e1', 'Libro', [['simple', 'Titolo']]);
    E(m, 'e2', 'Autore', [['key', 'Codice']]);
    R(m, 'r', 'scrive', [['e1', '', 'obb'], ['e2', '1', 'obb']]);
    const p = toLogical(m).problems.join('\n');
    expect(p).toContain('Manca la molteplicità');
    expect(p).toContain('Libro non ha una chiave primaria');
  });
  it('nomi delle tabelle', () => {
    expect(nomeTabella('è nato')).toBe('ÈNato');
    expect(nomeTabella('possiede')).toBe('Possiede');
  });
  it('ricorsiva: le due chiavi esterne prendono il nome dell\'associazione', () => {
    const m = mk();
    E(m, 'e', 'Persona', [['key', 'CF']]);
    R(m, 'r', 'è genitore di', [['e', 'M', 'fac'], ['e', 'N', 'fac']]);
    expect(show(toLogical(m))[1]).toBe('ÈGenitoreDi(_*PersonaÈGenitoreDi, _*PersonaÈGenitoreDi2)');
  });
});

describe('SQL', () => {
  const m = mk();
  E(m, 'e_t', 'Transazione', [['key', 'CodTransazione'], ['simple', 'Data'], ['simple', 'Importo']]);
  E(m, 'e_a', 'Agenzia', [['key', 'CodAgenzia'], ['simple', 'Città']]);
  R(m, 'r', 'effettua', [['e_a', '1', 'fac'], ['e_t', 'N', 'obb']]);
  const s = toLogical(m);

  it('MySQL: tabelle in ordine, tipi, NOT NULL e FOREIGN KEY', () => {
    const sql = toSql(s, 'mysql');
    expect(sql.indexOf('CREATE TABLE Agenzia')).toBeLessThan(sql.indexOf('CREATE TABLE Transazione'));
    expect(sql).toContain('  Data DATE');
    expect(sql).toContain('  Importo DECIMAL(10,2)');
    expect(sql).toContain('  Citta VARCHAR(100)');
    expect(sql).toContain('  Agenzia VARCHAR(100) NOT NULL');
    expect(sql).toContain('  FOREIGN KEY (Agenzia) REFERENCES Agenzia (CodAgenzia)');
    expect(sql).toContain('  PRIMARY KEY (CodTransazione)');
  });
  it('PostgreSQL: tipi e virgolette per le parole riservate', () => {
    expect(toSql(s, 'postgresql')).toContain('  Importo NUMERIC(10,2)');
    expect(ident('Order', 'postgresql')).toBe('"Order"');
    expect(ident('Order', 'mysql')).toBe('`Order`');
    expect(ident('Città di nascita', 'mysql')).toBe('Citta_di_nascita');
  });
  it('tipi scelti dall\'utente', () => {
    const k = s.tables[0].cols.find(c => c.name === 'Data')!.key;
    expect(toSql(toLogical({ ...m, logico: { tipi: { [k]: 'testo' } } }), 'mysql')).toContain('  Data VARCHAR(100)');
  });
});
