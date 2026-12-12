import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	slotHours,
	slotTipName,
	withSlotHours,
	slotHoursTable,
	slotChoices,
	withoutPreviousSlots,
	previousSlotsNote
} from '../../src/lib/slotHours.js';
import { scheduleView, scheduleTable } from '../../src/lib/statSchedule.js';
import { sortLabel, firstDirection, sortedOrder } from '../../src/lib/tableSort.js';
import { mixTable } from '../../src/lib/semesterReport.js';

// 백엔드 Semester 의 기본값(09:30–17:40, 4타임, 쉬는 시간 10분)
const DEFAULTS = {
	start_time: '09:30:00',
	end_time: '17:40:00',
	total_time: 4,
	rest_time: 10
};
const FOUR = ['09:30~11:25', '11:35~13:30', '13:40~15:35', '15:45~17:40'];

// stats/slots 의 응답처럼: 선곡이 있는 타임만 items 에 든다. [타임, 횟수, 타임 수]
const slots = (items) => ({
	filters: { scope: 'all', semester_id: '3' },
	total_plays: items.reduce((sum, [, count]) => sum + count, 0),
	labels: items.map(([id]) => `${id}타임`),
	values: items.map(([, count]) => count),
	items: items.map(([id, count, sessions]) => ({ id, name: `${id}타임`, count, sessions }))
});

test('the model defaults give the four 타임 the 학기 설정 page shows', () => {
	assert.deepEqual(slotHours(DEFAULTS), FOUR);
	assert.deepEqual(slotHours({ ...DEFAULTS, start_time: '09:30', end_time: '17:40' }), FOUR);
});

test('a 타임 that is not whole minutes drops its seconds, and the last ends at 운영 종료', () => {
	// timetable.svelte 의 calculateTime 이 같은 학기에 그리는 시각
	assert.deepEqual(
		slotHours({ start_time: '09:00:00', end_time: '12:00:00', total_time: 7, rest_time: 10 }),
		[
			'09:00~09:17',
			'09:27~09:44',
			'09:54~10:11',
			'10:21~10:38',
			'10:48~11:05',
			'11:15~11:32',
			'11:42~12:00'
		]
	);
});

test('one 타임 runs from start to end, and no rest is the same as 0분', () => {
	assert.deepEqual(slotHours({ ...DEFAULTS, total_time: 1 }), ['09:30~17:40']);
	assert.deepEqual(
		slotHours({ start_time: '10:00', end_time: '12:00', total_time: 2, rest_time: 0 }),
		['10:00~11:00', '11:00~12:00']
	);
});

test('a 학기 whose times cannot be read has no hours', () => {
	assert.equal(slotHours(null), null);
	assert.equal(slotHours(undefined), null);
	assert.equal(slotHours({ ...DEFAULTS, start_time: undefined }), null);
	assert.equal(slotHours({ ...DEFAULTS, start_time: 'abc' }), null);
	assert.equal(slotHours({ ...DEFAULTS, end_time: '25:00' }), null);
	assert.equal(slotHours({ ...DEFAULTS, end_time: '09:30:00' }), null); // 끝 = 시작
	assert.equal(slotHours({ ...DEFAULTS, end_time: '08:00:00' }), null); // 끝 < 시작
	assert.equal(slotHours({ ...DEFAULTS, total_time: 0 }), null);
	assert.equal(slotHours({ ...DEFAULTS, total_time: 2.5 }), null);
	assert.equal(slotHours({ ...DEFAULTS, total_time: 25 }), null);
	assert.equal(slotHours({ ...DEFAULTS, rest_time: -5 }), null);
	// 쉬는 시간이 너무 길어 타임 길이가 0 보다 작다(490분 − 3 × 200분)
	assert.equal(slotHours({ ...DEFAULTS, rest_time: 200 }), null);
});

