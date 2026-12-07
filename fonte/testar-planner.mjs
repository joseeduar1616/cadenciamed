/* Testa o motor do Planner de questões (parte43, via _planner.mjs).
 *
 * O que se confere: as rodadas saem das sessões com questões; a primeira
 * rodada vem tantos dias depois da teoria; o acerto decide quando o tema
 * volta (ou o intervalo fixo, se a pessoa preferir); a situação de cada
 * tema (aguardar, fazer agora, atrasado, concluído); a cota do dia; a
 * sugestão de questões; as estatísticas e a conta da meta.
 *
 *   node testar-planner.mjs
 */
const passos = [];
const erros = [];
const ok = (m) => passos.push('ok   ' + m);
const falha = (m) => { passos.push('FALHA ' + m); erros.push(m); };
const igual = (a, b, m) => (JSON.stringify(a) === JSON.stringify(b) ? ok(m) : falha(`${m}: veio ${JSON.stringify(a)}, esperado ${JSON.stringify(b)}`));

const P = await import('./_planner.mjs');
const HOJE = '2026-12-10';
const mais = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const sessao = (subjectId, topic, date, questions, correct, area) => ({ id: `${subjectId || topic}-${date}`, subjectId, topic, date, questions, correct, area: area || null, kind: 'Questões' });
const MATERIAS = [
  { id: 'nefro-1', title: 'Glomerulopatias', area: 'CL', aula: true, date: mais(HOJE, -2) },
  { id: 'trauma', title: 'Trauma', area: 'CI', aula: true, date: mais(HOJE, -10) },
  { id: 'prenatal', title: 'Pré-natal', area: 'GO', aula: false, date: null },
  { id: 'vacinas', title: 'Imunizações', area: 'PE', aula: true, date: mais(HOJE, -1) },
];
const montar = (planner, sessions, hoje = HOJE) => P.montarPlanner({ planner, sessions, materias: MATERIAS }, hoje);
const linha = (v, id) => v.linhas.find((l) => l.id === id);

/* ── ajustes ── */
{
  const c = P.limparCfgPlanner({ primeira: -5, limiar: 300, rodadas: 'x', modo: 'qualquer', inicio: '10/12/2026', meta: 12000.4 });
  igual([c.primeira, c.limiar, c.rodadas, c.modo, c.inicio, c.meta], [0, 100, 3, 'desempenho', '', 12000], 'ajuste fora do limite é corrigido, e o que não é número volta ao padrão');
  const p = P.limparPlanner({ temas: [{ id: 'a', peso: 'gigante', teoria: 'ontem' }, { id: 'a' }, null, { titulo: 'sem id' }] });
  igual(p.temas.map((t) => [t.id, t.peso, t.teoria]), [['a', 'padrao', '']], 'tema repetido, sem id ou torto não entra');
}

/* ── quem aparece e a primeira rodada ── */
{
  const v = montar({}, []);
  igual(v.linhas.map((l) => l.id).sort(), ['nefro-1', 'trauma', 'vacinas'], 'aula assistida entra sozinha no planner; a não assistida fica de fora');
  const n = linha(v, 'nefro-1');
  igual([n.proxima, n.situacao, n.numero], [HOJE, 'agora', 1], 'a 1ª rodada vence 2 dias depois da teoria');
  igual(linha(v, 'vacinas').situacao, 'aguardar', 'antes do dia, o tema aguarda');
  igual([linha(v, 'trauma').situacao, linha(v, 'trauma').atraso], ['atrasado', 8], 'passada a tolerância, o tema fica atrasado, com os dias contados');
  igual(v.deHoje.map((l) => l.id), ['trauma', 'nefro-1'], 'a lista de hoje traz o atrasado primeiro');
}

/* ── o acerto decide a volta ── */
{
  const base = mais(HOJE, -20);
  const casos = [[9, 30], [8, 30], [7, 14], [61, 14, 100], [6, 7], [0, 7]];
  for (const [certas, dias, total] of casos) {
    const v = montar({}, [sessao('trauma', 'Trauma', base, total || 10, certas)]);
    igual(linha(v, 'trauma').proxima, mais(base, dias), `${certas} de ${total || 10} na rodada: o tema volta em ${dias} dias`);
  }
  const fixo = montar({ cfg: { modo: 'fixo', fixo: 4 } }, [sessao('trauma', 'Trauma', base, 10, 2)]);
  igual(linha(fixo, 'trauma').proxima, mais(base, 4), 'no modo fixo, o intervalo é sempre o escolhido');
}

