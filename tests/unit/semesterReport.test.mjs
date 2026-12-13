import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	reportHref,
	pickSemester,
	previousSemester,
	mergeLabels,
	formatChange,
	kpiChangeText,
	emptyViewChangeText,
	comparesWithPrevious,
	noPreviousPlaysText,
	evennessChangeText,
	mixTable,
	mixSubtitle,
	rankChangeTable,
	previousRankHrefs,
	rankedWithin,
	rankNotes,
	tieNote,
	moreRowsText,
	chartTieNote,
	firstIdSet,
	loadWithPrevious,
	firstsTable,
	reportRangeText,
	reportRange,
	ongoingText,
	previousSpan,
	previousPeriodParams,
	upcomingText,
	semesterOptionLabel,
	semesterUpcoming,
	reportEmptyText,
	eraPair,
	genrePair,
	monthlyTable,
	fillMonths
} from '../../src/lib/semesterReport.js';
import { rankTable } from '../../src/lib/statTable.js';
import { eraDistribution, genreDistribution } from '../../src/lib/statCards.js';
import { byCount } from '../../src/lib/statFirsts.js';
import { schedulePair } from '../../src/lib/statSchedule.js';
import { slotHours, withSlotHours, slotHoursTable } from '../../src/lib/slotHours.js';

// sortSemesters 순서(최신 학기 먼저)
const sorted = [
	{ id: 2, year: 2026, semester_num: 2 },
	{ id: 4, year: 2026, semester_num: 1 },
	{ id: 1, year: 2025, semester_num: 2 }
];

test('reportHref links a 학기 id, anything else to the newest 학기', () => {
	assert.equal(reportHref('4'), '/stat/report?semester_id=4');
	assert.equal(reportHref(12), '/stat/report?semester_id=12');
	for (const other of ['current', 'all', 'custom', '', null, undefined, '0', '-1', '1e3']) {
		assert.equal(reportHref(other), '/stat/report', String(other));
	}
});

test('pickSemester finds the URL 학기 or falls back to the newest started one', () => {
	assert.equal(pickSemester('4', sorted), sorted[1]);
	assert.equal(pickSemester(null, sorted), sorted[0]);
	assert.equal(pickSemester('99', sorted), sorted[0]);
	assert.equal(pickSemester('abc', sorted), sorted[0]);
	assert.equal(pickSemester('4', []), null);
	// 다음 학기(2027-1)를 미리 만들어 두면: 링크가 없으면 오늘의 학기까지 중 가장 최근 학기
	const ahead = [
		{ id: 7, year: 2027, semester_num: 1 },
		{ id: 2, year: 2026, semester_num: 2 },
		{ id: 4, year: 2026, semester_num: 1 }
	];
	assert.equal(pickSemester(null, ahead, '2027-02-20'), ahead[1]);
	assert.equal(pickSemester(null, ahead, '2026-11-02'), ahead[1]);
	assert.equal(pickSemester(null, ahead, '2027-03-02'), ahead[0]);
	assert.equal(pickSemester('99', ahead, '2027-02-20'), ahead[1]);
	assert.equal(pickSemester('7', ahead, '2027-02-20'), ahead[0]);
	// 모두 앞으로의 학기면 가장 최근 학기
	const future = [{ id: 7, year: 2027, semester_num: 1 }];
	assert.equal(pickSemester(null, future, '2026-11-02'), future[0]);
	assert.equal(pickSemester(null, [], '2026-11-02'), null);
});

test('previousSemester is the next one in year/semester order', () => {
	assert.equal(previousSemester(sorted[0], sorted), sorted[1]);
	assert.equal(previousSemester(sorted[1], sorted), sorted[2]);
	assert.equal(previousSemester(sorted[2], sorted), null);
	assert.equal(previousSemester({ id: 99 }, sorted), null);
});

test('mergeLabels keeps the shared backend order', () => {
	assert.deepEqual(mergeLabels(['바로크', '낭만'], ['고전', '낭만', '미상']), [
		'바로크',
		'고전',
		'낭만',
		'미상'
	]);
	assert.deepEqual(mergeLabels(['고전', '낭만'], ['중세', '고전']), ['중세', '고전', '낭만']);
	assert.deepEqual(mergeLabels([], ['a', 'b']), ['a', 'b']);
	assert.deepEqual(mergeLabels(['a', 'b'], []), ['a', 'b']);
	// 순서가 엇갈려도 끝나고, 이름은 한 번씩만
	assert.deepEqual(mergeLabels(['a', 'b'], ['b', 'a']), ['a', 'b']);
});

test('formatChange shows a signed %p with one decimal', () => {
	assert.equal(formatChange(8), '+8.0%p');
	assert.equal(formatChange(-8.3), '-8.3%p');
	assert.equal(formatChange(24.6 - 16.6), '+8.0%p');
	assert.equal(formatChange(0), '0.0%p');
	assert.equal(formatChange(-0.04), '0.0%p');
	assert.equal(formatChange(0.05), '+0.1%p');
});

test('kpiChangeText compares a KPI with the previous 학기', () => {
	assert.equal(kpiChangeText(312, 280), '+32 · 지난 학기 280');
	assert.equal(kpiChangeText(41, 46), '-5 · 지난 학기 46');
	assert.equal(kpiChangeText(12, 12), '0 · 지난 학기 12');
	assert.equal(kpiChangeText(1234, 0), '+1,234 · 지난 학기 0');
	assert.equal(kpiChangeText(0, 1234), '-1,234 · 지난 학기 1,234');
	for (const [now, before] of [
		[312, null],
		[312, undefined],
		[null, 280],
		[undefined, 280],
		[null, null],
		[undefined, undefined]
	]) {
		assert.equal(kpiChangeText(now, before), '', `${now}, ${before}`);
	}
});

test('emptyViewChangeText drops 0 · 지난 학기 0 from a 지기 with no plays in the view', () => {
	// 튼 곡이 없는 개인 보기: 지난 학기도 0 이거나 없으면 줄이 없다
	assert.equal(emptyViewChangeText(0, 0, true), '');
	assert.equal(emptyViewChangeText(0, null, true), '');
	assert.equal(emptyViewChangeText(0, undefined, true), '');
	// 지난 학기에 틀었으면 그대로 알린다
	assert.equal(emptyViewChangeText(0, 645, true), '-645 · 지난 학기 645');
	assert.equal(emptyViewChangeText(0, 1234, true), '-1,234 · 지난 학기 1,234');
	// 선곡이 있거나 전체 보기, 불러오는 중이면 kpiChangeText 와 같다(0 · 지난 학기 4 도 남는다)
	for (const [now, before] of [
		[0, 0],
		[0, 4],
		[1553, 645],
		[4, 4],
		[312, null],
		[null, 280]
	]) {
		assert.equal(emptyViewChangeText(now, before, false), kpiChangeText(now, before));
	}
	assert.equal(emptyViewChangeText(0, 0, false), '0 · 지난 학기 0');
	assert.equal(emptyViewChangeText(1553, 645, false), '+908 · 지난 학기 645');
});

test('emptyViewChangeText also drops the lines when last 학기 had no plays (#290)', () => {
	// 지난 학기의 요약이 0곡이면 그 수는 모두 0 이고, 페이지는 empty 에 previousEmpty 를 넘긴다
	for (const now of [217, 72, 6, 0]) assert.equal(emptyViewChangeText(now, 0, true), '');
	// 지난 학기에 조금이라도 틀었으면 페이지는 넘기지 않고 줄은 그대로다
	assert.equal(emptyViewChangeText(217, 2, false), '+215 · 지난 학기 2');
	assert.equal(emptyViewChangeText(0, 0, false), '0 · 지난 학기 0');
});

test('comparesWithPrevious is false only when a 지기 has no plays now and none last 학기 (#307)', () => {
	// 칸마다 지난 학기 줄이 빠지므로 '진행 중인 학기 … 셌습니다' 줄도 쓰지 않는다
	assert.equal(comparesWithPrevious(true, 0), false);
	// 지난 학기에 틀었으면 '-217 · 지난 학기 217'과 견준다
	assert.equal(comparesWithPrevious(true, 217), true);
	// 지난 학기 요약을 아직 모르면(불러오는 중·실패) 지금 그대로 견준다고 본다
	assert.equal(comparesWithPrevious(true, null), true);
	assert.equal(comparesWithPrevious(true, undefined), true);
	// 빈 개인 보기가 아니면(선곡이 있거나 전체 보기) 늘 견준다
	assert.equal(comparesWithPrevious(false, 0), true);
	assert.equal(comparesWithPrevious(false, 1895), true);
});

test('noPreviousPlaysText says once that last 학기 had no plays, for each subject', () => {
	const label = '2025-2학기';
	assert.equal(
		noPreviousPlaysText({ label, subject: 'member' }),
		'지난 학기(2025-2학기)에는 이 지기의 선곡이 없습니다.'
	);
	assert.equal(
		noPreviousPlaysText({ label, subject: 'memberComposer' }),
		'지난 학기(2025-2학기)에는 이 지기가 이 작곡가의 곡을 틀지 않았습니다.'
	);
	assert.equal(
		noPreviousPlaysText({ label, subject: 'composer' }),
		'지난 학기(2025-2학기)에는 이 작곡가의 선곡이 없습니다.'
	);
	assert.equal(
		noPreviousPlaysText({ label, subject: 'club' }),
		'지난 학기(2025-2학기)에는 선곡이 없습니다.'
	);
	assert.equal(
		noPreviousPlaysText({ label, subject: 'member', partial: false }),
		noPreviousPlaysText({ label, subject: 'member' })
	);
});

test('noPreviousPlaysText names the 시대 and 신청곡 filter last 학기 was counted with', () => {
	const label = '2025-2학기';
	const say = (options) => noPreviousPlaysText({ label, ...options });
	// 신청곡만·신청곡 제외, subject 마다
	assert.equal(
		say({ subject: 'club', requested: 'true' }),
		'지난 학기(2025-2학기)에는 신청곡이 없습니다.'
	);
	assert.equal(
		say({ subject: 'club', requested: 'false' }),
		'지난 학기(2025-2학기)에는 신청곡 말고는 선곡이 없습니다.'
	);
	assert.equal(
		say({ subject: 'member', requested: 'true' }),
		'지난 학기(2025-2학기)에는 이 지기의 신청곡이 없습니다.'
	);
	assert.equal(
		say({ subject: 'member', requested: 'false' }),
		'지난 학기(2025-2학기)에는 이 지기의 신청곡 말고는 선곡이 없습니다.'
	);
	assert.equal(
		say({ subject: 'composer', requested: 'true' }),
		'지난 학기(2025-2학기)에는 이 작곡가의 신청곡이 없습니다.'
	);
	assert.equal(
		say({ subject: 'composer', requested: 'false' }),
		'지난 학기(2025-2학기)에는 신청곡 말고는 이 작곡가의 선곡이 없습니다.'
	);
	assert.equal(
		say({ subject: 'memberComposer', requested: 'true' }),
		'지난 학기(2025-2학기)에는 이 지기가 이 작곡가의 신청곡을 틀지 않았습니다.'
	);
	assert.equal(
		say({ subject: 'memberComposer', requested: 'false' }),
		'지난 학기(2025-2학기)에는 이 지기가 신청곡 말고는 이 작곡가의 곡을 틀지 않았습니다.'
	);
	// 시대(보이는 이름)
	assert.equal(
		say({ subject: 'club', era: '바로크' }),
		'지난 학기(2025-2학기)에는 바로크 선곡이 없습니다.'
	);
	assert.equal(
		say({ subject: 'club', era: '시대 미상' }),
		'지난 학기(2025-2학기)에는 시대 미상 선곡이 없습니다.'
	);
	assert.equal(
		say({ subject: 'member', era: '바로크' }),
		'지난 학기(2025-2학기)에는 이 지기의 바로크 선곡이 없습니다.'
	);
	assert.equal(
		say({ subject: 'member', era: '시대 미상' }),
		'지난 학기(2025-2학기)에는 이 지기의 시대 미상 선곡이 없습니다.'
	);
	// 시대와 신청곡을 함께
	assert.equal(
		say({ subject: 'club', era: '바로크', requested: 'true' }),
		'지난 학기(2025-2학기)에는 바로크 신청곡이 없습니다.'
	);
	assert.equal(
		say({ subject: 'club', era: '바로크', requested: 'false' }),
		'지난 학기(2025-2학기)에는 신청곡 말고는 바로크 선곡이 없습니다.'
	);
	assert.equal(
		say({ subject: 'member', era: '바로크', requested: 'true' }),
		'지난 학기(2025-2학기)에는 이 지기의 바로크 신청곡이 없습니다.'
	);
	assert.equal(
		say({ subject: 'composer', era: '바로크', requested: 'true' }),
		'지난 학기(2025-2학기)에는 이 작곡가의 바로크 신청곡이 없습니다.'
	);
	// 진행 중인 학기
	assert.equal(
		say({ subject: 'composer', requested: 'false', partial: true }),
		'지난 학기(2025-2학기) 같은 시점까지는 신청곡 말고는 이 작곡가의 선곡이 없습니다.'
	);
	assert.equal(
		say({ subject: 'club', era: '바로크', partial: true }),
		'지난 학기(2025-2학기) 같은 시점까지는 바로크 선곡이 없습니다.'
	);
	// 거르지 않는 값은 지금 말 그대로
	for (const subject of ['club', 'member', 'composer', 'memberComposer'])
		for (const options of [
			{ requested: 'TRUE' },
			{ requested: '' },
			{ era: '' },
			{ era: '', requested: '' }
		])
			assert.equal(say({ subject, ...options }), say({ subject }));
	assert.equal(
		say({ subject: 'club', requested: 'TRUE' }),
		'지난 학기(2025-2학기)에는 선곡이 없습니다.'
	);
	// 줄을 쓰지 않는 경우는 거르기와 상관없다
	assert.equal(say({ subject: null, era: '바로크', requested: 'true' }), '');
	assert.equal(noPreviousPlaysText({ label: '', subject: 'club', requested: 'true' }), '');
});

