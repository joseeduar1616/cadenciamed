/* Testa o ranking do Pronto-socorro (worker/api/pronto-socorro.js) sem tocar
 * no Firebase de verdade: a identidade e o Firestore respondem daqui, com um
 * banco em memória.
 *
 *   node testar-pronto-socorro.mjs
 */
const passos = [];
const erros = [];
const confere = (cond, m, mErro) => { if (cond) passos.push('ok   ' + m); else { passos.push('FALHA ' + (mErro || m)); erros.push(mErro || m); } };

const { generateKeyPairSync } = await import('node:crypto');
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const CONTA = { client_email: 'teste@exemplo.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) };

/* ── banco de mentira: caminho do documento -> fields ─────────────────── */
const BANCO = {};
const PESSOAS = { 'tok-ana': 'uid-ana', 'tok-bia': 'uid-bia' };
const json = (c, status = 200) => new Response(JSON.stringify(c), { status, headers: { 'Content-Type': 'application/json' } });
const caminhoDe = (u) => decodeURIComponent(u.split('/documents/')[1] || '');
const numero = (f) => Number(f.integerValue ?? f.doubleValue ?? 0);

globalThis.fetch = async (url, op = {}) => {
  const u = String(url);
  if (u.includes('identitytoolkit.googleapis.com')) {
    const uid = PESSOAS[JSON.parse(op.body).idToken];
    return uid ? json({ users: [{ localId: uid, email: uid + '@x.com' }] }) : json({ error: {} }, 400);
  }
  if (u.includes('oauth2.googleapis.com/token')) return json({ access_token: 'token-falso' });
  if (u.endsWith(':runQuery')) {
    const q = JSON.parse(op.body).structuredQuery;
    const col = q.from[0].collectionId;
    const docs = Object.entries(BANCO).filter(([k]) => k.startsWith(col + '/') && k.split('/').length === 2)
      .sort((a, b) => numero(b[1].pontos) - numero(a[1].pontos)).slice(0, q.limit || 999)
      .map(([k, f]) => ({ document: { name: 'projects/p/databases/(default)/documents/' + k, fields: f } }));
    return json(docs.length ? docs : [{ readTime: 'agora' }]);
  }
  if (u.endsWith(':runAggregationQuery')) {
    const q = JSON.parse(op.body).structuredAggregationQuery.structuredQuery;
    const lim = Number(q.where.fieldFilter.value.integerValue);
    const n = Object.entries(BANCO).filter(([k, f]) => k.startsWith('rankingPS/') && numero(f.pontos) > lim).length;
    return json([{ result: { aggregateFields: { n: { integerValue: String(n) } } } }]);
  }
  const c = caminhoDe(u);
  const metodo = op.method || 'GET';
  if (metodo === 'GET') return BANCO[c] ? json({ name: 'projects/p/databases/(default)/documents/' + c, fields: BANCO[c] }) : json({ error: {} }, 404);
  if (metodo === 'PATCH') { BANCO[c] = JSON.parse(op.body).fields; return json({}); }
  if (metodo === 'DELETE') { delete BANCO[c]; return json({}); }
  return json({}, 400);
};

const { onRequest, conferirApelido, placarDe } = await import('../worker/api/pronto-socorro.js');
const env = { FIREBASE_API_KEY: 'k', FIREBASE_SERVICE_ACCOUNT: JSON.stringify(CONTA) };
const pedir = async (corpo) => {
  const r = await onRequest({ request: new Request('https://x/api/pronto-socorro', { method: 'POST', body: JSON.stringify(corpo) }), env });
  return { status: r.status, j: await r.json() };
};

/* progresso no formato que o Firestore devolve */
const v = (x) => (Array.isArray(x) ? { arrayValue: { values: x.map(v) } }
  : typeof x === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(x).map(([k, y]) => [k, v(y)])) } }
    : typeof x === 'string' ? { stringValue: x } : Number.isInteger(x) ? { integerValue: String(x) } : { doubleValue: x });
const progresso = (uid, d) => { BANCO[`usuarios/${uid}/ativo/progresso`] = v(d).mapValue.fields; };

/* ── a conta dos pontos é a do jogo ───────────────────────────────────── */
confere(placarDe({ P: { cm01: { c: [1, 1, 1, 1, 1, 1], q: [1, 1, 0], g: [1], s: 0.9 } }, M: { bx: 50 } }).pontos === 174,
  'a conta dos pontos é a mesma do jogo (30 + 20 + 20 + 54 + 50)');
