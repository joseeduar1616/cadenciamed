/* Ranking do Pronto-socorro · rota /api/pronto-socorro
 *
 * Quem quer aparecer escolhe um apelido. Sem apelido a pessoa não entra no
 * ranking, e o ranking só mostra o apelido e os números do jogo: nunca nome,
 * e-mail ou foto.
 *
 * Os pontos não vêm do navegador. O servidor lê o progresso que a própria
 * pessoa já guarda em usuarios/{uid}/ativo/progresso e faz a conta do mesmo
 * jeito que o jogo (pontos() em fonte/ativo/index.html): 5 por cartão, 10 por
 * questão, até 20 por dinâmica, até 60 por atendimento e o bônus dos
 * plantões fechados. Assim o número do ranking é o mesmo da tela do jogo.
 *
 * rankingPS/{uid}    apelido, pontos, estrelas, casos e quando atualizou
 * apelidosPS/{chave} uid de quem usa o apelido, para dois não usarem o mesmo
 *
 * As duas coleções são só do servidor (regras do Firestore fechadas).
 */
import { json, corpoJson, quemPede, contaDeServico, tokenDeAcesso, BASE_FIRESTORE } from "./_comum.js";

const TOPO = 50;
const MAX_AULAS = 600;

/* "Dra. Ana_23" vira "dra-ana-23": duas grafias do mesmo apelido contam
   como o mesmo, para ninguém se passar por outra pessoa trocando a caixa
   ou um acento. */
