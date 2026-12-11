import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	semesterOf,
	spansSemesters,
	chooseTimelineBucket,
	timelineBucketName,
	timelineView,
	readDiversityBucket,
	writeDiversityBucket,
	bucketRange,
	bucketTipName,
	clipRange,
	semesterIdOf,
	semesterRangeOf,
	semesterBefore,
	sameSpanBefore,
	padRunning
} from '../../src/lib/statBucket.js';

const TODAY = '2026-10-26';

test('semesterOf follows the backend: 3–8월 = 1학기, 9–2월 = 2학기', () => {
	assert.equal(semesterOf('2026-03-01'), '2026-1');
	assert.equal(semesterOf('2026-08-31'), '2026-1');
	assert.equal(semesterOf('2026-09-01'), '2026-2');
	assert.equal(semesterOf('2026-12-31'), '2026-2');
});

test('January and February belong to the previous year’s 2학기', () => {
	assert.equal(semesterOf('2027-01-15'), '2026-2');
	assert.equal(semesterOf('2028-02-29'), '2027-2');
	assert.equal(semesterOf('2026-02-28'), '2025-2');
});

test('a range inside one 학기 does not span', () => {
	assert.equal(spansSemesters({ start: '2026-09-01', end: '2027-02-28' }, TODAY), false);
	assert.equal(spansSemesters({ start: '2026-03-01', end: '2026-03-01' }, TODAY), false);
});

test('a range across a 학기 boundary spans, however short', () => {
	assert.equal(spansSemesters({ start: '2026-08-31', end: '2026-09-01' }, TODAY), true);
	assert.equal(spansSemesters({ start: '2026-02-28', end: '2026-03-01' }, TODAY), true);
	assert.equal(spansSemesters({ start: '2025-03-01', end: '2026-10-01' }, TODAY), true);
});

test('an open start spans; an open end runs to today', () => {
	assert.equal(spansSemesters({ start: '', end: '2026-10-01' }, TODAY), true);
	assert.equal(spansSemesters({ end: '2026-10-01' }, TODAY), true);
	assert.equal(spansSemesters({ start: '2026-09-10', end: '' }, TODAY), false);
	assert.equal(spansSemesters({ start: '2026-08-10' }, TODAY), true);
});

test('전체 기간 takes 학기 buckets, whatever the toggle shows', () => {
	assert.equal(chooseTimelineBucket({ period: 'all' }, 'month', TODAY), 'semester');
	assert.equal(chooseTimelineBucket({ period: 'all' }, 'week', TODAY), 'semester');
});

test('one 학기 takes the bucket the toggle does not show', () => {
	assert.equal(chooseTimelineBucket({ period: '3' }, 'month', TODAY), 'week');
	assert.equal(chooseTimelineBucket({ period: '3' }, 'week', TODAY), 'month');
	const current = { period: 'current', start: '2026-09-01', end: TODAY };
	assert.equal(chooseTimelineBucket(current, 'month', TODAY), 'week');
	assert.equal(chooseTimelineBucket(current, 'week', TODAY), 'month');
});

test('직접 지정 depends on its range', () => {
	const short = { period: 'custom', start: '2026-09-01', end: '2026-10-20' };
	assert.equal(chooseTimelineBucket(short, 'month', TODAY), 'week');
	assert.equal(chooseTimelineBucket(short, 'week', TODAY), 'month');
	const long = { period: 'custom', start: '2025-03-01', end: '2026-10-01' };
	assert.equal(chooseTimelineBucket(long, 'month', TODAY), 'semester');
	assert.equal(chooseTimelineBucket(long, 'week', TODAY), 'semester');
	const openStart = { period: 'custom', start: '', end: '2026-01-01' };
	assert.equal(chooseTimelineBucket(openStart, 'month', TODAY), 'semester');
});

test('each bucket has a Korean name for the card title', () => {
	assert.equal(timelineBucketName('week'), '주별');
	assert.equal(timelineBucketName('month'), '월별');
	assert.equal(timelineBucketName('semester'), '학기별');
	assert.equal(timelineBucketName('year'), '기간별');
});

test('학기 labels read as 학기; week and month labels stay', () => {
	const semester = {
		filters: { bucket: 'semester' },
		labels: ['2025-1', '2025-2'],
		values: [3, 4]
	};
	assert.deepEqual(timelineView(semester), {
		filters: { bucket: 'semester' },
		labels: ['2025-1학기', '2025-2학기'],
		values: [3, 4]
	});
	assert.deepEqual(semester.labels, ['2025-1', '2025-2']);
	const month = { filters: { bucket: 'month' }, labels: ['2026-09'], values: [5] };
	assert.equal(timelineView(month), month);
});

