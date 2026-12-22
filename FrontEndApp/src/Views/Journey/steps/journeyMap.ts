// Pure helpers for a `map` step (mirrors mobile journey_map_plot.dart). No runtime imports,
// so node --test can load it directly.

/** A place of a `map` step; places without numeric in-range coordinates are dropped. */
export interface JourneyMapPlace {
    /** 1-based, as shown on the pin and in the list. */
    number: number;
    name: string;
    lat: number;
    lng: number;
    ref: string;
}

export interface Point { x: number; y: number }

const object = (value: unknown): Record<string, any> =>
    value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, any> : {};
const str = (value: unknown) => (value == null ? '' : String(value)).trim();

function toNumber(value: unknown): number | null {
    let n: number;
    if (typeof value === 'number') n = value;
    else if (typeof value === 'string' && value.trim() !== '') n = Number(value);
    else return null;
    return Number.isFinite(n) ? n : null;
}

/** The valid places of a map payload, in order, each with the index it had in the payload (the route refers to those). */
export function mapPlaces(payload: unknown): Array<{ index: number; place: JourneyMapPlace }> {
    const raw = object(payload).places;
    if (!Array.isArray(raw)) return [];
    const out: Array<{ index: number; place: JourneyMapPlace }> = [];
    raw.forEach((item, index) => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) return;
        const lat = toNumber(item.lat);
        const lng = toNumber(item.lng);
        if (lat == null || lng == null || Math.abs(lat) > 90 || Math.abs(lng) > 180) return;
        out.push({ index, place: { number: out.length + 1, name: str(item.name), lat, lng, ref: str(item.ref) } });
    });
    return out;
}

/** The route as positions in the valid place list (unknown indexes skipped); empty unless at least 2 remain. */
export function mapRoute(payload: unknown, places: Array<{ index: number }>): number[] {
    const raw = object(payload).route;
    if (!Array.isArray(raw)) return [];
    const route: number[] = [];
    for (const value of raw) {
        const index = toNumber(value);
        if (index == null) continue;
        const at = places.findIndex((p) => p.index === Math.trunc(index));
        if (at >= 0) route.push(at);
    }
    return route.length >= 2 ? route : [];
}

export const mapsUrl = (place: { lat: number; lng: number }) =>
    `https://www.google.com/maps/search/?api=1&query=${place.lat},${place.lng}`;

/**
 * Projects the places into a width x height box with padding: equirectangular, longitude scaled by
 * the cosine of the middle latitude, the same scale on both axes, and at least half a degree of span
 * so close or single places stay centred.
 */
export function projectPlaces(places: Array<{ lat: number; lng: number }>, width: number, height: number, padding: number): Point[] {
    if (!places.length) return [];
    const lats = places.map((p) => p.lat);
    const midLat = (Math.min(...lats) + Math.max(...lats)) / 2;
    const cosLat = Math.min(1, Math.max(0.2, Math.cos((midLat * Math.PI) / 180)));
    const xs = places.map((p) => p.lng * cosLat);
    const ys = places.map((p) => -p.lat);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const spanX = Math.max(maxX - minX, 0.5);
    const spanY = Math.max(maxY - minY, 0.5);
    const scale = Math.min((width - padding * 2) / spanX, (height - padding * 2) / spanY);
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    return xs.map((x, i) => ({ x: width / 2 + (x - cx) * scale, y: height / 2 + (ys[i] - cy) * scale }));
}

/**
 * A route leg between two pins: the line trimmed to the pin edges and an arrow head (3 points) at
 * the destination, or null when the pins are too close to draw one.
 */
export function routeLeg(from: Point, to: Point, pinRadius: number, head = 10): { start: Point; end: Point; arrow: Point[] } | null {
    const dx = to.x - from.x, dy = to.y - from.y;
    const length = Math.hypot(dx, dy);
    if (length <= pinRadius * 2 + 4) return null;
    const ux = dx / length, uy = dy / length;
    const start = { x: from.x + ux * (pinRadius + 2), y: from.y + uy * (pinRadius + 2) };
    const end = { x: to.x - ux * (pinRadius + 4), y: to.y - uy * (pinRadius + 4) };
    const nx = -uy, ny = ux;
    const bx = end.x - ux * head, by = end.y - uy * head;
    const w = head * 0.6;
    return { start, end, arrow: [end, { x: bx + nx * w, y: by + ny * w }, { x: bx - nx * w, y: by - ny * w }] };
}
