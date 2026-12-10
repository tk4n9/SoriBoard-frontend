import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	tasteComposers,
	tasteTable,
	tasteCsv,
	tasteNote,
	tasteBarNotes,
	tasteDrillIndex,
	tastePrevious,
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
	assert.equal(tasteNote(view), '클럽 목록에 없는 작곡가 1명은 견주지 않았습니다');
});

// 클럽 130명, 백엔드의 _top_by 처럼 횟수가 많은 순·이름 순. 91–130위는 모두 3번(동점)이라 상위 100에서 자르면
// 가상작곡가120 은 이름만으로 잘린다. 지기(40번)는 그 작곡가를 클럽이 튼 3번 모두 틀었다.
const bigClubItems = Array.from({ length: 130 }, (_, i) => ({
	id: i + 1,
	name: `가상작곡가${String(i + 1).padStart(3, '0')}`,
	count: i + 1 <= 90 ? Math.max(4, 63 - i) : 3
}));
const bigClubTotal = bigClubItems.reduce((sum, item) => sum + item.count, 0);
const rareMine = envelope(40, [
	[1, '가상작곡가001', 20],
	[2, '가상작곡가002', 17],
	[120, '가상작곡가120', 3]
]);

test('the whole club list compares a composer the club rarely plays', () => {
	assert.equal(bigClubTotal, 2250);
	const view = tasteComposers(rareMine, { total_plays: bigClubTotal, items: bigClubItems });
	assert.deepEqual(view.labels, ['가상작곡가120', '가상작곡가001', '가상작곡가002']);
	assert.equal(formatRatio(view.items[0].ratio), '56.3배');
	assert.equal(view.skipped, 0);
	assert.equal(tasteNote(view), '');
});

