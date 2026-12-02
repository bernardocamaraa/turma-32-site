// Generates the screens for the party's big screen (telão), one per moment of
// the ceremony script (roteiro), animated in the look of the class's
// transition (black and white, film grain, the 32 glowing white), and everything that goes on the
// pen drive handed to the venue — in several formats, since we don't know
// what their technician uses:
//
//   telao/ABRIR O TELÃO.html     the "program": opens with a double click,
//                                goes full screen, next screen on a click,
//                                space, arrow or a presentation clicker. The
//                                screens are drawn live, animated; fonts and
//                                images live inside the file, so it works
//                                alone and offline.
//   telao/videos/NN - Nome.mp4   (with --videos) each screen as a ~1 minute
//                                video, the same animation, for any TV or player
//   telao/telas/NN - Nome.jpg    each screen as a still image
//   telao/Telão Turma 32.pdf     the stills, one page per screen
//   telao/Telão Turma 32.pptx    the stills, one slide per screen
//   telao/LEIA-ME.txt            instructions for the technician
//   telao/Telao-Turma-32.zip     all of the above, to unzip on the pen drive
//
// Music and the class video are the venue's (the video comes on another
// pen drive), so the screens have no sound.
//
// The animation is plain CSS, so the program and the videos are the same
// thing: for the videos every animation is paused and set to each frame's
// time, then captured. An entrance plays when a screen shows (ENTRADA
// seconds), then a loop whose every animation divides CICLO seconds, so the
// video can repeat the loop with no visible seam.
//
// Going forward in the program plays the class's own transition between
// screens (the 32 slams in, then a brush stroke uncovers the next screen):
// scripts/telao-transicao.webm, made from the green-screen video with
//   ffmpeg -i transicao-verde.mp4 -vf "chromakey=0x00FF00:0.22:0.06,despill=type=green,format=yuva420p" \
//     -c:v libvpx-vp9 -b:v 0 -crf 30 -row-mt 1 -auto-alt-ref 0 -an scripts/telao-transicao.webm
//
// Run again whenever the list below changes (seconds):
//   node scripts/gerar-telao.mjs
// With the videos too (~15 minutes):
//   node scripts/gerar-telao.mjs --videos
// Needs Playwright (like gerar-previas.mjs), ffmpeg, and the Inter Display
// font installed (/usr/share/fonts/opentype/inter).

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';
import { jsPDF } from 'jspdf';
import PptxGenJS from 'pptxgenjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const saida = join(raiz, 'telao');
const COM_VIDEOS = process.argv.includes('--videos');

/**
 * The screens, in the order of the script. `momento` is the script's item,
 * listed in LEIA-ME so the technician can follow along (never on screen).
 * `titulo` is the big line — what is happening, or who is being honored —
 * and `nomes` the smaller one below: who speaks. Nothing else goes on
 * screen. `lado` puts the logo beside the title; `pista` is the dance floor:
 * just the logo, large, to a beat.
 */