test('the bucket that holds today reads (진행 중); ended ones and past ranges stay', () => {
	const today = '2026-11-01';
	const semester = {
		filters: { bucket: 'semester' },
		labels: ['2025-2', '2026-1', '2026-2'],
		values: [6, 52, 21]
	};
	assert.deepEqual(timelineView(semester, today).labels, [
		'2025-2학기',
		'2026-1학기',
		'2026-2학기 (진행 중)'
	]);
	assert.deepEqual(semester.labels, ['2025-2', '2026-1', '2026-2']);
	// 2026-2학기 runs to 2027-02-28: a day in February is still in it.
	assert.equal(timelineView(semester, '2027-02-28').labels.at(-1), '2026-2학기 (진행 중)');
	assert.equal(timelineView(semester, '2027-03-01').labels.at(-1), '2026-2학기');

	const month = {
		filters: { bucket: 'month', start: '2026-09-01', end: today },
		labels: ['2026-09', '2026-10', '2026-11'],
		values: [10, 9, 2]
	};
	assert.deepEqual(timelineView(month, today).labels, ['2026-09', '2026-10', '2026-11 (진행 중)']);
	assert.deepEqual(month.labels, ['2026-09', '2026-10', '2026-11']);
	const week = {
		filters: { bucket: 'week', start: '2026-09-01', end: '2027-02-28' },
		labels: ['2026-10-19', '2026-10-26'],
		values: [2, 5]
	};
	assert.deepEqual(timelineView(week, today).labels, ['2026-10-19', '2026-10-26 (진행 중)']);
	// the Monday of a week is in it too
	assert.deepEqual(timelineView(week, '2026-10-26').labels, ['2026-10-19', '2026-10-26 (진행 중)']);

	// a 직접 지정 range that ended before today: nothing is running, and its cut last bucket says so
	const past = {
		filters: { bucket: 'week', start: '2026-09-01', end: '2026-10-29' },
		labels: ['2026-10-19', '2026-10-26'],
		values: [2, 3]
	};
	assert.deepEqual(timelineView(past, today).labels, ['2026-10-19', '2026-10-26 (10/29까지)']);
	const pastSemester = { ...semester, filters: { bucket: 'semester', end: '2026-10-15' } };
	assert.deepEqual(timelineView(pastSemester, today).labels, [
		'2025-2학기',
		'2026-1학기',
		'2026-2학기 (10/15까지)'
	]);

	// every bucket has ended, or no today given: nothing is running; the month the end cuts says so
	const cutMonth = ['2026-09', '2026-10', '2026-11 (11/1까지)'];
	assert.deepEqual(timelineView(month, '2026-12-01').labels, cutMonth);
	assert.deepEqual(timelineView(month).labels, cutMonth);
	assert.equal(timelineView(week, '2026-10-18'), week);
	assert.deepEqual(timelineView(semester).labels, ['2025-2학기', '2026-1학기', '2026-2학기']);
});

test('선곡 다양성 marks its running week or month from an envelope of filters and labels only', () => {
	const today = '2026-11-01';
	const filters = { bucket: 'week', start: '2026-09-01', end: today };
	const week = { filters, labels: ['2026-10-19', '2026-10-26'] };
	assert.deepEqual(timelineView(week, today).labels, ['2026-10-19', '2026-10-26 (진행 중)']);
	const month = { filters: { ...filters, bucket: 'month' }, labels: ['2026-10', '2026-11'] };
	assert.deepEqual(timelineView(month, today).labels, ['2026-10', '2026-11 (진행 중)']);
	// a range that ended before today: unchanged
	const past = { filters: { ...filters, end: '2026-10-15' }, labels: ['2026-10-19', '2026-10-26'] };
	assert.deepEqual(timelineView(past, today).labels, ['2026-10-19', '2026-10-26']);
});

