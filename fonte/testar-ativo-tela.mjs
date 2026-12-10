/* A aba Ativo, num navegador de verdade, com um Firestore de mentira.
 *
 * O Ativo é um aplicativo pronto servido em /ativo/ e mostrado num quadro.
 * O que se confere aqui é a costura, que é a única parte nossa:
 *
 *   1. Sem login: a aba abre, um atendimento vai até o fim, a nota aparece
 *      e fica guardada no aparelho. Nada vai para a conta de ninguém.
 *   2. O tema do Cadência manda no Ativo, e trocar o tema troca lá também.
 *   3. O status pessoal das aulas, o nome do planner de origem e os
 *      botões de IA não aparecem no site.
 *   4. Com login, no celular (390 px): o progresso vai para
 *      usuarios/{uid}/ativo/progresso, e a tela não estoura para o lado.
 *   5. Outro aparelho, mesma conta: o progresso vem.
 *   6. O que está no aparelho sem dono sobe para a conta ao entrar; o que
 *      era de OUTRA conta não sobe; e a nota maior ganha da menor.
 *
 *   node testar-ativo-tela.mjs
 */
import { chromium } from 'playwright';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { servirSolto } from './servir-teste.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const alvo = path.join(AQUI, 'teste.html');
if (!fs.existsSync(alvo)) { console.error('não achei', alvo); process.exit(1); }
const AULAS = JSON.parse(fs.readFileSync(path.join(AQUI, 'ativo', 'data.json'), 'utf-8'));
const AULA = AULAS.find((a) => a.id === 'cm01');
const passos = [];
const erros = [];
const ok = (m) => passos.push('ok   ' + m);
const falha = (m) => { passos.push('FALHA ' + m); erros.push(m); };
const confere = (cond, bom, ruim) => (cond ? ok(bom) : falha(ruim || bom));

const UID = 'uid-ativo';
const CAMINHO = `usuarios/${UID}/ativo/progresso`;
const FB_APP = 'export function initializeApp(c) { return { c }; }';
const fbAuth = (logado) => `
const user = ${logado ? `{ uid: '${UID}', email: 'aluna@email.com', displayName: 'Teste', getIdToken: async () => 'token-teste' }` : 'null'};
export function getAuth() { return { currentUser: user }; }
export function onAuthStateChanged(a, cb) { setTimeout(() => cb(user), 30); return () => {}; }
export async function setPersistence() {}
export const browserLocalPersistence = {}; export const browserSessionPersistence = {};
export async function signOut() {} export async function updateProfile() {}
export async function signInWithEmailAndPassword() { return { user }; }
export async function createUserWithEmailAndPassword() { return { user }; }
export async function sendPasswordResetEmail() {}
export class GoogleAuthProvider { addScope() {} setCustomParameters() {} }
export async function signInWithPopup() { return { user }; }
export async function signInWithRedirect() {} export async function getRedirectResult() { return null; }`;
/* Só o documento do Ativo mora no Node (o "banco"). O documento principal
   do Cadência não interessa a este teste: nasce vazio e aceita tudo. */
const FB_STORE = `
export function getFirestore() { return {}; }
export function doc(db, ...p) { return { path: p.join('/') }; }
export async function setDoc(ref, dados) {
  if (/\\/ativo\\//.test(ref.path)) await window.__ativoSet(ref.path, JSON.stringify(dados));
}
export async function getDoc(ref) {
  const s = /\\/ativo\\//.test(ref.path) ? await window.__ativoGet(ref.path) : null;
  return { exists: () => !!s, data: () => (s ? JSON.parse(s) : undefined) };
}
export async function runTransaction(db, fn) {
  return fn({ get: async () => ({ exists: () => false, data: () => ({}) }), set: () => {} });
}
export function onSnapshot(ref, a, b) {
  const cb = typeof a === 'function' ? a : b;
  setTimeout(() => cb({ exists: () => false, metadata: { fromCache: false }, data: () => ({}) }), 40);
  return () => {};
}`;

