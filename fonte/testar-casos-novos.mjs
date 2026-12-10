// Abre cada aula nova do Pronto-socorro (ativo/casos-novos.json) no jogo de verdade:
// todas as abas, o atendimento inteiro até o resultado, sem erro de página.
//   node testar-casos-novos.mjs            todas
//   node testar-casos-novos.mjs cm48 pe12  só essas
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const DIR = path.join(path.dirname(new URL(import.meta.url).pathname), 'ativo');
const NOVAS = JSON.parse(fs.readFileSync(path.join(DIR, 'casos-novos.json'), 'utf-8'));
const ORIGINAL = JSON.parse(fs.readFileSync(path.join(DIR, 'data.json'), 'utf-8'));
/* os casos extras (só atendimento) entram no mesmo teste */
const EXTRAS = fs.existsSync(path.join(DIR, 'casos-extras.json')) ? JSON.parse(fs.readFileSync(path.join(DIR, 'casos-extras.json'), 'utf-8')) : [];
const pedidas = process.argv.slice(2);
const TODAS = NOVAS.concat(EXTRAS);
const AULAS = pedidas.length ? TODAS.filter((a) => pedidas.includes(a.id)) : TODAS;

const TIPOS = { '.html': 'text/html; charset=utf-8', '.json': 'application/json' };
const srv = http.createServer((req, res) => {
  const f = path.join(DIR, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html'));
  if (!f.startsWith(DIR) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TIPOS[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 400, height: 860 } });
const erros = [];
p.on('pageerror', (e) => erros.push(String(e)));
let ok = 0, falhas = 0;
const falha = (m) => { falhas += 1; console.log('FALHOU', m); };

await p.goto(`http://127.0.0.1:${srv.address().port}/`);
await p.waitForSelector('.brand');
const total = ORIGINAL.length + NOVAS.length + EXTRAS.length;
if ((await p.textContent('body')).includes(`Domínio dos ${total} casos`)) ok += 1; else falha(`a entrada não mostra "Domínio dos ${total} casos"`);

for (const a of AULAS) {
  const m = a.sim;
  try {
    await p.evaluate((x) => { window.location.hash = '#aula-' + x; }, a.id);
    await p.waitForSelector('[data-tab]');
    /* Antes do atendimento, o topo mostra o paciente, e não o tema. */
    const topo = await p.textContent('.lhead h1');
    if (!topo.includes(m.p.n) || topo.includes(a.t)) throw new Error('o topo entrega o tema antes do atendimento: ' + topo);
    for (const tab of await p.$$eval('[data-tab]', (xs) => xs.map((x) => x.dataset.tab))) {
      await p.locator(`[data-tab="${tab}"]`).first().click();
    }
    await p.locator('[data-tab="atendimento"]').first().click();
    await p.locator('[data-sim="start"]').click();
    const temResumo = async (etapa) => {
      const r = await p.textContent('.resumo');
      if (!r || !r.includes(m.fala.slice(0, 30))) throw new Error('o resumo do caso não aparece na etapa ' + etapa);
    };
    await temResumo('anamnese');
    for (const i of m.h.map((x, k) => (x[2] ? k : -1)).filter((k) => k >= 0)) await p.locator(`[data-hq="${i}"]`).click();
    await p.locator('[data-sim="next"]').click();
    if (m.ex) {
      const chave = Object.keys(m.ex).filter((k) => m.ex[k][1]);
      for (const k of chave) await p.locator(`.regs [data-ex="${k}"]`).click();
      for (let i = chave.length; i < 3; i += 1) await p.locator('.regs [data-ex]:not([disabled])').first().click();
      await p.locator('[data-sim="next"]').click();
    }
    for (const i of m.t.map((x, k) => (x[2] ? k : -1)).filter((k) => k >= 0)) await p.locator(`[data-tt="${i}"]`).click();
    await p.locator('[data-sim="tests"]').click();
    await p.locator('[data-sim="next"]').click();
    await p.locator(`[data-sq="dx"][data-o="${m.dx[2]}"]`).click();
    await p.locator('[data-sim="next"]').click();
    await temResumo('conduta');
    if (!(await p.textContent('.resumo')).includes(m.dx[1][m.dx[2]])) throw new Error('a hipótese escolhida não entra no prontuário');
    await p.locator(`[data-sq="cd"][data-o="${m.cd[2]}"]`).click();
    await p.locator('[data-sim="next"]').click();
    await p.waitForSelector('.result', { timeout: 6000 });
    const txt = await p.textContent('.licao');
    if (!txt.includes(m.licao.slice(0, 40))) throw new Error('a lição não aparece no resultado');
    /* Depois do atendimento, o tema aparece. */
    if (!(await p.textContent('.lhead h1')).includes(a.t)) throw new Error('o tema não aparece depois do atendimento');
    ok += 1;
  } catch (e) { falha(`${a.id}: ${String(e).split('\n')[0]}`); }
}
if (erros.length) falha('erros na página: ' + [...new Set(erros)].slice(0, 5).join(' | ')); else ok += 1;
console.log(`${ok} conferências ok, ${falhas} falhas (${AULAS.length} aulas novas abertas e atendidas)`);
await b.close(); srv.close();
process.exit(falhas ? 1 : 0);
