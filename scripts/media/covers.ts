import { createHash } from "node:crypto";
import { encodePng, type Pixel } from "./png.js";

export type Motif = "rings" | "stripes" | "hills" | "portrait";

function hsl(h: number, s: number, l: number): Pixel {
  const a = s * Math.min(l, 1 - l);
  const channel = (n: number) => {
    const k = (n + h * 12) % 12;
    return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return [channel(0), channel(8), channel(4)];
}

const mix = (a: Pixel, b: Pixel, t: number): Pixel => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
/** 0 outside, 1 inside, with a soft edge about one pixel wide. */
const edge = (distance: number, size: number) => Math.max(0, Math.min(1, 0.5 - distance * size));

/** Draws a flat geometric cover. The seed picks the colours, so output is reproducible. */
export function drawCover(seed: string, motif: Motif, size = 480): Buffer {
  const bytes = createHash("sha256").update(seed).digest();
  const random = (i: number) => (bytes[i] as number) / 255;
  const hue = random(0);
  const dark = hsl(hue, 0.55, 0.2);
  const base = hsl((hue + 0.04) % 1, 0.55, 0.36);
  const light = hsl((hue + 0.1 + random(1) * 0.1) % 1, 0.7, 0.66);
  const cx = 0.3 + random(2) * 0.4;
  const cy = 0.3 + random(3) * 0.4;

  return encodePng(size, (px, py) => {
    const x = (px + 0.5) / size;
    const y = (py + 0.5) / size;
    const background = mix(base, dark, y);

    if (motif === "rings") {
      const d = Math.hypot(x - cx, y - cy);
      const band = Math.floor(d * 9);
      const disc = edge(d - 0.09, size);
      return mix(band % 2 === 0 ? background : mix(background, light, 0.28), light, disc);
    }
    if (motif === "stripes") {
      const t = x * Math.cos(cx * 2) + y * Math.sin(cx * 2);
      return mix(background, light, [0, 0.18, 0.42, 0.75][Math.floor(t * 9) % 4] as number);
    }
    if (motif === "hills") {
      let color = mix(background, light, edge(Math.hypot(x - cx, y - 0.32) - 0.12, size));
      for (let layer = 0; layer < 3; layer++) {
        const line =
          0.55 + layer * 0.14 + 0.06 * Math.sin(x * (5 + layer * 2) + random(4 + layer) * 6);
        color = mix(color, mix(base, dark, 0.35 + layer * 0.3), edge(line - y, size));
      }
      return color;
    }
    const head = Math.hypot(x - 0.5, y - 0.4) - 0.17;
    const shoulders = Math.hypot((x - 0.5) / 1.15, y - 0.98) - 0.33;
    return mix(background, light, edge(Math.min(head, shoulders), size));
  });
}
