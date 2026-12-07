/* Testa a conta do painel de desempenho (parte44, via _painel.mjs).
 *
 * O que se confere: os totais saem das sessões; a variação compara os
 * últimos 7 dias com os 7 anteriores; as doze semanas e as cinco áreas; e
 * o histórico de provas, com a média e a última contra as anteriores.
 *
 *   node testar-painel.mjs
 */
const passos = [];
const erros = [];
const ok = (m) => passos.push('ok   ' + m);
const falha = (m) => { passos.push('FALHA ' + m); erros.push(m); };
const igual = (a, b, m) => (JSON.stringify(a) === JSON.stringify(b) ? ok(m) : falha(`${m}: veio ${JSON.stringify(a)}, esperado ${JSON.stringify(b)}`));

const P = await import('./_painel.mjs');
const HOJE = '2026-12-10';   // uma quinta-feira
const mais = (n) => { const d = new Date(`${HOJE}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const s = (n, q, c, min, area) => ({ id: `s${n}${area}`, date: mais(n), questions: q, correct: c, minutes: min, area: area || null });

{
  const sessions = [
    s(0, 20, 18, 60, 'CL'), s(-3, 10, 6, 30, 'CI'), s(-6, 10, 10, 0, 'CL'),      // últimos 7 dias: 40 q, 34 ok, 90 min
    s(-7, 10, 5, 60, 'GO'), s(-13, 10, 5, 120, 'GO'),                           // 7 anteriores: 20 q, 10 ok, 180 min
    s(-14, 50, 25, 0, null), s(-40, 0, 0, 45, 'PR'),                            // mais antigo; o último é aula sem questão
    s(3, 99, 99, 99, 'PE'),                                                     // no futuro: não conta
  ];
  const p = P.painelDeDesempenho({ sessions, provas: [] }, HOJE);
  igual([p.questoes.total, p.questoes.semana, p.questoes.variacao], [110, 40, 100], 'questões: total, últimos 7 dias e a variação contra os 7 anteriores');
  igual([p.tempo.total, p.tempo.semana, p.tempo.variacao], [315, 90, -50], 'tempo de estudo: soma de todas as sessões, com e sem questão');
  igual([p.acerto.pct, p.acerto.semana, p.acerto.pontos], [62.7, 85, 35], 'acerto: geral, dos últimos 7 dias e a diferença em pontos');
  igual(p.areas.map((x) => [x.a, x.q, x.pct]), [['CL', 30, 93.3], ['CI', 10, 60], ['GO', 20, 50], ['PE', 0, null], ['PR', 0, null], ['livre', 50, 50]], 'as cinco áreas sempre aparecem, e o que é de fora do cronograma vem à parte');
  igual([p.semanas.length, p.semanas[11].inicio, p.semanas[11].q, p.semanas[10].q], [12, '2026-12-07', 30, 20], 'doze semanas de segunda a domingo, a de hoje por último');
  igual(p.semanas.reduce((a, x) => a + x.q, 0), 110, 'as semanas somam o total quando tudo cabe nelas');
  igual(P.painelDeDesempenho({ sessions: [s(0, 10, 9, 0, 'CL')], provas: [] }, HOJE).questoes.variacao, null, 'sem os 7 dias anteriores, não há variação para mostrar');
}

{
  const provas = [
    { id: 'a', text: 'Simulado 1', date: mais(-60), ano: 2021, q: 100, ok: 46, minProva: 240, minCorrecao: 300 },
    { id: 'b', text: 'Simulado 2', date: mais(-30), ano: 2022, q: 100, ok: 54, minProva: 180 },
    { id: 'c', text: '  Prova antiga, só o nome ', date: mais(-90) },
    { id: 'd', text: 'Simulado 3', date: mais(-2), ano: 1500, q: 80, ok: 999 },
    { id: 'e', text: '' }, null,
  ];
  const p = P.painelDeDesempenho({ sessions: [], provas }, HOJE);
  igual(p.historico.map((x) => x.id), ['d', 'b', 'a', 'c'], 'o histórico vem da mais nova para a mais antiga, sem os itens vazios');
  igual([p.historico[0].ok, p.historico[0].pct, p.historico[0].ano], [80, 100, 0], 'acertos nunca passam do total, e ano absurdo não entra');
  igual([p.historico[3].pct, p.historico[3].text], [null, 'Prova antiga, só o nome'], 'prova antiga, só com o nome, continua valendo e aparece sem nota');
  igual([p.provas.n, p.provas.media, p.provas.pontos], [3, 66.7, 50], 'média das provas com nota, e a última contra a média das anteriores');
  igual(P.painelDeDesempenho({ sessions: [], provas: [provas[0]] }, HOJE).provas.pontos, null, 'com uma prova só, não há comparação');
}

igual([P.horasDoPainel(57485), P.horasDoPainel(45), P.horasDoPainel(60), P.horasDoPainel(0)], ['958h05', '45min', '1h00', '0min'], 'tempo escrito em horas e minutos');

console.log(passos.join('\n'));
if (erros.length) { console.error(`\n${erros.length} falha(s) no painel`); process.exit(1); }
console.log(`\npainel de desempenho: ${passos.length} conferências, tudo certo`);
