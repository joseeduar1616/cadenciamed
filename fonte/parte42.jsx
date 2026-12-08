/* ───────────────────────── aba Ativo ─────────────────────────
 *
 * O Estudo ativo é um aplicativo pronto, de página única, que mora em
 * fonte/ativo/ e vai ao ar como arquivo em /ativo/ (index.html + data.json).
 * Aqui ele aparece dentro do Cadência num quadro (iframe) de mesma origem.
 * Ele não foi reescrito: a aba só entrega a ele três coisas.
 *
 *   1. A conta. O Ativo guardava o progresso num banco que só existe
 *      dentro do Claude. Aqui quem tem login e Firestore é o Cadência,
 *      então a aba entrega uma ponte com get() e set(), na mesma forma do
 *      documento que ele já usava. O progresso fica em
 *      usuarios/{uid}/ativo/progresso, um documento por pessoa. Sem conta,
 *      o Ativo segue guardando só no aparelho, como já fazia.
 *   2. O tema. O Ativo aceita data-theme="light" ou "dark" no <html>
 *      dele; a aba escreve ali o tema escolhido no Cadência.
 *   3. A altura. O quadro ocupa o que sobra da tela e rola por dentro: o
 *      Ativo tem barra presa no topo e janelas fixas que dependem disso.
 *
 * O conteúdo das aulas é arquivo estático: quem tiver o endereço abre.
 * Por isso a aba é de todos, e não promete uma trava que não existiria.
 */
const AVISO_DO_ATIVO = "Conteúdo de revisão baseado nas diretrizes vigentes. Não é material oficial de nenhum curso preparatório.";
const TETO_PROGRESSO_ATIVO = 200000;
const ROTA_PRONTO_SOCORRO = "/api/pronto-socorro";

/* A ponte da conta. Devolve null sem login, e o Ativo entende isso como
   "guarde só neste aparelho". */
function ponteDoAtivo(usuario, sdk) {
  if (!usuario || !usuario.uid || !sdk || !sdk.F || !sdk.db) return null;
  const ref = sdk.F.doc(sdk.db, "usuarios", usuario.uid, "ativo", "progresso");
  return {
    uid: usuario.uid,
    get: () => sdk.F.getDoc(ref).then((s) => {
      const existe = !!(s && s.exists());
      return { exists: existe, data: () => (existe ? s.data() : {}) };
    }),
    set: (d) => {
      /* Passa pelo JSON de propósito: o objeto nasce em outra janela (a do
         quadro), e o Firestore só aceita objeto simples desta. De quebra
         tira undefined, que ele recusa. */
      const texto = JSON.stringify(d || {});
      if (texto.length > TETO_PROGRESSO_ATIVO) return Promise.reject(new Error("progresso grande demais"));
      return sdk.F.setDoc(ref, JSON.parse(texto));
    },
    /* O ranking do jogo. Quem confere a pessoa e faz a conta dos pontos é
       o servidor (/api/pronto-socorro); daqui só vai o pedido e o token. */
    ranking: async (pedido) => {
      let token = "";
      try { if (sdk.auth && sdk.auth.currentUser) token = await sdk.auth.currentUser.getIdToken(); } catch (e) { /* sem token */ }
      if (!token) return { erro: "Entre na sua conta para usar o ranking." };
      const corpo = JSON.parse(JSON.stringify(pedido || {}));
      const { dados, erro } = await chamarApi(ROTA_PRONTO_SOCORRO, { ...corpo, token }, "O ranking");
      return erro ? { erro } : dados;
    },
  };
}

/* O plantão de hoje, lido do que o jogo guarda no aparelho (mesma origem,
   chave "mpa1"). Só para a chamada da página inicial dizer onde a pessoa
   está; se não der para ler, a chamada aparece sem o número. */
function plantaoDoProntoSocorro(hoje) {
  try {
    const g = JSON.parse(window.localStorage.getItem("mpa1") || "null");
    const p = g && g.M && g.M.pl;
    if (!p || p.d !== hoje) return null;
    return { feitos: Array.isArray(p.ids) ? p.ids.length : 0, alvo: Number(p.alvo) || 12, fechados: Number(p.n) || 0, fim: !!p.fim };
  } catch (e) { return null; }
}

