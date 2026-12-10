/* Pronto-socorro em 3D.
 *
 * Duas vistas, cada uma com o seu WebGL:
 *   sala(el, cfg)  a sala do atendimento: dá para girar, aproximar e tocar no
 *                  monitor, no paciente, no acompanhante e no médico;
 *   corpo(el, cfg) o corpo do exame físico, que gira, com as regiões tocáveis.
 * O jogo chama as duas depois de cada render(): o canvas é reaproveitado
 * (só muda de lugar no DOM), então o WebGL não é recriado a cada toque.
 * As pessoas são feitas aqui mesmo, com formas simples e articulações, nas
 * mesmas cores do desenho 2D (pele, cabelo e roupa vêm do jogo).
 */
import * as THREE from './three.module.min.js';
import { OrbitControls } from './OrbitControls.js';

const PARADO = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const cor = (c) => new THREE.Color(c);
const mat = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: cor(c), roughness: 0.62, metalness: 0.02 }, o || {}));

export function suporta() {
  try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); }
  catch (e) { return false; }
}

/* ───────────────────────── pessoas ───────────────────────── */

function capsula(r, comp, m) {
  const g = new THREE.CapsuleGeometry(r, Math.max(0.001, comp), 6, 14);
  const me = new THREE.Mesh(g, m); me.castShadow = true; me.receiveShadow = true; return me;
}
function esfera(r, m, seg) {
  const me = new THREE.Mesh(new THREE.SphereGeometry(r, seg || 24, Math.round((seg || 24) * 0.75)), m);
  me.castShadow = true; return me;
}
/* Um membro: grupo da articulação de cima, com o segmento pendurado para
   baixo, e a articulação de baixo no fim dele. */
function segmento(r, comp, m) {
  const junta = new THREE.Group();
  const osso = capsula(r, comp, m); osso.position.y = -comp / 2 - r * 0.2; junta.add(osso);
  const fim = new THREE.Group(); fim.position.y = -comp - r * 0.4; junta.add(fim);
  junta.userData.fim = fim; junta.userData.osso = osso;
  return junta;
}

