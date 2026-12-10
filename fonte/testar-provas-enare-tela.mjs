/* Testa a tela "Questões de prova" (ENARE) do Pronto-socorro.
 *
 * Serve fonte/ativo/, abre #provas e confere: o cartão no início, a lista
 * com o número certo de questões, os filtros de ano e área, a marcação com
 * o gabarito oficial, que a resposta fica guardada depois de recarregar, a
 * troca de página e que a tela cabe em 360 px. Também confere o arquivo:
 * cinco alternativas, gabarito de A a E, fonte e nada de rodapé de página.
 *
 *   node testar-provas-enare-tela.mjs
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
const confere = (cond, m) => { passos.push((cond ? 'ok   ' : 'FALHA ') + m); if (!cond) erros.push(m); };

const Q = JSON.parse(fs.readFileSync(path.join(PASTA, 'provas.json'), 'utf-8'));
confere(Q.length > 150, `arquivo com ${Q.length} questões`);
confere(Q.every((q) => q.o.length === 5 && q.o.every((o) => o.trim()) && q.c >= 0 && q.c <= 4 && q.e.trim() && /ENARE/.test(q.f)), 'toda questão tem enunciado, 5 alternativas, gabarito e fonte');
confere(!Q.some((q) => /Página \d+/.test(q.e + q.o.join(' '))), 'nenhum rodapé de página no texto');
confere(new Set(Q.map((q) => q.id)).size === Q.length, 'ids sem repetição');
const n2021 = Q.filter((q) => q.ano === 2021).length;
const nCM2021 = Q.filter((q) => q.ano === 2021 && q.area === 'CM').length;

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

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 360, height: 800 } });
const falhas = [];
p.on('pageerror', (e) => falhas.push(e.message));
await p.addInitScript(() => { try { localStorage.setItem('mpa1:3d', '0'); localStorage.setItem('mpa1:som', '0'); } catch (e) {} });

await p.goto(URL_JOGO);
await p.waitForSelector('.brand');
confere(await p.locator('[data-go="provas"]').count() === 1, 'cartão "Questões de prova" no início');
await p.click('[data-go="provas"]');
await p.waitForSelector('[data-pv^="r:"]', { timeout: 15000 });
const texto = async () => p.textContent('#app');
confere((await texto()).includes(`${Q.length} questões neste filtro`), `mostra ${Q.length} questões`);
confere(await p.locator('section.step').count() === 10, '10 questões por página');

await p.click('[data-pv="ano:2021"]');
confere((await texto()).includes(`${n2021} questões neste filtro`), `filtro 2021 mostra ${n2021}`);
await p.click('[data-pv="area:CM"]');
confere((await texto()).includes(`${nCM2021} questões neste filtro`), `filtro 2021 e Clínica mostra ${nCM2021}`);

const primeira = Q.filter((q) => q.ano === 2021 && q.area === 'CM')[0];
const errada = (primeira.c + 1) % 5;
await p.click(`[data-pv="r:${primeira.id}:${errada}"]`);
const card = p.locator('section.step').first();
const why = await card.locator('.why').textContent();
confere(why.includes('Errado.') && why.includes(`Gabarito oficial: ${'ABCDE'[primeira.c]}`), 'marcar a errada mostra "Errado" e o gabarito oficial');
confere(await card.locator('.opt.ok').count() === 1 && await card.locator('.opt.no').count() === 1, 'certa em verde e a marcada em vermelho');
confere(await card.locator('.opt[disabled]').count() === 5, 'alternativas travadas depois de responder');
confere((await texto()).includes('1 respondidas, 0 certas'), 'contagem de respondidas e certas');

await p.reload();
await p.waitForSelector('[data-pv^="r:"]');
await p.click('[data-pv="ano:2021"]');
await p.click('[data-pv="area:CM"]');
confere(await p.locator('section.step').first().locator('.why').count() === 1, 'resposta continua lá depois de recarregar');

await p.click('[data-pv="ano:todas"]');
await p.click('[data-pv="area:todas"]');
const antes = await p.locator('.qn').first().textContent();
await p.click('[data-pv="pag:1"]');
const depois = await p.locator('.qn').first().textContent();
confere(antes !== depois && (await texto()).includes('Página 2 de'), 'botão de próximas troca a página');

const largura = await p.evaluate(() => document.documentElement.scrollWidth);
confere(largura <= 360, `cabe em 360 px (${largura})`);
confere(!falhas.length, 'nenhum erro na página' + (falhas.length ? ': ' + falhas.join(' | ') : ''));

await b.close();
srv.close();
console.log(passos.join('\n'));
console.log(erros.length ? `\nquestões de prova: ${erros.length} falha(s)` : `\nquestões de prova: ${passos.length} conferências, tudo certo`);
process.exit(erros.length ? 1 : 0);
