/* ═══════════════════════════════════════════════════════════════════
   10 · FOCO
   ═══════════════════════════════════════════════════════════════════ */

function Ring({ pct, color, size = 240, children }) {
  const r = size / 2 - 14;
  const circ = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, pct));
  return (
    <div style={{ position: "relative", width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--card3)" strokeWidth={3} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={5}
          strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={circ * (1 - p)}
          style={{ transition: "stroke-dashoffset .9s linear, stroke .4s" }} />
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        {children}
      </div>
    </div>
  );
}

/* ── relógio de virar ─────────────────────────────────────────────────
 *
 * O estilo "Virar": um cartão para os minutos e outro para os segundos
 * (e um para as horas, no tempo corrido), com a linha no meio, e a
 * metade de cima caindo quando o número muda — o relógio de mesa de
 * placas. Na tela cheia, os cartões ocupam a tela.
 *
 * A virada são duas abas por cima de duas metades fixas: a metade de
 * cima já mostra o número NOVO e a de baixo ainda o VELHO; a aba de cima
 * (velho) cai até sumir, e a de baixo (novo) desce até cobrir o velho.
 * Quem pediu menos movimento no sistema vê só a troca, sem a virada (a
 * regra global de prefers-reduced-motion desliga as animações). */
const FONTE_VIRAR = "'Oswald', 'Bebas Neue', 'Arial Narrow', 'Roboto Condensed', sans-serif";

const DURACAO_VIRADA = 560;

