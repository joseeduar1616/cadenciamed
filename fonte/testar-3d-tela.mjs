/* Testa o modo 3D do Pronto-socorro no navegador.
 *
 * Serve fonte/ativo/ e liga o 3D (mpa1:3d = 1). Confere que a sala aparece
 * desenhada, que o botão 2D/3D troca a vista, que o corpo do exame físico
 * aparece em 3D e que tocar no tronco examina o tórax, como o botão da lista.
 *
 *   node testar-3d-tela.mjs
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const PASTA = path.join(AQUI, 'ativo');
const passos = [];
const erros = [];
const confere = (cond, m, mErro) => { if (cond) passos.push('ok   ' + m); else { passos.push('FALHA ' + (mErro || m)); erros.push(mErro || m); } };
const TIPOS = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.js': 'text/javascript; charset=utf-8' };
const srv = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const f = path.join(PASTA, u === '/' ? 'index.html' : u);
  if (!f.startsWith(PASTA) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end(); }
  res.setHeader('Content-Type', TIPOS[path.extname(f)] || 'application/octet-stream');
  res.end(fs.readFileSync(f));
});
await new Promise((r) => srv.listen(0, r));
const URL_JOGO = `http://localhost:${srv.address().port}/`;
const CASO = JSON.parse(fs.readFileSync(path.join(PASTA, 'casos-novos.json'))).find((a) => a.id === 'pe45');

const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 390, height: 844 } });
const falhas = [];
p.on('pageerror', (e) => falhas.push(e.message));
p.on('console', (m) => { if (m.type() === 'error') falhas.push(m.text()); });
await p.addInitScript(() => { try { localStorage.setItem('mpa1:3d', '1'); localStorage.setItem('mpa1:som', '0'); } catch (e) {} });
const esperar = async (fn, ms = 20000) => { const fim = Date.now() + ms; while (Date.now() < fim) { if (await fn()) return true; await p.waitForTimeout(150); } return false; };

await p.goto(URL_JOGO + '#aula-pe45');
const temCanvas = await esperar(async () => (await p.locator('.palco3d canvas.gl3d').count()) === 1);
confere(temCanvas, 'com o 3D ligado, a sala aparece num canvas WebGL');
await p.waitForTimeout(1500);
/* a imagem não pode estar vazia: pixels variados no meio da cena */
const variedade = await p.locator('.palco3d').screenshot().then((buf) => { let s = new Set(); for (let i = 0; i < buf.length; i += 97) s.add(buf[i]); return s.size; });
confere(variedade > 60, `a sala está desenhada (${variedade} tons)`);
confere(/CHEGADA/i.test(await p.textContent('.palco3d .et3d')), 'a etiqueta da etapa aparece em cima da cena');

await p.click('.palco3d [data-3d="0"]');
confere(await esperar(async () => (await p.locator('.stagewrap .stage').count()) === 1 && (await p.locator('.palco3d').count()) === 0, 3000), 'o botão 2D volta para o desenho');
await p.click('.stagewrap [data-3d="1"]');
confere(await esperar(async () => (await p.locator('.palco3d canvas.gl3d').count()) === 1, 5000), 'o botão 3D volta para a sala em 3D');

/* exame físico em 3D */
const m = CASO.sim;
await p.click('[data-sim="start"]');
for (const i of m.h.map((x, k) => (x[2] ? k : -1)).filter((k) => k >= 0)) await p.click(`[data-hq="${i}"]`);
await p.click('[data-sim="next"]');
confere(await esperar(async () => (await p.locator('.corpo3d canvas.gl3d').count()) === 1), 'no exame físico, o corpo aparece em 3D');
confere((await p.locator('.regs [data-ex]').count()) === 7, 'a lista de regiões continua embaixo do corpo');
await p.locator('.corpo3d').scrollIntoViewIfNeeded();
await p.waitForTimeout(1500);
const caixa = await p.locator('.corpo3d canvas').boundingBox();
/* o tronco fica no meio do corpo, um pouco acima do centro da tela */
let examinou = false;
for (const dy of [0.36, 0.33, 0.39, 0.3]) {
  await p.mouse.click(caixa.x + caixa.width * 0.5, caixa.y + caixa.height * dy);
  await p.waitForTimeout(500);
  if (await p.locator('.regs [data-ex="torax"].sel').count()) { examinou = true; break; }
}
confere(examinou, 'tocar no tronco do corpo 3D examina o tórax');
confere(/T[óo]rax/.test(await p.textContent('#app')), 'o achado do tórax aparece');
await p.setViewportSize({ width: 360, height: 800 });
const larg = await p.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
confere(larg[0] <= larg[1], `cabe em 360 px (${larg.join(' / ')})`);
confere(!falhas.length, 'nenhum erro na página', 'erros: ' + falhas.slice(0, 3).join(' | '));

await b.close(); srv.close();
for (const x of passos) console.log(x);
console.log(`\n3D na tela: ${passos.length} conferências, ${erros.length ? erros.length + ' falhas' : 'tudo certo'}`);
process.exit(erros.length ? 1 : 0);