/* ── rodadas, conclusão e reforço ── */
{
  const s = [
    sessao('trauma', 'Trauma', mais(HOJE, -60), 10, 9),
    sessao('trauma', 'Trauma', mais(HOJE, -30), 10, 5),
    sessao('trauma', 'Trauma', mais(HOJE, -30), 10, 7),     // mesmo dia: mesma rodada
    sessao('trauma', 'Trauma', mais(HOJE, -5), 15, 13),
  ];
  const v = montar({}, s);
  const t = linha(v, 'trauma');
  igual(t.rodadas.map((r) => [r.total, r.acertos, r.pct]), [[10, 9, 90], [20, 12, 60], [15, 13, 87]], 'duas sessões do mesmo tema no mesmo dia viram uma rodada só');
  igual([t.situacao, t.pct], ['concluido', 76], 'três rodadas com a última na meta: tema concluído');
  const fraca = montar({}, [...s.slice(0, 3), sessao('trauma', 'Trauma', mais(HOJE, -5), 15, 9)]);
  const f = linha(fraca, 'trauma');
  igual([f.situacao, f.reforco, f.numero, f.proxima], ['aguardar', true, 4, mais(HOJE, 2)], 'última rodada abaixo da meta: o tema não conclui, volta como reforço');
  const umaSo = montar({ cfg: { rodadas: 1 } }, [sessao('trauma', 'Trauma', mais(HOJE, -3), 10, 9)]);
  igual(linha(umaSo, 'trauma').situacao, 'concluido', 'com 1 rodada por tema, uma rodada na meta conclui');
}

/* ── tema livre, tirar do planner, adiar ── */
{
  let p = P.ajustarTemaPlanner({}, P.chaveDoTemaPlanner(null, 'Sepse'), { titulo: 'Sepse', area: 'CL', teoria: mais(HOJE, -3), peso: 'muito' });
  let v = montar(p, [sessao(null, 'SEPSE ', mais(HOJE, -1), 15, 12)]);
  const livre = linha(v, 'livre:sepse');
  igual([livre.titulo, livre.livre, livre.rodadas.length, livre.area], ['Sepse', true, 1, 'CL'], 'tema livre junta as sessões pelo nome, sem ligar para maiúscula e espaço');
  p = P.ajustarTemaPlanner(p, 'trauma', { fora: true });
  v = montar(p, []);
  igual(!!linha(v, 'trauma'), false, 'tema tirado do planner some da lista');
  p = P.ajustarTemaPlanner(p, 'nefro-1', { adiado: mais(HOJE, 1) });
  v = montar(p, []);
  igual([linha(v, 'nefro-1').proxima, linha(v, 'nefro-1').situacao], [mais(HOJE, 1), 'aguardar'], 'tema adiado sai da lista de hoje e volta no dia marcado');
  const semData = montar(P.ajustarTemaPlanner({}, 'prenatal', { fora: false }), []);
  igual(linha(semData, 'prenatal').situacao, 'semData', 'tema sem data de teoria e sem rodada fica marcado como sem data');
}

/* ── a cota do dia ── */
{
  const muitas = Array.from({ length: 12 }, (_, i) => ({ id: `m${i}`, title: `Aula ${i}`, area: 'CL', aula: true, date: mais(HOJE, -5 - i) }));
  const v = P.montarPlanner({ planner: { cfg: { porDia: 4 } }, sessions: [], materias: muitas }, HOJE);
  igual([v.deHoje.length, v.naFila, v.paraDepois], [4, 12, 8], 'a lista de hoje respeita a cota de temas por dia');
  igual(v.deHoje[0].id, 'm11', 'e começa pelo mais atrasado');
  const feito = P.montarPlanner({ planner: { cfg: { porDia: 4 } }, sessions: [sessao('m11', 'Aula 11', HOJE, 10, 9), sessao('m10', 'Aula 10', HOJE, 10, 9)], materias: muitas }, HOJE);
  igual([feito.feitosHoje, feito.deHoje.length], [2, 2], 'o que já foi feito hoje conta para a cota');
}

