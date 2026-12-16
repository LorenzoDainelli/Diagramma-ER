import { test, expect, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { readFileSync } from 'node:fs';

const errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  // si parte da un foglio vuoto
  await expect(page.locator('#cv [data-id^="e_"]')).toHaveCount(0);
  await expect(page.locator('#fileName')).toHaveValue('Nuovo diagramma');
  // per i test serve l'esempio
  await page.click('[data-menu="help"]');
  await page.click('#menu [data-cmd="help.sample"]');
  await page.click('#sampleGo');
  await expect(page.locator('#cv [data-id^="e_"]').first()).toBeVisible();
});
test.afterEach(() => expect(errors).toEqual([]));

const cmd = async (page: Page, menu: string, id: string) => {
  await page.click(`[data-menu="${menu}"]`);
  await page.click(`#menu [data-cmd="${id}"]`);
};
async function exportAs(page: Page, fmt: string) {
  await cmd(page, 'file', 'file.export');
  await page.click(`#exFmt [data-f="${fmt}"]`);
  const dl = page.waitForEvent('download');
  await page.click('#exGo');
  const d = await dl;
  return { name: d.suggestedFilename(), path: (await d.path())! };
}
async function newBlank(page: Page) {
  await cmd(page, 'file', 'file.new');
  await page.click('#newGo');
  await expect(page.locator('#cv [data-id^="e_"]')).toHaveCount(0);
}

test('PDF A4 orizzontale che si riapre', async ({ page }) => {
  const ents = await page.locator('#cv [data-id^="e_"]').count();
  const { name, path } = await exportAs(page, 'pdf');
  expect(name).toBe('Agenzie immobiliari.pdf');
  const pdf = await PDFDocument.load(readFileSync(path));
  expect(pdf.getPageCount()).toBe(1);
  const { width, height } = pdf.getPage(0).getSize();
  expect(Math.round(width)).toBe(842);
  expect(Math.round(height)).toBe(595);

  await newBlank(page);
  await page.setInputFiles('#file', path);
  await expect(page.locator('#toast')).toContainText('riaperto');
  await expect(page.locator('#cv [data-id^="e_"]')).toHaveCount(ents);
  await expect(page.locator('#fileName')).toHaveValue('Agenzie immobiliari');
});

