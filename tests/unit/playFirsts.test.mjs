// 선곡 기록의 '첫 선곡' 표시(#452): 쪽마다 묻는 기간, 표시할 선곡, 답을 합치기.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { firstsWindowParams, firstPlayIds, mergeFirsts } from '../../src/lib/playFirsts.js';

const play = (id, date, musicId) => ({ id, date, music_id: musicId });

test('the window spans the oldest and newest dates of a page, newest first', () => {
	const rows = [play(5, '2026-11-23', 1), play(4, '2026-11-02', 6), play(3, '2026-10-13', 2)];
	assert.equal(firstsWindowParams(rows)?.toString(), 'kind=work&start=2026-10-13&end=2026-11-23');
});

test('the window is the same for ?order=oldest (oldest first) and sends nothing else', () => {
	const rows = [play(3, '2026-10-13', 2), play(4, '2026-11-02', 6), play(5, '2026-11-23', 1)];
	const params = firstsWindowParams(rows);
	assert.deepEqual([...(params?.keys() ?? [])], ['kind', 'start', 'end']);
	assert.equal(params?.get('start'), '2026-10-13');
	assert.equal(params?.get('end'), '2026-11-23');
});

test('one day gives a one-day window', () => {
	const rows = [play(1, '2026-09-15', 7), play(2, '2026-09-15', 7)];
	assert.equal(firstsWindowParams(rows)?.toString(), 'kind=work&start=2026-09-15&end=2026-09-15');
});

test('invalid or missing dates are skipped', () => {
	const rows = [
		play(1, '2026-02-30', 1),
		play(2, '', 1),
		{ id: 3, music_id: 1 },
		play(4, '2026-10-05', 3),
		play(5, '2026/12/01', 1),
		play(6, '2026-09-15', 7)
	];
	assert.equal(firstsWindowParams(rows)?.toString(), 'kind=work&start=2026-09-15&end=2026-10-05');
});

test('rows without a valid date, or no rows, give null', () => {
	assert.equal(firstsWindowParams([play(1, 'x', 1), { id: 2 }]), null);
	assert.equal(firstsWindowParams([]), null);
	assert.equal(firstsWindowParams(null), null);
});

test('a row is marked only when both its music_id and its date match', () => {
	const known = new Map([
		[7, '2026-09-15'],
		[6, '2026-11-02']
	]);
	const rows = [
		play(10, '2026-11-23', 7), // a later play of piece 7
		play(11, '2026-11-02', 6), // the first play of piece 6
		play(12, '2026-11-02', 2), // same day, another piece
		play(13, '2026-09-15', 6) // the first day of piece 7, but piece 6
	];
	assert.deepEqual([...firstPlayIds(rows, known)], [11]);
});

test('two plays on the first day are both marked', () => {
	const known = new Map([[7, '2026-09-15']]);
	const rows = [play(2, '2026-09-15', 7), play(1, '2026-09-15', 7), play(3, '2026-09-22', 7)];
	assert.deepEqual([...firstPlayIds(rows, known)].sort(), [1, 2]);
});

test('rows without a music_id are never marked', () => {
	const known = new Map([[7, '2026-09-15']]);
	const rows = [
		{ id: 1, date: '2026-09-15' },
		play(2, '2026-09-15', null),
		play(3, '2026-09-15', '7')
	];
	assert.equal(firstPlayIds(rows, known).size, 0);
	assert.equal(firstPlayIds([], known).size, 0);
	assert.equal(firstPlayIds(rows, new Map()).size, 0);
});

test('merging keeps earlier answers and adds the new ones', () => {
	const known = new Map([[7, '2026-09-15']]);
	const merged = mergeFirsts(known, {
		items: [
			{ id: 6, name: '가상 협주곡 1번', count: 2, first_played: '2026-11-02' },
			{ id: 3, first_played: '2026-10-05' }
		]
	});
	assert.deepEqual(
		[...merged],
		[
			[7, '2026-09-15'],
			[6, '2026-11-02'],
			[3, '2026-10-05']
		]
	);
	assert.deepEqual([...known], [[7, '2026-09-15']], 'the earlier Map is not changed');
});

test('merging skips items without an id or a valid first_played', () => {
	const merged = mergeFirsts(new Map(), {
		items: [
			{ first_played: '2026-10-05' },
			{ id: 0, first_played: '2026-10-05' },
			{ id: '4', first_played: '2026-10-05' },
			{ id: 1.5, first_played: '2026-10-05' },
			{ id: 8 },
			{ id: 9, first_played: '2026-13-01' },
			{ id: 10, first_played: null },
			null,
			{ id: 11, first_played: '2026-10-05' }
		]
	});
	assert.deepEqual([...merged], [[11, '2026-10-05']]);
});

test('a malformed answer adds nothing', () => {
	const known = new Map([[7, '2026-09-15']]);
	for (const answer of [null, undefined, {}, { items: null }, { items: 'x' }, 'x', 3]) {
		assert.deepEqual([...mergeFirsts(known, answer)], [[7, '2026-09-15']]);
	}
});
