import type { Raster, Rect } from "./vision";
import type { Proposal } from "./review";
import { digest } from "../lib/workspace";
import { objectId } from "./units";

export const side = 64;
export function crop(img: Raster, rect: Rect) {
  const [x, y, w, h] = rect;
  const width = img.width * w,
    height = img.height * h,
    scale = Math.max(width, height) / (side - 4);
  if (Math.min(width, height) < 4) throw Error("Select a larger sign.");
  const pixels: number[] = [];
  for (let j = 0; j < side; j++)
    for (let i = 0; i < side; i++) {
      const u = width / 2 + (i + 0.5 - side / 2) * scale,
        v = height / 2 + (j + 0.5 - side / 2) * scale;
      if (u < 0 || u >= width || v < 0 || v >= height) {
        pixels.push(255);
        continue;
      }
      const p = 4 * (Math.floor(y * img.height + v) * img.width + Math.floor(x * img.width + u));
      const [r, g, b, a] = img.data.subarray(p, p + 4);
      pixels.push(Math.round(255 - ((255 - (r * 0.299 + g * 0.587 + b * 0.114)) * a) / 255));
    }
  return pixels;
}

export function trace(pixels: number[], contrast = 12) {
  const w = side;
  // Local threshold at two radii for uneven backgrounds. Keep a white border.
  const ink = new Uint8Array(w * w);
  for (let y = 1; y < w - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      for (const radius of [3, 8]) {
        let sum = 0,
          n = 0;
        for (let j = Math.max(y - radius, 0); j <= Math.min(y + radius, w - 1); j++)
          for (let i = Math.max(x - radius, 0); i <= Math.min(x + radius, w - 1); i++) {
            sum += pixels[j * w + i];
            n++;
          }
        if (pixels[p] + contrast < sum / n) {
          ink[p] = 1;
          break;
        }
      }
    }
  const mask = ink.slice();
  const around = (p: number) => [-w, 1 - w, 1, w + 1, w, w - 1, -1, -w - 1].map((k) => ink[p + k]);
  const starts = (a: number[]) => a.filter((v, i) => !v && a[(i + 1) % 8]).length;
  // Zhang–Suen thinning, two simultaneous deletion subiterations.
  for (let round = 0; round < w; round++) {
    let changed = false;
    for (const phase of [0, 1]) {
      const drop = [];
      for (let p = w; p < ink.length - w; p++)
        if (ink[p]) {
          const a = around(p),
            count = a.reduce((s, v) => s + v, 0);
          if (count < 2 || count > 6 || starts(a) !== 1) continue;
          const [n, , e, , s, , west] = a;
          if (phase ? n * e * west || n * s * west : n * e * s || e * s * west) continue;
          drop.push(p);
        }
      for (const p of drop) ink[p] = 0;
      if (drop.length) changed = true;
    }
    if (!changed) break;
  }
  let ends = 0,
    branches = 0;
  const points = [];
  for (let i = w; i < ink.length - w; i++)
    if (ink[i]) {
      const a = around(i),
        degree = a.reduce((s, v) => s + v, 0);
      if (!degree) continue;
      ends += +(degree === 1);
      branches += +(starts(a) >= 3);
      points.push(i);
    }
  return {
    points,
    ends,
    branches,
    mask: [...mask],
    density: mask.reduce((s, v) => s + v, 0) / (side * side),
  };
}

type Shape = ReturnType<typeof trace>;
function distances(s: Shape) {
  const map = new Uint8Array(side * side).fill(16);
  for (const p of s.points) map[p] = 0;
  for (let p = 0; p < map.length; p++)
    map[p] = Math.min(map[p], p >= side ? map[p - side] + 1 : 16, p % side ? map[p - 1] + 1 : 16);
  for (let p = map.length - 1; p >= 0; p--)
    map[p] = Math.min(
      map[p],
      p < map.length - side ? map[p + side] + 1 : 16,
      p % side !== side - 1 ? map[p + 1] + 1 : 16,
    );
  return { map, points: s.points };
}
type Field = ReturnType<typeof distances>;
function registration(a: Field, b: Field, trim: number) {
  if (!a.points.length || !b.points.length) return null;
  function directed(x: Field, y: Field, dx: number, dy: number) {
    const counts = new Uint16Array(17);
    for (const p of x.points) {
      const col = (p % side) + dx;
      counts[col < 0 || col >= side ? 16 : (y.map[p + dx + dy * side] ?? 16)]++;
    }
    const take = Math.ceil((1 - trim) * x.points.length);
    let remaining = take,
      sum = 0;
    for (let i = 0; i <= 16 && remaining; i++) {
      const n = Math.min(remaining, counts[i]);
      remaining -= n;
      sum += i * n;
    }
    return sum / take;
  }
  let best = { distance: Infinity, dx: 0, dy: 0 };
  for (const dx of [0, -2, 2, -4, 4])
    for (const dy of [0, -2, 2, -4, 4]) {
      const distance = (directed(a, b, dx, dy) + directed(b, a, -dx, -dy)) / 2;
      if (distance < best.distance) best = { distance, dx, dy };
    }
  return best;
}
export const compareShapes = (a: Shape, b: Shape, damage: boolean) =>
  registration(distances(a), distances(b), damage ? 0.15 : 0);

