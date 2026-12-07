/* ═════════════════════════════════════════════════════════════════
   44 · PAINEL DE DESEMPENHO

   O topo da aba Desempenho, em formato de painel: quatro números grandes
   com a variação dos últimos 7 dias, as semanas em gráfico, o radar das
   grandes áreas, um cartão por área e o histórico de provas e simulados.

   Nada aqui tem banco próprio, com uma exceção pequena. Questões, acertos
   e tempo saem das sessões (data.sessions). As provas e simulados moram em
   data.provas, a mesma lista de "provas resolvidas" das Metas: cada item
   ganhou campos opcionais (ano, questões, acertos, tempo de prova e de
   correção). Item antigo, só com o nome, continua valendo e aparece sem
   nota.

   O que é puro fica entre "── o painel, sem tela" e "── a tela": o
   extrair_painel.py copia para _painel.mjs e o testar-painel.mjs confere.
   ═════════════════════════════════════════════════════════════════ */

/* ── o painel, sem tela ────────────────────────────────────────────── */

const isoPainel = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ""));
const maisDiasPainel = (iso, n) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const diasEntrePainel = (a, b) => Math.round((new Date(`${b}T12:00:00Z`) - new Date(`${a}T12:00:00Z`)) / 86400000);
const pctPainel = (ok, q) => (q > 0 ? Math.round((ok / q) * 1000) / 10 : null);

/* Uma prova ou simulado, com os campos conferidos. Devolve null quando
   não há nem nome. */
function limparProvaDoPainel(v) {
  if (!v || typeof v !== "object") return null;
  const nome = String(v.text == null ? "" : v.text).replace(/\s+/g, " ").trim().slice(0, 90);
  if (!nome) return null;
  const inteiro = (x, max) => Math.max(0, Math.min(max, Math.round(Number(x) || 0)));
  const q = inteiro(v.q, 1000);
  const ano = inteiro(v.ano, 2100);
  return {
    id: String(v.id || ""),
    text: nome,
    date: isoPainel(v.date) ? v.date : "",
    ano: ano >= 1990 ? ano : 0,
    q,
    ok: Math.min(q, inteiro(v.ok, 1000)),
    minProva: inteiro(v.minProva, 1440),
    minCorrecao: inteiro(v.minCorrecao, 1440),
  };
}

/* Os números do painel. "7 dias" são os últimos sete, contando hoje; a
   comparação é com os sete anteriores. */