test('a club list cut at 100 rows drops that composer (why the club list is asked whole)', () => {
	const view = tasteComposers(rareMine, {
		total_plays: bigClubTotal,
		items: bigClubItems.slice(0, WORKS_LIMIT)
	});
	assert.deepEqual(view.labels, ['가상작곡가001', '가상작곡가002']);
	assert.equal(view.skipped, 1);
	assert.equal(tasteNote(view), '클럽 목록에 없는 작곡가 1명은 견주지 않았습니다');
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
	assert.equal(tasteNote(view), '클럽 목록에 없는 작곡가 1명은 견주지 않았습니다');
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

// 지난 학기 배율(tastePrevious): 이번 학기의 취향 하나(가상 가, 3배)와 앞 학기의 응답 둘.
const thisTaste = tasteComposers(envelope(100, [[1, '가상 가', 30]]), club);

test('last 학기 ratio uses the same arithmetic as this 학기', () => {
	// 지기 6/40 = 15% ÷ 클럽 30/400 = 7.5% → 2배.
	const previous = tastePrevious(
		thisTaste,
		envelope(40, [[1, '가상 가', 6]]),
		envelope(400, [[1, '가상 가', 30]])
	);
	assert.deepEqual(previous, [{ cell: '2.0배', ratio: 2 }]);
	// 정확히 1.5배(15/100 ÷ 100/1000)는 1.5배다.
	assert.equal(
		tastePrevious(thisTaste, envelope(100, [[1, '가상 가', 15]]), club)?.[0].cell,
		'1.5배'
	);
	// 정수끼리 먼저 곱한다: 7/20 ÷ 200/1000 = 1.75 는 1.8배(비중끼리 나누면 1.7499… → 1.7배).
	const mine = envelope(20, [[1, '가상 가', 7]]);
	const clubBefore = envelope(1000, [[1, '가상 가', 200]]);
	const [cell] = tastePrevious(thisTaste, mine, clubBefore) ?? [];
	assert.equal(cell.cell, '1.8배');
	assert.equal(cell.ratio, 1.75);
	// tasteComposers 의 배율과 같다.
	assert.equal(cell.ratio, tasteComposers(mine, clubBefore, { minRatio: 0 }).items[0].ratio);
});

test('last 학기 ratio has no 3-play floor', () => {
	// 한 번: 1/50 = 2% ÷ 100/1000 = 10% → 0.2배.
	const previous = tastePrevious(thisTaste, envelope(50, [[1, '가상 가', 1]]), club);
	assert.deepEqual(previous, [{ cell: '0.2배', ratio: 0.2 }]);
});

test('없음 when the 지기 did not play the composer and the list is complete', () => {
	const previous = tastePrevious(thisTaste, envelope(50, [[3, '가상 다', 5]]), club);
	assert.deepEqual(previous, [{ cell: '없음', ratio: null }]);
});

test('없음 for a composer missing from a full previous list of 100 rows or more (Infinity)', () => {
	// 통계는 지난 학기의 지기 목록을 모두(limit=all) 받는다: 120 명이어도 잘리지 않았다.
	const full = envelope(
		1000,
		Array.from({ length: 120 }, (_, i) => [/** @type {number} */ (100 + i), `가상 ${i}`, 5])
	);
	assert.deepEqual(tastePrevious(thisTaste, full, club, Infinity), [{ cell: '없음', ratio: null }]);
	// limit 을 주지 않으면(WORKS_LIMIT) 120 행은 잘린 목록으로 읽는다.
	assert.deepEqual(tastePrevious(thisTaste, full, club), [{ cell: '—', ratio: null }]);
});

test('— when the ratio cannot be computed', () => {
	// 지기의 목록이 WORKS_LIMIT 에서 잘렸는데 없다.
	const capped = envelope(
		1000,
		Array.from({ length: WORKS_LIMIT }, (_, i) => [/** @type {number} */ (100 + i), `가상 ${i}`, 5])
	);
	assert.deepEqual(tastePrevious(thisTaste, capped, club), [{ cell: '—', ratio: null }]);
	// 클럽의 목록에 없다.
	const noClub = envelope(1000, [[2, '가상 나', 200]]);
	assert.deepEqual(tastePrevious(thisTaste, envelope(50, [[1, '가상 가', 5]]), noClub), [
		{ cell: '—', ratio: null }
	]);
	// 클럽(지기를 뺀)이 지난 학기에 튼 곡이 없다.
	assert.deepEqual(tastePrevious(thisTaste, envelope(50, [[1, '가상 가', 5]]), envelope(0, [])), [
		{ cell: '—', ratio: null }
	]);
});

test('no last 학기 cells when the 지기 played nothing last 학기', () => {
	// KPI 아래의 말이 이미 그렇다고 하므로, '—'만 있는 열을 두지 않는다.
	const previous = tastePrevious(thisTaste, envelope(0, []), club);
	assert.equal(previous, null);
	assert.equal(tasteTable(thisTaste, previous).columns.length, 6);
	assert.deepEqual(tasteTable(thisTaste, previous), tasteTable(thisTaste));
	assert.deepEqual(tasteCsv(thisTaste, previous), tasteCsv(thisTaste));
	assert.deepEqual(tasteBarNotes(thisTaste, previous), tasteBarNotes(thisTaste));
});

test('no last 학기 cells while either answer is missing', () => {
	const mine = envelope(50, [[1, '가상 가', 5]]);
	assert.equal(tastePrevious(thisTaste, mine, null), null);
	assert.equal(tastePrevious(thisTaste, null, club), null);
	assert.equal(tastePrevious(null, mine, club), null);
});

test('the table gets a 지난 학기 column only with last 학기 cells', () => {
	const mine = envelope(100, [
		[1, '가상 가', 30],
		[3, '가상 다', 10]
	]);
	const view = tasteComposers(mine, club);
	assert.equal(tasteTable(view).columns.length, 6);
	assert.equal(tasteTable(view, null).columns.length, 6);
	const previous = tastePrevious(view, envelope(50, [[1, '가상 가', 6]]), club);
	const table = tasteTable(view, previous);
	assert.deepEqual(table.columns[6], { name: '지난 학기', numeric: true });
	// 가: 6/50 = 12% ÷ 10% = 1.2배. 다: 지기가 틀지 않았다.
	assert.deepEqual(
		table.rows.map((row) => row[6]),
		['1.2배', '없음']
	);
	assert.deepEqual(table.rows[0].slice(0, 6), tasteTable(view).rows[0]);
});

test('the bar tooltip ends with last 학기 ratio, or nothing for —', () => {
	const mine = envelope(100, [
		[1, '가상 가', 30],
		[3, '가상 다', 10]
	]);
	const view = tasteComposers(mine, club);
	const plain = tasteBarNotes(view);
	const notes = tasteBarNotes(view, [
		{ cell: '1.2배', ratio: 1.2 },
		{ cell: '없음', ratio: null }
	]);
	assert.deepEqual(notes, [`${plain[0]} · 지난 학기 1.2배`, `${plain[1]} · 지난 학기 없음`]);
	assert.deepEqual(
		tasteBarNotes(view, [
			{ cell: '—', ratio: null },
			{ cell: '—', ratio: null }
		]),
		plain
	);
});

test('the CSV adds 지난학기배율 as a number or blank', () => {
	const mine = envelope(100, [
		[1, '가상 가', 30],
		[3, '가상 다', 10]
	]);
	const view = tasteComposers(mine, club);
	assert.equal(tasteCsv(view).headers.length, 5);
	const csv = tasteCsv(view, [
		{ cell: '1.8배', ratio: 1.75 },
		{ cell: '없음', ratio: null }
	]);
	assert.equal(csv.headers[5], '지난학기배율');
	assert.deepEqual(
		csv.rows.map((row) => row[5]),
		[1.8, '']
	);
	assert.deepEqual(csv.rows[0].slice(0, 5), tasteCsv(view).rows[0]);
});
