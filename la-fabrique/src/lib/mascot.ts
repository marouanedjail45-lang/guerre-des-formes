// Le chat de La Fabrique, redessiné en SVG d'après assets/logo-original.png.
// Coordonnées dans le repère du logo d'origine (1672×941) pour pouvoir caler le dessin dessus.

export type Pose = 'peek' | 'face';

const INK = '#2B2420';
const WHITE = '#FFFFFF';
const CALICO = '#F4A26B';
const PINK = '#F6B8C8';
const BLUSH = '#F08CA8';
const W = 20; // épaisseur du trait (le logo a un gros contour noir)

const HEAD_TOP =
  'M 518 640 C 516 540 522 450 542 372 L 584 252 Q 602 212 632 242 L 722 322 ' +
  'Q 832 302 936 324 L 1040 248 Q 1074 222 1090 262 L 1124 380 C 1144 456 1150 540 1150 640';
const HEAD = {
  peek: `${HEAD_TOP} Z`,
  // De face : même tête, bas arrondi (favicon, petits usages).
  face: `${HEAD_TOP} C 1150 700 1110 716 1040 716 L 628 716 C 558 716 518 700 518 640 Z`,
};

const VIEWBOX: Record<Pose, string> = {
  peek: '404 196 864 456',
  face: '490 196 688 548',
};

let uid = 0;

export function mascotSvg(pose: Pose = 'peek', opts: { id?: string; standalone?: boolean } = {}): string {
  const id = opts.id ?? `chat${++uid}`;
  const head = HEAD[pose];
  const ns = opts.standalone ? ' xmlns="http://www.w3.org/2000/svg"' : '';

  const paws =
    pose === 'peek'
      ? `<g fill="${WHITE}" stroke="${INK}" stroke-width="${W}" stroke-linejoin="round" stroke-linecap="round">
    <path d="M 446 640 C 438 566 478 530 530 530 C 584 530 620 566 612 640 Z"/>
    <path d="M 1056 640 C 1048 566 1084 530 1138 530 C 1190 530 1228 566 1220 640 Z"/>
  </g>
  <g stroke="${INK}" stroke-width="8" stroke-linecap="round">
    <path d="M 516 612 L 516 632 M 546 612 L 546 632"/>
    <path d="M 1122 612 L 1122 632 M 1152 612 L 1152 632"/>
  </g>
  <path d="M 420 640 L 1252 640" stroke="${INK}" stroke-width="${W}" stroke-linecap="round"/>`
      : '';

  return `<svg${ns} viewBox="${VIEWBOX[pose]}">
  <defs><clipPath id="${id}-c"><path d="${head}"/></clipPath></defs>
  <path d="${head}" fill="${WHITE}"/>
  <path clip-path="url(#${id}-c)" fill="${CALICO}" d="M 480 180 L 744 180 L 724 320 C 708 392 668 446 600 470 C 570 480 540 482 500 482 Z"/>
  <path fill="${PINK}" d="M 594 380 C 590 334 598 300 610 284 Q 620 272 634 286 L 684 338 C 650 350 620 362 594 380 Z"/>
  <path fill="${PINK}" d="M 978 336 L 1046 290 Q 1060 280 1066 296 C 1072 320 1074 350 1070 382 C 1046 360 1012 344 978 336 Z"/>
  <path d="${head}" fill="none" stroke="${INK}" stroke-width="${W}" stroke-linejoin="round" stroke-linecap="round"/>
  <g stroke="${INK}" stroke-width="8" stroke-linecap="round">
    <path d="M 488 500 L 528 504 M 494 520 L 528 520"/>
    <path d="M 1140 504 L 1180 500 M 1140 520 L 1174 520"/>
  </g>
  <g class="chat-eyes" fill="${INK}">
    <circle cx="696" cy="540" r="44"/>
    <circle cx="956" cy="540" r="44"/>
  </g>
  <path d="M 796 546 Q 800 576 818 572 Q 828 568 828 552 Q 830 568 840 572 Q 858 576 862 546" fill="none" stroke="${INK}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
  <g stroke="${BLUSH}" stroke-width="7" stroke-linecap="round">
    <path d="M 656 596 L 662 606 M 672 596 L 678 606 M 688 596 L 694 606"/>
    <path d="M 924 596 L 930 606 M 940 596 L 946 606 M 956 596 L 962 606"/>
  </g>${paws ? '\n  ' + paws : ''}
</svg>`;
}
