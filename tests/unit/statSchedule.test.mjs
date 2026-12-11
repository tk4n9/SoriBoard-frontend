import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	scheduleView,
	scheduleTable,
	schedulePair,
	scheduleHistoryLinks
} from '../../src/lib/statSchedule.js';
import { mixTable } from '../../src/lib/semesterReport.js';

// stats/weekdays·slots 의 응답처럼: 선곡이 있는 요일·타임만 items 에 든다.
const DAYS = ['월', '화', '수', '목', '금', '토', '일'];
const envelope = (items, name) => ({
	filters: { scope: 'all', semester_id: '3' },
	total_plays: items.reduce((sum, [, count]) => sum + count, 0),
	labels: items.map(([id]) => name(id)),
	values: items.map(([, count]) => count),
	items: items.map(([id, count, sessions]) => ({ id, name: name(id), count, sessions }))
});
const weekdays = (items) => envelope(items, (id) => DAYS[id] ?? `${id}`);
const slots = (items) => envelope(items, (id) => `${id}타임`);

test('weekdays always run 월 to 금, with 0 for a day without plays', () => {
	const view = scheduleView(
		weekdays([
			[0, 4, 2],
			[2, 3, 1],
			[5, 1, 1]
		]),
		'weekday'
	);
	assert.deepEqual(view.labels, ['월', '화', '수', '목', '금', '토']);
	assert.deepEqual(view.values, [4, 0, 3, 0, 0, 1]);
	assert.deepEqual(view.sessions, [2, 0, 1, 0, 0, 1]);
});

test('weekdays show 토 and 일 only when 일 (or 토) has plays', () => {
	assert.deepEqual(scheduleView(weekdays([[6, 2, 1]]), 'weekday').labels, DAYS);
	assert.deepEqual(scheduleView(weekdays([[6, 2, 1]]), 'weekday').values, [0, 0, 0, 0, 0, 0, 2]);
	const workdays = weekdays([0, 1, 2, 3, 4].map((id) => [id, 2, 1]));
	assert.deepEqual(scheduleView(workdays, 'weekday').labels, ['월', '화', '수', '목', '금']);
});

test('an answer without plays stays empty, and no answer stays no answer', () => {
	for (const axis of /** @type {const} */ (['weekday', 'slot'])) {
		const view = scheduleView(weekdays([]), axis);
		assert.deepEqual([view.labels, view.values, view.sessions], [[], [], []]);
		assert.equal(scheduleView(null, axis), null);
		assert.equal(scheduleView(undefined, axis), undefined);
	}
});

test('the envelope stays, so the subtitle reads total_plays as for stats/eras', () => {
	const answer = weekdays([[1, 5, 2]]);
	const view = scheduleView(answer, 'weekday');
	assert.equal(view.total_plays, 5);
	assert.deepEqual(view.filters, answer.filters);
	assert.deepEqual(view.items, answer.items);
	// 받은 응답은 바꾸지 않는다(2분 동안 기억해 다시 쓴다).
	assert.deepEqual(answer.labels, ['화']);
});

test('slots run from 1타임 to the last 타임 with plays', () => {
	const view = scheduleView(
		slots([
			[1, 3, 3],
			[3, 2, 2]
		]),
		'slot'
	);
	assert.deepEqual(view.labels, ['1타임', '2타임', '3타임']);
	assert.deepEqual(view.values, [3, 0, 2]);
	assert.deepEqual(view.sessions, [3, 0, 2]);
	assert.deepEqual(scheduleView(slots([[4, 1, 1]]), 'slot').labels, [
		'1타임',
		'2타임',
		'3타임',
		'4타임'
	]);
});

test('an absurd or non-integer id is drawn as the backend sent it, not padded', () => {
	for (const answer of [
		slots([
			[1, 3, 3],
			[30, 1, 1]
		]),
		slots([
			[1, 3, 3],
			[2.5, 1, 1]
		]),
		slots([[0, 2, 1]])
	]) {
		const view = scheduleView(answer, 'slot');
		assert.deepEqual(view.labels, answer.labels);
		assert.deepEqual(view.values, answer.values);
		assert.deepEqual(
			view.sessions,
			answer.items.map((item) => item.sessions)
		);
	}
	const odd = weekdays([[7, 1, 1]]);
	assert.deepEqual(scheduleView(odd, 'weekday').labels, odd.labels);
});