/* cfg: { pele, cabelo, roupa, estilo, fem, idade: 'adu'|'cri'|'bebe'|'ido', ges, humor, jaleco, prof, oculos } */
export function pessoa(cfg) {
  const idade = cfg.idade || 'adu', bebe = idade === 'bebe', cri = idade === 'cri';
  const k = bebe ? 0.36 : cri ? 0.68 : 1;            // escala do corpo
  const kc = bebe ? 0.62 : cri ? 0.86 : 1;           // a cabeça encolhe menos
  const mPele = mat(cfg.pele, { roughness: 0.55 });
  const mCabelo = mat(cfg.cabelo, { roughness: 0.85 });
  const mRoupa = mat(cfg.jaleco ? '#F3F6F8' : cfg.roupa);
  const mCalca = mat(cfg.jaleco ? '#2F7F87' : bebe ? cfg.roupa : '#3B4B63');
  const mSapato = mat('#2A2F36', { roughness: 0.4 });
  const raiz = new THREE.Group(); raiz.userData.pessoa = true;
  const quadril = new THREE.Group(); quadril.position.y = 0.92 * k; raiz.add(quadril);
  const partes = {};

  /* tronco por revolução: cintura, peito e ombros */
  const pts = [[0.0, 0], [0.15, 0.0], [0.17, 0.08], [0.155, 0.22], [0.17, 0.36], [cfg.fem ? 0.17 : 0.19, 0.46], [0.17, 0.52], [0.09, 0.56], [0.0, 0.57]]
    .map(([x, y]) => new THREE.Vector2(x * k * (bebe ? 1.35 : 1), y * k));
  const tronco = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), mRoupa);
  tronco.scale.z = 0.72; tronco.castShadow = true; tronco.receiveShadow = true;
  const peito = new THREE.Group(); peito.add(tronco); quadril.add(peito); partes.tronco = tronco;
  if (cfg.fem && !cfg.ges && !bebe && !cri && !cfg.jaleco) [-1, 1].forEach((s) => { const b = esfera(0.065 * k, mRoupa, 16); b.position.set(s * 0.07 * k, 0.4 * k, 0.1 * k); b.scale.set(1, 0.9, 0.8); peito.add(b); });
  if (cfg.ges) { const b = esfera(0.17 * k, mRoupa); b.scale.set(1, 1, 1.15); b.position.set(0, 0.17 * k, 0.11 * k); peito.add(b); partes.barriga = b; }
  if (cfg.jaleco) { // aba do jaleco e estetoscópio
    const aba = new THREE.Mesh(new THREE.CylinderGeometry(0.17 * k, 0.21 * k, 0.32 * k, 24, 1, true), mRoupa);
    aba.scale.z = 0.72; aba.position.y = -0.12 * k; aba.castShadow = true; peito.add(aba);
    const est = new THREE.Mesh(new THREE.TorusGeometry(0.085 * k, 0.012, 8, 24, Math.PI * 1.3), mat('#37474F', { roughness: 0.3 }));
    est.position.set(0, 0.44 * k, 0.1 * k); est.rotation.set(0.25, 0, Math.PI * 1.15); peito.add(est);
  }
  /* bacia (shorts) */
  const bacia = capsula(0.135 * k, 0.12 * k, mCalca); bacia.rotation.z = Math.PI / 2; bacia.scale.set(1, 1, 0.8); bacia.position.y = 0.0; quadril.add(bacia); partes.bacia = bacia;

  /* pescoço e cabeça */
  const pesc = capsula(0.045 * k, 0.05 * k, mPele); pesc.position.y = 0.6 * k; peito.add(pesc);
  const cab = new THREE.Group(); cab.position.y = 0.72 * k + (bebe ? 0.03 : 0); peito.add(cab); partes.cabeca = cab;
  const rc = 0.115 * kc;
  const cranio = esfera(rc, mPele, 32); cranio.scale.set(0.92, 1.05, 0.98); cab.add(cranio); partes.cranio = cranio;
  [-1, 1].forEach((s) => { const o = esfera(rc * 0.18, mPele, 12); o.position.set(s * rc * 0.92, -rc * 0.05, 0); o.scale.z = 0.6; cab.add(o); });
  /* rosto: olhos, sobrancelhas e boca mudam com o humor */
  const mOlho = mat('#1E1A18', { roughness: 0.25 });
  const olhos = [-1, 1].map((s) => { const o = esfera(rc * 0.11, mOlho, 12); o.position.set(s * rc * 0.36, rc * 0.05, rc * 0.9); cab.add(o); return o; });
  const sobr = [-1, 1].map((s) => { const b = new THREE.Mesh(new THREE.BoxGeometry(rc * 0.32, rc * 0.05, rc * 0.05), mCabelo); b.position.set(s * rc * 0.36, rc * 0.3, rc * 0.92); cab.add(b); return b; });
  const boca = new THREE.Mesh(new THREE.TorusGeometry(rc * 0.2, rc * 0.035, 6, 16, Math.PI), mat('#8E3B3B'));
  boca.position.set(0, -rc * 0.35, rc * 0.9); cab.add(boca);
  const nariz = esfera(rc * 0.09, mPele, 10); nariz.position.set(0, -rc * 0.08, rc * 1.0); cab.add(nariz);
  if (cfg.oculos) [-1, 1].forEach((s) => { const l = new THREE.Mesh(new THREE.TorusGeometry(rc * 0.2, rc * 0.03, 6, 18), mat('#2A2F36')); l.position.set(s * rc * 0.36, rc * 0.05, rc * 1.0); cab.add(l); });
  aplicarHumor({ olhos, sobr, boca }, cfg.humor);
  raiz.userData.rosto = { olhos, sobr, boca };

  /* cabelo */
  const est = cfg.estilo || 'short';
  if (est !== 'tuft' && est !== 'cap') {
    const topo = new THREE.Mesh(new THREE.SphereGeometry(rc * 1.04, 32, 20, 0, Math.PI * 2, 0, Math.PI * (est === 'sides' ? 0.3 : 0.47)), mCabelo);
    topo.rotation.x = -0.18; topo.scale.set(0.94, 1.07, 1.0); topo.castShadow = true; cab.add(topo);
    if (est === 'sides') topo.visible = false;
  }
  if (est === 'sides') [-1, 1].forEach((s) => { const l = esfera(rc * 0.35, mCabelo); l.position.set(s * rc * 0.85, rc * 0.05, -rc * 0.2); l.scale.set(0.5, 0.9, 1); cab.add(l); });
  if (est === 'long' || est === 'longcurly') { const c = capsula(rc * 0.78, rc * 1.1, mCabelo); c.position.set(0, -rc * 0.55, -rc * 0.42); c.scale.z = 0.55; cab.add(c); }
  if (est === 'bun') { const c = esfera(rc * 0.42, mCabelo); c.position.set(0, rc * 1.02, -rc * 0.32); cab.add(c); if (cfg.fem) { const r = capsula(rc * 0.5, rc * 0.5, mCabelo); r.position.set(0, -rc * 0.2, -rc * 0.6); r.scale.z = 0.5; cab.add(r); } }
  if (est === 'curly' || est === 'longcurly') for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; const c = esfera(rc * 0.32, mCabelo, 12); c.position.set(Math.cos(a) * rc * 0.75, rc * 0.55 + Math.sin(a * 2) * rc * 0.08, Math.sin(a) * rc * 0.65 - rc * 0.1); cab.add(c); }
  if (est === 'tuft') { const t = new THREE.Mesh(new THREE.ConeGeometry(rc * 0.18, rc * 0.4, 10), mCabelo); t.position.set(0, rc * 1.08, rc * 0.1); t.rotation.x = 0.4; cab.add(t); }
  if (est === 'cap') { const t = new THREE.Mesh(new THREE.SphereGeometry(rc * 1.06, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.45), mRoupa); t.rotation.x = -0.2; cab.add(t); const p = esfera(rc * 0.18, mRoupa); p.position.set(0, rc * 1.08, -rc * 0.1); cab.add(p); }

  /* braços */
  const ombroY = 0.5 * k, ombroX = (cfg.fem ? 0.2 : 0.215) * k * (bebe ? 1.3 : 1);
  const bracos = [-1, 1].map((s) => {
    const ombro = segmento(0.052 * k, 0.24 * k, mRoupa); ombro.position.set(s * ombroX, ombroY, 0); peito.add(ombro);
    const coto = segmento(0.045 * k, 0.22 * k, cfg.jaleco ? mRoupa : mPele); ombro.userData.fim.add(coto);
    const mao = esfera(0.05 * k, mPele, 14); mao.position.y = -0.02 * k; mao.scale.set(0.9, 1.2, 0.7); coto.userData.fim.add(mao);
    ombro.rotation.z = s * 0.12;
    return { ombro, coto, mao };
  });
  /* pernas */
  const pernas = [-1, 1].map((s) => {
    const coxa = segmento(0.072 * k, 0.36 * k, mCalca); coxa.position.set(s * 0.085 * k, -0.04 * k, 0); quadril.add(coxa);
    const canela = segmento(0.058 * k, 0.36 * k, bebe ? mCalca : (cfg.jaleco ? mCalca : mPele)); coxa.userData.fim.add(canela);
    const pe = new THREE.Mesh(new THREE.BoxGeometry(0.09 * k, 0.06 * k, 0.2 * k), bebe ? mPele : mSapato);
    pe.position.set(0, -0.01 * k, 0.05 * k); pe.castShadow = true; canela.userData.fim.add(pe);
    return { coxa, canela, pe };
  });
  raiz.userData.j = { quadril, peito, cab, bracos, pernas, k };
  raiz.userData.partes = partes;
  raiz.userData.mats = { mPele, mRoupa, mCalca };
  raiz.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return raiz;
}