test('noPreviousPlaysText says 같은 시점까지 for a running 학기', () => {
	const label = '2025-2학기';
	assert.equal(
		noPreviousPlaysText({ label, subject: 'member', partial: true }),
		'지난 학기(2025-2학기) 같은 시점까지는 이 지기의 선곡이 없습니다.'
	);
	assert.equal(
		noPreviousPlaysText({ label, subject: 'memberComposer', partial: true }),
		'지난 학기(2025-2학기) 같은 시점까지는 이 지기가 이 작곡가의 곡을 틀지 않았습니다.'
	);
	assert.equal(
		noPreviousPlaysText({ label, subject: 'composer', partial: true }),
		'지난 학기(2025-2학기) 같은 시점까지는 이 작곡가의 선곡이 없습니다.'
	);
	assert.equal(
		noPreviousPlaysText({ label, subject: 'club', partial: true }),
		'지난 학기(2025-2학기) 같은 시점까지는 선곡이 없습니다.'
	);
});

test('noPreviousPlaysText writes nothing without a label or with an unknown subject', () => {
	assert.equal(noPreviousPlaysText({ label: '', subject: 'member' }), '');
	assert.equal(noPreviousPlaysText({ label: '2025-2학기', subject: 'toString' }), '');
	assert.equal(noPreviousPlaysText({ label: '2025-2학기', subject: undefined }), '');
});

test('evennessChangeText compares the shown percentages with the previous 학기', () => {
	assert.equal(evennessChangeText(0.62, 0.58), '+4%p · 지난 학기 58%');
	// 각각 먼저 반올림한다: 48% − 52%
	assert.equal(evennessChangeText(0.484, 0.516), '-4%p · 지난 학기 52%');
	assert.equal(evennessChangeText(0.621, 0.618), '0%p · 지난 학기 62%');
	// 0 은 값이다(없음이 아니다)
	assert.equal(evennessChangeText(0, 0.5), '-50%p · 지난 학기 50%');
	assert.equal(evennessChangeText(1, 0), '+100%p · 지난 학기 0%');
	for (const [now, before] of [
		[0.62, null],
		[0.62, undefined],
		[null, 0.58],
		[undefined, 0.58],
		[null, null]
	]) {
		assert.equal(evennessChangeText(now, before), '', `${now}, ${before}`);
	}
});

test('mixTable compares each share with the previous 학기', () => {
	const table = mixTable(
		{ labels: ['바로크', '낭만'], values: [1, 3] },
		{ labels: ['고전', '낭만'], values: [1, 1] },
		'시대'
	);
	assert.deepEqual(
		table.columns.map((c) => c.name),
		['시대', '횟수', '비율', '지난 학기', '변화']
	);
	assert.equal(table.rowHeader, 0);
	assert.deepEqual(table.rows, [
		['바로크', '1', '25.0%', '0.0%', '+25.0%p'],
		['고전', '0', '0.0%', '50.0%', '-50.0%p'],
		['낭만', '3', '75.0%', '50.0%', '+25.0%p']
	]);
});

test('mixTable shares add up to 100 and the change uses the shown shares', () => {
	const table = mixTable(
		{ labels: ['a', 'b', 'c'], values: [1, 1, 1] },
		{ labels: ['a', 'b', 'c'], values: [2, 1, 0] },
		'장르'
	);
	const shares = table.rows.map((row) => Number.parseFloat(row[2]));
	assert.equal(Math.round(shares.reduce((x, y) => x + y, 0) * 10) / 10, 100);
	for (const row of table.rows) {
		const diff = Number.parseFloat(row[2]) - Number.parseFloat(row[3]);
		assert.equal(row[4], formatChange(diff));
	}
});

test('mixTable without a previous 학기 drops the comparison', () => {
	const table = mixTable({ labels: ['교향곡'], values: [1234] }, null, '장르');
	assert.deepEqual(
		table.columns.map((c) => c.name),
		['장르', '횟수', '비율']
	);
	assert.deepEqual(table.rows, [['교향곡', '1,234', '100.0%']]);
});

test('mixTable with an empty previous 학기 drops the comparison, as without one', () => {
	const now = { labels: ['고전'], values: [2] };
	const table = mixTable(now, { labels: [], values: [] }, '시대');
	assert.deepEqual(table, mixTable(now, null, '시대'));
	assert.deepEqual(
		table.columns.map((c) => c.name),
		['시대', '횟수', '비율']
	);
	assert.deepEqual(table.rows, [['고전', '2', '100.0%']]);
	// 이름은 있어도 모두 0곡이면(eraDistribution 처럼 total_plays 없이 값만) 선곡이 없는 학기다.
	const zeros = mixTable(now, { labels: ['고전', '낭만'], values: [0, 0] }, '시대');
	assert.deepEqual(zeros, mixTable(now, null, '시대'));
});

// 백엔드의 순위 봉투(_top_by): labels·values 와 같은 순서의 items { id, name, count }.
const ranking = (rows, total = rows.reduce((acc, [, , count]) => acc + count, 0)) => ({
	total_plays: total,
	labels: rows.map(([, name]) => name),
	values: rows.map(([, , count]) => count),
	items: rows.map(([id, name, count]) => ({ id, name, count }))
});
// 지난 학기 목록을 limit 길이로 채우는 행(1회씩, id 는 from 부터): 목록이 limit 에서 잘린 경우.
const filler = (n, from = 100) =>
	Array.from({ length: n }, (_, k) => [from + k, `가상 작곡가 ${from + k}`, 1]);

test('rankChangeTable without a previous 학기 is the plain rank table', () => {
	const now = ranking([
		[7, '브람스', 42],
		[3, '바흐', 1234]
	]);
	assert.deepEqual(rankChangeTable(now, null, '작곡가'), rankTable(now, '작곡가'));
	assert.deepEqual(
		rankChangeTable(now, null, '작곡가').columns.map((c) => c.name),
		['순위', '작곡가', '횟수']
	);
});

test('rankChangeTable shows each row’s rank in the previous 학기, ties as 순위 counts them', () => {
	const now = ranking([
		[1, '브람스', 42],
		[2, '바흐', 30],
		[3, '모차르트', 30],
		[4, '하이든', 12],
		[5, '슈만', 9]
	]);
	const before = ranking([
		[4, '하이든', 9],
		[2, '바흐', 7],
		[3, '모차르트', 7],
		[1, '브람스', 5],
		[9, '말러', 4]
	]);
	const table = rankChangeTable(now, before, '작곡가');
	assert.deepEqual(
		table.columns.map((c) => [c.name, Boolean(c.numeric)]),
		[
			['순위', true],
			['작곡가', false],
			['횟수', true],
			['지난 학기', true]
		]
	);
	assert.equal(table.rowHeader, 1);
	assert.deepEqual(table.rows, [
		['1', '브람스', '42', '4위'],
		['2', '바흐', '30', '2위'],
		['2', '모차르트', '30', '2위'],
		['4', '하이든', '12', '1위'],
		// 지난 학기 목록(5개)이 limit 10 보다 짧으니 잘리지 않았다: 슈만은 그 학기에 틀지 않았다.
		['5', '슈만', '9', '없음']
	]);
});

test('rankChangeTable matches rows by id, not by name', () => {
	const now = ranking([
		[11, '김지휘', 8],
		[12, '김지휘', 6]
	]);
	const before = ranking([
		[30, '이지휘', 9],
		[12, '김지휘', 5],
		[13, '박지휘', 3],
		[11, '김지휘', 2]
	]);
	assert.deepEqual(
		rankChangeTable(now, before, '지휘자').rows.map((row) => row[3]),
		['4위', '2위']
	);
	// 이름만 같은(id 가 다른) 대상은 지난 학기 목록에 없는 것이다(목록이 4개라 잘리지 않았으니 '없음').
	const renamed = ranking([[99, '김지휘', 4]]);
	assert.deepEqual(
		rankChangeTable(renamed, before, '지휘자').rows.map((row) => row[3]),
		['없음']
	);
});

test('rankChangeTable with an empty previous 학기 is the plain rank table', () => {
	const now = ranking([
		[1, '브람스', 2],
		[2, '바흐', 1]
	]);
	const table = rankChangeTable(now, ranking([], 0), '작곡가');
	assert.deepEqual(table, rankTable(now, '작곡가'));
	assert.equal(table.columns.length, 3);
});

test('rankChangeTable shows dashes for an empty list in a 학기 with plays', () => {
	const now = ranking([
		[1, '김지휘', 2],
		[2, '박지휘', 1]
	]);
	// 지난 학기에 12곡을 틀었는데 지휘자가 있는 곡은 없었다: KPI 아래의 말이 없으니 '—'가 그것을 알린다.
	const table = rankChangeTable(now, ranking([], 12), '지휘자', 100);
	assert.equal(table.columns.length, 4);
	assert.equal(table.columns[3].name, '지난 학기');
	assert.deepEqual(table.rows, [
		['1', '김지휘', '2', '—'],
		['2', '박지휘', '1', '—']
	]);
	assert.deepEqual(rankNotes(table), ['', '']);
	assert.deepEqual(previousRankHrefs(table, '/stat#conductors'), [null, null]);
});

test('rankChangeTable names the list’s length for a row missing from the previous 학기', () => {
	const now = ranking([
		[1, '브람스', 42],
		[2, '바흐', 30]
	]);
	// 지난 학기 목록이 부른 길이(limit)만큼 왔으면 잘린 것이다: 없는 행은 'limit위 밖'.
	const before12 = ranking([[2, '바흐', 7], ...filler(11)]);
	assert.deepEqual(
		rankChangeTable(now, before12, '작곡가', 12).rows.map((row) => row[3]),
		['12위 밖', '1위']
	);
	const before10 = ranking([[2, '바흐', 7], ...filler(9)]);
	assert.deepEqual(
		rankChangeTable(now, before10, '작곡가').rows.map((row) => row[3]),
		['10위 밖', '1위']
	);
	// 더 짧으면 잘리지 않은 목록이다: 없는 행은 그 학기에 틀지 않았으니 '없음'.
	assert.deepEqual(
		rankChangeTable(now, before10, '작곡가', 12).rows.map((row) => row[3]),
		['없음', '1위']
	);
	// 지난 학기에 선곡이 없으면 길이와 상관없이 칸이 없다.
	assert.deepEqual(rankChangeTable(now, ranking([], 0), '작곡가', 12), rankTable(now, '작곡가'));
});

test('rankChangeTable reads 첫 선곡 for a row first played this 학기, not N위 밖', () => {
	const now = ranking([
		[1, '브람스 - 교향곡 제1번', 12],
		[4, '가상 작곡가 - 신곡', 7],
		[6, '모차르트 - 레퀴엠', 5]
	]);
	const top = [
		[9, '말러 - 교향곡 제5번', 8],
		[8, '바흐 - 미사', 6],
		[1, '브람스 - 교향곡 제1번', 4]
	];
	// 지난 학기 목록은 limit 에서 잘렸다(10개, 12개).
	const before = ranking([...top, ...filler(7)]);
	const before12 = ranking([...top, ...filler(9)]);
	const firsts = new Set([4]);
	assert.deepEqual(rankChangeTable(now, before, '곡', 10, firsts).rows, [
		['1', '브람스 - 교향곡 제1번', '12', '3위'],
		['2', '가상 작곡가 - 신곡', '7', '첫 선곡'],
		['3', '모차르트 - 레퀴엠', '5', '10위 밖']
	]);
	assert.deepEqual(
		rankChangeTable(now, before12, '곡', 12, firsts).rows.map((row) => row[3]),
		['3위', '첫 선곡', '12위 밖']
	);
	// 처음 튼 목록이 없으면(아직 오지 않았거나 실패) 지금처럼 'N위 밖'.
	assert.deepEqual(
		rankChangeTable(now, before, '곡', 10, null).rows.map((row) => row[3]),
		['3위', '10위 밖', '10위 밖']
	);
});

test('rankNotes reads the 지난 학기 column as the bar tooltip’s line, 1위 first', () => {
	const now = ranking([
		[1, '브람스', 12],
		[4, '가상 작곡가', 7],
		[6, '모차르트', 5]
	]);
	const top = [
		[1, '브람스', 9],
		[8, '바흐', 6]
	];
	// 지난 학기 목록이 limit 12 에서 잘렸으면 '12위 밖', 잘리지 않았으면(2개) '없음'.
	const table = rankChangeTable(now, ranking([...top, ...filler(10)]), '작곡가', 12, new Set([4]));
	assert.deepEqual(rankNotes(table), ['지난 학기 1위', '지난 학기 첫 선곡', '지난 학기 12위 밖']);
	assert.deepEqual(rankNotes(rankChangeTable(now, ranking(top), '작곡가', 12, new Set([4]))), [
		'지난 학기 1위',
		'지난 학기 첫 선곡',
		'지난 학기 없음'
	]);
	// 지난 학기에 선곡이 없으면 칸이 없으니 null: 툴팁은 그대로다.
	assert.equal(rankNotes(rankChangeTable(now, ranking([], 0), '작곡가', 12)), null);
	// 지난 학기 칸이 없으면(비교 없음) null: 툴팁은 그대로다.
	assert.equal(rankNotes(rankChangeTable(now, null, '작곡가')), null);
	assert.equal(rankNotes(rankTable(now, '작곡가')), null);
	assert.equal(rankNotes(null), null);
});