/* ── a sugestão ── */
{
  const cfg = P.limparCfgPlanner({});
  igual(P.sugestaoPlanner(cfg, 'muito', [], null).n, 15, 'tema que cai muito: 15 questões na 1ª rodada');
  igual(P.sugestaoPlanner(cfg, 'pouco', [], null).n, 5, 'tema que cai pouco: 5');
  igual(P.sugestaoPlanner(cfg, 'padrao', [{ pct: 90 }], null).n, 10, 'na meta: mantém');
  igual(P.sugestaoPlanner(cfg, 'padrao', [{ pct: 70 }], null).n, 15, 'um pouco abaixo: mais questões');
  igual(P.sugestaoPlanner(cfg, 'padrao', [{ pct: 40 }], 55).n, 20, 'acerto baixo e área fraca: mais ainda');
  const s = P.sugestaoPlanner(cfg, 'muito', [{ pct: 10 }], 10);
  igual(s.n <= 60 && s.n % 5 === 0 && /reforçar/.test(s.motivo), true, 'a sugestão tem teto, vem de 5 em 5 e diz o motivo');
}

/* ── estatísticas e meta ── */
{
  const s = [
    sessao('trauma', 'Trauma', mais(HOJE, -20), 10, 8),
    sessao('trauma', 'Trauma', mais(HOJE, -6), 20, 10),
    sessao('nefro-1', 'Glomerulopatias', mais(HOJE, -1), 10, 9),
    sessao(null, 'Sepse', HOJE, 10, 5),
    { id: 'aula', subjectId: 'trauma', date: HOJE, questions: 0, correct: 0 },     // sem questão: não conta
  ];
  const e = P.estatisticasDoPlanner({ planner: {}, sessions: s, materias: MATERIAS, prova: '' }, HOJE);
  igual([e.total.q, e.total.ok, e.total.pct], [50, 32, 64], 'total de questões e de acertos');
  igual(e.porRodada.map((x) => x.q), [30, 20, 0], 'questões separadas por 1ª, 2ª e 3ª rodada em diante');
  igual([e.porArea.CI.pct, e.porArea.CL.pct, e.porArea.livre.pct], [60, 90, 50], 'acerto por grande área, com os temas livres à parte');
  igual(e.semanas.length, 8, 'oito semanas no gráfico');
  igual(e.semanas[7].q, 20, 'a semana de hoje soma o que foi feito nela');
  igual(e.meta, null, 'sem meta, não há conta de meta');

  const inicio = mais(HOJE, -9);
  const m = P.estatisticasDoPlanner({ planner: { cfg: { meta: 1000, inicio, fim: mais(inicio, 99) } }, sessions: s, materias: MATERIAS, prova: '' }, HOJE).meta;
  igual([m.feitas, m.esperado, m.divida, m.faltam, m.porDia], [40, 100, 60, 960, 11], 'com meta: o esperado até hoje, a dívida e o ritmo para fechar');
  const comProva = P.estatisticasDoPlanner({ planner: { cfg: { meta: 1000, inicio } }, sessions: s, materias: MATERIAS, prova: mais(inicio, 49) }, HOJE).meta;
  igual([comProva.fim, comProva.esperado], [mais(inicio, 49), 200], 'sem data final, a meta vai até a data da prova');
}

/* ── o que a mentora recebe ── */
{
  const v = montar({}, []);
  const t = P.plannerParaIA(v);
  igual(/PLANNER DE QUESTÕES/.test(t) && /Trauma: 1ª rodada, 10 questões sugeridas, atrasada 8 dias/.test(t), true, 'o resumo para a mentora traz a fila de hoje');
  igual(P.plannerParaIA(P.montarPlanner({ planner: {}, sessions: [], materias: [] }, HOJE)), '', 'planner vazio não ocupa o contexto');
}

console.log(passos.join('\n'));
if (erros.length) { console.error(`\n${erros.length} falha(s) no planner`); process.exit(1); }
console.log(`\nplanner de questões: ${passos.length} conferências, tudo certo`);