test('a week, month or 학기 that the period cuts reads with the days it counts', () => {
	const labelsOf = (bucket, start, end, labels, today) =>
		timelineView({ filters: { bucket, start, end }, labels, values: labels.map(() => 1) }, today)
			.labels;
	// 2026-1학기 ends on Monday 8/31: its last week counts that day only
	assert.deepEqual(
		labelsOf('week', '2026-03-01', '2026-08-31', ['2026-08-24', '2026-08-31'], '2026-11-06'),
		['2026-08-24', '2026-08-31 (8/31까지)']
	);
	// 이번 학기 from 9/1: its first week starts on 8/31, in the 1학기; the week of today stays (진행 중)
	assert.deepEqual(
		labelsOf(
			'week',
			'2026-09-01',
			'2026-11-06',
			['2026-08-31', '2026-09-07', '2026-11-02'],
			'2026-11-06'
		),
		['2026-08-31 (9/1부터)', '2026-09-07', '2026-11-02 (진행 중)']
	);
	// 직접 지정 2026-04-15 ~ 2026-06-17: the first and last months, weeks; May is whole
	assert.deepEqual(
		labelsOf('month', '2026-04-15', '2026-06-17', ['2026-04', '2026-05', '2026-06'], '2026-11-06'),
		['2026-04 (4/15부터)', '2026-05', '2026-06 (6/17까지)']
	);
	assert.deepEqual(
		labelsOf(
			'week',
			'2026-04-15',
			'2026-06-17',
			['2026-04-13', '2026-04-20', '2026-06-15'],
			'2026-11-06'
		),
		['2026-04-13 (4/15부터)', '2026-04-20', '2026-06-15 (6/17까지)']
	);
	// a range inside one week: cut at both ends
	assert.deepEqual(labelsOf('week', '2026-04-15', '2026-04-17', ['2026-04-13']), [
		'2026-04-13 (4/15~4/17)'
	]);
	assert.deepEqual(labelsOf('month', '2026-04-15', '2026-04-17', ['2026-04']), [
		'2026-04 (4/15~4/17)'
	]);
	// 학기 buckets of 직접 지정 2026-04-15 ~ 2026-10-14
	assert.deepEqual(
		labelsOf('semester', '2026-04-15', '2026-10-14', ['2026-1', '2026-2'], '2026-11-06'),
		['2026-1학기 (4/15부터)', '2026-2학기 (10/14까지)']
	);
	// the week of today is cut by end = today too, but reads (진행 중) only
	assert.deepEqual(
		labelsOf('week', '2026-09-01', '2026-11-04', ['2026-10-26', '2026-11-02'], '2026-11-04'),
		['2026-10-26', '2026-11-02 (진행 중)']
	);
	// a bucket wholly outside the period gets no mark
	assert.deepEqual(labelsOf('week', '2026-09-01', '2026-10-15', ['2026-10-19']), ['2026-10-19']);
});

test('전체 기간 and whole buckets stay as they are', () => {
	// no start or end (전체 기간): nothing is cut
	const all = { filters: { bucket: 'month' }, labels: ['2025-09', '2026-08'], values: [1, 2] };
	assert.equal(timelineView(all, '2026-11-06'), all);
	assert.deepEqual(
		timelineView({ ...all, filters: { bucket: 'semester' }, labels: ['2025-2'] }).labels,
		['2025-2학기']
	);
	// a whole 학기's months (2026-1학기: 3/1 ~ 8/31): the same object
	const months = ['2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08'];
	const semester = {
		filters: { bucket: 'month', start: '2026-03-01', end: '2026-08-31' },
		labels: months,
		values: months.map(() => 84)
	};
	assert.equal(timelineView(semester, '2026-11-06'), semester);
	assert.equal(timelineView(semester), semester);
});

const readBucket = (search) => readDiversityBucket(new URLSearchParams(search));

test('the 주별/월별 toggle reads week from the URL, anything else as 월별', () => {
	assert.equal(readBucket(''), 'month');
	assert.equal(readBucket('bucket=week'), 'week');
	assert.equal(readBucket('bucket=month'), 'month');
	for (const bad of ['bucket=day', 'bucket=semester', 'bucket=WEEK', 'bucket=']) {
		assert.equal(readBucket(bad), 'month', bad);
	}
});

test('writing the toggle leaves 월별 out of the URL and keeps the other keys', () => {
	const params = new URLSearchParams('period=all&scope=individual&user_id=2');
	writeDiversityBucket(params, 'week');
	assert.equal(params.toString(), 'period=all&scope=individual&user_id=2&bucket=week');
	assert.equal(readDiversityBucket(params), 'week');
	writeDiversityBucket(params, 'month');
	assert.equal(params.toString(), 'period=all&scope=individual&user_id=2');
	assert.equal(readDiversityBucket(params), 'month');
	const stale = new URLSearchParams('bucket=day');
	writeDiversityBucket(stale, 'month');
	assert.equal(stale.toString(), '');
});