test('rankChangeTable keeps a previous rank over 첫 선곡, and no column for an empty 학기', () => {
	const now = ranking([
		[1, '브람스', 12],
		[4, '가상 작곡가', 7]
	]);
	const before = ranking([[1, '브람스', 4]]);
	// 지난 학기 순위가 있으면 (맞지 않게) firstIds 에 있어도 순위.
	assert.deepEqual(
		rankChangeTable(now, before, '작곡가', 10, new Set([1, 4])).rows.map((row) => row[3]),
		['1위', '첫 선곡']
	);
	// 지난 학기에 선곡이 없으면 firstIds 와 상관없이 칸이 없다.
	assert.deepEqual(
		rankChangeTable(now, ranking([], 0), '작곡가', 10, new Set([1, 4])),
		rankTable(now, '작곡가')
	);
	// 지난 학기가 없으면 칸이 없다.
	assert.deepEqual(
		rankChangeTable(now, null, '작곡가', 10, new Set([1, 4])),
		rankTable(now, '작곡가')
	);
});

test('rankChangeTable gives the true rank in a long previous list, 없음 when it was not cut', () => {
	// 통계는 지난 학기도 WORKS_LIMIT(100)까지 부른다: 30명이 왔으면 그 학기의 작곡가 전부다.
	const previous = ranking(
		Array.from({ length: 30 }, (_, k) => [k + 1, `가상 작곡가 ${k + 1}`, 60 - k])
	);
	const now = ranking([
		[25, '가상 작곡가 25', 9],
		[3, '가상 작곡가 3', 8],
		[177, '가상 작곡가 177', 5]
	]);
	assert.deepEqual(
		rankChangeTable(now, previous, '작곡가', 100).rows.map((row) => row[3]),
		['25위', '3위', '없음']
	);
	// 목록이 100개로 꽉 찼으면 잘렸을 수 있다: 없는 행은 '100위 밖'.
	const full = ranking(
		Array.from({ length: 100 }, (_, k) => [k + 1, `가상 작곡가 ${k + 1}`, 200 - k])
	);
	assert.deepEqual(
		rankChangeTable(now, full, '작곡가', 100).rows.map((row) => row[3]),
		['25위', '3위', '100위 밖']
	);
});

test('rankChangeTable reads 첫 선곡 over 없음 for a row first played this 학기', () => {
	const now = ranking([
		[4, '가상 작곡가 - 신곡', 7],
		[6, '모차르트 - 레퀴엠', 5]
	]);
	// 잘리지 않은 지난 학기 목록(2개 < 100)에 둘 다 없다.
	const before = ranking([
		[9, '말러 - 교향곡 제5번', 8],
		[8, '바흐 - 미사', 6]
	]);
	assert.deepEqual(
		rankChangeTable(now, before, '곡', 100, new Set([4])).rows.map((row) => row[3]),
		['첫 선곡', '없음']
	);
});

test('previousRankHrefs links only the 지난 학기 cells that are a rank', () => {
	const href = '/stat?semester_id=11&view=table#works';
	const now = ranking([
		[1, '브람스', 42],
		[2, '바흐', 30],
		[3, '모차르트', 20],
		[4, '하이든', 12],
		[5, '가상 작곡가', 9]
	]);
	// 지난 학기 목록이 limit(100)만큼 왔으니 잘린 것이다: 목록에 없는 행은 '100위 밖'.
	const cut = ranking([[2, '바흐', 70], ...filler(99, 100)]);
	const table = rankChangeTable(now, cut, '작곡가', 100, new Set([5]));
	assert.deepEqual(
		table.rows.map((row) => row[3]),
		['100위 밖', '1위', '100위 밖', '100위 밖', '첫 선곡']
	);
	assert.deepEqual(previousRankHrefs(table, href), [null, href, null, null, null]);
	// 잘리지 않은 목록: 순위(두 자리도)만 링크, '없음'은 글자.
	const higher = Array.from({ length: 22 }, (_, k) => [200 + k, `가상 작곡가 ${200 + k}`, 50 - k]);
	const short = ranking([...higher, [3, '모차르트', 1]]);
	const shortTable = rankChangeTable(now, short, '작곡가', 100);
	assert.deepEqual(
		shortTable.rows.map((row) => row[3]),
		['없음', '없음', '23위', '없음', '없음']
	);
	assert.deepEqual(previousRankHrefs(shortTable, href), [null, null, href, null, null]);
	// 지난 학기에 선곡이 없으면 칸이 없다: 링크 없음.
	const empty = rankChangeTable(now, ranking([], 0), '작곡가');
	assert.deepEqual(previousRankHrefs(empty, href), []);
});

// 통계의 앞 학기 목록(limit=all): 1-60 은 2회(공동 1위), 61-200 은 1회(공동 61위). 백엔드는 동점을 이름순으로
// 놓으므로 100 에서 자른 목록에는 61-100 만 들고, 101-200 은 같은 61위인데 빠진다.
const fullPrevious = ranking(
	Array.from({ length: 200 }, (_, k) => [k + 1, `가상 곡 ${k + 1}`, k < 60 ? 2 : 1])
);
const tiedNow = ranking([
	[80, '가상 곡 80', 3],
	[150, '가상 곡 150', 3],
	[10, '가상 곡 10', 2],
	[201, '새 가상 곡', 2]
]);

test('rankChangeTable with the full previous list and Infinity gives every tied row its rank', () => {
	// 100 행에서 잘린 목록(오늘): 150 은 80 과 동점인데 '100위 밖', 틀지 않은 곡도 '100위 밖'.
	const cut = { ...fullPrevious, values: fullPrevious.values.slice(0, 100) };
	cut.items = fullPrevious.items.slice(0, 100);
	assert.deepEqual(
		rankChangeTable(tiedNow, cut, '곡', 100).rows.map((row) => row[3]),
		['61위', '100위 밖', '1위', '100위 밖']
	);
	// 모든 행과 Infinity: 동점은 100번째 행 앞뒤 모두 61위, 없는 곡은 '없음'.
	assert.deepEqual(
		rankChangeTable(tiedNow, fullPrevious, '곡', Infinity).rows.map((row) => row[3]),
		['61위', '61위', '1위', '없음']
	);
	// 처음 튼 곡이면 '첫 선곡'.
	const table = rankChangeTable(tiedNow, fullPrevious, '곡', Infinity, new Set([201]));
	assert.deepEqual(
		table.rows.map((row) => row[3]),
		['61위', '61위', '1위', '첫 선곡']
	);
	assert.deepEqual(rankNotes(table), [
		'지난 학기 61위',
		'지난 학기 61위',
		'지난 학기 1위',
		'지난 학기 첫 선곡'
	]);
});

test('rankedWithin says which rows are among the first cap rows of the previous list', () => {
	assert.deepEqual(rankedWithin(tiedNow, fullPrevious, 100), [true, false, true, false]);
	assert.deepEqual(rankedWithin(tiedNow, fullPrevious, Infinity), [true, true, true, false]);
	assert.deepEqual(rankedWithin(tiedNow, null, 100), []);
	assert.deepEqual(rankedWithin(null, fullPrevious, 100), []);
});

test('previousRankHrefs links a rank only for a row the previous table shows', () => {
	const href = '/stat?semester_id=11&view=table#works';
	const table = rankChangeTable(tiedNow, fullPrevious, '곡', Infinity);
	const shown = rankedWithin(tiedNow, fullPrevious, 100);
	// 150 의 61위는 지난 학기 표(100 행)에 없다: 글자. '없음'은 여전히 글자.
	assert.deepEqual(previousRankHrefs(table, href, shown), [href, null, href, null]);
	// 셋째 인자가 없으면 지금처럼 순위인 칸 모두.
	assert.deepEqual(previousRankHrefs(table, href), [href, href, href, null]);
	assert.deepEqual(previousRankHrefs(table, href, null), [href, href, href, null]);
});

test('previousRankHrefs gives a rank past the previous table its outside href', () => {
	const href = '/stat?semester_id=11&view=table#works';
	const shown = rankedWithin(tiedNow, fullPrevious, 100);
	const outside = tiedNow.items.map(({ id }) => `/stat/history?semester_id=11&music_id=${id}`);
	const table = rankChangeTable(tiedNow, fullPrevious, '곡', Infinity, new Set([201]));
	assert.deepEqual(
		table.rows.map((row) => row[3]),
		['61위', '61위', '1위', '첫 선곡']
	);
	// 150 의 61위(지난 학기 표의 100 행 밖)는 outside 의 그 행, 표 안의 순위는 그대로 href, '첫 선곡'은 글자.
	assert.deepEqual(previousRankHrefs(table, href, shown, outside), [href, outside[1], href, null]);
	// '없음'과 '—'도 outside 가 있어도 글자.
	const missing = rankChangeTable(tiedNow, fullPrevious, '곡', Infinity);
	assert.deepEqual(previousRankHrefs(missing, href, shown, outside)[3], null);
	const dashes = rankChangeTable(tiedNow, ranking([], 12), '곡', 100);
	assert.deepEqual(previousRankHrefs(dashes, href, [false, false, false, false], outside), [
		null,
		null,
		null,
		null
	]);
	// 그 행의 outside 가 없으면(id 가 없는 행) 글자.
	assert.deepEqual(previousRankHrefs(table, href, shown, [outside[0]]), [href, null, href, null]);
	assert.deepEqual(previousRankHrefs(table, href, shown, null), [href, null, href, null]);
	// shown 이 없으면 모든 순위가 href 이고 outside 는 쓰지 않는다.
	assert.deepEqual(previousRankHrefs(table, href, null, outside), [href, href, href, null]);
});

test('previousRankHrefs is empty without a 지난 학기 column', () => {
	const now = ranking([[1, '브람스', 42]]);
	assert.deepEqual(previousRankHrefs(rankChangeTable(now, null, '작곡가'), '/stat#composers'), []);
	assert.deepEqual(previousRankHrefs(null, '/stat#composers'), []);
	// 다른 표(처음 튼 곡의 처음 튼 날처럼 마지막 열이 지난 학기가 아닌 표)도 건드리지 않는다.
	const other = {
		columns: [{ name: '곡' }, { name: '처음 튼 날' }],
		rowHeader: 0,
		rows: [['곡', '3위']]
	};
	assert.deepEqual(previousRankHrefs(other, '/stat#works'), []);
});

test('firstIdSet collects the ids of a firsts list, or null without one', () => {
	assert.equal(firstIdSet(null), null);
	assert.equal(firstIdSet(undefined), null);
	const ids = firstIdSet({ items: [{ id: 3 }, { id: 9 }] });
	assert.ok(ids instanceof Set);
	assert.deepEqual(
		[...ids].sort((a, b) => a - b),
		[3, 9]
	);
	assert.equal(firstIdSet({ items: [] }).size, 0);
});

test('firstsTable lists name, first play and count in backend order', () => {
	const table = firstsTable(
		{
			items: [
				{ id: 21, name: 'H - 협주곡', count: 3, first_played: '2026-09-07' },
				{ id: 22, name: 'A - 모음곡', count: 1200, first_played: '2026-09-14' }
			]
		},
		'곡'
	);
	assert.deepEqual(
		table.columns.map((c) => [c.name, Boolean(c.numeric)]),
		[
			['곡', false],
			['처음 튼 날', true],
			['횟수', true]
		]
	);
	assert.equal(table.rowHeader, 0);
	assert.deepEqual(table.rows, [
		['H - 협주곡', '2026-09-07', '3'],
		['A - 모음곡', '2026-09-14', '1,200']
	]);
});

test('firstsTable 많이 튼 순 goes by 횟수, and ties keep 처음 튼 날 order', () => {
	const firsts = {
		items: [
			{ id: 21, name: 'H - 협주곡', count: 3, first_played: '2026-09-07' },
			{ id: 22, name: 'A - 모음곡', count: 1, first_played: '2026-09-08' },
			{ id: 23, name: 'B - 서곡', count: 1200, first_played: '2026-09-14' },
			{ id: 24, name: 'C - 교향곡', count: 3, first_played: '2026-10-02' },
			{ id: 25, name: 'D - 소나타', count: 1, first_played: '2026-10-20' }
		]
	};
	const before = structuredClone(firsts);
	assert.deepEqual(firstsTable(byCount(firsts), '곡').rows, [
		['B - 서곡', '2026-09-14', '1,200'],
		['H - 협주곡', '2026-09-07', '3'],
		['C - 교향곡', '2026-10-02', '3'],
		['A - 모음곡', '2026-09-08', '1'],
		['D - 소나타', '2026-10-20', '1']
	]);
	assert.deepEqual(firsts, before);
});

test('loadWithPrevious keeps this 학기 when only the previous one fails', async () => {
	const now = { total_plays: 551 };
	const before = { total_plays: 610 };
	const boom = new Error('eras 500');
	assert.deepEqual(
		await loadWithPrevious(
			async () => now,
			async () => before
		),
		{ current: now, previous: before, previousError: null }
	);
	assert.deepEqual(await loadWithPrevious(async () => now, null), {
		current: now,
		previous: null,
		previousError: null
	});
	assert.deepEqual(
		await loadWithPrevious(
			async () => now,
			async () => {
				throw boom;
			}
		),
		{ current: now, previous: null, previousError: boom }
	);
	await assert.rejects(
		loadWithPrevious(
			async () => {
				throw boom;
			},
			async () => before
		),
		boom
	);
});