test('plays only in 1·2타임 of a 4-타임 학기: all four 타임, 0 in the silent ones, hours in the tooltip', () => {
	const view = withSlotHours(
		scheduleView(
			slots([
				[1, 5, 3],
				[2, 2, 1]
			]),
			'slot'
		),
		FOUR
	);
	assert.deepEqual(view.labels, ['1타임', '2타임', '3타임', '4타임']);
	assert.deepEqual(view.values, [5, 2, 0, 0]);
	assert.deepEqual(view.sessions, [3, 1, 0, 0]);
	assert.deepEqual(view.ids, [1, 2, 3, 4]);
	assert.deepEqual(view.tipNames, [
		'1타임 · 09:30~11:25',
		'2타임 · 11:35~13:30',
		'3타임 · 13:40~15:35',
		'4타임 · 15:45~17:40'
	]);
	assert.equal(view.total_plays, 7);
});

test('a play in 6타임 of a 4-타임 학기 keeps its bar, with a bare tooltip name and — for 시각', () => {
	const view = withSlotHours(
		scheduleView(
			slots([
				[1, 3, 2],
				[6, 1, 1]
			]),
			'slot'
		),
		FOUR
	);
	assert.deepEqual(view.labels, ['1타임', '2타임', '3타임', '4타임', '5타임', '6타임']);
	assert.deepEqual(view.values, [3, 0, 0, 0, 0, 1]);
	assert.deepEqual(view.tipNames.slice(3), ['4타임 · 15:45~17:40', '5타임', '6타임']);
	const table = slotHoursTable(scheduleTable(view, '타임'), view, FOUR);
	assert.deepEqual(
		table.rows.map((row) => row.at(-1)),
		[...FOUR, '—', '—']
	);
});

test('no hours, no plays or unknown labels: the view comes back as it was', () => {
	const view = scheduleView(slots([[1, 2, 1]]), 'slot');
	assert.equal(withSlotHours(view, null), view);
	// 빈 보기는 비어 있어야 ChartCard 가 '데이터가 없습니다'를 보인다(0 막대가 아니라).
	const empty = scheduleView(slots([]), 'slot');
	assert.equal(withSlotHours(empty, FOUR), empty);
	assert.deepEqual(withSlotHours(empty, FOUR).labels, []);
	assert.equal(withSlotHours(null, FOUR), null);
	const odd = { labels: ['1타임', '오전'], values: [1, 2], sessions: [1, 1] };
	assert.equal(withSlotHours(odd, FOUR), odd);
	const gap = { labels: ['1타임', '3타임'], values: [1, 2], sessions: [1, 1] };
	assert.equal(withSlotHours(gap, FOUR), gap);
});

test('표로 보기: 시각 is the last ordered, numeric column, and the other columns keep their place', () => {
	const view = withSlotHours(scheduleView(slots([[2, 4, 2]]), 'slot'), FOUR);
	const plain = scheduleTable(view, '타임');
	const table = slotHoursTable(plain, view, FOUR);
	assert.deepEqual(
		table.columns.map((c) => c.name),
		['타임', '횟수', '비율', '타임 수', '타임당 곡', '시각']
	);
	assert.deepEqual(table.columns.at(-1), { name: '시각', numeric: true, ordered: true });
	assert.deepEqual(table.rows[1], ['2타임', '4', '100.0%', '2', '2.0', '11:35~13:30']);
	assert.deepEqual(
		table.rows.map((row) => row.slice(0, -1)),
		plain.rows
	);
	assert.equal(sortLabel(table, 5, 'ascending'), '시각 순');
	assert.equal(sortLabel(table, 5, 'descending'), '시각 역순');
	assert.equal(firstDirection(table, 5), 'ascending');
});

test('표로 보기: the numeric 시각 column still sorts in 타임 order, not by its text', () => {
	const view = withSlotHours(scheduleView(slots([[2, 4, 2]]), 'slot'), FOUR);
	const table = slotHoursTable(scheduleTable(view, '타임'), view, FOUR);
	const rows = table.rows.map((row) => row[0]);
	assert.deepEqual(
		sortedOrder(table, 5, 'ascending').map((r) => rows[r]),
		['1타임', '2타임', '3타임', '4타임']
	);
	assert.deepEqual(
		sortedOrder(table, 5, 'descending').map((r) => rows[r]),
		['4타임', '3타임', '2타임', '1타임']
	);
});

