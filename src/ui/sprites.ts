// Hexadecimal palette indices. A dot leaves the pixel below it untouched.
export const PALETTE = [
  "--jar-wall", "--jar-shelf", "--jar-shadow", "--jar-rim", "--jar-glass", "--jar-inside",
  "--jar-dough", "--jar-dough-mark", "--jar-crust", "--jar-band", "--jar-light", "--jar-flour",
  "--scene-ponderer", "--scene-sour", "--scene-mold", "--scene-honey",
] as const;

export const CELL_SPRITES = {
  idle: [
    "......",
    ".3333.",
    "3FFFF3",
    "3A66A3",
    "363363",
    "3FFFF3",
    ".3333.",
  ],
  miller: [
    ".3333.",
    "3ABAB3",
    "3BBBB3",
    ".3333.",
    "3F3F3.",
    "3FF3B3",
    ".3333.",
  ],
  ponderer: [
    "333333",
    "3CCCC3",
    "3FCC33",
    "3A33A3",
    "3FFFF3",
    ".3663.",
    ".3333.",
  ],
  enzymer: [
    "..33..",
    ".3DD3.",
    "3DDDD3",
    "33FF3.",
    "3FF333",
    "3F3AD3",
    ".3333.",
  ],
  fermenter: [
    ".333..",
    "39993.",
    "333333",
    "3F33A3",
    "3FF333",
    "36663.",
    ".333..",
  ],
  sourer: [
    "...33.",
    ".33EE3",
    "3EEE3.",
    "3FFF33",
    "3F33D3",
    "3FF33.",
    ".333..",
  ],
} as const;

export const BUBBLE_SPRITE = [".7.", "7.7", ".7."];
export const FLOUR_SPRITE = [".A.", "AAA", ".A."];
export const SPARKLE_SPRITE = [".F.", "FAF", ".F."];
export const ROOM_SPRITE = [
  "..333..",
  ".3FAF3.",
  "3FAAAF3",
  "3FF3FF3",
  "3FF3FF3",
  "3333333",
];
export const ARCH_SPRITE = [
  "..33AA33..",
  ".378AA873.",
  "3773333773",
  "373.FF.373",
  "373....373",
  "333....333",
];
export const SPIRE_SPRITE = [
  "...3...",
  "..3A3..",
  "..373..",
  ".33333.",
  ".3FCF3.",
  ".3ACA3.",
  "373F373",
  "3333333",
];

export const GUARD_SPRITE = [".33.", "3CC3", ".6.2", "22.2"];
export const MOLD_SPRITES = {
  Jar: ["...E.E..E..", ".E.EEEEE.E.", "..EDEEEEDE.", "EEEDEEEEDEE", ".EEEEEEEEE.", "..DDEDDDEE."],
  Crock: ["...EE.EEEE.....", ".E.EEEEEEEE.E..", "..DEEEDEEEEDE.E", "EEDEEEDEEEEDEEE", ".EEEEEEEEEEEEE.", "..DDEDEDEDDDE.."],
  Monarch: [],
} as const;