test('loadWithPrevious sends both requests at once', async () => {
	const started = [];
	let release;
	const gate = new Promise((resolve) => (release = resolve));
	const pending = loadWithPrevious(
		async () => {
			started.push('now');
			await gate;
			return 1;
		},
		async () => {
			started.push('before');
			return 2;
		}
	);
	assert.deepEqual(started, ['now', 'before']);
	release();
	assert.deepEqual(await pending, { current: 1, previous: 2, previousError: null });
});

test('mixSubtitle names both 학기, a missing one, or a failed one', () => {
	const current = { total_plays: 1903 };
	assert.equal(mixSubtitle(null, '2025-2학기', '2025-1학기'), '2025-2학기');
	assert.equal(mixSubtitle(null, '', ''), '');
	assert.equal(
		mixSubtitle({ current, previous: { total_plays: 610 } }, '2025-2학기', '2025-1학기'),
		'2025-2학기 총 1,903곡 · 지난 학기(2025-1학기) 총 610곡'
	);
	assert.equal(
		mixSubtitle({ current, previous: null, previousError: null }, '2024-1학기', ''),
		'2024-1학기 총 1,903곡 · 지난 학기 없음'
	);
	assert.equal(
		mixSubtitle(
			{ current, previous: null, previousError: new Error('x') },
			'2025-2학기',
			'2025-1학기'
		),
		'2025-2학기 총 1,903곡 · 지난 학기(2025-1학기)를 불러오지 못했습니다'
	);
});

test('mixSubtitle leaves last 학기 out when the page already said it had no plays', () => {
	const current = { total_plays: 1903 };
	const pair = { current, previous: { total_plays: 0 }, previousError: null };
	assert.equal(mixSubtitle(pair, '2026-1학기', '2025-2학기', true), '2026-1학기 총 1,903곡');
	// Without the flag, as before.
	assert.equal(
		mixSubtitle(pair, '2026-1학기', '2025-2학기'),
		'2026-1학기 총 1,903곡 · 지난 학기(2025-2학기) 총 0곡'
	);
	assert.equal(
		mixSubtitle(pair, '2026-1학기', '2025-2학기', false),
		'2026-1학기 총 1,903곡 · 지난 학기(2025-2학기) 총 0곡'
	);
	// The flag changes nothing without a last 학기, when it failed, or while loading.
	assert.equal(
		mixSubtitle({ current, previous: null, previousError: null }, '2024-1학기', '', true),
		'2024-1학기 총 1,903곡 · 지난 학기 없음'
	);
	assert.equal(
		mixSubtitle(
			{ current, previous: null, previousError: new Error('x') },
			'2026-1학기',
			'2025-2학기',
			true
		),
		'2026-1학기 총 1,903곡 · 지난 학기(2025-2학기)를 불러오지 못했습니다'
	);
	assert.equal(mixSubtitle(null, '2026-1학기', '2025-2학기', true), '2026-1학기');
});

test('reportRangeText shows the echoed range, else the 학기 dates from the list', () => {
	const spring = { id: 4, year: 2026, semester_num: 1 };
	const autumn = { id: 1, year: 2025, semester_num: 2 };
	const echoed = { filters: { semester_id: '4', start: '2026-03-01', end: '2026-08-31' } };
	assert.equal(reportRangeText(echoed, spring), '2026-03-01 ~ 2026-08-31');
	// The echo wins over the guess.
	const odd = { filters: { start: '2026-03-02', end: '2026-08-30' } };
	assert.equal(reportRangeText(odd, spring), '2026-03-02 ~ 2026-08-30');
	// Before the summary answers, or when it failed: the 학기's own dates.
	assert.equal(reportRangeText(null, spring), '2026-03-01 ~ 2026-08-31');
	assert.equal(reportRangeText(undefined, autumn), '2025-09-01 ~ 2026-02-28');
	assert.equal(
		reportRangeText(null, { id: 9, year: 2027, semester_num: 2 }),
		'2027-09-01 ~ 2028-02-29'
	);
	// No 학기 yet, or one the rule does not know: no dates.
	assert.equal(reportRangeText(null, null), '');
	assert.equal(reportRangeText(null, { id: 7, year: 2026, semester_num: 3 }), '');
});

test('reportRange returns the echoed filters, else the guessed 학기 dates', () => {
	const spring = { id: 4, year: 2026, semester_num: 1 };
	const filters = { semester_id: '4', start: '2026-03-01', end: '2026-08-31' };
	assert.equal(reportRange({ filters }, spring), filters);
	assert.deepEqual(reportRange({ filters: { start: '2026-03-02', end: '2026-08-30' } }, spring), {
		start: '2026-03-02',
		end: '2026-08-30'
	});
	assert.deepEqual(reportRange(null, { id: 3, year: 2026, semester_num: 2 }), {
		start: '2026-09-01',
		end: '2027-02-28'
	});
	assert.deepEqual(reportRange(undefined, spring), { start: '2026-03-01', end: '2026-08-31' });
	assert.equal(reportRange(null, null), null);
	assert.equal(reportRange(null, { id: 7, year: 2026, semester_num: 3 }), null);
});

test('ongoingText says 진행 중 only from the first to the last day of the range', () => {
	const autumn = { start: '2026-09-01', end: '2027-02-28' };
	assert.equal(ongoingText(autumn, '2026-11-01'), '진행 중 · 2026-11-01까지');
	assert.equal(ongoingText(autumn, '2026-09-01'), '진행 중 · 2026-09-01까지');
	assert.equal(ongoingText(autumn, '2027-02-28'), '진행 중 · 2027-02-28까지');
	// Not started yet, or over.
	assert.equal(ongoingText(autumn, '2026-08-31'), '');
	assert.equal(ongoingText(autumn, '2027-03-01'), '');
	assert.equal(ongoingText({ start: '2026-03-01', end: '2026-08-31' }, '2026-11-01'), '');
	// No range, or a range without an end or a start.
	assert.equal(ongoingText(null, '2026-11-01'), '');
	assert.equal(ongoingText(undefined, '2026-11-01'), '');
	assert.equal(ongoingText({ start: '2026-09-01' }, '2026-11-01'), '');
	assert.equal(ongoingText({ end: '2027-02-28' }, '2026-11-01'), '');
	assert.equal(ongoingText({ start: '2026-09-01', end: '' }, '2026-11-01'), '');
});

test('previousSpan is the previous 학기 up to the same day while this one runs', () => {
	const own = { start: '2026-09-01', end: '2027-02-28' };
	const before = { id: 12, year: 2026, semester_num: 1 };
	assert.deepEqual(previousSpan(own, before, '2026-11-09'), {
		start: '2026-03-01',
		end: '2026-05-09'
	});
	// 끝난 학기, 시작 전인 학기, 지난 학기 없음: 학기 전체(또는 비교 없음)
	assert.equal(previousSpan(own, before, '2027-03-05'), null);
	assert.equal(previousSpan(own, before, '2026-08-20'), null);
	assert.equal(previousSpan(own, null, '2026-11-09'), null);
	// 1학기가 지난 2학기보다 길면 지난 학기의 끝에서 멈춘다
	assert.deepEqual(
		previousSpan(
			{ start: '2027-03-01', end: '2027-08-31' },
			{ id: 13, year: 2026, semester_num: 2 },
			'2027-08-31'
		),
		{ start: '2026-09-01', end: '2027-02-28' }
	);
});

test('previousPeriodParams sends the span or the whole 학기, never both', () => {
	const before = { id: 12, year: 2026, semester_num: 1 };
	assert.deepEqual(previousPeriodParams({ start: '2026-03-01', end: '2026-05-09' }, before), {
		start: '2026-03-01',
		end: '2026-05-09'
	});
	assert.deepEqual(previousPeriodParams(null, before), { semester_id: '12' });
});

test('upcomingText says 시작 전 only before the first day of the range', () => {
	const spring = { start: '2027-03-01', end: '2027-08-31' };
	assert.equal(upcomingText(spring, '2027-02-28'), '시작 전 · 2027-03-01부터');
	assert.equal(upcomingText(spring, '2026-11-02'), '시작 전 · 2027-03-01부터');
	// Started (from the first day), or over.
	assert.equal(upcomingText(spring, '2027-03-01'), '');
	assert.equal(upcomingText(spring, '2027-05-01'), '');
	assert.equal(upcomingText(spring, '2027-09-01'), '');
	// Never together with 진행 중.
	const days = ['2026-11-02', '2027-02-28', '2027-03-01', '2027-05-01', '2027-08-31', '2027-09-01'];
	for (const day of days) {
		assert.ok(!(upcomingText(spring, day) && ongoingText(spring, day)), day);
	}
	// No range, no start, or no today; the end is not needed.
	assert.equal(upcomingText(null, '2026-11-02'), '');
	assert.equal(upcomingText(undefined, '2026-11-02'), '');
	assert.equal(upcomingText({ end: '2027-08-31' }, '2026-11-02'), '');
	assert.equal(upcomingText(spring, ''), '');
	assert.equal(upcomingText({ start: '2027-03-01' }, '2026-11-02'), '시작 전 · 2027-03-01부터');
});

test('semesterUpcoming is true only before the first day of the 학기', () => {
	const spring = { year: 2027, semester_num: 1 };
	assert.equal(semesterUpcoming(spring, '2026-11-03'), true);
	assert.equal(semesterUpcoming(spring, '2027-02-28'), true);
	assert.equal(semesterUpcoming(spring, '2027-03-01'), false);
	assert.equal(semesterUpcoming(spring, '2027-05-01'), false);
	const autumn = { year: 2026, semester_num: 2 };
	assert.equal(semesterUpcoming(autumn, '2026-08-31'), true);
	assert.equal(semesterUpcoming(autumn, '2026-09-01'), false);
	assert.equal(semesterUpcoming({ year: 2025, semester_num: 2 }, '2026-11-03'), false);
	// No today, or a 학기 the range rule does not know: not upcoming.
	assert.equal(semesterUpcoming(spring, ''), false);
	assert.equal(semesterUpcoming(spring, null), false);
	assert.equal(semesterUpcoming(spring, undefined), false);
	assert.equal(semesterUpcoming({ year: 2027, semester_num: 3 }, '2026-11-03'), false);
});

test('semesterOptionLabel marks a 학기 not yet begun with (시작 전)', () => {
	const spring = { year: 2027, semester_num: 1 };
	assert.equal(semesterOptionLabel(spring, '2026-11-02'), '2027-1학기 (시작 전)');
	assert.equal(semesterOptionLabel(spring, '2027-02-28'), '2027-1학기 (시작 전)');
	assert.equal(semesterOptionLabel(spring, '2027-03-01'), '2027-1학기');
	const autumn = { year: 2026, semester_num: 2 };
	assert.equal(semesterOptionLabel(autumn, '2026-08-31'), '2026-2학기 (시작 전)');
	assert.equal(semesterOptionLabel(autumn, '2026-09-01'), '2026-2학기');
	assert.equal(semesterOptionLabel(autumn, '2026-11-02'), '2026-2학기');
	// A past 학기, no today, or a 학기 the range rule does not know: the bare label.
	assert.equal(semesterOptionLabel({ year: 2025, semester_num: 2 }, '2026-11-02'), '2025-2학기');
	assert.equal(semesterOptionLabel(spring, ''), '2027-1학기');
	assert.equal(semesterOptionLabel({ year: 2027, semester_num: 3 }, '2026-11-02'), '2027-3학기');
});

// 다양성 응답(stats/diversity?bucket=month)의 모양: summary.genre 와 응답의 total_plays.
const diversityAnswer = (start, total, labels, values) => ({
	filters: { start, end: '2026-12-31', bucket: 'month' },
	total_plays: total,
	timeline: [],
	summary: {
		era: { labels: ['낭만'], values: [total] },
		genre: { labels, values },
		unique_works: 3
	}
});
const nowDiv = diversityAnswer('2026-09-01', 24, ['교향곡', '협주곡', '기타'], [3, 7, 14]);
const beforeDiv = diversityAnswer('2026-03-01', 29, ['교향곡', '독주곡'], [4, 25]);

test('genrePair turns both 다양성 answers into 장르 envelopes', () => {
	const pair = genrePair({ current: nowDiv, previous: beforeDiv, previousError: null });
	assert.deepEqual(pair, {
		current: genreDistribution(nowDiv),
		previous: genreDistribution(beforeDiv),
		previousError: null
	});
	assert.deepEqual(pair.current.labels, ['교향곡', '협주곡', '기타']);
	assert.deepEqual(pair.current.values, [3, 7, 14]);
	assert.equal(pair.current.total_plays, 24);
	assert.deepEqual(pair.previous.labels, ['교향곡', '독주곡']);
	assert.equal(pair.previous.total_plays, 29);
	assert.equal(
		mixSubtitle(pair, '2026-2학기', '2026-1학기'),
		'2026-2학기 총 24곡 · 지난 학기(2026-1학기) 총 29곡'
	);
});

test('genrePair keeps a failed previous 학기 and its retry', () => {
	const error = new Error('diversity 500');
	const failed = genrePair({ current: nowDiv, previous: null, previousError: error });
	assert.equal(failed.previous, null);
	assert.equal(failed.previousError, error);
	assert.equal(
		mixSubtitle(failed, '2026-2학기', '2026-1학기'),
		'2026-2학기 총 24곡 · 지난 학기(2026-1학기)를 불러오지 못했습니다'
	);
	const retrying = genrePair({
		current: nowDiv,
		previous: null,
		previousError: error,
		retryingPrevious: true
	});
	assert.equal(retrying.retryingPrevious, true);
	assert.equal(retrying.previousError, error);
	assert.equal(
		mixSubtitle(retrying, '2026-2학기', '2026-1학기'),
		'2026-2학기 총 24곡 · 지난 학기(2026-1학기)를 불러오지 못했습니다'
	);
});