const servidor = http.createServer((req, res) => {
  if (servirSolto(req, res)) return;
  const u = String(req.url || '').split('?')[0];
  if (u === '/ativo/' || u === '/ativo/index.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(fs.readFileSync(path.join(AQUI, 'ativo', 'index.html')));
  }
  if (u === '/ativo/data.json') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(fs.readFileSync(path.join(AQUI, 'ativo', 'data.json')));
  }
  /* o módulo 3D (ativo/3d/), servido como no site */
  if (/^\/ativo\/3d\/[\w.-]+\.js$/.test(u) && fs.existsSync(path.join(AQUI, u.slice(1)))) {
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
    return res.end(fs.readFileSync(path.join(AQUI, u.slice(1))));
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  return res.end(fs.readFileSync(alvo));
});
await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
const ENDERECO = `http://127.0.0.1:${servidor.address().port}/`;
const CHROME = process.env.CHROME_BIN || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
const navegador = await chromium.launch({ args: ['--no-sandbox'], ...(fs.existsSync(CHROME) ? { executablePath: CHROME } : {}) });
const RECURSOS = { assistente: true, cartoes: true, revisoes: true, provas: true, cronograma: true, rotina: true, amigos: true, metas: true, desempenho: true, simulados: true, progresso: true };

/* O "banco": caminho → texto do documento. */
const banco = new Map();
const gravacoes = [];
const naConta = () => (banco.has(CAMINHO) ? JSON.parse(banco.get(CAMINHO)) : null);
const errosDaPagina = [];

async function aparelho(nome, { largura = 1280, logado = false, tema = 'dark', guardado = null } = {}) {
  const ctx = await navegador.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  await ctx.addInitScript(([temaInicial, antes]) => {
    try {
      localStorage.setItem('cm-sem-pergunta-faculdade', '1');
      localStorage.setItem('cadencia:v3:convite-notificacoes-aparelho', 'teste');
      if (!localStorage.getItem('cadencia:v3')) localStorage.setItem('cadencia:v3', JSON.stringify({ profile: { name: 'Teste', onboarded: true }, theme: temaInicial, tema: { visual: 'limpo', versaoVisual: 2 } }));
      if (antes && !localStorage.getItem('teste:semeado')) {
        localStorage.setItem('teste:semeado', '1');
        Object.keys(antes).forEach((k) => localStorage.setItem(k, antes[k]));
      }
    } catch (e) { /* noop */ }
  }, [tema, guardado]);
  await ctx.exposeBinding('__ativoSet', async (fonte, caminho, texto) => { banco.set(caminho, texto); gravacoes.push({ nome, caminho }); });
  await ctx.exposeBinding('__ativoGet', async (fonte, caminho) => (banco.has(caminho) ? banco.get(caminho) : null));
  await ctx.route('https://www.gstatic.com/firebasejs/**', (rr) => {
    const u = rr.request().url();
    rr.fulfill({ status: 200, contentType: 'text/javascript', body: u.endsWith('firebase-app.js') ? FB_APP : u.endsWith('firebase-auth.js') ? fbAuth(logado) : FB_STORE });
  });
  await ctx.route('https://accounts.google.com/gsi/client', (rr) => rr.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await ctx.route('https://fonts.googleapis.com/**', (rr) => rr.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await ctx.route('**/api/**', (rr) => {
    const u = rr.request().url();
    const responder = (c) => rr.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(c) });
    if (u.includes('/api/plano')) return responder({ ok: true, pro: true, plano: 'anual', validoAte: Date.now() + 86400000, recursos: RECURSOS });
    return responder({ ok: true });
  });
  const pag = await ctx.newPage();
  pag.on('pageerror', (e) => errosDaPagina.push(`${nome}: ${e.message}`));
  /* "unsupported MIME type" é o sw.js: este servidor de teste devolve HTML para ele. */
  pag.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource|unsupported MIME type/.test(m.text())) errosDaPagina.push(`${nome} (console): ${m.text()}`); });
  await pag.goto(ENDERECO, { waitUntil: 'load' });
  await pag.waitForFunction(() => typeof window.__cadenciaComando === 'function', null, { timeout: 15000 });
  return { ctx, pag, nome };
}