test('bucketRange gives the dates a week label covers, across a month and a year end', () => {
	assert.deepEqual(bucketRange('week', '2026-08-31'), { start: '2026-08-31', end: '2026-09-06' });
	assert.deepEqual(bucketRange('week', '2025-12-29'), { start: '2025-12-29', end: '2026-01-04' });
	assert.deepEqual(bucketRange('week', '2024-02-26'), { start: '2024-02-26', end: '2024-03-03' });
});

test('bucketTipName names the days a week covers, keeping the axis mark after them', () => {
	assert.equal(bucketTipName('week', '2026-06-01'), '2026-06-01 ~ 06-07');
	assert.equal(bucketTipName('week', '2026-08-31 (8/31까지)'), '2026-08-31 ~ 09-06 (8/31까지)');
	assert.equal(bucketTipName('week', '2026-04-13 (4/15부터)'), '2026-04-13 ~ 04-19 (4/15부터)');
	assert.equal(bucketTipName('week', '2026-10-26 (진행 중)'), '2026-10-26 ~ 11-01 (진행 중)');
	// 해를 넘기는 주는 끝도 연도까지
	assert.equal(bucketTipName('week', '2026-12-28'), '2026-12-28 ~ 2027-01-03');
});

test('bucketTipName leaves a month, a 학기 and a label it cannot read as they are', () => {
	assert.equal(bucketTipName('month', '2026-05'), '2026-05');
	assert.equal(bucketTipName('month', '2026-11 (진행 중)'), '2026-11 (진행 중)');
	assert.equal(bucketTipName('semester', '2026-2학기 (진행 중)'), '2026-2학기 (진행 중)');
	for (const odd of ['2026-02-30', '2026-06', '', ' (진행 중)', '2026-06-01x'])
		assert.equal(bucketTipName('week', odd), odd);
});

test('bucketRange gives a whole month, with the right last day', () => {
	assert.deepEqual(bucketRange('month', '2026-09'), { start: '2026-09-01', end: '2026-09-30' });
	assert.deepEqual(bucketRange('month', '2026-12'), { start: '2026-12-01', end: '2026-12-31' });
	assert.deepEqual(bucketRange('month', '2024-02'), { start: '2024-02-01', end: '2024-02-29' });
	assert.deepEqual(bucketRange('month', '2025-02'), { start: '2025-02-01', end: '2025-02-28' });
});

test('bucketRange follows the backend 학기: 3/1–8/31 and 9/1 to the end of next February', () => {
	assert.deepEqual(bucketRange('semester', '2026-1'), { start: '2026-03-01', end: '2026-08-31' });
	assert.deepEqual(bucketRange('semester', '2025-2'), { start: '2025-09-01', end: '2026-02-28' });
	assert.deepEqual(bucketRange('semester', '2027-2'), { start: '2027-09-01', end: '2028-02-29' });
});

test('bucketRange answers null for a label it cannot read as that bucket', () => {
	assert.equal(bucketRange('week', '2026-09'), null);
	assert.equal(bucketRange('week', '2026-02-30'), null);
	assert.equal(bucketRange('month', '2026-13'), null);
	assert.equal(bucketRange('month', '2026-00'), null);
	assert.equal(bucketRange('month', '2026-1학기'), null);
	assert.equal(bucketRange('semester', '2026-3'), null);
	assert.equal(bucketRange('semester', '2026-1학기'), null);
	assert.equal(bucketRange('day', '2026-09-01'), null);
	assert.equal(bucketRange('', '2026-09'), null);
});

test('clipRange keeps a bucket inside the period the answer applied', () => {
	const week = { start: '2026-08-31', end: '2026-09-06' };
	assert.deepEqual(clipRange(week, { start: '2026-09-01', end: '2026-10-28' }), {
		start: '2026-09-01',
		end: '2026-09-06'
	});
	assert.deepEqual(clipRange({ start: '2026-10-26', end: '2026-11-01' }, { end: '2026-10-28' }), {
		start: '2026-10-26',
		end: '2026-10-28'
	});
	// 전체 기간(filters 에 날짜 없음)이면 그대로.
	assert.deepEqual(clipRange(week, { scope: 'all' }), week);
	assert.deepEqual(clipRange(week, null), week);
	assert.equal(clipRange(week, { start: '2026-09-07' }), null);
	assert.equal(clipRange(null, { start: '2026-09-01' }), null);
});