test('genrePair: no answer yet gives null, the oldest 학기 has no previous', () => {
	assert.equal(genrePair(null), null);
	assert.equal(genrePair(undefined), null);
	assert.equal(mixSubtitle(genrePair(undefined), '2026-2학기', ''), '2026-2학기');
	const oldest = genrePair({ current: nowDiv, previous: null, previousError: null });
	assert.equal(oldest.previous, null);
	assert.equal(mixSubtitle(oldest, '2025-2학기', ''), '2025-2학기 총 24곡 · 지난 학기 없음');
});

// 시대 카드도 다양성 응답의 짝으로 그린다(summary.era + 총계에서 모자란 '미상', stats/eras 와 같은 수).
const eraDiv = (start, total, labels, values, share) => ({
	...diversityAnswer(start, total, ['교향곡'], [total]),
	summary: {
		era: { labels, values, unknown_share: share },
		genre: { labels: ['교향곡'], values: [total] },
		unique_works: 3
	}
});
const nowEras = eraDiv('2026-09-01', 24, ['바로크', '낭만'], [6, 12], 0.25);
const beforeEras = eraDiv('2026-03-01', 29, ['고전', '낭만'], [9, 20], 0);

test('eraPair turns both 다양성 answers into 시대 envelopes', () => {
	const pair = eraPair({ current: nowEras, previous: beforeEras, previousError: null });
	assert.deepEqual(pair, {
		current: eraDistribution(nowEras),
		previous: eraDistribution(beforeEras),
		previousError: null
	});
	assert.deepEqual(pair.current.labels, ['바로크', '낭만', '미상']);
	assert.deepEqual(pair.current.values, [6, 12, 6]);
	assert.equal(pair.current.unknown_share, 0.25);
	assert.deepEqual(pair.previous.labels, ['고전', '낭만']);
	assert.deepEqual(pair.previous.values, [9, 20]);
	assert.equal(
		mixSubtitle(pair, '2026-2학기', '2026-1학기'),
		'2026-2학기 총 24곡 · 지난 학기(2026-1학기) 총 29곡'
	);
	assert.deepEqual(
		mixTable(pair.current, pair.previous, '시대').rows.map((row) => row[0]),
		['바로크', '고전', '낭만', '미상']
	);
});

test('eraPair keeps a failed previous 학기 and the oldest 학기 has no previous', () => {
	const error = new Error('diversity 500');
	const failed = eraPair({ current: nowEras, previous: null, previousError: error });
	assert.equal(failed.previous, null);
	assert.equal(failed.previousError, error);
	assert.equal(
		mixSubtitle(failed, '2026-2학기', '2026-1학기'),
		'2026-2학기 총 24곡 · 지난 학기(2026-1학기)를 불러오지 못했습니다'
	);
	const retrying = eraPair({
		current: nowEras,
		previous: null,
		previousError: error,
		retryingPrevious: true
	});
	assert.equal(retrying.retryingPrevious, true);
	const oldest = eraPair({ current: nowEras, previous: null, previousError: null });
	assert.equal(oldest.previous, null);
	assert.equal(mixSubtitle(oldest, '2025-2학기', ''), '2025-2학기 총 24곡 · 지난 학기 없음');
});

test('eraPair: no answer yet gives null', () => {
	assert.equal(eraPair(null), null);
	assert.equal(eraPair(undefined), null);
	assert.equal(mixSubtitle(eraPair(undefined), '2026-2학기', ''), '2026-2학기');
});

// 다양성 응답(bucket=month)의 모양: 선곡이 있는 달만, 오래된 달부터.
const monthly = (end) => ({
	filters: { scope: 'all', semester_id: '3', start: '2026-09-01', end, bucket: 'month' },
	total_plays: 1250,
	timeline: {
		bucket: 'month',
		labels: ['2026-09', '2026-10', '2026-11'],
		plays: [1234, 10, 6],
		distinct_works: [987, 9, 1]
	}
});

test('monthlyTable is null without an answer or without months', () => {
	assert.equal(monthlyTable(null, '2026-11-01'), null);
	assert.equal(monthlyTable(undefined), null);
	const none = monthly('2027-02-28');
	none.timeline = { bucket: 'month', labels: [], plays: [], distinct_works: [] };
	assert.equal(monthlyTable(none, '2026-11-01'), null);
});

test('monthlyTable has a row per month: 월 | 선곡 | 곡', () => {
	const table = monthlyTable(monthly('2026-10-31'), '2026-11-01');
	assert.deepEqual(
		table.columns.map((c) => [c.name, Boolean(c.numeric)]),
		[
			['월', false],
			['선곡', true],
			['곡', true]
		]
	);
	assert.equal(table.rowHeader, 0);
	assert.deepEqual(table.rows, [
		['2026-09', '1,234', '987'],
		['2026-10', '10', '9'],
		['2026-11', '6', '1']
	]);
});

test('monthlyTable marks the month holding today while the 학기 runs', () => {
	assert.deepEqual(
		monthlyTable(monthly('2027-02-28'), '2026-11-01').rows.map((r) => r[0]),
		['2026-09', '2026-10', '2026-11 (진행 중)']
	);
	// 오늘이 학기의 마지막 날이어도 진행 중이다.
	assert.deepEqual(
		monthlyTable(monthly('2026-11-01'), '2026-11-01').rows.map((r) => r[0]),
		['2026-09', '2026-10', '2026-11 (진행 중)']
	);
	// 끝난 학기: 오늘이 마지막 달 안이어도 표시하지 않는다.
	assert.deepEqual(
		monthlyTable(monthly('2026-10-31'), '2026-11-15').rows.map((r) => r[0]),
		['2026-09', '2026-10', '2026-11']
	);
	// 오늘이 없으면 표시하지 않는다.
	assert.deepEqual(
		monthlyTable(monthly('2027-02-28')).rows.map((r) => r[0]),
		['2026-09', '2026-10', '2026-11']
	);
});

// fillMonths: 다양성 응답(bucket=month)에 빠진 달을 채운다. byMonth 는 { 'YYYY-MM': 선곡 수 }.
const diversityMonths = (start, end, byMonth) => {
	const labels = Object.keys(byMonth);
	return {
		filters: { scope: 'all', semester_id: '3', start, end, bucket: 'month' },
		total_plays: labels.reduce((sum, label) => sum + byMonth[label], 0),
		summary: { era: { evenness: 0.5 } },
		timeline: {
			bucket: 'month',
			labels,
			plays: labels.map((label) => byMonth[label]),
			distinct_works: labels.map((label) => byMonth[label] - 1),
			era_evenness: labels.map(() => 0.5),
			genre_evenness: labels.map(() => 0.25)
		}
	};
};

test('fillMonths fills the months between plays of an ended 학기, with no trailing month', () => {
	const answer = diversityMonths('2026-09-01', '2026-12-20', { '2026-09': 12, '2026-11': 5 });
	const before = structuredClone(answer);
	const filled = fillMonths(answer, '2027-01-10');
	assert.deepEqual(filled.timeline, {
		bucket: 'month',
		labels: ['2026-09', '2026-10', '2026-11'],
		plays: [12, 0, 5],
		distinct_works: [11, 0, 4],
		era_evenness: [0.5, null, 0.5],
		genre_evenness: [0.25, null, 0.25]
	});
	// 총 선곡, filters, summary 는 그대로다. 받은 응답은 바꾸지 않는다.
	assert.equal(filled.total_plays, 17);
	assert.equal(filled.filters, answer.filters);
	assert.equal(filled.summary, answer.summary);
	assert.deepEqual(answer, before);
	assert.deepEqual(monthlyTable(filled, '2027-01-10').rows, [
		['2026-09', '12', '11'],
		['2026-10', '0', '0'],
		['2026-11', '5', '4']
	]);
	// 끝난 학기는 학기의 첫 달 앞에도 빈 달을 붙이지 않는다.
	const late = diversityMonths('2026-09-01', '2026-12-20', { '2026-10': 3, '2026-11': 1 });
	assert.equal(fillMonths(late, '2027-01-10'), late);
});

test('fillMonths runs a running 학기 from its first month up to the month holding today', () => {
	const answer = diversityMonths('2026-09-01', '2026-12-20', { '2026-09': 7 });
	const filled = fillMonths(answer, '2026-11-05');
	assert.deepEqual(filled.timeline.labels, ['2026-09', '2026-10', '2026-11']);
	assert.deepEqual(filled.timeline.plays, [7, 0, 0]);
	assert.deepEqual(filled.timeline.era_evenness, [0.5, null, null]);
	assert.deepEqual(monthlyTable(filled, '2026-11-05').rows, [
		['2026-09', '7', '6'],
		['2026-10', '0', '0'],
		['2026-11 (진행 중)', '0', '0']
	]);
	// 학기의 마지막 날도 진행 중이다. 끝이 없는 응답도 진행 중이다.
	assert.deepEqual(fillMonths(answer, '2026-12-20').timeline.labels, [
		'2026-09',
		'2026-10',
		'2026-11',
		'2026-12'
	]);
	const open = diversityMonths('2026-09-01', null, { '2026-10': 2 });
	assert.deepEqual(fillMonths(open, '2026-11-05').timeline.labels, [
		'2026-09',
		'2026-10',
		'2026-11'
	]);
	// 학기가 오늘 다음 날 끝나도 오늘 뒤의 달은 붙이지 않는다.
	const late = diversityMonths('2026-09-01', '2027-02-28', { '2026-09': 1 });
	assert.deepEqual(fillMonths(late, '2026-10-02').timeline.labels, ['2026-09', '2026-10']);
});

test('fillMonths starts a running 학기 at the month of its first day: 2026-08 (8/31부터)', () => {
	const answer = diversityMonths('2026-08-31', '2027-02-28', { '2026-09': 4 });
	const filled = fillMonths(answer, '2026-09-20');
	assert.deepEqual(filled.timeline.labels, ['2026-08', '2026-09']);
	assert.deepEqual(monthlyTable(filled, '2026-09-20').rows, [
		['2026-08 (8/31부터)', '0', '0'],
		['2026-09 (진행 중)', '4', '3']
	]);
});

test('fillMonths steps across the new year', () => {
	// 진행 중인 2학기: 2026-11 에만 튼 뒤 2027-01 까지.
	const running = diversityMonths('2026-09-01', '2027-02-28', { '2026-11': 3 });
	assert.deepEqual(fillMonths(running, '2027-01-20').timeline.labels, [
		'2026-09',
		'2026-10',
		'2026-11',
		'2026-12',
		'2027-01'
	]);
	// 끝난 학기의 12 월과 2 월 사이.
	const ended = diversityMonths('2026-09-01', '2027-02-28', { '2026-12': 2, '2027-02': 1 });
	const filled = fillMonths(ended, '2027-03-10');
	assert.deepEqual(filled.timeline.labels, ['2026-12', '2027-01', '2027-02']);
	assert.deepEqual(filled.timeline.plays, [2, 0, 1]);
});

test('fillMonths gives back a complete answer as it is', () => {
	const answer = diversityMonths('2026-09-01', '2026-12-20', {
		'2026-09': 3,
		'2026-10': 2,
		'2026-11': 1,
		'2026-12': 5
	});
	const before = structuredClone(answer);
	assert.equal(fillMonths(answer, '2027-01-10'), answer);
	assert.equal(fillMonths(answer, '2026-12-01'), answer);
	assert.deepEqual(answer, before);
	// 앞뒤가 이미 있는 진행 중인 학기.
	const running = diversityMonths('2026-09-01', '2026-12-20', { '2026-09': 1, '2026-10': 1 });
	assert.equal(fillMonths(running, '2026-10-15'), running);
});

test('fillMonths leaves answers it cannot read as they are', () => {
	assert.equal(fillMonths(null, '2026-11-05'), null);
	assert.equal(fillMonths(undefined, '2026-11-05'), undefined);
	const empty = diversityMonths('2026-09-01', '2026-12-20', {});
	assert.equal(fillMonths(empty, '2026-11-05'), empty);
	const gap = { '2026-09': 1, '2026-11': 1 };
	const week = diversityMonths('2026-09-01', '2026-12-20', gap);
	week.filters.bucket = 'week';
	assert.equal(fillMonths(week, '2026-11-05'), week);
	const noStart = diversityMonths(null, '2026-12-20', gap);
	assert.equal(fillMonths(noStart, '2026-11-05'), noStart);
	const badStart = diversityMonths('2026-13-01', '2026-12-20', gap);
	assert.equal(fillMonths(badStart, '2026-11-05'), badStart);
	const badLabel = diversityMonths('2026-09-01', '2026-12-20', { '2026-09': 1, '2026-13': 1 });
	assert.equal(fillMonths(badLabel, '2027-01-10'), badLabel);
	const unordered = diversityMonths('2026-09-01', '2026-12-20', { '2026-11': 1, '2026-09': 1 });
	assert.equal(fillMonths(unordered, '2027-01-10'), unordered);
	const short = diversityMonths('2026-09-01', '2026-12-20', gap);
	short.timeline.genre_evenness.pop();
	assert.equal(fillMonths(short, '2027-01-10'), short);
	// 20 달에 걸친 응답(상한 12 달).
	const long = diversityMonths('2025-01-01', '2026-08-31', { '2025-01': 1, '2026-08': 1 });
	assert.equal(fillMonths(long, '2026-12-01'), long);
	// 12 달까지는 채운다.
	const year = diversityMonths('2026-01-01', '2026-12-31', { '2026-01': 1, '2026-12': 1 });
	assert.equal(fillMonths(year, '2027-01-10').timeline.labels.length, 12);
});