/* A chamada do Pronto-socorro, no alto da página inicial. */
function DestaqueDoProntoSocorro({ today, onAbrir }) {
  const p = useMemo(() => plantaoDoProntoSocorro(today), [today]);
  const frase = !p || (!p.feitos && !p.fechados)
    ? "Tem paciente na sala de espera. Atenda os casos do plantão de hoje e veja a correção do professor."
    : p.fim ? `Plantão de hoje cumprido: ${p.fechados} fechado${p.fechados === 1 ? "" : "s"}. Dá para pegar um extra.`
      : p.feitos >= p.alvo ? "Plantão fechado. O colega do próximo turno ofereceu o dele."
        : `Você atendeu ${p.feitos} de ${p.alvo} pacientes do plantão de hoje.`;
  return (
    <div data-teste="destaque-ps" className="rounded-3xl px-5 sm:px-7 py-5"
      style={{
        background: `linear-gradient(105deg, ${soft("var(--bad)", 22)}, ${soft("var(--neon2)", 18)} 70%)`,
        border: `1px solid ${soft("var(--bad)", 45)}`,
      }}>
      <div className="flex items-center gap-4 flex-wrap">
        <span className="flex items-center justify-center rounded-2xl" aria-hidden="true"
          style={{ width: 52, height: 52, flexShrink: 0, background: soft("var(--bad)", 26), color: "var(--bad)" }}><Siren size={26} /></span>
        <div style={{ flex: "1 1 220px", minWidth: 0 }}>
          <Label style={{ color: T.ink }}>Plantão de hoje</Label>
          <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: "-0.01em", color: T.ink, marginTop: 2 }}>Pronto-socorro</div>
          <Texto style={{ margin: "4px 0 0", color: T.ink }}>{frase}</Texto>
        </div>
        <Btn tone="primary" onClick={onAbrir}>Entrar no plantão <ChevronRight size={15} /></Btn>
      </div>
    </div>
  );
}

