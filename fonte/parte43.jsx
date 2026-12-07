/* ═════════════════════════════════════════════════════════════════
   43 · PLANNER DE QUESTÕES (rodadas de questões por tema)

   A conta que muita gente faz em planilha: cada tema estudado volta em
   rodadas de questões, e o acerto de cada rodada decide quando o tema
   volta e quantas questões vale fazer. Aqui isso roda sozinho.

   Três decisões que moldam isto.

   1. As rodadas NÃO têm banco próprio. Uma rodada é uma sessão com
      questões (data.sessions), a mesma que o Desempenho, as metas da
      semana e o ranking já leem. Lançar pelo planner é lançar uma sessão;
      lançar por qualquer outro canto do site aparece aqui. Não há número
      para digitar duas vezes nem dois lugares que possam discordar.
   2. O planner guarda só o que é dele (data.planner): os ajustes e, por
      tema, o que a sessão não sabe dizer: a data da teoria, o peso do
      tema, um adiamento, e os temas livres que ainda não têm rodada.
   3. Tudo é conta, sem IA: roda no aparelho, de graça, e dá o mesmo
      resultado nos dois aparelhos da pessoa.

   O que é puro fica entre "── o planner, sem tela" e "── a tela": o
   extrair_planner.py copia para _planner.mjs e o testar-planner.mjs
   confere.
   ═════════════════════════════════════════════════════════════════ */

/* ── o planner, sem tela ───────────────────────────────────────────── */

/* Quantas questões por rodada, conforme o quanto o tema cai em prova. */
const PESOS_PLANNER = { muito: 15, padrao: 10, pouco: 5 };
const ROTULO_PESO_PLANNER = { muito: "Cai muito", padrao: "Padrão", pouco: "Cai pouco" };
const CFG_PLANNER_PADRAO = {
  primeira: 2,          // dias entre a teoria e a 1ª rodada
  modo: "desempenho",   // "desempenho": o acerto decide o intervalo; "fixo": sempre o mesmo
  fixo: 4,              // intervalo entre rodadas no modo fixo
  alto: 30,             // acertou a meta ou mais: volta em tantos dias
  medio: 14,            // um pouco abaixo da meta
  baixo: 7,             // bem abaixo da meta
  limiar: 80,           // a meta de acerto, em %
  rodadas: 3,           // rodadas por tema
  janela: 1,            // dias em que "fazer agora" vale antes de virar atraso
  porDia: 6,            // temas por dia na lista de hoje
  meta: 0,              // meta de questões no total (0 = sem meta)
  inicio: "",           // de quando a meta conta
  fim: "",              // até quando (vazio: a data da prova, ou um ano)
};
const MAX_TEMAS_PLANNER = 600;
const MAX_SUGESTAO_PLANNER = 60;

const isoPlanner = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ""));
const maisDiasPlanner = (iso, n) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const diasEntrePlanner = (a, b) => Math.round((new Date(`${b}T12:00:00Z`) - new Date(`${a}T12:00:00Z`)) / 86400000);
const inteiroPlanner = (v, min, max, padrao) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : padrao;
};
const semAcentoPlanner = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/* A chave de um tema. Aula do cronograma: o id dela. Tema livre: o nome,
   sem acento e sem diferença de maiúscula, para "Sepse" e "sepse" serem
   o mesmo tema. É a mesma divisão que o Desempenho já faz. */
function chaveDoTemaPlanner(subjectId, topic) {
  if (subjectId) return String(subjectId);
  const t = semAcentoPlanner(topic);
  return t ? `livre:${t.slice(0, 80)}` : "";
}

function limparCfgPlanner(v) {
  const c = (v && typeof v === "object" && !Array.isArray(v)) ? v : {};
  const p = CFG_PLANNER_PADRAO;
  return {
    primeira: inteiroPlanner(c.primeira, 0, 60, p.primeira),
    modo: c.modo === "fixo" ? "fixo" : "desempenho",
    fixo: inteiroPlanner(c.fixo, 1, 120, p.fixo),
    alto: inteiroPlanner(c.alto, 1, 365, p.alto),
    medio: inteiroPlanner(c.medio, 1, 365, p.medio),
    baixo: inteiroPlanner(c.baixo, 1, 365, p.baixo),
    limiar: inteiroPlanner(c.limiar, 50, 100, p.limiar),
    rodadas: inteiroPlanner(c.rodadas, 1, 8, p.rodadas),
    janela: inteiroPlanner(c.janela, 0, 14, p.janela),
    porDia: inteiroPlanner(c.porDia, 1, 40, p.porDia),
    meta: inteiroPlanner(c.meta, 0, 200000, p.meta),
    inicio: isoPlanner(c.inicio) ? c.inicio : "",
    fim: isoPlanner(c.fim) ? c.fim : "",
  };
}

/* O que pode ser guardado na conta: campos conferidos, teto de temas. */
function limparPlanner(v) {
  const o = (v && typeof v === "object" && !Array.isArray(v)) ? v : {};
  const txt = (x, n) => String(x == null ? "" : x).replace(/\s+/g, " ").trim().slice(0, n);
  const vistos = new Set();
  const temas = [];
  for (const t of (Array.isArray(o.temas) ? o.temas : [])) {
    if (!t || typeof t !== "object") continue;
    const id = txt(t.id, 100);
    if (!id || vistos.has(id)) continue;
    vistos.add(id);
    temas.push({
      id,
      titulo: txt(t.titulo, 90),
      area: ["CL", "CI", "GO", "PE", "PR"].indexOf(t.area) >= 0 ? t.area : "",
      teoria: isoPlanner(t.teoria) ? t.teoria : "",
      peso: PESOS_PLANNER[t.peso] ? t.peso : "padrao",
      adiado: isoPlanner(t.adiado) ? t.adiado : "",
      fora: !!t.fora,
    });
    if (temas.length >= MAX_TEMAS_PLANNER) break;
  }
  return { cfg: limparCfgPlanner(o.cfg), temas };
}

/* As rodadas de cada tema, tiradas das sessões com questões. Duas
   sessões do mesmo tema no mesmo dia são uma rodada só. */
function rodadasDoPlanner(sessions) {
  const porTema = new Map();
  for (const s of (Array.isArray(sessions) ? sessions : [])) {
    const total = Math.round(Number(s && s.questions) || 0);
    if (!s || total < 1 || !isoPlanner(s.date)) continue;
    const chave = chaveDoTemaPlanner(s.subjectId, s.topic);
    if (!chave) continue;
    const acertos = Math.max(0, Math.min(total, Math.round(Number(s.correct) || 0)));
    if (!porTema.has(chave)) porTema.set(chave, { titulo: String(s.topic || ""), area: s.area || "", dias: new Map() });
    const t = porTema.get(chave);
    const d = t.dias.get(s.date) || { data: s.date, total: 0, acertos: 0 };
    d.total += total;
    d.acertos += acertos;
    t.dias.set(s.date, d);
  }
  const saida = new Map();
  for (const [chave, t] of porTema) {
    const rodadas = [...t.dias.values()].sort((a, b) => (a.data < b.data ? -1 : 1))
      .map((r) => ({ ...r, pct: Math.round((r.acertos / r.total) * 100) }));
    saida.set(chave, { titulo: t.titulo, area: t.area, rodadas });
  }
  return saida;
}