test('rows in another order still get their own hours', () => {
	const view = withSlotHours(scheduleView(slots([[1, 1, 1]]), 'slot'), FOUR);
	const table = {
		columns: [{ name: '타임', ordered: true }],
		rowHeader: 0,
		rows: [['3타임'], ['1타임'], ['4타임'], ['2타임']]
	};
	assert.deepEqual(
		slotHoursTable(table, view, FOUR).rows.map((row) => row[1]),
		[FOUR[2], FOUR[0], FOUR[3], FOUR[1]]
	);
});

test('with 지난 학기, a 타임 only it played above this 학기’s 타임 수 gets — for 시각', () => {
	const view = withSlotHours(scheduleView(slots([[1, 4, 2]]), 'slot'), FOUR);
	const previous = scheduleView(
		slots([
			[1, 2, 1],
			[6, 2, 1]
		]),
		'slot'
	);
	const table = slotHoursTable(scheduleTable(view, '타임', previous), view, FOUR);
	assert.equal(table.columns.at(-1).name, '시각');
	assert.equal(table.columns[3].name, '지난 학기');
	const byLabel = new Map(table.rows.map((row) => [row[0], row.at(-1)]));
	assert.equal(byLabel.get('3타임'), FOUR[2]);
	assert.equal(byLabel.get('6타임'), '—');
	assert.equal(byLabel.get('5타임'), '—');
});

test('no hours, or a view left as it was: the table comes back as it was', () => {
	const view = scheduleView(slots([[1, 2, 1]]), 'slot');
	const table = scheduleTable(view, '타임');
	assert.equal(slotHoursTable(table, view, null), table);
	assert.equal(slotHoursTable(table, view, FOUR), table); // tipNames 가 없다(withSlotHours 를 거치지 않았다)
	assert.equal(slotHoursTable(null, view, FOUR), null);
});

const upTo = (n) => Array.from({ length: n }, (_, i) => String(i + 1));

test('slotChoices: one 학기 lists its own 타임 수', () => {
	const list = [{ total_time: 5 }, { total_time: 7 }, { total_time: 9 }];
	assert.deepEqual(slotChoices(list, list[1], ''), upTo(7));
	assert.deepEqual(slotChoices(list, list[0], '3'), upTo(5));
	// 그 학기의 타임 수가 목록의 다른 학기보다 적어도 그 학기의 것이다.
	assert.deepEqual(slotChoices(list, { total_time: '4' }, ''), upTo(4));
});

test('slotChoices: no 학기 takes the most 타임 among the valid ones', () => {
	const list = [{ total_time: 5 }, { total_time: 8 }, { total_time: 'x' }, { total_time: 30 }, {}];
	assert.deepEqual(slotChoices(list, null, ''), upTo(8));
	assert.deepEqual(slotChoices(list, undefined, '2'), upTo(8));
	// 그 학기의 타임 수를 읽을 수 없으면 목록의 가장 큰 수다.
	assert.deepEqual(slotChoices(list, { total_time: 0 }, ''), upTo(8));
	assert.deepEqual(slotChoices(list, { total_time: 2.5 }, ''), upTo(8));
});

test('slotChoices: a chosen 타임 above the 타임 수 is still listed, at the end', () => {
	assert.deepEqual(slotChoices([{ total_time: 7 }], { total_time: 7 }, '9'), [...upTo(7), '9']);
	assert.deepEqual(slotChoices([{ total_time: 5 }, { total_time: 8 }], null, '24'), [
		...upTo(8),
		'24'
	]);
});

test('slotChoices: before the 학기 list loads, only the chosen 타임', () => {
	assert.deepEqual(slotChoices([], null, '3'), ['3']);
	assert.deepEqual(slotChoices([], null, ''), []);
	assert.deepEqual(slotChoices(undefined, undefined, ''), []);
	assert.deepEqual(slotChoices([{ total_time: 'x' }], null, '9'), ['9']);
});

