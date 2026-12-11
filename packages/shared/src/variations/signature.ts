export type SignaturePoint = { x: number; y: number };
export type SignatureStroke = SignaturePoint[];

export interface ParsedSignature {
  width: number;
  height: number;
  strokes: SignatureStroke[];
}

export function serializeSignature(strokes: SignatureStroke[], width: number, height: number): string {
  return JSON.stringify({
    v: 1,
    w: Math.round(width),
    h: Math.round(height),
    strokes: strokes.map((stroke) =>
      stroke.map((point) => [Math.round(point.x * 10) / 10, Math.round(point.y * 10) / 10])
    ),
  });
}

export function parseSignature(raw: string | null | undefined): ParsedSignature | null {
  if (!raw || !raw.trim().startsWith('{')) return null;
  try {
    const data = JSON.parse(raw) as {
      v?: number;
      w?: number;
      h?: number;
      strokes?: unknown;
    };
    if (data.v !== 1 || !Array.isArray(data.strokes)) return null;
    const strokes: SignatureStroke[] = [];
    for (const stroke of data.strokes) {
      if (!Array.isArray(stroke)) continue;
      const points: SignaturePoint[] = [];
      for (const point of stroke) {
        if (!Array.isArray(point) || point.length < 2) continue;
        const x = Number(point[0]);
        const y = Number(point[1]);
        if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
        points.push({ x, y });
      }
      if (points.length > 0) strokes.push(points);
    }
    if (strokes.length === 0) return null;
    return {
      width: Number.isFinite(data.w) && (data.w ?? 0) > 0 ? (data.w as number) : 320,
      height: Number.isFinite(data.h) && (data.h ?? 0) > 0 ? (data.h as number) : 160,
      strokes,
    };
  } catch {
    return null;
  }
}