test('un PDF non di ER Studio dà errore', async ({ page }) => {
  const p = await PDFDocument.create();
  p.addPage();
  await page.setInputFiles('#file', { name: 'altro.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await p.save()) });
  await expect(page.locator('#dialog')).toContainText('non è stato creato con ER Studio');
});

test('.json, PNG e SVG', async ({ page }) => {
  const j = await exportAs(page, 'json');
  expect(JSON.parse(readFileSync(j.path, 'utf8')).app).toBe('ER Studio');
  const png = await exportAs(page, 'png');
  expect(readFileSync(png.path).subarray(1, 4).toString()).toBe('PNG');
  const svg = await exportAs(page, 'svg');
  const text = readFileSync(svg.path, 'utf8');
  expect(text).toContain('<svg');
  expect(text).not.toContain('transparent');

  await newBlank(page);
  await page.setInputFiles('#file', j.path);
  await expect(page.locator('#cv [data-id^="e_"]').first()).toBeVisible();
});

test('salvataggio automatico sul dispositivo', async ({ page }) => {
  await newBlank(page);
  await page.waitForTimeout(2300);
  await page.reload();
  await expect(page.locator('#cv [data-id^="e_"]')).toHaveCount(0);
});

test('aggiungi entità, annulla e ripeti', async ({ page }) => {
  const n = await page.locator('#cv [data-id^="e_"]').count();
  await page.click('[data-tool="ent"]');
  await expect(page.locator('#cv [data-id^="e_"]')).toHaveCount(n + 1);
  await page.keyboard.press('Escape');
  await page.click('#cv', { position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+z');
  await expect(page.locator('#cv [data-id^="e_"]')).toHaveCount(n);
  await page.keyboard.press('Control+y');
  await expect(page.locator('#cv [data-id^="e_"]')).toHaveCount(n + 1);
});

test('nessuna installazione né cache offline', async ({ page }) => {
  expect(await page.locator('link[rel="manifest"]').count()).toBe(0);
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(0);
});

test('«Sistema tutto» dal tasto destro anche in modalità semplice', async ({ page }) => {
  await page.click('#cv', { button: 'right', position: { x: 20, y: 20 } });
  await expect(page.locator('#menu [data-cmd="edit.arrange"]')).toBeVisible();
  await page.click('#menu [data-cmd="edit.arrange"]');
  await expect(page.locator('#menu')).toBeHidden();
});

test('schema logico: generalizzazione, rinomina, SQL e PDF', async ({ page }) => {
  await cmd(page, 'view', 'view.logico');
  // prima chiede come tradurre la generalizzazione
  await expect(page.locator('.lg-box')).toHaveCount(0);
  await page.click('[data-isa$=":uno"]');
  const box = page.locator('.lg-box');
  await expect(box).toContainText('Abitazione(CodImmobile, NumVani)');
  await expect(box).toContainText('Transazione.Agenzia = Agenzia.CodAgenzia');
  // rinomina una chiave esterna
  await box.locator('div', { hasText: /^Transazione\(/ }).locator('[data-ren]', { hasText: /^Agenzia$/ }).click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('Filiale');
  await page.keyboard.press('Enter');
  await expect(page.locator('.lg-box')).toContainText('Transazione.Filiale = Agenzia.CodAgenzia');
  // SQL MySQL e PostgreSQL
  await page.click('[data-lgtab="sql"]');
  await expect(page.locator('#lgSql')).toHaveValue(/CREATE TABLE Transazione[\s\S]*Filiale VARCHAR\(100\) NOT NULL/);
  await page.click('[data-dia="postgresql"]');
  await expect(page.locator('#lgSql')).toHaveValue(/NUMERIC\(10,2\)/);
  await page.click('[data-close]');
  const sql = await exportAs(page, 'sql');
  expect(sql.name).toMatch(/\.sql$/);
  expect(readFileSync(sql.path, 'utf8')).toContain('FOREIGN KEY (Filiale) REFERENCES Agenzia');
  // PDF con la pagina dello schema logico: 2 pagine
  await cmd(page, 'file', 'file.export');
  await page.check('#exLog');
  const dl = page.waitForEvent('download');
  await page.click('#exGo');
  const pdf = await PDFDocument.load(readFileSync((await (await dl).path())!));
  expect(pdf.getPageCount()).toBe(2);
});

test('draw.io: esporta e riapri', async ({ page }) => {
  const ids = await page.locator('#cv [data-id]').evaluateAll(els => els.map(e => e.getAttribute('data-id')).sort());
  const { name, path } = await exportAs(page, 'drawio');
  expect(name).toBe('Agenzie immobiliari.drawio');
  expect(readFileSync(path, 'utf8')).toMatch(/^<mxfile /);
  await newBlank(page);
  // il file .drawio ha un nome qualsiasi: si riconosce dal contenuto
  await page.setInputFiles('#file', { name: 'Agenzie immobiliari.drawio', mimeType: 'application/xml', buffer: readFileSync(path) });
  await expect(page.locator('#toast')).toContainText('draw.io');
  const again = await page.locator('#cv [data-id]').evaluateAll(els => els.map(e => e.getAttribute('data-id')).sort());
  expect(again).toEqual(ids);
  await expect(page.locator('#fileName')).toHaveValue('Agenzie immobiliari');
});

test('le entità si spostano liberamente, anche da sole sul foglio', async ({ page }) => {
  const drag = async (sel: string, dx: number, dy: number) => {
    const b = (await page.locator(sel).boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) await page.mouse.move(b.x + b.width / 2 + dx * i / 8, b.y + b.height / 2 + dy * i / 8);
    await page.mouse.up();
    const a = (await page.locator(sel).boundingBox())!;
    return [a.x - b.x, a.y - b.y];
  };
  // nel diagramma di esempio: si sposta solo l'entità trascinata
  const other = (await page.locator('#cv [data-id="e_ag"]').boundingBox())!;
  const [mx, my] = await drag('#cv [data-id="e_im"]', 60, 40);
  expect(Math.abs(mx - 60)).toBeLessThan(15);
  expect(Math.abs(my - 40)).toBeLessThan(15);
  expect((await page.locator('#cv [data-id="e_ag"]').boundingBox())!.x).toBeCloseTo(other.x, 0);
  // da sola su un foglio bianco
  await newBlank(page);
  await page.click('#palette [data-tool="ent"]');
  await page.keyboard.press('Enter');
  const [x, y] = await drag('#cv [data-id^="e_"]', 120, 70);
  expect(Math.abs(x - 120)).toBeLessThan(15);
  expect(Math.abs(y - 70)).toBeLessThan(15);
});

test('«Sistema tutto» con le linee ad angolo retto: niente incroci né linee sovrapposte', async ({ page }) => {
  await page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('erstudio') || '{}');
    d.S = { ...(d.S || {}), lineStyle: 'rette' };
    localStorage.setItem('erstudio', JSON.stringify(d));
  });
  await page.waitForTimeout(2200); // il salvataggio automatico non deve sovrascrivere
  await page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('erstudio') || '{}');
    d.S = { ...(d.S || {}), lineStyle: 'rette' };
    localStorage.setItem('erstudio', JSON.stringify(d));
  });
  await page.reload();
  await expect(page.locator('#sbLines')).toContainText('angolo');
  await page.click('#cv', { button: 'right', position: { x: 20, y: 20 } });
  await page.click('#menu [data-cmd="edit.arrange"]');
  await expect(page.locator('#toast')).toContainText('senza incroci');
});

test('foglio di lavoro senza limiti: la pagina si sceglie in stampa', async ({ page }) => {
  // l'esempio sta nell'A4 così com'è
  await expect(page.locator('#sbPrint')).toHaveText('Stampa: A4 orizzontale');
  // un'entità portata ben fuori dall'A4 resta dove la lasci
  const sel = '#cv [data-id="e_im"]';
  const b = (await page.locator(sel).boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(b.x + b.width / 2 + 60 * i, b.y + b.height / 2);
  await page.mouse.up();
  const a = (await page.locator(sel).boundingBox())!;
  expect(Math.abs(a.x - b.x - 600)).toBeLessThan(15);
  // in stampa il disegno viene adattato alla pagina, e lo dice
  await expect(page.locator('#sbPrint')).toContainText('al ');
  // pulsanti dello zoom sul foglio
  const z = await page.locator('#zv').innerText();
  await page.click('#zoomctl [data-z="-"]');
  await expect(page.locator('#zv')).not.toHaveText(z);
  await page.click('#zoomctl [data-z="fit"]');
  // A3 verticale nel PDF
  await cmd(page, 'file', 'file.export');
  await page.click('#exPf [data-pf="a3"]');
  await page.click('#exPo [data-po="p"]');
  await expect(page.locator('#exScale')).toContainText('A3 verticale');
  const dl = page.waitForEvent('download');
  await page.click('#exGo');
  const pdf = await PDFDocument.load(readFileSync((await (await dl).path())!), { ignoreEncryption: true });
  const { width, height } = pdf.getPage(0).getSize();
  expect(Math.round(width)).toBe(842);
  expect(Math.round(height)).toBe(1191);
});