test("slotTipName names a 타임's hours in one 학기, as 통계's tooltip and 선곡 기록's 타임 filter show them", () => {
	const hours = slotHours({ start_time: '09:30', end_time: '17:40', total_time: 4, rest_time: 10 });
	assert.equal(slotTipName('3타임', hours), '3타임 · 13:40~15:35');
	assert.equal(slotTipName('1타임', hours), '1타임 · 09:30~11:25');
});

test('slotTipName keeps the name when the hours cannot be read', () => {
	assert.equal(slotTipName('5타임', FOUR), '5타임'); // 타임 수를 넘는다
	assert.equal(slotTipName('3타임', null), '3타임'); // 시각이 없다(전체 기간, 직접 지정, 학기 목록을 아직 못 받았다)
	assert.equal(slotTipName('3타임', undefined), '3타임');
	assert.equal(slotTipName('', FOUR), ''); // 타임 필터가 없다
	assert.equal(slotTipName('기타', FOUR), '기타'); // 타임이 아닌 이름
});

// #424: 이 학기 6타임, 지난 학기 4타임(seed 의 2026-2 와 2026-1). 지난 학기에 없던 5·6타임의 지난 학기·변화 칸.
const SIX = slotHours({ start_time: '10:00', end_time: '18:00', total_time: 6, rest_time: 10 });
const sixNow = () =>
	withSlotHours(
		scheduleView(
			slots([
				[1, 32, 26],
				[2, 16, 15],
				[3, 24, 19],
				[4, 27, 22],
				[5, 32, 25],
				[6, 19, 16]
			]),
			'slot'
		),
		SIX
	);
const fourBefore = () =>
	scheduleView(
		slots([
			[1, 32, 26],
			[2, 27, 20],
			[3, 30, 24],
			[4, 21, 18]
		]),
		'slot'
	);
const column = (table, name) =>
	table.rows.map((row) => row[table.columns.findIndex((c) => c.name === name)]);

test('withoutPreviousSlots: 타임 the 지난 학기 did not have get — in 지난 학기 and 변화, the rest stay', () => {
	const table = scheduleTable(sixNow(), '타임', fourBefore());
	assert.deepEqual(column(table, '지난 학기').slice(4), ['0.0%', '0.0%']); // 지금은 0.0%, +21.3%p
	const fixed = withoutPreviousSlots(table, { total_time: 4 });
	assert.deepEqual(column(fixed, '지난 학기').slice(4), ['—', '—']);
	assert.deepEqual(column(fixed, '변화').slice(4), ['—', '—']);
	assert.deepEqual(fixed.rows.slice(0, 4), table.rows.slice(0, 4));
	// 다른 칸(횟수, 비율, 타임 수, 타임당 곡)과 열은 그대로다.
	assert.deepEqual(fixed.columns, table.columns);
	for (const i of [0, 1, 2, 5, 6]) {
		assert.deepEqual(
			fixed.rows.map((row) => row[i]),
			table.rows.map((row) => row[i])
		);
	}
	assert.deepEqual(column(table, '변화').slice(4), ['+21.3%p', '+12.7%p']);
});

test('withoutPreviousSlots: a 지난 학기 with as many 타임, or none that can be read, leaves the table as it was', () => {
	const table = scheduleTable(sixNow(), '타임', fourBefore());
	for (const semester of [
		{ total_time: 6 },
		{ total_time: 7 },
		{ total_time: null },
		{ total_time: 'x' },
		{ total_time: 0 },
		{ total_time: 25 },
		{ total_time: 4.5 },
		{},
		null,
		undefined
	]) {
		assert.equal(withoutPreviousSlots(table, semester), table, JSON.stringify(semester));
	}
	assert.equal(withoutPreviousSlots(null, { total_time: 4 }), null);
	assert.equal(withoutPreviousSlots(undefined, { total_time: 4 }), undefined);
	// 학기 목록의 total_time 이 글자로 와도 센다.
	assert.notEqual(withoutPreviousSlots(table, { total_time: '4' }), table);
});

