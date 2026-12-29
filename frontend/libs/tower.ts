/** Metres on the ground: x to the right, y away from the tower. */
export type Ground = readonly [x: number, y: number];
export type Pixel = readonly [x: number, y: number];

interface Lens {
	/** Pixels across the drawing. */
	width: number;
	/** Where the tower stands, seen from the middle of the site: this far back and this far up. */
	back: number;
	up: number;
	/** Distance to the middle, in widths of the site. The shorter, the stronger the perspective. */
	distance: number;
	/** Pixels that the width of the site takes in the middle of the drawing. */
	span: number;
	/** Size of labels. */
	label: number;
	/** Is there room for words beside the numbers? */
	hasWords: boolean;
}

export const WIDE: Lens = { width: 1360, back: 90, up: 112, distance: 1.75, span: 1092, label: 1, hasWords: true };
/** Steeper and with larger labels, for a phone. */
export const NARROW: Lens = { width: 780, back: 58, up: 120, distance: 2.17, span: 672, label: 1.75, hasWords: false };

const round = (value: number): number => Math.round(value * 10) / 10;
const pathOf = (pixels: Pixel[]): string => `M${pixels.map((pixel) => pixel.join(' ')).join('L')}Z`;

export interface Solid {
	sides: { d: string; isFront: boolean }[];
	top: string;
}

/** Draws a site as it looks from its control tower. The middle of the site is pixel 0, 0. */
export const towerOver = (site: { mapWidth: number; mapHeight: number }, lens: Lens) => {
	const middle: Ground = [site.mapWidth / 2, site.mapHeight * 0.47];
	const slope = Math.hypot(lens.back, lens.up);
	const [along, down] = [lens.back / slope, lens.up / slope];
	const distance = lens.distance * site.mapWidth;
	const scale = lens.span / site.mapWidth;

	const place = ([x, y]: Ground, z = 0, [left, top]: Pixel = [0, 0]): Pixel => {
		const depth = y - middle[1];
		const zoom = (scale * distance) / (distance + depth * along - z * down);
		return [round((x - middle[0]) * zoom - left), round(-(depth * down + z * along) * zoom - top)];
	};

	/** An upright body on a base whose corners run counter-clockwise. Sides that face away are left out. */
	const solid = (base: Ground[], from: number, to: number, origin?: Pixel): Solid => ({
		sides: base.flatMap((a, i) => {
			const b = base[(i + 1) % base.length];
			const face = [place(a, from, origin), place(b, from, origin), place(b, to, origin), place(a, to, origin)];
			const turn = face.reduce((sum, [x, y], j) => {
				const [nextX, nextY] = face[(j + 1) % face.length];
				return sum + x * nextY - nextX * y;
			}, 0);
			return turn < 0 ? [{ d: pathOf(face), isFront: Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]) }] : [];
		}),
		top: pathOf(base.map((corner) => place(corner, to, origin))),
	});

	const flat = (corners: Ground[], z = 0, origin?: Pixel): string =>
		pathOf(corners.map((corner) => place(corner, z, origin)));

	return { ...lens, middle, place, solid, flat };
};

export type Tower = ReturnType<typeof towerOver>;

export const rectangle = (x: number, y: number, width: number, height: number): Ground[] => [
	[x, y],
	[x + width, y],
	[x + width, y + height],
	[x, y + height],
];

/** Corners given as forward and left of a point, turned with it. */
export const turned = ([x, y]: Ground, theta: number, corners: Ground[]): Ground[] =>
	corners.map(([forward, left]) => [
		x + forward * Math.cos(theta) - left * Math.sin(theta),
		y + forward * Math.sin(theta) + left * Math.cos(theta),
	]);