const TELAS = [
  { nome: 'Seja Bem-vindo', momento: 'Antes de começar · chegada dos convidados', titulo: 'Seja bem-vindo', lado: true },
  { nome: 'Abertura', momento: '1 · Abertura', titulo: 'Colação de Grau' },
  { nome: 'Entrada dos Formandos', momento: '2 · Entrada dos formandos', titulo: 'Entrada dos Formandos' },
  { nome: 'Entrada dos Professores', momento: '3 · Entrada dos professores', titulo: 'Entrada dos Professores' },
  { nome: 'Homenagem aos Pais', momento: '4 · Homenagem aos pais', titulo: 'Homenagem aos Pais', nomes: ['Caio Bezerra'] },
  { nome: 'Homenagem aos Mestres', momento: '5 · Homenagem aos mestres', titulo: 'Homenagem aos Mestres', nomes: ['Lívia Whitaker'] },
  { nome: 'Homenagem às Professoras', momento: '5.1 · Homenagem à Prof.ª Flávia e à Prof.ª Lorena', titulo: 'Homenagem às Professoras Flávia e Lorena', nomes: ['Guilherme Warrak', 'João Pedro Jardim'] },
  { nome: 'Homenagem aos Alunos', momento: '5.2 · Homenagem dos professores aos alunos', titulo: 'Homenagem aos Alunos', nomes: ['Prof.ª Flávia', 'Prof.ª Lorena'] },
  { nome: 'Oradores', momento: '6 · Oradores', titulo: 'Oradores da Turma', nomes: ['Bernardo Câmara', 'Laura Viana'] },
  { nome: 'Nossa Trajetória', momento: '7 · Vídeo (antes do vídeo)', titulo: 'Nossa Trajetória' },
  { nome: 'Juramento', momento: '8 · Juramento', titulo: 'Juramento', nomes: ['Arthur Caetano'] },
  { nome: 'Imposição de Grau', momento: '9 · Imposição de grau', titulo: 'Imposição de Grau' },
  { nome: 'Entrega dos Diplomas', momento: '10 · Entrega simbólica dos diplomas', titulo: 'Entrega dos Diplomas' },
  { nome: 'Encerramento', momento: '11 · Encerramento', titulo: 'Obrigado!' },
  { nome: 'Descida da Escada', momento: '12 · Descida da escada', titulo: 'Descida da Escada' },
  { nome: 'Parabéns', momento: 'Fim da cerimônia', titulo: 'Parabéns, Turma 32!' },
  { nome: 'Pista de Dança', momento: 'Pista de dança · deixar rodando', pista: true },
];

const LARGURA = 1920;
const ALTURA = 1080;
const FPS = 30;
/** Seconds the entrance takes: after this, everything is on screen. */
const ENTRADA = 2.5;
/** Every looping animation's period divides this (seconds). */
const CICLO = 8;
/** How many loops each video holds after the entrance (~1 minute). */
const VOLTAS = 7;

// Everything inside the files: the program has to work on any computer,
// offline, with no font installed.
const base64 = (caminho) => readFileSync(caminho).toString('base64');
const asset = (nome) => `data:image/png;base64,${base64(join(raiz, 'public', 'assets', nome))}`;
const LOGO = asset('logo-32.png');
const PASTA_FONTES = '/usr/share/fonts/opentype/inter';
const FONTES = [
  [400, 'InterDisplay-Regular.otf'],
  [500, 'InterDisplay-Medium.otf'],
  [600, 'InterDisplay-SemiBold.otf'],
  [800, 'InterDisplay-ExtraBold.otf'],
]
  .map(
    ([peso, arquivo]) =>
      `@font-face { font-family: "Telao Inter"; font-weight: ${peso}; font-display: block;
       src: url(data:font/otf;base64,${base64(join(PASTA_FONTES, arquivo))}) format("opentype"); }`,
  )
  .join('\n');

