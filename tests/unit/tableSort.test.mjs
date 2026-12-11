import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	sortKey,
	canSortColumn,
	firstDirection,
	sortedOrder,
	sortColumnIndex,
	nextSort,
	sortLabel
} from '../../src/lib/tableSort.js';
import { composerWorksTable } from '../../src/lib/composerStats.js';
import { seriesTable, rankTable } from '../../src/lib/statTable.js';
import { rankChangeTable, mixTable } from '../../src/lib/semesterReport.js';
import { scheduleView, scheduleTable } from '../../src/lib/statSchedule.js';

const rowsIn = (table, order, column) => order.map((r) => table.rows[r][column]);

test('sortKey reads counts, shares, changes, ratios and ranks as numbers', () => {
	assert.deepEqual(sortKey('1,268'), { kind: 'number', value: 1268 });
	assert.deepEqual(sortKey('7'), { kind: 'number', value: 7 });
	assert.deepEqual(sortKey('41%'), { kind: 'number', value: 41 });
	assert.deepEqual(sortKey('12.3%'), { kind: 'number', value: 12.3 });
	assert.deepEqual(sortKey('+1.2%p'), { kind: 'number', value: 1.2 });
	assert.deepEqual(sortKey('-0.4%p'), { kind: 'number', value: -0.4 });
	assert.deepEqual(sortKey('−0.4%p'), { kind: 'number', value: -0.4 });
	assert.deepEqual(sortKey('0.0%p'), { kind: 'number', value: 0 });
	assert.deepEqual(sortKey('1.7배'), { kind: 'number', value: 1.7 });
	assert.deepEqual(sortKey('3위'), { kind: 'number', value: 3 });
	assert.deepEqual(sortKey('공동 3위'), { kind: 'number', value: 3 });
});

test('sortKey reads dates, week ranges and marked labels by their first date', () => {
	assert.deepEqual(sortKey('2026-03-02'), { kind: 'date', value: '2026-03-02' });
	assert.deepEqual(sortKey('2026-03-02 ~ 03-08'), { kind: 'date', value: '2026-03-02' });
	assert.deepEqual(sortKey('2026-12-28 ~ 2027-01-03'), { kind: 'date', value: '2026-12-28' });
	assert.deepEqual(sortKey('2026-08-31 (8/31까지)'), { kind: 'date', value: '2026-08-31' });
});

test('sortKey treats the no-value cells as none and names as text', () => {
	for (const cell of ['—', '없음', '100위 밖', '10위 밖', '첫 선곡', '', null, undefined]) {
		assert.equal(sortKey(cell).kind, 'none', String(cell));
	}
	assert.deepEqual(sortKey('가상 작곡가 A'), { kind: 'text', value: '가상 작곡가 A' });
	assert.deepEqual(sortKey('2026-11 (진행 중)'), { kind: 'text', value: '2026-11 (진행 중)' });
	assert.equal(sortKey('2025-2').kind, 'text');
});

const works = {
	filters: { start: '2026-03-01' },
	items: [
		{ id: 1, name: '교향곡 1번', count: 9, first_played: '2024-03-04', last_played: '2026-05-01' },
		{ id: 2, name: '교향곡 2번', count: 7, first_played: null, last_played: null },
		{ id: 3, name: '현악 사중주', count: 7, first_played: '2025-09-02', last_played: '2025-10-01' },
		{ id: 4, name: '소품', count: 3, first_played: '2026-03-05', last_played: '2026-06-10' },
		{ id: 5, name: '서곡', count: 1, first_played: '2023-04-01', last_played: '2025-10-01' }
	]
};

