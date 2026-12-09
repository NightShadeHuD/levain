// Hexadecimal palette indices. A dot leaves the pixel below it untouched.
export const PALETTE = [
  "--jar-wall", "--jar-shelf", "--jar-shadow", "--jar-rim", "--jar-glass", "--jar-inside",
  "--jar-dough", "--jar-dough-mark", "--jar-crust", "--jar-band", "--jar-light", "--jar-flour",
  "--scene-ponderer", "--scene-sour", "--scene-mold", "--scene-honey",
] as const;

export const CELL_SPRITES = {
  idle: [".FF.", "F66F", "F36F", ".FF."],
  miller: [".AA.", "A66A", "F36F", ".FF."],
  ponderer: [".CC.", "C66C", "F36F", ".FF."],
  enzymer: [".DD.", "D66D", "F36F", ".FF."],
  fermenter: [".99.", "9669", "F36F", ".FF."],
  sourer: [".EE.", "E66E", "F36F", ".FF."],
} as const;

export const BUBBLE_SPRITE = [".7.", "7.7", ".7."];
export const FLOUR_SPRITE = [".A.", "AAA", ".A."];
export const ROOM_SPRITE = ["..777..", ".76667.", "7666667", "7667667", "7777777"];
export const ARCH_SPRITE = ["..777777..", ".77666677.", "7766666677", "7766666677", "77.7777.77"];
export const SPIRE_SPRITE = ["...7...", "..777..", "..767..", ".77677.", ".76667.", "7766677", "7777777"];

export function drawSprite(draw: (color: number, x: number, y: number) => void, rows: readonly string[], x: number, y: number) {
  for (const [row, pixels] of rows.entries()) {
    for (let column = 0; column < pixels.length; column += 1) {
      const pixel = pixels[column];
      if (pixel !== ".") draw(Number.parseInt(pixel!, 16), x + column, y + row);
    }
  }
}