/* Em quantos dias o tema volta, conforme o acerto da rodada. */
function intervaloPlanner(cfg, pct) {
  if (cfg.modo === "fixo") return cfg.fixo;
  if (pct >= cfg.limiar) return cfg.alto;
  if (pct > cfg.limiar - 20) return cfg.medio;
  return cfg.baixo;
}

/* Quantas questões vale fazer na próxima rodada, e por quê. Parte do peso
   do tema; acerto abaixo da meta pede mais questões, e área fraca também. */
function sugestaoPlanner(cfg, peso, rodadas, pctArea) {
  const base = PESOS_PLANNER[peso] || PESOS_PLANNER.padrao;
  const ultima = rodadas.length ? rodadas[rodadas.length - 1] : null;
  let n = base;
  let motivo = "primeira rodada do tema";
  if (ultima) {
    if (ultima.pct >= cfg.limiar) { n = base; motivo = "na meta, é só manter"; }
    else if (ultima.pct > cfg.limiar - 20) { n = base * 1.2; motivo = "um pouco abaixo da meta, vale fazer mais"; }
    else { n = base * 1.5; motivo = "acerto baixo na última rodada, vale reforçar"; }
  }
  if (pctArea !== null && pctArea !== undefined && pctArea < cfg.limiar - 10) {
    n += 5;
    motivo += ", e a área está abaixo da meta";
  }
  n = Math.max(5, Math.min(MAX_SUGESTAO_PLANNER, Math.ceil(n / 5) * 5));
  return { n, motivo };
}

/* Uma linha do planner: o tema com as rodadas, a próxima data, a situação
   e a sugestão. `situacao` é uma destas:
     "agora"      a rodada venceu e ainda está na janela
     "atrasado"   passou da janela
     "aguardar"   ainda não é dia
     "concluido"  fez as rodadas previstas e a última bateu a meta
     "semData"    não há data de teoria nem rodada para contar a partir dela */
function linhaDoPlanner(tema, rodadas, cfg, hoje, pctArea) {
  const q = rodadas.reduce((a, r) => a + r.total, 0);
  const ok = rodadas.reduce((a, r) => a + r.acertos, 0);
  const ultima = rodadas.length ? rodadas[rodadas.length - 1] : null;
  const base = {
    ...tema,
    rodadas,
    q, ok,
    pct: q ? Math.round((ok / q) * 100) : null,
    numero: rodadas.length + 1,
    fezHoje: !!(ultima && ultima.data === hoje),
  };
  const sugestao = sugestaoPlanner(cfg, tema.peso, rodadas, pctArea);
  if (ultima && rodadas.length >= cfg.rodadas && ultima.pct >= cfg.limiar) {
    return { ...base, situacao: "concluido", proxima: "", atraso: 0, sugestao: 0, motivo: "" };
  }
  let proxima = "";
  if (ultima) proxima = maisDiasPlanner(ultima.data, intervaloPlanner(cfg, ultima.pct));
  else if (tema.teoria) proxima = maisDiasPlanner(tema.teoria, cfg.primeira);
  if (!proxima) return { ...base, situacao: "semData", proxima: "", atraso: 0, sugestao: sugestao.n, motivo: sugestao.motivo };
  /* Um adiamento só vale enquanto for para depois da data calculada. Quem
     lança a rodada pelo planner o apaga na hora. */
  if (tema.adiado && tema.adiado > proxima) proxima = tema.adiado;
  const passou = diasEntrePlanner(proxima, hoje);
  const situacao = passou < 0 ? "aguardar" : passou <= cfg.janela ? "agora" : "atrasado";
  return {
    ...base, situacao, proxima,
    atraso: Math.max(0, passou),
    reforco: rodadas.length >= cfg.rodadas,
    sugestao: sugestao.n, motivo: sugestao.motivo,
  };
}

/* O planner inteiro. `materias` são as aulas do cronograma
   ([{ id, title, area, aula, date }]); entram sozinhas as que já foram
   assistidas ou já têm rodada. Tema marcado como "fora" não aparece. */
function montarPlanner({ planner, sessions, materias }, hoje) {
  const p = limparPlanner(planner);
  const cfg = p.cfg;
  const rodadas = rodadasDoPlanner(sessions);
  const guardado = new Map(p.temas.map((t) => [t.id, t]));
  const porId = new Map((Array.isArray(materias) ? materias : []).map((m) => [String(m.id), m]));

  /* acerto de cada grande área, para a sugestão */
  const somaArea = {};
  const areaDe = (chave, t) => {
    const m = porId.get(chave);
    return (m && m.area) || (guardado.get(chave) && guardado.get(chave).area) || (t && t.area) || "";
  };
  for (const [chave, t] of rodadas) {
    const a = areaDe(chave, t) || "livre";
    if (!somaArea[a]) somaArea[a] = { q: 0, ok: 0 };
    for (const r of t.rodadas) { somaArea[a].q += r.total; somaArea[a].ok += r.acertos; }
  }
  const pctArea = (a) => (somaArea[a] && somaArea[a].q >= 20 ? Math.round((somaArea[a].ok / somaArea[a].q) * 100) : null);

  const chaves = new Set();
  for (const t of p.temas) chaves.add(t.id);
  for (const m of porId.values()) if (m.aula || rodadas.has(String(m.id))) chaves.add(String(m.id));
  for (const chave of rodadas.keys()) chaves.add(chave);

  const linhas = [];
  for (const chave of chaves) {
    const g = guardado.get(chave) || {};
    if (g.fora) continue;
    const m = porId.get(chave);
    const r = rodadas.get(chave);
    if (!m && !g.titulo && !r) continue;
    const livre = !m;
    const area = areaDe(chave, r);
    const tema = {
      id: chave,
      livre,
      titulo: m ? m.title : (g.titulo || (r && r.titulo) || chave.replace(/^livre:/, "")),
      area,
      teoria: g.teoria || (m && m.aula && isoPlanner(m.date) ? m.date : ""),
      peso: g.peso || "padrao",
      adiado: g.adiado || "",
    };
    linhas.push(linhaDoPlanner(tema, r ? r.rodadas : [], cfg, hoje, pctArea(area || "livre")));
  }

  /* A lista de hoje: o que venceu, o mais atrasado primeiro e, no empate,
     o de acerto mais baixo. O que já teve rodada hoje conta para a cota. */
  const ordemSit = { atrasado: 0, agora: 1, aguardar: 2, semData: 3, concluido: 4 };
  linhas.sort((a, b) => (ordemSit[a.situacao] - ordemSit[b.situacao])
    || (b.atraso - a.atraso)
    || ((a.proxima || "9") < (b.proxima || "9") ? -1 : (a.proxima || "9") > (b.proxima || "9") ? 1 : 0)
    || ((a.pct === null ? 101 : a.pct) - (b.pct === null ? 101 : b.pct))
    || a.titulo.localeCompare(b.titulo));
  const vencidos = linhas.filter((l) => l.situacao === "agora" || l.situacao === "atrasado");
  const feitosHoje = linhas.filter((l) => l.fezHoje).length;
  const cabem = Math.max(0, cfg.porDia - feitosHoje);
  const deHoje = vencidos.slice(0, cabem);

  return {
    cfg, linhas, deHoje, feitosHoje,
    naFila: vencidos.length,
    paraDepois: Math.max(0, vencidos.length - deHoje.length),
    questoesHoje: deHoje.reduce((a, l) => a + l.sugestao, 0),
    conta: {
      temas: linhas.length,
      agora: linhas.filter((l) => l.situacao === "agora").length,
      atrasado: linhas.filter((l) => l.situacao === "atrasado").length,
      aguardar: linhas.filter((l) => l.situacao === "aguardar").length,
      concluido: linhas.filter((l) => l.situacao === "concluido").length,
      semData: linhas.filter((l) => l.situacao === "semData").length,
    },
  };
}