export function chaveDoApelido(s) {
  return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/* Palavras que não entram num apelido público. A lista é curta de
   propósito: pega o óbvio, e o resto se resolve tirando o apelido. As da
   primeira lista são barradas em qualquer parte do apelido. As da segunda,
   só como palavra inteira, para "disputa" ou "computador" passarem. */
const DENTRO = ["porra", "caralho", "buceta", "piroca", "arrombad", "vagabund", "cuzao", "nazista", "hitler", "cadencia"];
const INTEIRA = ["puta", "viado", "merda", "fdp", "otario", "admin", "moderador", "suporte"];
const SEM_DISFARCE = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t" };

/* Confere o apelido. Devolve { apelido, chave } limpo ou { erro }. */
export function conferirApelido(bruto) {
  const apelido = String(bruto || "").replace(/\s+/g, " ").trim();
  if (apelido.length < 3 || apelido.length > 20) return { erro: "O apelido precisa ter de 3 a 20 letras." };
  if (!/^[\p{L}\p{N} ._-]+$/u.test(apelido)) return { erro: "Use só letras, números, espaço, ponto, hífen ou sublinhado." };
  const chave = chaveDoApelido(apelido);
  if (chave.replace(/-/g, "").length < 3) return { erro: "O apelido precisa ter pelo menos 3 letras ou números." };
  const limpa = chave.replace(/[013457]/g, (d) => SEM_DISFARCE[d]);
  const partes = limpa.split("-");
  if (DENTRO.some((p) => limpa.replace(/-/g, "").includes(p)) || INTEIRA.some((p) => partes.includes(p))) return { erro: "Escolha outro apelido." };
  return { apelido, chave };
}

/* ── o progresso, do formato do Firestore para objeto comum ─────────── */
export function deValor(v) {
  if (!v || typeof v !== "object") return null;
  if ("mapValue" in v) {
    const f = (v.mapValue || {}).fields || {};
    const o = {};
    for (const k of Object.keys(f)) o[k] = deValor(f[k]);
    return o;
  }
  if ("arrayValue" in v) return ((v.arrayValue || {}).values || []).map(deValor);
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return Number(v.doubleValue);
  if ("booleanValue" in v) return !!v.booleanValue;
  if ("stringValue" in v) return v.stringValue;
  return null;
}

const entre = (x, a, b) => Math.min(b, Math.max(a, Number(x) || 0));
const estrelasDe = (f) => (f >= 0.85 ? 3 : f >= 0.6 ? 2 : f > 0 ? 1 : 0);

/* A conta dos pontos, igual à do jogo. Os limites só cortam o que o jogo
   não produz: aula que não existe, nota acima de 100%, lista comprida. */
export function placarDe(doc) {
  const P = (doc && doc.P) || {};
  let pontos = 0, estrelas = 0, casos = 0, n = 0;
  for (const id of Object.keys(P)) {
    if (!/^(cm|cr|go|pe|pv)\d{1,3}$/.test(id) || n >= MAX_AULAS) continue;
    n += 1;
    const p = P[id] || {};
    const um = (l, max) => (Array.isArray(l) ? l.slice(0, max).filter((v) => v === 1).length : 0);
    pontos += um(p.c, 6) * 5 + um(p.q, 3) * 10;
    if (Array.isArray(p.g)) for (const v of p.g.slice(0, 4)) pontos += Math.round(entre(v, 0, 1) * 20);
    const s = entre(p.s, 0, 1);
    if (s > 0) { pontos += Math.round(s * 60); estrelas += estrelasDe(s); casos += 1; }
  }
  const M = (doc && doc.M) || {};
  pontos += Math.round(entre(M.bx, 0, 1e6));
  return { pontos, estrelas, casos };
}

/* ── banco ─────────────────────────────────────────────────────────── */
async function ler(token, caminho) {
  const r = await fetch(`${BASE_FIRESTORE}/${caminho}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) return null;
  return r.json().catch(() => null);
}
async function gravar(token, caminho, campos) {
  const r = await fetch(`${BASE_FIRESTORE}/${caminho}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ fields: campos }),
  });
  return r.ok;
}
async function apagar(token, caminho) {
  const r = await fetch(`${BASE_FIRESTORE}/${caminho}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
  return r.ok || r.status === 404;
}
const txt = (f) => (f && f.stringValue) || "";
const num = (f) => Number((f && (f.integerValue ?? f.doubleValue)) || 0);

function linhaDe(doc) {
  const f = (doc && doc.fields) || {};
  return {
    uid: String(doc.name || "").split("/").pop(),
    apelido: txt(f.apelido),
    pontos: num(f.pontos),
    estrelas: num(f.estrelas),
    casos: num(f.casos),
  };
}

async function minhaLinha(token, uid) {
  const d = await ler(token, `rankingPS/${uid}`);
  return d && d.fields ? linhaDe(d) : null;
}

async function meuPlacar(token, uid) {
  const d = await ler(token, `usuarios/${uid}/ativo/progresso`);
  const doc = d && d.fields ? deValor({ mapValue: { fields: d.fields } }) : {};
  return placarDe(doc);
}

async function gravarLinha(token, uid, apelido, placar) {
  return gravar(token, `rankingPS/${uid}`, {
    apelido: { stringValue: apelido },
    pontos: { integerValue: String(placar.pontos) },
    estrelas: { integerValue: String(placar.estrelas) },
    casos: { integerValue: String(placar.casos) },
    atualizadoEm: { integerValue: String(Date.now()) },
  });
}

async function topo(token) {
  const r = await fetch(`${BASE_FIRESTORE}:runQuery`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: "rankingPS" }],
        orderBy: [{ field: { fieldPath: "pontos" }, direction: "DESCENDING" }],
        limit: TOPO,
      },
    }),
  });
  if (!r.ok) return [];
  const j = await r.json().catch(() => []);
  return (j || []).filter((x) => x && x.document).map((x) => linhaDe(x.document));
}

/* Em que lugar está quem tem estes pontos: quantos têm mais, mais um. */
async function posicaoDe(token, pontos) {
  const r = await fetch(`${BASE_FIRESTORE}:runAggregationQuery`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      structuredAggregationQuery: {
        aggregations: [{ alias: "n", count: {} }],
        structuredQuery: {
          from: [{ collectionId: "rankingPS" }],
          where: { fieldFilter: { field: { fieldPath: "pontos" }, op: "GREATER_THAN", value: { integerValue: String(pontos) } } },
        },
      },
    }),
  });
  if (!r.ok) return 0;
  const j = await r.json().catch(() => []);
  const n = ((((j || [])[0] || {}).result || {}).aggregateFields || {}).n;
  return num(n) + 1;
}

/* O que volta para a tela: a lista sem os uid dos outros. */
async function resposta(token, eu) {
  const lista = await topo(token);
  const meu = await minhaLinha(token, eu);
  return {
    ok: true,
    ranking: lista.map((x, i) => ({ pos: i + 1, apelido: x.apelido, pontos: x.pontos, estrelas: x.estrelas, casos: x.casos, souEu: x.uid === eu })),
    eu: meu ? { apelido: meu.apelido, pontos: meu.pontos, estrelas: meu.estrelas, casos: meu.casos, pos: await posicaoDe(token, meu.pontos) } : null,
  };
}

export async function onRequest({ request, env }) {
  if (request.method !== "POST") return json({ erro: "Método não permitido." }, 405);
  if (!env.FIREBASE_API_KEY || !env.FIREBASE_SERVICE_ACCOUNT) {
    return json({ erro: "Faltam FIREBASE_API_KEY ou FIREBASE_SERVICE_ACCOUNT nas variáveis do site." }, 500);
  }
  const corpo = await corpoJson(request);
  if (!corpo) return json({ erro: "Pedido inválido." }, 400);
  const pessoa = await quemPede(corpo.token, env.FIREBASE_API_KEY);
  if (!pessoa) return json({ erro: "Entre na sua conta para usar o ranking." }, 401);
  const conta = contaDeServico(env);
  if (!conta) return json({ erro: "Conta de serviço inválida." }, 500);
  let token;
  try { token = await tokenDeAcesso(conta); } catch (e) { return json({ erro: "Não consegui autenticar no banco." }, 500); }

  const eu = pessoa.uid;
  const acao = String(corpo.acao || "ranking");

  /* Ver o ranking. De quebra atualiza os pontos de quem pede, se já tem
     apelido: é assim que o número acompanha o jogo. */
  if (acao === "ranking") {
    const meu = await minhaLinha(token, eu);
    if (meu) await gravarLinha(token, eu, meu.apelido, await meuPlacar(token, eu));
    return json(await resposta(token, eu));
  }

  /* Escolher ou trocar o apelido. */
  if (acao === "apelido") {
    const c = conferirApelido(corpo.apelido);
    if (c.erro) return json({ erro: c.erro }, 400);
    const dono = await ler(token, `apelidosPS/${c.chave}`);
    const uidDono = dono && dono.fields ? txt(dono.fields.uid) : "";
    if (uidDono && uidDono !== eu) return json({ erro: "Esse apelido já é de outra pessoa. Escolha outro." }, 409);
    const antes = await minhaLinha(token, eu);
    if (!(await gravar(token, `apelidosPS/${c.chave}`, { uid: { stringValue: eu } }))) return json({ erro: "Não consegui guardar o apelido." }, 500);
    const chaveAntes = antes ? chaveDoApelido(antes.apelido) : "";
    if (chaveAntes && chaveAntes !== c.chave) await apagar(token, `apelidosPS/${chaveAntes}`);
    if (!(await gravarLinha(token, eu, c.apelido, await meuPlacar(token, eu)))) return json({ erro: "Não consegui guardar o apelido." }, 500);
    return json(await resposta(token, eu));
  }

  /* Sair do ranking: apaga a linha e libera o apelido. */
  if (acao === "sair") {
    const antes = await minhaLinha(token, eu);
    if (antes) {
      await apagar(token, `rankingPS/${eu}`);
      await apagar(token, `apelidosPS/${chaveDoApelido(antes.apelido)}`);
    }
    return json(await resposta(token, eu));
  }

  return json({ erro: "Ação desconhecida." }, 400);
}