function AbaAtivo({ nuvem, tema, estreita }) {
  const quadro = useRef(null);
  const caixa = useRef(null);
  const palco = useRef(null);
  const [pronto, setPronto] = useState(false);
  const [cheia, setCheia] = useState(false);
  const nativa = useRef(false);
  const [altura, setAltura] = useState(640);
  const deArquivo = typeof window !== "undefined" && window.location.protocol === "file:";

  const uid = nuvem && nuvem.usuario ? nuvem.usuario.uid : "";
  const sdk = nuvem ? nuvem.sdk : null;
  const ponte = useMemo(() => ponteDoAtivo(uid ? { uid } : null, sdk), [uid, sdk]);
  const ponteRef = useRef(ponte);
  ponteRef.current = ponte;

  /* O Ativo pergunta a conta quando termina de carregar as aulas... */
  useEffect(() => {
    window.__cadenciaAtivo = () => ponteRef.current;
    return () => { window.__cadenciaAtivo = null; };
  }, []);
  /* ...e é avisado quando ela muda com a aba já aberta (o login que
     termina depois, ou sair da conta). */
  useEffect(() => {
    if (!pronto) return;
    try {
      const w = quadro.current && quadro.current.contentWindow;
      if (w && typeof w.__ativoConta === "function") w.__ativoConta(ponte);
    } catch (e) { /* quadro de outra origem: fica no aparelho */ }
  }, [ponte, pronto]);

  const pintar = () => {
    try {
      const d = quadro.current && quadro.current.contentDocument;
      if (d && d.documentElement) d.documentElement.setAttribute("data-theme", tema === "light" ? "light" : "dark");
    } catch (e) { /* idem */ }
  };
  useEffect(pintar, [tema, pronto]);

  /* O que sobra da tela abaixo do cabeçalho, com um piso: quando o
     cabeçalho é alto (computador) ou há um aviso em cima, o quadro passa
     um pouco da dobra em vez de virar uma fresta. A medida é refeita
     quando a página muda de tamanho (um aviso que some, a tela que gira). */
  useEffect(() => {
    const medir = () => {
      const el = caixa.current;
      if (!el) return;
      const topo = el.getBoundingClientRect().top + window.scrollY;
      const cabe = Math.round(window.innerHeight - topo - 12);
      const piso = Math.min(window.innerHeight - 24, estreita ? 620 : 720);
      setAltura(Math.max(cabe, piso));
    };
    medir();
    window.addEventListener("resize", medir);
    const olho = typeof ResizeObserver !== "undefined" ? new ResizeObserver(medir) : null;
    if (olho) olho.observe(document.body);
    return () => { window.removeEventListener("resize", medir); if (olho) olho.disconnect(); };
  }, [estreita]);

  /* Tela cheia. O quadro não sai do lugar: mudar o iframe de pai (um
     portal, por exemplo) recarregaria o jogo e perderia o atendimento em
     andamento. Quem cresce é a moldura em volta dele, que pede a tela cheia
     do navegador quando ele deixa. No iPhone, que não deixa, a moldura cobre
     a página. Sair pelo Esc do navegador também sai daqui. */
  const entrarNaTelaCheia = () => {
    setCheia(true);
    try {
      const el = palco.current;
      const pedir = el && (el.requestFullscreen || el.webkitRequestFullscreen);
      if (pedir && !document.fullscreenElement) {
        const r = pedir.call(el);
        if (r && r.then) r.then(() => { nativa.current = true; }, () => { nativa.current = false; });
        else nativa.current = true;
      }
    } catch (e) { /* sem suporte: fica a tela cheia da página */ }
  };
  const sairDaTelaCheia = () => {
    setCheia(false);
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        const r = document.exitFullscreen();
        if (r && r.catch) r.catch(() => {});
      } else if (document.webkitFullscreenElement && document.webkitExitFullscreen) document.webkitExitFullscreen();
    } catch (e) { /* segue */ }
    nativa.current = false;
  };
  useEffect(() => {
    if (!cheia) return undefined;
    const saiu = () => {
      if (nativa.current && !document.fullscreenElement && !document.webkitFullscreenElement) { nativa.current = false; setCheia(false); }
    };
    const esc = (e) => { if (e.key === "Escape") sairDaTelaCheia(); };
    let janela = null;
    try { janela = quadro.current && quadro.current.contentWindow; } catch (e) { janela = null; }
    document.addEventListener("fullscreenchange", saiu);
    document.addEventListener("webkitfullscreenchange", saiu);
    window.addEventListener("keydown", esc);
    try { if (janela) janela.addEventListener("keydown", esc); } catch (e) { /* outra origem */ }
    const rolagem = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("fullscreenchange", saiu);
      document.removeEventListener("webkitfullscreenchange", saiu);
      window.removeEventListener("keydown", esc);
      try { if (janela) janela.removeEventListener("keydown", esc); } catch (e) { /* idem */ }
      document.body.style.overflow = rolagem;
    };
  }, [cheia]);

  const botaoTelaCheia = (
    <button type="button" data-teste="ps-tela-cheia" onClick={cheia ? sairDaTelaCheia : entrarNaTelaCheia}
      aria-label={cheia ? "Sair da tela cheia" : "Abrir o Pronto-socorro em tela cheia"}
      style={{ height: 36, borderRadius: 99, padding: "0 14px", border: `1px solid ${T.line}`, background: T.card2, color: T.ink, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 7, fontSize: 14, fontWeight: 600 }}>
      {cheia ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
      {cheia ? "Sair da tela cheia" : "Tela cheia"}
    </button>
  );

  return (
    <div data-teste="aba-ativo">
      {deArquivo ? null : <div className="flex justify-end" style={{ marginBottom: 10 }}>{cheia ? null : botaoTelaCheia}</div>}
      <div ref={palco} data-teste="ps-palco" style={cheia ? {
        position: "fixed", inset: 0, zIndex: 95, display: "flex", flexDirection: "column",
        background: tema === "light" ? "#EDF1EF" : "#0D1413",
        paddingTop: "env(safe-area-inset-top, 0px)", paddingBottom: "env(safe-area-inset-bottom, 0px)",
      } : undefined}>
      {cheia ? (
        <div className="flex items-center justify-between gap-3" style={{ padding: "8px 12px", borderBottom: `1px solid ${T.line}`, flexShrink: 0 }}>
          <span style={{ fontWeight: 800, color: T.ink, fontSize: 15 }}>Pronto-socorro</span>
          {botaoTelaCheia}
        </div>
      ) : null}
      <div ref={caixa} style={cheia ? {
        flex: 1, minHeight: 0, overflow: "hidden", background: tema === "light" ? "#EDF1EF" : "#0D1413",
      } : {
        height: altura, borderRadius: 18, overflow: "hidden",
        border: `1px solid ${T.line}`, background: tema === "light" ? "#EDF1EF" : "#0D1413",
      }}>
        {deArquivo ? (
          <div className="px-6 py-6">
            <Mini>O Ativo abre quando o site é servido por um endereço (http). Aberto direto do arquivo, o navegador não deixa carregar as aulas.</Mini>
          </div>
        ) : (
          <iframe ref={quadro} src="/ativo/" title="Pronto-socorro: atendimentos simulados e revisão ativa das aulas"
            onLoad={() => { pintar(); setPronto(true); }}
            style={{ display: "block", width: "100%", height: "100%", border: 0, opacity: pronto ? 1 : 0, transition: "opacity .2s" }} />
        )}
      </div>
      </div>
      <div data-teste="aviso-ativo" className="text-center" style={{ marginTop: 12 }}>
        <Mini style={{ lineHeight: 1.6 }}>{AVISO_DO_ATIVO}</Mini>
      </div>
    </div>
  );
}
