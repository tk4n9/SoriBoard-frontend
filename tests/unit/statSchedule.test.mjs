import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scheduleView, scheduleTable } from '../../src/lib/statSchedule.js';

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