test('withoutPreviousSlots: a real 0.0% in a 타임 the 지난 학기 had, and a 지난 학기 play past its 타임 수, stay', () => {
	// 지난 학기 4타임에 선곡이 없었다: 진짜 0.0%다.
	const previous = scheduleView(
		slots([
			[1, 10, 8],
			[2, 10, 8],
			[3, 10, 8],
			[5, 3, 2] // 타임 수(4)를 넘어 들어간 선곡
		]),
		'slot'
	);
	const table = scheduleTable(sixNow(), '타임', previous);
	const fixed = withoutPreviousSlots(table, { total_time: 4 });
	const was = new Map(fixed.rows.map((row) => [row[0], row[3]]));
	assert.equal(was.get('4타임'), '0.0%');
	assert.equal(was.get('5타임'), '9.1%');
	assert.equal(was.get('6타임'), '—');
	assert.deepEqual(
		fixed.rows.filter((row) => row[0] !== '6타임'),
		table.rows.filter((row) => row[0] !== '6타임')
	);
});

test('withoutPreviousSlots: a 5타임 whose 지난 학기 share is not 0.0% keeps it', () => {
	const table = {
		columns: [
			{ name: '타임' },
			{ name: '횟수', numeric: true },
			{ name: '비율', numeric: true },
			{ name: '지난 학기', numeric: true },
			{ name: '변화', numeric: true }
		],
		rowHeader: 0,
		rows: [
			['4타임', '5', '50.0%', '97.0%', '-47.0%p'],
			['5타임', '5', '50.0%', '3.0%', '+47.0%p']
		]
	};
	assert.equal(withoutPreviousSlots(table, { total_time: 4 }), table);
});

test('withoutPreviousSlots: no 지난 학기 column (no plays last 학기) leaves the table as it was', () => {
	const table = scheduleTable(sixNow(), '타임');
	assert.equal(withoutPreviousSlots(table, { total_time: 4 }), table);
	const hours = slotHoursTable(table, sixNow(), SIX);
	assert.equal(withoutPreviousSlots(hours, { total_time: 4 }), hours);
});

test('withoutPreviousSlots after slotHoursTable: only 지난 학기 and 변화 change, 시각 stays', () => {
	const view = sixNow();
	const table = slotHoursTable(scheduleTable(view, '타임', fourBefore()), view, SIX);
	const fixed = withoutPreviousSlots(table, { total_time: 4 });
	assert.deepEqual(fixed.columns, table.columns);
	assert.deepEqual(column(fixed, '시각'), SIX);
	assert.deepEqual(fixed.rows[4], ['5타임', '32', '21.3%', '—', '—', '25', '1.3', SIX[4]]);
	assert.deepEqual(fixed.rows[5], ['6타임', '19', '12.7%', '—', '—', '16', '1.2', SIX[5]]);
	// 함수를 거꾸로 감싸도 같다(학기 결산은 slotHoursTable 의 결과를 감싼다).
	assert.deepEqual(
		slotHoursTable(
			withoutPreviousSlots(scheduleTable(view, '타임', fourBefore()), { total_time: 4 }),
			view,
			SIX
		),
		fixed
	);
});

test("withoutPreviousSlots on 학기 결산's mixTable: 5·6타임 get — and 1–4타임 stay", () => {
	const now = sixNow();
	const table = slotHoursTable(mixTable(now, fourBefore(), '타임'), now, SIX);
	const fixed = withoutPreviousSlots(table, { total_time: 4 });
	assert.deepEqual(fixed.rows.slice(0, 4), table.rows.slice(0, 4));
	assert.deepEqual(fixed.rows[4], ['5타임', '32', '21.3%', '—', '—', SIX[4]]);
	assert.deepEqual(fixed.rows[5], ['6타임', '19', '12.7%', '—', '—', SIX[5]]);
});

// #427: 학기 결산의 타임별 선곡 아래에 '—'의 까닭을 적는 줄.
const reportTable = (before) => {
	const now = sixNow();
	return slotHoursTable(mixTable(now, before, '타임'), now, SIX);
};