// In Monarch order. A 16-by-16 silhouette draws at two canvas pixels per dot.
export const MONARCH_SPRITES = [
  ["...F....F....F..", "...FF..FFF..FF..", "...FFFFFFFFFFF..", "....F9F9F9F9F...",
    "....EEEEEEEEE...", "..EEEEEEEEEEEE..", ".EEEEEEEEEEEEEE.", "EEE6EEEEEEE6EEEE",
    ".EE3EEEEEEE3EEE.", ".EEEEEEEEEEEEEE.", "..EEE33333EEE...", "...EE63336EE....",
    "....EEEEEEE.....", "....DDEEDDD.....", "..DDDDDDDDDDD...", "..DD......DDD..."],
  [".....C....C.....", "....CC....CC....", "...CCC....CCC...", "...CCCCCCCCCC...",
    "..C55CCC55CCCC..", "..C53CCC35CCCC..", ".CCCCCCCCCCCCCC.", "CCCCCC33CCCCCCCC",
    "CCC333333333CCCC", ".C333A3A3A333CC.", "..CCCCCCCCCCCC..", "....CCCCCCCC....",
    ".....C3C3CC.....", "....CCC3CCCC....", "...CC.CCC.CCC...", "..CC...C...CC..."],
  ["..D..D....D..D..", "..DDDD....DDDD..", "DDDDEDDDDDDDEDDD", ".DDEEEEDDEEEEDD.",
    "..DEEEEDDEEEED..", "..DE6EE55EE6ED..", "..DE3ED55DE3ED..", ".DDDDDDDDDDDDD..",
    "DDEDEDDEDEDEDDEE", ".EEDDDDDDDDDEE..", "..ED3555553DE...", "...D3333333D....",
    "...DDDDDDDDD....", "...DE.DDD.ED....", "..DDE..D..EDD...", "..DDE.....EDD..."],
  [".......99.......", ".....9FFFF9.....", ".....9FFFF9.....", "...9FFFFFFFF9...",
    "..9F66666666F9..", ".9F6636663666F9.", "9FF6636663666FF9", "9F666666666666F9",
    ".9F6666666666F9.", "..9F66633666F9..", "...9FFF33FF9....", "....9FFFFF9.....",
    "...9FF999FF9....", "..9FF9...9FF9...", ".9FF9.....9FF9..", "99..........99.."],
  ["........5.......", ".......565......", "......56665.....", ".....5666665....",
    "....566666665...", "...56666666665..", "..5663666366665.", ".566636663666665",
    ".566666666666665", "5666666996666665", "5666666AA6666665", "5666666666666665",
    ".56666666666665.", "..55556665555...", ".555.55555.555..", "55..........55.."],
  ["..3333....3333..", "...3CC....CC3...", "....CC3333CC....", "...C33333333C...",
    "..C3333333333C..", ".C33F33333F333C.", "C333F33333F3333C", "C33333333333333C",
    ".C333333333333C.", ".C333CCCCCC333C.", "..C33A3AA3A33C..", "...C33333333C...",
    "....CCCCCCCC....", "...CC..CC..CC...", "..CC...CC...CC..", "..C....CC....C.."],
  [".E.D.E.D.E.D.E..", "..EDEDEDEDEDE...", "..EEEEEEEEEEE...", ".EEEDDDDDDDEEE..",
    ".EDD3DDDDD3DDE..", "EDD3A3DDD3A3DDE.", "EDD333DDD333DDE.", "EDDDDDDDDDDDDDE.",
    "EDDDD33333DDDDE.", "EDDD33AAA33DDDE.", ".EDD3333333DDE..", "..EDDDDDDDDDE...",
    "...EEEEEEEEE....", "..EE..EEE..EE...", ".EE....E....EE..", "EE..........EE.."],
  ["......F..F......", ".....F9FF9F.....", "..F.F999999F.F..", "..FF99999999FF..",
    "...FF333333FF...", "..F3333333333F..", ".F336333363333F.", ".F336333363333F.",
    "F33333333333333F", "F33333FFFF33333F", ".F333F9999F333F.", "..F333FFFF333F..",
    "...F33333333F...", "....FFFFFFFF....", "...F99F..F99F...", "..F99F....F99F.."],
] as const;

export const DAMAGE_GLYPHS: Readonly<Record<string, readonly string[]>> = {
  "0": ["AAA", "A.A", "A.A", "A.A", "AAA"], "1": [".A.", "AA.", ".A.", ".A.", "AAA"],
  "2": ["AA.", "..A", ".A.", "A..", "AAA"], "3": ["AA.", "..A", ".AA", "..A", "AA."],
  "4": ["A.A", "A.A", "AAA", "..A", "..A"], "5": ["AAA", "A..", "AA.", "..A", "AA."],
  "6": [".AA", "A..", "AAA", "A.A", "AAA"], "7": ["AAA", "..A", ".A.", ".A.", ".A."],
  "8": ["AAA", "A.A", "AAA", "A.A", "AAA"], "9": ["AAA", "A.A", "AAA", "..A", "AA."],
  ".": ["...", "...", "...", "...", ".A."], "-": ["...", "...", "AAA", "...", "..."],
  "+": ["...", ".A.", "AAA", ".A.", "..."], "e": ["...", "AAA", "AA.", "A..", "AAA"],
};

export function drawSprite(draw: (color: number, x: number, y: number) => void, rows: readonly string[], x: number, y: number, scale = 1) {
  for (const [row, pixels] of rows.entries()) {
    for (let column = 0; column < pixels.length; column += 1) {
      const pixel = pixels[column];
      if (pixel !== ".") draw(Number.parseInt(pixel!, 16), x + column * scale, y + row * scale);
    }
  }
}