function painelDeDesempenho({ sessions, provas }, hoje) {
  const lista = Array.isArray(sessions) ? sessions.filter((s) => s && isoPainel(s.date) && s.date <= hoje) : [];
  const ini7 = maisDiasPainel(hoje, -6);
  const ini14 = maisDiasPainel(hoje, -13);
  const zero = () => ({ q: 0, ok: 0, min: 0 });
  const total = zero();
  const sem = zero();
  const ant = zero();
  const areas = {};
  /* doze semanas, de segunda a domingo, a de hoje por último */
  const diaSem = (new Date(`${hoje}T12:00:00Z`).getUTCDay() + 6) % 7;
  const segunda = maisDiasPainel(hoje, -diaSem);
  const semanas = [];
  for (let i = 11; i >= 0; i -= 1) semanas.push({ inicio: maisDiasPainel(segunda, -7 * i), ...zero() });

  for (const s of lista) {
    const q = Math.max(0, Math.round(Number(s.questions) || 0));
    const ok = Math.max(0, Math.min(q, Math.round(Number(s.correct) || 0)));
    const min = Math.max(0, Math.round(Number(s.minutes) || 0));
    total.q += q; total.ok += ok; total.min += min;
    const alvo = s.date >= ini7 ? sem : s.date >= ini14 ? ant : null;
    if (alvo) { alvo.q += q; alvo.ok += ok; alvo.min += min; }
    if (q > 0) {
      const a = s.area || "livre";
      if (!areas[a]) areas[a] = { q: 0, ok: 0 };
      areas[a].q += q; areas[a].ok += ok;
    }
    const k = Math.floor(diasEntrePainel(semanas[0].inicio, s.date) / 7);
    if (k >= 0 && k < semanas.length) { semanas[k].q += q; semanas[k].ok += ok; semanas[k].min += min; }
  }

  /* variação em %, ou null quando não há com o que comparar */
  const variou = (agora, antes) => (antes > 0 ? Math.round(((agora - antes) / antes) * 100) : null);
  const pSem = pctPainel(sem.ok, sem.q);
  const pAnt = pctPainel(ant.ok, ant.q);

  const historico = (Array.isArray(provas) ? provas : []).map(limparProvaDoPainel).filter(Boolean)
    .map((p) => ({ ...p, pct: pctPainel(p.ok, p.q) }))
    .sort((a, b) => ((b.date || "") < (a.date || "") ? -1 : (b.date || "") > (a.date || "") ? 1 : 0));
  const comNota = historico.filter((p) => p.pct !== null);
  const somaProvas = comNota.reduce((a, p) => ({ q: a.q + p.q, ok: a.ok + p.ok }), { q: 0, ok: 0 });
  const mediaProvas = comNota.length ? Math.round((comNota.reduce((a, p) => a + p.pct, 0) / comNota.length) * 10) / 10 : null;
  /* a última prova contra a média das anteriores */
  const anteriores = comNota.slice(1);
  const mediaAnterior = anteriores.length ? anteriores.reduce((a, p) => a + p.pct, 0) / anteriores.length : null;

  return {
    questoes: { total: total.q, semana: sem.q, variacao: variou(sem.q, ant.q) },
    tempo: { total: total.min, semana: sem.min, variacao: variou(sem.min, ant.min) },
    acerto: { pct: pctPainel(total.ok, total.q), semana: pSem, pontos: pSem !== null && pAnt !== null ? Math.round((pSem - pAnt) * 10) / 10 : null },
    provas: {
      media: mediaProvas, n: comNota.length, q: somaProvas.q, ok: somaProvas.ok,
      pontos: comNota.length && mediaAnterior !== null ? Math.round((comNota[0].pct - mediaAnterior) * 10) / 10 : null,
    },
    semanas: semanas.map((s) => ({ ...s, pct: pctPainel(s.ok, s.q) })),
    areas: ["CL", "CI", "GO", "PE", "PR"].map((a) => ({ a, q: (areas[a] || {}).q || 0, ok: (areas[a] || {}).ok || 0, pct: areas[a] ? pctPainel(areas[a].ok, areas[a].q) : null }))
      .concat(areas.livre ? [{ a: "livre", q: areas.livre.q, ok: areas.livre.ok, pct: pctPainel(areas.livre.ok, areas.livre.q) }] : []),
    total: { q: total.q, ok: total.ok, pct: pctPainel(total.ok, total.q) },
    historico,
  };
}

/* "958h05" a partir de minutos. */
function horasDoPainel(min) {
  const m = Math.max(0, Math.round(Number(min) || 0));
  const h = Math.floor(m / 60);
  return h ? `${h}h${String(m % 60).padStart(2, "0")}` : `${m}min`;
}

/* ── a tela ────────────────────────────────────────────────────────── */

const corDaNotaPainel = (pct) => (pct === null || pct === undefined ? T.dim : pct >= 80 ? T.ok : pct >= 61 ? T.warn : T.bad);
const pctTexto = (pct) => (pct === null || pct === undefined ? "sem dados" : `${String(pct).replace(".", ",")}%`);

function Variacao({ valor, unidade, texto }) {
  if (valor === null || valor === undefined) return <Mini style={{ display: "block", marginTop: 8 }}>{texto || "sem comparação ainda"}</Mini>;
  const sobe = valor > 0;
  const cor = valor === 0 ? T.dim : sobe ? T.ok : T.bad;
  return (
    <Mini style={{ display: "block", marginTop: 8 }}>
      <span style={{ color: cor, fontWeight: 700, fontFamily: F_MONO }}>{sobe ? "+" : ""}{String(valor).replace(".", ",")}{unidade}</span>
      {" "}nos últimos 7 dias
    </Mini>
  );
}

function CartaoDoPainel({ rotulo, valor, cor, icone, children, teste }) {
  return (
    <div className="rounded-2xl px-5 py-5" data-teste={teste}
      style={{ background: T.card, border: `1px solid ${T.line}`, boxShadow: T.shadow, minWidth: 0 }}>
      <div className="flex items-start justify-between gap-3">
        <Label style={{ lineHeight: 1.35 }}>{rotulo}</Label>
        <span className="flex items-center justify-center rounded-xl" aria-hidden="true"
          style={{ width: 36, height: 36, flexShrink: 0, background: soft(cor, 16), color: cor }}>{icone}</span>
      </div>
      <div style={{ marginTop: 10 }}><Num size={30} weight={700}>{valor}</Num></div>
      {children}
    </div>
  );
}