export type Case = { code: string; pixels: number[]; record: Proposal; hand: string };
export function palaeography(cases: Case[], bundled: boolean, damage: boolean, excludeHand: boolean) {
  const entries = cases.map((c) => {
    const shape = trace(c.pixels);
    return { c, shape, field: distances(shape), object: objectId(c.record.id, bundled) };
  });
  return entries.map(({ c, shape, field, object }) => {
    const seen = new Set<string>();
    const distancesByCrop = entries
      .flatMap((other) => {
        if (
          object === other.object ||
          (excludeHand && (!c.hand || !other.c.hand || c.hand === other.c.hand))
        )
          return [];
        const fit = registration(field, other.field, damage ? 0.15 : 0);
        return fit
          ? [
              {
                ...fit,
                object: other.object,
                hand: other.c.hand,
                reading: other.c.record.reading,
                variant: other.c.record.variant,
                code: other.c.code,
              },
            ]
          : [];
      })
      .sort((a, b) => a.distance - b.distance);
    const matches = distancesByCrop.filter((x) => {
      if (seen.has(x.object)) return false;
      seen.add(x.object);
      return true;
    });
    return {
      code: c.code,
      object,
      hand: c.hand,
      reading: c.record.reading,
      variant: c.record.variant,
      ends: shape.ends,
      branches: shape.branches,
      length: shape.points.length,
      ink: shape.density,
      matches,
      sameLabel: distancesByCrop.filter((m) => m.reading === c.record.reading && m.code > c.code),
      best: matches[0] ?? null,
      correct: matches.length ? matches[0].reading === c.record.reading : null,
    };
  });
}

export type Packet = {
  kind: "blind-crops-1";
  items: { code: string; pixels: number[] }[];
  batch: string;
};
export function packet(cases: Case[]): Packet {
  const items = cases.map(({ code, pixels }) => ({ code, pixels }));
  return { kind: "blind-crops-1", items, batch: digest(items.map((i) => [i.code, i.pixels])) };
}
export function validatePacket(p: Packet) {
  if (
    p?.kind !== "blind-crops-1" ||
    !Array.isArray(p.items) ||
    !p.items.length ||
    p.items.length > 60 ||
    new Set(p.items.map((i) => i.code)).size !== p.items.length ||
    p.items.some(
      (i) =>
        !/^[-0-9a-f]{8,40}$/i.test(i.code) ||
        !Array.isArray(i.pixels) ||
        i.pixels.length !== side * side ||
        i.pixels.some((n) => !Number.isInteger(n) || n < 0 || n > 255),
    ) ||
    p.batch !== digest(p.items.map((i) => [i.code, i.pixels]))
  )
    throw Error("Invalid or changed blind pack.");
  return p;
}
export type Answer = { code: string; reading: string; notes: string; confidence: number };
export type Report = { kind: "blind-report-1"; batch: string; reviewer: string; answers: Answer[] };
export function checkReport(p: Packet, r: Report) {
  const codes = new Set(p.items.map((x) => x.code));
  if (
    r?.kind !== "blind-report-1" ||
    r.batch !== p.batch ||
    typeof r.reviewer !== "string" ||
    !r.reviewer.trim() ||
    r.reviewer.length > 100 ||
    !Array.isArray(r.answers) ||
    r.answers.length !== codes.size ||
    r.answers.some(
      (a) =>
        !codes.delete(a.code) ||
        typeof a.reading !== "string" ||
        !a.reading.trim() ||
        a.reading.length > 100 ||
        typeof a.notes !== "string" ||
        a.notes.length > 2000 ||
        !Number.isFinite(a.confidence) ||
        a.confidence < 0 ||
        a.confidence > 1,
    )
  )
    throw Error("Supply one complete response per crop, a reviewer ID and the matching pack.");
  return r;
}

export function agreement(p: Packet, a: Report, b: Report) {
  checkReport(p, a);
  checkReport(p, b);
  if (a.reviewer.trim().toLowerCase() === b.reviewer.trim().toLowerCase())
    throw Error("Two distinct reviewers required.");
  const pairs = p.items.map(({ code }) => {
    const x = a.answers.find((v) => v.code === code)!,
      y = b.answers.find((v) => v.code === code)!;
    const eligible = x.reading.trim() !== "?" && y.reading.trim() !== "?";
    return { code, x, y, eligible, agrees: eligible && x.reading.trim() === y.reading.trim() };
  });
  const eligible = pairs.filter((x) => x.eligible),
    n = eligible.length;
  const matches = pairs.filter((x) => x.agrees).length;
  const chance = n
    ? eligible.reduce(
        (s, x) => s + eligible.filter((y) => x.x.reading.trim() === y.y.reading.trim()).length,
        0,
      ) /
      (n * n)
    : 0;
  return {
    pairs,
    n,
    matches,
    abstained: pairs.length - n,
    kappa: n && chance < 1 ? (matches / n - chance) / (1 - chance) : null,
  };
}
