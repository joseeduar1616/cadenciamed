/* Testa o cartão de ranking do Pronto-socorro no navegador.
 *
 * Abre fonte/ativo/ num servidor local e entrega ao jogo uma ponte de conta
 * de mentira (window.__ativoConta), com um ranking em memória no lugar do
 * servidor. A conta dos pontos e as regras do apelido são testadas em
 * testar-pronto-socorro.mjs: aqui o que importa é a tela.
 *
 *   node testar-ranking-tela.mjs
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

const srv = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const f = path.join(PASTA, u === '/' ? 'index.html' : u);
  if (!f.startsWith(PASTA) || !fs.existsSync(f)) { res.statusCode = 404; return res.end(); }
  res.setHeader('Content-Type', f.endsWith('.json') ? 'application/json' : 'text/html; charset=utf-8');
  res.end(fs.readFileSync(f));
});
await new Promise((r) => srv.listen(0, r));
const URL_JOGO = `http://localhost:${srv.address().port}/`;

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 } });
const falhasDaPagina = [];
p.on('pageerror', (e) => falhasDaPagina.push(e.message));
p.on('dialog', (d) => d.accept());

const texto = () => p.textContent('#ranking');
const esperar = async (fn, ms = 5000) => { const fim = Date.now() + ms; while (Date.now() < fim) { if (await fn()) return true; await p.waitForTimeout(100); } return false; };

/* Sem conta: o cartão convida a entrar. */
await p.goto(URL_JOGO);
await p.waitForSelector('#ranking');
confere(/Entre na sua conta/.test(await texto()), 'sem conta, o ranking pede para entrar na conta');

/* Com conta: a ponte de mentira, com dois colegas já no ranking. */
await p.evaluate(() => {
  const lista = [{ apelido: 'Residente R1', pontos: 900, estrelas: 12, casos: 5, uid: 'a' }, { apelido: 'Doutora Sol', pontos: 300, estrelas: 4, casos: 2, uid: 'b' }];
  for (let i = 0; i < 12; i += 1) lista.push({ apelido: 'Colega ' + i, pontos: 100 - i, estrelas: 1, casos: 1, uid: 'c' + i });
  window.__pedidos = [];
  const responder = () => {
    lista.sort((x, y) => y.pontos - x.pontos);
    const meu = lista.find((x) => x.uid === 'eu');
    return { ok: true, ranking: lista.map((x, i) => ({ pos: i + 1, apelido: x.apelido, pontos: x.pontos, estrelas: x.estrelas, casos: x.casos, souEu: x.uid === 'eu' })), eu: meu ? { ...meu, pos: lista.indexOf(meu) + 1 } : null };
  };
  window.__ativoConta({
    uid: 'eu',
    get: () => Promise.resolve({ exists: false, data: () => ({}) }),
    set: () => Promise.resolve(),
    ranking: (pedido) => new Promise((ok) => setTimeout(() => {
      window.__pedidos.push(pedido.acao);
      if (pedido.acao === 'apelido') {
        if (/sol/i.test(pedido.apelido)) return ok({ erro: 'Esse apelido já é de outra pessoa. Escolha outro.' });
        const meu = lista.find((x) => x.uid === 'eu');
        if (meu) meu.apelido = pedido.apelido; else lista.push({ apelido: pedido.apelido, pontos: 450, estrelas: 6, casos: 3, uid: 'eu' });
      }
      if (pedido.acao === 'sair') lista.splice(lista.findIndex((x) => x.uid === 'eu'), 1);
      ok(responder());
    }, 60)),
  });
});
await esperar(async () => /Escolha um apelido/.test(await texto()));
const t1 = await texto();
confere(/Escolha um apelido/.test(t1) && /Residente R1/.test(t1), 'com conta e sem apelido, mostra o campo do apelido e o ranking');
confere(/nome completo nem e-mail/.test(t1), 'o cartão avisa para não usar nome completo nem e-mail');
confere((await p.locator('.rklista li').count()) === 10, 'mostra os 10 primeiros');

await p.click('[data-rk="mais"]');
confere((await p.locator('.rklista li').count()) === 14, 'ver mais mostra o resto da lista');
await p.click('[data-rk="mais"]');

await p.fill('#apelido', 'ab');
await p.click('[data-rk="salvar"]');
confere(/de 3 a 20 letras/.test(await texto()), 'apelido curto demais é barrado na hora');

await p.fill('#apelido', 'Doutora Sol');
await p.press('#apelido', 'Enter');
await esperar(async () => /outra pessoa/.test(await texto()));
confere(/outra pessoa/.test(await texto()) && (await p.inputValue('#apelido')) === 'Doutora Sol', 'apelido já usado mostra o recado do servidor e mantém o que foi digitado');

await p.fill('#apelido', 'Plantonista 23');
await p.click('[data-rk="salvar"]');
await esperar(async () => /Você está em/.test(await texto()));
const t2 = await texto();
confere(/Você está em 2º como Plantonista 23, com 450 pontos/.test(t2.replace(/\s+/g, ' ')), 'com apelido, mostra a posição, o apelido e os pontos');
confere((await p.locator('.rklista li.eu').textContent()).includes('Plantonista 23'), 'a própria linha aparece destacada na lista');
confere(!(await p.locator('#apelido').count()), 'depois de entrar, o campo do apelido some');

await p.click('[data-rk="trocar"]');
await p.fill('#apelido', 'Plantonista 24');
await p.click('[data-rk="salvar"]');
await esperar(async () => /como Plantonista 24/.test(await texto()));
confere(/como Plantonista 24/.test(await texto()), 'dá para trocar o apelido');

await p.click('[data-rk="sair"]');
await esperar(async () => /Escolha um apelido/.test(await texto()));
confere(/Escolha um apelido/.test(await texto()) && !/Plantonista 24/.test(await texto()), 'sair do ranking tira o apelido da lista');

await p.setViewportSize({ width: 360, height: 800 });
const largura = await p.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
confere(largura[0] <= largura[1], `o cartão cabe em 360 px (${largura.join(' / ')})`);
confere(!falhasDaPagina.length, 'nenhum erro na página', 'erros: ' + falhasDaPagina.join(' | '));

await b.close(); srv.close();
for (const x of passos) console.log(x);
console.log(`\nranking na tela: ${passos.length} conferências, ${erros.length ? erros.length + ' falhas' : 'tudo certo'}`);
process.exit(erros.length ? 1 : 0);
