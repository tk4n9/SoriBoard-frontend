import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	slotHours,
	slotTipName,
	withSlotHours,
	slotHoursTable,
	slotChoices
} from '../../src/lib/slotHours.js';
import { scheduleView, scheduleTable } from '../../src/lib/statSchedule.js';
import { sortLabel } from '../../src/lib/tableSort.js';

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

test('표로 보기: 시각 is the last ordered column, and the other columns keep their place', () => {
	const view = withSlotHours(scheduleView(slots([[2, 4, 2]]), 'slot'), FOUR);
	const plain = scheduleTable(view, '타임');
	const table = slotHoursTable(plain, view, FOUR);
	assert.deepEqual(
		table.columns.map((c) => c.name),
		['타임', '횟수', '비율', '타임 수', '타임당 곡', '시각']
	);
	assert.deepEqual(table.columns.at(-1), { name: '시각', ordered: true });
	assert.deepEqual(table.rows[1], ['2타임', '4', '100.0%', '2', '2.0', '11:35~13:30']);
	assert.deepEqual(
		table.rows.map((row) => row.slice(0, -1)),
		plain.rows
	);
	assert.equal(sortLabel(table, 5, 'ascending'), '시각 순');
	assert.equal(sortLabel(table, 5, 'descending'), '시각 역순');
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