// 상위 10 의 동점 줄: 백엔드의 순위 응답(values 는 횟수, 내림차순)에서 보인 10 행 뒤의 같은 횟수.
const counts = (values) => ({ values });

test('tieNote is empty when the row after the cut has a smaller count', () => {
	assert.equal(
		tieNote(counts([13, 12, 11, 11, 10, 10, 10, 9, 9, 9, 8, 8]), 10, 100, '작곡가가', '명'),
		''
	);
});

test('tieNote is empty when the list has no more rows than are shown', () => {
	assert.equal(tieNote(counts([5, 4, 4]), 10, 100, '작곡가가', '명'), '');
	assert.equal(tieNote(counts([5, 4, 4, 3, 3, 3, 2, 2, 2, 2]), 10, 100, '작곡가가', '명'), '');
});

test('tieNote is empty without a list', () => {
	assert.equal(tieNote(null, 10, 100, '작곡가가', '명'), '');
	assert.equal(tieNote(undefined, 10, 100, '곡이', '곡'), '');
});

test('tieNote counts the composers the cut leaves out, with their shared rank', () => {
	// 2026-2학기 시드: 8~11번째가 모두 9회, 10 행에서 하나가 빠진다.
	assert.equal(
		tieNote(counts([13, 12, 11, 11, 10, 10, 10, 9, 9, 9, 9, 8]), 10, 100, '작곡가가', '명'),
		'9회로 공동 8위인 작곡가가 1명 더 있습니다'
	);
});

test("tieNote counts two hidden pieces with each card's noun and unit", () => {
	assert.equal(
		tieNote(counts([12, 10, 9, 8, 8, 8, 7, 7, 7, 7, 7, 7, 6]), 10, 100, '곡이', '곡'),
		'7회로 공동 7위인 곡이 2곡 더 있습니다'
	);
	assert.equal(
		tieNote(counts([9, 8, 7, 6, 5, 4, 3, 2, 2, 1, 1, 1]), 10, 100, '오케스트라가', '곳'),
		'1회로 공동 10위인 오케스트라가 2곳 더 있습니다'
	);
});

test('tieNote says 이상 when the tie runs to the end of a list cut at the cap', () => {
	const full = [20, 15, 10, 5, ...Array(96).fill(2)];
	assert.equal(
		tieNote(counts(full), 10, 100, '곡이', '곡'),
		'2회로 공동 5위인 곡이 90곡 이상 더 있습니다'
	);
	// 상한보다 짧은 목록의 끝까지 이어지면 그것이 전부다.
	assert.equal(
		tieNote(counts(full.slice(0, 40)), 10, 100, '곡이', '곡'),
		'2회로 공동 5위인 곡이 30곡 더 있습니다'
	);
});

test('tieNote writes counts of 1,000 or more with a comma', () => {
	const values = [...Array(12).fill(1234)];
	assert.equal(
		tieNote(counts(values), 10, 100, '작곡가가', '명'),
		'1,234회로 공동 1위인 작곡가가 2명 더 있습니다'
	);
});

test('moreRowsText is empty without a list', () => {
	assert.equal(moreRowsText(null, 10, 100, '작곡가', '명'), '');
	assert.equal(moreRowsText(undefined, 10, 100, '곡', '곡'), '');
});

test('moreRowsText is empty when the list has no more rows than the table shows', () => {
	assert.equal(moreRowsText(counts([5, 4, 3, 3, 2, 2, 2, 1, 1, 1]), 10, 100, '작곡가', '명'), '');
	assert.equal(moreRowsText(counts([5, 4, 3]), 10, 100, '작곡가', '명'), '');
});

test("moreRowsText counts a longer list's rows with each card's noun and unit", () => {
	const thirty = Array.from({ length: 30 }, (_, i) => 30 - i);
	assert.equal(moreRowsText(counts(thirty), 10, 100, '작곡가', '명'), '작곡가 30명');
	assert.equal(
		moreRowsText(counts(thirty.slice(0, 12)), 10, 100, '오케스트라', '곳'),
		'오케스트라 12곳'
	);
	assert.equal(moreRowsText(counts(thirty.slice(0, 11)), 10, 100, '독주자', '명'), '독주자 11명');
});

test('moreRowsText says 이상 when the list is cut at the cap', () => {
	const full = Array.from({ length: 100 }, (_, i) => 100 - i);
	assert.equal(moreRowsText(counts(full), 10, 100, '곡', '곡'), '곡 100곡 이상');
	assert.equal(moreRowsText(counts(full.slice(0, 99)), 10, 100, '곡', '곡'), '곡 99곡');
});

test("moreRowsText says a full list's true size when the summary's total is known", () => {
	const full = Array.from({ length: 100 }, (_, i) => 100 - i);
	assert.equal(moreRowsText(counts(full), 10, 100, '곡', '곡', 212), '곡 212곡');
	assert.equal(moreRowsText(counts(full), 10, 100, '작곡가', '명', 1268), '작곡가 1,268명');
	// 목록이 상한에 꼭 맞으면 요약의 수도 100이다.
	assert.equal(moreRowsText(counts(full), 10, 100, '독주자', '명', 100), '독주자 100명');
});

test('moreRowsText keeps 이상 when the total is missing, not a number, or below the list', () => {
	const full = Array.from({ length: 100 }, (_, i) => 100 - i);
	for (const total of [undefined, null, NaN, Infinity, '212', 99]) {
		assert.equal(moreRowsText(counts(full), 10, 100, '곡', '곡', total), '곡 100곡 이상');
	}
});

test('moreRowsText counts a list shorter than the cap by its rows, whatever the total', () => {
	const thirty = Array.from({ length: 30 }, (_, i) => 30 - i);
	assert.equal(moreRowsText(counts(thirty), 10, 100, '작곡가', '명', 30), '작곡가 30명');
	assert.equal(moreRowsText(counts(thirty.slice(0, 10)), 10, 100, '작곡가', '명', 30), '');
});

test('tieNote counts every row past the cap when a 1회 tie reaches it and the total is known', () => {
	const full = [5, 4, 3, ...Array(97).fill(1)];
	assert.equal(
		tieNote(counts(full), 10, 100, '곡이', '곡', 212),
		'1회로 공동 4위인 곡이 202곡 더 있습니다'
	);
	assert.equal(
		tieNote(counts(full), 10, 100, '작곡가가', '명', 1268),
		'1회로 공동 4위인 작곡가가 1,258명 더 있습니다'
	);
	// 요약이 없거나 수가 아니거나 목록보다 작으면 지금의 말.
	for (const total of [undefined, null, NaN, 99]) {
		assert.equal(
			tieNote(counts(full), 10, 100, '곡이', '곡', total),
			'1회로 공동 4위인 곡이 90곡 이상 더 있습니다'
		);
	}
});

test('tieNote keeps 이상 for a tie of 2회 or more that reaches the cap, even with a total', () => {
	const full = [20, 15, 10, 5, ...Array(96).fill(2)];
	assert.equal(
		tieNote(counts(full), 10, 100, '곡이', '곡', 212),
		'2회로 공동 5위인 곡이 90곡 이상 더 있습니다'
	);
});

test('tieNote ignores the total when the tie ends before the cap or the end of the list', () => {
	// 동점이 상한보다 짧은 목록의 끝까지: 그것이 전부다.
	const short = [5, 4, 3, ...Array(37).fill(1)];
	assert.equal(
		tieNote(counts(short), 10, 100, '곡이', '곡', 40),
		'1회로 공동 4위인 곡이 30곡 더 있습니다'
	);
	// 동점이 목록 중간에서 끝난다(꽉 찬 목록).
	const full = [...Array(12).fill(3), ...Array(88).fill(1)];
	assert.equal(
		tieNote(counts(full), 10, 100, '곡이', '곡', 212),
		'3회로 공동 1위인 곡이 2곡 더 있습니다'
	);
});

// 차트의 목록은 values 와 items 를 함께 싣는다(topOf 가 자르는 봉투).
const envelope = (values) => ({ values, items: values.map((_, i) => ({ id: i + 1 })) });

test('chartTieNote says the cut tie under a ranking chart and points to 표로 보기', () => {
	// 작곡가 차트는 12개: 12번째와 13~15번째가 4회
	const composers = [30, 25, 20, 15, 12, 10, 9, 8, 7, 6, 5, 4, 4, 4, 4, 3, 2, 1];
	assert.equal(
		chartTieNote(envelope(composers), 12, 100, '작곡가가', '명'),
		'4회로 공동 12위인 작곡가가 3명 더 있습니다 · 표로 보기에 모두 있습니다'
	);
	// 곡 차트는 10개: 10개가 일곱 곡이 같은 2회(공동 6위) 안에서 끝난다
	const works = [5, 4, 4, 3, 3, 2, 2, 2, 2, 2, 2, 2, 1, 1];
	assert.equal(
		chartTieNote(envelope(works), 10, 100, '곡이', '곡'),
		'2회로 공동 6위인 곡이 2곡 더 있습니다 · 표로 보기에 모두 있습니다'
	);
});

test('chartTieNote is empty when the chart cuts no tie or draws every row', () => {
	const orchestras = [5, 4, 3, 3, 2, 2, 2, 2, 2, 2, 1];
	assert.equal(chartTieNote(envelope(orchestras), 10, 100, '오케스트라가', '곳'), '');
	assert.equal(chartTieNote(envelope([6, 5, 4, 3, 2, 1]), 10, 100, '지휘자가', '명'), '');
	assert.equal(chartTieNote(envelope([3, 3, 3]), 12, 100, '독주자가', '명'), '');
});

test('chartTieNote leaves out 표로 보기 when the tie runs to the end of a full answer', () => {
	const full = [20, 15, 10, 5, ...Array(96).fill(2)];
	assert.equal(
		chartTieNote(envelope(full), 10, 100, '곡이', '곡'),
		'2회로 공동 5위인 곡이 90곡 이상 더 있습니다'
	);
	// 꽉 찬 목록이라도 동점이 목록 안에서 끝나면 잘린 행이 표에 모두 있다.
	const ended = [20, 15, 10, 5, 2, 2, 2, 2, 2, 2, 2, 2, ...Array(88).fill(1)];
	assert.equal(
		chartTieNote(envelope(ended), 10, 100, '곡이', '곡'),
		'2회로 공동 5위인 곡이 2곡 더 있습니다 · 표로 보기에 모두 있습니다'
	);
});

// 독주자 131명 중 다섯이 2회, 나머지가 1회: 목록은 100행에서 잘리고 차트는 12개.
const soloists131 = [...Array(5).fill(2), ...Array(95).fill(1)];

test('chartTieNote says the exact count of a 1회 tie to the cap when the total is known', () => {
	assert.equal(
		chartTieNote(envelope(soloists131), 12, 100, '독주자가', '명', 131),
		'1회로 공동 6위인 독주자가 119명 더 있습니다'
	);
});

test('chartTieNote keeps 이상 without a usable total', () => {
	const today = '1회로 공동 6위인 독주자가 88명 이상 더 있습니다';
	assert.equal(chartTieNote(envelope(soloists131), 12, 100, '독주자가', '명'), today);
	assert.equal(chartTieNote(envelope(soloists131), 12, 100, '독주자가', '명', null), today);
	assert.equal(chartTieNote(envelope(soloists131), 12, 100, '독주자가', '명', undefined), today);
	// 목록의 행 수보다 작은 total 은 쓰지 않는다.
	assert.equal(chartTieNote(envelope(soloists131), 12, 100, '독주자가', '명', 99), today);
});

test('chartTieNote keeps 이상 for a 2회 tie to the cap, even with a total', () => {
	const full = [20, 15, 10, 5, ...Array(96).fill(2)];
	assert.equal(
		chartTieNote(envelope(full), 10, 100, '곡이', '곡', 212),
		'2회로 공동 5위인 곡이 90곡 이상 더 있습니다'
	);
});

test('chartTieNote ignores the total when the tie ends inside the list', () => {
	const ended = [20, 15, 10, 5, 2, 2, 2, 2, 2, 2, 2, 2, ...Array(88).fill(1)];
	assert.equal(
		chartTieNote(envelope(ended), 10, 100, '곡이', '곡', 212),
		'2회로 공동 5위인 곡이 2곡 더 있습니다 · 표로 보기에 모두 있습니다'
	);
	const short = [5, 4, 4, 3, 3, 2, 2, 2, 2, 2, 2, 2, 1, 1];
	assert.equal(
		chartTieNote(envelope(short), 10, 100, '곡이', '곡', 14),
		'2회로 공동 6위인 곡이 2곡 더 있습니다 · 표로 보기에 모두 있습니다'
	);
});

test('chartTieNote is empty without a list', () => {
	assert.equal(chartTieNote(null, 12, 100, '작곡가가', '명'), '');
	assert.equal(chartTieNote(undefined, 10, 100, '곡이', '곡'), '');
});

test('reportEmptyText: 시작 전 학기와 전체 보기는 단추 없이 오늘의 말', () => {
	for (const userId of [null, 7]) {
		assert.deepEqual(reportEmptyText({ upcoming: true, userId }, 342), {
			text: '아직 시작하지 않은 학기입니다.',
			widenMember: false,
			widenMentees: false
		});
	}
	for (const clubCount of [342, 0, null, undefined]) {
		assert.deepEqual(reportEmptyText({ upcoming: false, userId: null }, clubCount), {
			text: '이 학기에는 선곡이 없습니다.',
			widenMember: false,
			widenMentees: false
		});
	}
});

