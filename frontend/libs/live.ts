export interface Versioned {
	id: string;
	/** Grows with every change. */
	version: number;
}

export type ById<T> = Record<string, T>;

/** Adds one item unless a newer version of it is already there. */
export const mergeOne = <T extends Versioned>(items: ById<T>, item: T): ById<T> =>
	items[item.id]?.version > item.version ? items : { ...items, [item.id]: item };

/**
 * The answer of the API plus what came live since the connection opened. While the request was on its way, a live
 * message may already have brought something newer, or something that is not in the answer yet.
 */
export const mergeSnapshot = <T extends Versioned>(live: ById<T>, snapshot: T[]): ById<T> =>
	snapshot.reduce(mergeOne, live);
