import { expect, it } from 'vitest';
import { mergeOne, mergeSnapshot } from './live';

const item = (id: string, version: number) => ({ id, version });

it('keeps a live change that is newer than the answer of the API', () => {
	expect(mergeSnapshot({ a: item('a', 3) }, [item('a', 2)])).toEqual({ a: item('a', 3) });
});

it('takes the answer of the API when it is newer', () => {
	expect(mergeSnapshot({ a: item('a', 2) }, [item('a', 5)])).toEqual({ a: item('a', 5) });
});

it('keeps what was created while the request was on its way', () => {
	expect(Object.keys(mergeSnapshot({ created: item('created', 1) }, [item('a', 1)]))).toEqual(['created', 'a']);
});

it('ignores a live message that arrives after a newer one', () => {
	const items = { a: item('a', 3) };
	expect(mergeOne(items, item('a', 2))).toBe(items);
	expect(mergeOne(items, item('a', 4)).a.version).toBe(4);
});