const escapar = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** A fixed "random", so every run draws the same particles. */
function sorteio(semente) {
  let s = semente;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/**
 * Film dust, like the transition's: tiny white specks, most of them still
 * and faint, some popping in for a frame or two. Periods divide CICLO.
 */
function poeira() {
  const r = sorteio(32);
  const ponto = (classe, estilo) =>
    `<i class="${classe}" style="left:${(r() * 100).toFixed(2)}%; top:${(r() * 100).toFixed(2)}%; ${estilo}"></i>`;
  const paradas = Array.from({ length: 110 }, () => {
    const tamanho = (1 + r() * 2).toFixed(1);
    return ponto('', `width:${tamanho}px; height:${tamanho}px; opacity:${(0.18 + r() * 0.5).toFixed(2)}`);
  });
  const piscando = Array.from({ length: 40 }, () => {
    const tamanho = (1.5 + r() * 3).toFixed(1);
    const periodo = [CICLO / 4, CICLO / 2, CICLO][Math.floor(r() * 3)];
    return ponto('pisca', `width:${tamanho}px; height:${tamanho}px; animation-duration:${periodo}s; animation-delay:${-(r() * periodo).toFixed(2)}s`);
  });
  return [...paradas, ...piscando].join('');
}

/** Film grain: grey noise, drawn once, jumped around a few times a second. */
const GRAO = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><filter id="g"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="300" height="300" filter="url(#g)"/></svg>`,
)}`;

/** The title, one span per word, so the words come in one after the other. */
const titulo = (t) => t.titulo.split(' ').map((p, i) => `<span class="w" style="--i:${i}">${escapar(p)}</span>`).join(' ');

/** "A e B", the "e" lighter. */
const nomes = (t) => t.nomes.map(escapar).join(' <span class="e">e</span> ');

/** The class's transition between screens, inside the program. */
const TRANSICAO = base64(join(raiz, 'scripts', 'telao-transicao.webm'));

/** CSS shared by every screen (the program and the capture page). */
const ESTILO = `
${FONTES}
.tela { position: absolute; left: 0; top: 0; width: ${LARGURA}px; height: ${ALTURA}px; overflow: hidden; background: #000;
        font-family: "Telao Inter", "Inter Display", "Inter", Arial, sans-serif; color: #f5f5f7; -webkit-font-smoothing: antialiased; }
.tela * { box-sizing: border-box; }

/* background, like the transition's: charcoal, a soft light in the middle,
   darker edges, film grain, dust, and a faint flicker */
.tela { background: radial-gradient(ellipse 60% 70% at 50% 46%, #1c1c1c 0%, #161616 50%, #101010 100%); }
.tela .grao { position: absolute; inset: -150px; background: url("${GRAO}") 0 0/300px; opacity: .2;
        animation: grao .5s steps(1) infinite; will-change: transform; }
@keyframes grao { 0% { transform: translate3d(0, 0, 0); } 20% { transform: translate3d(-63px, 41px, 0); }
                  40% { transform: translate3d(87px, -29px, 0); } 60% { transform: translate3d(-31px, -97px, 0); }
                  80% { transform: translate3d(52px, 76px, 0); } }
.tela .luz { position: absolute; inset: 0; background: #fff; opacity: 0; animation: luz 1s steps(1) infinite; }
@keyframes luz { 0% { opacity: 0; } 30% { opacity: .018; } 45% { opacity: 0; } 70% { opacity: .01; } 85% { opacity: 0; } }
.tela .vinheta { position: absolute; inset: 0; background: radial-gradient(ellipse 75% 80% at 50% 48%, transparent 55%, rgba(0,0,0,.55) 100%); }

/* the white light behind the logo, breathing */
.tela .brilho { position: absolute; left: 50%; top: 300px; width: 1000px; height: 1000px; margin: -500px 0 0 -500px;
        animation: acende 1.6s ease-out both; }
.tela .brilho > div { position: absolute; inset: 0; border-radius: 50%;
        background: radial-gradient(circle, rgba(255,255,255,.11), rgba(255,255,255,0) 55%);
        animation: respira ${CICLO / 2}s ease-in-out infinite alternate; will-change: transform, opacity; }
@keyframes acende { from { opacity: 0; transform: scale(.6); } to { opacity: 1; transform: none; } }
@keyframes respira { from { transform: scale(.94); opacity: .75; } to { transform: scale(1.08); opacity: 1; } }

/* dust */
.tela .poeira { position: absolute; inset: 0; }
.tela .poeira i { position: absolute; border-radius: 50%; background: #fff; }
.tela .poeira i.pisca { opacity: 0; animation-name: pisca; animation-timing-function: steps(1); animation-iteration-count: infinite; }
@keyframes pisca { 0% { opacity: 0; } 6% { opacity: .9; } 9% { opacity: 0; } 51% { opacity: .6; } 53% { opacity: 0; } }

/* content */
.tela .tudo { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center;
        justify-content: center; text-align: center; padding: 0 140px; }
.tela .logo { margin-bottom: 44px; animation: logoEntra 1.2s cubic-bezier(.2,.75,.2,1) .1s both; }
.tela .logo img { display: block; height: 300px;
        filter: grayscale(1) brightness(1.25) contrast(1.15) drop-shadow(0 0 10px rgba(255,255,255,.55)) drop-shadow(0 0 46px rgba(255,255,255,.22));
        animation: flutua ${CICLO / 2}s ease-in-out infinite alternate; will-change: transform; }
.tela.longo .logo img { height: 250px; }
@keyframes logoEntra { from { opacity: 0; transform: scale(.88); } to { opacity: 1; transform: none; } }
@keyframes flutua { from { transform: translate3d(0, 6px, 0); } to { transform: translate3d(0, -10px, 0); } }

.tela h1 { margin: 0; max-width: 1640px; text-wrap: balance; font-size: 136px; font-weight: 800; line-height: 1.04;
        letter-spacing: -.04em; padding-bottom: .08em; }
.tela.longo h1 { font-size: 104px; }
.tela h1 .w { display: inline-block; padding-bottom: .06em; color: #fff;
        text-shadow: 0 0 6px rgba(255,255,255,.45), 0 0 34px rgba(255,255,255,.22);
        animation: palavra .85s cubic-bezier(.2,.75,.2,1) calc(.5s + var(--i) * .11s) both; }
@keyframes palavra { from { opacity: 0; transform: translate3d(0, 46px, 0); } to { opacity: 1; transform: none; } }
.tela .nomes { margin-top: 30px; font-size: 64px; font-weight: 600; color: #e6e6e6; letter-spacing: -.02em;
        text-shadow: 0 0 22px rgba(255,255,255,.18);
        animation: sobeEntra .8s cubic-bezier(.2,.75,.2,1) 1.4s both; }
.tela .nomes .e { font-weight: 400; color: #9a9a9a; padding: 0 .1em; }

/* side by side: the logo on the left, the title beside it */
.tela.lado .tudo { flex-direction: row; gap: 90px; }
.tela.lado .logo { margin: 0; }
.tela.lado .logo img { height: 520px; }
.tela.lado h1 { max-width: 900px; text-align: left; font-size: 168px; line-height: .98; }
.tela.lado .brilho { left: 33%; top: 540px; }
@keyframes sobeEntra { from { opacity: 0; transform: translate3d(0, 24px, 0); } to { opacity: 1; transform: none; } }
@keyframes aparece { from { opacity: 0; } to { opacity: 1; } }

/* dance floor: light beams turning behind the logo, everything to a 120 bpm beat */
.tela .feixes { position: absolute; left: 50%; top: 330px; width: 2600px; height: 2600px; margin: -1300px 0 0 -1300px;
        animation: aparece 1.6s ease-out both; }
.tela .feixes > div { position: absolute; inset: 0; border-radius: 50%;
        background: repeating-conic-gradient(from 0deg, rgba(255,255,255,.09) 0deg 7deg, rgba(255,255,255,0) 12deg 45deg);
        -webkit-mask-image: radial-gradient(circle, #000 8%, transparent 58%);
        animation: gira ${CICLO}s linear infinite; will-change: transform; }
@keyframes gira { from { transform: rotate(0deg); } to { transform: rotate(90deg); } }
.tela.pista .brilho > div { animation: batida .5s ease-out infinite; }
@keyframes batida { 0% { transform: scale(1.12); opacity: 1; } 100% { transform: scale(.94); opacity: .6; } }
.tela.pista .logo img { animation: pulo .5s ease-out infinite; }
/* only the logo on the dance floor, large */
.tela.pista .tudo { padding-bottom: 60px; }
.tela.pista .logo { margin: 0; }
.tela.pista .logo img { height: 620px; }
.tela.pista .feixes, .tela.pista .brilho { top: 510px; }
@keyframes pulo { 0% { transform: scale(1.05); } 35% { transform: scale(1); } 100% { transform: scale(1); } }
`;

/** One screen's markup. */
function tela(t, logo = LOGO) {
  const longo = !t.lado && (t.titulo ?? '').length > 26;
  return `<section class="tela${longo ? ' longo' : ''}${t.pista ? ' pista' : ''}${t.lado ? ' lado' : ''}">
  <div class="grao"></div>
  ${t.pista ? '<div class="feixes"><div></div></div>' : ''}
  <div class="brilho"><div></div></div>
  <div class="poeira">${poeira()}</div>
  <div class="tudo">
    <div class="logo"><img src="${logo}" alt=""></div>
    ${t.titulo ? `<h1>${titulo(t)}</h1>` : ''}
    ${t.nomes ? `<div class="nomes">${nomes(t)}</div>` : ''}
  </div>
  <div class="luz"></div>
  <div class="vinheta"></div>
</section>`;
}

/** The capture page: one screen, at its real size. */
const paginaDeCaptura = (t) =>
  `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#000;overflow:hidden}${ESTILO}</style></head><body>${tela(t)}</body></html>`;

/** The pen drive's program: plain HTML, so any computer with a browser runs it. */
function programa() {
  const nomes = JSON.stringify(TELAS.map((t) => t.nome));
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>Telão · Turma 32</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  html, body { margin: 0; height: 100%; background: #000; overflow: hidden; cursor: none; user-select: none; }
  /* The screens are drawn at 1920×1080 and scaled to whatever screen this is. */
  #palco { position: fixed; left: 50%; top: 50%; width: ${LARGURA}px; height: ${ALTURA}px; transform-origin: 0 0; }
  #palco .tela { display: none; opacity: 0; transition: opacity .5s ease; }
  #palco .tela.ativa { display: block; }
  #palco .tela.visivel { opacity: 1; }
  body.preto #palco { visibility: hidden; }
  ${ESTILO}
  #ajuda { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,.82);
           color: #f5f5f7; font: 22px/1.5 Arial, sans-serif; cursor: pointer; z-index: 2; }
  #ajuda div { max-width: 820px; padding: 40px 48px; border: 1px solid #3a3a3c; border-radius: 22px; background: #111113; }
  #ajuda h2 { margin: 0 0 12px; font-size: 34px; color: #fff; }
  #ajuda b { color: #fff; }
  #ajuda p.comecar { margin: 22px 0 0; font-size: 26px; font-weight: bold; }
  /* The class's transition: over everything, see-through where it was green. */
  #transicao { position: fixed; inset: 0; width: 100%; height: 100%; object-fit: cover; z-index: 1; display: none; pointer-events: none; }
  #palco .tela.sem-fade { transition: none; }
</style></head><body>
<div id="palco">
${TELAS.map((t) => tela(t, '')).join('\n')}
</div>
<video id="transicao" muted playsinline preload="auto"></video>
<div id="ajuda"><div>
  <h2>Telão · Turma 32</h2>
  São ${TELAS.length} telas, na ordem do roteiro da cerimônia.<br>
  <b>Próxima tela:</b> clique, espaço, seta → ou o passador de slides<br>
  <b>Voltar:</b> seta ← <br>
  <b>Tela preta:</b> tecla B (aperte de novo para voltar)<br>
  <b>Primeira tela:</b> tecla Home<br>
  <b>Ver esta ajuda:</b> tecla H · <b>Sair da tela cheia:</b> Esc
  <p class="comecar">Clique em qualquer lugar para começar em tela cheia.</p>
</div></div>
<script>
const NOMES = ${nomes};
// The logo is the same on every screen: written once, here.
const LOGO = '${LOGO}';
document.querySelectorAll('#palco .logo img').forEach((img) => { img.src = LOGO; });
const palco = document.getElementById('palco');
const telas = [...palco.querySelectorAll('.tela')];
const ajuda = document.getElementById('ajuda');
let atual = -1;
let digitado = '';

function encaixar() {
  const k = Math.min(innerWidth / ${LARGURA}, innerHeight / ${ALTURA});
  palco.style.transform = 'scale(' + k + ') translate(-50%, -50%)';
}
addEventListener('resize', encaixar);
encaixar();

// The transition, from the bytes inside this file.
const transicao = document.getElementById('transicao');
let comTransicao = false;
try {
  const bytes = Uint8Array.from(atob('${TRANSICAO}'), (c) => c.charCodeAt(0));
  transicao.src = URL.createObjectURL(new Blob([bytes], { type: 'video/webm' }));
  transicao.addEventListener('canplaythrough', () => { comTransicao = true; }, { once: true });
  transicao.addEventListener('error', () => { comTransicao = false; });
  transicao.load();
} catch (e) {}
/** When the next screen goes in behind it: just before the brush stroke starts uncovering it. */
const TROCA = 1.4;
let emTransicao = false;

/** Next screen, through the transition (or a fade, where the video can't play). */
function avancar() {
  if (emTransicao) return; // a second press mid-transition would skip a screen
  const n = atual + 1;
  if (n >= telas.length) return mostrar(n);
  if (!comTransicao || document.body.classList.contains('preto')) return mostrar(n);
  emTransicao = true;
  let trocou = false;
  const trocar = () => { if (!trocou) { trocou = true; mostrar(n, true); } };
  const fim = () => {
    trocar();
    transicao.style.display = 'none';
    emTransicao = false;
  };
  const vigia = () => {
    if (!emTransicao) return;
    if (transicao.currentTime >= TROCA) trocar();
    requestAnimationFrame(vigia);
  };
  transicao.onended = fim;
  transicao.currentTime = 0;
  transicao.style.display = 'block';
  transicao.play().then(() => requestAnimationFrame(vigia)).catch(() => { comTransicao = false; fim(); });
  setTimeout(() => { if (emTransicao) fim(); }, 4000); // never stuck
}

function mostrar(n, semFade) {
  n = Math.max(0, Math.min(telas.length - 1, n));
  document.body.classList.remove('preto');
  if (n === atual) return;
  const antes = telas[atual];
  if (antes) {
    antes.classList.remove('visivel');
    // Taken off once faded: a screen that isn't showing costs nothing, and
    // showing it again starts its entrance over.
    if (semFade) antes.classList.remove('ativa');
    else setTimeout(() => { if (!antes.classList.contains('visivel')) antes.classList.remove('ativa'); }, 520);
  }
  atual = n;
  const tela = telas[n];
  tela.classList.toggle('sem-fade', !!semFade);
  tela.classList.add('ativa');
  void tela.offsetWidth;
  tela.classList.add('visivel');
  document.title = (n + 1) + '/' + telas.length + ' · ' + NOMES[n] + ' · Telão Turma 32';
}

function telaCheia() {
  const el = document.documentElement;
  if (document.fullscreenElement) return;
  (el.requestFullscreen || el.webkitRequestFullscreen || function () {}).call(el);
}

function comecar() {
  if (ajuda.style.display === 'none') return false;
  ajuda.style.display = 'none';
  telaCheia();
  return true;
}

document.addEventListener('click', () => { if (!comecar()) avancar(); });
document.addEventListener('contextmenu', (e) => { e.preventDefault(); mostrar(atual - 1); });
document.addEventListener('keydown', (e) => {
  const k = e.key;
  if (k === 'h' || k === 'H' || k === 'F1') { e.preventDefault(); ajuda.style.display = ajuda.style.display === 'none' ? 'flex' : 'none'; return; }
  if (k === 'Escape') return;
  if (comecar() && (k === ' ' || k === 'Enter')) { e.preventDefault(); return; }
  if (/^[0-9]$/.test(k)) { digitado = (digitado + k).slice(-2); return; }
  if (k === 'Enter' && digitado) { e.preventDefault(); mostrar(Number(digitado) - 1); digitado = ''; return; }
  digitado = '';
  if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter', 'n', 'N'].includes(k)) { e.preventDefault(); avancar(); }
  else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace', 'p', 'P'].includes(k)) { e.preventDefault(); mostrar(atual - 1); }
  else if (k === 'Home') { e.preventDefault(); mostrar(0); }
  else if (k === 'End') { e.preventDefault(); mostrar(telas.length - 1); }
  else if (k === 'b' || k === 'B' || k === '.') { e.preventDefault(); document.body.classList.toggle('preto'); }
  else if (k === 'f' || k === 'F' || k === 'F5') { e.preventDefault(); telaCheia(); }
});
mostrar(0);
</script>
</body></html>
`;
}

const numerado = (i, extensao) => `${String(i + 1).padStart(2, '0')} - ${TELAS[i].nome}.${extensao}`;

function leiaMe() {
  const linhas = TELAS.map((t, i) => `  ${String(i + 1).padStart(2, ' ')}. ${t.nome.padEnd(28)} roteiro: ${t.momento}`);
  return `TELÃO DA FORMATURA · TURMA 32 · COLÉGIO EME
============================================

Aqui estão as ${TELAS.length} telas da cerimônia, animadas, na ordem do roteiro.
É uma tela por momento, sem som: a música e o vídeo da trajetória não estão
aqui (o vídeo vem em outro pendrive).

Use o que for mais fácil para vocês — é o mesmo conteúdo em todos:

1) ABRIR O TELÃO.html   (o mais simples)
   Dê dois cliques. Abre no navegador (Chrome, Edge, Firefox...), sem
   precisar de internet. Clique uma vez e ele fica em tela cheia.
     Próxima tela ...... clique, espaço, Enter, seta → ou o passador de slides
     Voltar ............ seta ←  (ou botão direito do mouse)
     Tela preta ........ tecla B (aperte de novo para voltar)
     Primeira tela ..... Home       Última tela ... End
     Ir para uma tela .. digite o número e Enter (ex.: 1 1 Enter = tela 11)
     Ajuda ............. H          Sair da tela cheia ... Esc
   Para a frente, cada troca passa pela vinheta da turma (uns 2 segundos);
   espere ela acabar antes de apertar de novo. Voltar e pular são diretos.
   Na última tela ele fica parado: não fecha nem volta sozinho.

${COM_VIDEOS ? `${'2'}) Pasta "videos"       — cada tela em vídeo MP4 (Full HD), com a mesma
                          animação. Cada vídeo tem cerca de 1 minuto: deixem
                          no modo "repetir" do player.
` : ''}${COM_VIDEOS ? 3 : 2}) Telão Turma 32.pptx  — PowerPoint (F5 para apresentar), telas paradas
${COM_VIDEOS ? 4 : 3}) Telão Turma 32.pdf   — qualquer leitor de PDF, telas paradas
${COM_VIDEOS ? 5 : 4}) Pasta "telas"        — as telas paradas em JPG (1920×1080, Full HD 16:9)