test('semesterIdOf finds a 학기 bucket in the 학기 list by year and number', () => {
	const semesters = [
		{ id: 1, year: 2025, semester_num: 2 },
		{ id: 3, year: 2025, semester_num: 1 },
		{ id: 2, year: 2026, semester_num: 2 }
	];
	assert.equal(semesterIdOf('2025-1', semesters), '3');
	assert.equal(semesterIdOf('2025-2', semesters), '1');
	assert.equal(semesterIdOf('2024-1', semesters), null);
	// 학기 라벨이 아니면(주·월) 찾지 않는다.
	assert.equal(semesterIdOf('2025-09', semesters), null);
	assert.equal(semesterIdOf('2025-1학기', semesters), null);
	assert.equal(semesterIdOf('2025-1', []), null);
	assert.equal(semesterIdOf('2025-1', null), null);
});

test('semesterRangeOf gives the dates of a 학기 in the list, by id', () => {
	const semesters = [
		{ id: 1, year: 2025, semester_num: 2 },
		{ id: 3, year: 2025, semester_num: 1 },
		{ id: 6, year: 2027, semester_num: 2 }
	];
	assert.deepEqual(semesterRangeOf('3', semesters), { start: '2025-03-01', end: '2025-08-31' });
	assert.deepEqual(semesterRangeOf('1', semesters), { start: '2025-09-01', end: '2026-02-28' });
	// 2학기는 다음 해 2월 말일까지(윤년이면 29일).
	assert.deepEqual(semesterRangeOf('6', semesters), { start: '2027-09-01', end: '2028-02-29' });
});

test('semesterRangeOf answers null without the 학기 or for a period that is not one', () => {
	const semesters = [
		{ id: 1, year: 2025, semester_num: 2 },
		{ id: 7, year: 2025, semester_num: 3 }
	];
	assert.equal(semesterRangeOf('2', semesters), null);
	assert.equal(semesterRangeOf('1', []), null);
	assert.equal(semesterRangeOf('1', null), null);
	for (const period of ['current', 'all', 'custom']) {
		assert.equal(semesterRangeOf(period, semesters), null);
	}
	// 1·2학기가 아니면 짐작하지 않는다.
	assert.equal(semesterRangeOf('7', semesters), null);
});

// /api/semester's list, newest first (as PeriodSelect sorts it).
const LISTED = [
	{ id: 7, year: 2026, semester_num: 2 },
	{ id: 6, year: 2026, semester_num: 1 },
	{ id: 5, year: 2025, semester_num: 2 },
	{ id: 4, year: 2025, semester_num: 1 }
];

test('semesterBefore: the running 학기 listed gives the list’s next 학기', () => {
	assert.equal(semesterBefore('2026-2', LISTED), LISTED[1]);
	assert.equal(semesterBefore('2026-1', LISTED), LISTED[2]);
});

test('semesterBefore: a 학기 not yet listed gives the newest listed one older than it', () => {
	assert.equal(semesterBefore('2027-1', LISTED), LISTED[0]);
	assert.equal(semesterBefore('2026-2', LISTED.slice(1)), LISTED[1]);
});

test('semesterBefore: a gap in the list skips to the newest older 학기', () => {
	const gap = [LISTED[0], LISTED[3]];
	assert.equal(semesterBefore('2026-2', gap), LISTED[3]);
});

test('semesterBefore does not rely on the list order', () => {
	const unsorted = [LISTED[3], LISTED[1], LISTED[0], LISTED[2]];
	assert.equal(semesterBefore('2026-2', unsorted), LISTED[1]);
	assert.equal(semesterBefore('2026-1', unsorted), LISTED[2]);
});

test('semesterBefore with a January date’s label compares with that 2학기’s 1학기', () => {
	assert.equal(semesterOf('2027-01-15'), '2026-2');
	assert.equal(semesterBefore(semesterOf('2027-01-15'), LISTED), LISTED[1]);
});

test('semesterBefore: no older 학기, no list or a bad label gives null', () => {
	assert.equal(semesterBefore('2025-1', LISTED), null);
	assert.equal(semesterBefore('2025-2', [LISTED[0], LISTED[2]]), null);
	assert.equal(semesterBefore('2026-2', []), null);
	assert.equal(semesterBefore('2026-2', null), null);
	assert.equal(semesterBefore('2026-2', undefined), null);
	assert.equal(semesterBefore('2026-3', LISTED), null);
	assert.equal(semesterBefore('2026-09-01', LISTED), null);
	assert.equal(semesterBefore('', LISTED), null);
});