test('a 작곡가 page’s 많이 튼 곡 sorts by 마지막 both ways, the — row last both ways', () => {
	const table = composerWorksTable(works, null);
	assert.equal(table.columns[4].name, '마지막');
	assert.equal(firstDirection(table, 4), 'descending');
	const newest = sortedOrder(table, 4, 'descending');
	assert.deepEqual(newest, [3, 0, 2, 4, 1]);
	assert.deepEqual(rowsIn(table, newest, 4), [
		'2026-06-10',
		'2026-05-01',
		'2025-10-01',
		'2025-10-01',
		'—'
	]);
	// 오래된 순: 같은 날(현악 사중주, 서곡)은 표의 순서대로, '—'는 그래도 맨 아래
	const oldest = sortedOrder(table, 4, 'ascending');
	assert.deepEqual(oldest, [2, 4, 0, 3, 1]);
	assert.equal(sortLabel(table, 4, 'ascending'), '마지막 오래된 순');
	assert.equal(sortLabel(table, 4, 'descending'), '마지막 최근 순');
});

test('equal counts keep the table’s own order, whichever way', () => {
	const table = composerWorksTable(works, null);
	assert.equal(firstDirection(table, 2), 'descending');
	assert.deepEqual(sortedOrder(table, 2, 'descending'), [0, 1, 2, 3, 4]);
	assert.deepEqual(sortedOrder(table, 2, 'ascending'), [4, 3, 1, 2, 0]);
	assert.equal(sortLabel(table, 2, 'descending'), '횟수 많은 순');
	// 순위는 1위부터
	assert.equal(firstDirection(table, 0), 'ascending');
	assert.deepEqual(sortedOrder(table, 0, 'ascending'), [0, 1, 2, 3, 4]);
	assert.equal(sortLabel(table, 0, 'ascending'), '순위 높은 순');
});

test('지난 학기 with counts and 첫 선곡 sorts by count, 첫 선곡 last', () => {
	const previous = {
		items: [
			{ id: 1, count: 4 },
			{ id: 3, count: 6 },
			{ id: 5, count: 2 }
		]
	};
	const table = composerWorksTable(works, null, previous);
	const last = table.columns.length - 1;
	assert.deepEqual(
		table.rows.map((row) => row[last]),
		['4', '0', '6', '첫 선곡', '2']
	);
	assert.equal(firstDirection(table, last), 'descending');
	assert.deepEqual(rowsIn(table, sortedOrder(table, last, 'descending'), last), [
		'6',
		'4',
		'2',
		'0',
		'첫 선곡'
	]);
	assert.deepEqual(rowsIn(table, sortedOrder(table, last, 'ascending'), last), [
		'0',
		'2',
		'4',
		'6',
		'첫 선곡'
	]);
});

test('지난 학기 with 3위, 없음, 100위 밖 and 첫 선곡 sorts ranks from 1위, the rest last in order', () => {
	const current = {
		labels: ['A', 'B', 'C', 'D', 'E', 'F'],
		values: [10, 8, 6, 5, 3, 2],
		items: [1, 2, 3, 4, 5, 6].map((id) => ({ id }))
	};
	// 지난 학기 목록이 100행까지 찼다: 없는 행은 '100위 밖', 처음 튼 것(5)은 '첫 선곡'
	const ids = [3, 1, 6, ...Array.from({ length: 97 }, (_, i) => 1000 + i)];
	const previous = {
		total_plays: 500,
		values: ids.map((_, i) => 200 - i),
		items: ids.map((id) => ({ id }))
	};
	const table = rankChangeTable(current, previous, '작곡가', 100, new Set([5]));
	const last = table.columns.length - 1;
	assert.deepEqual(
		table.rows.map((row) => row[last]),
		['2위', '100위 밖', '1위', '100위 밖', '첫 선곡', '3위']
	);
	assert.equal(firstDirection(table, last), 'ascending');
	assert.deepEqual(rowsIn(table, sortedOrder(table, last, 'ascending'), 1), [
		'C',
		'A',
		'F',
		'B',
		'D',
		'E'
	]);
	assert.deepEqual(rowsIn(table, sortedOrder(table, last, 'descending'), 1), [
		'F',
		'A',
		'C',
		'B',
		'D',
		'E'
	]);
	assert.equal(sortLabel(table, last, 'ascending'), '지난 학기 높은 순');

	const short = {
		...previous,
		items: previous.items.slice(0, 3),
		values: previous.values.slice(0, 3)
	};
	const complete = rankChangeTable(current, short, '작곡가', 100, new Set([5]));
	// 목록이 다 실렸으면 없는 행은 '없음': 순위 뒤에, 표의 순서대로(B, D, 그다음 첫 선곡 E)
	assert.deepEqual(rowsIn(complete, sortedOrder(complete, last, 'ascending'), last), [
		'1위',
		'2위',
		'3위',
		'없음',
		'없음',
		'첫 선곡'
	]);
});