const torto = placarDe({ P: { cm01: { c: [1, 1, 1, 1, 1, 1, 1, 1, 1], q: [1, 1, 1, 1], g: [9, 9, 9, 9, 9], s: 7 }, xx99: { s: 1 }, inventada: { c: [1] } } });
confere(torto.pontos === 30 + 30 + 80 + 60 && torto.casos === 1, 'número fora do que o jogo produz não infla o placar (' + torto.pontos + ')');

/* ── o apelido ────────────────────────────────────────────────────────── */
for (const ruim of ['ab', 'nome@email.com', 'um apelido comprido demais aqui', 'P0rra', 'Admin', '...']) {
  confere(!!conferirApelido(ruim).erro, `apelido recusado: "${ruim}"`);
}
confere(conferirApelido('  Dra.  Ana ').apelido === 'Dra. Ana', 'apelido aceito e limpo de espaços');
for (const bom of ['Disputa 2027', 'Computador', 'Plantonista_7']) confere(!conferirApelido(bom).erro, `apelido aceito: "${bom}"`);

/* ── a rota ───────────────────────────────────────────────────────────── */
let r = await pedir({ acao: 'ranking' });
confere(r.status === 401, 'sem login, a rota recusa');

progresso('uid-ana', { v: 1, P: { cm01: { c: [1, 1, 1, 1, 1, 1], q: [1, 1, 0], g: [1], s: 0.9 } }, M: { bx: 50 } });
progresso('uid-bia', { v: 1, P: { cm02: { c: [1, 0, 0, 0, 0, 0], q: [0, 0, 0], g: [0], s: 0.5 } } });

r = await pedir({ token: 'tok-ana', acao: 'ranking' });
confere(r.j.ok && r.j.eu === null && r.j.ranking.length === 0, 'sem apelido, a pessoa não aparece no ranking');

r = await pedir({ token: 'tok-ana', acao: 'apelido', apelido: 'nome@email.com' });
confere(r.status === 400 && /letras/.test(r.j.erro), 'apelido com @ é recusado com recado');

r = await pedir({ token: 'tok-ana', acao: 'apelido', apelido: 'Dra. Ana' });
confere(r.j.eu && r.j.eu.apelido === 'Dra. Ana' && r.j.eu.pontos === 174 && r.j.eu.pos === 1, 'com apelido, entra no ranking com os pontos lidos do progresso');

r = await pedir({ token: 'tok-bia', acao: 'apelido', apelido: 'dra ana' });
confere(r.status === 409, 'o mesmo apelido com outra grafia não pode ser usado por outra pessoa');

r = await pedir({ token: 'tok-bia', acao: 'apelido', apelido: 'Bia' });
confere(r.j.ranking.map((x) => x.apelido).join(',') === 'Dra. Ana,Bia' && r.j.eu.pos === 2 && r.j.ranking[1].souEu && !r.j.ranking[0].souEu,
  'o ranking ordena pelos pontos e marca a própria linha');
confere(!JSON.stringify(r.j).includes('uid-ana') && !JSON.stringify(r.j).includes('@x.com'), 'a resposta não leva o uid nem o e-mail de ninguém');

progresso('uid-bia', { v: 1, P: { cm02: { c: [1, 1, 1, 1, 1, 1], q: [1, 1, 1], g: [1], s: 1 }, cm03: { c: [1, 1, 1, 1, 1, 1], q: [1, 1, 1], g: [1], s: 1 } }, M: { bx: 100 } });
r = await pedir({ token: 'tok-bia', acao: 'ranking' });
confere(r.j.eu.pos === 1 && r.j.ranking[0].apelido === 'Bia', 'ao abrir o ranking, os pontos de quem pede são atualizados');

r = await pedir({ token: 'tok-ana', acao: 'apelido', apelido: 'Plantonista' });
confere(r.j.eu.apelido === 'Plantonista' && r.j.ranking.length === 2, 'trocar o apelido não duplica a linha');
r = await pedir({ token: 'tok-bia', acao: 'apelido', apelido: 'Dra Ana' });
confere(r.status === 200 && r.j.eu.apelido === 'Dra Ana', 'o apelido antigo fica livre depois da troca');

r = await pedir({ token: 'tok-ana', acao: 'sair' });
confere(r.j.eu === null && r.j.ranking.length === 1 && !BANCO['apelidosPS/plantonista'], 'sair do ranking apaga a linha e libera o apelido');

for (const p of passos) console.log(p);
console.log(`\nranking do Pronto-socorro: ${passos.length} conferências, ${erros.length ? erros.length + ' falhas' : 'tudo certo'}`);
process.exit(erros.length ? 1 : 0);
