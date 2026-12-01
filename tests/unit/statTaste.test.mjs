import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	tasteComposers,
	tasteTable,
	tasteCsv,
	tasteNote,
	tasteBarNotes,
	tasteDrillIndex,
	formatRatio,
	TASTE_EMPTY,
	TASTE_LIMIT,
	TASTE_MIN_PLAYS,
	TASTE_MIN_RATIO
} from '../../src/lib/statTaste.js';
import { WORKS_LIMIT, drillMark, drillTarget } from '../../src/lib/statDrill.js';

/** @param {number} total @param {[number, string, number][]} rows */
const envelope = (total, rows, filters = {}) => ({
	filters,
	total_plays: total,
	items: rows.map(([id, name, count]) => ({ id, name, count }))
});

// 클럽 1000곡: 가 100(10%), 나 200(20%), 다 50(5%), 라 400(40%).
const club = envelope(1000, [
	[4, '가상 라', 400],
	[2, '가상 나', 200],
	[1, '가상 가', 100],
	[3, '가상 다', 50]
]);

test('the ratio is the 지기 share over the club share', () => {
	// 가: 30/100 = 30% ÷ 10% = 3배. 다: 10/100 = 10% ÷ 5% = 2배.
	const mine = envelope(100, [
		[1, '가상 가', 30],
		[3, '가상 다', 10],
		[4, '가상 라', 40]
	]);
	const view = tasteComposers(mine, club);
	assert.deepEqual(view.labels, ['가상 가', '가상 다']);
	assert.deepEqual(view.values, [3, 2]);
	assert.equal(view.items[0].share, 0.3);
	assert.equal(view.items[0].clubShare, 0.1);
	assert.equal(view.items[0].clubCount, 100);
	assert.equal(view.total_plays, 100);
});

test('the ratio uses each side total, not the sum of its listed composers', () => {
	// 지기의 전체 선곡 200(작곡가 없는 곡 포함): 가 30/200 = 15% ÷ 10% = 1.5배.
	const view = tasteComposers(envelope(200, [[1, '가상 가', 30]]), club);
	assert.deepEqual(view.values, [1.5]);
});

test('the filters and total come from the 지기 answer', () => {
	const filters = { scope: 'individual', user_id: 7 };
	const view = tasteComposers(envelope(100, [[1, '가상 가', 30]], filters), club);
	assert.equal(view.filters, filters);
});

test('a composer needs at least 3 plays by the 지기', () => {
	assert.equal(TASTE_MIN_PLAYS, 3);
	// 다: 2/10 = 20% ÷ 5% = 4배이지만 두 번뿐. 가: 3/10 = 30% ÷ 10% = 3배.
	const mine = envelope(10, [
		[1, '가상 가', 3],
		[3, '가상 다', 2]
	]);
	assert.deepEqual(tasteComposers(mine, club).labels, ['가상 가']);
});

test('a composer needs a ratio of at least 1.5', () => {
	assert.equal(TASTE_MIN_RATIO, 1.5);
	// 나: 29/100 ÷ 20% = 1.45배(빠짐), 가: 15/100 ÷ 10% = 1.5배(듦), 라: 40% ÷ 40% = 1배.
	const mine = envelope(100, [
		[4, '가상 라', 40],
		[2, '가상 나', 29],
		[1, '가상 가', 15]
	]);
	assert.deepEqual(tasteComposers(mine, club).labels, ['가상 가']);
});

test('highest ratio first, then more plays, then name', () => {
	const clubAll = envelope(1000, [
		[1, '가상 가', 100],
		[2, '가상 나', 50],
		[3, '가상 다', 100],
		[4, '가상 라', 100],
		[5, '가상 마', 200]
	]);
	const mine = envelope(100, [
		[5, '가상 마', 40], // 2배, 40곡
		[1, '가상 가', 20], // 2배, 20곡
		[4, '가상 라', 20], // 2배, 20곡(이름이 가 뒤)
		[3, '가상 다', 30], // 3배
		[2, '가상 나', 10] // 2배, 10곡
	]);
	assert.deepEqual(tasteComposers(mine, clubAll).labels, [
		'가상 다',
		'가상 마',
		'가상 가',
		'가상 라',
		'가상 나'
	]);
});

test('the list is cut to the limit after sorting', () => {
	const mine = envelope(100, [
		[3, '가상 다', 10], // 2배
		[1, '가상 가', 30] // 3배
	]);
	assert.deepEqual(tasteComposers(mine, club, { limit: 1 }).labels, ['가상 가']);
});

test('composers missing from the club list are skipped and counted', () => {
	const mine = envelope(100, [
		[1, '가상 가', 30],
		[9, '가상 없음', 20],
		[8, '가상 적음', 2] // 3번 미만이라 셀 것도 없다
	]);
	const view = tasteComposers(mine, club);
	assert.deepEqual(view.labels, ['가상 가']);
	assert.equal(view.skipped, 1);
	assert.equal(tasteNote(view), `클럽 상위 ${WORKS_LIMIT}명에 없는 작곡가 1명은 견주지 않았습니다`);
});

test('no plays by the 지기 gives an empty card with no note', () => {
	const view = tasteComposers(envelope(0, []), club);
	assert.deepEqual(view.labels, []);
	assert.deepEqual(view.values, []);
	assert.equal(view.skipped, 0);
	assert.equal(tasteNote(view), '');
});

test('a club total of zero gives an empty card', () => {
	const view = tasteComposers(envelope(10, [[1, '가상 가', 5]]), envelope(0, []));
	assert.deepEqual(view.items, []);
});