test('reportEmptyText: 개인에서 클럽의 선곡 수를 알면 말에 넣고 전체 결산 보기를 보인다', () => {
	assert.deepEqual(reportEmptyText({ upcoming: false, userId: 7 }, 342), {
		text: '이 학기에 이 지기가 튼 곡이 없습니다 · 클럽 전체 342곡',
		widenMember: true,
		widenMentees: false
	});
	assert.deepEqual(reportEmptyText({ upcoming: false, userId: '7', includeMentees: true }, 342), {
		text: '이 학기에 이 지기가 지기·견습으로 튼 곡이 없습니다 · 클럽 전체 342곡',
		widenMember: true,
		widenMentees: false
	});
	assert.equal(
		reportEmptyText({ upcoming: false, userId: 7 }, 1234).text,
		'이 학기에 이 지기가 튼 곡이 없습니다 · 클럽 전체 1,234곡'
	);
});

test('reportEmptyText: 클럽도 0 이면 단추가 없고, 수를 모르면 수 없이 단추를 보인다', () => {
	assert.deepEqual(reportEmptyText({ upcoming: false, userId: 7 }, 0), {
		text: '이 학기에 이 지기가 튼 곡이 없습니다.',
		widenMember: false,
		widenMentees: false
	});
	for (const clubCount of [null, undefined]) {
		assert.deepEqual(reportEmptyText({ upcoming: false, userId: 7 }, clubCount), {
			text: '이 학기에 이 지기가 튼 곡이 없습니다.',
			widenMember: true,
			widenMentees: false
		});
	}
});

test('reportEmptyText: 견습으로 튼 곡이 있으면 그 수를 넣고 견습 포함해 보기를 보인다', () => {
	assert.deepEqual(reportEmptyText({ upcoming: false, userId: 4 }, 2887, 177), {
		text: '이 학기에 이 지기가 튼 곡이 없습니다 · 견습으로 177곡 · 클럽 전체 2,887곡',
		widenMember: true,
		widenMentees: true
	});
	for (const clubCount of [null, undefined]) {
		assert.deepEqual(reportEmptyText({ upcoming: false, userId: '4' }, clubCount, 1234), {
			text: '이 학기에 이 지기가 튼 곡이 없습니다 · 견습으로 1,234곡.',
			widenMember: true,
			widenMentees: true
		});
	}
});

test('reportEmptyText: 견습 수가 0 이거나 모르거나 견습 포함이면 오늘의 말', () => {
	for (const menteeCount of [0, null, undefined]) {
		assert.deepEqual(reportEmptyText({ upcoming: false, userId: 4 }, 2887, menteeCount), {
			text: '이 학기에 이 지기가 튼 곡이 없습니다 · 클럽 전체 2,887곡',
			widenMember: true,
			widenMentees: false
		});
		assert.deepEqual(reportEmptyText({ upcoming: false, userId: 4 }, null, menteeCount), {
			text: '이 학기에 이 지기가 튼 곡이 없습니다.',
			widenMember: true,
			widenMentees: false
		});
	}
	assert.deepEqual(
		reportEmptyText({ upcoming: false, userId: 4, includeMentees: true }, 2887, 177),
		{
			text: '이 학기에 이 지기가 지기·견습으로 튼 곡이 없습니다 · 클럽 전체 2,887곡',
			widenMember: true,
			widenMentees: false
		}
	);
});

test('reportEmptyText: 신청곡만이면 신청곡이 없다고 하고 신청곡 포함해 보기를 먼저 보인다', () => {
	for (const clubCount of [342, 0, null]) {
		assert.deepEqual(
			reportEmptyText({ upcoming: false, userId: null, requested: 'true' }, clubCount),
			{
				text: '이 학기에는 신청곡이 없습니다.',
				widenMember: false,
				widenMentees: false,
				widenRequested: true
			}
		);
	}
	assert.deepEqual(reportEmptyText({ upcoming: false, userId: 7, requested: 'true' }, 12, 3), {
		text: '이 학기에 이 지기가 튼 신청곡이 없습니다 · 견습으로 3곡 · 클럽 전체 12곡',
		widenMember: true,
		widenMentees: true,
		widenRequested: true
	});
	assert.deepEqual(
		reportEmptyText({ upcoming: false, userId: 7, includeMentees: true, requested: 'true' }, 0),
		{
			text: '이 학기에 이 지기가 지기·견습으로 튼 신청곡이 없습니다.',
			widenMember: false,
			widenMentees: false,
			widenRequested: true
		}
	);
});

test('reportEmptyText: 신청곡 제외면 신청곡 말고는 선곡이 없다고 한다', () => {
	assert.deepEqual(reportEmptyText({ upcoming: false, userId: null, requested: 'false' }, 342), {
		text: '이 학기에는 신청곡 말고는 선곡이 없습니다.',
		widenMember: false,
		widenMentees: false,
		widenRequested: true
	});
	assert.deepEqual(
		reportEmptyText({ upcoming: false, userId: '7', requested: 'false' }, 2887, 177),
		{
			text: '이 학기에 이 지기가 신청곡 말고는 튼 곡이 없습니다 · 견습으로 177곡 · 클럽 전체 2,887곡',
			widenMember: true,
			widenMentees: true,
			widenRequested: true
		}
	);
	assert.deepEqual(
		reportEmptyText({ upcoming: false, userId: 7, includeMentees: true, requested: 'false' }, null),
		{
			text: '이 학기에 이 지기가 지기·견습으로 신청곡 말고는 튼 곡이 없습니다.',
			widenMember: true,
			widenMentees: false,
			widenRequested: true
		}
	);
});

test('reportEmptyText: 시작 전 학기는 신청곡 필터가 있어도 단추 없이 오늘의 말', () => {
	for (const requested of ['true', 'false']) {
		for (const userId of [null, 7]) {
			assert.deepEqual(reportEmptyText({ upcoming: true, userId, requested }, 342, 5), {
				text: '아직 시작하지 않은 학기입니다.',
				widenMember: false,
				widenMentees: false,
				widenRequested: false
			});
		}
	}
});

test('reportEmptyText: 신청곡 포함(그 밖의 값도)이면 widenRequested 없이 오늘의 말 그대로', () => {
	for (const requested of ['', undefined, 'TRUE', '1']) {
		assert.deepEqual(reportEmptyText({ upcoming: false, userId: null, requested }, 342), {
			text: '이 학기에는 선곡이 없습니다.',
			widenMember: false,
			widenMentees: false
		});
		assert.deepEqual(reportEmptyText({ upcoming: false, userId: 4, requested }, 2887, 177), {
			text: '이 학기에 이 지기가 튼 곡이 없습니다 · 견습으로 177곡 · 클럽 전체 2,887곡',
			widenMember: true,
			widenMentees: true
		});
		assert.deepEqual(reportEmptyText({ upcoming: true, userId: 4, requested }, 2887), {
			text: '아직 시작하지 않은 학기입니다.',
			widenMember: false,
			widenMentees: false
		});
		assert.ok(!('widenRequested' in reportEmptyText({ upcoming: false, userId: 4, requested }, 0)));
	}
});

test('reportEmptyText: 시대로 좁히면 그 시대의 선곡이 없다고 하고 모든 시대에서 보기를 보인다', () => {
	for (const clubCount of [342, 0, null]) {
		assert.deepEqual(reportEmptyText({ upcoming: false, userId: null, era: '바로크' }, clubCount), {
			text: '이 학기에는 바로크 선곡이 없습니다.',
			widenMember: false,
			widenMentees: false,
			widenEra: true
		});
	}
	// 시대 미상은 페이지가 '시대 미상'이라는 이름으로 건넨다.
	assert.equal(
		reportEmptyText({ upcoming: false, userId: null, era: '시대 미상' }, 342).text,
		'이 학기에는 시대 미상 선곡이 없습니다.'
	);
	assert.deepEqual(reportEmptyText({ upcoming: false, userId: 7, era: '바로크' }, 12, 3), {
		text: '이 학기에 이 지기가 튼 바로크 곡이 없습니다 · 견습으로 3곡 · 클럽 전체 12곡',
		widenMember: true,
		widenMentees: true,
		widenEra: true
	});
	assert.deepEqual(reportEmptyText({ upcoming: false, userId: '7', era: '바로크' }, 0), {
		text: '이 학기에 이 지기가 튼 바로크 곡이 없습니다.',
		widenMember: false,
		widenMentees: false,
		widenEra: true
	});
	assert.deepEqual(
		reportEmptyText({ upcoming: false, userId: 7, includeMentees: true, era: '낭만' }, null, 5),
		{
			text: '이 학기에 이 지기가 지기·견습으로 튼 낭만 곡이 없습니다.',
			widenMember: true,
			widenMentees: false,
			widenEra: true
		}
	);
});

test('reportEmptyText: 시대와 신청곡 필터를 함께 말하고 두 단추를 모두 보인다', () => {
	assert.deepEqual(
		reportEmptyText({ upcoming: false, userId: null, era: '바로크', requested: 'true' }, 342),
		{
			text: '이 학기에는 바로크 신청곡이 없습니다.',
			widenMember: false,
			widenMentees: false,
			widenEra: true,
			widenRequested: true
		}
	);
	assert.equal(
		reportEmptyText({ upcoming: false, userId: null, era: '바로크', requested: 'false' }, 342).text,
		'이 학기에는 신청곡 말고는 바로크 선곡이 없습니다.'
	);
	assert.deepEqual(
		reportEmptyText({ upcoming: false, userId: 7, era: '고전', requested: 'true' }, 12, 3),
		{
			text: '이 학기에 이 지기가 튼 고전 신청곡이 없습니다 · 견습으로 3곡 · 클럽 전체 12곡',
			widenMember: true,
			widenMentees: true,
			widenEra: true,
			widenRequested: true
		}
	);
	assert.equal(
		reportEmptyText(
			{ upcoming: false, userId: 7, includeMentees: true, era: '근현대', requested: 'false' },
			0
		).text,
		'이 학기에 이 지기가 지기·견습으로 신청곡 말고는 튼 근현대 곡이 없습니다.'
	);
});

test('reportEmptyText: 시작 전 학기는 시대가 있어도 단추 없이 오늘의 말', () => {
	for (const userId of [null, 7]) {
		assert.deepEqual(reportEmptyText({ upcoming: true, userId, era: '바로크' }, 342, 5), {
			text: '아직 시작하지 않은 학기입니다.',
			widenMember: false,
			widenMentees: false,
			widenEra: false
		});
		assert.deepEqual(
			reportEmptyText({ upcoming: true, userId, era: '바로크', requested: 'true' }, 342),
			{
				text: '아직 시작하지 않은 학기입니다.',
				widenMember: false,
				widenMentees: false,
				widenEra: false,
				widenRequested: false
			}
		);
	}
});

test("reportEmptyText: 모든 시대(era 없음, '')면 widenEra 없이 오늘의 말 그대로", () => {
	for (const era of ['', undefined]) {
		assert.deepEqual(reportEmptyText({ upcoming: false, userId: null, era }, 342), {
			text: '이 학기에는 선곡이 없습니다.',
			widenMember: false,
			widenMentees: false
		});
		assert.deepEqual(reportEmptyText({ upcoming: false, userId: 4, era }, 2887, 177), {
			text: '이 학기에 이 지기가 튼 곡이 없습니다 · 견습으로 177곡 · 클럽 전체 2,887곡',
			widenMember: true,
			widenMentees: true
		});
		assert.deepEqual(reportEmptyText({ upcoming: false, userId: 4, era, requested: 'true' }, 0), {
			text: '이 학기에 이 지기가 튼 신청곡이 없습니다.',
			widenMember: false,
			widenMentees: false,
			widenRequested: true
		});
		assert.ok(!('widenEra' in reportEmptyText({ upcoming: true, userId: null, era }, 0)));
	}
});

test('reportEmptyText: 전체 보기와 시작 전 학기는 견습 수가 있어도 오늘의 말', () => {
	assert.deepEqual(reportEmptyText({ upcoming: false, userId: null }, 2887, 177), {
		text: '이 학기에는 선곡이 없습니다.',
		widenMember: false,
		widenMentees: false
	});
	assert.deepEqual(reportEmptyText({ upcoming: true, userId: 4 }, 2887, 177), {
		text: '아직 시작하지 않은 학기입니다.',
		widenMember: false,
		widenMentees: false
	});
});

test('reportEmptyText: 시대로 좁힌 전체 보기는 모든 시대의 수를 말하고, 0 이면 모든 시대에서 보기를 숨긴다', () => {
	assert.deepEqual(
		reportEmptyText({ upcoming: false, userId: null, era: '중세' }, null, null, 341),
		{
			text: '이 학기에는 중세 선곡이 없습니다 · 모든 시대 341곡',
			widenMember: false,
			widenMentees: false,
			widenEra: true
		}
	);
	assert.equal(
		reportEmptyText({ upcoming: false, userId: null, era: '바로크' }, 342, undefined, 1234).text,
		'이 학기에는 바로크 선곡이 없습니다 · 모든 시대 1,234곡'
	);
	assert.deepEqual(reportEmptyText({ upcoming: false, userId: null, era: '중세' }, 342, null, 0), {
		text: '이 학기에는 중세 선곡이 없습니다.',
		widenMember: false,
		widenMentees: false,
		widenEra: false
	});
	// 모르면(불러오는 중, 실패) 오늘의 말과 단추 그대로.
	for (const eraWideCount of [null, undefined]) {
		assert.deepEqual(
			reportEmptyText({ upcoming: false, userId: null, era: '중세' }, 342, null, eraWideCount),
			reportEmptyText({ upcoming: false, userId: null, era: '중세' }, 342)
		);
	}
});