const esperar = async (fn, ms = 9000) => {
  const ate = Date.now() + ms;
  while (Date.now() < ate) { if (await fn()) return true; await new Promise((r) => setTimeout(r, 120)); }
  return false;
};

/* Abre a aba e devolve o quadro do Ativo, já com as aulas na tela. */
async function abrirAtivo(pag) {
  const r = await pag.evaluate(() => window.__cadenciaComando({ tipo: 'aba', aba: 'ativo' }));
  if (!r || !r.ok) throw new Error('a aba Ativo não abriu: ' + JSON.stringify(r));
  await pag.waitForSelector('[data-teste="aba-ativo"] iframe', { timeout: 8000 });
  let quadro = null;
  await esperar(async () => { quadro = pag.frames().find((f) => /\/ativo\//.test(f.url())); return !!quadro; });
  if (!quadro) throw new Error('o quadro do Ativo não carregou');
  await quadro.waitForSelector('.brand', { timeout: 10000 });
  return quadro;
}
const mensagemDeConta = (q) => q.evaluate(() => (document.querySelector('.brand .small') || {}).textContent || '');
const guardadoNoAparelho = (q) => q.evaluate(() => JSON.parse(localStorage.getItem('mpa1') || 'null'));

/* Faz o atendimento da aula inteira, com as respostas certas, e devolve o
   texto da nota. */
async function atender(q, id = 'cm01', { jaAberto = false, acertar = true } = {}) {
  const m = AULAS.find((a) => a.id === id).sim;
  if (!jaAberto) {
    await q.evaluate((x) => { window.location.hash = '#aula-' + x; }, id);
    await q.locator('[data-tab="atendimento"]').first().click();
  }
  await q.locator('[data-sim="start"]').click();
  const perguntas = m.h.map((x, i) => (x[2] ? i : -1)).filter((i) => i >= 0).slice(0, 3);
  for (let i = 0; perguntas.length < 3 && i < m.h.length; i += 1) if (!perguntas.includes(i)) perguntas.push(i);
  /* Uma pergunta pode já ter sido feita antes (o teste do "voltar"): pula
     a que não está mais na lista e completa com as que sobrarem. */
  for (const i of perguntas) {
    if (await q.locator('[data-sim="next"]').count()) break;
    if (await q.locator(`[data-hq="${i}"]`).count()) await q.locator(`[data-hq="${i}"]`).click();
  }
  while (!(await q.locator('[data-sim="next"]').count())) await q.locator('[data-hq]').first().click();
  await q.locator('[data-sim="next"]').click();
  if (m.ex) {
    const chave = Object.keys(m.ex).filter((k) => m.ex[k][1]).slice(0, 3);
    for (const k of chave) await q.locator(`.regs [data-ex="${k}"]`).click();
    for (let i = chave.length; i < 3; i += 1) await q.locator('.regs [data-ex]:not([disabled])').first().click();
    await q.locator('[data-sim="next"]').click();
  }
  for (const i of m.t.map((x, k) => (x[2] ? k : -1)).filter((k) => k >= 0)) await q.locator(`[data-tt="${i}"]`).click();
  await q.locator('[data-sim="tests"]').click();
  await q.locator('[data-sim="next"]').click();
  await q.locator(`[data-sq="dx"][data-o="${acertar ? m.dx[2] : (m.dx[2] + 1) % 4}"]`).click();
  await q.locator('[data-sim="next"]').click();
  await q.locator(`[data-sq="cd"][data-o="${acertar ? m.cd[2] : (m.cd[2] + 1) % 4}"]`).click();
  await q.locator('[data-sim="next"]').click();
  await q.waitForSelector('.result', { timeout: 6000 });
  return q.evaluate(() => document.querySelector('.result').textContent);
}

try {
  /* ── 1, 2 e 3 · sem login, no computador, tema escuro ── */
  {
    const a = await aparelho('sem login', { largura: 1280, logado: false, tema: 'dark' });
    confere(await a.pag.locator('nav button:has-text("Pronto-socorro")').count() > 0, 'a aba Pronto-socorro aparece no menu');
    const primeiroDoMenu = await a.pag.locator('aside[aria-label="Navegação"] nav button').first().innerText();
    confere(/Pronto-socorro/.test(primeiroDoMenu) && await a.pag.locator('nav button[data-destaque="1"]').count() === 1, 'e é a primeira do menu, em destaque', primeiroDoMenu);
    confere(await a.pag.locator('aside[aria-label="Navegação"] button[aria-label="Ir para Hoje"]').count() === 1, 'a marca fica no alto da barra lateral');
    await a.pag.evaluate(() => window.__cadenciaComando({ tipo: 'aba', aba: 'hoje' }));
    const chamada = a.pag.locator('[data-teste="destaque-ps"]');
    confere(await chamada.count() === 1 && /Pronto-socorro/.test(await chamada.innerText()), 'a página inicial abre com a chamada do Pronto-socorro');
    confere(await a.pag.locator('[data-teste="numeros-de-hoje"] > div').count() === 4, 'e com os quatro números do dia em cartões');
    await chamada.locator('button:has-text("Entrar no plantão")').click();
    confere(await a.pag.locator('[data-teste="aba-ativo"] iframe').count() === 1, 'o botão da chamada leva para o plantão');
    const q = await abrirAtivo(a.pag);
    confere(/neste aparelho/.test(await mensagemDeConta(q)), 'sem login, o Ativo abre e diz que guarda neste aparelho');
    confere(await esperar(async () => (await q.evaluate(() => document.documentElement.getAttribute('data-theme'))) === 'dark'),
      'o tema escuro do Cadência chega ao Ativo');

    const inicio = await q.evaluate(() => document.getElementById('app').textContent);
    confere(/Pronto-socorro/.test(inicio) && !/planner|já assistidas|borda forte/i.test(inicio) && !/Situação das aulas/.test(inicio),
      'a tela inicial não mostra o status pessoal das aulas', 'a tela inicial ainda mostra o status pessoal: ' + inicio.slice(0, 200));
    await q.evaluate(() => { window.location.hash = '#area-cm'; });
    await q.waitForSelector('.area');
    const esps = await q.locator('.area h3').allTextContents();
    confere(esps.includes('Cardiologia') && esps.includes('Nefrologia'), 'a área se divide por especialidade (' + esps.length + ')');
    await q.locator('.area', { hasText: 'Nefrologia' }).click();
    await q.waitForSelector('.lesson');
    const area = await q.evaluate(() => document.getElementById('app').textContent);
    confere(!/assistida|planner|Já assisti|Ainda não assisti/i.test(area), 'a lista de aulas não mostra "assistida" nem o filtro por assistidas');
    const temas = AULAS.filter((x) => x.esp === 'Nefrologia').map((x) => x.t);
    confere(!/Semana \d/.test(area) && !temas.some((t) => area.includes(t)) && /Ficha/.test(area),
      'a especialidade lista os pacientes, sem semana e sem o nome do tema', 'a lista ainda entrega o tema: ' + area.slice(0, 200));

    const nota = await atender(q);
    confere(/\d+% do atendimento/.test(nota), 'o atendimento vai até o fim e a nota aparece: ' + nota.replace(/\s+/g, ' ').trim().slice(0, 60),
      'a nota não apareceu: ' + nota);
    confere(await q.locator('[data-chat], [data-ask]').count() === 0, 'fora do Claude, os botões de IA não aparecem');
    const g = await guardadoNoAparelho(q);
    confere(!!(g && g.P && g.P.cm01 && g.P.cm01.s > 0), 'a nota ficou guardada no aparelho', 'não guardou no aparelho: ' + JSON.stringify(g && g.P && g.P.cm01));
    await a.pag.waitForTimeout(3200);
    confere(gravacoes.length === 0 && banco.size === 0, 'sem login, nada é gravado no banco');

    const aviso = await a.pag.locator('[data-teste="aviso-ativo"]').textContent();
    confere(/Conteúdo de revisão baseado nas diretrizes vigentes\./.test(aviso) && !/IA/.test(aviso), 'o aviso aparece no rodapé da aba, sem falar em IA');
    const caixa = await a.pag.locator('[data-teste="aba-ativo"] iframe').boundingBox();
    confere(!!caixa && caixa.height >= 560 && caixa.width >= 700, `o quadro ocupa a tela (${caixa && Math.round(caixa.width)}×${caixa && Math.round(caixa.height)})`);

    /* Tela cheia: a moldura cobre a tela e o jogo não recarrega. */
    await q.evaluate(() => { window.__mesmoJogo = 1; });
    await a.pag.locator('[data-teste="ps-tela-cheia"]').click();
    await a.pag.waitForTimeout(400);
    const vp = a.pag.viewportSize();
    const cheio = await a.pag.locator('[data-teste="aba-ativo"] iframe').boundingBox();
    confere(!!cheio && cheio.width >= vp.width - 2 && cheio.height >= vp.height - 80,
      `em tela cheia, o jogo ocupa a tela toda (${cheio && Math.round(cheio.width)}×${cheio && Math.round(cheio.height)} de ${vp.width}×${vp.height})`);
    confere(await q.evaluate(() => window.__mesmoJogo === 1), 'entrar na tela cheia não recarrega o jogo');
    await a.pag.locator('[data-teste="ps-tela-cheia"]').click();
    await a.pag.waitForTimeout(400);
    const volta = await a.pag.locator('[data-teste="aba-ativo"] iframe').boundingBox();
    confere(!!volta && Math.abs(volta.height - caixa.height) < 4 && await q.evaluate(() => window.__mesmoJogo === 1),
      'sair da tela cheia volta ao tamanho de antes, com o mesmo jogo');
    await a.pag.locator('[data-teste="ps-tela-cheia"]').click();
    await a.pag.waitForTimeout(300);
    await a.pag.keyboard.press('Escape');
    await a.pag.waitForTimeout(400);
    confere(await a.pag.locator('[data-teste="ps-palco"][style*="fixed"]').count() === 0, 'o Esc sai da tela cheia');

    /* trocar o tema no Cadência troca no Ativo */
    const antes = await a.pag.evaluate(() => JSON.parse(localStorage.getItem('cadencia:v3')).theme);
    await a.pag.locator('button[aria-label*="ema"], button[title*="ema"]').first().click();
    const trocou = await esperar(async () => {
      const t = await q.evaluate(() => document.documentElement.getAttribute('data-theme'));
      return t === (antes === 'dark' ? 'light' : 'dark');
    }, 5000);
    confere(trocou, 'trocar o tema no Cadência troca o tema do Ativo na hora');
    await a.ctx.close();
  }

  /* ── 4 · com login, no celular ── */
  let notaNaConta = 0;
  {
    const c = await aparelho('celular', { largura: 390, logado: true, tema: 'dark' });
    const q = await abrirAtivo(c.pag);
    confere(await esperar(async () => /na sua conta/.test(await mensagemDeConta(q))), 'com login, o Ativo diz que guarda na conta');
    await atender(q);
    const subiu = await esperar(async () => { const d = naConta(); return !!(d && d.P && d.P.cm01 && d.P.cm01.s > 0); }, 8000);
    const d = naConta();
    confere(subiu && d.v === 1, `o progresso foi para ${CAMINHO}`, 'o progresso não chegou ao banco: ' + JSON.stringify(d));
    notaNaConta = (d && d.P && d.P.cm01 && d.P.cm01.s) || 0;
    confere([...banco.keys()].every((k) => k === CAMINHO), 'só o documento da própria pessoa foi tocado');
    const larguras = await q.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    confere(larguras[0] <= larguras[1] + 1, `em 390 px o Ativo não estoura para o lado (${larguras.join(' / ')})`);
    const fora = await c.pag.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    confere(fora[0] <= fora[1] + 1, `em 390 px a página do Cadência também não (${fora.join(' / ')})`);
    const caixa = await c.pag.locator('[data-teste="aba-ativo"] iframe').boundingBox();
    confere(!!caixa && caixa.height >= 600, `no celular o quadro tem altura de uso (${caixa && Math.round(caixa.height)} px)`);
    await c.ctx.close();
  }

  /* ── 5 · outro aparelho, mesma conta ── */
  {
    const o = await aparelho('outro navegador', { largura: 1280, logado: true, tema: 'light' });
    const q = await abrirAtivo(o.pag);
    await esperar(async () => /na sua conta/.test(await mensagemDeConta(q)));
    await q.evaluate(() => { window.location.hash = '#aula-cm01'; });
    await q.locator('[data-tab="atendimento"]').first().click();
    const veio = await esperar(async () => /Melhor nota: \d+%/.test(await q.evaluate(() => document.getElementById('app').textContent)));
    const g = await guardadoNoAparelho(q);
    confere(veio && g && g.P.cm01 && g.P.cm01.s === notaNaConta, 'em outro navegador, com a mesma conta, o progresso veio',
      'o progresso não veio: ' + JSON.stringify(g && g.P && g.P.cm01));
    confere((await q.evaluate(() => document.documentElement.getAttribute('data-theme'))) === 'light', 'o tema claro também chega ao Ativo');
    await o.ctx.close();
  }

  /* ── 6 · o que sobe e o que não sobe ao entrar ── */
  const prog = (s) => ({ c: [1, 0, 0, 0, 0, 0], g: [0], q: [0, 0, 0], s });
  {
    /* progresso feito sem login neste aparelho: sobe; e a nota maior ganha */
    const g0 = { P: { cm02: prog(0.5), cm01: prog(0.1) }, last: 'cm02', M: {} };
    const s = await aparelho('aparelho com progresso sem dono', { logado: true, guardado: { mpa1: JSON.stringify(g0) } });
    const q = await abrirAtivo(s.pag);
    const subiu = await esperar(async () => { const d = naConta(); return !!(d && d.P && d.P.cm02 && d.P.cm02.s === 0.5); }, 8000);
    confere(subiu, 'o que foi feito sem login neste aparelho sobe para a conta ao entrar', 'não subiu: ' + JSON.stringify(naConta() && naConta().P.cm02));
    const d = naConta();
    const g = await guardadoNoAparelho(q);
    confere(d.P.cm01.s === notaNaConta && g.P.cm01.s === notaNaConta, 'a nota maior ganha: a menor do aparelho não rebaixa a da conta',
      `nota na conta ${d.P.cm01.s}, no aparelho ${g.P.cm01.s}, esperado ${notaNaConta}`);
    await s.ctx.close();
  }
  {
    /* progresso que era de OUTRA conta neste aparelho: não sobe */
    const g0 = { P: { cm03: prog(0.9) }, last: 'cm03', M: {} };
    const t = await aparelho('aparelho de outra conta', { logado: true, guardado: { mpa1: JSON.stringify(g0), 'mpa1:conta': 'outra-conta' } });
    const q = await abrirAtivo(t.pag);
    await esperar(async () => /na sua conta/.test(await mensagemDeConta(q)));
    await t.pag.waitForTimeout(3200);
    const d = naConta();
    const g = await guardadoNoAparelho(q);
    confere(!(d.P.cm03 && d.P.cm03.s) && !(g.P.cm03 && g.P.cm03.s), 'o progresso de outra conta que estava no aparelho não entra na conta nova',
      'vazou progresso de outra conta: ' + JSON.stringify(d.P.cm03));
    confere(d.P.cm01.s === notaNaConta, 'e a conta nova segue com o progresso dela');
    await t.ctx.close();
  }

  /* ── 7 · o plantão, as fichas, o som e o voltar ── */
  {
    banco.clear();   // conta zerada: os passos de cima já deixaram um paciente no plantão de hoje
    const j = await aparelho('plantão', { largura: 390, logado: true, tema: 'dark' });
    /* o som do jogo, contado em vez de ouvido */
    await j.ctx.addInitScript(() => {
      window.__sons = 0;
      const A = window.AudioContext || window.webkitAudioContext;
      if (!A) return;
      const cria = A.prototype.createOscillator;
      A.prototype.createOscillator = function criar() { window.__sons += 1; return cria.call(this); };
    });
    await j.pag.reload({ waitUntil: 'load' });
    await j.pag.waitForFunction(() => typeof window.__cadenciaComando === 'function');
    const q = await abrirAtivo(j.pag);
    await esperar(async () => /na sua conta/.test(await mensagemDeConta(q)));
    const idAtual = () => q.evaluate(() => (window.location.hash.match(/aula-(.+)$/) || [])[1] || '');
    const plantao = q.locator('[data-plantao]');
    confere(/Atenda 12 pacientes/.test(await plantao.innerText()), 'o início mostra o plantão do dia, com a meta de pacientes', await plantao.innerText());

    /* opções: 6 pacientes, só ficha vermelha */
    await plantao.locator('[data-pl="alvo"][data-v="6"]').click();
    confere(/Atenda 6 pacientes/.test(await plantao.innerText()), 'dá para escolher quantos pacientes tem o plantão');
    const vermelhas = AULAS.filter((a) => { const m = a.sim; const n = (m.al || []).length; return n >= 3 || m.local === 'Sala de trauma' || m.local === 'UTI neonatal'; }).map((a) => a.id);
    await plantao.locator('[data-pl="ficha"][data-v="vermelha"]').click();
    confere(await q.locator('.wait .fch.f-vermelha').count() >= 1 && await q.locator('.wait .fch:not(.f-vermelha)').count() === 0,
      'escolhida a ficha vermelha, a sala de espera só traz ficha vermelha');
    const sonsAntes = await q.evaluate(() => window.__sons);
    await plantao.locator('[data-pl="go"]').click();
    await q.waitForSelector('[data-sim="start"]');
    const primeiro = await idAtual();
    confere(vermelhas.includes(primeiro), 'começar o plantão abre um caso de ficha vermelha', 'abriu ' + primeiro);
    confere(await q.locator('#pane .fch.f-vermelha').count() >= 1, 'o caso mostra a cor da ficha');

    /* voltar uma etapa, sem perder o que já foi feito */
    await q.locator('[data-sim="start"]').click();
    const m1 = AULAS.find((a) => a.id === primeiro).sim;
    await q.locator('[data-hq="0"]').click();
    await q.locator('[data-sim="back"]').click();
    confere(await q.locator('[data-sim="start"]').count() === 1, 'voltar uma etapa leva da anamnese para a chegada');
    await q.locator('[data-sim="start"]').click();
    confere(await q.locator('[data-hq="0"]').count() === 0 && /Faltam 2/.test(await q.locator('#pane').innerText()), 'e a pergunta já feita continua feita');
    await q.locator('[data-sim="back"]').click();
    confere(await q.evaluate(() => window.__sons) > sonsAntes, 'os toques do jogo fazem som');
    void m1;

    /* o plantão inteiro: 6 pacientes */
    let id = primeiro;
    const atendidos = [];
    for (let n = 1; n <= 6; n += 1) {
      await atender(q, id, { jaAberto: true, acertar: n !== 2 });
      atendidos.push(id);
      const res = await q.locator('#pane').innerText();
      if (n === 1) confere(/Plantão: 1 de 6 pacientes/.test(res) && /\+\d+ pontos neste caso/.test(res), 'o desfecho mostra o andamento do plantão e os pontos do caso', res.slice(0, 200));
      if (n === 1) {
        await q.locator('[data-sim="back"]').click();
        confere(await q.locator('[data-sq="cd"][disabled]').count() === 4, 'voltar do desfecho mostra a conduta já respondida, travada');
        await q.locator('[data-sim="next"]').click();
        confere(/Plantão: 1 de 6 pacientes/.test(await q.locator('#pane').innerText()), 'e refazer o caminho não conta o paciente duas vezes');
      }
      if (n < 6) {
        await q.locator('[data-sim="outro"]').click();
        await q.waitForSelector('[data-sim="start"]');
        id = await idAtual();
        if (atendidos.includes(id)) { falha('o plantão repetiu um paciente: ' + id); break; }
        if (!vermelhas.includes(id)) { falha('o plantão saiu da ficha escolhida: ' + id); break; }
      }
    }
    confere(new Set(atendidos).size === 6, 'seis pacientes diferentes, todos da ficha escolhida');
    const fim = await q.locator('#pane').innerText();
    confere(/Plantão: 6 de 6 pacientes/.test(fim) && /Plantão fechado/.test(fim) && await q.locator('#pane [data-go="inicio"]:has-text("Ver o fim do plantão")').count() === 1,
      'no último paciente, o desfecho avisa que o plantão fechou', fim.slice(0, 200));
    await q.locator('#pane [data-go="inicio"]:has-text("Ver o fim do plantão")').click();
    await q.waitForSelector('[data-plantao]');
    const resumo = await plantao.innerText();
    confere(/Plantão fechado/.test(resumo) && /6\s*pacientes atendidos/.test(resumo) && /pontos no plantão/.test(resumo) && /Quer pegar mais um\?/.test(resumo),
      'o fim do plantão mostra o resumo e oferece mais um', resumo.slice(0, 300));
    const naNuvem = naConta();
    confere(await esperar(async () => { const d = naConta(); return !!(d && d.M && d.M.pl && d.M.pl.ids.length === 6 && d.M.pl.n === 1 && d.M.bx === 50); }, 8000),
      'o plantão fechado, com os pontos, vai para a conta', JSON.stringify(naNuvem && naNuvem.M));

    await plantao.locator('[data-pl="mais"]').click();
    confere(/2º do dia/i.test(await plantao.innerText()) && /Atenda 6 pacientes/.test(await plantao.innerText()), 'pegar mais um plantão começa o segundo do dia', await plantao.innerText());
    await plantao.locator('[data-pl="fim"]').count();
    /* som: desligar vale e fica guardado */
    await q.locator('[data-som]').click();
    confere(/Som desligado/.test(await q.locator('[data-som]').innerText()) && await q.evaluate(() => localStorage.getItem('mpa1:som')) === '0', 'o som desliga por um botão e a escolha fica guardada');
    const parado = await q.evaluate(() => window.__sons);
    await plantao.locator('[data-pl="alvo"][data-v="12"]').click();
    await q.locator('.wait [data-sala]').first().click();
    await q.waitForSelector('[data-sim="start"]');
    await q.locator('[data-sim="start"]').click();
    confere(await q.evaluate(() => window.__sons) === parado, 'com o som desligado, nenhum som toca');
    const larg = await q.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    confere(larg[0] <= larg[1] + 1, `o plantão cabe em 390 px (${larg.join(' / ')})`);
    await j.ctx.close();
  }

  /* ── o que vai ao ar ── */
  {
    const pagina = fs.readFileSync(path.join(AQUI, 'ativo', 'index.html'), 'utf-8');
    confere(!new RegExp('med' + 'planner', 'i').test(pagina) && /<title>Pronto-socorro<\/title>/.test(pagina),
      'a página se chama Pronto-socorro e não cita o planner de terceiros');
    const sw = fs.readFileSync(path.join(AQUI, 'sw.js'), 'utf-8');
    confere(sw.indexOf('startsWith("/ativo/")') > 0 && sw.indexOf('startsWith("/ativo/")') < sw.indexOf('if (ehNavegacao(req)) {'),
      'o service worker trata /ativo/ antes da casca do app');
    const regras = fs.readFileSync(path.join(AQUI, 'regras-firestore.txt'), 'utf-8');
    confere(/match \/usuarios\/\{uid\}\/ativo\/\{doc\} \{\s*allow read, write: if request\.auth != null && request\.auth\.uid == uid;/.test(regras),
      'a regra do banco deixa cada pessoa ler e gravar só o próprio progresso');
  }

  confere(errosDaPagina.length === 0, 'nenhum erro no console', 'erros no console: ' + errosDaPagina.slice(0, 4).join(' | '));
} catch (e) {
  falha('o teste parou: ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' ') : e));
  if (errosDaPagina.length) falha('erros na página até ali: ' + errosDaPagina.slice(0, 4).join(' | '));
} finally {
  await navegador.close();
  servidor.close();
}

console.log(passos.join('\n'));
if (erros.length) { console.error(`\n${erros.length} falha(s) na aba Ativo`); process.exit(1); }
console.log(`\naba Ativo: ${passos.length} conferências, tudo certo`);
