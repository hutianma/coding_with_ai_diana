// Scrapbook bits (ephemera): paper things you'd tuck into a journal, like a ticket stub, a
// receipt, a stamp, a kraft label, a torn note, a pressed flower and strips of washi tape.
// Drawn for this app (100 × 100 SVG, like the other built-in stickers). Paper has no white
// die-cut outline: it's cut to its own shape.

const FONT = "ui-rounded, 'Arial Rounded MT Bold', system-ui, sans-serif";
const MONO = "ui-monospace, 'SF Mono', Menlo, Consolas, monospace";

// A zigzag from (x0, y) to (x1, y), `teeth` points sticking out by `depth` (for torn or cut edges)
function zigzag(x0, x1, y, teeth, depth) {
  const step = (x1 - x0) / (teeth * 2);
  let d = '';
  for (let i = 1; i <= teeth * 2; i++) d += ` L${+(x0 + step * i).toFixed(2)} ${i % 2 ? y + depth : y}`;
  return d;
}

// A strip of washi tape with torn ends, filled with `fill` (a color or a pattern), see-through,
// with a soft streak of light across it
function tape(fill, defs = '') {
  const strip = 'M7 40 L93 40 L91 43 L94 46 L91 49 L94 52 L91 55 L94 58 L92 60 L7 60 L9 57 L6 54 L9 51 L6 48 L9 45 L6 42Z';
  const sheen = '<linearGradient id="sheen" x1="0" y1="0" x2=".25" y2="1"><stop offset=".25" stop-color="#fff" stop-opacity="0"/><stop offset=".45" stop-color="#fff" stop-opacity=".45"/><stop offset=".65" stop-color="#fff" stop-opacity="0"/></linearGradient>';
  return `${defs}<defs>${sheen}</defs><path d="${strip}" fill="${fill}" opacity=".82"/><path d="${strip}" fill="#fff" opacity=".12"/><path d="${strip}" fill="url(#sheen)"/>`;
}

// A torn top edge: wobbly, the same every time
const TORN = [0, 1.6, 0.4, 2.2, 0.8, 1.9, 0.2, 1.4, 2.4, 0.6, 1.8, 0.3, 2, 1, 0, 1.7, 0.5, 2.3, 0.9, 1.2, 0.1];
const tornTop = (x0, x1, y) => TORN.map((d, i) => `L${+(x0 + ((x1 - x0) * i) / (TORN.length - 1)).toFixed(2)} ${+(y + d).toFixed(2)}`).join(' ');

// The receipt's cut bottom edge
const receiptPath = `M26 6 H74 V88${zigzag(74, 26, 88, 8, 4)} Z`;

// Holes around a stamp's edge (punched out through a mask)
function stampHoles() {
  let holes = '';
  for (let x = 20; x <= 80; x += 6) holes += `<circle cx="${x}" cy="14" r="2.2"/><circle cx="${x}" cy="86" r="2.2"/>`;
  for (let y = 20; y <= 80; y += 6) holes += `<circle cx="18" cy="${y}" r="2.2"/><circle cx="82" cy="${y}" r="2.2"/>`;
  return holes;
}