test('reportEmptyText: 신청곡으로 좁힌 전체 보기는 신청곡 포함의 수를 말하고, 0 이면 그 단추를 숨긴다', () => {
	assert.deepEqual(
		reportEmptyText({ upcoming: false, userId: null, requested: 'true' }, null, null, null, 7),
		{
			text: '이 학기에는 신청곡이 없습니다 · 신청곡 포함 7곡',
			widenMember: false,
			widenMentees: false,
			widenRequested: true
		}
	);
	assert.equal(
		reportEmptyText(
			{ upcoming: false, userId: null, requested: 'false', era: '고전' },
			null,
			null,
			undefined,
			2887
		).text,
		'이 학기에는 신청곡 말고는 고전 선곡이 없습니다 · 신청곡 포함 2,887곡'
	);
	for (const requested of ['true', 'false']) {
		assert.deepEqual(
			reportEmptyText({ upcoming: false, userId: null, requested }, 342, null, null, 0),
			{
				text:
					requested === 'true'
						? '이 학기에는 신청곡이 없습니다.'
						: '이 학기에는 신청곡 말고는 선곡이 없습니다.',
				widenMember: false,
				widenMentees: false,
				widenRequested: false
			}
		);
		for (const requestedWideCount of [null, undefined]) {
			assert.deepEqual(
				reportEmptyText({ upcoming: false, userId: 7, requested }, 12, 3, null, requestedWideCount),
				reportEmptyText({ upcoming: false, userId: 7, requested }, 12, 3)
			);
		}
	}
});

test('reportEmptyText: 두 수는 단추의 차례로, 견습·클럽의 수보다 먼저 온다', () => {
	assert.deepEqual(
		reportEmptyText({ upcoming: false, userId: 7, era: '중세', requested: 'true' }, 90, 3, 41, 7),
		{
			text: '이 학기에 이 지기가 튼 중세 신청곡이 없습니다 · 모든 시대 41곡 · 신청곡 포함 7곡 · 견습으로 3곡 · 클럽 전체 90곡',
			widenMember: true,
			widenMentees: true,
			widenEra: true,
			widenRequested: true
		}
	);
	// 모든 시대도 비면 그 수와 단추만 빠진다(신청곡 포함은 남는다).
	assert.deepEqual(
		reportEmptyText({ upcoming: false, userId: '7', era: '중세', requested: 'true' }, 90, 0, 0, 7),
		{
			text: '이 학기에 이 지기가 튼 중세 신청곡이 없습니다 · 신청곡 포함 7곡 · 클럽 전체 90곡',
			widenMember: true,
			widenMentees: false,
			widenEra: false,
			widenRequested: true
		}
	);
	// 클럽의 수가 없어도(0, 모름) 넣은 수 뒤에는 '.'이 없다.
	for (const clubCount of [0, null]) {
		assert.deepEqual(
			reportEmptyText(
				{ upcoming: false, userId: 3, era: '바로크', requested: 'false' },
				clubCount,
				null,
				5,
				0
			),
			{
				text: '이 학기에 이 지기가 신청곡 말고는 튼 바로크 곡이 없습니다 · 모든 시대 5곡',
				widenMember: clubCount !== 0,
				widenMentees: false,
				widenEra: true,
				widenRequested: false
			}
		);
	}
	assert.deepEqual(
		reportEmptyText(
			{ upcoming: false, userId: null, era: '중세', requested: 'true' },
			null,
			null,
			5,
			0
		),
		{
			text: '이 학기에는 중세 신청곡이 없습니다 · 모든 시대 5곡',
			widenMember: false,
			widenMentees: false,
			widenEra: true,
			widenRequested: false
		}
	);
});

test('reportEmptyText: 시작 전 학기와 필터가 없는 결산은 두 수를 쓰지 않는다', () => {
	for (const userId of [null, 7]) {
		assert.deepEqual(
			reportEmptyText({ upcoming: true, userId, era: '중세', requested: 'false' }, 90, 3, 41, 7),
			{
				text: '아직 시작하지 않은 학기입니다.',
				widenMember: false,
				widenMentees: false,
				widenEra: false,
				widenRequested: false
			}
		);
	}
	assert.deepEqual(
		reportEmptyText({ upcoming: false, userId: null }, 342, null, 41, 7),
		reportEmptyText({ upcoming: false, userId: null }, 342)
	);
	assert.deepEqual(
		reportEmptyText({ upcoming: false, userId: 4, requested: '' }, 2887, 177, 41, 7),
		reportEmptyText({ upcoming: false, userId: 4 }, 2887, 177)
	);
});

test('reportEmptyText: 요일 하나로 좁힌 결산은 시대보다 앞에 그 요일을 말한다', () => {
	assert.deepEqual(reportEmptyText({ upcoming: false, userId: null, weekday: '토요일' }, null), {
		text: '이 학기에는 토요일 선곡이 없습니다.',
		widenMember: false,
		widenMentees: false
	});
	assert.deepEqual(
		reportEmptyText(
			{ upcoming: false, userId: null, weekday: '토요일', era: '바로크' },
			null,
			null,
			5
		),
		{
			text: '이 학기에는 토요일 바로크 선곡이 없습니다 · 모든 시대 5곡',
			widenMember: false,
			widenMentees: false,
			widenEra: true
		}
	);
	assert.equal(
		reportEmptyText({ upcoming: false, userId: null, weekday: '일요일', requested: 'true' }, null)
			.text,
		'이 학기에는 일요일 신청곡이 없습니다.'
	);
	assert.equal(
		reportEmptyText({ upcoming: false, userId: null, weekday: '일요일', requested: 'false' }, null)
			.text,
		'이 학기에는 신청곡 말고는 일요일 선곡이 없습니다.'
	);
	// 개인: 견습 포함이 꺼졌으면 견습의 수와 단추, 켰으면 '지기·견습으로'.
	assert.deepEqual(reportEmptyText({ upcoming: false, userId: 7, weekday: '토요일' }, 24, 3), {
		text: '이 학기에 이 지기가 튼 토요일 곡이 없습니다 · 견습으로 3곡 · 클럽 전체 24곡',
		widenMember: true,
		widenMentees: true
	});
	assert.equal(
		reportEmptyText(
			{ upcoming: false, userId: 7, includeMentees: true, weekday: '토요일', era: '바로크' },
			null
		).text,
		'이 학기에 이 지기가 지기·견습으로 튼 토요일 바로크 곡이 없습니다.'
	);
	// 시작 전 학기는 요일과 상관없이 같은 말이다.
	for (const userId of [null, 7]) {
		assert.deepEqual(
			reportEmptyText({ upcoming: true, userId, weekday: '토요일' }, 90, 3),
			reportEmptyText({ upcoming: true, userId }, 90, 3)
		);
	}
});

test('reportEmptyText: 요일이 없으면 말이 그대로이고, 단추는 요일과 상관없다', () => {
	const views = [
		{ upcoming: false, userId: null },
		{ upcoming: false, userId: null, era: '중세', requested: 'true' },
		{ upcoming: false, userId: 7, era: '바로크', requested: 'false' },
		{ upcoming: false, userId: '7', includeMentees: true },
		{ upcoming: true, userId: 7, era: '중세' }
	];
	for (const view of views) {
		for (const counts of [
			[90, 3, 41, 7],
			[0, 0, 0, 0],
			[null, null, null, null]
		]) {
			const plain = reportEmptyText(view, ...counts);
			assert.deepEqual(reportEmptyText({ ...view, weekday: '' }, ...counts), plain);
			const { text, ...flags } = reportEmptyText({ ...view, weekday: '수요일' }, ...counts);
			const { text: plainText, ...plainFlags } = plain;
			assert.deepEqual(flags, plainFlags);
			assert.equal(text.includes('수요일'), !view.upcoming);
			assert.equal(text.replace('수요일 ', ''), plainText);
		}
	}
});

test('reportEmptyText: 타임 하나로 좁힌 결산은 요일 뒤, 시대 앞에 그 타임을 말한다', () => {
	assert.deepEqual(reportEmptyText({ upcoming: false, userId: null, slot: '3타임' }, null), {
		text: '이 학기에는 3타임 선곡이 없습니다.',
		widenMember: false,
		widenMentees: false
	});
	assert.equal(
		reportEmptyText({ upcoming: false, userId: null, weekday: '토요일', slot: '3타임' }, null).text,
		'이 학기에는 토요일 3타임 선곡이 없습니다.'
	);
	assert.deepEqual(
		reportEmptyText(
			{ upcoming: false, userId: null, weekday: '토요일', slot: '3타임', era: '바로크' },
			null,
			null,
			5
		),
		{
			text: '이 학기에는 토요일 3타임 바로크 선곡이 없습니다 · 모든 시대 5곡',
			widenMember: false,
			widenMentees: false,
			widenEra: true
		}
	);
	assert.equal(
		reportEmptyText({ upcoming: false, userId: null, slot: '2타임', requested: 'true' }, null).text,
		'이 학기에는 2타임 신청곡이 없습니다.'
	);
	assert.equal(
		reportEmptyText({ upcoming: false, userId: null, slot: '2타임', requested: 'false' }, null)
			.text,
		'이 학기에는 신청곡 말고는 2타임 선곡이 없습니다.'
	);
	// 개인: 견습 포함이 꺼졌으면 견습의 수와 단추, 켰으면 '지기·견습으로'.
	assert.deepEqual(reportEmptyText({ upcoming: false, userId: 7, slot: '3타임' }, 24, 3), {
		text: '이 학기에 이 지기가 튼 3타임 곡이 없습니다 · 견습으로 3곡 · 클럽 전체 24곡',
		widenMember: true,
		widenMentees: true
	});
	assert.equal(
		reportEmptyText(
			{ upcoming: false, userId: 7, includeMentees: true, weekday: '토요일', slot: '3타임' },
			null
		).text,
		'이 학기에 이 지기가 지기·견습으로 튼 토요일 3타임 곡이 없습니다.'
	);
	// 시작 전 학기는 타임과 상관없이 같은 말이다.
	for (const userId of [null, 7]) {
		assert.deepEqual(
			reportEmptyText({ upcoming: true, userId, slot: '3타임' }, 90, 3),
			reportEmptyText({ upcoming: true, userId }, 90, 3)
		);
	}
});

test('reportEmptyText: 타임이 없으면 말이 그대로이고, 단추는 타임과 상관없다', () => {
	const views = [
		{ upcoming: false, userId: null },
		{ upcoming: false, userId: null, era: '중세', requested: 'true' },
		{ upcoming: false, userId: 7, era: '바로크', requested: 'false', weekday: '토요일' },
		{ upcoming: false, userId: '7', includeMentees: true },
		{ upcoming: true, userId: 7, era: '중세' }
	];
	for (const view of views) {
		for (const counts of [
			[90, 3, 41, 7],
			[0, 0, 0, 0],
			[null, null, null, null]
		]) {
			const plain = reportEmptyText(view, ...counts);
			assert.deepEqual(reportEmptyText({ ...view, slot: '' }, ...counts), plain);
			const { text, ...flags } = reportEmptyText({ ...view, slot: '4타임' }, ...counts);
			const { text: plainText, ...plainFlags } = plain;
			assert.deepEqual(flags, plainFlags);
			assert.equal(text.includes('4타임'), !view.upcoming);
			assert.equal(text.replace('4타임 ', ''), plainText);
		}
	}
});

// 학기 결산의 타임별 선곡(report/+page.svelte): 이 학기 쪽만 학기의 마지막 타임까지 채우고, mixTable 의 표 끝에
// 시각 열을 더한다. 지난 학기에만 있는, 이 학기의 타임 수를 넘는 타임은 '—'.
test('학기 결산 타임별 선곡: every 타임 of the 학기 and a 시각 column after mixTable', () => {
	const answer = (items) => ({
		total_plays: items.reduce((sum, [, count]) => sum + count, 0),
		items: items.map(([id, count]) => ({ id, name: `${id}타임`, count, sessions: 1 }))
	});
	const pair = schedulePair(
		{
			current: answer([
				[1, 3],
				[3, 2]
			]),
			previous: answer([
				[1, 1],
				[5, 1]
			])
		},
		'slot'
	);
	assert.deepEqual(pair.current.labels, ['1타임', '2타임', '3타임']);
	const hours = slotHours({
		start_time: '09:30',
		end_time: '17:40',
		total_time: 4,
		rest_time: 10
	});
	const padded = withSlotHours(pair.current, hours);
	assert.equal(padded.total_plays, 5);
	const table = slotHoursTable(mixTable(padded, pair.previous, '타임'), padded, hours);
	assert.deepEqual(
		table.columns.map((column) => column.name),
		['타임', '횟수', '비율', '지난 학기', '변화', '시각']
	);
	assert.deepEqual(table.rows, [
		['1타임', '3', '60.0%', '50.0%', '+10.0%p', '09:30~11:25'],
		['2타임', '0', '0.0%', '0.0%', '0.0%p', '11:35~13:30'],
		['3타임', '2', '40.0%', '0.0%', '+40.0%p', '13:40~15:35'],
		['4타임', '0', '0.0%', '0.0%', '0.0%p', '15:45~17:40'],
		['5타임', '0', '0.0%', '50.0%', '-50.0%p', '—']
	]);
	// 시각을 읽을 수 없으면(학기가 없다) 보기도 표도 오늘과 같다.
	const none = slotHours(null);
	assert.equal(none, null);
	assert.equal(withSlotHours(pair.current, none), pair.current);
	const plain = mixTable(pair.current, pair.previous, '타임');
	assert.equal(slotHoursTable(plain, pair.current, none), plain);
});