test('the table adds 타임 수 and 타임당 곡, keeps calendar order and shares add to 100%', () => {
	const view = scheduleView(
		weekdays([
			[0, 10, 3],
			[2, 2, 1],
			[3, 1, 1]
		]),
		'weekday'
	);
	const table = scheduleTable(view, '요일');
	assert.deepEqual(
		table.columns.map((column) => column.name),
		['요일', '횟수', '비율', '타임 수', '타임당 곡']
	);
	assert.deepEqual(
		table.columns.map((column) => !!column.numeric),
		[false, true, true, true, true]
	);
	// 행이 요일 순이므로 요일 열은 ordered(머리줄 정렬이 가나다순이 아니라 월…일), 다른 열은 아니다.
	assert.deepEqual(
		table.columns.map((column) => !!column.ordered),
		[true, false, false, false, false]
	);
	assert.equal(table.rowHeader, 0);
	assert.deepEqual(table.rows[0], ['월', '10', '76.9%', '3', '3.3']);
	// 선곡이 없는 요일: 0 곡, 0 타임, 타임당 곡은 잴 수 없다.
	assert.deepEqual(table.rows[1], ['화', '0', '0.0%', '0', '—']);
	assert.deepEqual(
		table.rows.map((row) => row[0]),
		['월', '화', '수', '목', '금']
	);
	const total = table.rows.reduce((sum, row) => sum + Number(row[2].replace('%', '')), 0);
	assert.equal(total.toFixed(1), '100.0');
	assert.equal(
		scheduleTable(scheduleView(slots([[2, 4, 4]]), 'slot'), '타임').columns[0].name,
		'타임'
	);
});

// 학기 결산: loadWithPrevious 의 짝(이 학기, 지난 학기)을 둘 다 채운다.
test('a 학기 결산 pair pads this 학기 and 지난 학기 each', () => {
	const pair = schedulePair(
		{
			current: weekdays([
				[0, 4, 2],
				[3, 2, 1]
			]),
			previous: weekdays([
				[1, 3, 2],
				[5, 1, 1]
			]),
			previousError: null
		},
		'weekday'
	);
	assert.deepEqual(pair.current.labels, ['월', '화', '수', '목', '금']);
	assert.deepEqual(pair.current.values, [4, 0, 0, 2, 0]);
	// 지난 학기에만 튼 토요일도 지난 학기 쪽에 있다.
	assert.deepEqual(pair.previous.labels, ['월', '화', '수', '목', '금', '토']);
	assert.deepEqual(pair.previous.values, [0, 3, 0, 0, 0, 1]);
	assert.equal(pair.previous.total_plays, 4);
	assert.equal(pair.previousError, null);
});

test('a pair without 지난 학기 keeps previous null and its error, and no pair stays no pair', () => {
	const error = new Error('slots 502');
	const pair = schedulePair(
		{ current: slots([[2, 3, 2]]), previous: null, previousError: error, retryingPrevious: true },
		'slot'
	);
	assert.deepEqual(pair.current.labels, ['1타임', '2타임']);
	assert.equal(pair.previous, null);
	assert.equal(pair.previousError, error);
	assert.equal(pair.retryingPrevious, true);
	assert.equal(schedulePair(null, 'slot'), null);
	assert.equal(schedulePair(undefined, 'weekday'), undefined);
});

test('the 학기 결산 table keeps a 타임 played only 지난 학기, in 타임 order', () => {
	const pair = schedulePair(
		{
			current: slots([
				[1, 6, 4],
				[2, 2, 2]
			]),
			previous: slots([
				[1, 2, 2],
				[4, 1, 1],
				[6, 1, 1]
			])
		},
		'slot'
	);
	const table = mixTable(pair.current, pair.previous, '타임');
	assert.deepEqual(
		table.rows.map((row) => row[0]),
		['1타임', '2타임', '3타임', '4타임', '5타임', '6타임']
	);
	assert.deepEqual(table.rows[3], ['4타임', '0', '0.0%', '25.0%', '-25.0%p']);
	assert.deepEqual(table.rows[4], ['5타임', '0', '0.0%', '0.0%', '0.0%p']);
});

// 통계의 표: 앞 학기(scheduleView 로 채운 것)가 있으면 비율 뒤에 지난 학기 · 변화.
const WITH_PREVIOUS = ['요일', '횟수', '비율', '지난 학기', '변화', '타임 수', '타임당 곡'];
const sumShares = (rows, column) =>
	rows.reduce((sum, row) => sum + Number(row[column].replace('%', '')), 0).toFixed(1);