test('a seriesTable sorts by its count column to find the busiest week, labels by date', () => {
	const table = seriesTable(
		['2026-03-02 ~ 03-08', '2026-03-09 ~ 03-15', '2026-03-16 ~ 03-22', '2026-03-23 ~ 03-29'],
		'주',
		[{ name: '선곡', values: [12, 40, 7, 40] }]
	);
	assert.equal(firstDirection(table, 1), 'descending');
	assert.deepEqual(sortedOrder(table, 1, 'descending'), [1, 3, 0, 2]);
	assert.equal(sortLabel(table, 1, 'descending'), '선곡 많은 순');
	// 주 이름은 이름 열: 처음에 오래된 주부터
	assert.equal(firstDirection(table, 0), 'ascending');
	assert.deepEqual(sortedOrder(table, 0, 'descending'), [3, 2, 1, 0]);
	assert.equal(sortLabel(table, 0, 'descending'), '주 최근 순');
});

test('names sort 가 to 하, then A to Z, numbers inside names by value', () => {
	const table = rankTable(
		{
			labels: ['Zephyr', '소나타 10번', 'Air', '가곡', '소나타 2번', '나비'],
			values: [6, 5, 4, 3, 2, 1]
		},
		'곡'
	);
	assert.equal(firstDirection(table, 1), 'ascending');
	assert.deepEqual(rowsIn(table, sortedOrder(table, 1, 'ascending'), 1), [
		'가곡',
		'나비',
		'소나타 2번',
		'소나타 10번',
		'Air',
		'Zephyr'
	]);
	assert.deepEqual(rowsIn(table, sortedOrder(table, 1, 'descending'), 1), [
		'Zephyr',
		'Air',
		'소나타 10번',
		'소나타 2번',
		'나비',
		'가곡'
	]);
	assert.equal(sortLabel(table, 1, 'ascending'), '곡 가나다순');
});

test('shares and changes sort as numbers, highest first', () => {
	const table = mixTable(
		{ labels: ['고전', '낭만', '미상'], values: [10, 30, 10] },
		{ labels: ['고전', '낭만', '미상'], values: [20, 20, 10] },
		'시대'
	);
	const change = table.columns.findIndex((c) => c.name === '변화');
	assert.deepEqual(
		table.rows.map((row) => row[change]),
		['-20.0%p', '+20.0%p', '0.0%p']
	);
	assert.equal(firstDirection(table, change), 'descending');
	assert.deepEqual(sortedOrder(table, change, 'descending'), [1, 2, 0]);
	assert.equal(sortLabel(table, 2, 'descending'), '비율 높은 순');
});

test('nextSort: first press, reverse, then back to the table’s own order', () => {
	const one = nextSort(null, 4, 'descending');
	assert.deepEqual(one, { index: 4, direction: 'descending' });
	const two = nextSort(one, 4, 'descending');
	assert.deepEqual(two, { index: 4, direction: 'ascending' });
	assert.equal(nextSort(two, 4, 'descending'), null);
	// another column starts over with its own first direction
	assert.deepEqual(nextSort(two, 1, 'ascending'), { index: 1, direction: 'ascending' });
	assert.deepEqual(nextSort(nextSort(null, 1, 'ascending'), 1, 'ascending'), {
		index: 1,
		direction: 'descending'
	});
});