test('sameSpanBefore: a running 2학기 compares with 1학기 up to the same number of days', () => {
	// 2026-09-01 → 2026-11-03 is 63 days; 2026-03-01 + 63 days = 2026-05-03.
	assert.deepEqual(sameSpanBefore(bucketRange('semester', '2026-1'), '2026-09-01', '2026-11-03'), {
		start: '2026-03-01',
		end: '2026-05-03'
	});
	// 2026-03-01 → 2026-04-10 is 40 days; 2025-09-01 + 40 days = 2025-10-11.
	assert.deepEqual(sameSpanBefore(bucketRange('semester', '2025-2'), '2026-03-01', '2026-04-10'), {
		start: '2025-09-01',
		end: '2025-10-11'
	});
});

test('sameSpanBefore: on the first day, only the previous 학기’s first day', () => {
	assert.deepEqual(sameSpanBefore(bucketRange('semester', '2026-1'), '2026-09-01', '2026-09-01'), {
		start: '2026-03-01',
		end: '2026-03-01'
	});
});

test('sameSpanBefore: a running 학기 longer than the previous one stops at its end', () => {
	assert.deepEqual(sameSpanBefore(bucketRange('semester', '2027-2'), '2028-03-01', '2028-08-31'), {
		start: '2027-09-01',
		end: '2028-02-29'
	});
	assert.deepEqual(sameSpanBefore(bucketRange('semester', '2026-2'), '2027-03-01', '2027-08-31'), {
		start: '2026-09-01',
		end: '2027-02-28'
	});
});

test('sameSpanBefore: a span across a year end', () => {
	// 2026-09-01 → 2027-01-15 is 136 days; 2026-03-01 + 136 days = 2026-07-15.
	assert.deepEqual(sameSpanBefore(bucketRange('semester', '2026-1'), '2026-09-01', '2027-01-15'), {
		start: '2026-03-01',
		end: '2026-07-15'
	});
});

test('sameSpanBefore: null without a previous 학기, before the start, or for a malformed date', () => {
	const previous = bucketRange('semester', '2026-1');
	assert.equal(sameSpanBefore(null, '2026-09-01', '2026-11-03'), null);
	assert.equal(sameSpanBefore(previous, '2026-09-01', '2026-08-31'), null);
	assert.equal(sameSpanBefore(previous, '', '2026-11-03'), null);
	assert.equal(sameSpanBefore(previous, '2026-09-01', ''), null);
	assert.equal(sameSpanBefore(previous, '2026-13-01', '2026-11-03'), null);
	assert.equal(sameSpanBefore(previous, '2026-9-1', '2026-11-03'), null);
	assert.equal(sameSpanBefore({ start: '2026-03-01', end: '' }, '2026-09-01', '2026-11-03'), null);
});

const RUNNING = { start: '2026-09-01', end: '2027-02-28' };

test('padRunning fills a running 학기 from its first week to this week with 0', () => {
	const week = {
		filters: { ...RUNNING, bucket: 'week' },
		labels: ['2026-09-14', '2026-09-21'],
		values: [3, 4],
		items: []
	};
	const padded = padRunning(week, '2026-10-01');
	assert.deepEqual(padded.labels, [
		'2026-08-31',
		'2026-09-07',
		'2026-09-14',
		'2026-09-21',
		'2026-09-28'
	]);
	assert.deepEqual(padded.values, [0, 0, 3, 4, 0]);
	assert.equal(padded.filters, week.filters);
	assert.equal(padded.items, week.items);
	assert.deepEqual(week.labels, ['2026-09-14', '2026-09-21']);
});

test('padRunning adds the months before the first play and up to this month', () => {
	const month = {
		filters: { ...RUNNING, bucket: 'month' },
		labels: ['2026-10', '2026-11'],
		values: [4, 1]
	};
	const padded = padRunning(month, '2026-12-11');
	assert.deepEqual(padded.labels, ['2026-09', '2026-10', '2026-11', '2026-12']);
	assert.deepEqual(padded.values, [0, 4, 1, 0]);
});