/* Os números do planner: total, acerto por rodada, por área, por semana,
   média por dia e, se houver meta, quanto falta e quanto está devendo. */
function estatisticasDoPlanner({ planner, sessions, materias, prova }, hoje) {
  const cfg = limparPlanner(planner).cfg;
  const rodadas = rodadasDoPlanner(sessions);
  const porId = new Map((Array.isArray(materias) ? materias : []).map((m) => [String(m.id), m]));
  const soma = () => ({ q: 0, ok: 0 });
  const fechar = (x) => ({ ...x, pct: x.q ? Math.round((x.ok / x.q) * 100) : null });
  const total = soma();
  const porRodada = [soma(), soma(), soma()];
  const porArea = {};
  let primeira = "";
  for (const [chave, t] of rodadas) {
    const m = porId.get(chave);
    const area = (m && m.area) || t.area || "livre";
    if (!porArea[area]) porArea[area] = soma();
    t.rodadas.forEach((r, i) => {
      total.q += r.total; total.ok += r.acertos;
      const k = Math.min(i, 2);
      porRodada[k].q += r.total; porRodada[k].ok += r.acertos;
      porArea[area].q += r.total; porArea[area].ok += r.acertos;
      if (!primeira || r.data < primeira) primeira = r.data;
    });
  }

  /* as últimas 8 semanas, de segunda a domingo, a de hoje por último */
  const diaSem = (new Date(`${hoje}T12:00:00Z`).getUTCDay() + 6) % 7;
  const segunda = maisDiasPlanner(hoje, -diaSem);
  const semanas = [];
  for (let i = 7; i >= 0; i -= 1) semanas.push({ inicio: maisDiasPlanner(segunda, -7 * i), q: 0, ok: 0 });
  for (const t of rodadas.values()) {
    for (const r of t.rodadas) {
      const k = Math.floor(diasEntrePlanner(semanas[0].inicio, r.data) / 7);
      if (k >= 0 && k < semanas.length && r.data <= hoje) { semanas[k].q += r.total; semanas[k].ok += r.acertos; }
    }
  }

  const inicio = cfg.inicio || primeira || hoje;
  const diasCorridos = Math.max(1, diasEntrePlanner(inicio, hoje) + 1);
  let contaDaMeta = 0;
  for (const t of rodadas.values()) for (const r of t.rodadas) if (r.data >= inicio) contaDaMeta += r.total;
  let meta = null;
  if (cfg.meta > 0) {
    const fim = cfg.fim || (isoPlanner(prova) && prova > inicio ? prova : maisDiasPlanner(inicio, 364));
    const prazo = Math.max(1, diasEntrePlanner(inicio, fim) + 1);
    const corridos = Math.max(0, Math.min(prazo, diasEntrePlanner(inicio, hoje) + 1));
    const esperado = Math.round((cfg.meta * corridos) / prazo);
    const restam = Math.max(0, diasEntrePlanner(hoje, fim) + 1);
    const faltam = Math.max(0, cfg.meta - contaDaMeta);
    meta = {
      total: cfg.meta, feitas: contaDaMeta, fim,
      esperado,
      divida: Math.max(0, esperado - contaDaMeta),
      adiantado: Math.max(0, contaDaMeta - esperado),
      faltam,
      porDia: restam > 0 ? Math.ceil(faltam / restam) : faltam,
      pct: Math.min(100, Math.round((contaDaMeta / cfg.meta) * 100)),
    };
  }
  return {
    total: fechar(total),
    porRodada: porRodada.map(fechar),
    porArea: Object.fromEntries(Object.entries(porArea).map(([k, v]) => [k, fechar(v)])),
    semanas: semanas.map(fechar),
    mediaDia: Math.round((contaDaMeta / diasCorridos) * 10) / 10,
    desde: inicio,
    meta,
  };
}

/* Muda um campo do que o planner guarda de um tema (cria a linha se
   ainda não existe). */
function ajustarTemaPlanner(planner, id, mudanca) {
  const p = limparPlanner(planner);
  const i = p.temas.findIndex((t) => t.id === id);
  const atual = i >= 0 ? p.temas[i] : { id, titulo: "", area: "", teoria: "", peso: "padrao", adiado: "", fora: false };
  const novo = { ...atual, ...mudanca, id };
  const temas = i >= 0 ? p.temas.map((t, k) => (k === i ? novo : t)) : [...p.temas, novo];
  return limparPlanner({ cfg: p.cfg, temas });
}

/* O resumo que a mentora recebe, para saber o que está na fila de
   questões da pessoa sem ela precisar contar. */
function plannerParaIA(planner) {
  if (!planner || !planner.linhas || !planner.linhas.length) return "";
  const c = planner.conta;
  const linhas = [`PLANNER DE QUESTÕES, com rodadas por tema e meta de acerto de ${planner.cfg.limiar}%: ${c.temas} temas, ${c.atrasado} atrasados, ${c.agora} para agora, ${c.concluido} concluídos.`];
  for (const l of planner.deHoje.slice(0, 8)) {
    linhas.push(`- ${l.titulo}: ${l.numero}ª rodada, ${l.sugestao} questões sugeridas${l.atraso > 0 ? `, atrasada ${l.atraso} dia${l.atraso === 1 ? "" : "s"}` : ""}${l.pct !== null ? `, acerto até aqui ${l.pct}%` : ""}`);
  }
  if (planner.paraDepois > 0) linhas.push(`(mais ${planner.paraDepois} na fila, para os próximos dias)`);
  return linhas.join("\n");
}