test('통계 compares each 요일 with its share 지난 학기, in calendar order', () => {
	const now = scheduleView(
		weekdays([
			[0, 10, 4],
			[2, 2, 1]
		]),
		'weekday'
	);
	const before = scheduleView(
		weekdays([
			[0, 5, 2],
			[4, 5, 3]
		]),
		'weekday'
	);
	const table = scheduleTable(now, '요일', before);
	assert.deepEqual(
		table.columns.map((column) => column.name),
		WITH_PREVIOUS
	);
	assert.equal(table.columns[0].ordered, true);
	assert.deepEqual(
		table.columns.map((column) => !!column.numeric),
		[false, true, true, true, true, true, true]
	);
	assert.equal(table.rowHeader, 0);
	assert.deepEqual(
		table.rows.map((row) => row[0]),
		['월', '화', '수', '목', '금']
	);
	assert.deepEqual(table.rows[0], ['월', '10', '83.3%', '50.0%', '+33.3%p', '4', '2.5']);
	assert.deepEqual(table.rows[1], ['화', '0', '0.0%', '0.0%', '0.0%p', '0', '—']);
	assert.deepEqual(table.rows[2], ['수', '2', '16.7%', '0.0%', '+16.7%p', '1', '2.0']);
	assert.deepEqual(table.rows[4], ['금', '0', '0.0%', '50.0%', '-50.0%p', '0', '—']);
	assert.equal(sumShares(table.rows, 2), '100.0');
	assert.equal(sumShares(table.rows, 3), '100.0');
});

test('a 요일 played only 지난 학기 still has its row, after 금, with 0 plays now', () => {
	const now = scheduleView(weekdays([0, 1, 2, 3, 4].map((id) => [id, 3, 1])), 'weekday');
	const before = scheduleView(
		weekdays([
			[1, 6, 2],
			[5, 2, 1]
		]),
		'weekday'
	);
	const table = scheduleTable(now, '요일', before);
	assert.deepEqual(
		table.rows.map((row) => row[0]),
		['월', '화', '수', '목', '금', '토']
	);
	assert.deepEqual(table.rows[5], ['토', '0', '0.0%', '25.0%', '-25.0%p', '0', '—']);
	assert.deepEqual(table.rows[1], ['화', '3', '20.0%', '75.0%', '-55.0%p', '1', '3.0']);
	assert.equal(sumShares(table.rows, 2), '100.0');
	assert.equal(sumShares(table.rows, 3), '100.0');
});

test('타임 rows run to the last 타임 of either 학기', () => {
	const now = scheduleView(
		slots([
			[1, 2, 2],
			[3, 1, 1]
		]),
		'slot'
	);
	const before = scheduleView(
		slots([
			[2, 1, 1],
			[5, 3, 2]
		]),
		'slot'
	);
	const table = scheduleTable(now, '타임', before);
	assert.deepEqual(
		table.columns.map((column) => column.name),
		['타임', ...WITH_PREVIOUS.slice(1)]
	);
	assert.deepEqual(
		table.rows.map((row) => row[0]),
		['1타임', '2타임', '3타임', '4타임', '5타임']
	);
	assert.deepEqual(table.rows[1], ['2타임', '0', '0.0%', '25.0%', '-25.0%p', '0', '—']);
	assert.deepEqual(table.rows[4], ['5타임', '0', '0.0%', '75.0%', '-75.0%p', '0', '—']);
	assert.equal(sumShares(table.rows, 2), '100.0');
	assert.equal(sumShares(table.rows, 3), '100.0');
});

test('without 지난 학기, or with no plays then, the table keeps its five columns', () => {
	const now = scheduleView(
		weekdays([
			[0, 4, 2],
			[5, 1, 1]
		]),
		'weekday'
	);
	const own = scheduleTable(now, '요일');
	assert.equal(own.columns.length, 5);
	assert.deepEqual(scheduleTable(now, '요일', null), own);
	assert.deepEqual(scheduleTable(now, '요일', scheduleView(weekdays([]), 'weekday')), own);
	const zeros = { labels: ['월', '화', '수', '목', '금'], values: [0, 0, 0, 0, 0] };
	assert.deepEqual(scheduleTable(now, '요일', zeros), own);
});