test('padRunning steps 학기 buckets across the year', () => {
	const semester = {
		filters: { start: '2025-03-01', end: '2026-12-11', bucket: 'semester' },
		labels: ['2025-1', '2025-2'],
		values: [5, 6]
	};
	const padded = padRunning(semester, '2026-12-11');
	assert.deepEqual(padded.labels, ['2025-1', '2025-2', '2026-1', '2026-2']);
	assert.deepEqual(padded.values, [5, 6, 0, 0]);
	assert.deepEqual(
		padRunning({ ...semester, labels: ['2025-2'], values: [6] }, '2026-12-11').labels,
		['2025-1', '2025-2', '2026-1', '2026-2']
	);
});

test('padRunning with no start (전체 기간) only fills up to this week', () => {
	const all = { filters: { bucket: 'week' }, labels: ['2026-11-16', '2026-11-23'], values: [2, 0] };
	assert.deepEqual(padRunning(all, '2026-12-11').labels, [
		'2026-11-16',
		'2026-11-23',
		'2026-11-30',
		'2026-12-07'
	]);
	const semesters = { filters: { bucket: 'semester' }, labels: ['2025-2'], values: [9] };
	assert.deepEqual(padRunning(semesters, '2026-12-11').labels, ['2025-2', '2026-1', '2026-2']);
});

test('padRunning returns the same answer when there is nothing to fill', () => {
	const month = {
		filters: { ...RUNNING, bucket: 'month' },
		labels: ['2026-10', '2026-11'],
		values: [4, 1]
	};
	// 지난 학기(오늘 전에 끝났다).
	const past = { ...month, filters: { start: '2026-03-01', end: '2026-08-31', bucket: 'month' } };
	assert.equal(padRunning(past, '2026-12-11'), past);
	// 아직 오지 않은 기간.
	assert.equal(padRunning(month, '2026-08-20'), month);
	// 오늘이 없다.
	assert.equal(padRunning(month), month);
	assert.equal(padRunning(month, '2026-13-01'), month);
	// 빈 응답.
	const empty = { ...month, labels: [], values: [] };
	assert.equal(padRunning(empty, '2026-12-11'), empty);
	// 모르는 bucket, 읽을 수 없는 라벨, 라벨과 값의 수가 다르다.
	const year = { ...month, filters: { ...RUNNING, bucket: 'year' } };
	assert.equal(padRunning(year, '2026-12-11'), year);
	const broken = { ...month, labels: ['2026-10', '2026-13'] };
	assert.equal(padRunning(broken, '2026-12-11'), broken);
	const short = { ...month, values: [4] };
	assert.equal(padRunning(short, '2026-12-11'), short);
	// 이미 첫 버킷부터 이번 달까지 다 있다.
	const full = {
		...month,
		labels: ['2026-09', '2026-10', '2026-11', '2026-12'],
		values: [1, 4, 1, 2]
	};
	assert.equal(padRunning(full, '2026-12-11'), full);
});

test('padRunning ignores a malformed start and gives up on a huge fill', () => {
	const week = { filters: { start: 'x', bucket: 'week' }, labels: ['2026-12-07'], values: [1] };
	assert.equal(padRunning(week, '2026-12-11'), week);
	const old = {
		filters: { start: '2020-01-01', bucket: 'week' },
		labels: ['2026-12-07'],
		values: [1]
	};
	assert.equal(padRunning(old, '2026-12-11'), old);
	const late = { filters: { bucket: 'week' }, labels: ['2020-01-06'], values: [1] };
	assert.equal(padRunning(late, '2026-12-11'), late);
});

test('timelineView marks the appended bucket as running and keeps the cut first week', () => {
	const week = { filters: { ...RUNNING, bucket: 'week' }, labels: ['2026-11-23'], values: [7] };
	const today = '2026-12-11';
	assert.deepEqual(
		timelineView(padRunning(week, today), today).labels.at(0),
		'2026-08-31 (9/1부터)'
	);
	assert.deepEqual(timelineView(padRunning(week, today), today).labels.slice(-3), [
		'2026-11-23',
		'2026-11-30',
		'2026-12-07 (진행 중)'
	]);
	const month = {
		filters: { ...RUNNING, bucket: 'month' },
		labels: ['2026-10', '2026-11'],
		values: [4, 1]
	};
	assert.deepEqual(timelineView(padRunning(month, today), today).labels, [
		'2026-09',
		'2026-10',
		'2026-11',
		'2026-12 (진행 중)'
	]);
});