ORDEM DAS TELAS
${linhas.join('\n')}

A tela 1 fica rodando enquanto os convidados chegam, e a última
("Pista de Dança") fica rodando quando a pista abre, depois da cerimônia.

Na tela "Nossa Trajetória" o mestre de cerimônia chama o vídeo: passem o
vídeo do outro pendrive e depois voltem para a tela seguinte (Juramento).
`;
}

/** Pauses every animation on the page at `segundos` from its start. */
async function congelar(pagina, segundos) {
  await pagina.evaluate((ms) => {
    for (const a of document.getAnimations()) {
      a.pause();
      a.currentTime = ms;
    }
  }, segundos * 1000);
}

rmSync(saida, { recursive: true, force: true });
mkdirSync(join(saida, 'telas'), { recursive: true });
if (COM_VIDEOS) mkdirSync(join(saida, 'videos'), { recursive: true });
const quadros = join(saida, '.quadros');

const navegador = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const pagina = await navegador.newPage({ viewport: { width: LARGURA, height: ALTURA } });
const imagens = [];
for (const [i, t] of TELAS.entries()) {
  await pagina.setContent(paginaDeCaptura(t), { waitUntil: 'load' });
  await pagina.evaluate(() => document.fonts.ready);

  // The still: the moment the entrance is over.
  await congelar(pagina, ENTRADA);
  const jpg = await pagina.screenshot({ type: 'jpeg', quality: 92 });
  imagens.push(jpg);
  writeFileSync(join(saida, 'telas', numerado(i, 'jpg')), jpg);

  if (COM_VIDEOS) {
    // The entrance, then one loop; ffmpeg repeats the loop.
    rmSync(quadros, { recursive: true, force: true });
    mkdirSync(join(quadros, 'entrada'), { recursive: true });
    mkdirSync(join(quadros, 'ciclo'), { recursive: true });
    const total = (ENTRADA + CICLO) * FPS;
    for (let q = 0; q < total; q++) {
      await congelar(pagina, q / FPS);
      const pasta = q < ENTRADA * FPS ? 'entrada' : 'ciclo';
      const n = pasta === 'entrada' ? q : q - ENTRADA * FPS;
      await pagina.screenshot({ path: join(quadros, pasta, `${String(n).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 95 });
    }
    const quadrosDoCiclo = CICLO * FPS;
    // prettier-ignore
    execFileSync('ffmpeg', [
      '-v', 'error', '-y',
      '-framerate', String(FPS), '-i', join(quadros, 'entrada', '%04d.jpg'),
      '-framerate', String(FPS), '-i', join(quadros, 'ciclo', '%04d.jpg'),
      '-filter_complex', `[1:v]loop=loop=${VOLTAS - 1}:size=${quadrosDoCiclo}:start=0,setpts=N/${FPS}/TB[c];[0:v][c]concat=n=2:v=1[v]`,
      '-map', '[v]', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p',
      '-profile:v', 'high', '-level', '4.1', '-r', String(FPS), '-movflags', '+faststart',
      join(saida, 'videos', numerado(i, 'mp4')),
    ]);
  }
  console.log('✓', TELAS[i].nome);
}
await navegador.close();
rmSync(quadros, { recursive: true, force: true });

