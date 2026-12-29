export interface RoadNode {
	id: string;
	x: number;
	y: number;
}

/** Where robots may drive on a site: points in metres, and straight two-way roads between them. */
export interface RoadMap {
	/** A node with the label of a STACK area is the place to pick up and drop there. */
	nodes: RoadNode[];
	roads: [from: string, to: string][];
}

const distance = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);

/** The node nearest to a place, or undefined when none is within `reach` metres. */
export const nodeNear = (map: RoadMap, place: { x: number; y: number }, reach: number): RoadNode | undefined =>
	map.nodes
		.filter((node) => distance(node, place) <= reach)
		.toSorted((a, b) => distance(a, place) - distance(b, place))[0];

/** The shortest way from one node to another with both ends (Dijkstra), or undefined when no road leads there. */
export const shortestPath = (map: RoadMap, from: string, to: string): RoadNode[] | undefined => {
	const nodes = new Map(map.nodes.map((node) => [node.id, node]));
	const lengths = new Map([[from, 0]]);
	const cameFrom = new Map<string, string>();
	const open = new Set(nodes.keys());

	while (open.size) {
		const [id] = [...open].toSorted((a, b) => (lengths.get(a) ?? Infinity) - (lengths.get(b) ?? Infinity));
		const length = lengths.get(id);
		if (length === undefined) return undefined;
		if (id === to) {
			const path = [id];
			while (path[0] !== from) path.unshift(cameFrom.get(path[0])!);
			return path.map((step) => nodes.get(step)!);
		}
		open.delete(id);
		for (const road of map.roads) {
			if (!road.includes(id)) continue;
			const next = road[0] === id ? road[1] : road[0];
			const nextLength = length + distance(nodes.get(id)!, nodes.get(next)!);
			if (nextLength < (lengths.get(next) ?? Infinity)) {
				lengths.set(next, nextLength);
				cameFrom.set(next, id);
			}
		}
	}
	return undefined;
};
