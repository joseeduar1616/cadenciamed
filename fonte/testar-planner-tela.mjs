/* O Planner de questões e o acerto lançado pelo Meu plano, num navegador
 * de verdade.
 *
 *   1. Aula assistida entra sozinha no planner e ganha a 1ª rodada.
 *   2. "Fiz" abre o lançamento; a rodada vira uma sessão de questões, o
 *      tema sai da lista de hoje e a tabela mostra o acerto.
 *   3. Tema livre: criar, lançar com acerto baixo, ver que volta antes.
 *   4. Ajustes e meta de questões valem e sobrevivem a recarregar.
 *   5. No celular (390 px) a tabela vira cartões e nada estoura.
 *   6. Meu plano: o item mostra as questões e a orientação; marcado como
 *      feito, pergunta o acerto, e o acerto vira rodada no planner.
 *   7. O painel da aba Desempenho: os números do topo, os cartões por
 *      área e o registro de prova ou simulado.
 *
 *   node testar-planner-tela.mjs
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
const passos = [];
const erros = [];
const ok = (m) => passos.push('ok   ' + m);
const falha = (m) => { passos.push('FALHA ' + m); erros.push(m); };
const confere = (cond, bom, ruim) => (cond ? ok(bom) : falha(ruim || bom));

const servidor = http.createServer((req, res) => {
  if (servirSolto(req, res)) return;
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(fs.readFileSync(alvo));
});
await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
const ENDERECO = `http://127.0.0.1:${servidor.address().port}/`;
const CHROME = process.env.CHROME_BIN || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
const navegador = await chromium.launch({ args: ['--no-sandbox'], ...(fs.existsSync(CHROME) ? { executablePath: CHROME } : {}) });

const agora = new Date();
const iso = (n) => { const d = new Date(agora); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const HOJE = iso(0);
const AULA_A = 'epidemiologia-estudos-epidemiologicos';     // assistida há 3 dias: 1ª rodada vencida
const AULA_B = 'epidemiologia-epidemiologia-clinica';       // assistida hoje: aguarda
const AULA_C = 'cardiologia-arritmias-i';                   // a do item do plano
const errosDaPagina = [];

async function abrir({ largura = 1280, dados = {} } = {}) {
  const ctx = await navegador.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  await ctx.addInitScript((extra) => {
    try {
      localStorage.setItem('cm-sem-pergunta-faculdade', '1');
      localStorage.setItem('cadencia:v3:convite-notificacoes-aparelho', 'teste');
      if (!localStorage.getItem('cadencia:v3')) {
        localStorage.setItem('cadencia:v3', JSON.stringify({ profile: { name: 'Teste', onboarded: true }, theme: 'dark', tema: { visual: 'limpo', versaoVisual: 2 }, ...extra }));
      }
    } catch (e) { /* noop */ }
  }, dados);
  await ctx.route('https://www.gstatic.com/**', (rr) => rr.abort());
  await ctx.route('https://accounts.google.com/**', (rr) => rr.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await ctx.route('**/api/**', (rr) => rr.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }));
  const pag = await ctx.newPage();
  pag.on('pageerror', (e) => errosDaPagina.push(e.message));
  await pag.goto(ENDERECO, { waitUntil: 'load' });
  await pag.waitForFunction(() => typeof window.__cadenciaComando === 'function', null, { timeout: 15000 });
  return { ctx, pag };
}
const irPara = async (pag, aba) => {
  const r = await pag.evaluate((a) => window.__cadenciaComando({ tipo: 'aba', aba: a }), aba);
  if (!r || !r.ok) throw new Error(`a aba ${aba} não abriu: ${JSON.stringify(r)}`);
  await pag.waitForTimeout(350);
};
const guardado = (pag) => pag.evaluate(() => JSON.parse(localStorage.getItem('cadencia:v3') || '{}'));
/* O app grava no aparelho com um pequeno atraso: quem lê logo depois de um
   clique precisa esperar o que procura aparecer. */