const ICONE_AREA_PAINEL = { CL: Stethoscope, CI: Target, GO: Heart, PE: Users, PR: BarChart3, livre: Layers };

function PainelDeDesempenho({ data, setData, today, notify }) {
  const estreita = useTelaDeCelular();
  const p = useMemo(() => painelDeDesempenho({ sessions: data.sessions, provas: data.provas }, today), [data.sessions, data.provas, today]);
  const [form, setForm] = useState(null);
  const temQuestoes = p.questoes.total > 0;

  const semanas = p.semanas.map((s) => ({ dia: `${s.inicio.slice(8, 10)}/${s.inicio.slice(5, 7)}`, questoes: s.q, acerto: s.pct }));
  const radar = p.areas.filter((x) => x.a !== "livre").map((x) => ({ rotulo: AREAS[x.a], pct: x.pct === null ? 0 : x.pct, cor: aColor(x.a) }));
  const comNota = p.historico.filter((x) => x.pct !== null);
  const barras = [...comNota].reverse().slice(-10).map((x) => ({ nome: x.text.length > 14 ? `${x.text.slice(0, 13)}…` : x.text, acerto: x.pct }));

  const salvarProva = () => {
    const limpa = limparProvaDoPainel({
      id: uid(), text: form.text, date: form.date, ano: form.ano, q: form.q, ok: form.ok,
      minProva: (Number(form.hProva) || 0) * 60 + (Number(form.mProva) || 0),
      minCorrecao: (Number(form.hCorr) || 0) * 60 + (Number(form.mCorr) || 0),
    });
    if (!limpa) return notify("Escreva o nome da prova ou do simulado.");
    if ((Number(form.ok) || 0) > (Number(form.q) || 0)) return notify("Os acertos não podem passar do total de questões.");
    setData((d) => ({ ...d, provas: [limpa, ...d.provas] }));
    setForm(null);
    return notify("Prova registrada.");
  };
  const apagarProva = (id) => setData((d) => ({ ...d, provas: d.provas.filter((x) => x.id !== id) }));

  const eixo = { fill: "var(--ghost)", fontSize: 10, fontFamily: F_MONO };

  return (
    <div className="flex flex-col gap-5" data-teste="painel-desempenho">
      {/* ── os quatro números ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <CartaoDoPainel teste="painel-questoes" rotulo="Questões respondidas" valor={p.questoes.total} cor="var(--neon)" icone={<ListChecks size={18} />}>
          <Variacao valor={p.questoes.variacao} unidade="%" texto={p.questoes.semana ? `${p.questoes.semana} nos últimos 7 dias` : "nenhuma nos últimos 7 dias"} />
        </CartaoDoPainel>
        <CartaoDoPainel teste="painel-tempo" rotulo="Tempo de estudo" valor={horasDoPainel(p.tempo.total)} cor="var(--neon2)" icone={<Clock size={18} />}>
          <Variacao valor={p.tempo.variacao} unidade="%" texto={p.tempo.semana ? `${horasDoPainel(p.tempo.semana)} nos últimos 7 dias` : "nada nos últimos 7 dias"} />
        </CartaoDoPainel>
        <CartaoDoPainel teste="painel-acerto" rotulo="Acerto em questões" valor={p.acerto.pct === null ? "..." : pctTexto(p.acerto.pct)} cor="var(--ok)" icone={<Check size={18} />}>
          <Variacao valor={p.acerto.pontos} unidade=" p.p." texto={p.acerto.semana === null ? "sem questões nos últimos 7 dias" : `${pctTexto(p.acerto.semana)} nos últimos 7 dias`} />
        </CartaoDoPainel>
        <CartaoDoPainel teste="painel-provas" rotulo="Média em provas e simulados" valor={p.provas.media === null ? "..." : pctTexto(p.provas.media)} cor="var(--warn)" icone={<Flag size={18} />}>
          {p.provas.pontos === null
            ? <Mini style={{ display: "block", marginTop: 8 }}>{p.provas.n ? `${p.provas.n} prova${p.provas.n === 1 ? "" : "s"} com nota` : "registre a primeira abaixo"}</Mini>
            : (
              <Mini style={{ display: "block", marginTop: 8 }}>
                <span style={{ color: p.provas.pontos >= 0 ? T.ok : T.bad, fontWeight: 700, fontFamily: F_MONO }}>{p.provas.pontos > 0 ? "+" : ""}{String(p.provas.pontos).replace(".", ",")} p.p.</span>
                {" "}na última, contra a média das anteriores
              </Mini>
            )}
        </CartaoDoPainel>
      </div>

      {/* ── as semanas e o radar ── */}
      {temQuestoes ? (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
          <Card className="px-5 sm:px-6 py-6 lg:col-span-3">
            <H size={18} color="var(--neon)" icon={<BarChart3 size={16} />}>Questões e acerto por semana</H>
            <Mini style={{ display: "block", marginTop: 6 }}>As barras são as questões de cada semana; a linha é o acerto. A linha tracejada marca 80%.</Mini>
            <div className="mt-4" style={{ height: 250 }} role="img"
              aria-label={`Questões por semana nas últimas 12 semanas: ${semanas.map((s) => s.questoes).join(", ")}`}>
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={semanas} margin={{ top: 6, right: 0, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="2 5" stroke="var(--line)" vertical={false} />
                  <XAxis dataKey="dia" tick={eixo} axisLine={false} tickLine={false} interval={estreita ? 1 : 0} />
                  <YAxis yAxisId="q" tick={eixo} axisLine={false} tickLine={false} allowDecimals={false} />
                  <YAxis yAxisId="p" orientation="right" domain={[0, 100]} tick={eixo} axisLine={false} tickLine={false} width={34} />
                  <Tooltip contentStyle={dicaGrafico} cursor={{ fill: "var(--card2)" }}
                    formatter={(v, k) => (k === "acerto" ? [v === null ? "sem questões" : `${String(v).replace(".", ",")}%`, "acerto"] : [v, "questões"])} />
                  <ReferenceLine yAxisId="p" y={80} stroke="var(--ok)" strokeDasharray="4 4" strokeOpacity={0.6} />
                  <Bar yAxisId="q" dataKey="questoes" fill="var(--neon)" fillOpacity={0.55} radius={[6, 6, 0, 0]} maxBarSize={34} />
                  <Line yAxisId="p" type="monotone" dataKey="acerto" stroke="var(--neon2)" strokeWidth={2.5} dot={{ r: 3 }} connectNulls />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className="px-5 sm:px-6 py-6 lg:col-span-2">
            <H size={18} color="var(--neon2)" icon={<Target size={16} />}>Acerto por área</H>
            {/* O radar é o do próprio site (parte10), o mesmo dos Temas. */}
            <div className="mt-4" role="img"
              aria-label={`Acerto por área: ${p.areas.filter((x) => x.a !== "livre").map((x) => `${AREAS[x.a]} ${pctTexto(x.pct)}`).join(", ")}`}>
              <Radar dados={radar} tamanho={280} />
            </div>
          </Card>
        </div>
      ) : null}

      {/* ── um cartão por área ── */}
      {temQuestoes ? (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-4" data-teste="painel-areas">
          {p.areas.concat([{ a: "total", ...p.total }]).map((x) => {
            const Icone = x.a === "total" ? TrendingUp : (ICONE_AREA_PAINEL[x.a] || Layers);
            const cor = x.a === "total" ? "var(--neon)" : x.a === "livre" ? "var(--faint)" : aColor(x.a);
            return (
              <div key={x.a} className="rounded-2xl px-5 py-4" data-area={x.a}
                style={{ background: T.card, border: `1px solid ${T.line}`, boxShadow: T.shadow, minWidth: 0 }}>
                <div className="flex items-center justify-between gap-3">
                  <div style={{ minWidth: 0 }}>
                    <Label>{x.a === "total" ? "Total de acertos" : x.a === "livre" ? "Fora do cronograma" : AREAS[x.a]}</Label>
                    <div style={{ marginTop: 6 }}><Num size={24} weight={700} color={corDaNotaPainel(x.pct)}>{x.pct === null ? "..." : pctTexto(x.pct)}</Num></div>
                  </div>
                  <span className="flex items-center justify-center rounded-xl" aria-hidden="true"
                    style={{ width: 40, height: 40, flexShrink: 0, background: soft(cor, 16), color: cor }}><Icone size={19} /></span>
                </div>
                <Mini style={{ display: "block", marginTop: 6 }}>Acertos e questões: {x.ok} / {x.q}</Mini>
              </div>
            );
          })}
        </div>
      ) : null}

      {/* ── provas e simulados ── */}
      <Card className="px-5 sm:px-6 py-6">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <H size={18} color="var(--warn)" icon={<Flag size={16} />}>Provas e simulados</H>
          {!form ? (
            <Btn size="sm" tone="outline" onClick={() => setForm({ text: "", ano: "", date: today, q: "", ok: "", hProva: "", mProva: "", hCorr: "", mCorr: "" })}>
              <Plus size={13} /> Registrar prova
            </Btn>
          ) : null}
        </div>

        {form ? (
          <div className="mt-4 rounded-2xl px-4 py-4" style={{ background: T.card2 }} data-teste="nova-prova">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <Field label="Prova ou simulado">
                  <TextInput value={form.text} placeholder="Ex.: Simulado 3, ou a prova e a instituição" onChange={(e) => setForm((f) => ({ ...f, text: e.target.value }))} />
                </Field>
              </div>
              <NumBox label="Ano da prova" value={form.ano} onChange={(v) => setForm((f) => ({ ...f, ano: v.slice(0, 4) }))} placeholder="opcional" />
            </div>
            <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-3">
              <Field label="Feita em">
                <input type="date" value={form.date} max={today} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} style={inp} />
              </Field>
              <NumBox label="Questões" value={form.q} onChange={(v) => setForm((f) => ({ ...f, q: v }))} placeholder="0" />
              <NumBox label="Acertos" value={form.ok} onChange={(v) => setForm((f) => ({ ...f, ok: v }))} placeholder="0" />
            </div>
            <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <NumBox label="Prova: horas" value={form.hProva} onChange={(v) => setForm((f) => ({ ...f, hProva: v }))} placeholder="0" />
              <NumBox label="Prova: minutos" value={form.mProva} onChange={(v) => setForm((f) => ({ ...f, mProva: v }))} placeholder="0" />
              <NumBox label="Correção: horas" value={form.hCorr} onChange={(v) => setForm((f) => ({ ...f, hCorr: v }))} placeholder="0" />
              <NumBox label="Correção: minutos" value={form.mCorr} onChange={(v) => setForm((f) => ({ ...f, mCorr: v }))} placeholder="0" />
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Btn size="sm" tone="primary" onClick={salvarProva}><Check size={13} /> Guardar</Btn>
              <Btn size="sm" tone="quiet" onClick={() => setForm(null)}>cancelar</Btn>
            </div>
          </div>
        ) : null}

        {barras.length > 1 ? (
          <div className="mt-5" style={{ height: 200 }} role="img" aria-label={`Acerto nas provas, da mais antiga para a mais nova: ${barras.map((b) => `${b.acerto}%`).join(", ")}`}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barras} margin={{ top: 6, right: 4, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="2 5" stroke="var(--line)" vertical={false} />
                <XAxis dataKey="nome" tick={eixo} axisLine={false} tickLine={false} interval={0} hide={estreita} />
                <YAxis domain={[0, 100]} tick={eixo} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={dicaGrafico} cursor={{ fill: "var(--card2)" }} formatter={(v) => [`${String(v).replace(".", ",")}%`, "acerto"]} />
                <ReferenceLine y={80} stroke="var(--ok)" strokeDasharray="4 4" strokeOpacity={0.6} />
                <Bar dataKey="acerto" fill="var(--neon2)" fillOpacity={0.75} radius={[6, 6, 0, 0]} maxBarSize={40} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : null}

        {p.historico.length === 0 ? (
          <Texto style={{ marginTop: 14 }}>
            Registre cada prova ou simulado que fizer: quantas questões, quantas acertou e quanto tempo levou
            para fazer e para corrigir. O painel mostra a evolução de uma para a outra.
          </Texto>
        ) : !estreita ? (
          <div className="mt-5" role="table" aria-label="Histórico de provas e simulados" data-teste="historico-provas">
            <div role="row" className="flex items-center gap-3 px-3" style={{ minHeight: 30 }}>
              <span role="columnheader" style={{ width: 62 }}><Label>Data</Label></span>
              <span role="columnheader" style={{ flex: "1 1 0", minWidth: 0 }}><Label>Prova</Label></span>
              <span role="columnheader" style={{ width: 50, textAlign: "center" }}><Label>Ano</Label></span>
              <span role="columnheader" style={{ width: 78, textAlign: "center" }}><Label>Prova</Label></span>
              <span role="columnheader" style={{ width: 78, textAlign: "center" }}><Label>Correção</Label></span>
              <span role="columnheader" style={{ width: 110, textAlign: "right" }}><Label>Acerto</Label></span>
              <span style={{ width: 30 }} />
            </div>
            <div className="flex flex-col gap-1.5">
              {p.historico.map((x) => (
                <div key={x.id || x.text} role="row" className="flex items-center gap-3 rounded-2xl px-3 py-2.5" style={{ background: T.card2, minHeight: 46 }}>
                  <span role="cell" style={{ width: 62, fontFamily: F_MONO, fontSize: 12.5, color: T.dim }}>{x.date ? brDate(x.date) : "·"}</span>
                  <span role="cell" style={{ flex: "1 1 0", minWidth: 0, fontSize: 14.5, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{x.text}</span>
                  <span role="cell" style={{ width: 50, textAlign: "center", fontFamily: F_MONO, fontSize: 13, color: T.dim }}>{x.ano || "·"}</span>
                  <span role="cell" style={{ width: 78, textAlign: "center", fontFamily: F_MONO, fontSize: 13 }}>{x.minProva ? horasDoPainel(x.minProva) : "·"}</span>
                  <span role="cell" style={{ width: 78, textAlign: "center", fontFamily: F_MONO, fontSize: 13 }}>{x.minCorrecao ? horasDoPainel(x.minCorrecao) : "·"}</span>
                  <span role="cell" style={{ width: 110, textAlign: "right" }}>
                    {x.pct === null ? <Mini>sem nota</Mini> : (
                      <span style={{ fontFamily: F_MONO, fontSize: 13, fontWeight: 700, padding: "3px 9px", borderRadius: 8, color: corDaNotaPainel(x.pct), background: soft(corDaNotaPainel(x.pct), 14) }}>
                        {pctTexto(x.pct)}
                      </span>
                    )}
                  </span>
                  <button type="button" aria-label={`Apagar ${x.text}`} onClick={() => apagarProva(x.id)} className="toque flex items-center justify-center"
                    style={{ width: 30, background: "none", border: "none", color: T.ghost, cursor: "pointer" }}><X size={14} /></button>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="mt-5 flex flex-col gap-2" data-teste="historico-provas">
            {p.historico.map((x) => (
              <div key={x.id || x.text} className="rounded-2xl px-4 py-3" style={{ background: T.card2 }}>
                <div className="flex items-start justify-between gap-3">
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.35 }}>{x.text}</div>
                    <Mini style={{ display: "block", marginTop: 3, lineHeight: 1.5 }}>
                      {[x.date ? brDate(x.date) : "", x.ano ? `prova de ${x.ano}` : "", x.minProva ? `prova em ${horasDoPainel(x.minProva)}` : "", x.minCorrecao ? `correção em ${horasDoPainel(x.minCorrecao)}` : "", x.q ? `${x.ok}/${x.q}` : ""].filter(Boolean).join(" · ")}
                    </Mini>
                  </div>
                  <div className="flex items-center gap-1" style={{ flexShrink: 0 }}>
                    {x.pct === null ? <Mini>sem nota</Mini> : (
                      <span style={{ fontFamily: F_MONO, fontSize: 13, fontWeight: 700, padding: "3px 9px", borderRadius: 8, color: corDaNotaPainel(x.pct), background: soft(corDaNotaPainel(x.pct), 14) }}>{pctTexto(x.pct)}</span>
                    )}
                    <button type="button" aria-label={`Apagar ${x.text}`} onClick={() => apagarProva(x.id)} className="toque flex items-center justify-center"
                      style={{ background: "none", border: "none", color: T.ghost, cursor: "pointer" }}><X size={14} /></button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