const rankedNow = {
	labels: ['가상 지휘자 A', '가상 지휘자 B', '가상 지휘자 C'],
	values: [5, 3, 1],
	items: [{ id: 1 }, { id: 2 }, { id: 3 }]
};
const lastColumn = (table) => {
	const last = table.columns.length - 1;
	assert.equal(table.columns[last].name, '지난 학기');
	return { last, cells: table.rows.map((row) => row[last]) };
};

test('canSortColumn is false for a 지난 학기 column of only —, 없음, 10위 밖 or 첫 선곡', () => {
	const empty = rankChangeTable(rankedNow, { total_plays: 40, values: [], items: [] }, '지휘자');
	const none = rankChangeTable(
		rankedNow,
		{ total_plays: 40, values: [4], items: [{ id: 9 }] },
		'지휘자'
	);
	const cut = rankChangeTable(
		rankedNow,
		{
			total_plays: 400,
			values: Array(10).fill(2),
			items: Array.from({ length: 10 }, (_, i) => ({ id: 100 + i }))
		},
		'지휘자',
		10
	);
	const firsts = composerWorksTable(
		{
			filters: { start: '2026-09-01' },
			items: [
				{
					id: 1,
					name: '교향곡 1번',
					count: 3,
					first_played: '2026-09-10',
					last_played: '2026-11-20'
				},
				{ id: 2, name: '서곡', count: 1, first_played: '2026-10-02', last_played: '2026-10-02' }
			]
		},
		null,
		{ items: [] }
	);
	for (const [table, cell] of [
		[empty, '—'],
		[none, '없음'],
		[cut, '10위 밖'],
		[firsts, '첫 선곡']
	]) {
		const { last, cells } = lastColumn(table);
		assert.ok(cells.length > 0 && cells.every((c) => c === cell), cells.join(' / '));
		assert.equal(canSortColumn(table, last), false, cell);
	}
});

test('canSortColumn is true for a 지난 학기 column with one 3위, and for 순위, 곡, 횟수 and 기간 columns', () => {
	const previous = { total_plays: 40, values: [6, 5, 4], items: [{ id: 7 }, { id: 8 }, { id: 2 }] };
	const table = rankChangeTable(rankedNow, previous, '지휘자');
	const { last, cells } = lastColumn(table);
	assert.deepEqual(cells, ['없음', '3위', '없음']);
	assert.equal(canSortColumn(table, last), true);
	for (let i = 0; i < last; i++) assert.equal(canSortColumn(table, i), true, table.columns[i].name);

	const works2 = composerWorksTable(works, null);
	for (let i = 0; i < works2.columns.length; i++) {
		assert.equal(canSortColumn(works2, i), true, works2.columns[i].name);
	}

	const series = seriesTable(['2026-03-02 ~ 03-08', '2026-03-09 ~ 03-15'], '주', [
		{ name: '선곡', values: [0, 0] }
	]);
	assert.equal(canSortColumn(series, 0), true);
	assert.equal(canSortColumn(series, 1), true);
});

test('sortColumnIndex: -1 while 지난 학기 has not arrived, its index once it has', () => {
	const sort = { name: '지난 학기', direction: 'descending' };
	const current = {
		labels: ['곡 가', '곡 나', '곡 다'],
		values: [9, 4, 2],
		items: [{ id: 1 }, { id: 2 }, { id: 3 }]
	};
	const before = rankChangeTable(current, null, '곡', 100);
	assert.equal(sortColumnIndex(before, sort), -1);
	assert.equal(sortColumnIndex(rankTable(current, '곡'), sort), -1);

	const previous = { total_plays: 30, values: [8, 6], items: [{ id: 3 }, { id: 1 }] };
	const after = rankChangeTable(current, previous, '곡', 100);
	const last = after.columns.length - 1;
	assert.equal(after.columns[last].name, '지난 학기');
	assert.equal(sortColumnIndex(after, sort), last);
	assert.equal(sortColumnIndex(after, { name: '횟수', direction: 'ascending' }), 2);
});