const guardadoQuando = async (pag, teste) => {
  let g = {};
  const ate = Date.now() + 6000;
  while (Date.now() < ate) { g = await guardado(pag); if (teste(g)) break; await new Promise((r) => setTimeout(r, 150)); }
  return g;
};
const esperar = async (fn, ms = 6000) => {
  const ate = Date.now() + ms;
  while (Date.now() < ate) { if (await fn()) return true; await new Promise((r) => setTimeout(r, 120)); }
  return false;
};
/* Os campos numéricos do lançamento, pela ordem: questões, acertos. */
const preencherRodada = async (escopo, q, c) => {
  const campos = escopo.locator('[data-teste="lancar-rodada"] input[inputmode="numeric"]');
  await campos.nth(0).fill(String(q));
  await campos.nth(1).fill(String(c));
  await escopo.locator('[data-teste="lancar-rodada"] button:has-text("Lançar rodada")').click();
};

try {
  /* ── 1 a 4 · no computador ── */
  {
    const marks = { [AULA_A]: { aula: true, date: iso(-3) }, [AULA_B]: { aula: true, date: HOJE } };
    const { ctx, pag } = await abrir({ dados: { marks } });
    confere(await pag.locator('nav button:has-text("Planner")').count() > 0, 'a aba Planner aparece no menu');
    await irPara(pag, 'planner');
    await pag.waitForSelector('[data-teste="planner"]');

    const deHoje = pag.locator('[data-planner-hoje]');
    confere(await deHoje.count() === 1 && await pag.locator(`[data-planner-hoje="${AULA_A}"]`).count() === 1,
      'a aula assistida há 3 dias aparece na lista de hoje, e a de hoje não', `lista de hoje: ${await deHoje.count()} itens`);
    const texto0 = await pag.locator(`[data-planner-hoje="${AULA_A}"]`).innerText();
    confere(/1ª rodada/.test(texto0) && /10 questões/.test(texto0), 'a linha diz a rodada e quantas questões fazer', texto0);
    confere(await pag.locator('[data-teste="tabela-planner"] [data-planner-linha]').count() === 2, 'a tabela traz os dois temas');
    confere(await pag.locator(`[data-planner-linha="${AULA_B}"] [data-situacao="aguardar"]`).count() === 1, 'o tema de hoje está aguardando');

    /* lançar a rodada */
    const linhaA = pag.locator(`[data-planner-hoje="${AULA_A}"]`);
    await linhaA.locator('button:has-text("Fiz")').click();
    confere(await linhaA.locator('[data-teste="lancar-rodada"] input[inputmode="numeric"]').first().inputValue() === '10', 'o lançamento já vem com a sugestão de questões');
    await preencherRodada(linhaA, 10, 9);
    await esperar(async () => (await deHoje.count()) === 0);
    const g1 = await guardadoQuando(pag, (g) => (g.sessions || []).length === 1);
    const sessao = (g1.sessions || [])[0] || {};
    confere(sessao.subjectId === AULA_A && sessao.questions === 10 && sessao.correct === 9 && sessao.kind === 'Questões' && sessao.date === HOJE,
      'a rodada virou uma sessão de questões da aula', 'sessão: ' + JSON.stringify(sessao));
    confere(await deHoje.count() === 0, 'o tema saiu da lista de hoje');
    const celulas = await pag.locator(`[data-planner-linha="${AULA_A}"]`).innerText();
    confere(/90%/.test(celulas) && await pag.locator(`[data-planner-linha="${AULA_A}"] [data-situacao="aguardar"]`).count() === 1,
      'a tabela mostra 90% na 1ª rodada e o tema passa a aguardar', celulas);

    /* tema livre, com acerto baixo */
    await pag.locator('[data-teste="planner"] button:has-text("Tema")').first().click();
    const novo = pag.locator('[data-teste="novo-tema"]');
    await novo.locator('input[placeholder="Ex.: Sepse"]').fill('Sepse');
    await novo.locator('input[type="date"]').fill(iso(-4));
    await novo.locator('button:has-text("Pôr no planner")').click();
    const sepse = pag.locator('[data-planner-hoje="livre:sepse"]');
    confere(await esperar(async () => (await sepse.count()) === 1), 'tema livre criado entra na lista de hoje');
    await sepse.locator('button:has-text("Fiz")').click();
    await preencherRodada(sepse, 10, 4);
    await esperar(async () => (await sepse.count()) === 0);
    const linhaSepse = pag.locator('[data-planner-linha="livre:sepse"]');
    const dia7 = iso(7);
    const proxima = `${dia7.slice(8, 10)}/${dia7.slice(5, 7)}`;
    confere((await linhaSepse.innerText()).includes(proxima), `acerto de 40%: o tema volta em 7 dias (${proxima})`, await linhaSepse.innerText());
    const g2 = await guardadoQuando(pag, (g) => (g.sessions || []).length === 2);
    confere((g2.sessions || []).some((s) => !s.subjectId && s.topic === 'Sepse' && s.questions === 10 && s.correct === 4), 'a rodada do tema livre também é uma sessão');
    confere(((g2.planner || {}).temas || []).some((t) => t.id === 'livre:sepse' && t.titulo === 'Sepse' && t.teoria === iso(-4)), 'o tema livre fica guardado com a data da teoria');

    /* detalhe do tema, na tabela */
    await linhaSepse.locator('button').first().click();
    const detalhe = linhaSepse.locator('[data-teste="detalhe-tema"]');
    confere(/1ª rodada/.test(await detalhe.innerText()) && /4\/10/.test(await detalhe.innerText()), 'abrir o tema mostra cada rodada com acertos e total');

    /* ajustes e meta */
    await pag.locator('[data-teste="planner"] button:has-text("Ajustes")').click();
    const ajustes = pag.locator('[data-teste="ajustes-planner"]');
    const meta = ajustes.locator('label:has-text("Meta de questões no total") input');
    await meta.fill('1000');
    await meta.blur();
    confere(await esperar(async () => (await pag.locator('[data-teste="meta-planner"]').count()) === 1), 'com meta definida, as estatísticas mostram a conta da meta');
    confere(/20 de 1000/.test(await pag.locator('[data-teste="meta-planner"]').innerText()), 'a meta conta as questões já feitas', await pag.locator('[data-teste="meta-planner"]').innerText());
    await ajustes.locator('button:has-text("Sempre o mesmo intervalo")').click();
    const dia4 = iso(4);
    confere(await esperar(async () => (await linhaSepse.innerText()).includes(`${dia4.slice(8, 10)}/${dia4.slice(5, 7)}`)), 'no modo de intervalo fixo, o tema passa a voltar em 4 dias');

    await pag.reload({ waitUntil: 'load' });
    await pag.waitForFunction(() => typeof window.__cadenciaComando === 'function');
    await irPara(pag, 'planner');
    const g3 = await guardado(pag);
    confere(g3.planner && g3.planner.cfg.meta === 1000 && g3.planner.cfg.modo === 'fixo' && g3.planner.temas.length === 1,
      'ajustes e temas sobrevivem a recarregar a página', JSON.stringify(g3.planner));
    confere(await pag.locator('[data-teste="tabela-planner"] [data-planner-linha]').count() === 3, 'e a tabela volta com os três temas');
    await ctx.close();
  }

  /* ── 5 · celular ── */
  {
    const marks = { [AULA_A]: { aula: true, date: iso(-3) }, [AULA_B]: { aula: true, date: iso(-9) } };
    const sessions = [{ id: 's1', subjectId: AULA_B, topic: 'x', date: iso(-6), kind: 'Questões', minutes: 0, questions: 10, correct: 6, createdAt: 1 }];
    const { ctx, pag } = await abrir({ largura: 390, dados: { marks, sessions } });
    await irPara(pag, 'planner');
    await pag.waitForSelector('[data-teste="tabela-planner"]');
    confere(await pag.locator('[data-teste="tabela-planner"][role="table"]').count() === 0, 'no celular a tabela vira cartões');
    const larguras = await pag.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    confere(larguras[0] <= larguras[1] + 1, `em 390 px nada estoura para o lado (${larguras.join(' / ')})`);
    await pag.locator(`[data-planner-hoje="${AULA_A}"] button:has-text("Fiz")`).click();
    const fora = await pag.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    confere(fora[0] <= fora[1] + 1, 'nem com o lançamento aberto');
    const pequenos = await pag.evaluate(() => [...document.querySelectorAll('[data-teste="planner"] button')]
      .filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.height < 32; }).map((b) => b.innerText.trim().slice(0, 20)));
    confere(pequenos.length === 0, 'os botões do planner têm altura de toque', 'botões baixos: ' + pequenos.join(', '));
    await ctx.close();
  }

  /* ── 6 · o acerto pelo Meu plano ── */
  {
    const item = (n, extra) => ({ id: `p${n}`, ordem: n, dataOriginal: HOJE, data: HOJE, titulo: `Item ${n}`, tipo: 'aula', minutos: 60, aula: '', fixo: false, situacao: 'pendente', ...extra });
    const planoArquivo = {
      nome: 'Intensivo', importadoEm: HOJE, folga: 0, ritmo: 1, capacidade: { [HOJE]: 120 },
      itens: [
        item(0, { titulo: 'Arritmias', aula: AULA_C, questoes: 15, nota: 'anotar: critérios do ECG em tabela' }),
        item(1, { titulo: 'Leitura da apostila', tipo: 'leitura' }),
      ],
      historico: [],
    };
    const { ctx, pag } = await abrir({ dados: { planoArquivo } });
    await irPara(pag, 'meuplano');
    const itens = pag.locator('[data-teste="item-plano"]');
    await itens.first().waitFor({ timeout: 8000 });
    const primeiro = itens.filter({ hasText: 'Arritmias' }).first();
    const texto = await primeiro.innerText();
    confere(/15 questões/.test(texto) && /critérios do ECG em tabela/.test(texto), 'o item do plano mostra as questões pedidas e a orientação', texto);
    confere(await primeiro.locator('[data-teste="acerto-do-item"]').count() === 0, 'antes de feito, não pergunta acerto');
    await primeiro.locator('button[aria-label="Marcar como feito"]').click();
    const acerto = primeiro.locator('[data-teste="acerto-do-item"]');
    confere(await esperar(async () => (await acerto.count()) === 1), 'marcado como feito, o item pergunta quantas acertou');
    confere(await acerto.locator('input').first().inputValue() === '15', 'já com as questões do plano preenchidas');
    await acerto.locator('input').nth(1).fill('12');
    await acerto.locator('button:has-text("Lançar acerto")').click();
    await esperar(async () => (await acerto.count()) === 0);
    confere(/acertou 12 de 15 \(80%\)/.test(await primeiro.innerText()), 'o item passa a mostrar o acerto', await primeiro.innerText());
    const g = await guardadoQuando(pag, (x) => (x.sessions || []).length === 1);
    const s = (g.sessions || [])[0] || {};
    confere(s.subjectId === AULA_C && s.questions === 15 && s.correct === 12 && s.kind === 'Questões', 'o acerto virou uma sessão de questões da aula', JSON.stringify(s));
    const outro = itens.filter({ hasText: 'Leitura da apostila' }).first();
    await outro.locator('button[aria-label="Marcar como feito"]').click();
    await pag.waitForTimeout(250);
    confere(await outro.locator('[data-teste="acerto-do-item"]').count() === 0, 'item sem questões não pergunta acerto');

    await irPara(pag, 'planner');
    const linha = pag.locator(`[data-planner-linha="${AULA_C}"]`);
    confere(await esperar(async () => (await linha.count()) === 1) && /80%/.test(await linha.innerText()), 'e a rodada aparece no Planner, com 80%');
    await ctx.close();
  }

  /* ── 7 · o painel da aba Desempenho ── */
  {
    const sessions = [
      { id: 'a', subjectId: AULA_A, topic: 'x', area: 'PR', date: HOJE, kind: 'Questões', minutes: 90, questions: 20, correct: 15, createdAt: 1 },
      { id: 'b', subjectId: null, topic: 'Sepse', area: 'CL', date: iso(-9), kind: 'Questões', minutes: 30, questions: 10, correct: 5, createdAt: 1 },
    ];
    const provas = [{ id: 'velha', text: 'Prova antiga', date: iso(-40) }];
    const { ctx, pag } = await abrir({ dados: { sessions, provas } });
    await irPara(pag, 'desempenho');
    const painel = pag.locator('[data-teste="painel-desempenho"]');
    await painel.waitFor({ timeout: 8000 });
    confere(/30/.test(await painel.locator('[data-teste="painel-questoes"]').innerText()), 'o painel soma as questões respondidas');
    confere(/2h00/.test(await painel.locator('[data-teste="painel-tempo"]').innerText()), 'e o tempo de estudo');
    confere(/66,7%/.test(await painel.locator('[data-teste="painel-acerto"]').innerText()), 'e o acerto geral');
    confere(/75%/.test(await painel.locator('[data-area="PR"]').innerText()) && /15 \/ 20/.test(await painel.locator('[data-area="PR"]').innerText()), 'cada área tem o seu cartão, com acertos e questões');
    confere(await painel.locator('svg').count() >= 2, 'os gráficos das semanas e das áreas são desenhados');
    confere(/Prova antiga/.test(await painel.locator('[data-teste="historico-provas"]').innerText()) && /sem nota/.test(await painel.locator('[data-teste="historico-provas"]').innerText()),
      'prova antiga, só com o nome, aparece no histórico sem nota');

    await painel.locator('button:has-text("Registrar prova")').click();
    const nova = painel.locator('[data-teste="nova-prova"]');
    await nova.locator('label:has-text("Prova ou simulado") input').fill('Simulado 7');
    await nova.locator('label:has-text("Ano da prova") input').fill('2025');
    await nova.locator('label:has-text("Questões") input').fill('100');
    await nova.locator('label:has-text("Acertos") input').fill('83');
    await nova.locator('label:has-text("Prova: horas") input').fill('3');
    await nova.locator('label:has-text("Prova: minutos") input').fill('40');
    await nova.locator('button:has-text("Guardar")').click();
    const historico = painel.locator('[data-teste="historico-provas"]');
    confere(await esperar(async () => /Simulado 7/.test(await historico.innerText())), 'a prova registrada entra no histórico');
    const linha = await historico.innerText();
    confere(/2025/.test(linha) && /3h40/.test(linha) && /83%/.test(linha), 'com o ano, o tempo de prova e o acerto', linha.slice(0, 200));
    confere(/83%/.test(await painel.locator('[data-teste="painel-provas"]').innerText()), 'e a média em provas passa a aparecer no topo');
    const g = await guardadoQuando(pag, (x) => (x.provas || []).length === 2);
    const p0 = (g.provas || [])[0] || {};
    confere(p0.text === 'Simulado 7' && p0.q === 100 && p0.ok === 83 && p0.minProva === 220 && p0.ano === 2025, 'a prova fica guardada com todos os campos', JSON.stringify(p0));
    await pag.setViewportSize({ width: 390, height: 844 });
    await pag.waitForTimeout(500);
    const larguras = await pag.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    confere(larguras[0] <= larguras[1] + 1, `em 390 px o painel não estoura para o lado (${larguras.join(' / ')})`);
    await ctx.close();
  }

  confere(errosDaPagina.length === 0, 'nenhum erro na página', 'erros: ' + errosDaPagina.slice(0, 3).join(' | '));
} catch (e) {
  falha('o teste parou: ' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join(' ') : e));
} finally {
  await navegador.close();
  servidor.close();
}

console.log(passos.join('\n'));
if (erros.length) { console.error(`\n${erros.length} falha(s) no planner`); process.exit(1); }
console.log(`\nplanner na tela: ${passos.length} conferências, tudo certo`);
