// The telão's screens, in order: read by gerar-telao.mjs (the program and
// everything on the pen drive) and baixar-musicas.mjs (the songs).

import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Where each song is kept, already cut to start where the graduate chose. */
export const PASTA_MUSICAS = join(dirname(fileURLToPath(import.meta.url)), 'telao-musicas');
export const arquivoDaMusica = ([codigo, inicio]) => join(PASTA_MUSICAS, `${codigo}-${inicio}.mp3`);
/** Seconds of each song kept: plenty for a walk down the stairs. */
export const DURACAO_MUSICA = 120;

/**
 * The screens, in the order they go on the night: the slides the class made,
 * scripts/telao-telas/NN.webp (1920×1080), shown as they are. `nome` names
 * the screen in the program and the technician's list; `momento` (optional)
 * says when it goes, in LEIA-ME only (never on screen). `musica` is the song
 * the graduate chose on the site (/musica): [YouTube code, second it starts
 * at], played by the program while the screen shows. The song files come
 * from scripts/baixar-musicas.mjs; if someone changes their song on the
 * site, change it here too and run that again.
 *
 * `video` makes the screen play that file (VIDEO, below) over its slide.
 *
 * A screen can also be drawn instead of an image, as the program did before
 * the slides existed: `titulo` is the big line, `nomes` the smaller one
 * below, `lado` puts the logo beside the title, `pista` is the dance floor.
 */
export const DESCIDA = 'Descida da escada';
/**
 * The class video's file: too big to go inside the program, it goes on the
 * pen drive next to it, with exactly this name. Its screen shows its slide
 * (`imagem`) until the video starts, and if the file isn't there.
 */
export const VIDEO = 'VIDEO DA TURMA.mp4';

// The class's plain background (the first slide of their deck, with no text):
// the program passes through it between every two screens.
export const FUNDO = 'fundo.webp';
export const TELAS = [
  { imagem: '01.webp', nome: 'Seja Bem-vindo', momento: 'Chegada dos convidados' },
  { imagem: '02.webp', nome: 'Queremos te Ver! (álbum de fotos)', momento: 'QR code do álbum colaborativo' },
  { imagem: '03.webp', nome: 'Logo 32' },
  { imagem: '04.webp', nome: 'Homenagem aos Pais', momento: 'Apresentado por Caio Bezerra' },
  { imagem: '05.webp', nome: 'Homenagem aos Mestres', momento: 'Apresentado por Lívia Whitaker' },
  { imagem: '06.webp', nome: 'Homenagem à Prof.ª Flávia', momento: 'Apresentado por Guilherme Warrak' },
  { imagem: '07.webp', nome: 'Homenagem à Prof.ª Lorena', momento: 'Apresentado por João Pedro Jardim' },
  { imagem: '08.webp', nome: 'Discurso do Orador' },
  { imagem: '09.webp', nome: 'Discurso da Oradora' },
  { imagem: '10.webp', nome: 'Logo 32' },
  { imagem: '10.webp', nome: 'Vídeo da turma', momento: `Toca sozinho, com som (arquivo ${VIDEO})`, video: VIDEO },
  { imagem: '11.webp', nome: 'Juramento Final', momento: 'Proferido por Arthur Caetano' },
  { imagem: '12.webp', nome: 'Entrega dos Diplomas' },
  { imagem: '13.webp', nome: 'Parabéns!' },
  { imagem: '14.webp', nome: 'Logo 32' },
  { imagem: '15.webp', nome: 'Anna Clara Ribeiro', momento: DESCIDA, musica: ['rI51vRpTYyU', 100] },
  { imagem: '16.webp', nome: 'Arthur Caetano', momento: DESCIDA, musica: ['QvbwW9bxhZY', 45] },
  { imagem: '17.webp', nome: 'Bernardo Câmara e Lucas Varejão', momento: DESCIDA, musica: ['5dPwBWvmcbQ', 33] },
  { imagem: '18.webp', nome: 'Bernardo Ignácio, Lorenzo Nunes e Lucas Loyola', momento: DESCIDA, musica: ['aq-DH4iwviE', 0] },
  { imagem: '19.webp', nome: 'Caio Bezerra e João Pedro Jardim', momento: DESCIDA, musica: ['UDApZhXTpH8', 0] },
  { imagem: '20.webp', nome: 'Enzo Louro e Arthur Oliveira', momento: DESCIDA, musica: ['6ONRf7h3Mdk', 25] },
  { imagem: '21.webp', nome: 'Geovanna Russo', momento: DESCIDA, musica: ['rpemDBaFK0c', 175] },
  { imagem: '22.webp', nome: 'Guilherme Warrak e Luíza Góes', momento: DESCIDA, musica: ['F5TMU6916U8', 16] },
  { imagem: '23.webp', nome: 'Isabella Guimarães e Laura Viana', momento: DESCIDA, musica: ['Ht2O3xYjJik', 22] },
  { imagem: '24.webp', nome: 'Isabella Monteiro e Anna Carolina Russo', momento: DESCIDA, musica: ['XzKSPRqFg9E', 140] },
  { imagem: '25.webp', nome: 'Laís Boldrim', momento: DESCIDA, musica: ['myDIeOjqQos', 5] },
  { imagem: '26.webp', nome: 'Lívia Whitaker', momento: DESCIDA, musica: ['0ijm2Xui5N8', 16] },
  { imagem: '27.webp', nome: 'Maian Costa', momento: DESCIDA, musica: ['K5lOPu8qKio', 90] },
  { imagem: '28.webp', nome: 'Maria Clara Bispo', momento: DESCIDA, musica: ['E7NYFMKAbRQ', 35] },
  { imagem: '29.webp', nome: 'Maria Clara França', momento: DESCIDA, musica: ['J1VP4VHlUr0', 34] },
  { imagem: '30.webp', nome: 'Maria Eduarda Barroso', momento: DESCIDA, musica: ['cbX8s4qcbnA', 61] },
  { imagem: '31.webp', nome: 'Maria Luiza Pires', momento: DESCIDA, musica: ['UlFrV5GJA_4', 0] },
  { imagem: '32.webp', nome: 'Matheus Veiga', momento: DESCIDA, musica: ['A_MjCqQoLLA', 107] },
  { imagem: '33.webp', nome: 'Pietra Machado e Carolina Warrak', momento: DESCIDA, musica: ['OwHHaoPPv_s', 44] },
  { imagem: '34.webp', nome: 'Sophia Afonso', momento: DESCIDA, musica: ['RcsUoC6DO-Y', 34] },
  { imagem: '35.webp', nome: 'Suellen Bazillio', momento: DESCIDA, musica: ['ITAhCE9O_lA', 101] },
  { imagem: '36.webp', nome: 'Susana Liu', momento: DESCIDA, musica: ['bpOSxM0rNPM', 73] },
  { imagem: '37.webp', nome: 'Logo 32', momento: 'Pista de dança · deixar rodando' },
];