test('an empty card says why in its placeholder, not in the note', () => {
	// 모두 클럽과 같은 비중(1배).
	const view = tasteComposers(envelope(10, [[4, '가상 라', 4]]), club);
	assert.deepEqual(view.labels, []);
	assert.equal(
		TASTE_EMPTY,
		'3번 이상 튼 작곡가 가운데 클럽보다 1.5배 이상 자주 튼 작곡가가 없습니다'
	);
	assert.equal(tasteNote(view), '');
});

test('an empty card with skipped composers keeps the skipped note', () => {
	const view = tasteComposers(envelope(10, [[9, '가상 없음', 5]]), club);
	assert.deepEqual(view.labels, []);
	assert.equal(tasteNote(view), `클럽 상위 ${WORKS_LIMIT}명에 없는 작곡가 1명은 견주지 않았습니다`);
});

test('no note before the card has loaded', () => {
	assert.equal(tasteNote(null), '');
	assert.equal(tasteNote(undefined), '');
});

test('the table shows the shares and the ratio', () => {
	const mine = envelope(1500, [
		[1, '가상 가', 450], // 30% ÷ 10% = 3배
		[3, '가상 다', 150], // 10% ÷ 5% = 2배
		[2, '가상 나', 600] // 40% ÷ 20% = 2배
	]);
	const table = tasteTable(tasteComposers(mine, club));
	assert.deepEqual(
		table.columns.map((c) => c.name),
		['순위', '작곡가', '횟수', '지기 비중', '클럽 비중', '배율']
	);
	assert.equal(table.rowHeader, 1);
	assert.deepEqual(table.rows, [
		['1', '가상 가', '450', '30.0%', '10.0%', '3.0배'],
		['2', '가상 나', '600', '40.0%', '20.0%', '2.0배'],
		['2', '가상 다', '150', '10.0%', '5.0%', '2.0배']
	]);
});

test('the CSV has the same columns as numbers', () => {
	const mine = envelope(300, [[1, '가상 가', 100]]); // 33.3% ÷ 10% = 3.3배
	assert.deepEqual(tasteCsv(tasteComposers(mine, club)), {
		headers: ['작곡가', '횟수', '지기비중(%)', '클럽비중(%)', '배율'],
		rows: [['가상 가', 100, 33.3, 10, 3.3]]
	});
});

test('the ratio is shown with one decimal', () => {
	assert.equal(formatRatio(2), '2.0배');
	assert.equal(formatRatio(2.345), '2.3배');
	assert.equal(formatRatio(2.35), '2.4배');
});

test('each bar tooltip says which shares the ratio compares', () => {
	const mine = envelope(1500, [
		[1, '가상 가', 450], // 30% ÷ 10% = 3배
		[3, '가상 다', 1050] // 70% ÷ 5% = 14배
	]);
	assert.deepEqual(tasteBarNotes(tasteComposers(mine, club)), [
		'지기 70.0% · 클럽 5.0% (1,050번)',
		'지기 30.0% · 클럽 10.0% (450번)'
	]);
});

// 많이 튼 작곡가 순서(지기의 응답): 라 500, 가 300, 다 150, 나 50.
// 취향: 가 3배(300번), 다 3배(150번). 라 1.25배와 나 0.25배는 빠진다.
const drillMine = envelope(1000, [
	[4, '가상 라', 500],
	[1, '가상 가', 300],
	[3, '가상 다', 150],
	[2, '가상 나', 50]
]);

test('a 취향 bar or row opens the panel at the same composer in the composers answer', () => {
	const view = tasteComposers(drillMine, club);
	assert.deepEqual(
		view.items.map((item) => item.id),
		[1, 3]
	);
	assert.equal(tasteDrillIndex(view, drillMine, 0), 1);
	assert.equal(tasteDrillIndex(view, drillMine, 1), 2);
	// 패널의 대상은 많이 튼 작곡가의 위치로 찾은 그 작곡가다(취향의 위치를 그대로 쓰면 가상 라·가상 가).
	assert.equal(
		drillTarget('composers', drillMine, tasteDrillIndex(view, drillMine, 1))?.name,
		'가상 다'
	);
});

test('an index out of range, or a composer missing from the composers answer, gives -1', () => {
	const view = tasteComposers(drillMine, club);
	for (const index of [-1, 2, 1.5, NaN]) assert.equal(tasteDrillIndex(view, drillMine, index), -1);
	assert.equal(tasteDrillIndex(view, envelope(1000, [[4, '가상 라', 500]]), 0), -1);
	assert.equal(tasteDrillIndex(view, null, 0), -1);
	assert.equal(tasteDrillIndex(null, drillMine, 0), -1);
});

test('the open composer panel marks its 취향 row and bar', () => {
	const view = tasteComposers(drillMine, club);
	// 막대는 1위가 맨 위에 오도록 뒤집혀 그려진다: 2위(가상 다)의 막대는 dataIndex 0.
	assert.deepEqual(drillMark({ card: 'composers', id: 3 }, 'composers', view, TASTE_LIMIT), {
		row: 1,
		bar: 0
	});
	// 취향에 없는 작곡가(가상 라)나 다른 카드의 패널은 표시하지 않는다.
	const none = { row: -1, bar: -1 };
	assert.deepEqual(drillMark({ card: 'composers', id: 4 }, 'composers', view, TASTE_LIMIT), none);
	assert.deepEqual(drillMark({ card: 'soloists', id: 3 }, 'composers', view, TASTE_LIMIT), none);
});
