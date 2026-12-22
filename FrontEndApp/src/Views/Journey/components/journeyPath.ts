// Pure helpers for the Journey path (mirrors mobile `journey_lane_layout.dart`). No runtime imports,
// so node --test can load it directly.

const zigZagPattern = [0, 1, 0, -1];

/** The horizontal place of a stage's `index`th node, from -1 (left) to 1 (right): a gentle wave. */
export const zigZag = (index: number) => zigZagPattern[((index % zigZagPattern.length) + zigZagPattern.length) % zigZagPattern.length];

const kindKeys: Record<string, string> = {
    learn: 'journeyKindLearn',
    game: 'journeyKindGame',
    map: 'journeyKindMap',
    lesson: 'journeyKindLesson',
    review: 'journeyKindReview',
};

/** The i18n key naming a step kind; an unknown kind is just a "Step". */
export const kindLabelKey = (kind: string) => Object.prototype.hasOwnProperty.call(kindKeys, kind) ? kindKeys[kind] : 'journeyKindOther';

export type JourneyNodeState = 'done' | 'next' | 'open' | 'locked';

// The geometry of a stage's lane: where its round nodes sit and the curve joining them. Mirrors
// mobile `journey_lane_layout.dart`.

/**
 * Node diameter, the larger node of the step to play, distance between nodes, the room above the
 * first node's centre (for the step to play's halo) and below the last, lane width and swing (px).
 */
export const PATH_NODE = 48;
export const PATH_NEXT_NODE = 60;
export const PATH_ROW = 84;
export const PATH_TOP = 44;
const PATH_TAIL = 44;
/** The width of the step to play's rings (a thin gap, then a soft ring). */
export const PATH_HALO = 8;
export const PATH_LANE = 340;
const PATH_SWING = 60;

/** A node's centre in the lane, and its state. */
export interface PathPoint { x: number; y: number; state: JourneyNodeState }

/** The nodes of a stage plus its end flag, the curved links between them, and the total height. */
export interface StageLayout { nodes: PathPoint[]; flag: PathPoint; links: { d: string; done: boolean }[]; height: number }

const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Lays out a stage's steps down a gentle wave, then the flag (done once the stage is). The line is a
 * smooth curve through every node (Catmull-Rom); a link is solid only when both its ends are done,
 * dotted otherwise.
 */
export function stageLayout(states: readonly JourneyNodeState[], stageDone: boolean): StageLayout {
    const all: JourneyNodeState[] = [...states, stageDone ? 'done' : 'locked'];
    const points: PathPoint[] = all.map((state, index) => ({
        x: PATH_LANE / 2 + zigZag(index) * PATH_SWING,
        y: PATH_TOP + PATH_ROW * index,
        state,
    }));
    const tangent = (i: number) => {
        const before = Math.max(0, i - 1);
        const after = Math.min(points.length - 1, i + 1);
        const span = after - before;
        return { x: (points[after].x - points[before].x) / span, y: (points[after].y - points[before].y) / span };
    };
    const links = points.slice(1).map((to, i) => {
        const from = points[i];
        const t1 = tangent(i);
        const t2 = tangent(i + 1);
        const c1 = `${round(from.x + t1.x / 3)} ${round(from.y + t1.y / 3)}`;
        const c2 = `${round(to.x - t2.x / 3)} ${round(to.y - t2.y / 3)}`;
        return { d: `M ${from.x} ${from.y} C ${c1} ${c2} ${to.x} ${to.y}`, done: from.state === 'done' && to.state === 'done' };
    });
    return { nodes: points.slice(0, -1), flag: points[points.length - 1], links, height: PATH_TOP + PATH_ROW * (points.length - 1) + PATH_TAIL };
}

/** The diameter of a node in `state`: the step to play is larger. */
export const nodeSize = (state: JourneyNodeState) => state === 'next' ? PATH_NEXT_NODE : PATH_NODE;

/** Which side of the step to play its "Continue" pill goes: the side with more room. */
export const pillSide = (x: number): 'left' | 'right' => x <= PATH_LANE / 2 ? 'right' : 'left';

/** The step dialog's button: disabled when locked, "Play again" when done, otherwise "Start". */
export function stepAction(state: JourneyNodeState): { key: string; disabled: boolean } {
    if (state === 'locked') return { key: 'journeyStepLocked', disabled: true };
    if (state === 'done') return { key: 'journeyReplay', disabled: false };
    return { key: 'journeyStart', disabled: false };
}