function PlacaDeVirar({ valor, largura }) {
  const altura = Math.round(largura * 1.32);
  const [atual, setAtual] = useState(valor);
  const [antigo, setAntigo] = useState(valor);
  const [virada, setVirada] = useState(0);
  /* A virada acontece SEMPRE, inclusive com "reduzir movimento" ligado no
     sistema (no Windows, "efeitos de animação" desligado). Antes, nesse
     caso, o número só trocava seco, e no computador de quem tinha essa
     opção desligada o relógio parecia travado. Como a virada é conduzida
     aqui, quadro a quadro, a regra geral do site que desliga as animações
     de CSS não a atinge, e não sobra folha parada no meio. */
  const menosMovimento = false;
  /* A virada é conduzida aqui, quadro a quadro, com o transform escrito
     direto no elemento — e não por animação de CSS. No Safari do iPhone a
     animação de CSS da folha não aparecia (o cartão tinha um filter de
     sombra, e o WebKit não redesenha animação dentro de elemento com
     filtro): sobravam as metades fixas, e a de cima trocava de uma vez,
     com a de baixo vindo depois. Conduzida assim, não depende disso. */
  const [prog, setProg] = useState(1);
  useEffect(() => {
    if (valor === atual) return undefined;
    setAntigo(atual);
    setAtual(valor);
    setVirada((n) => n + 1);
    const inicio = Date.now();
    let quadro = 0;
    const passo = () => {
      const p = Math.min(1, (Date.now() - inicio) / DURACAO_VIRADA);
      setProg(p);
      if (p < 1) quadro = window.requestAnimationFrame(passo);
      else setAntigo(valor);
    };
    setProg(0);
    quadro = window.requestAnimationFrame(passo);
    /* aba em segundo plano não roda requestAnimationFrame: a placa
       assenta mesmo assim */
    const fim = window.setTimeout(() => { setProg(1); setAntigo(valor); }, DURACAO_VIRADA + 120);
    return () => { window.cancelAnimationFrame(quadro); window.clearTimeout(fim); };
  }, [valor]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Os números têm de caber no cartão com qualquer fonte. Com a Oswald
     (estreita) cabem folgados; sem ela (sem internet, ou antes de ela
     chegar) a fonte de reserva é larga e estouraria o cartão. Mede "00"
     na fonte que estiver valendo e aperta na horizontal o que passar —
     o que também dá à reserva o jeito estreito do relógio de placas. */
  /* Medido no próprio número da tela, e não num canvas à parte: o canvas
     media às vezes com outra fonte (a Oswald ainda chegando, a reserva do
     aparelho), o "00" saía mais largo que a conta, passava da placa e,
     sendo mais largo que a caixa, escorria para a direita em vez de ficar
     no meio. Agora a caixa do número é centralizada pelo meio (sobra para
     os dois lados igual) e o aperto é refeito quando a fonte troca. */
  const tamanhoFonte = Math.round(altura * 0.84);
  const [aperto, setAperto] = useState(1);
  const medida = useRef(null);
  useLayoutEffect(() => {
    let vivo = true;
    const medir = () => {
      const el = medida.current;
      const w = el ? el.offsetWidth : 0;   // offsetWidth ignora o scaleX
      if (vivo && w > 0) setAperto(Math.min(1, (largura * 0.86) / w));
    };
    medir();
    let obs = null;
    if (typeof ResizeObserver !== "undefined" && medida.current) {
      obs = new ResizeObserver(medir);
      obs.observe(medida.current);
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(medir).catch(() => {});
    if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", medir);
    return () => {
      vivo = false;
      if (obs) obs.disconnect();
      if (document.fonts && document.fonts.removeEventListener) document.fonts.removeEventListener("loadingdone", medir);
    };
  }, [largura, tamanhoFonte]);

  const raio = Math.round(largura * 0.08);
  const fundo = "linear-gradient(180deg, #b9c6d4 0%, #a4b2c2 100%)";
  const estiloNumero = {
    display: "inline-block", whiteSpace: "nowrap", fontFamily: FONTE_VIRAR, fontWeight: 700,
    fontSize: tamanhoFonte, lineHeight: `${altura}px`, letterSpacing: "-0.02em",
    fontVariantNumeric: "tabular-nums", fontFeatureSettings: "\"tnum\"",
  };
  const numero = (txt) => (
    <div style={{
      position: "absolute", left: 0, right: 0, height: altura,
      display: "flex", alignItems: "center", justifyContent: "center",
    }}>
      <span style={{
        ...estiloNumero, flexShrink: 0, color: "#ffffff", textShadow: "0 2px 6px rgba(20,30,45,.25)",
        transform: aperto < 1 ? `scaleX(${aperto})` : undefined, transformOrigin: "50% 50%",
      }}>{txt}</span>
    </div>
  );
  /* sombra: escurece a metade enquanto a folha passa por cima dela */
  const metade = (txt, embaixo, extra, sombra) => (
    <div style={{
      position: "absolute", left: 0, right: 0, height: altura / 2, overflow: "hidden",
      top: embaixo ? altura / 2 : 0, background: fundo,
      borderRadius: embaixo ? `0 0 ${raio}px ${raio}px` : `${raio}px ${raio}px 0 0`,
      boxShadow: embaixo ? "0 12px 26px rgba(0,0,0,.32)" : "none",
      ...extra,
    }}>
      <div style={{ position: "absolute", left: 0, right: 0, top: embaixo ? -altura / 2 : 0, height: altura }}>{numero(txt)}</div>
      {sombra ? <div style={{ position: "absolute", inset: 0, background: "#141b26", opacity: sombra }} /> : null}
    </div>
  );

  /* As duas metades da virada. Primeira metade do tempo: a folha de cima
     (o número VELHO) dobra para baixo até a dobradiça, e a parte de cima
     do NOVO vai aparecendo atrás dela, saindo da sombra. Segunda metade:
     o verso da folha (a parte de baixo do NOVO) desce e cobre o velho. */
  const virando = antigo !== atual && !menosMovimento && prog < 1;
  const q1 = Math.min(1, prog / 0.5), q2 = Math.max(0, (prog - 0.5) / 0.5);
  const cai = 1 - q1 * q1;                 // acelera ao cair
  const desce = 1 - (1 - q2) * (1 - q2);   // freia ao assentar
  return (
    <div role="img" aria-label={valor} data-teste="placa-virar"
      style={{ position: "relative", width: largura, height: altura, flexShrink: 0 }}>
      {/* a régua: o número sem aperto, invisível, só para medir */}
      <span ref={medida} aria-hidden="true"
        style={{ ...estiloNumero, position: "absolute", left: 0, top: 0, visibility: "hidden", pointerEvents: "none" }}>
        {"0".repeat(Math.max(2, String(valor).length))}
      </span>
      {metade(atual, false, null, virando ? 0.55 * (1 - q1) : 0)}
      {metade(antigo, true, null, virando ? 0.4 * q1 * (1 - q2) : 0)}
      {virando ? (
        <>
          <div key={`c${virada}`} className="virar-cai" style={{ position: "absolute", inset: 0, zIndex: 2 }}>
            {metade(antigo, false, { transform: `scaleY(${cai})`, transformOrigin: "50% 100%", willChange: "transform" }, 0.5 * q1)}
          </div>
          <div key={`b${virada}`} className="virar-desce" style={{ position: "absolute", inset: 0, zIndex: 2 }}>
            {metade(atual, true, { transform: `scaleY(${q2 > 0 ? desce : 0})`, transformOrigin: "50% 0%", willChange: "transform" }, 0.5 * (1 - q2))}
          </div>
        </>
      ) : null}
      {/* a fresta do meio, onde as placas dobram */}
      <div style={{ position: "absolute", left: 0, right: 0, top: altura / 2 - 1, height: 2, background: "rgba(30,38,50,.55)", zIndex: 3 }} />
    </div>
  );
}

function RelogioDeVirar({ relogio, largura }) {
  const grupos = String(relogio || "").split(":");
  return (
    <div className="flex items-center justify-center" style={{ gap: Math.round(largura * 0.09) }}>
      {grupos.map((g, i) => <PlacaDeVirar key={i} valor={g.padStart(2, "0")} largura={largura} />)}
    </div>
  );
}

/* Na tela cheia: cada placa o maior possível sem passar da largura nem
   da altura da tela (sobra espaço para o nome da fase e os botões). */
function larguraPlacaCheia(grupos) {
  const w = typeof window !== "undefined" ? window.innerWidth : 1280;
  const h = typeof window !== "undefined" ? window.innerHeight : 800;
  const porLargura = (w - 48) / (grupos + (grupos - 1) * 0.09);
  const porAltura = (h - 300) / 1.32;
  return Math.max(90, Math.floor(Math.min(porLargura, porAltura, 520)));
}

/* Quatro jeitos de mostrar o mesmo estado (fase, cor, relógio, progresso),
   escolhido em Ajustes e guardado em data.pomo.estilo. Só vale na tela
   normal — a tela cheia (Foco, if (full)) continua com anel + barra
   juntos, porque lá o espaço sobra e a pessoa já está comprometida com o
   bloco; na tela normal, o cronômetro divide espaço com o resto da página,
   e é aí que o tamanho/peso visual de cada estilo faz diferença. */
function Cronometro({ estilo, pct, color, name, relogio, corrido, cycle, round, phase, running, temCorrido }) {
  const rotulo = <div style={{ fontSize: 14, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color }}>{name}</div>;
  const digitos = <div style={{ marginTop: 10 }}><Num size={corrido ? 52 : 62} weight={700} color={color}>{relogio}</Num></div>;
  const status = corrido
    ? <Mini style={{ marginTop: 12 }}>{running ? "contando" : temCorrido ? "pausado" : "pronto"}</Mini>
    : (
      <div className="flex gap-1.5 mt-5">
        {Array.from({ length: cycle }).map((_, i) => (
          <span key={i} style={{
            width: 7, height: 7, borderRadius: 99,
            background: i < ((round - 1) % cycle) + (phase === "foco" ? 0 : 1) ? color : T.card3,
          }} />
        ))}
      </div>
    );

  if (estilo === "digitos") {
    return (
      <div className="flex flex-col items-center" style={{ width: 240, flexShrink: 0 }}>
        {rotulo}{digitos}{status}
      </div>
    );
  }
  if (estilo === "barra") {
    return (
      <div className="flex flex-col items-center" style={{ width: 240, flexShrink: 0 }}>
        {rotulo}{digitos}
        <div className="w-full mt-5"><Track pct={pct * 100} color={color} height={8} /></div>
        {status}
      </div>
    );
  }
  if (estilo === "virar") {
    const grupos = String(relogio || "").split(":").length;
    return (
      <div className="flex flex-col items-center" style={{ width: grupos > 2 ? 300 : 260, flexShrink: 0 }}>
        {rotulo}
        <div style={{ marginTop: 14 }}><RelogioDeVirar relogio={relogio} largura={grupos > 2 ? 84 : 112} /></div>
        {status}
      </div>
    );
  }
  if (estilo === "minimalista") {
    return (
      <div className="flex flex-col items-center justify-center" style={{ width: 240, flexShrink: 0 }}>
        <Num size={corrido ? 60 : 72} weight={700} color={color}>{relogio}</Num>
      </div>
    );
  }
  /* "anel", o padrão de sempre */
  return <Ring pct={pct} color={color}>{rotulo}{digitos}{status}</Ring>;
}

function Foco({ data, setData, today, P, subjectId, setSubjectId }) {
  const [cfg, setCfg] = useState(false);
  const [full, setFull] = useState(false);
  const pref = useRef(P);
  pref.current = P;
  const ativo = useAtivo();

  useEffect(() => {
    const h = (e) => {
      const el = e.target;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT")) return;
      const p = pref.current;
      if (e.code === "Space") { e.preventDefault(); p.setRunning(!p.running); return; }
      if (e.key === "f" || e.key === "F") setFull((v) => !v);
      if (e.key === "Escape") setFull(false);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  useEffect(() => {
    try {
      if (full && document.documentElement.requestFullscreen) {
        const r = document.documentElement.requestFullscreen();
        if (r && r.catch) r.catch(() => {});
      } else if (!full && document.fullscreenElement && document.exitFullscreen) {
        const r = document.exitFullscreen();
        if (r && r.catch) r.catch(() => {});
      }
    } catch (e) { /* sem suporte */ }
  }, [full]);

  const corrido = P.modo === "corrido";
  const color = corrido || P.phase === "foco" ? data.pomo.corFoco : data.pomo.corPausa;
  const name = corrido ? "tempo corrido"
    : P.phase === "foco" ? "foco" : P.phase === "curta" ? "pausa curta" : "pausa longa";
  const pct = corrido ? (P.corrido % 3600) / 3600 : (P.total > 0 ? 1 - P.left / P.total : 0);
  const relogio = corrido ? fmtRelogio(P.corrido) : fmtClock(P.left);
  const todayLog = data.pomoLog.filter((x) => x.date === today);
  const set = (k, v) => setData((p) => ({ ...p, pomo: { ...p.pomo, [k]: v } }));
  const subj = subjectId ? ativo.byId[subjectId] : null;

  if (full) {
    /* Por portal, no <body>. Dentro da página, o "fixed" ficava preso ao
       bloco com a animação de entrada (.rise, que usa transform) e não à
       tela: o relógio gigante saía por cima do cabeçalho, com o menu e o
       rodapé aparecendo em volta. É a mesma saída dos cartões, parte12.jsx. */
    return createPortal((
      <div className="fixed flex flex-col items-center justify-center px-6"
        style={{
          inset: 0, background: T.bg, zIndex: 90,
          /* Sem cursor de texto piscando no meio do relógio. Ver parte12.jsx. */
          caretColor: "transparent",
        }}>
        <button type="button" onClick={() => setFull(false)} aria-label="Sair da tela cheia"
          className="fixed flex items-center justify-center rounded-full"
          style={{ top: 20, right: 20, width: 44, height: 44, background: T.card2, border: `1px solid ${T.line}`, color: T.dim, cursor: "pointer" }}>
          <Minimize2 size={18} />
        </button>
        {subj ? (
          <div className="flex items-center gap-3 mb-8">
            <Chip area={subj.area} />
            <span style={{ fontSize: 17, fontWeight: 600, color: T.dim, textAlign: "center" }}>{subj.title}</span>
          </div>
        ) : null}
        <div style={{ fontFamily: F_UI, fontSize: 17, fontWeight: 700, letterSpacing: "0.16em", textTransform: "uppercase", color }}>{name}</div>
        {data.pomo.estilo === "virar" ? (
          /* as placas ocupam a tela: largura pela tela, sem passar da altura */
          <div style={{ marginTop: 22 }}>
            <RelogioDeVirar relogio={relogio} largura={larguraPlacaCheia(String(relogio).split(":").length)} />
          </div>
        ) : (
          <div style={{
            fontFamily: F_MONO, fontWeight: 700, color,
            fontSize: corrido ? "clamp(64px, 19vw, 200px)" : "clamp(88px, 26vw, 260px)",
            letterSpacing: "-0.05em", lineHeight: 1, marginTop: 18, fontVariantNumeric: "tabular-nums",
          }}>{relogio}</div>
        )}
        <div className="w-full mt-10" style={{ maxWidth: 640 }}><Track pct={pct * 100} color={color} height={10} /></div>
        {!corrido ? (
          <div className="flex gap-2 mt-5">
            {Array.from({ length: data.pomo.cycle }).map((_, i) => (
              <span key={i} style={{
                width: 10, height: 10, borderRadius: 99,
                background: i < ((P.round - 1) % data.pomo.cycle) + (P.phase === "foco" ? 0 : 1) ? color : T.card3,
              }} />
            ))}
          </div>
        ) : null}
        <div className="flex flex-wrap justify-center gap-3 mt-10">
          {P.running
            ? <Btn tone="primary" onClick={() => P.setRunning(false)}><Pause size={17} /> Pausar</Btn>
            : <Btn tone="primary" onClick={() => P.setRunning(true)}><Play size={17} /> {corrido && P.corrido > 0 ? "Retomar" : "Começar"}</Btn>}
          {corrido ? (
            <Btn onClick={() => { P.encerrarCorrido(); setFull(false); }} disabled={P.corrido < 60}>
              <Check size={15} /> Encerrar e registrar
            </Btn>
          ) : null}
          <Btn onClick={P.reset}><RotateCcw size={15} /> {corrido ? "Zerar" : "Reiniciar"}</Btn>
          {!corrido ? <Btn onClick={() => P.advance(false)}><SkipForward size={15} /> Pular</Btn> : null}
        </div>
        <Mini style={{ marginTop: 26 }}>espaço inicia e pausa · F ou Esc sai da tela cheia</Mini>
      </div>
    ), document.body);
  }

  return (
    <div className="flex flex-col gap-5">
      <Card className="px-6 sm:px-10 py-10" style={{ background: `linear-gradient(180deg, ${soft(color, 9)}, transparent 42%), ${T.card}` }}>
        <div className="flex flex-col lg:flex-row items-center gap-10">
          <Cronometro estilo={data.pomo.estilo || "anel"} pct={pct} color={color} name={name} relogio={relogio}
            corrido={corrido} cycle={data.pomo.cycle} round={P.round} phase={P.phase} running={P.running} temCorrido={P.corrido > 0} />

          <div className="flex-1 w-full">
            <div className="flex gap-1.5 mb-5 rounded-full p-1" style={{ background: T.card2, border: `1px solid ${T.line}`, width: "fit-content" }}>
              {[["pomodoro", "Pomodoro"], ["corrido", "Tempo corrido"]].map(([id, lb]) => (
                <button key={id} type="button" onClick={() => set("modo", id)} className="toque-larg rounded-full px-4 py-2"
                  style={{
                    background: P.modo === id ? T.card3 : "transparent", border: "none",
                    color: P.modo === id ? T.ink : T.dim, fontSize: 14,
                    fontWeight: P.modo === id ? 700 : 500, cursor: "pointer",
                  }}>{lb}</button>
              ))}
            </div>

            <Label>Estudando agora</Label>
            <div className="mt-2"><SubjectPicker value={subjectId} onChange={setSubjectId} placeholder="Escolha a matéria (opcional)" /></div>

            <div className="flex flex-wrap gap-2 mt-5">
              {P.running
                ? <Btn tone="primary" onClick={() => P.setRunning(false)}><Pause size={16} /> Pausar</Btn>
                : <Btn tone="primary" onClick={() => P.setRunning(true)}><Play size={16} /> {corrido && P.corrido > 0 ? "Retomar" : "Começar"}</Btn>}
              {corrido ? (
                <Btn onClick={() => P.encerrarCorrido()} disabled={P.corrido < 60}
                  title={P.corrido < 60 ? "Precisa de pelo menos 1 minuto" : "Registra o tempo como sessão"}>
                  <Check size={15} /> Encerrar e registrar
                </Btn>
              ) : null}
              <Btn onClick={() => setFull(true)}><Maximize2 size={15} /> Tela cheia</Btn>
              <Btn onClick={P.reset}><RotateCcw size={15} /> {corrido ? "Zerar" : "Reiniciar"}</Btn>
              {!corrido ? <Btn onClick={() => P.advance(false)}><SkipForward size={15} /> Pular</Btn> : null}
              <Btn tone="outline" onClick={() => setCfg((v) => !v)}><Settings2 size={15} /> Ajustes</Btn>
            </div>

            {!corrido ? (
              <div className="flex gap-1.5 mt-4 flex-wrap">
                {[["foco", "Foco", data.pomo.corFoco], ["curta", "Pausa curta", data.pomo.corPausa], ["longa", "Pausa longa", data.pomo.corPausa]].map(([id, lb, c]) => (
                  <button key={id} type="button" onClick={() => P.jumpTo(id)} className="toque-larg rounded-full px-4 py-2"
                    style={{
                      background: P.phase === id ? soft(c, 18) : "transparent",
                      border: `1px solid ${P.phase === id ? "transparent" : T.line}`,
                      color: P.phase === id ? c : T.dim, fontSize: 14,
                      fontWeight: P.phase === id ? 700 : 500, cursor: "pointer",
                    }}>{lb}</button>
                ))}
              </div>
            ) : null}

            <div className="flex gap-7 mt-6 pt-5 flex-wrap" style={{ borderTop: `1px solid ${T.line}` }}>
              <div><Num size={26} color={data.pomo.corFoco}>{todayLog.length}</Num><Mini style={{ marginTop: 4 }}>blocos hoje</Mini></div>
              <div><Num size={26} color="var(--a-CI)">{fmtMin(todayLog.reduce((a, x) => a + (x.mins || 0), 0))}</Num><Mini style={{ marginTop: 4 }}>em foco</Mini></div>
              {!corrido ? <div><Num size={26} color="var(--warn)">{P.round}</Num><Mini style={{ marginTop: 4 }}>rodada</Mini></div> : null}
            </div>
            <Mini style={{ marginTop: 14 }}>
              espaço inicia e pausa · F abre a tela cheia
              {corrido ? " · o tempo corre mesmo com o site fechado" : ""}
            </Mini>
          </div>
        </div>

        {cfg ? (
          <div className="mt-8 pt-7 grid grid-cols-2 lg:grid-cols-4 gap-4" style={{ borderTop: `1px solid ${T.line}` }}>
            <NumField label="Foco (min)" value={data.pomo.focus} min={1} max={180} onCommit={(v) => set("focus", v)} />
            <NumField label="Pausa curta (min)" value={data.pomo.short} min={1} max={60} onCommit={(v) => set("short", v)} />
            <NumField label="Pausa longa (min)" value={data.pomo.long} min={1} max={90} onCommit={(v) => set("long", v)} />
            <NumField label="Blocos por ciclo" value={data.pomo.cycle} min={2} max={12} onCommit={(v) => set("cycle", v)} />
            <div className="col-span-2 flex flex-wrap gap-5 pt-1">
              <label className="flex items-center gap-2.5" style={{ cursor: "pointer" }}>
                <input type="checkbox" checked={data.pomo.autoNext} onChange={(e) => set("autoNext", e.target.checked)} />
                <span style={{ fontSize: 14, color: T.dim }}>Emendar a próxima fase</span>
              </label>
              <label className="flex items-center gap-2.5" style={{ cursor: "pointer" }}>
                <input type="checkbox" checked={data.pomo.sound} onChange={(e) => set("sound", e.target.checked)} />
                <span style={{ fontSize: 14, color: T.dim }}>Aviso sonoro</span>
              </label>
            </div>
            <div className="col-span-2 flex flex-wrap gap-2 items-center">
              <Label>Predefinições</Label>
              <Btn size="sm" onClick={() => setData((p) => ({ ...p, pomo: { ...p.pomo, focus: 25, short: 5, long: 15, cycle: 4 } }))}>25/5</Btn>
              <Btn size="sm" onClick={() => setData((p) => ({ ...p, pomo: { ...p.pomo, focus: 50, short: 10, long: 25, cycle: 3 } }))}>50/10</Btn>
              <Btn size="sm" onClick={() => setData((p) => ({ ...p, pomo: { ...p.pomo, focus: 90, short: 20, long: 30, cycle: 2 } }))}>90/20</Btn>
            </div>
            <div className="col-span-2 lg:col-span-4 pt-5 flex flex-wrap gap-2 items-center" style={{ borderTop: `1px solid ${T.line}` }}>
              <Label>Estilo do cronômetro</Label>
              {[["anel", "Anel"], ["digitos", "Dígitos"], ["barra", "Barra"], ["minimalista", "Minimalista"], ["virar", "Virar"]].map(([id, lb]) => (
                <button key={id} type="button" onClick={() => set("estilo", id)} className="toque-larg rounded-full px-4 py-2"
                  style={{
                    background: (data.pomo.estilo || "anel") === id ? T.card3 : "transparent",
                    border: `1px solid ${(data.pomo.estilo || "anel") === id ? "transparent" : T.line}`,
                    color: (data.pomo.estilo || "anel") === id ? T.ink : T.dim, fontSize: 14,
                    fontWeight: (data.pomo.estilo || "anel") === id ? 700 : 500, cursor: "pointer",
                  }}>{lb}</button>
              ))}
            </div>
            <div className="col-span-2 lg:col-span-4 pt-5" style={{ borderTop: `1px solid ${T.line}` }}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <Paleta titulo="Cor do foco" valor={data.pomo.corFoco} onPick={(c) => set("corFoco", c)} />
                <Paleta titulo="Cor das pausas" valor={data.pomo.corPausa} onPick={(c) => set("corPausa", c)} />
              </div>
            </div>
          </div>
        ) : null}
      </Card>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   11 · HOJE
   ═══════════════════════════════════════════════════════════════════ */

function SessionRow({ s, onDel, showDate }) {
  const pct = s.questions > 0 ? Math.round(((s.correct || 0) / s.questions) * 100) : null;
  return (
    <div className="flex items-center gap-3 rounded-2xl px-4 py-3" style={{ background: T.card2 }}>
      <span style={{ width: 3, height: 26, borderRadius: 3, background: aColor(s.area), flexShrink: 0 }} />
      <div className="flex-1 min-w-0">
        {/* O título quebra em duas linhas em vez de virar "HIV e AIDS: Da P…":
            no celular, o que identifica o lançamento é justamente o título. */}
        <div style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.3, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{s.topic}</div>
        <Mini style={{ marginTop: 1 }}>
          {s.kind}{showDate ? ` · ${brDate(s.date)}` : ""}{s.questions ? ` · ${s.correct}/${s.questions}` : ""}{s.notes ? ` · ${s.notes}` : ""}
        </Mini>
      </div>
      {pct !== null ? <Num size={13.5} weight={600} color={pct >= 80 ? T.ok : pct >= 61 ? T.warn : T.bad}>{pct}%</Num> : null}
      {/* Lançamento só de questões não tem tempo: "0min" era ruído. */}
      {s.minutes > 0 ? <Num size={14} color={T.dim} weight={500}>{fmtMin(s.minutes)}</Num> : null}
      {onDel ? (
        <button type="button" onClick={onDel} aria-label="Excluir" className="toque flex items-center justify-center"
          style={{ background: "none", border: "none", color: T.ghost, cursor: "pointer", flexShrink: 0 }}><X size={14} /></button>
      ) : null}
    </div>
  );
}

function LogForm({ today, addSession, notify, onDone }) {
  const [f, setF] = useState({ subjectId: null, free: "", date: today, kind: KINDS[0], h: "", m: "", q: "", c: "", notes: "" });
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const mins = (Number(f.h) || 0) * 60 + (Number(f.m) || 0);
  const q = Number(f.q) || 0, ok = Number(f.c) || 0;
  const ativo = useAtivo();

  const save = () => {
    const subj = f.subjectId ? ativo.byId[f.subjectId] : null;
    const topic = subj ? subj.title : f.free.trim();
    if (!topic) return notify("Escolha uma matéria ou escreva um tema.");
    if (mins < 1) return notify("Informe o tempo estudado.");
    if (q > 0 && ok > q) return notify("Acertos não podem passar do total de questões.");
    addSession({
      id: uid(), date: f.date, subjectId: f.subjectId, area: subj ? subj.area : null,
      topic, kind: f.kind, minutes: mins, questions: q, correct: Math.min(ok, q),
      notes: f.notes.trim(), createdAt: Date.now(),
    });
    notify(`${fmtMin(mins)} registrados.`);
    setF((p) => ({ ...p, free: "", h: "", m: "", q: "", c: "", notes: "" }));
    if (onDone) onDone();
  };

  return (
    <div className="flex flex-col gap-4">
      <Field label="Matéria do cronograma"><SubjectPicker value={f.subjectId} onChange={(v) => set("subjectId", v)} /></Field>
      {!f.subjectId ? (
        <Field label="Ou um tema fora do cronograma">
          <TextInput value={f.free} placeholder="Ex.: sedação paliativa" onChange={(e) => set("free", e.target.value)} />
        </Field>
      ) : null}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        <Field label="Data"><TextInput type="date" value={f.date} onChange={(e) => set("date", e.target.value)} /></Field>
        <Field label="Tipo"><Select value={f.kind} onChange={(e) => set("kind", e.target.value)}>{KINDS.map((k) => <option key={k} value={k}>{k}</option>)}</Select></Field>
        <Field label="Observação"><TextInput value={f.notes} placeholder="opcional" onChange={(e) => set("notes", e.target.value)} /></Field>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <NumBox label="Horas" value={f.h} placeholder="0" onChange={(v) => set("h", v)} />
        <NumBox label="Minutos" value={f.m} placeholder="45" onChange={(v) => set("m", v)} />
        <NumBox label="Questões" value={f.q} placeholder="0" onChange={(v) => set("q", v)} />
        <NumBox label="Acertos" value={f.c} placeholder="0" onChange={(v) => set("c", v)} />
      </div>
      <div className="flex items-center gap-3 flex-wrap">
        <Btn tone="primary" onClick={save}>Salvar sessão</Btn>
        <Label>{mins > 0 ? fmtMin(mins) : "sem tempo"}{q > 0 ? ` · ${Math.round((Math.min(ok, q) / q) * 100)}% de acerto` : ""}</Label>
      </div>
    </div>
  );
}

/* Sem a data da prova, o painel não sabe o prazo: a projeção de ritmo
   some, a mentora monta o plano no escuro e o teste de memória pergunta o
   que podia saber. É um campo só, pedido onde a pessoa já está. */
function PedirDataDaProva({ data, setData, notify }) {
  const [dia, setDia] = useState("");
  const [fechado, setFechado] = useState(false);
  if (fechado || (data.profile && data.profile.examDate)) return null;
  const valido = /^\d{4}-\d{2}-\d{2}$/.test(dia) && dia > todayISO();
  return (
    <div data-teste="pedir-data-prova">
    <Card className="px-5 sm:px-6 py-5">
      <div className="flex items-start justify-between gap-3">
        <H size={17} color="var(--neon2)" icon={<Flag size={15} />}>Quando é a sua prova?</H>
        <button type="button" aria-label="Agora não" title="Agora não" onClick={() => setFechado(true)}
          className="toque flex items-center justify-center"
          style={{ background: "none", border: "none", color: T.ghost, cursor: "pointer", flexShrink: 0 }}><X size={15} /></button>
      </div>
      <Mini style={{ marginTop: 8, lineHeight: 1.6, display: "block" }}>
        Com a data, o painel diz se o seu ritmo fecha o cronograma a tempo, e a mentora monta o plano com o prazo certo.
      </Mini>
      <div className="mt-3 flex items-center gap-2 flex-wrap">
        <TextInput type="date" aria-label="Data da prova" value={dia} min={todayISO()}
          onChange={(e) => setDia(e.target.value)} style={{ width: 190 }} />
        <Btn tone="primary" disabled={!valido}
          onClick={() => {
            setData((p) => ({ ...p, profile: { ...p.profile, examDate: dia } }));
            notify(`Data da prova guardada: faltam ${diffDays(todayISO(), dia)} dias.`);
          }}>guardar</Btn>
      </div>
    </Card>
    </div>
  );
}

/* Tela de celular (mais estreita que o "estreita" do menu, que inclui
   tablet): onde duas colunas ficam apertadas de verdade. */
function useTelaDeCelular() {
  const [celular, setCelular] = useState(() => typeof window !== "undefined" && window.innerWidth < 480);
  useEffect(() => {
    const medir = () => setCelular(window.innerWidth < 480);
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, []);
  return celular;
}

function Hoje({ data, setData, today, minToday, minWeek, qWeek, streak, late, filaRevisao = [], revisadasHoje = 0, done, bonusDone, addSession, delSession, notify, go, blocosHoje, projecao, pro, verPlanos, cartoesHoje, verMeuPlano, plano, emTeste, testeAcabou }) {
  const [openLog, setOpenLog] = useState(false);
  const [newTask, setNewTask] = useState("");
  const ativo = useAtivo();
  const todaySessions = data.sessions.filter((s) => s.date === today);
  const openTasks = data.tasks.filter((t) => !t.done).length;

  const addTask = () => {
    const t = newTask.trim();
    if (!t) return;
    setData((p) => ({ ...p, tasks: [{ id: uid(), text: t, done: false }, ...p.tasks] }));
    setNewTask("");
  };

  const cMin = useContagem(minToday);
  const cSem = useContagem(minWeek);
  const cQ = useContagem(qWeek);
  const cSeq = useContagem(streak);
  const celular = useTelaDeCelular();

  const stats = [
    { v: fmtMin(cMin), pct: (minToday / data.goals.daily) * 100, l: "hoje", sub: `meta ${fmtMin(data.goals.daily)}`, c: "var(--a-CL)" },
    { v: fmtMin(cSem), pct: (minWeek / data.goals.weekly) * 100, l: "na semana", sub: `meta ${fmtMin(data.goals.weekly)}`, c: "var(--a-GO)" },
    { v: String(Math.round(cQ)), pct: (qWeek / data.goals.questions) * 100, l: "questões", sub: `meta ${data.goals.questions}`, c: "var(--a-CI)" },
    { v: `${Math.round(cSeq)}d`, pct: Math.min(100, streak * 10), l: "seguidos", sub: streak > 0 ? "sem falhar" : "comece hoje", c: "var(--warn)" },
  ];

  return (
    <div className="flex flex-col gap-5">
      {/* O dia em uma olhada, como a "Visão geral" da Easy: a saudação, o
          quanto já foi, e as atividades com o botão para ir fazer. */}
      <PainelDoDia {...{ data, today, minToday, late, blocosHoje, cartoesHoje, go }} />
      <PedirDataDaProva data={data} setData={setData} notify={notify} />
      {/* O plano pronto que a pessoa mandou (Meu plano): o que ele pede hoje. */}
      {verMeuPlano && data.planoArquivo ? <PlanoDeHoje data={data} setData={setData} today={today} onAbrir={() => go("meuplano")} /> : null}
      {/* um motivo do painel de motivação por dia, para lembrar por quê */}
      <MotivoDoDia data={data} today={today} go={go} />

      <Card className="px-6 sm:px-8 py-7" brilho="var(--neon)" tilt>
        {/* No celular o anel encolhe e o texto ganha a largura que sobra:
            com o anel grande, "questões" e "seguidos" passavam por cima do
            anel vizinho e saíam do cartão. */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-y-7" style={{ columnGap: celular ? 12 : 24 }}>
          {stats.map((s, i) => (
            <div key={s.l} className="flex items-center min-w-0" style={{ gap: celular ? 10 : 14 }}>
              <Medidor pct={s.pct} cor={s.c} tamanho={celular ? 52 : 76} largura={celular ? 5 : 6} atraso={i * 130}>
                <span style={{ fontFamily: F_MONO, fontSize: celular ? 11.5 : 14, fontWeight: 700, color: s.c }}>
                  {Math.round(Math.min(999, s.pct))}%
                </span>
              </Medidor>
              <div className="min-w-0">
                <Num size={celular ? 20 : 26} weight={700} color={T.ink}>{s.v}</Num>
                <Label style={{ marginTop: 2, ...(celular ? { letterSpacing: "0.06em", fontSize: 10.5 } : {}) }}>{s.l}</Label>
                <Mini style={{ marginTop: 1 }}>{s.sub}</Mini>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-7 pt-6 flex flex-wrap items-center gap-x-8 gap-y-4" style={{ borderTop: `1px solid ${T.line}` }}>
          <div className="flex items-baseline gap-2.5">
            <Num size={24} color="var(--a-PR)">{done}<span style={{ fontSize: 16, color: T.faint }}>/{ativo.lista.length}</span></Num>
            <Label>aulas principais</Label>
          </div>
          <div className="flex items-baseline gap-2.5">
            <Num size={24} color="var(--a-PE)">{bonusDone}<span style={{ fontSize: 16, color: T.faint }}>/{ativo.totalBonus}</span></Num>
            <Label>tópicos</Label>
          </div>
          <div className="flex-1" style={{ minWidth: 160 }}>
            <Track pct={((done + bonusDone) / (ativo.lista.length + ativo.totalBonus)) * 100} color={T.ok} />
          </div>
        </div>
      </Card>

      {projecao ? (
        <Card className="px-6 py-6" brilho="var(--neon2)" tilt>
          <H color="var(--neon2)" icon={<Zap size={16} />}>Ritmo e projeção</H>
          <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div className="flex items-center gap-3.5">
              <Medidor pct={projecao.pctCurso} cor="var(--neon2)" tamanho={84} largura={7}>
                <span style={{ fontFamily: F_MONO, fontSize: 15, fontWeight: 700, color: "var(--neon2)" }}>
                  {Math.round(projecao.pctCurso)}%
                </span>
              </Medidor>
              <div>
                <Num size={20} weight={700}>{projecao.feitas}<span style={{ fontSize: 14, color: T.faint }}>/{projecao.total}</span></Num>
                <Label style={{ marginTop: 2 }}>do cronograma</Label>
                <Mini style={{ marginTop: 1 }}>{projecao.faltam} aulas restantes</Mini>
              </div>
            </div>
            <div>
              <Num size={22} weight={700} color="var(--a-GO)">{projecao.porSemana.toFixed(1)}</Num>
              <Label style={{ marginTop: 4 }}>aulas por semana</Label>
              <Mini style={{ marginTop: 2 }}>seu ritmo nas últimas 4 semanas</Mini>
            </div>
            <div>
              <Num size={22} weight={700} color={projecao.folga >= 0 ? T.ok : T.bad}>
                {projecao.precisa.toFixed(1)}
              </Num>
              <Label style={{ marginTop: 4 }}>o ritmo necessário</Label>
              <Mini style={{ marginTop: 2 }}>para fechar antes da prova</Mini>
            </div>
          </div>
          <div className="mt-5 pt-5" style={{ borderTop: `1px solid ${T.line}` }}>
            <Mini style={{ lineHeight: 1.7 }}>{projecao.frase}</Mini>
          </div>
        </Card>
      ) : null}

      {emTeste ? (
        <div data-teste="banner-teste"><Card className="px-6 py-5" brilho="var(--ok)">
          <div className="flex items-center gap-4 flex-wrap">
            <span className="flex items-center justify-center rounded-full" style={{ width: 42, height: 42, background: soft("var(--ok)", 16), color: T.ok, flexShrink: 0 }}>
              <Sparkles size={19} />
            </span>
            <div className="flex-1" style={{ minWidth: 200 }}>
              <div style={{ fontSize: 15.5, fontWeight: 700, color: T.ink }}>
                Teste grátis com todas as funções liberadas · {faltaDoTeste(plano.ate)}
              </div>
              <Mini style={{ marginTop: 3, lineHeight: 1.55 }}>
                Todas as funções do site estão abertas até {diaDoFim(plano.ate)}, sem cobrança. Depois você decide se assina.
              </Mini>
            </div>
            <Btn tone="quiet" onClick={verPlanos}>Ver planos</Btn>
          </div>
        </Card></div>
      ) : !pro ? (
        <Card className="px-6 py-5" brilho="var(--neon2)">
          <div className="flex items-center gap-4 flex-wrap">
            <span className="flex items-center justify-center rounded-full" style={{ width: 42, height: 42, background: soft("var(--neon2)", 16), color: "var(--neon2)", flexShrink: 0 }}>
              <Cadeado tamanho={19} />
            </span>
            <div className="flex-1" style={{ minWidth: 200 }}>
              <div style={{ fontSize: 15.5, fontWeight: 700, color: T.ink }}>
                {testeAcabou ? "Seu teste grátis acabou" : "Você está na versão gratuita"}
              </div>
              <Mini style={{ marginTop: 3, lineHeight: 1.55 }}>
                {testeAcabou
                  ? `Os ${DIAS_TESTE} dias com todas as funções liberadas terminaram, e seus dados continuam aqui. Para voltar a usar tudo, escolha um plano.`
                  : "Especialidades, assistente, rotina e sincronização entram no plano completo."}
              </Mini>
            </div>
            <Btn tone="primary" onClick={verPlanos}>Ver planos</Btn>
          </div>
        </Card>
      ) : null}

      {blocosHoje.length ? (
        <Card className="px-6 py-6">
          <div className="flex items-center justify-between">
            <H color="var(--a-PE)" icon={<CalendarDays size={16} />}>Sua agenda de hoje</H>
            <Btn size="sm" tone="outline" onClick={() => go("rotina")}>ver a semana <ChevronRight size={13} /></Btn>
          </div>
          <div className="mt-4 flex flex-col gap-2">
            {blocosHoje.map((b) => (
              <div key={b.id} className="flex items-center gap-3 rounded-2xl px-4 py-3 flex-wrap" style={{ background: T.card2 }}>
                <span style={{ width: 3, height: 26, borderRadius: 3, background: BLOCKS[b.type] || T.faint, flexShrink: 0 }} />
                <Num size={13} color={T.dim} weight={600}>{b.start}</Num>
                {/* 150 de base: no celular o título fica com a linha e o botão
                    Iniciar desce, em vez de o título quebrar em cinco linhas. */}
                <div className="min-w-0" style={{ flex: "1 1 150px" }}>
                  <div style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.3 }}>{b.label}</div>
                  <Mini style={{ marginTop: 1 }}>{b.type} · até {b.end}</Mini>
                </div>
                {!(data.blocos || {})[`${b.id}|${today}`]
                  ? <BotaoIniciarBloco b={b} iso={today} compacto />
                  : <Mini style={{ color: T.ok, flexShrink: 0 }}>cumprido</Mini>}
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      {pro ? <PlannerEmHoje data={data} today={today} onAbrir={() => go("planner")} /> : null}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
        <Card className="px-6 py-6 lg:col-span-3">
          <div className="flex items-center justify-between">
            <H color="var(--warn)" icon={<RotateCcw size={16} />}>Para revisar hoje</H>
            {late.length ? <Btn size="sm" tone="outline" onClick={() => go("revisoes")}>revisar <ChevronRight size={13} /></Btn> : null}
          </div>
          {/* ── o convite para ligar o lembrete ──────────────────────────
            * Fica aqui, e não escondido em Configurações, porque é aqui
            * que ele faz sentido: ao lado da revisão que já está atrasada.
            * Aparece uma vez por dia no máximo, e só com revisão atrasada
            * de verdade. Convite que aparece sempre vira paisagem, e o
            * navegador guarda para sempre quem clicou em "não". */}
          <ConviteLembrete data={data} setData={setData} notify={notify} quantas={late.length} />

          {late.length === 0 ? (
            <Blank icon={<Check size={24} />} title="Nada atrasado" hint="Todos os degraus estão dentro do prazo." />
          ) : (() => {
            /* A cota do dia, e não a lista inteira: com meses de atraso, a
               lista inteira só desanima. O resto está na aba Revisões. */
            const cota = cotaDeRevisao((data.revisao || {}).cota);
            const alvo = Math.min(cota, revisadasHoje + filaRevisao.length);
            const deHoje = filaRevisao.slice(0, Math.max(0, alvo - revisadasHoje));
            return (
              <div className="mt-4 flex flex-col gap-2.5">
                <Mini style={{ paddingLeft: 4 }}>
                  {Math.min(revisadasHoje, alvo)} de {alvo} aula{alvo === 1 ? "" : "s"} hoje · {filaRevisao.length} na fila
                </Mini>
                {deHoje.length === 0 ? (
                  <div className="rounded-2xl px-4 py-3" style={{ background: soft("var(--ok)", 12), color: T.ink, fontSize: 14.5 }}>
                    Cota de hoje cumprida.
                  </div>
                ) : deHoje.map((r) => (
                  <button key={r.id} type="button" onClick={() => go("revisoes")}
                    className="flex items-center gap-3 rounded-2xl px-4 py-3 text-left"
                    style={{ background: T.card2, border: "none", cursor: "pointer", color: T.ink, width: "100%" }}>
                    <span style={{ width: 3, alignSelf: "stretch", minHeight: 26, borderRadius: 3, background: aColor(r.area), flexShrink: 0 }} />
                    <div className="flex-1 min-w-0">
                      <div style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.35 }}>{r.title}</div>
                      <Mini style={{ marginTop: 1 }}>{ativo.byId[r.id] ? ativo.byId[r.id].esp : ""}</Mini>
                    </div>
                    <Num size={13} color={T.warn} weight={600}>{r.overdueBy > 0 ? `${r.overdueBy}d` : "hoje"}</Num>
                  </button>
                ))}
              </div>
            );
          })()}
        </Card>

        <Card className="px-6 py-6 lg:col-span-2">
          <div className="flex items-center justify-between">
            <H color="var(--a-GO)" icon={<ListChecks size={16} />}>Pendências</H>
            <Label>{openTasks} aberta{openTasks === 1 ? "" : "s"}</Label>
          </div>

          {cartoesHoje ? (
            <button type="button" onClick={() => go("cartoes")}
              className="mt-4 flex items-center gap-3 rounded-2xl px-4 py-3 w-full brilhar"
              style={{ background: soft("var(--neon)", 12), border: `1px solid ${soft("var(--neon)", 30)}`, cursor: "pointer", textAlign: "left" }}>
              <Layers size={16} style={{ color: "var(--neon)", flexShrink: 0 }} />
              <span className="flex-1 min-w-0" style={{ fontSize: 14.5, fontWeight: 600, color: T.ink }}>
                {cartoesHoje} flashcard{cartoesHoje === 1 ? "" : "s"} para hoje
              </span>
              <ChevronRight size={15} style={{ color: T.faint, flexShrink: 0 }} />
            </button>
          ) : null}

          <div className="mt-4 flex gap-2">
            <TextInput value={newTask} placeholder="Anotar" onChange={(e) => setNewTask(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") addTask(); }} />
            <Btn onClick={addTask} title="Anotar tarefa"><Plus size={15} /></Btn>
          </div>
          {data.tasks.length === 0 ? (
            <Blank icon={<ListChecks size={22} />} title="Lista limpa" hint="O que não pode escapar desta semana." />
          ) : (
            <div className="mt-3 flex flex-col gap-1.5" style={{ maxHeight: 300, overflowY: "auto" }}>
              {data.tasks.map((t) => (
                <div key={t.id} className="flex items-center gap-3 rounded-2xl px-3.5 py-2.5" style={{ background: T.card2 }}>
                  <Tick on={t.done} size={19} label={t.done ? "Reabrir" : "Concluir"}
                    onClick={() => setData((p) => ({ ...p, tasks: p.tasks.map((x) => x.id === t.id ? { ...x, done: !x.done } : x) }))} />
                  <span className="flex-1 min-w-0" style={{ fontSize: 14.5, color: t.done ? T.faint : T.ink, textDecoration: t.done ? "line-through" : "none" }}>{t.text}</span>
                  <button type="button" aria-label="Excluir" className="toque"
                    onClick={() => setData((p) => ({ ...p, tasks: p.tasks.filter((x) => x.id !== t.id) }))}
                    style={{ background: "none", border: "none", color: T.ghost, cursor: "pointer" }}><Trash2 size={13} /></button>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card className="px-6 py-6">
        <div className="flex items-center justify-between">
          <H color="var(--a-CL)" icon={<Coffee size={16} />}>Sessões de hoje</H>
          <Btn size="sm" onClick={() => setOpenLog((v) => !v)}><Plus size={14} /> Lançar à mão</Btn>
        </div>
        {openLog ? (
          <div className="mt-5 pt-5" style={{ borderTop: `1px solid ${T.line}` }}>
            <LogForm today={today} addSession={addSession} notify={notify} onDone={() => setOpenLog(false)} />
          </div>
        ) : null}
        {todaySessions.length === 0 ? (
          <Blank icon={<Coffee size={24} />} title="Ainda nada hoje" hint="Use o cronômetro na aba Foco ou lance a sessão aqui." />
        ) : (
          <div className="mt-4 flex flex-col gap-2">
            {todaySessions.map((s) => <SessionRow key={s.id} s={s} onDel={() => delSession(s.id)} />)}
          </div>
        )}
      </Card>
    </div>
  );
}