test('sortColumnIndex: -1 with no sort', () => {
	const table = rankTable(rankedNow, '지휘자');
	assert.equal(sortColumnIndex(table, null), -1);
	assert.equal(sortColumnIndex(table, undefined), -1);
});

// 통계의 요일별·타임별 선곡: 요일·타임 열은 ordered, 행은 이미 월…일·1타임…의 순서다.
const scheduleAnswer = (ids, name) => ({
	items: ids.map((id, i) => ({
		id,
		name: name(id),
		count: [5, 9, 2, 7, 3, 1, 4][i % 7],
		sessions: 2
	}))
});

test('a 요일 column sorts 월 to 일 and back, by the week, never 가나다', () => {
	const days = ['월', '화', '수', '목', '금', '토', '일'];
	const table = scheduleTable(
		scheduleView(
			scheduleAnswer([0, 1, 2, 3, 4, 5, 6], (id) => days[id]),
			'weekday'
		),
		'요일'
	);
	assert.equal(firstDirection(table, 0), 'ascending');
	assert.deepEqual(sortedOrder(table, 0, 'ascending'), [0, 1, 2, 3, 4, 5, 6]);
	assert.deepEqual(rowsIn(table, sortedOrder(table, 0, 'ascending'), 0), days);
	assert.deepEqual(sortedOrder(table, 0, 'descending'), [6, 5, 4, 3, 2, 1, 0]);
	assert.equal(sortLabel(table, 0, 'ascending'), '요일 순');
	assert.equal(sortLabel(table, 0, 'descending'), '요일 역순');
	// 횟수로 정렬한 뒤 요일을 한 번 누르면(nextSort) 다시 월…일.
	const byCount = nextSort(null, 1, firstDirection(table, 1));
	assert.deepEqual(rowsIn(table, sortedOrder(table, 1, byCount.direction), 0), [
		'화',
		'목',
		'월',
		'일',
		'금',
		'수',
		'토'
	]);
	const back = nextSort(byCount, 0, firstDirection(table, 0));
	assert.deepEqual(back, { index: 0, direction: 'ascending' });
	assert.deepEqual(rowsIn(table, sortedOrder(table, 0, back.direction), 0), days);
});

test('a 타임 column sorts 1타임 first, 11타임 first reversed, titled 타임 순', () => {
	const table = scheduleTable(
		scheduleView(
			scheduleAnswer([1, 2, 9, 10, 11], (id) => `${id}타임`),
			'slot'
		),
		'타임'
	);
	// scheduleView 가 3–8타임을 0 으로 채운다.
	assert.equal(table.rows.length, 11);
	assert.equal(firstDirection(table, 0), 'ascending');
	assert.equal(rowsIn(table, sortedOrder(table, 0, 'ascending'), 0)[0], '1타임');
	assert.deepEqual(rowsIn(table, sortedOrder(table, 0, 'descending'), 0).slice(0, 3), [
		'11타임',
		'10타임',
		'9타임'
	]);
	assert.equal(sortLabel(table, 0, 'ascending'), '타임 순');
	assert.equal(sortLabel(table, 0, 'descending'), '타임 역순');
});

test('a name column without ordered still sorts and reads 가나다순', () => {
	const table = {
		columns: [{ name: '요일' }, { name: '횟수', numeric: true }],
		rowHeader: 0,
		rows: [
			['월', '1'],
			['화', '2'],
			['수', '3']
		]
	};
	assert.deepEqual(rowsIn(table, sortedOrder(table, 0, 'ascending'), 0), ['수', '월', '화']);
	assert.equal(sortLabel(table, 0, 'ascending'), '요일 가나다순');
	assert.equal(sortLabel(table, 0, 'descending'), '요일 가나다 역순');
});