// 막대·표의 횟수 → 그 요일·타임의 선곡 기록: 채운 칸도 id 가 있다.
test('the view keeps the 요일 or 타임 id of each bar, padded or as the backend sent it', () => {
	const workdays = weekdays([
		[0, 4, 2],
		[3, 1, 1]
	]);
	assert.deepEqual(scheduleView(workdays, 'weekday').ids, [0, 1, 2, 3, 4]);
	assert.deepEqual(scheduleView(weekdays([[6, 2, 1]]), 'weekday').ids, [0, 1, 2, 3, 4, 5, 6]);
	assert.deepEqual(
		scheduleView(
			slots([
				[2, 1, 1],
				[4, 3, 2]
			]),
			'slot'
		).ids,
		[1, 2, 3, 4]
	);
	const odd = slots([
		[1, 3, 3],
		[30, 1, 1]
	]);
	assert.deepEqual(scheduleView(odd, 'slot').ids, [1, 30]);
	assert.deepEqual(scheduleView(weekdays([]), 'weekday').ids, []);
});

const FILTER = {
	period: '7',
	era: '',
	start: '',
	end: '',
	q: '',
	userId: null,
	includeMentees: false,
	requested: ''
};

test('a played 요일 opens its 선곡 기록, and a padded 0 day opens nothing', () => {
	const view = scheduleView(
		weekdays([
			[0, 4, 2],
			[2, 3, 1]
		]),
		'weekday'
	);
	assert.deepEqual(scheduleHistoryLinks(FILTER, view, 'weekday'), [
		'/stat/history?semester_id=7&weekday=0',
		null,
		'/stat/history?semester_id=7&weekday=2',
		null,
		null
	]);
});

test('the 요일 link keeps the 지기 with 견습, 시대 and 신청곡 of the view', () => {
	const view = scheduleView(weekdays([[5, 2, 1]]), 'weekday');
	const filter = { ...FILTER, userId: 12, includeMentees: true, era: '바로크', requested: 'true' };
	const href = scheduleHistoryLinks(filter, view, 'weekday')[5];
	const params = new URL(href, 'http://x').searchParams;
	assert.equal(new URL(href, 'http://x').pathname, '/stat/history');
	assert.equal(params.get('semester_id'), '7');
	assert.equal(params.get('user_id'), '12');
	assert.equal(params.get('include_mentees'), 'true');
	assert.equal(params.get('era'), '바로크');
	assert.equal(params.get('requested'), 'true');
	assert.equal(params.get('weekday'), '5');
	assert.equal(params.get('slot'), null);
});

test('a 타임 opens ?slot= with its 타임 number', () => {
	const view = scheduleView(
		slots([
			[1, 2, 2],
			[3, 5, 3]
		]),
		'slot'
	);
	assert.deepEqual(scheduleHistoryLinks(FILTER, view, 'slot'), [
		'/stat/history?semester_id=7&slot=1',
		null,
		'/stat/history?semester_id=7&slot=3'
	]);
});

test('table rows follow by label, and a row the view lacks opens nothing', () => {
	const view = scheduleView(
		weekdays([
			[0, 4, 2],
			[1, 3, 1]
		]),
		'weekday'
	);
	// 지난 학기에만 튼 토요일이 표의 행으로 끼고, 표가 횟수순으로 다르게 놓여도 이름으로 맞춘다.
	assert.deepEqual(scheduleHistoryLinks(FILTER, view, 'weekday', ['화', '월', '토', '수']), [
		'/stat/history?semester_id=7&weekday=1',
		'/stat/history?semester_id=7&weekday=0',
		null,
		null
	]);
});

test('no view gives no links, and an id the backend should not send opens nothing', () => {
	assert.deepEqual(scheduleHistoryLinks(FILTER, null, 'weekday'), []);
	assert.deepEqual(scheduleHistoryLinks(FILTER, undefined, 'slot', ['1타임']), []);
	const odd = scheduleView(
		slots([
			[1, 3, 3],
			[30, 1, 1]
		]),
		'slot'
	);
	assert.deepEqual(scheduleHistoryLinks(FILTER, odd, 'slot'), [
		'/stat/history?semester_id=7&slot=1',
		null
	]);
	// ids 가 없는 보기(scheduleView 를 거치지 않은 것)는 열 것이 없다.
	assert.deepEqual(scheduleHistoryLinks(FILTER, { labels: ['월'], values: [3] }, 'weekday'), [
		null
	]);
});
