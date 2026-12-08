import * as THREE from 'three';

// Full-matrix display from the WTMMB spec sheet: 48 x 27 amber pixels,
// default 5 x 7 font, up to 3 lines of 8 characters.
export const COLS = 48;
export const ROWS = 27;
const CELL = 24; // canvas pixels per LED pixel

// 5 x 7 font. Each glyph is 7 rows of 5 columns ('#' = lit).
const FONT = {
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
  '-': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
  '!': ['..#..', '..#..', '..#..', '..#..', '..#..', '.....', '..#..'],
  '.': ['.....', '.....', '.....', '.....', '.....', '.....', '..#..'],
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.####'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['.###.', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '#.#.#', '.#.#.'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  0: ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  1: ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  2: ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  3: ['#####', '...#.', '..#..', '...#.', '....#', '#...#', '.###.'],
  4: ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  5: ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  6: ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'],
  7: ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  8: ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  9: ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'],
};

function blankFrame() {
  return new Uint8Array(COLS * ROWS);
}

function setPixel(frame, x, y) {
  if (x >= 0 && x < COLS && y >= 0 && y < ROWS) frame[y * COLS + x] = 1;
}

// Centered text, 2 or 3 lines, laid out the way the sign's default font does it.
function textFrame(lines) {
  const frame = blankFrame();
  const pitch = lines.length === 3 ? 9 : 10;
  const blockHeight = (lines.length - 1) * pitch + 7;
  const top = Math.floor((ROWS - blockHeight) / 2);

  lines.forEach((line, li) => {
    const text = line.toUpperCase();
    const width = text.length * 6 - 1;
    const left = Math.floor((COLS - width) / 2);
    [...text].forEach((ch, ci) => {
      const glyph = FONT[ch] ?? FONT[' '];
      glyph.forEach((row, gy) => {
        [...row].forEach((cell, gx) => {
          if (cell === '#') setPixel(frame, left + ci * 6 + gx, top + li * pitch + gy);
        });
      });
    });
  });
  return frame;
}

// "Sequencing chevron arrows" arrow-board function: chevrons appear one at a time.
function chevronFrame(count, pointLeft) {
  const frame = blankFrame();
  for (let k = 0; k < count; k++) {
    const x0 = 1 + k * 16;
    for (let r = 0; r <= 20; r++) {
      const d = 10 - Math.abs(r - 10);
      for (let j = 0; j < 5; j++) {
        const x = x0 + d + j;
        setPixel(frame, pointLeft ? COLS - 1 - x : x, 3 + r);
      }
    }
  }
  return frame;
}

function buildProgram() {
  const page = (lines, duration = 3) => ({ frame: textFrame(lines), duration });
  const chevrons = [];
  for (let loop = 0; loop < 3; loop++) {
    for (let n = 1; n <= 3; n++) chevrons.push({ frame: chevronFrame(n, true), duration: 0.45 });
    chevrons.push({ frame: blankFrame(), duration: 0.35 });
  }
  return [
    page(['ROAD', 'WORK', 'AHEAD']),
    page(['RIGHT', 'LANE', 'CLOSED']),
    page(['MERGE', 'LEFT'], 2.2),
    ...chevrons,
    page(['REDUCE', 'SPEED']),
    page(['USE', 'CAUTION']),
  ];
}

// Pre-rendered sprite for one pixel: four LEDs behind a lens, lit or dark.
function pixelSprite(lit) {
  const c = document.createElement('canvas');
  c.width = c.height = CELL;
  const g = c.getContext('2d');
  const mid = CELL / 2;
  if (lit) {
    const glow = g.createRadialGradient(mid, mid, 0, mid, mid, CELL * 0.5);
    glow.addColorStop(0, 'rgba(255, 170, 20, 0.55)');
    glow.addColorStop(1, 'rgba(255, 140, 0, 0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, CELL, CELL);
  }
  const offset = CELL * 0.14;
  const radius = CELL * 0.11;
  g.fillStyle = lit ? '#ffc23a' : '#24221e';
  for (const dx of [-offset, offset]) {
    for (const dy of [-offset, offset]) {
      g.beginPath();
      g.arc(mid + dx, mid + dy, radius, 0, Math.PI * 2);
      g.fill();
    }
  }
  return c;
}

export function createLedDisplay() {
  const canvas = document.createElement('canvas');
  canvas.width = COLS * CELL;
  canvas.height = ROWS * CELL;
  const ctx = canvas.getContext('2d');

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;

  const litSprite = pixelSprite(true);
  const darkSprite = pixelSprite(false);

  function show(frame) {
    ctx.fillStyle = '#070707';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        ctx.drawImage(frame[y * COLS + x] ? litSprite : darkSprite, x * CELL, y * CELL);
      }
    }
    texture.needsUpdate = true;
  }

  const program = buildProgram();
  let index = 0;
  let elapsed = 0;
  show(program[0].frame);

  function update(dt) {
    elapsed += dt;
    if (elapsed >= program[index].duration) {
      elapsed = 0;
      index = (index + 1) % program.length;
      show(program[index].frame);
    }
  }

  return { texture, update };
}