test("previousSlotsNote: 4 → 6타임 on 학기 결산's table names 5·6타임 and last 학기's 4타임", () => {
	const fixed = withoutPreviousSlots(reportTable(fourBefore()), { total_time: 4 });
	assert.equal(
		previousSlotsNote(fixed, { total_time: 4 }, '2026-1학기'),
		'지난 학기(2026-1학기)는 4타임까지라 5·6타임은 견주지 않습니다'
	);
	// 학기 목록의 total_time 이 글자로 와도 같다. 이름이 비면 괄호 없이.
	assert.equal(
		previousSlotsNote(fixed, { total_time: '4' }, ''),
		'지난 학기는 4타임까지라 5·6타임은 견주지 않습니다'
	);
});

test('previousSlotsNote: one new 타임 says 6타임은, and a 지난 학기 play past its 타임 수 is left out', () => {
	const five = scheduleView(
		slots([
			[1, 10, 8],
			[2, 10, 8],
			[3, 10, 8],
			[4, 10, 8],
			[5, 10, 8]
		]),
		'slot'
	);
	const fixed = withoutPreviousSlots(reportTable(five), { total_time: 5 });
	assert.equal(
		previousSlotsNote(fixed, { total_time: 5 }, '2026-1학기'),
		'지난 학기(2026-1학기)는 5타임까지라 6타임은 견주지 않습니다'
	);
	// 지난 학기가 4타임이었는데 5타임에 선곡을 남겼으면 5타임은 비율이 그대로라 6타임만 적는다.
	const past = withoutPreviousSlots(reportTable(five), { total_time: 4 });
	assert.equal(
		previousSlotsNote(past, { total_time: 4 }, '2026-1학기'),
		'지난 학기(2026-1학기)는 4타임까지라 6타임은 견주지 않습니다'
	);
});

test('previousSlotsNote: the — rows are read from the table, in 타임 order, joined with ·', () => {
	const table = {
		columns: [{ name: '타임' }, { name: '비율' }, { name: '지난 학기' }, { name: '변화' }],
		rowHeader: 0,
		rows: [
			['7타임', '10.0%', '—', '—'],
			['1타임', '50.0%', '60.0%', '-10.0%p'],
			['5타임', '30.0%', '—', '—'],
			['6타임', '10.0%', '5.0%', '+5.0%p']
		]
	};
	assert.equal(
		previousSlotsNote(table, { total_time: 4 }, '2026-1학기'),
		'지난 학기(2026-1학기)는 4타임까지라 5·7타임은 견주지 않습니다'
	);
});

test('previousSlotsNote: no — rows, or no 지난 학기 column, gives no note', () => {
	// 지난 학기도 6타임: withoutPreviousSlots 가 표를 그대로 둔다.
	const same = reportTable(fourBefore());
	assert.equal(
		previousSlotsNote(
			withoutPreviousSlots(same, { total_time: 6 }),
			{ total_time: 6 },
			'2026-1학기'
		),
		''
	);
	// '—'로 바꾸기 전의 표(0.0%)에도 줄은 없다: 줄은 다 만든 표를 따른다.
	assert.equal(previousSlotsNote(same, { total_time: 4 }, '2026-1학기'), '');
	// 지난 학기에 선곡이 없으면 지난 학기 칸이 없다.
	const now = sixNow();
	const alone = slotHoursTable(mixTable(now, null, '타임'), now, SIX);
	assert.ok(!alone.columns.some((c) => c.name === '지난 학기'));
	assert.equal(
		previousSlotsNote(
			withoutPreviousSlots(alone, { total_time: 4 }),
			{ total_time: 4 },
			'2026-1학기'
		),
		''
	);
	assert.equal(previousSlotsNote(null, { total_time: 4 }, '2026-1학기'), '');
	assert.equal(previousSlotsNote(undefined, { total_time: 4 }, '2026-1학기'), '');
});

test('previousSlotsNote: no 지난 학기, or a 타임 수 that cannot be read, gives no note', () => {
	const fixed = withoutPreviousSlots(reportTable(fourBefore()), { total_time: 4 });
	for (const semester of [
		null,
		undefined,
		{},
		{ total_time: null },
		{ total_time: 'x' },
		{ total_time: 0 },
		{ total_time: 25 },
		{ total_time: 4.5 }
	]) {
		assert.equal(previousSlotsNote(fixed, semester, '2026-1학기'), '', JSON.stringify(semester));
	}
});