function aplicarHumor(r, humor) {
  const h = humor || 'normal';
  r.boca.rotation.z = (h === 'feliz') ? Math.PI : 0;     // sorriso ou boca para baixo
  r.boca.scale.set(h === 'dor' || h === 'triste' ? 0.8 : 1, h === 'normal' ? 0.35 : 1, 1);
  r.olhos.forEach((o) => o.scale.set(1, h === 'sonolento' || h === 'febril' || h === 'inconsciente' ? 0.25 : h === 'ansioso' ? 1.35 : 1, 1));
  r.sobr.forEach((b, i) => { b.rotation.z = h === 'dor' || h === 'ansioso' ? (i ? -0.35 : 0.35) : h === 'triste' ? (i ? 0.3 : -0.3) : 0; });
}

/* Poses: 'pe', 'sentado', 'deitado', 'aceno', 'segura', 'apresenta' */
function pose(p, nome) {
  const j = p.userData.j; if (!j) return;
  j.bracos.forEach((b, i) => { const s = i ? 1 : -1; b.ombro.rotation.set(0, 0, s * 0.12); b.coto.rotation.set(0, 0, 0); });
  j.pernas.forEach((l) => { l.coxa.rotation.set(0, 0, 0); l.canela.rotation.set(0, 0, 0); });
  j.peito.rotation.set(0, 0, 0); j.cab.rotation.set(0, 0, 0);
  if (nome === 'sentado' || nome === 'deitado') j.pernas.forEach((l) => { l.coxa.rotation.x = -Math.PI / 2; l.canela.rotation.x = Math.PI / 2; });
  if (nome === 'deitado') j.pernas.forEach((l) => { l.coxa.rotation.x = 0; l.canela.rotation.x = 0; });
  if (nome === 'segura') j.bracos.forEach((b, i) => { b.ombro.rotation.x = -0.9; b.coto.rotation.x = -0.9; b.ombro.rotation.z = (i ? 1 : -1) * 0.25; });
  if (nome === 'apresenta') { j.bracos[1].ombro.rotation.set(-0.5, 0, 0.6); j.bracos[1].coto.rotation.x = -0.6; }
  if (nome === 'ausculta') { j.bracos[1].ombro.rotation.set(-1.1, 0, 0.1); j.bracos[1].coto.rotation.x = -0.4; j.peito.rotation.x = 0.18; }
  p.userData.pose = nome;
}

/* ───────────────────────── objetos da sala ───────────────────────── */