// PDF: one 16:9 page per still.
const pdf = new jsPDF({ orientation: 'landscape', unit: 'px', format: [LARGURA, ALTURA], hotfixes: ['px_scaling'] });
imagens.forEach((jpg, i) => {
  if (i) pdf.addPage([LARGURA, ALTURA], 'landscape');
  pdf.addImage(jpg.toString('base64'), 'JPEG', 0, 0, LARGURA, ALTURA);
});
const pdfBytes = Buffer.from(pdf.output('arraybuffer'));

// PowerPoint: one full-bleed still per slide, black background.
const pptx = new PptxGenJS();
pptx.layout = 'LAYOUT_WIDE';
pptx.title = 'Telão · Turma 32';
imagens.forEach((jpg) => {
  const slide = pptx.addSlide();
  slide.background = { color: '000000' };
  slide.addImage({ data: `image/jpeg;base64,${jpg.toString('base64')}`, x: 0, y: 0, w: 13.333, h: 7.5 });
});
const pptxBytes = Buffer.from(await pptx.write({ outputType: 'nodebuffer' }));

const arquivos = {
  'ABRIR O TELÃO.html': Buffer.from(programa()),
  'Telão Turma 32.pdf': pdfBytes,
  'Telão Turma 32.pptx': pptxBytes,
  // CRLF so it reads right in Windows' Notepad.
  'LEIA-ME.txt': Buffer.from('﻿' + leiaMe().replace(/\n/g, '\r\n')),
};
for (const [nome, bytes] of Object.entries(arquivos)) {
  writeFileSync(join(saida, nome), bytes);
  console.log('✓', nome);
}

const pasta = {};
for (const [nome, bytes] of Object.entries(arquivos)) pasta[nome] = [new Uint8Array(bytes), { level: 0 }];
pasta.telas = Object.fromEntries(imagens.map((jpg, i) => [numerado(i, 'jpg'), [new Uint8Array(jpg), { level: 0 }]]));
if (COM_VIDEOS) {
  pasta.videos = Object.fromEntries(
    TELAS.map((_, i) => numerado(i, 'mp4'))
      .filter((nome) => existsSync(join(saida, 'videos', nome)))
      .map((nome) => [nome, [new Uint8Array(readFileSync(join(saida, 'videos', nome))), { level: 0 }]]),
  );
}
writeFileSync(join(saida, 'Telao-Turma-32.zip'), zipSync({ 'Telão Turma 32': pasta }));
console.log('✓ Telao-Turma-32.zip');