/* ── a tela ────────────────────────────────────────────────────────── */

const SITUACAO_PLANNER = {
  atrasado: { rotulo: "Atrasado", cor: "var(--bad)" },
  agora: { rotulo: "Fazer agora", cor: "var(--ok)" },
  aguardar: { rotulo: "Aguardar", cor: "var(--dim)" },
  concluido: { rotulo: "Concluído", cor: "var(--a-CI)" },
  semData: { rotulo: "Sem data", cor: "var(--warn)" },
};
const corDoAcertoPlanner = (pct, limiar) => (pct === null || pct === undefined ? T.dim : pct >= limiar ? T.ok : pct > limiar - 20 ? T.warn : T.bad);
const dataCurtaPlanner = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "");

function PilulaPlanner({ situacao }) {
  const s = SITUACAO_PLANNER[situacao] || SITUACAO_PLANNER.aguardar;
  return (
    <span data-situacao={situacao} style={{
      display: "inline-block", fontSize: 11.5, fontWeight: 700, letterSpacing: "0.04em", textTransform: "uppercase",
      padding: "3px 9px", borderRadius: 99, color: s.cor, background: soft(s.cor, 14), border: `1px solid ${soft(s.cor, 34)}`, whiteSpace: "nowrap",
    }}>{s.rotulo}</span>
  );
}

/* O lançamento de uma rodada: quantas fez, quantas acertou. Vira uma
   sessão de questões, igual à do Desempenho. */