export const EPHEMERA_STICKERS = {
  ticket: {
    name: 'Ticket',
    svg: `<path fill="#ffd6e4" stroke="#e8a3bd" stroke-width="1" d="M8 30 H66 A4 4 0 0 0 74 30 H92 Q96 30 96 34 V66 Q96 70 92 70 H74 A4 4 0 0 0 66 70 H8 Q4 70 4 66 V34 Q4 30 8 30Z"/>`
      + '<rect x="8" y="34" width="56" height="32" rx="2" fill="none" stroke="#e8a3bd" stroke-width=".8" stroke-dasharray="2 1.5"/>'
      + '<line x1="70" y1="36" x2="70" y2="64" stroke="#e8a3bd" stroke-width="1.2" stroke-dasharray="2 2"/>'
      + `<text x="36" y="49" text-anchor="middle" font-family="${FONT}" font-size="9" font-weight="800" fill="#b8507a" textLength="50" lengthAdjust="spacingAndGlyphs">ADMIT ONE</text>`
      + `<text x="36" y="59" text-anchor="middle" font-family="${MONO}" font-size="5" fill="#b8507a">ROW 03 · SEAT 14</text>`
      + `<text x="84" y="46" text-anchor="middle" font-family="${MONO}" font-size="5" fill="#b8507a" transform="rotate(-90 84 46)">No. 0214</text>`
      + '<path fill="#ff8fbf" d="M84 59 l1.4 2.8 3 .4 -2.2 2.1 .5 3 -2.7 -1.4 -2.7 1.4 .5 -3 -2.2 -2.1 3 -.4Z"/>',
  },
  receipt: {
    name: 'Receipt',
    svg: `<path fill="#fbfaf6" stroke="#e3ddd3" stroke-width=".8" d="${receiptPath}"/>`
      + `<text x="50" y="16" text-anchor="middle" font-family="${MONO}" font-size="5.5" font-weight="700" fill="#5b5560">♡ RECEIPT ♡</text>`
      + '<line x1="30" y1="20" x2="70" y2="20" stroke="#bdb6ad" stroke-width=".6" stroke-dasharray="1.5 1"/>'
      + [26, 32, 38, 44, 50].map((y, i) => `<rect x="30" y="${y}" width="${[22, 18, 24, 16, 20][i]}" height="2" rx="1" fill="#cfc8bf"/><rect x="${[62, 64, 60, 64, 62][i]}" y="${y}" width="${[8, 6, 10, 6, 8][i]}" height="2" rx="1" fill="#cfc8bf"/>`).join('')
      + '<line x1="30" y1="56" x2="70" y2="56" stroke="#bdb6ad" stroke-width=".6" stroke-dasharray="1.5 1"/>'
      + `<text x="30" y="63" font-family="${MONO}" font-size="5" font-weight="700" fill="#5b5560">TOTAL</text>`
      + `<text x="70" y="63" text-anchor="end" font-family="${MONO}" font-size="5" fill="#ff6fa8">♡♡♡</text>`
      + [0, 2, 3, 5, 8, 9, 11, 13, 14, 16, 19, 20, 22, 24, 25, 27, 30, 31, 33, 35, 36, 38].map((x) => `<rect x="${31 + x}" y="69" width="${x % 3 ? 1 : 1.6}" height="9" fill="#5b5560"/>`).join('')
      + `<text x="50" y="84" text-anchor="middle" font-family="${MONO}" font-size="4" fill="#8a838c">THANK YOU</text>`,
  },
  stamp: {
    name: 'Stamp',
    svg: `<defs><mask id="m"><rect width="100" height="100" fill="#fff"/><g fill="#000">${stampHoles()}</g></mask></defs>`
      + '<g mask="url(#m)"><rect x="16" y="12" width="68" height="76" fill="#e6ddd0"/><rect x="16.6" y="12.6" width="66.8" height="74.8" fill="#fffdf8"/></g>'
      + '<rect x="23" y="19" width="54" height="62" fill="#bfe0f5"/>'
      + '<path fill="#cfeedd" d="M23 66 Q38 56 50 64 T77 60 V81 H23Z"/>'
      + '<path fill="#ff7aa8" d="M50 58 C38 50 34 42 38 36 C42 30 49 32 50 38 C51 32 58 30 62 36 C66 42 62 50 50 58Z"/>'
      + `<text x="27" y="29" font-family="${FONT}" font-size="7" font-weight="800" fill="#3b4a7a">LOVE</text>`
      + `<text x="73" y="77" text-anchor="end" font-family="${FONT}" font-size="9" font-weight="800" fill="#3b4a7a">25</text>`,
  },
  postmark: {
    name: 'Postmark',
    svg: '<g fill="none" stroke="#4f5d86" opacity=".78">'
      + '<circle cx="36" cy="50" r="24" stroke-width="2.4"/><circle cx="36" cy="50" r="17" stroke-width="1"/>'
      + '<path stroke-width="2" d="M62 38 q6 -4 12 0 t12 0 t12 0 M62 46 q6 -4 12 0 t12 0 t12 0 M62 54 q6 -4 12 0 t12 0 t12 0 M62 62 q6 -4 12 0 t12 0 t12 0"/></g>'
      + `<defs><path id="arc" d="M17.5 50 A18.5 18.5 0 0 1 54.5 50"/></defs>`
      + `<text font-family="${FONT}" font-size="5.5" font-weight="800" fill="#4f5d86" opacity=".8" letter-spacing=".8"><textPath href="#arc" startOffset="50%" text-anchor="middle">FAN MAIL</textPath></text>`
      + `<text x="36" y="57" text-anchor="middle" font-family="${FONT}" font-size="9" fill="#4f5d86" opacity=".8">♡</text>`,
  },
  kraftLabel: {
    name: 'Kraft label',
    svg: '<path fill="none" stroke="#f3ece1" stroke-width="1.6" d="M24 50 C14 40 8 28 14 18"/>'
      + '<path fill="#c8a27c" stroke="#a9825c" stroke-width=".8" d="M32 32 H88 Q92 32 92 36 V64 Q92 68 88 68 H32 L16 52 Q14 50 16 48Z"/>'
      + '<circle cx="26" cy="50" r="3.6" fill="#f3ece1" stroke="#a9825c" stroke-width=".8"/>'
      + `<text x="36" y="45" font-family="${MONO}" font-size="6" font-weight="700" fill="#5c3d22">MEMO</text>`
      + '<line x1="36" y1="53" x2="86" y2="53" stroke="#8d6845" stroke-width=".6" stroke-dasharray="1.5 1.2"/><line x1="36" y1="61" x2="86" y2="61" stroke="#8d6845" stroke-width=".6" stroke-dasharray="1.5 1.2"/>',
  },
  tornNote: {
    name: 'Torn note',
    svg: `<path fill="#fffefa" stroke="#e7e1d6" stroke-width=".6" d="M8 26 ${tornTop(8, 92, 22)} L92 80 L8 80Z"/>`
      + [36, 46, 56, 66, 76].map((y) => `<line x1="8" y1="${y}" x2="92" y2="${y}" stroke="#a9c8ec" stroke-width=".7"/>`).join('')
      + '<line x1="20" y1="24" x2="20" y2="80" stroke="#f3a3b5" stroke-width=".9"/>',
  },
  pressedFlower: {
    name: 'Pressed flower',
    svg: '<g opacity=".92">'
      + '<path fill="none" stroke="#8fae7a" stroke-width="2" stroke-linecap="round" d="M50 94 C48 78 52 62 50 46"/>'
      + '<path fill="#a9c591" d="M50 76 C40 72 34 64 32 58 C40 60 48 66 50 76Z"/><path fill="#a9c591" d="M50 68 C58 62 66 60 70 62 C66 68 58 70 50 68Z"/>'
      + '<path fill="none" stroke="#8fae7a" stroke-width="1.4" stroke-linecap="round" d="M50 62 C56 52 64 44 70 40"/>'
      + '<ellipse cx="72" cy="37" rx="4" ry="6" fill="#f6c9b8" transform="rotate(35 72 37)"/>'
      + [0, 40, 80, 120, 160, 200, 240, 280, 320].map((a) => `<ellipse cx="50" cy="30" rx="5" ry="11" fill="#f9e3d6" stroke="#ecc6b4" stroke-width=".6" transform="rotate(${a} 50 41)"/>`).join('')
      + '<circle cx="50" cy="41" r="6" fill="#e3b45c"/><circle cx="48.5" cy="39.5" r="2" fill="#f0cf86"/></g>',
  },
  filmStrip: {
    name: 'Film strip',
    svg: '<rect x="4" y="30" width="92" height="40" rx="2" fill="#2f2a33"/>'
      + Array.from({ length: 11 }, (_, i) => `<rect x="${7 + i * 8}" y="32.5" width="4" height="3" rx=".8" fill="#f4eff2"/><rect x="${7 + i * 8}" y="64.5" width="4" height="3" rx=".8" fill="#f4eff2"/>`).join('')
      + '<defs><linearGradient id="a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffd1e1"/><stop offset="1" stop-color="#c9b6ff"/></linearGradient>'
      + '<linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#bfe3ff"/><stop offset="1" stop-color="#b9e8c8"/></linearGradient>'
      + '<linearGradient id="c" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe7a8"/><stop offset="1" stop-color="#ffb8a8"/></linearGradient></defs>'
      + '<rect x="8" y="39" width="26" height="22" rx="1" fill="url(#a)"/><rect x="37" y="39" width="26" height="22" rx="1" fill="url(#b)"/><rect x="66" y="39" width="26" height="22" rx="1" fill="url(#c)"/>'
      + '<path fill="#fff" opacity=".7" d="M21 53 c-4 -3 -5 -5 -4 -7 c1 -2 3 -1.5 4 0 c1 -1.5 3 -2 4 0 c1 2 0 4 -4 7Z"/>',
  },
  paperClip: {
    name: 'Paper clip',
    svg: '<g fill="none" stroke-linecap="round" transform="rotate(-18 51 52)">'
      + '<path stroke="#8e96a3" stroke-width="4" d="M54 40 V70 A5 5 0 0 1 44 70 V26 A10 10 0 0 1 64 26 V76 A13 13 0 0 1 38 76 V34"/>'
      + '<path stroke="#eef1f5" stroke-width="1.2" opacity=".9" d="M54 40 V70 A5 5 0 0 1 44 70 V26 A10 10 0 0 1 64 26 V76 A13 13 0 0 1 38 76 V34"/></g>',
  },
  fragile: {
    name: 'Fragile',
    svg: '<rect x="6" y="28" width="88" height="44" rx="3" fill="#fffaf2" stroke="#d93a3a" stroke-width="3"/>'
      + `<text x="50" y="54" text-anchor="middle" font-family="'Arial Black', Arial, sans-serif" font-size="15" font-weight="900" fill="#d93a3a" textLength="72" lengthAdjust="spacingAndGlyphs">FRAGILE</text>`
      + `<text x="50" y="65" text-anchor="middle" font-family="${FONT}" font-size="6" font-weight="800" fill="#d93a3a">♡ HANDLE WITH LOVE ♡</text>`,
  },
  thisSideUp: {
    name: 'This side up',
    svg: '<g fill="#3d3a4a" opacity=".85"><path d="M32 18 L44 34 H37 V52 H27 V34 H20Z"/><path d="M68 18 L80 34 H73 V52 H63 V34 H56Z"/>'
      + '<rect x="16" y="56" width="68" height="2.5" rx="1"/></g>'
      + `<text x="50" y="72" text-anchor="middle" font-family="'Arial Black', Arial, sans-serif" font-size="9" font-weight="900" fill="#3d3a4a" opacity=".85" textLength="64" lengthAdjust="spacingAndGlyphs">THIS SIDE UP</text>`,
  },
  airMail: {
    name: 'Air mail',
    svg: '<defs><pattern id="s" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="10" height="10" fill="#fff"/><rect width="3.3" height="10" fill="#e2554f"/><rect x="5" width="3.3" height="10" fill="#3f6fc4"/></pattern></defs>'
      + '<rect x="8" y="30" width="84" height="40" rx="2" fill="url(#s)"/><rect x="13" y="35" width="74" height="30" fill="#fffdf8"/>'
      + `<text x="50" y="50" text-anchor="middle" font-family="${FONT}" font-size="11" font-weight="800" fill="#3f6fc4" letter-spacing="1">AIR MAIL</text>`
      + `<text x="50" y="60" text-anchor="middle" font-family="${MONO}" font-size="5" fill="#e2554f">BY POCKET POST</text>`,
  },
  tapePink: {
    name: 'Pink tape',
    svg: tape('url(#p)', '<defs><pattern id="p" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#ffc3d8"/><rect width="3" height="6" fill="#ff9ec4"/></pattern></defs>'),
  },
  tapeGrid: {
    name: 'Grid tape',
    svg: tape('url(#p)', '<defs><pattern id="p" width="5" height="5" patternUnits="userSpaceOnUse"><rect width="5" height="5" fill="#e6f0ff"/><path d="M0 0 H5 M0 0 V5" stroke="#8fb3e3" stroke-width=".7"/></pattern></defs>'),
  },
  tapeDots: {
    name: 'Dot tape',
    svg: tape('url(#p)', '<defs><pattern id="p" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="#fff1b8"/><circle cx="3" cy="3" r="1.3" fill="#f2b84b"/></pattern></defs>'),
  },
  tapeClear: {
    name: 'Clear tape',
    svg: tape('url(#p)', '<defs><pattern id="p" width="12" height="12" patternUnits="userSpaceOnUse"><rect width="12" height="12" fill="#f4f6fa" fill-opacity=".55"/><path fill="#d9b44a" d="M3 2 l.8 1.6 1.7 .2 -1.3 1.2 .3 1.7 -1.5 -.8 -1.5 .8 .3 -1.7 -1.3 -1.2 1.7 -.2Z"/><path fill="#b8c2d6" d="M9 8 l.6 1.2 1.3 .2 -1 .9 .2 1.3 -1.1 -.6 -1.1 .6 .2 -1.3 -1 -.9 1.3 -.2Z"/></pattern></defs>'),
  },
};