function caixa(w, h, d, m, x, y, z) {
  const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); me.position.set(x || 0, y || 0, z || 0);
  me.castShadow = true; me.receiveShadow = true; return me;
}
function arredondado(w, h, d, r, m) {
  const sh = new THREE.Shape(); const x = -w / 2, y = -h / 2;
  sh.moveTo(x + r, y); sh.lineTo(x + w - r, y); sh.quadraticCurveTo(x + w, y, x + w, y + r); sh.lineTo(x + w, y + h - r);
  sh.quadraticCurveTo(x + w, y + h, x + w - r, y + h); sh.lineTo(x + r, y + h); sh.quadraticCurveTo(x, y + h, x, y + h - r);
  sh.lineTo(x, y + r); sh.quadraticCurveTo(x, y, x + r, y);
  const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelThickness: r * 0.5, bevelSize: r * 0.5, bevelSegments: 3 });
  g.translate(0, 0, -d / 2);
  const me = new THREE.Mesh(g, m); me.castShadow = true; me.receiveShadow = true; return me;
}
function texturaTexto(txt, opt) {
  const o = Object.assign({ w: 512, h: 128, fundo: '#FFFFFF', cor: '#2A2F36', tam: 54, peso: 800 }, opt || {});
  const c = document.createElement('canvas'); c.width = o.w; c.height = o.h; const g = c.getContext('2d');
  g.fillStyle = o.fundo; g.fillRect(0, 0, o.w, o.h); g.fillStyle = o.cor; g.font = `${o.peso} ${o.tam}px Inter, system-ui, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, o.w / 2, o.h / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function piso(cor1, cor2) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = cor1; g.fillRect(0, 0, 256, 256); g.strokeStyle = cor2; g.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 4); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/* O monitor desenha o traçado e os sinais vitais num canvas a cada quadro. */
function monitorObj(sv, al) {
  const g = new THREE.Group();
  const c = document.createElement('canvas'); c.width = 512; c.height = 320; const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const corpoM = arredondado(0.62, 0.42, 0.06, 0.03, mat('#2A3138', { roughness: 0.35, metalness: 0.2 }));
  const tela = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.35), new THREE.MeshBasicMaterial({ map: tex }));
  tela.position.z = 0.062; corpoM.add(tela);
  const haste = caixa(0.04, 1.42, 0.04, mat('#9AA7B0', { metalness: 0.6, roughness: 0.3 }), 0, -0.9, -0.02);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.05, 20), mat('#7D8A94', { metalness: 0.5 })); base.position.y = -1.6;
  g.add(corpoM, haste, base); g.userData.alvo = 'monitor';
  [corpoM, tela, haste, base].forEach((m) => { m.userData.alvo = 'monitor'; });
  const fc = parseFloat(sv && sv.fc) || 80, alarme = (al || []).length > 0;
  const nomes = { fc: ['FC', 'bpm'], pa: ['PA', 'mmHg'], fr: ['FR', 'irpm'], sat: ['SpO2', '%'], t: ['T', '°C'] };
  let fase = 0;
  g.userData.atualiza = (dt, tempo) => {
    fase += dt * (fc / 60);
    ctx.fillStyle = '#071210'; ctx.fillRect(0, 0, 512, 320);
    if (alarme && Math.floor(tempo * 2) % 2 === 0) { ctx.strokeStyle = '#FF5C4D'; ctx.lineWidth = 10; ctx.strokeRect(5, 5, 502, 310); }
    ctx.strokeStyle = '#6EF0A6'; ctx.lineWidth = 4; ctx.beginPath();
    for (let x = 0; x <= 512; x += 4) {
      const ph = ((x / 512) * 3 + fase) % 1; let y = 100;
      if (ph > 0.42 && ph < 0.46) y = 100 - (ph - 0.42) * 1800; else if (ph >= 0.46 && ph < 0.5) y = 28 + (ph - 0.46) * 3000; else if (ph >= 0.5 && ph < 0.53) y = 148 - (ph - 0.5) * 1600;
      else if (ph > 0.62 && ph < 0.72) y = 100 - Math.sin((ph - 0.62) / 0.1 * Math.PI) * 14;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.strokeStyle = '#5BC0EB'; ctx.lineWidth = 3; ctx.beginPath();
    for (let x = 0; x <= 512; x += 4) { const ph = ((x / 512) * 3 + fase) % 1; const y = 190 - Math.max(0, Math.sin(ph * Math.PI * 2)) * 22; if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.stroke();
    const ks = ['fc', 'pa', 'fr', 'sat', 't'].filter((k) => sv && sv[k] !== undefined);
    ks.forEach((k, i) => {
      const x = 14 + i * (500 / Math.max(ks.length, 1)), ruim = (al || []).indexOf(k) >= 0;
      ctx.fillStyle = ruim ? '#FF8A7D' : '#9BE8C0'; ctx.font = '600 20px ui-monospace, monospace'; ctx.fillText(nomes[k][0], x, 238);
      ctx.font = '800 34px ui-monospace, monospace'; ctx.fillText(String(sv[k]).replace(' x ', '/'), x, 280);
    });
    tex.needsUpdate = true;
  };
  return g;
}

function maca(mBase) {
  const g = new THREE.Group();
  const metal = mat('#AEB9C2', { metalness: 0.6, roughness: 0.28 });
  const colchao = arredondado(1.9, 0.16, 0.78, 0.06, mat('#E9EEF2'));
  colchao.rotation.x = Math.PI / 2; colchao.position.y = 0.72;
  const lencol = caixa(1.6, 0.02, 0.8, mat('#BFE3E0'), 0.12, 0.81, 0);
  const trav = arredondado(0.42, 0.1, 0.5, 0.04, mat('#FFFFFF')); trav.rotation.x = Math.PI / 2; trav.position.set(-0.68, 0.84, 0); trav.rotation.z = 0.12;
  const estr = caixa(1.9, 0.08, 0.7, mBase || metal, 0, 0.6, 0);
  g.add(colchao, lencol, trav, estr);
  [[-0.85, -0.3], [-0.85, 0.3], [0.85, -0.3], [0.85, 0.3]].forEach(([x, z]) => {
    g.add(caixa(0.05, 0.56, 0.05, metal, x, 0.3, z));
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 16), mat('#2A2F36')); r.rotation.x = Math.PI / 2; r.position.set(x, 0.06, z); g.add(r);
  });
  [-0.4, 0.4].forEach((z) => g.add(caixa(1.2, 0.03, 0.03, metal, 0.1, 0.98, z * 1.05)));
  g.traverse((o) => { o.userData.alvo = o.userData.alvo || 'maca'; });
  return g;
}
function soro() {
  const g = new THREE.Group(); const metal = mat('#AEB9C2', { metalness: 0.6, roughness: 0.3 });
  g.add(caixa(0.03, 1.9, 0.03, metal, 0, 0.95, 0));
  const pe = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 5), metal); pe.position.y = 0.03; g.add(pe);
  const bolsa = arredondado(0.16, 0.26, 0.05, 0.04, new THREE.MeshPhysicalMaterial({ color: '#D7EEF8', transmission: 0.4, roughness: 0.15, transparent: true, opacity: 0.85 }));
  bolsa.position.set(0.06, 1.68, 0); g.add(bolsa);
  const tubo = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0.06, 1.52, 0), new THREE.Vector3(0.2, 1.2, 0.1), new THREE.Vector3(0.5, 0.95, 0.2)]), 20, 0.008, 6), mat('#CFE6F2'));
  g.add(tubo); g.traverse((o) => { o.userData.alvo = 'soro'; }); return g;
}
function planta() {
  const g = new THREE.Group();
  const vaso = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.3, 18), mat('#C97B4A')); vaso.position.y = 0.15; g.add(vaso);
  for (let i = 0; i < 7; i++) { const f = esfera(0.14, mat(i % 2 ? '#4FA36B' : '#3F8F5B'), 12); f.position.set(Math.cos(i) * 0.12, 0.42 + (i % 3) * 0.1, Math.sin(i * 1.7) * 0.12); f.scale.y = 1.3; g.add(f); }
  return g;
}

/* ───────────────────────── motor comum ───────────────────────── */

class Vista {
  constructor(opts) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: !!opts.alpha, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.canvas = this.renderer.domElement; this.canvas.className = 'gl3d';
    this.camera = new THREE.PerspectiveCamera(opts.fov || 40, 1, 0.05, 60);
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true; this.controls.dampingFactor = 0.08; this.controls.enablePan = false;
    this.controls.rotateSpeed = 0.7; this.controls.zoomSpeed = 0.8;
    this.cena = null; this.relogio = new THREE.Clock(); this.ligado = false; this.mexeu = false;
    this.ray = new THREE.Raycaster(); this.mouse = new THREE.Vector2();
    let ini = null;
    this.canvas.addEventListener('pointerdown', (e) => { ini = [e.clientX, e.clientY]; this.mexeu = true; this.ultimoToque = performance.now(); });
    this.canvas.addEventListener('pointerup', (e) => {
      if (!ini || Math.hypot(e.clientX - ini[0], e.clientY - ini[1]) > 6) return; ini = null;
      const r = this.canvas.getBoundingClientRect();
      this.mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      this.ray.setFromCamera(this.mouse, this.camera);
      const hit = this.cena ? this.ray.intersectObjects(this.cena.children, true).find((h) => h.object.userData.alvo) : null;
      if (hit && this.aoTocar) this.aoTocar(hit.object.userData.alvo, hit.object, e);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.aoPassar || e.pointerType === 'touch') return;
      const r = this.canvas.getBoundingClientRect();
      this.mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      this.ray.setFromCamera(this.mouse, this.camera);
      const hit = this.cena ? this.ray.intersectObjects(this.cena.children, true).find((h) => h.object.userData.alvo) : null;
      this.aoPassar(hit ? hit.object.userData.alvo : null); this.canvas.style.cursor = hit ? 'pointer' : 'grab';
    });
    this.loop = this.loop.bind(this);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && this.ligado) this.relogio.getDelta(); });
  }
  prender(el) {
    if (this.canvas.parentNode !== el) el.appendChild(this.canvas);
    this.el = el; this.medir();
    if (!this.ro) { this.ro = new ResizeObserver(() => this.medir()); }
    this.ro.disconnect(); this.ro.observe(el);
    /* fora da tela, não desenha */
    if (!this.io && 'IntersectionObserver' in window) this.io = new IntersectionObserver((es) => { this.visivel = es.some((x) => x.isIntersecting); });
    if (this.io) { this.io.disconnect(); this.visivel = true; this.io.observe(el); }
    if (!this.ligado) { this.ligado = true; this.relogio.getDelta(); requestAnimationFrame(this.loop); }
  }
  medir() {
    if (!this.el) return; const w = this.el.clientWidth || 300, h = this.el.clientHeight || 200;
    this.renderer.setSize(w, h, false); this.canvas.style.width = '100%'; this.canvas.style.height = '100%';
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }
  parar() { this.ligado = false; }
  loop() {
    if (!this.ligado) return;
    if (!this.canvas.isConnected) { this.ligado = false; return; }
    requestAnimationFrame(this.loop);
    if (document.hidden || this.visivel === false) return;
    /* 30 quadros por segundo bastam e poupam bateria */
    const agora = performance.now(); if (this.ult && agora - this.ult < 31) return; this.ult = agora;
    const dt = Math.min(0.05, this.relogio.getDelta()), t = this.relogio.elapsedTime;
    if (this.antes) this.antes(dt, t);
    this.controls.update(); this.renderer.render(this.cena, this.camera);
  }
}

/* ───────────────────────── a sala ───────────────────────── */

const PAREDE = { ps: ['#E3F1EF', '#CFE5E1'], leito: ['#F3EBDD', '#E6DAC5'], consulta: ['#E6EEF8', '#D3DFEE'], reuniao: ['#ECEAF2', '#DCD8E6'] };
let salaV = null;

function montarSala(cfg) {
  const s = new THREE.Scene(); s.background = cor('#DDE7EC');
  s.fog = new THREE.Fog('#DDE7EC', 9, 18);
  s.add(new THREE.HemisphereLight('#FFFFFF', '#B9C7CF', 1.25));
  const sol = new THREE.DirectionalLight('#FFF6E8', 2.1); sol.position.set(2.8, 4.4, 3.2); sol.castShadow = true;
  sol.shadow.mapSize.set(1024, 1024); Object.assign(sol.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 0.5, far: 14 }); sol.shadow.bias = -0.0004; sol.shadow.radius = 4;
  s.add(sol);
  const tp = cfg.tipo || 'ps', pc = PAREDE[tp] || PAREDE.ps;
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.MeshStandardMaterial({ map: piso(tp === 'ps' || tp === 'leito' ? '#D8DEE2' : '#C9B79C', tp === 'ps' || tp === 'leito' ? '#C3CBD1' : '#B9A585'), roughness: 0.8 }));
  chao.rotation.x = -Math.PI / 2; chao.receiveShadow = true; s.add(chao);
  const fundo = new THREE.Mesh(new THREE.PlaneGeometry(8, 3.2), mat(pc[0], { roughness: 0.95 })); fundo.position.set(0, 1.6, -2.2); fundo.receiveShadow = true; s.add(fundo);
  const lado = new THREE.Mesh(new THREE.PlaneGeometry(6, 3.2), mat(pc[1], { roughness: 0.95 })); lado.rotation.y = Math.PI / 2; lado.position.set(-3.2, 1.6, 0.8); lado.receiveShadow = true; s.add(lado);
  s.add(caixa(8, 0.12, 0.04, mat('#B7C4CC'), 0, 0.06, -2.18));
  /* placa com o nome do lugar */
  const placa = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.3), new THREE.MeshBasicMaterial({ map: texturaTexto((cfg.local || '').toUpperCase().slice(0, 26), { tam: 46 }) }));
  placa.position.set(-1.9, 2.45, -2.17); s.add(placa);
  /* porta na parede lateral */
  const porta = caixa(0.05, 2.05, 0.95, mat('#C99A6B', { roughness: 0.7 }), -3.17, 1.03, 0.2); s.add(porta);
  const mac = esfera(0.035, mat('#D9B64A', { metalness: 0.7, roughness: 0.25 })); mac.position.set(-3.13, 1.05, 0.58); s.add(mac);
  const grupoPessoas = new THREE.Group(); s.add(grupoPessoas);
  const pc0 = { x: 0, z: 0 };

  if (tp === 'ps' || tp === 'leito') {
    const m = maca(); m.position.set(0.3, 0, -0.9); s.add(m);
    if (cfg.monitor) { const mon = monitorObj(cfg.monitor.sv, cfg.monitor.al); mon.position.set(-1.05, 1.62, -1.55); mon.rotation.y = 0.35; s.add(mon); s.userData.monitor = mon; }
    const sr = soro(); sr.position.set(1.55, 0, -1.55); s.add(sr);
    const arm = new THREE.Group(); arm.add(arredondado(0.7, 0.6, 0.3, 0.04, mat('#FFFFFF'))); const cruz1 = caixa(0.22, 0.06, 0.02, mat('#E25549'), 0, 0, 0.17), cruz2 = caixa(0.06, 0.22, 0.02, mat('#E25549'), 0, 0, 0.17); arm.add(cruz1, cruz2);
    arm.position.set(1.0, 2.1, -2.0); s.add(arm);
    pc0.x = 0.3; pc0.z = -0.9;
  } else if (tp === 'consulta') {
    const mesa = new THREE.Group(); mesa.add(caixa(1.3, 0.06, 0.7, mat('#B98A5A', { roughness: 0.5 }), 0, 0.76, 0));
    [[-0.58, -0.28], [-0.58, 0.28], [0.58, -0.28], [0.58, 0.28]].forEach(([x, z]) => mesa.add(caixa(0.05, 0.74, 0.05, mat('#8C6A48'), x, 0.37, z)));
    const note = arredondado(0.42, 0.02, 0.3, 0.01, mat('#3A4048', { metalness: 0.3 })); note.rotation.x = Math.PI / 2; note.position.set(0.25, 0.8, 0.02); mesa.add(note);
    const tela = arredondado(0.42, 0.28, 0.015, 0.01, mat('#3A4048')); tela.position.set(0.25, 0.95, -0.14); tela.rotation.x = -0.25; mesa.add(tela);
    mesa.position.set(1.1, 0, -1.2); s.add(mesa);
    const m = maca(mat('#AEB9C2')); m.scale.set(0.9, 0.9, 0.9); m.position.set(-1.4, 0, -1.55); s.add(m);
    const pl = planta(); pl.position.set(2.4, 0, -1.8); s.add(pl);
    const jan = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.8), new THREE.MeshBasicMaterial({ color: '#BFE3FF' })); jan.position.set(0.2, 1.9, -2.17); s.add(jan);
    s.add(caixa(1.2, 0.05, 0.06, mat('#FFFFFF'), 0.2, 1.48, -2.15), caixa(1.2, 0.05, 0.06, mat('#FFFFFF'), 0.2, 2.32, -2.15));
    if (cfg.monitor) { const mon = monitorObj(cfg.monitor.sv, cfg.monitor.al); mon.scale.setScalar(0.7); mon.position.set(-2.3, 1.13, -1.6); mon.rotation.y = 0.5; s.add(mon); s.userData.monitor = mon; }
    pc0.x = -1.4; pc0.z = -1.55;
  } else {
    const mesa = new THREE.Group(); mesa.add(arredondado(2.2, 0.06, 1.0, 0.04, mat('#E7E2D6'))); mesa.children[0].rotation.x = Math.PI / 2; mesa.children[0].position.y = 0.76;
    [[-0.9, -0.35], [-0.9, 0.35], [0.9, -0.35], [0.9, 0.35]].forEach(([x, z]) => mesa.add(caixa(0.05, 0.74, 0.05, mat('#8C8C96'), x, 0.37, z)));
    mesa.position.set(0.3, 0, -0.9); s.add(mesa);
    const quadro = new THREE.Group(); quadro.add(caixa(1.6, 0.95, 0.04, mat('#FFFFFF')));
    [['#7FB0F5', 0.3], ['#5CC492', 0.5], ['#F0A250', 0.4], ['#F286B5', 0.65]].forEach(([c, h], i) => quadro.add(caixa(0.18, h, 0.02, mat(c), -0.45 + i * 0.3, -0.38 + h / 2, 0.03)));
    quadro.position.set(0.4, 1.75, -2.15); s.add(quadro);
    const pl = planta(); pl.position.set(2.4, 0, -1.8); s.add(pl);
  }

  /* pessoas, conforme a etapa */
  const add = (cfgP, x, z, ry, nome, alvo) => {
    const p = pessoa(cfgP); p.position.set(x, 0, z); p.rotation.y = ry || 0; pose(p, nome || 'pe');
    p.traverse((o) => { if (o.isMesh) o.userData.alvo = alvo; }); p.userData.alvo = alvo; grupoPessoas.add(p); return p;
  };
  const P = cfg.paciente, bebe = P && P.idade === 'bebe';
  let pac = null, aco = null, med = null, prof = null;
  if (P) {
    const pz = pc0.z, kP = P.idade === 'bebe' ? 0.36 : P.idade === 'cri' ? 0.68 : 1;
    const naMaca = tp === 'ps' || tp === 'leito' || tp === 'consulta';
    const topo = tp === 'consulta' ? 0.73 : 0.81;
    if (cfg.posePaciente === 'deitado' && naMaca) {
      pac = add(P, 0, 0, 0, 'deitado', 'paciente'); pac.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
      pac.position.set(pc0.x + (tp === 'consulta' ? 0.75 : 0.85) * (P.idade === 'bebe' ? 0.45 : 1), topo + 0.1 * kP, pz);
    } else if (cfg.posePaciente === 'colo' && cfg.acomp) {
      aco = add(cfg.acomp, -0.6, 0.2, 0.35, 'segura', 'acomp');
      pac = add(P, 0, 0, 0, 'deitado', 'paciente'); pac.rotation.set(-Math.PI / 2 + 0.25, 0, Math.PI / 2);
      pac.position.set(-0.6 + 0.3, 1.08, 0.2 + 0.32); pac.rotation.y = 0.35;
    } else if (cfg.posePaciente === 'sentado' && naMaca) {
      pac = add(P, pc0.x + 0.15, pz + 0.3, 0, 'sentado', 'paciente'); pac.position.y = topo - 0.86 * kP;
    } else if (cfg.posePaciente === 'sentado') {
      pac = add(P, -0.3, -0.2, 0.25, 'sentado', 'paciente'); pac.position.y = 0.47 - 0.86 * kP;
      const cad = new THREE.Group(); cad.add(caixa(0.45, 0.05, 0.45, mat('#5B6770'), 0, 0.44, 0), caixa(0.45, 0.5, 0.05, mat('#5B6770'), 0, 0.7, -0.22));
      [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]].forEach(([x, z]) => cad.add(caixa(0.03, 0.44, 0.03, mat('#2A2F36'), x, 0.22, z)));
      cad.position.set(-0.3, 0, -0.22); cad.rotation.y = 0.25; s.add(cad);
    } else { pac = add(P, naMaca ? 0.05 : 0.2, 0.35, 0.15, 'pe', 'paciente'); }
  }
  if (cfg.acomp && !aco) aco = add(cfg.acomp, -0.95, 0.15, 0.45, 'pe', 'acomp');
  if (cfg.medico) med = add(cfg.medico, tp === 'consulta' ? 1.15 : 1.25, tp === 'consulta' ? -0.55 : 0.0, tp === 'consulta' ? -0.4 : -0.55, cfg.medicoPose || 'pe', 'medico');
  if (cfg.prof) prof = add(cfg.prof, -1.8, 0.6, 0.6, 'apresenta', 'prof');
  s.userData.pessoas = { pac, aco, med, prof };
  return s;
}

export function sala(el, cfg) {
  if (!salaV) {
    salaV = new Vista({ fov: 38 });
    salaV.aoTocar = (alvo, obj) => { const p = salaV.cena.userData.pessoas; salaV.pulo = { alvo, t: 0 }; if (salaV.cb) salaV.cb(alvo); };
    salaV.antes = (dt, t) => {
      const c = salaV.cena; if (!c) return;
      if (c.userData.monitor) c.userData.monitor.userData.atualiza(dt, t);
      const ps = c.userData.pessoas || {}, cf = salaV.cfg || {};
      Object.entries(ps).forEach(([nome, p]) => {
        if (!p) return; const j = p.userData.j;
        if (!PARADO && j) { j.peito.scale.y = 1 + Math.sin(t * (cf.rapido && nome === 'pac' ? 6 : 2.2) + p.id) * 0.012; }
        if (!PARADO && j && cf.fala === nome) j.cab.rotation.x = Math.sin(t * 7) * 0.08;
        if (!PARADO && j && cf.festa && (nome === 'pac' || nome === 'aco') && p.userData.pose === 'pe') { p.position.y = Math.abs(Math.sin(t * 5)) * 0.12; j.bracos[1].ombro.rotation.set(0, 0, 2.6 + Math.sin(t * 9) * 0.35); }
      });
      if (salaV.pulo) {
        salaV.pulo.t += dt; const alvoMap = { paciente: ps.pac, acomp: ps.aco, medico: ps.med, prof: ps.prof, monitor: c.userData.monitor };
        const o = alvoMap[salaV.pulo.alvo]; if (o) { const k = 1 + Math.sin(Math.min(1, salaV.pulo.t / 0.35) * Math.PI) * 0.06; o.scale.setScalar(k * (o.userData.escala || 1)); }
        if (salaV.pulo.t > 0.35) salaV.pulo = null;
      }
      if (!salaV.mexeu && !PARADO) { salaV.controls.autoRotate = true; salaV.controls.autoRotateSpeed = 0.35; } else salaV.controls.autoRotate = false;
      if (salaV.mexeu && performance.now() - (salaV.ultimoToque || 0) > 12000) salaV.mexeu = false;
    };
  }
  const chave = JSON.stringify([cfg.chave, cfg.tipo, cfg.posePaciente, !!cfg.prof, cfg.medicoPose, cfg.festa]);
  if (salaV.chave !== chave) {
    if (salaV.cena) salaV.cena.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    salaV.cena = montarSala(cfg); salaV.chave = chave;
    if (salaV.chaveCam !== cfg.chave) {
      salaV.chaveCam = cfg.chave; salaV.mexeu = false;
      const alvo = cfg.tipo === 'consulta' ? new THREE.Vector3(0, 0.9, -0.8) : cfg.tipo === 'reuniao' ? new THREE.Vector3(0.2, 1.0, -0.8) : new THREE.Vector3(0.1, 0.95, -0.5);
      salaV.controls.target.copy(alvo); salaV.camera.position.set(alvo.x + 0.9, 1.85, alvo.z + 3.4);
      salaV.controls.minDistance = 1.6; salaV.controls.maxDistance = 6.5;
      salaV.controls.minPolarAngle = 0.55; salaV.controls.maxPolarAngle = 1.48;
      salaV.controls.minAzimuthAngle = -0.75; salaV.controls.maxAzimuthAngle = 0.95;
    }
  }
  salaV.cfg = cfg; salaV.cb = cfg.aoTocar || null;
  salaV.prender(el);
  return salaV;
}

/* ───────────────────────── o corpo do exame ───────────────────────── */

let corpoV = null;
const REG_POS = {
  geral: (k) => new THREE.Vector3(-0.36 * k, 0.78 * k, 0.1 * k),
  cabeca: (k, kc) => new THREE.Vector3(0, 1.58 * k, 0.14 * kc),
  neuro: (k, kc) => new THREE.Vector3(-0.15 * kc, 1.7 * k, 0.02),
  torax: (k) => new THREE.Vector3(0.06 * k, 1.33 * k, 0.15 * k),
  abdome: (k) => new THREE.Vector3(0, 1.08 * k, 0.16 * k),
  pelve: (k) => new THREE.Vector3(0, 0.9 * k, 0.15 * k),
  membros: (k) => new THREE.Vector3(0.11 * k, 0.38 * k, 0.1 * k),
};
const ROTULO = { geral: 'Pele', cabeca: 'Cabeça', neuro: 'Neuro', torax: 'Tórax', abdome: 'Abdome', pelve: 'Pelve', membros: 'Membros' };
function marcador(cor1) {
  const g = new THREE.Group();
  const anel = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.011, 10, 32), new THREE.MeshBasicMaterial({ color: cor1, transparent: true, opacity: 0.95, depthTest: false }));
  const nucleo = new THREE.Mesh(new THREE.CircleGeometry(0.03, 24), new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.9, depthTest: false }));
  const halo = new THREE.Mesh(new THREE.CircleGeometry(0.075, 32), new THREE.MeshBasicMaterial({ color: cor1, transparent: true, opacity: 0.22, depthTest: false }));
  g.add(halo, anel, nucleo); g.renderOrder = 10; g.children.forEach((c) => { c.renderOrder = 10; });
  g.userData.anel = anel; g.userData.nucleo = nucleo; g.userData.halo = halo; return g;
}

export function corpo(el, cfg) {
  if (!corpoV) {
    corpoV = new Vista({ fov: 32, alpha: true });
    corpoV.aoTocar = (alvo) => { if (corpoV.cfg && corpoV.cfg.vivo && corpoV.cfg.aoEscolher && /^reg:/.test(alvo)) corpoV.cfg.aoEscolher(alvo.slice(4)); };
    corpoV.aoPassar = (alvo) => { corpoV.sobre = alvo; };
    corpoV.antes = (dt, t) => {
      const c = corpoV.cena; if (!c) return; const cf = corpoV.cfg || {};
      (c.userData.marcas || []).forEach((m) => {
        m.quaternion.copy(corpoV.camera.quaternion);
        const feito = (cf.feitos || []).indexOf(m.userData.k) >= 0, sobre = corpoV.sobre === 'reg:' + m.userData.k;
        const pul = PARADO ? 1 : 1 + Math.sin(t * 3 + m.userData.fase) * 0.12;
        m.scale.setScalar((sobre ? 1.35 : 1) * (feito ? 1 : pul));
        m.userData.anel.material.color.set(feito ? '#1FAF6E' : cf.vivo ? '#D9468F' : '#8A949C');
        m.userData.halo.material.color.set(feito ? '#1FAF6E' : '#D9468F'); m.userData.halo.material.opacity = cf.vivo || feito ? 0.25 : 0.08;
        m.userData.nucleo.material.color.set(feito ? '#1FAF6E' : '#FFFFFF');
      });
      const pes = c.userData.pessoa; if (pes && !PARADO) pes.userData.j.peito.scale.y = 1 + Math.sin(t * 2.2) * 0.01;
      (c.userData.regioes || []).forEach(([k, malha]) => { const on = corpoV.sobre === 'reg:' + k && cf.vivo; malha.material.emissive.set(on ? '#D9468F' : '#000000'); malha.material.emissiveIntensity = on ? 0.35 : 0; });
    };
  }
  const chave = JSON.stringify([cfg.chave]);
  if (corpoV.chave !== chave) {
    const s = new THREE.Scene(); s.background = null;
    s.add(new THREE.HemisphereLight('#FFFFFF', '#C7B8C9', 1.35));
    const l1 = new THREE.DirectionalLight('#FFF3E6', 2.0); l1.position.set(1.6, 3, 2.4); l1.castShadow = true; l1.shadow.mapSize.set(1024, 1024); Object.assign(l1.shadow.camera, { left: -1.5, right: 1.5, top: 2.5, bottom: -0.5 }); s.add(l1);
    const l2 = new THREE.DirectionalLight('#C9D8FF', 0.8); l2.position.set(-2, 1.5, -1.5); s.add(l2);
    const disco = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 0.06, 48), mat('#E9E2EE', { roughness: 0.4 })); disco.position.y = -0.03; disco.receiveShadow = true; s.add(disco);
    const anel = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.008, 6, 64), new THREE.MeshBasicMaterial({ color: '#D9468F' })); anel.rotation.x = Math.PI / 2; anel.position.y = 0.002; s.add(anel);
    const ap = Object.assign({}, cfg.aparencia); if (ap.idade === 'bebe') ap.idade = 'cri';
    const p = pessoa(Object.assign(ap, { humor: 'normal' })); pose(p, 'pe');
    const j = p.userData.j; j.bracos.forEach((b, i) => { b.ombro.rotation.z = (i ? 1 : -1) * 0.38; });
    s.add(p); s.userData.pessoa = p;
    const k = j.k, kc = ap.idade === 'cri' ? 0.86 : 1;
    /* cada parte do corpo responde pela região dela */
    const regioes = [];
    const marca = (malha, kreg) => { if (!malha) return; malha.traverse((o) => { if (o.isMesh) { o.userData.alvo = 'reg:' + kreg; if (o.material && o.material.isMeshStandardMaterial && !o.userData.clonado) { o.material = o.material.clone(); o.userData.clonado = true; regioes.push([kreg, o]); } } }); };
    marca(j.cab, 'cabeca');
    marca(p.userData.partes.tronco, 'torax'); marca(p.userData.partes.barriga, 'abdome'); marca(p.userData.partes.bacia, 'pelve');
    j.bracos.forEach((b) => marca(b.ombro, 'membros')); j.pernas.forEach((l) => marca(l.coxa, 'membros'));
    s.userData.regioes = regioes;
    /* marcadores flutuantes, um por região */
    const marcas = [];
    (cfg.regs || []).forEach(([kreg], i) => {
      const f = REG_POS[kreg]; if (!f) return;
      const m = marcador('#D9468F'); m.position.copy(f(k, kc)); m.userData.k = kreg; m.userData.fase = i;
      const tx = texturaTexto(ROTULO[kreg] || kreg, { w: 256, h: 72, fundo: 'rgba(255,255,255,0.9)', cor: '#3A2340', tam: 40 });
      const rot = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.056), new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthTest: false }));
      rot.position.set(kreg === 'neuro' || kreg === 'geral' ? -0.16 : 0.16, 0, 0); rot.renderOrder = 11; m.add(rot);
      m.traverse((o) => { o.userData.alvo = 'reg:' + kreg; }); s.add(m); marcas.push(m);
    });
    s.userData.marcas = marcas;
    corpoV.cena = s; corpoV.chave = chave;
    const alto = 1.75 * k;
    corpoV.controls.target.set(0, alto * 0.52, 0); corpoV.camera.position.set(0.25, alto * 0.62, 3.6 * k + 0.6);
    corpoV.controls.minDistance = 1.2 * k + 0.4; corpoV.controls.maxDistance = 4.6 * k + 0.8; corpoV.controls.minPolarAngle = 0.6; corpoV.controls.maxPolarAngle = 1.75;
    corpoV.renderer.setClearColor(0x000000, 0); corpoV.renderer.setClearAlpha(0);
  }
  corpoV.cfg = cfg; corpoV.prender(el);
  return corpoV;
}

export function pararTudo() { if (salaV) salaV.parar(); if (corpoV) corpoV.parar(); }