function LancarRodadaPlanner({ linha, today, aoLancar, aoCancelar }) {
  const [f, setF] = useState({ q: String(linha.sugestao || ""), c: "", data: today });
  const q = Number(f.q) || 0;
  const ok = Number(f.c) || 0;
  const pronto = q >= 1 && f.c !== "" && ok <= q && isoPlanner(f.data) && f.data <= today;
  return (
    <div className="mt-3" data-teste="lancar-rodada">
      <div className="grid grid-cols-3 gap-3">
        <NumBox label="Questões" value={f.q} onChange={(v) => setF((p) => ({ ...p, q: v }))} placeholder="0" />
        <NumBox label="Acertos" value={f.c} onChange={(v) => setF((p) => ({ ...p, c: v }))} placeholder="0" />
        <Field label="Dia">
          <input type="date" value={f.data} max={today} onChange={(e) => setF((p) => ({ ...p, data: e.target.value }))} style={inp} />
        </Field>
      </div>
      {ok > q ? <Mini style={{ marginTop: 8, color: T.bad, display: "block" }}>Os acertos não podem passar do total de questões.</Mini> : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <Btn size="sm" tone="primary" disabled={!pronto} onClick={() => aoLancar({ q, ok, data: f.data })}><Check size={13} /> Lançar rodada</Btn>
        <Btn size="sm" tone="quiet" onClick={aoCancelar}>cancelar</Btn>
      </div>
    </div>
  );
}

function NumeroPlanner({ rotulo, valor, cor, dica }) {
  return (
    <div className="rounded-2xl px-4 py-3" style={{ background: T.card2, minWidth: 0 }}>
      <Label>{rotulo}</Label>
      <div style={{ marginTop: 4 }}><Num size={24} weight={700} color={cor || T.ink}>{valor}</Num></div>
      {dica ? <Mini style={{ marginTop: 2, display: "block" }}>{dica}</Mini> : null}
    </div>
  );
}

function BarraPlanner({ rotulo, x, limiar }) {
  const pct = x.pct;
  return (
    <div className="flex items-center gap-3" style={{ minHeight: 30 }}>
      <span style={{ width: 96, flexShrink: 0, fontSize: 13.5, color: T.dim }}>{rotulo}</span>
      <div style={{ flex: 1, height: 8, borderRadius: 99, background: T.card3, overflow: "hidden", position: "relative" }}>
        <div style={{ width: `${pct || 0}%`, height: "100%", borderRadius: 99, background: corDoAcertoPlanner(pct, limiar), transition: "width .4s" }} />
        <span aria-hidden="true" style={{ position: "absolute", left: `${limiar}%`, top: 0, bottom: 0, width: 2, background: T.ink, opacity: 0.35 }} />
      </div>
      <span style={{ width: 92, flexShrink: 0, textAlign: "right", fontFamily: F_MONO, fontSize: 13, color: pct === null ? T.faint : T.ink }}>
        {pct === null ? "sem dados" : `${pct}% de ${x.q}`}
      </span>
    </div>
  );
}

function AjustesDoPlanner({ cfg, mudar, prova }) {
  const campo = (rotulo, chave, min, max) => (
    <NumField label={rotulo} value={cfg[chave]} min={min} max={max} onCommit={(v) => mudar({ [chave]: v })} />
  );
  return (
    <div data-teste="ajustes-planner">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {campo("Dias da teoria à 1ª rodada", "primeira", 0, 60)}
        {campo("Meta de acerto (%)", "limiar", 50, 100)}
        {campo("Rodadas por tema", "rodadas", 1, 8)}
        {campo("Temas por dia", "porDia", 1, 40)}
      </div>

      <div className="mt-5">
        <Label>Quando o tema volta</Label>
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Como o intervalo é decidido">
          {[["desempenho", "Pelo acerto da rodada"], ["fixo", "Sempre o mesmo intervalo"]].map(([id, rotulo]) => (
            <Btn key={id} size="sm" tone={cfg.modo === id ? "primary" : "outline"} aria-pressed={cfg.modo === id}
              onClick={() => mudar({ modo: id })}>{rotulo}</Btn>
          ))}
        </div>
        {cfg.modo === "desempenho" ? (
          <div className="mt-4 grid grid-cols-3 gap-4">
            {campo(`${cfg.limiar}% ou mais: volta em (dias)`, "alto", 1, 365)}
            {campo(`De ${cfg.limiar - 19}% a ${cfg.limiar - 1}%: (dias)`, "medio", 1, 365)}
            {campo(`${cfg.limiar - 20}% ou menos: (dias)`, "baixo", 1, 365)}
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-4">
            {campo("Dias entre rodadas", "fixo", 1, 120)}
          </div>
        )}
      </div>

      <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-4">
        {campo("Dias de tolerância antes do atraso", "janela", 0, 14)}
        {campo("Meta de questões no total", "meta", 0, 200000)}
        <Field label="A meta conta desde">
          <input type="date" value={cfg.inicio} onChange={(e) => mudar({ inicio: e.target.value })} style={inp} />
        </Field>
        <Field label="Até">
          <input type="date" value={cfg.fim} onChange={(e) => mudar({ fim: e.target.value })} style={inp} />
        </Field>
      </div>
      <Mini style={{ marginTop: 10, display: "block", lineHeight: 1.6 }}>
        Meta 0 desliga a conta da meta. Com o campo "Até" vazio, vale a data da sua prova{isoPlanner(prova) ? ` (${dataCurtaPlanner(prova)})` : ""}; sem prova marcada, um ano a partir do início.
      </Mini>
    </div>
  );
}

/* O aviso em Hoje: quantos temas têm rodada vencida, com o caminho para
   o planner. Só aparece quando há o que fazer. */
function PlannerEmHoje({ data, today, onAbrir }) {
  const ativo = useAtivo();
  const planner = useMemo(
    () => montarPlanner({ planner: data.planner, sessions: data.sessions, materias: ativo.lista.map((s) => subjectState(s, data.marks)) }, today),
    [data.planner, data.sessions, data.marks, ativo, today],
  );
  if (!planner.deHoje.length) return null;
  const n = planner.deHoje.length;
  return (
    <div data-teste="planner-em-hoje">
      <Card className="px-5 sm:px-6 py-5">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <H size={17} color="var(--a-CI)" icon={<ClipboardList size={15} />}>Questões de hoje</H>
          <Btn size="sm" tone="outline" onClick={onAbrir}>abrir o planner <ChevronRight size={13} /></Btn>
        </div>
        <Mini style={{ marginTop: 6, display: "block", lineHeight: 1.6 }}>
          {n} tema{n === 1 ? "" : "s"} com rodada vencida, {planner.questoesHoje} questões sugeridas: {planner.deHoje.slice(0, 3).map((l) => l.titulo).join(", ")}{n > 3 ? ` e mais ${n - 3}` : ""}.
        </Mini>
      </Card>
    </div>
  );
}

function PlannerDeQuestoes({ data, setData, today, subjects, addSession, notify }) {
  const ativo = useAtivo();
  /* A tabela tem sete colunas: abaixo desta largura cada tema vira um
     cartão, com as mesmas informações. */
  const [celular, setCelular] = useState(() => typeof window !== "undefined" && window.innerWidth < 860);
  useEffect(() => {
    const medir = () => setCelular(window.innerWidth < 860);
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, []);
  const materias = useMemo(
    () => subjects.map((s) => ({ id: s.id, title: s.title, area: s.area, aula: s.aula, date: s.date })),
    [subjects],
  );
  const planner = useMemo(
    () => montarPlanner({ planner: data.planner, sessions: data.sessions, materias }, today),
    [data.planner, data.sessions, materias, today],
  );
  const stats = useMemo(
    () => estatisticasDoPlanner({ planner: data.planner, sessions: data.sessions, materias, prova: data.profile.examDate }, today),
    [data.planner, data.sessions, materias, data.profile.examDate, today],
  );
  const cfg = planner.cfg;

  const [aberto, setAberto] = useState("");           // tema com o lançamento aberto
  const [detalhe, setDetalhe] = useState("");         // tema com os detalhes abertos, na tabela
  const [filtro, setFiltro] = useState("todos");
  const [area, setArea] = useState("todas");
  const [busca, setBusca] = useState("");
  const [verAjustes, setVerAjustes] = useState(false);
  const [novo, setNovo] = useState(null);             // formulário de tema novo
  const [extra, setExtra] = useState(0);

  const mudarCfg = (m) => setData((p) => {
    const atual = limparPlanner(p.planner);
    return { ...p, planner: limparPlanner({ ...atual, cfg: { ...atual.cfg, ...m } }) };
  });
  const ajustar = (id, m) => setData((p) => ({ ...p, planner: ajustarTemaPlanner(p.planner, id, m) }));

  const lancar = (linha, { q, ok, data: dia }) => {
    const materia = linha.livre ? null : ativo.byId[linha.id];
    addSession({
      id: uid(), date: dia,
      subjectId: materia ? materia.id : null,
      area: materia ? materia.area : (linha.area || null),
      topic: materia ? materia.title : linha.titulo,
      kind: "Questões", minutes: 0, questions: q, correct: Math.min(ok, q),
      notes: "", createdAt: Date.now(),
    });
    if (linha.adiado) ajustar(linha.id, { adiado: "" });
    setAberto("");
    const pct = Math.round((Math.min(ok, q) / q) * 100);
    const volta = intervaloPlanner(cfg, pct);
    const ultima = linha.numero >= cfg.rodadas && pct >= cfg.limiar;
    notify(ultima
      ? `${pct}% de acerto. Tema concluído: ${cfg.rodadas} rodada${cfg.rodadas === 1 ? "" : "s"} e meta batida.`
      : `${pct}% de acerto. O tema volta em ${volta} dia${volta === 1 ? "" : "s"}.`);
  };

  const criarTema = () => {
    if (!novo) return undefined;
    if (novo.subjectId) {
      ajustar(String(novo.subjectId), { fora: false, teoria: novo.teoria, peso: novo.peso });
      setNovo(null);
      return notify("Tema no planner.");
    }
    const titulo = novo.titulo.replace(/\s+/g, " ").trim();
    const id = chaveDoTemaPlanner(null, titulo);
    if (!id) return notify("Escreva o nome do tema.");
    ajustar(id, { titulo, area: novo.area, teoria: novo.teoria, peso: novo.peso, fora: false });
    setNovo(null);
    return notify("Tema no planner.");
  };

  const deHoje = useMemo(() => {
    if (!extra) return planner.deHoje;
    const vencidos = planner.linhas.filter((l) => l.situacao === "agora" || l.situacao === "atrasado");
    return vencidos.slice(0, planner.deHoje.length + extra);
  }, [planner, extra]);

  const visiveis = useMemo(() => {
    const b = semAcentoPlanner(busca);
    return planner.linhas.filter((l) => (filtro === "todos" || l.situacao === filtro || (filtro === "agora" && l.situacao === "atrasado"))
      && (area === "todas" || (l.area || "livre") === area)
      && (!b || semAcentoPlanner(l.titulo).indexOf(b) >= 0));
  }, [planner.linhas, filtro, area, busca]);

  const colunas = Math.min(cfg.rodadas, 4);
  const maiorSemana = Math.max(1, ...stats.semanas.map((s) => s.q));
  const vazio = planner.linhas.length === 0;

  const linhaDeHoje = (l) => {
    const lancando = aberto === `hoje:${l.id}`;
    return (
      <div key={l.id} className="rounded-2xl px-4 py-3" data-planner-hoje={l.id}
        style={{ background: T.card2, border: `1px solid ${lancando ? soft("var(--a-CI)", 40) : "transparent"}` }}>
        <div className="flex items-center gap-3 flex-wrap">
          <span style={{ width: 3, alignSelf: "stretch", minHeight: 34, borderRadius: 3, background: aColor(l.area), flexShrink: 0 }} />
          <div className="flex-1" style={{ minWidth: 180 }}>
            <div style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.35 }}>{l.titulo}</div>
            <Mini style={{ marginTop: 2, display: "block", lineHeight: 1.5 }}>
              {l.numero}ª rodada{l.reforco ? " (reforço)" : ""} · {l.sugestao} questões · {l.motivo}
              {l.atraso > 0 ? ` · venceu há ${l.atraso} dia${l.atraso === 1 ? "" : "s"}` : ""}
            </Mini>
          </div>
          <PilulaPlanner situacao={l.situacao} />
          {!lancando ? (
            <div className="flex items-center gap-2">
              <Btn size="sm" tone="primary" onClick={() => setAberto(`hoje:${l.id}`)}><Check size={13} /> Fiz</Btn>
              <Btn size="sm" tone="quiet" title="Deixar este tema para amanhã"
                onClick={() => { ajustar(l.id, { adiado: maisDiasPlanner(today, 1) }); notify("Tema adiado para amanhã."); }}>amanhã</Btn>
            </div>
          ) : null}
        </div>
        {lancando ? <LancarRodadaPlanner linha={l} today={today} aoLancar={(r) => lancar(l, r)} aoCancelar={() => setAberto("")} /> : null}
      </div>
    );
  };

  const detalheDoTema = (l) => (
    <div className="mt-3 rounded-2xl px-4 py-4" style={{ background: T.card3 }} data-teste="detalhe-tema">
      {l.rodadas.length ? (
        <div className="flex flex-col gap-1.5">
          {l.rodadas.map((r, i) => (
            <div key={r.data} className="flex items-center justify-between gap-3" style={{ fontSize: 13.5 }}>
              <span style={{ color: T.dim }}>{i + 1}ª rodada · {dataCurtaPlanner(r.data)}</span>
              <span style={{ fontFamily: F_MONO, color: corDoAcertoPlanner(r.pct, cfg.limiar) }}>{r.acertos}/{r.total} · {r.pct}%</span>
            </div>
          ))}
        </div>
      ) : <Mini>Nenhuma rodada lançada ainda.</Mini>}

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Field label="Data da teoria">
          <input type="date" value={l.teoria} max={today} onChange={(e) => ajustar(l.id, { teoria: e.target.value })} style={inp} />
        </Field>
        <Field label="Quanto cai em prova">
          <select value={l.peso} onChange={(e) => ajustar(l.id, { peso: e.target.value })} style={inp}>
            {Object.keys(PESOS_PLANNER).map((k) => <option key={k} value={k}>{ROTULO_PESO_PLANNER[k]} ({PESOS_PLANNER[k]} questões)</option>)}
          </select>
        </Field>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {l.situacao !== "concluido" ? (
          <Btn size="sm" tone="primary" onClick={() => setAberto(`tema:${l.id}`)}><Plus size={13} /> Lançar rodada</Btn>
        ) : null}
        {l.proxima && l.situacao !== "concluido" ? (
          <Btn size="sm" tone="outline" onClick={() => { ajustar(l.id, { adiado: maisDiasPlanner(l.proxima > today ? l.proxima : today, 7) }); notify("Tema adiado em 7 dias."); }}>adiar 7 dias</Btn>
        ) : null}
        {l.adiado && l.adiado === l.proxima ? (
          <Btn size="sm" tone="quiet" onClick={() => ajustar(l.id, { adiado: "" })}>tirar o adiamento</Btn>
        ) : null}
        <Btn size="sm" tone="quiet" title="As rodadas já lançadas continuam no Desempenho"
          onClick={() => { ajustar(l.id, { fora: true }); setDetalhe(""); notify("Tema tirado do planner."); }}>tirar do planner</Btn>
      </div>
      {aberto === `tema:${l.id}` ? <LancarRodadaPlanner linha={l} today={today} aoLancar={(r) => lancar(l, r)} aoCancelar={() => setAberto("")} /> : null}
    </div>
  );

  const celulaRodada = (l, i) => {
    const r = l.rodadas[i];
    if (r) return <span style={{ fontFamily: F_MONO, fontSize: 13, color: corDoAcertoPlanner(r.pct, cfg.limiar) }}>{r.pct}%<span style={{ color: T.faint }}> · {r.total}</span></span>;
    if (i === l.rodadas.length && l.proxima) return <span style={{ fontFamily: F_MONO, fontSize: 12.5, color: T.dim }}>{dataCurtaPlanner(l.proxima)}</span>;
    return <span style={{ color: T.ghost }}>·</span>;
  };

  return (
    <div className="flex flex-col gap-6" data-teste="planner">
      {/* ── o dia ── */}
      <Card className="px-5 sm:px-6 py-6" brilho="var(--a-CI)">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <H color="var(--a-CI)" icon={<ClipboardList size={16} />}>Questões de hoje</H>
          <div className="flex items-center gap-2 flex-wrap">
            <Btn size="sm" tone="outline" onClick={() => setNovo({ subjectId: null, titulo: "", area: "", teoria: today, peso: "padrao" })}><Plus size={13} /> Tema</Btn>
            <Btn size="sm" tone="quiet" aria-expanded={verAjustes} onClick={() => setVerAjustes((v) => !v)}><Settings2 size={13} /> Ajustes</Btn>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <NumeroPlanner rotulo="Para hoje" valor={deHoje.length} cor={deHoje.length ? "var(--a-CI)" : T.ok}
            dica={deHoje.length ? `${deHoje.reduce((a, l) => a + l.sugestao, 0)} questões sugeridas` : "nada vencido"} />
          <NumeroPlanner rotulo="Atrasados" valor={planner.conta.atrasado} cor={planner.conta.atrasado ? T.bad : T.ink}
            dica={planner.paraDepois > 0 ? `${planner.paraDepois} ficam para depois` : "na fila inteira"} />
          <NumeroPlanner rotulo="Acerto geral" valor={stats.total.pct === null ? "..." : `${stats.total.pct}%`}
            cor={corDoAcertoPlanner(stats.total.pct, cfg.limiar)} dica={`meta ${cfg.limiar}%`} />
          <NumeroPlanner rotulo="Questões feitas" valor={stats.total.q}
            dica={stats.total.q ? `${String(stats.mediaDia).replace(".", ",")} por dia` : "nenhuma ainda"} />
        </div>

        {novo ? (
          <div className="mt-5 rounded-2xl px-4 py-4" style={{ background: T.card2 }} data-teste="novo-tema">
            <Label>Tema novo no planner</Label>
            <div className="mt-3 flex flex-col gap-3">
              <Field label="Aula do cronograma">
                <SubjectPicker value={novo.subjectId} onChange={(v) => setNovo((p) => ({ ...p, subjectId: v }))} />
              </Field>
              {!novo.subjectId ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field label="Ou um tema seu">
                    <TextInput value={novo.titulo} placeholder="Ex.: Sepse" onChange={(e) => setNovo((p) => ({ ...p, titulo: e.target.value }))} />
                  </Field>
                  <Field label="Grande área">
                    <select value={novo.area} onChange={(e) => setNovo((p) => ({ ...p, area: e.target.value }))} style={inp}>
                      <option value="">Sem área</option>
                      {AREA_IDS.map((a) => <option key={a} value={a}>{AREAS[a]}</option>)}
                    </select>
                  </Field>
                </div>
              ) : null}
              <div className="grid grid-cols-2 gap-3">
                <Field label="Data da teoria">
                  <input type="date" value={novo.teoria} max={today} onChange={(e) => setNovo((p) => ({ ...p, teoria: e.target.value }))} style={inp} />
                </Field>
                <Field label="Quanto cai em prova">
                  <select value={novo.peso} onChange={(e) => setNovo((p) => ({ ...p, peso: e.target.value }))} style={inp}>
                    {Object.keys(PESOS_PLANNER).map((k) => <option key={k} value={k}>{ROTULO_PESO_PLANNER[k]} ({PESOS_PLANNER[k]} questões)</option>)}
                  </select>
                </Field>
              </div>
              <div className="flex flex-wrap gap-2">
                <Btn size="sm" tone="primary" onClick={criarTema}><Check size={13} /> Pôr no planner</Btn>
                <Btn size="sm" tone="quiet" onClick={() => setNovo(null)}>cancelar</Btn>
              </div>
            </div>
          </div>
        ) : null}

        {verAjustes ? (
          <div className="mt-5 rounded-2xl px-4 py-4" style={{ background: T.card2 }}>
            <AjustesDoPlanner cfg={cfg} mudar={mudarCfg} prova={data.profile.examDate} />
          </div>
        ) : null}

        {vazio ? (
          <Texto style={{ marginTop: 18 }}>
            O planner começa sozinho: cada aula que você marca como assistida entra aqui e ganha a
            primeira rodada de questões {cfg.primeira} dia{cfg.primeira === 1 ? "" : "s"} depois. O acerto de cada
            rodada decide quando o tema volta. Para um tema fora do cronograma, use o botão Tema.
          </Texto>
        ) : null}

        {deHoje.length ? (
          <div className="mt-5 flex flex-col gap-2.5">{deHoje.map(linhaDeHoje)}</div>
        ) : !vazio ? (
          <div className="mt-5 rounded-2xl px-4 py-3" style={{ background: soft("var(--ok)", 12), border: `1px solid ${soft("var(--ok)", 30)}` }}>
            <Texto style={{ margin: 0, color: T.ink }}>
              {planner.feitosHoje > 0 && planner.naFila > 0
                ? `Cota de hoje cumprida: ${planner.feitosHoje} tema${planner.feitosHoje === 1 ? "" : "s"}. O resto da fila fica para os próximos dias.`
                : "Nenhuma rodada vencida hoje. A tabela abaixo mostra quando cada tema volta."}
            </Texto>
          </div>
        ) : null}
        {planner.naFila > deHoje.length ? (
          <div className="mt-3 flex items-center gap-3 flex-wrap">
            <Mini style={{ flex: "1 1 180px", lineHeight: 1.6 }}>
              Mais {planner.naFila - deHoje.length} tema{planner.naFila - deHoje.length === 1 ? "" : "s"} na fila.
              Com {cfg.porDia} por dia, ela zera em {Math.ceil(planner.naFila / cfg.porDia)} dia{Math.ceil(planner.naFila / cfg.porDia) === 1 ? "" : "s"}.
            </Mini>
            <Btn size="sm" tone="outline" onClick={() => setExtra((x) => x + 3)}>adiantar mais 3</Btn>
          </div>
        ) : null}
      </Card>

      {/* ── a tabela de temas ── */}
      {!vazio ? (
        <Card className="px-5 sm:px-6 py-6">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <H icon={<ListChecks size={16} />}>Temas e rodadas</H>
            <Mini>{planner.conta.temas} tema{planner.conta.temas === 1 ? "" : "s"} · {planner.conta.concluido} concluído{planner.conta.concluido === 1 ? "" : "s"}</Mini>
          </div>
          <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Filtrar por situação">
            {[["todos", "Todos"], ["agora", "Para fazer"], ["aguardar", "Aguardando"], ["concluido", "Concluídos"]].map(([id, rotulo]) => (
              <Btn key={id} size="sm" tone={filtro === id ? "primary" : "outline"} aria-pressed={filtro === id} onClick={() => setFiltro(id)}>{rotulo}</Btn>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <TextInput value={busca} placeholder="Buscar tema" aria-label="Buscar tema" onChange={(e) => setBusca(e.target.value)} />
            <select value={area} aria-label="Filtrar por área" onChange={(e) => setArea(e.target.value)} style={inp}>
              <option value="todas">Todas as áreas</option>
              {AREA_IDS.map((a) => <option key={a} value={a}>{AREAS[a]}</option>)}
              <option value="livre">Sem área</option>
            </select>
          </div>

          {!celular ? (
            <div className="mt-4" role="table" aria-label="Temas e rodadas" data-teste="tabela-planner">
              <div role="row" className="flex items-center gap-3 px-3" style={{ minHeight: 30 }}>
                <span role="columnheader" style={{ flex: "1 1 0", minWidth: 0 }}><Label>Tema</Label></span>
                <span role="columnheader" style={{ width: 52, textAlign: "center" }}><Label>Teoria</Label></span>
                {Array.from({ length: colunas }, (_, i) => (
                  <span key={i} role="columnheader" style={{ width: 74, textAlign: "center" }}><Label>{i + 1}ª</Label></span>
                ))}
                <span role="columnheader" style={{ width: 54, textAlign: "center" }}><Label>Geral</Label></span>
                <span role="columnheader" style={{ width: 112, textAlign: "right" }}><Label>Situação</Label></span>
              </div>
              <div className="flex flex-col gap-1.5">
                {visiveis.map((l) => (
                  <div key={l.id} role="row" data-planner-linha={l.id} className="rounded-2xl px-3 py-2.5" style={{ background: T.card2 }}>
                    <button type="button" onClick={() => setDetalhe(detalhe === l.id ? "" : l.id)} aria-expanded={detalhe === l.id}
                      className="flex items-center gap-3"
                      style={{ width: "100%", background: "none", border: "none", padding: 0, color: T.ink, cursor: "pointer", textAlign: "left", minHeight: 36, font: "inherit" }}>
                      <span role="cell" className="flex items-center gap-2.5" style={{ flex: "1 1 0", minWidth: 0 }}>
                        <span style={{ width: 3, height: 26, borderRadius: 3, background: aColor(l.area), flexShrink: 0 }} />
                        <span style={{ fontSize: 14.5, fontWeight: 600, lineHeight: 1.3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{l.titulo}</span>
                      </span>
                      <span role="cell" style={{ width: 52, textAlign: "center", fontFamily: F_MONO, fontSize: 12.5, color: T.dim }}>{dataCurtaPlanner(l.teoria) || "·"}</span>
                      {Array.from({ length: colunas }, (_, i) => (
                        <span key={i} role="cell" style={{ width: 74, textAlign: "center" }}>{celulaRodada(l, i)}</span>
                      ))}
                      <span role="cell" style={{ width: 54, textAlign: "center", fontFamily: F_MONO, fontSize: 13.5, fontWeight: 700, color: corDoAcertoPlanner(l.pct, cfg.limiar) }}>
                        {l.pct === null ? "·" : `${l.pct}%`}
                      </span>
                      <span role="cell" style={{ width: 112, textAlign: "right" }}><PilulaPlanner situacao={l.situacao} /></span>
                    </button>
                    {detalhe === l.id ? detalheDoTema(l) : null}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="mt-4 flex flex-col gap-2" data-teste="tabela-planner">
              {visiveis.map((l) => (
                <div key={l.id} data-planner-linha={l.id} className="rounded-2xl px-4 py-3" style={{ background: T.card2 }}>
                  <button type="button" onClick={() => setDetalhe(detalhe === l.id ? "" : l.id)} aria-expanded={detalhe === l.id}
                    style={{ width: "100%", background: "none", border: "none", padding: 0, color: T.ink, cursor: "pointer", textAlign: "left", font: "inherit", minHeight: 44 }}>
                    <span className="flex items-start justify-between gap-3">
                      <span className="flex items-start gap-2.5" style={{ minWidth: 0 }}>
                        <span style={{ width: 3, minHeight: 34, alignSelf: "stretch", borderRadius: 3, background: aColor(l.area), flexShrink: 0 }} />
                        <span style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.35 }}>{l.titulo}</span>
                      </span>
                      <PilulaPlanner situacao={l.situacao} />
                    </span>
                    <span className="flex items-center gap-3 flex-wrap" style={{ marginTop: 8, paddingLeft: 13, fontFamily: F_MONO, fontSize: 12.5, color: T.dim }}>
                      {l.rodadas.map((r, i) => (
                        <span key={r.data} style={{ color: corDoAcertoPlanner(r.pct, cfg.limiar) }}>{i + 1}ª {r.pct}%</span>
                      ))}
                      {l.proxima && l.situacao !== "concluido" ? <span>próxima {dataCurtaPlanner(l.proxima)}</span> : null}
                      {l.situacao === "semData" ? <span>falta a data da teoria</span> : null}
                    </span>
                  </button>
                  {detalhe === l.id ? detalheDoTema(l) : null}
                </div>
              ))}
            </div>
          )}
          {!visiveis.length ? <Mini style={{ marginTop: 14, display: "block" }}>Nenhum tema com esse filtro.</Mini> : null}
        </Card>
      ) : null}

      {/* ── os números ── */}
      {stats.total.q > 0 ? (
        <Card className="px-5 sm:px-6 py-6" brilho="var(--a-PE)">
          <H color="var(--a-PE)" icon={<BarChart3 size={16} />}>Estatísticas</H>

          {stats.meta ? (
            <div className="mt-4 rounded-2xl px-4 py-4" style={{ background: T.card2 }} data-teste="meta-planner">
              <div className="flex items-baseline justify-between gap-3 flex-wrap">
                <Label>Meta de questões</Label>
                <span style={{ fontFamily: F_MONO, fontSize: 13.5 }}>{stats.meta.feitas} de {stats.meta.total}</span>
              </div>
              <div style={{ height: 8, borderRadius: 99, background: T.card3, marginTop: 8, overflow: "hidden" }}>
                <div style={{ width: `${stats.meta.pct}%`, height: "100%", borderRadius: 99, background: "var(--a-PE)", transition: "width .4s" }} />
              </div>
              <Mini style={{ marginTop: 8, display: "block", lineHeight: 1.6 }}>
                {stats.meta.divida > 0
                  ? `Você está devendo ${stats.meta.divida} questões para o ritmo da meta.`
                  : `Você está ${stats.meta.adiantado} questões à frente do ritmo da meta.`}
                {" "}Para fechar até {dataCurtaPlanner(stats.meta.fim)}, são {stats.meta.porDia} por dia daqui em diante.
              </Mini>
            </div>
          ) : null}

          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <Label>Acerto por rodada</Label>
              <div className="mt-2 flex flex-col gap-1">
                {stats.porRodada.map((x, i) => <BarraPlanner key={i} rotulo={i < 2 ? `${i + 1}ª rodada` : "3ª em diante"} x={x} limiar={cfg.limiar} />)}
              </div>
            </div>
            <div>
              <Label>Acerto por área</Label>
              <div className="mt-2 flex flex-col gap-1">
                {AREA_IDS.concat(["livre"]).filter((a) => stats.porArea[a]).map((a) => (
                  <BarraPlanner key={a} rotulo={a === "livre" ? "Sem área" : AREAS[a]} x={stats.porArea[a]} limiar={cfg.limiar} />
                ))}
              </div>
            </div>
          </div>

          <div className="mt-6">
            <Label>Questões por semana</Label>
            <div className="mt-3 flex items-end gap-2" style={{ height: 120 }} role="img"
              aria-label={`Questões nas últimas 8 semanas: ${stats.semanas.map((s) => s.q).join(", ")}`}>
              {stats.semanas.map((s) => (
                <div key={s.inicio} className="flex flex-col items-center justify-end" style={{ flex: 1, height: "100%", minWidth: 0 }}>
                  <span style={{ fontFamily: F_MONO, fontSize: 11, color: T.dim, marginBottom: 4 }}>{s.q || ""}</span>
                  <div title={`${s.q} questões${s.pct === null ? "" : `, ${s.pct}% de acerto`}`}
                    style={{ width: "100%", maxWidth: 46, height: `${Math.max(3, Math.round((s.q / maiorSemana) * 86))}px`, borderRadius: 8, background: s.q ? corDoAcertoPlanner(s.pct, cfg.limiar) : T.card3 }} />
                  <span style={{ fontFamily: F_MONO, fontSize: 10.5, color: T.faint, marginTop: 5 }}>{dataCurtaPlanner(s.inicio)}</span>
                </div>
              ))}
            </div>
            <Mini style={{ marginTop: 8, display: "block" }}>A cor de cada semana é o acerto dela: verde na meta, amarelo perto, vermelho longe.</Mini>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
