// Procedural pixel-art sprite compiler with caching.
// Each grid uses single-char palette keys; '.' is transparent.

export type Palette = Record<string, string>;

const spriteCache = new Map<string, HTMLCanvasElement>();

export function compileSprite(
  cacheKey: string,
  rows: string[],
  palette: Palette,
): HTMLCanvasElement {
  const existing = spriteCache.get(cacheKey);
  if (existing) return existing;

  const h = rows.length;
  const w = rows[0].length;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      const color = palette[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  spriteCache.set(cacheKey, canvas);
  return canvas;
}

export function getSpriteDataUrl(
  cacheKey: string,
  rows: string[],
  palette: Palette,
  scale = 3,
): string {
  const key = `url:${cacheKey}:${scale}`;
  const cached = dataUrlCache.get(key);
  if (cached) return cached;

  const base = compileSprite(cacheKey, rows, palette);
  const out = document.createElement('canvas');
  out.width = base.width * scale;
  out.height = base.height * scale;
  const ctx = out.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(base, 0, 0, out.width, out.height);
  const url = out.toDataURL('image/png');
  dataUrlCache.set(key, url);
  return url;
}

const dataUrlCache = new Map<string, string>();

// ----- HERO SPRITES (16x16, facing right) -----
const HERO_FRAME_A = [
  '.....OOOOOO.....',
  '....OHHHHHHO....',
  '...OHHhhhhHHO...',
  '...OHSSSSSSHO...',
  '...OSESSSESHO...',
  '...OSSSSSSSSO...',
  '....OSSSSSSO....',
  '..RROAAAAAAOR...',
  '.RROAACCAAAWO...',
  '.RROAAACAAAWO...',
  '...OAAAAAAAWO...',
  '...OBBBBBBBBO...',
  '....OBB..BBO....',
  '....OBB..BBO....',
  '...OKKO..OKKO...',
  '...OOOO..OOOO...',
];

const HERO_FRAME_B = [
  '.....OOOOOO.....',
  '....OHHHHHHO....',
  '...OHHhhhhHHO...',
  '...OHSSSSSSHO...',
  '...OSESSSESHO...',
  '...OSSSSSSSSO...',
  '....OSSSSSSO....',
  '..RROAAAAAAOR...',
  '.RROAAACAAAWO...',
  '.RROAACCAAAWO...',
  '...OAAAAAAAWO...',
  '...OBBBBBBBBO...',
  '...OBBO..OBBO...',
  '..OKKO....OKKO..',
  '..OOOO....OOOO..',
  '................',
];

const HERO_SLASH = [
  '.....OOOOOO..GG.',
  '....OHHHHHHO.GG.',
  '...OHHhhhhHHOG..',
  '...OHSSSSSSHOG..',
  '...OSESSSESHOG..',
  '...OSSSSSSSSHOG.',
  '....OSSSSSSOGG..',
  '..RROAAAAAAOYY..',
  '.RROAAACAAAAY...',
  '.RROAACCAAAAO...',
  '...OAAAAAAAOO...',
  '...OBBBBBBBBO...',
  '...OBBO..OBBO...',
  '...OKKO..OKKO...',
  '...OOOO..OOOO...',
  '................',
];

// ----- ENEMY SPRITES -----
const SLIME_A = [
  '................',
  '................',
  '................',
  '................',
  '......OOOO......',
  '....OOTTTTOO....',
  '...OTTTTTTAAO...',
  '..OTTTTTTTAAAO..',
  '..OTTEETTEATTO..',
  '.OTTTTTTTTTTTTO.',
  '.OTTDTTTTTTDDTO.',
  '.OTDDDDDDDDDDTO.',
  '..OOOOOOOOOOOO..',
  '................',
];

const SLIME_B = [
  '................',
  '................',
  '................',
  '................',
  '................',
  '.....OOOOOO.....',
  '...OOTTTTTTOO...',
  '..OTTTTTTTAAAO..',
  '.OTTTTEETTEATTO.',
  '.OTTTTTTTTTTTTO.',
  'OTTTDTTTTTTDDTTO',
  'OTDDDDDDDDDDDDTO',
  '.OOOOOOOOOOOOOO.',
  '................',
];

const BAT_A = [
  'OO............OO',
  'OTOO..OOOO..OOTO',
  'OTTTOOTTTTOOTTTO',
  '.OTTTTEETTEATTO.',
  '..OTTTTTTTTTTO..',
  '...OODTTTTDOO...',
  '.....OOTTOO.....',
  '......O..O......',
];

const BAT_B = [
  '................',
  '......OOOO......',
  '....OOTTTTOO....',
  '...OTTTEETTEO...',
  '..OTTTTTTTTTTO..',
  '.OTTTOODDOOTTTO.',
  'OTTO..OOOO..OTTO',
  'OO............OO',
];

const MUSHROOM_A = [
  '.....OOOOOO.....',
  '...OOATTTTAAO...',
  '..OATTATTTTAAO..',
  '.OAAATTTTTTATTO.',
  '.OTTTTTTTTTTTTO.',
  '..OOOOOOOOOOOO..',
  '...OCCCCCCCCO...',
  '...OCEECCEECO...',
  '...OCCCCCCCCO...',
  '....OCDDDDCO....',
  '....OOC..COO....',
  '...OKKO..OKKO...',
  '...OOOO..OOOO...',
];

const GOBLIN_A = [
  '..OO..OOOO..OO..',
  '.OTTOOTTTTOOTTO.',
  '..OTTTTEETTEOO..',
  '...OTTTTTTTOO...',
  '...OTAAWWAAO....',
  '..OOTDDDDDDOO...',
  '..ODODDDDDDODO..',
  '..OODDDDDDDDOO..',
  '...OODDD..DOO...',
  '...OTTO..OTTO...',
  '...OOOO..OOOO...',
];

const SKELETON_A = [
  '.....OOOOOO.....',
  '....OTTTTTTO....',
  '...OTTEETTEO....',
  '...OTTTDDTTO....',
  '....OOTTTTOO....',
  '.....OOTTOO.....',
  '...OOTTAATTOO...',
  '..OT.OOTTOO.TO..',
  '..O..OTTTTO..O..',
  '.....OT..TO.....',
  '....OTTO.OTTO...',
  '....OOOO.OOOO...',
];

const DARKMAGE_A = [
  '......OOOO......',
  '.....OTTTTO.....',
  '....OTTTTTTO....',
  '...OOTTTTTTOO...',
  '..OAAAAAAAAAAO..',
  '...OODDEEDDOO...',
  '....ODDDDDDO....',
  '...OTTTTTTTTO...',
  '..OTTTATTTTATO..',
  '..OTTTATTTTATO..',
  '..OTTTTTTTTTTO..',
  '...OOOOOOOOOO...',
];

const ARMOR_A = [
  '....OOOOOOOO....',
  '...OTTTAAATTT...',
  '..OTTTTEETTEO...',
  '..OTTTTTTTTTTO..',
  '.OOTTDTTTTDDTOO.',
  '.OTTTTAAAATTTTO.',
  '.OTTTTTAATTTTTO.',
  '.OOTTTTTTTTTTOO.',
  '..OTTTTDDTTTT...',
  '..OTTT.OO.TTT...',
  '..OKKO....OKKO..',
  '..OOOO....OOOO..',
];

const MIMIC_A = [
  '..OOOOOOOOOOOO..',
  '.OAAATTTATTTAAO.',
  '.OTTTTTTTTTTTTO.',
  '.OAAAWWWWWWWAAO.',
  '.OWEWWEWWWEWWWO.',
  '.OAAWWWWWWWWAAO.',
  '.OORRRRRRRRRROO.',
  '.OTTTAAAAATTTTO.',
  '.OTTTTAATTTATTO.',
  '.OOTTTTTTTTTTOO.',
  '..OOOOOOOOOOOO..',
];

// ----- DEMON KING (24x24 boss!) -----
const DEMON_KING_A = [
  '..AA................AA..',
  '.AWWA..OO..AA..OO..AWWA.',
  'AWWWWAOTTOATTAOTTOAWWWWA',
  'AWWWTTOOTTTTTTTOOTTTWWWA',
  '.AWWTTOTTTTTTTTOTTWWWA..',
  '..AWWTOTTEETTEATOTTWA...',
  '..AWWTOTTTTTTTTTOTTWA...',
  '...OWWOTDDWWDDTTOWWO....',
  '...OOWOOTTTTTTTOOWOO....',
  '....OOTTTAAAATTTTOO.....',
  '...OTTTTAWWWWATTTTO.....',
  '..OTTTTAAAWWWAAATTTO....',
  '..OTTTTAAAAAAAAATTTO....',
  '.OOTTTTTTTTTTTTTTTTOO...',
  '.OTTTOTTTTTTTTTTOTTTTO..',
  '.OTTO.OTTTDDTTTO.OTTTO..',
  '..OO..OTTT..TTTO..OOO...',
  '......OTTO..OTTO........',
  '.....OKKKO..OKKKO.......',
  '.....OOOOO..OOOOO.......',
];

// ----- ALLY SPRITES -----
const ALLY_ELF = [
  '....OOOOOO..',
  '...OTTTTTTO.',
  '..OTSSSSSSOO',
  '..OSEESSEES.',
  '...OSSSSSS..',
  '..OOTTTTOO..',
  '.OTTTAAATTB.',
  '.OTTTTTTTTB.',
  '..OTTTTTT.B.',
  '..OOT..TOO..',
  '..OKK..KKO..',
];

const ALLY_MAGE = [
  '.....OO.....',
  '...OOTTOO...',
  '..OTTTTTTO..',
  '.OAAATTTAAO.',
  '..OSEESSEO..',
  '..OSSSSSSO..',
  '..OOTTTTOO..',
  '.OTTAATAAO..',
  '.OTTTTTTTTO.',
  '..OTTTTTTO..',
  '..OKK..KKO..',
];

const ALLY_FAIRY = [
  'WW..OOOO..WW',
  'WWWOSSSSOWWW',
  '.WWOSEESOWW.',
  '..OOTTTTOO..',
  '..OAAATTAA..',
  '...OOTTOO...',
  '....O..O....',
];

const ALLY_WOLF = [
  'OO....OO....',
  'OTOO.OOTOO..',
  'OTTTTTTTTT..',
  '.OTTEETTEO..',
  '..OTTTTTTT..',
  'OOTTTTTTTTO.',
  'OOTTTAAATTTO',
  '..OT.OT..OT.',
  '..OO.OO..OO.',
];

const ALLY_GOLEM = [
  '...OOOOOO...',
  '..OTTTTTTO..',
  '.OTTTAAATTT.',
  '.OTTAEETATT.',
  'OOTTTTTTTTT.',
  'OTTTTAAATTT.',
  'OTTTAAAATTT.',
  'OOTTTTTTTTO.',
  '.OTTO..OTTO.',
  '.OOOO..OOOO.',
];

const ALLY_OWL = [
  '..OO....OO..',
  '.OTTOOOOTTO.',
  'OTTTTEETTTTO',
  'OTTTAAATTTTO',
  'OTTTWWWWTTTO',
  '.OTTTTTTTTO.',
  '..OTTTTTO...',
  '...AA..AA...',
];

// ----- ITEM / UI ICONS -----
const ICON_SWORD = [
  '..........OO',
  '.........OGG',
  '........OGGO',
  '.......OGGO.',
  '......OGGO..',
  '..OO.OGGO...',
  '.OGGOGGO....',
  '..OGGGO.....',
  '..OBBGO.....',
  '.OBBO.O.....',
  'OBBO........',
  'OOO.........',
];

const ICON_ARMOR = [
  '..OOO..OOO..',
  '.OGGGOOGGGO.',
  'OGGGGGGGGGGO',
  'OGGAAAGGAAOO',
  '.OGGGGGGGGO.',
  '.OGGGAAAGG..',
  '.OGGGGGGGGO.',
  '..OGGGGGGO..',
  '..OGGGGGGO..',
  '...OOOOOO...',
];

const ICON_RING = [
  '....AAAA....',
  '...AAWWAA...',
  '...AAWWAA...',
  '..OOAAAAOO..',
  '.OGGOOOOGGO.',
  'OGGO....OGGO',
  'OGGO....OGGO',
  'OGGO....OGGO',
  '.OGGOOOOGGO.',
  '..OOOOOOOO..',
];

const ICON_TROPHY = [
  '..OOOOOOOO..',
  '.OGGGGGGGGO.',
  'OOGGGWWGGGOO',
  'OGOGGGGGGOOG',
  'OOGGGWWGGGOO',
  '.OOGGGGGGOO.',
  '..OOGGGGOO..',
  '....OGGO....',
  '....OGGO....',
  '..OOGGGGOO..',
  '.OODDDDDDOO.',
  '.OOOOOOOOOO.',
];

const ICON_SKILL = [
  '....AAAA....',
  '...AWWWAA...',
  '..OAWWWWAO..',
  '.OAAAWWWAAO.',
  'OAAAWWWWAAAO',
  'OAAWWWWWWAAO',
  '.OAAAWWWAAO.',
  '..OAAAAAAO..',
  '...OAAAAO...',
  '....OOOO....',
];

export function getHeroSprite(
  frame: 'a' | 'b' | 'slash',
  armorColor: string,
  weaponColor: string,
  capeColor = '#c94a38',
): HTMLCanvasElement {
  const rows = frame === 'a' ? HERO_FRAME_A : frame === 'b' ? HERO_FRAME_B : HERO_SLASH;
  return compileSprite(`hero:${frame}:${armorColor}:${weaponColor}:${capeColor}`, rows, {
    O: '#261d19',
    H: '#5c3c28',
    h: '#8c5e3c',
    S: '#f7d5b5',
    E: '#261d19',
    A: armorColor,
    C: '#fff6e0',
    B: '#4a3d35',
    K: '#6e472b',
    R: capeColor,
    W: weaponColor,
    G: weaponColor,
    Y: '#fff4b8',
  });
}

export function getEnemySprite(
  spriteKey: string,
  tint: string,
  accent: string,
  frame: 0 | 1 = 0,
): HTMLCanvasElement {
  let rows = SLIME_A;
  if (spriteKey === 'slime' || spriteKey === 'ally_slime') rows = frame === 0 ? SLIME_A : SLIME_B;
  else if (spriteKey === 'bat') rows = frame === 0 ? BAT_A : BAT_B;
  else if (spriteKey === 'mushroom') rows = MUSHROOM_A;
  else if (spriteKey === 'goblin' || spriteKey === 'ally_kobold') rows = GOBLIN_A;
  else if (spriteKey === 'skeleton') rows = SKELETON_A;
  else if (spriteKey === 'darkmage') rows = DARKMAGE_A;
  else if (spriteKey === 'armor' || spriteKey === 'ally_knight') rows = ARMOR_A;
  else if (spriteKey === 'mimic') rows = MIMIC_A;
  else if (spriteKey === 'demon_king') rows = DEMON_KING_A;
  else if (spriteKey === 'ally_elf') rows = ALLY_ELF;
  else if (spriteKey === 'ally_mage') rows = ALLY_MAGE;
  else if (spriteKey === 'ally_fairy') rows = ALLY_FAIRY;
  else if (spriteKey === 'ally_wolf') rows = ALLY_WOLF;
  else if (spriteKey === 'ally_golem') rows = ALLY_GOLEM;
  else if (spriteKey === 'ally_owl') rows = ALLY_OWL;

  return compileSprite(`ent:${spriteKey}:${tint}:${accent}:${frame}`, rows, {
    O: '#241b17',
    T: tint,
    A: accent,
    D: darkenHex(tint, 0.25),
    E: spriteKey === 'demon_king' ? '#ffdd57' : spriteKey.startsWith('ally_') ? '#241b17' : '#ffdf6b',
    W: '#fffdf5',
    S: '#f7d5b5',
    B: '#7a5230',
    K: '#3d2c22',
    R: '#8c3b2e',
  });
}

const SKILL_ICON_GRIDS: Record<string, string[]> = {
  sk_slash: [
    '.........OO.',
    '.......OOWO.',
    '......OWAAO.',
    '.....OWAAO..',
    '....OOGAO...',
    '...OOGGO....',
    '..OOGGO..O..',
    '.OAGGO..OO..',
    '.OAAO..OAO..',
    '..OO..OAO...',
    '.....OOO....',
    '............',
  ],
  sk_heal: [
    '....OOOO....',
    '....OGGO....',
    '....OGGO....',
    '.OOOGWWGOOO.',
    '.OGGGWWGGGO.',
    '.OGWWWWWWGO.',
    '.OGGGWWGGGO.',
    '.OOOGWWGOOO.',
    '....OGGO....',
    '....OGGO....',
    '....OOOO....',
    '............',
  ],
  sk_fire: [
    '.....OO.....',
    '....OGGO....',
    '...OGGAGO...',
    '...OGAAAGO..',
    '..OGGAAAGO..',
    '.OGGAAWWAGO.',
    '.OGGAAWWAGO.',
    '.OGGAAWWAGO.',
    '..OGGAAAGO..',
    '...OGGGGO...',
    '....OOOO....',
    '............',
  ],
  sk_whirl: [
    '...OOOOOO...',
    '..OAAAAAAO..',
    '.OGGGWWGGGO.',
    'OGG..OO..GGO',
    'OG..OGGO..GO',
    'OG.OGWWGO.GO',
    'OG.OAWWAO.GO',
    'OG..OAAO..GO',
    'OGG..OO..GGO',
    '.OGGGWWGGGO.',
    '..OAAAAAAO..',
    '...OOOOOO...',
  ],
  sk_haste: [
    '......OOOO..',
    '.....OAAAO..',
    '....OGGAO...',
    '...OGGAO....',
    '..OGGGGOOO..',
    '.OOGGWWGGAO.',
    '..OOOGGGAO..',
    '....OGGAO...',
    '...OGGAO....',
    '..OAGAO.....',
    '..OAAO......',
    '...OO.......',
  ],
  sk_bolt: [
    '......OOO...',
    '.....OGGO...',
    '....OGWGO...',
    '...OGWGO....',
    '..OGWWGOOOO.',
    '.OGWWWWWWGO.',
    '.OOOOOWWGO..',
    '.....OGWGO..',
    '....OGWGO...',
    '...OGWGO....',
    '..OGAGO.....',
    '...OO.......',
  ],
  sk_ice: [
    '.....OO.....',
    '....OGWO....',
    '...OGWAGO...',
    '..OGWAAAGO..',
    '..OGWAAAGO..',
    '.OOGWAAAGOO.',
    '.OOGWAAAGOO.',
    '..OGGAAAG...',
    '..OGGGAGO...',
    '...OGGGO....',
    '....OGO.....',
    '.....O......',
  ],
  sk_meteor: [
    '.O.O.OOOO...',
    'O.O.OGGAGO..',
    '..OGGAAAGO..',
    '.OGGAAWWGGO.',
    '.OGGAAWWGGO.',
    '..OGGGGGGO..',
    '...OGGGGO...',
    '..OAAO.OAO..',
    '.OAAO...OO..',
    '..OO........',
    '............',
    '............',
  ],
  sk_holy: [
    '.....OO.....',
    '....OGGO....',
    '....OWWO....',
    '...OGWWGO...',
    '.OOOGWWGOOO.',
    '.OAAWWWWAAO.',
    '.OOOGWWGOOO.',
    '...OGWWGO...',
    '....OWWO....',
    '....OGGO....',
    '...OAAAAO...',
    '....OOOO....',
  ],
};

export function getEntityIconUrl(spriteKey: string, tint: string, accent: string, scale = 3): string {
  let rows = SLIME_A;
  if (spriteKey === 'sword') rows = ICON_SWORD;
  else if (spriteKey === 'armor_icon') rows = ICON_ARMOR;
  else if (spriteKey === 'ring') rows = ICON_RING;
  else if (spriteKey === 'trophy') rows = ICON_TROPHY;
  else if (spriteKey.startsWith('sk_')) rows = SKILL_ICON_GRIDS[spriteKey] ?? ICON_SKILL;
  else if (spriteKey === 'ally_slime') rows = SLIME_A;
  else if (spriteKey === 'ally_kobold') rows = GOBLIN_A;
  else if (spriteKey === 'ally_elf') rows = ALLY_ELF;
  else if (spriteKey === 'ally_knight') rows = ARMOR_A;
  else if (spriteKey === 'ally_mage') rows = ALLY_MAGE;
  else if (spriteKey === 'ally_fairy') rows = ALLY_FAIRY;
  else if (spriteKey === 'ally_wolf') rows = ALLY_WOLF;
  else if (spriteKey === 'ally_golem') rows = ALLY_GOLEM;
  else if (spriteKey === 'ally_owl') rows = ALLY_OWL;

  return getSpriteDataUrl(
    `icon:${spriteKey}:${tint}:${accent}`,
    rows,
    {
      O: '#241b17',
      T: tint,
      G: tint,
      A: accent,
      D: darkenHex(tint, 0.28),
      E: '#241b17',
      W: '#fffdf7',
      S: '#f7d5b5',
      B: '#70492e',
      K: '#3d2c22',
      R: '#8c3b2e',
    },
    scale,
  );
}

function darkenHex(hex: string, amount: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Math.max(0, Math.floor(parseInt(clean.slice(0, 2), 16) * (1 - amount)));
  const g = Math.max(0, Math.floor(parseInt(clean.slice(2, 4), 16) * (1 - amount)));
  const b = Math.max(0, Math.floor(parseInt(clean.slice(4, 6), 16) * (1 - amount)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}
