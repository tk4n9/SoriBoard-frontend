import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	readComposerId,
	readComposerPeriod,
	writeComposerPeriod,
	readComposerMember,
	writeComposerMember,
	composerHref,
	composerPeriodParams,
	composerMemberParams,
	composerPeriodName,
	composerStatHref,
	composerReportHref,
	composerWorkHref,
	composerHistoryHref,
	composerRequestedHref,
	composerDayHref,
	composerRankLinks,
	composerRankNote,
	composerIsClubNew,
	composerRankLead,
	composerPreviousRankLead,
	RANK_LIMIT,
	composerSemesterLinks,
	composerScheduleLinks,
	composerFacts,
	composerFactsParts,
	composerTimelineBucket,
	composerWorkName,
	composerWorksTable,
	composerFirstsTable,
	composerWorksCsv,
	composerIsWholeRecord,
	composerWholeDates,
	composerEmptyText
} from '../../src/lib/composerStats.js';
import { readHistoryQuery, workHistoryHref } from '../../src/lib/playHistory.js';
import { toCsvTable, tableCsv } from '../../src/lib/csvTable.js';
import { WORKS_LIMIT } from '../../src/lib/statDrill.js';
import { byCount } from '../../src/lib/statFirsts.js';
import { reportHref } from '../../src/lib/semesterReport.js';
import { scheduleView, scheduleTable } from '../../src/lib/statSchedule.js';
import {
	statQueryHref,
	firstsByCountHref,
	readStatRequested,
	writeStatRequested,
	readStatWeekday,
	readStatSlot
} from '../../src/lib/statQuery.js';

test('the route id must be a positive integer', () => {
	assert.equal(readComposerId('12'), '12');
	for (const raw of ['', '0', '-3', '1.5', '012', 'abc', '9007199254740993', null, undefined]) {
		assert.equal(readComposerId(raw), null, String(raw));
	}
});

test('links: the composer page and its plays over all time', () => {
	assert.equal(composerHref(7), '/stat/composer/7');
	const href = composerHistoryHref(7);
	assert.equal(href, '/stat/history?period=all&composer_id=7');
	const query = readHistoryQuery(new URL(href, 'http://x').searchParams);
	assert.equal(query.period, 'all');
	assert.deepEqual(query.targets, [{ param: 'composer_id', id: '7' }]);
});

test('links: a 독주자 or 지휘자 with this composer, by id', () => {
	const href = composerHistoryHref(7, [{ param: 'player_id', id: '3' }]);
	assert.equal(href, '/stat/history?period=all&composer_id=7&player_id=3');
	const query = readHistoryQuery(new URL(href, 'http://x').searchParams);
	assert.deepEqual(query.targets, [
		{ param: 'composer_id', id: '7' },
		{ param: 'player_id', id: '3' }
	]);

	// Same name, different ids: each row keeps its own id; a row without an id gets no link.
	const conductors = {
		items: [
			{ id: 5, name: '동명', count: 4 },
			{ id: 6, name: '동명', count: 2 },
			{ id: null, name: '미상', count: 1 }
		]
	};
	assert.deepEqual(composerRankLinks('7', 'conductors', conductors), [
		'/stat/history?period=all&composer_id=7&conductor_id=5',
		'/stat/history?period=all&composer_id=7&conductor_id=6',
		null
	]);
	assert.deepEqual(composerRankLinks(7, 'soloists', { items: [{ id: 2, name: 'a' }] }), [
		'/stat/history?period=all&composer_id=7&player_id=2'
	]);
	// 많이 튼 오케스트라: 이 작곡가의 곡을 그 악단과 튼 선곡 기록.
	assert.deepEqual(composerRankLinks(7, 'orchestras', { items: [{ id: 3, name: 'o' }] }), [
		'/stat/history?period=all&composer_id=7&orchestra_id=3'
	]);
});

test('links: nothing before the card loads, none for a card without an id filter', () => {
	assert.deepEqual(composerRankLinks(7, 'soloists', null), []);
	assert.deepEqual(composerRankLinks(7, 'soloists', undefined), []);
	assert.deepEqual(composerRankLinks(7, 'soloists', { items: [] }), []);
	assert.deepEqual(composerRankLinks(7, 'timeline', { items: [{ id: 1, name: 'a' }] }), [null]);
});

test('facts name the era and the birth year, or say they are unknown', () => {
	assert.equal(composerFacts({ era: '낭만', birth_year: 1810 }), '낭만 · 1810년생');
	assert.equal(composerFacts({ era: '미상', birth_year: null }), '시대 미상 · 출생 연도 미상');
	// 시대는 보정값으로 정해질 수 있다: 출생 연도 없이도 시대가 있다.
	assert.equal(composerFacts({ era: '낭만', birth_year: null }), '낭만 · 출생 연도 미상');
	assert.equal(composerFacts({ birth_year: 1685 }), '시대 미상 · 1685년생');
	assert.equal(composerFacts(null), '');
});

test('facts parts: the era links to 작곡가 정리 at that 시대, the birth year stays text', () => {
	assert.deepEqual(composerFactsParts({ era: '바로크', birth_year: 1685 }), {
		era: '바로크',
		eraHref: '/stat/composers?era=%EB%B0%94%EB%A1%9C%ED%81%AC',
		born: '1685년생'
	});
	assert.deepEqual(composerFactsParts({ era: '미상', birth_year: null }), {
		era: '시대 미상',
		eraHref: '/stat/composers?era=%EB%AF%B8%EC%83%81',
		born: '출생 연도 미상'
	});
	assert.equal(composerFactsParts(null), null);
});

test('facts parts: no link when the era is missing or not one of ERAS', () => {
	for (const era of [null, undefined, '', '르네상스']) {
		const parts = composerFactsParts({ era, birth_year: 1685 });
		assert.equal(parts?.eraHref, null, String(era));
		assert.equal(parts?.born, '1685년생');
	}
	assert.equal(composerFactsParts({ birth_year: null })?.era, '시대 미상');
	assert.equal(composerFactsParts({ era: '르네상스', birth_year: null })?.era, '르네상스');
	assert.equal(composerFacts({ era: '르네상스', birth_year: 1500 }), '르네상스 · 1500년생');
});

test('facts: the text is the parts joined, as before', () => {
	for (const composer of [
		{ era: '바로크', birth_year: 1685 },
		{ era: '미상', birth_year: null },
		{ era: null, birth_year: 1685 },
		{ era: '르네상스', birth_year: null }
	]) {
		const { era, born } = /** @type {{ era: string, born: string }} */ (
			composerFactsParts(composer)
		);
		assert.equal(composerFacts(composer), `${era} · ${born}`);
	}
	assert.equal(composerFacts({ era: '바로크', birth_year: 1685 }), '바로크 · 1685년생');
});

test('the 선곡 card is 학기별 across several 학기 and 월별 inside one', () => {
	const current = { start: '2026-09-01', end: '2026-10-31' };
	const bucket = (filter) => composerTimelineBucket(filter, current);
	assert.equal(bucket({ period: 'all' }), 'semester');
	assert.equal(bucket({ period: 'custom', start: '2025-10-01', end: '2026-04-30' }), 'semester');
	// 시작일이 비면 처음부터라 여러 학기다.
	assert.equal(bucket({ period: 'custom', start: '', end: '2025-11-30' }), 'semester');
	assert.equal(bucket({ period: '7' }), 'month');
	assert.equal(bucket({ period: 'current' }), 'month');
	assert.equal(bucket({ period: 'custom', start: '2025-10-01', end: '2025-11-30' }), 'month');
	// 종료일이 비면 오늘(이번 학기의 끝)까지다.
	assert.equal(bucket({ period: 'custom', start: '2026-09-15', end: '' }), 'month');
	assert.equal(bucket({ period: 'custom', start: '2026-05-01', end: '' }), 'semester');
});

test("a work drops the composer's own name, matched by id", () => {
	const composer = { id: 3, name: '가상 C' };
	assert.equal(
		composerWorkName({ name: '가상 C - 교향곡 1번', composer_id: 3 }, composer),
		'교향곡 1번'
	);
	// 같은 이름의 다른 작곡가, 또는 접두어가 없는 이름은 그대로 둔다.
	assert.equal(
		composerWorkName({ name: '가상 C - 교향곡 1번', composer_id: 9 }, composer),
		'가상 C - 교향곡 1번'
	);
	assert.equal(composerWorkName({ name: '교향곡 1번', composer_id: 3 }, composer), '교향곡 1번');
});

test("the 처음 튼 곡 table drops the composer's name and keeps the backend's order", () => {
	const composer = { id: 3, name: '가상 C' };
	const firsts = {
		items: [
			{ id: 11, name: '가상 C - 교향곡 1번', count: 1234, first_played: '2025-09-02' },
			{ id: 12, name: '가상 C - 서곡', count: 2, first_played: '2025-10-15' },
			{ id: 13, name: '무제', count: 1, first_played: '2025-11-01' }
		]
	};
	const before = structuredClone(firsts);
	const table = composerFirstsTable(firsts, composer);
	assert.deepEqual(
		table.columns.map((c) => c.name),
		['곡', '처음 튼 날', '횟수']
	);
	assert.deepEqual(table.rows, [
		['교향곡 1번', '2025-09-02', '1,234'],
		['서곡', '2025-10-15', '2'],
		['무제', '2025-11-01', '1']
	]);
	assert.deepEqual(firsts, before);
	// 작곡가 정보를 못 받았으면 이름은 백엔드가 준 그대로다.
	assert.deepEqual(
		composerFirstsTable(firsts, null).rows.map((row) => row[0]),
		['가상 C - 교향곡 1번', '가상 C - 서곡', '무제']
	);
});

test('the 처음 튼 곡 table 많이 튼 순 goes by 횟수, each name with its own row, ties in received order', () => {
	const composer = { id: 3, name: '가상 C' };
	const firsts = {
		items: [
			{ id: 11, name: '가상 C - 교향곡 1번', count: 1, first_played: '2025-09-02' },
			{ id: 12, name: '가상 C - 서곡', count: 4, first_played: '2025-09-10' },
			{ id: 13, name: '가상 C - 소나타', count: 2, first_played: '2025-10-01' },
			{ id: 14, name: '가상 C - 협주곡', count: 4, first_played: '2025-10-15' },
			{ id: 15, name: '무제', count: 1, first_played: '2025-11-01' }
		]
	};
	const before = structuredClone(firsts);
	const shown = byCount(firsts);
	assert.deepEqual(composerFirstsTable(shown, composer).rows, [
		['서곡', '2025-09-10', '4'],
		['협주곡', '2025-10-15', '4'],
		['소나타', '2025-10-01', '2'],
		['교향곡 1번', '2025-09-02', '1'],
		['무제', '2025-11-01', '1']
	]);
	// 이름의 링크는 같은 보이는 목록에서 만든다: 행마다 그 곡의 id 다.
	assert.deepEqual(
		shown.items.map((item) => item.id),
		[12, 14, 13, 11, 15]
	);
	assert.deepEqual(firsts, before);
});

test('the works table ranks ties together and shows each work’s first and last play', () => {
	const works = {
		items: [
			{ name: 'C - 가', count: 1200, composer_id: 1 },
			{
				name: 'C - 나',
				count: 9,
				composer_id: 1,
				first_played: '2025-03-04',
				last_played: '2026-10-01'
			},
			{
				name: 'C - 다',
				count: 9,
				composer_id: 1,
				first_played: '2025-03-05',
				last_played: '2026-09-30'
			}
		]
	};
	const table = composerWorksTable(works, { id: 1, name: 'C' });
	assert.deepEqual(
		table.columns.map((c) => c.name),
		['순위', '곡', '횟수', '처음', '마지막']
	);
	assert.equal(table.rowHeader, 1);
	assert.deepEqual(table.rows, [
		['1', '가', '1,200', '—', '—'],
		['2', '나', '9', '2025-03-04', '2026-10-01'],
		['2', '다', '9', '2025-03-05', '2026-09-30']
	]);
	// 작곡가를 아직 모르면 이름을 그대로 쓴다.
	assert.equal(composerWorksTable(works, null).rows[0][1], 'C - 가');
});

test('the works CSV is the table as shown, with 순위: rank, name, count, first and last play', () => {
	const works = {
		items: [
			{ name: 'C - 가', count: 1200, composer_id: 1 },
			{
				name: 'C - 나, "작품 2"',
				count: 9,
				composer_id: 1,
				first_played: '2025-03-04',
				last_played: '2026-10-01'
			},
			{ name: 'D - 다', count: 9, composer_id: 2, first_played: '2025-03-05', last_played: null }
		]
	};
	const composer = { id: 1, name: 'C' };
	const csv = composerWorksCsv(works, composer);
	assert.deepEqual(csv.headers, ['순위', '곡', '횟수', '처음', '마지막']);
	// 표와 같다: 동점은 같은 순위, 이 작곡가의 곡은 곡 이름만, 다른 작곡가의 곡은 그대로.
	// 횟수는 천 단위 쉼표 없이, 없는 날짜는 '—'.
	assert.deepEqual(csv.rows, [
		['1', '가', '1200', '—', '—'],
		['2', '나, "작품 2"', '9', '2025-03-04', '2026-10-01'],
		['2', 'D - 다', '9', '2025-03-05', '—']
	]);
	assert.equal(
		toCsvTable(csv.headers, csv.rows),
		'순위,곡,횟수,처음,마지막\n1,가,1200,—,—\n2,"나, ""작품 2""",9,2025-03-04,2026-10-01\n2,D - 다,9,2025-03-05,—'
	);
	// 통계의 차트 카드·drill-down 패널처럼, 보이는 표의 CSV 그대로다.
	assert.deepEqual(csv, tableCsv(composerWorksTable(works, composer)));
	// 작곡가를 아직 모르면 이름을 그대로 쓴다.
	assert.deepEqual(
		composerWorksCsv(works, null).rows.map((row) => row[1]),
		['C - 가', 'C - 나, "작품 2"', 'D - 다']
	);
	assert.deepEqual(composerWorksCsv({ items: [] }, null).rows, []);
});

test('with the previous 학기, the works table and CSV add 지난 학기, matched by id', () => {
	const composer = { id: 1, name: 'C' };
	// 이름이 같은 두 곡(id 2, 3): 지난 학기 칸은 id 로 맞춘다.
	const works = {
		items: [
			{ id: 1, name: 'C - 가', count: 1500, composer_id: 1, first_played: '2025-03-04' },
			{ id: 2, name: 'C - 나', count: 9, composer_id: 1 },
			{ id: 3, name: 'C - 나', count: 9, composer_id: 1 },
			{ id: 4, name: 'C - 라', count: 2, composer_id: 1 }
		]
	};
	const previous = {
		total_plays: 1240,
		items: [
			{ id: 1, name: 'C - 가', count: 1234 },
			{ id: 3, name: 'C - 나', count: 6 }
		]
	};
	const table = composerWorksTable(works, composer, previous);
	assert.deepEqual(
		table.columns.map((c) => c.name),
		['순위', '곡', '횟수', '처음', '마지막', '지난 학기']
	);
	// 처음·마지막처럼 수치 칸이라 한 줄로 둔다.
	assert.equal(table.columns[5].numeric, true);
	assert.equal(table.rowHeader, 1);
	assert.deepEqual(table.rows, [
		['1', '가', '1,500', '2025-03-04', '—', '1,234'],
		['2', '나', '9', '—', '—', '0'],
		['2', '나', '9', '—', '—', '6'],
		['4', '라', '2', '—', '—', '0']
	]);
	const csv = composerWorksCsv(works, composer, previous);
	assert.deepEqual(csv.headers, ['순위', '곡', '횟수', '처음', '마지막', '지난 학기']);
	assert.deepEqual(csv.rows, [
		['1', '가', '1500', '2025-03-04', '—', '1234'],
		['2', '나', '9', '—', '—', '0'],
		['2', '나', '9', '—', '—', '6'],
		['4', '라', '2', '—', '—', '0']
	]);
	assert.equal(
		toCsvTable(csv.headers, csv.rows),
		'순위,곡,횟수,처음,마지막,지난 학기\n1,가,1500,2025-03-04,—,1234\n2,나,9,—,—,0\n2,나,9,—,—,6\n' +
			'4,라,2,—,—,0'
	);
	assert.deepEqual(csv, tableCsv(table));

	// 앞 학기에 선곡이 없으면 모두 0.
	const none = { total_plays: 0, items: [] };
	assert.deepEqual(
		composerWorksTable(works, composer, none).rows.map((row) => row[5]),
		['0', '0', '0', '0']
	);
	assert.deepEqual(
		composerWorksCsv(works, composer, none).rows.map((row) => row[5]),
		['0', '0', '0', '0']
	);

	// 앞 학기 목록은 limit=all 의 모든 곡이다: WORKS_LIMIT 곡 이상이어도 거기 없는 곡은 표와 CSV 모두 0.
	const full = {
		total_plays: 5000,
		items: Array.from({ length: WORKS_LIMIT }, (_, i) => ({ id: i === 0 ? 1 : 100 + i, count: 1 }))
	};
	assert.deepEqual(
		composerWorksTable(works, composer, full).rows.map((row) => row[5]),
		['1', '0', '0', '0']
	);
	assert.deepEqual(
		composerWorksCsv(works, composer, full).rows.map((row) => row[5]),
		['1', '0', '0', '0']
	);

	// 앞 학기가 없으면(null) 칸을 두지 않는다.
	assert.deepEqual(composerWorksTable(works, composer, null), composerWorksTable(works, composer));
	assert.equal(composerWorksTable(works, composer).columns.length, 5);
	assert.deepEqual(composerWorksCsv(works, composer, null), composerWorksCsv(works, composer));
	assert.deepEqual(composerWorksCsv(works, composer).headers, [
		'순위',
		'곡',
		'횟수',
		'처음',
		'마지막'
	]);
});

test('with a 학기 start, 지난 학기 says 첫 선곡 for works first played in it, in the table and CSV', () => {
	const composer = { id: 1, name: 'C' };
	const items = [
		{ id: 1, name: 'C - 가', count: 8, composer_id: 1, first_played: '2025-09-08' },
		{ id: 2, name: 'C - 나', count: 4, composer_id: 1, first_played: '2026-05-02' },
		{ id: 3, name: 'C - 다', count: 2, composer_id: 1, first_played: '2026-02-28' },
		{ id: 4, name: 'C - 라', count: 1, composer_id: 1, first_played: '2026-03-01' },
		{ id: 5, name: 'C - 마', count: 1, composer_id: 1, first_played: null },
		{ id: 6, name: 'C - 바', count: 1, composer_id: 1 }
	];
	const works = { filters: { semester_id: '3', start: '2026-03-01' }, items };
	const previous = { total_plays: 6, items: [{ id: 1, name: 'C - 가', count: 6 }] };
	assert.deepEqual(
		composerWorksTable(works, composer, previous).rows.map((row) => row[5]),
		['6', '첫 선곡', '0', '첫 선곡', '0', '0']
	);
	const csv = composerWorksCsv(works, composer, previous);
	assert.deepEqual(
		csv.rows.map((row) => row[5]),
		['6', '첫 선곡', '0', '첫 선곡', '0', '0']
	);
	assert.equal(
		toCsvTable(csv.headers, csv.rows),
		'순위,곡,횟수,처음,마지막,지난 학기\n1,가,8,2025-09-08,—,6\n2,나,4,2026-05-02,—,첫 선곡\n' +
			'3,다,2,2026-02-28,—,0\n4,라,1,2026-03-01,—,첫 선곡\n4,마,1,—,—,0\n4,바,1,—,—,0'
	);

	// 앞 학기 목록이 WORKS_LIMIT 곡 이상이어도(모든 곡): 이 학기에 처음 튼 곡은 '첫 선곡', 나머지 없는 곡은
	// 표와 CSV 모두 0.
	const full = {
		total_plays: 5000,
		items: Array.from({ length: WORKS_LIMIT }, (_, i) => ({ id: 100 + i, count: 1 }))
	};
	assert.deepEqual(
		composerWorksTable(works, composer, full).rows.map((row) => row[5]),
		['0', '첫 선곡', '0', '첫 선곡', '0', '0']
	);
	assert.deepEqual(
		composerWorksCsv(works, composer, full).rows.map((row) => row[5]),
		['0', '첫 선곡', '0', '첫 선곡', '0', '0']
	);

	// filters 나 start 가 없으면 지금처럼 횟수만.
	for (const other of [{ items }, { filters: { scope: 'all' }, items }]) {
		assert.deepEqual(
			composerWorksTable(other, composer, previous).rows.map((row) => row[5]),
			['6', '0', '0', '0', '0', '0']
		);
		assert.deepEqual(
			composerWorksCsv(other, composer, previous).rows.map((row) => row[5]),
			['6', '0', '0', '0', '0', '0']
		);
	}
	// 앞 학기가 없으면 칸이 없다.
	assert.equal(composerWorksTable(works, composer).columns.length, 5);
	assert.deepEqual(composerWorksCsv(works, composer).headers, [
		'순위',
		'곡',
		'횟수',
		'처음',
		'마지막'
	]);
});

test('composerSemesterLinks opens each 학기 of 학기별 선곡 with this composer', () => {
	const timeline = { filters: { bucket: 'semester' }, labels: ['2025-1', '2025-2'] };
	assert.deepEqual(composerSemesterLinks('4', timeline), [
		'/stat/history?start=2025-03-01&end=2025-08-31&composer_id=4',
		'/stat/history?start=2025-09-01&end=2026-02-28&composer_id=4'
	]);
	assert.deepEqual(composerSemesterLinks(null, timeline), []);
	assert.deepEqual(composerSemesterLinks('4', null), []);
});

test('composerSemesterLinks opens a 학기 in the 학기 list by semester_id', () => {
	const timeline = { filters: { bucket: 'semester' }, labels: ['2024-1', '2025-2'] };
	const semesters = [{ id: 1, year: 2025, semester_num: 2 }];
	const links = composerSemesterLinks('4', timeline, semesters);
	assert.deepEqual(links, [
		'/stat/history?start=2024-03-01&end=2024-08-31&composer_id=4',
		'/stat/history?semester_id=1&composer_id=4'
	]);
	const read = readHistoryQuery(new URL(links[1], 'http://x').searchParams);
	assert.equal(read.period, '1');
	assert.deepEqual(read.targets, [{ param: 'composer_id', id: '4' }]);
});

test('composerSemesterLinks leaves a 0-play month unlinked, as a 0 요일·타임 bar is', () => {
	const timeline = {
		filters: { bucket: 'month', start: '2026-09-01', end: '2026-11-30' },
		labels: ['2026-09', '2026-10', '2026-11'],
		values: [15, 0, 3]
	};
	assert.deepEqual(composerSemesterLinks('2', timeline), [
		'/stat/history?start=2026-09-01&end=2026-09-30&composer_id=2',
		null,
		'/stat/history?start=2026-11-01&end=2026-11-30&composer_id=2'
	]);
});

// 요일별·타임별 선곡의 보기(scheduleView 가 0 으로 채운다): 월 6, 토 3 / 1타임 2, 3타임 4.
const weekdayAnswer = {
	items: [
		{ id: 0, name: '월', count: 6, sessions: 5 },
		{ id: 5, name: '토', count: 3, sessions: 3 }
	]
};
const slotAnswer = {
	items: [
		{ id: 1, name: '1타임', count: 2, sessions: 2 },
		{ id: 3, name: '3타임', count: 4, sessions: 3 }
	]
};

test('composerScheduleLinks opens each 요일 bar with this composer; a 0 bar has no link', () => {
	const view = scheduleView(weekdayAnswer, 'weekday');
	assert.deepEqual(view.labels, ['월', '화', '수', '목', '금', '토']);
	const links = composerScheduleLinks(12, view, 'weekday', { period: '4' });
	assert.equal(links.length, 6);
	assert.deepEqual(links.slice(1, 5), [null, null, null, null]);
	assert.equal(links[5], '/stat/history?semester_id=4&composer_id=12&weekday=5');
	const read = readHistoryQuery(new URL(links[5], 'http://x').searchParams);
	assert.equal(read.period, '4');
	assert.equal(read.weekday, '5');
	assert.deepEqual(read.targets, [{ param: 'composer_id', id: '12' }]);
	assert.equal(links[0], '/stat/history?semester_id=4&composer_id=12&weekday=0');
});

test('composerScheduleLinks keeps the 지기, 견습 and 신청곡 filter, as composerSemesterLinks does', () => {
	const filter = { period: '4', userId: '7', includeMentees: true, requested: 'true' };
	const [link] = composerScheduleLinks(
		12,
		scheduleView(weekdayAnswer, 'weekday'),
		'weekday',
		filter
	);
	const read = readHistoryQuery(new URL(link, 'http://x').searchParams);
	assert.equal(read.userId, '7');
	assert.equal(read.includeMentees, true);
	assert.equal(read.requested, 'true');
	assert.equal(read.weekday, '0');
	const timeline = { filters: { bucket: 'semester' }, labels: ['2026-2'] };
	const [semesterLink] = composerSemesterLinks(12, timeline, [], filter);
	const params = new URL(link, 'http://x').searchParams;
	const semesterParams = new URL(semesterLink, 'http://x').searchParams;
	for (const key of ['user_id', 'include_mentees', 'requested']) {
		assert.equal(params.get(key), semesterParams.get(key), key);
	}
});

test('composerScheduleLinks opens a 타임 with ?slot=, under the chosen 요일 too', () => {
	const view = scheduleView(slotAnswer, 'slot');
	assert.deepEqual(view.labels, ['1타임', '2타임', '3타임']);
	const links = composerScheduleLinks(12, view, 'slot', { period: '4' });
	assert.equal(links[1], null);
	assert.equal(links[2], '/stat/history?semester_id=4&composer_id=12&slot=3');
	const [, , saturday] = composerScheduleLinks(12, view, 'slot', { period: '4', weekday: '5' });
	const read = readHistoryQuery(new URL(saturday, 'http://x').searchParams);
	assert.equal(read.slot, '3');
	assert.equal(read.weekday, '5');
});

test('composerScheduleLinks: no composer or no view → no links', () => {
	const view = scheduleView(weekdayAnswer, 'weekday');
	assert.deepEqual(composerScheduleLinks(null, view, 'weekday', { period: '4' }), []);
	assert.deepEqual(composerScheduleLinks(12, null, 'weekday', { period: '4' }), []);
	assert.deepEqual(composerScheduleLinks(12, undefined, 'slot'), []);
});

test('composerScheduleLinks follows the rows of a table: a row only last 학기 had has no link', () => {
	const view = scheduleView(weekdayAnswer, 'weekday');
	const previous = scheduleView(
		{ items: [{ id: 6, name: '일', count: 2, sessions: 2 }] },
		'weekday'
	);
	const table = scheduleTable(view, '요일', previous);
	const labels = table.rows.map((row) => row[0]);
	assert.deepEqual(labels, ['월', '화', '수', '목', '금', '토', '일']);
	const links = composerScheduleLinks(12, view, 'weekday', { period: '4' }, labels);
	assert.equal(links.length, 7);
	assert.equal(links[5], '/stat/history?semester_id=4&composer_id=12&weekday=5');
	assert.equal(links[6], null);
});

const query = (search) => new URLSearchParams(search);
const SEMESTER = { period: '7', start: '', end: '' };
const RANGE = { period: 'custom', start: '2025-10-01', end: '2025-11-30' };

test('the period defaults to 전체 기간; period=current is 이번 학기', () => {
	const all = { period: 'all', start: '', end: '' };
	assert.deepEqual(readComposerPeriod(query('')), all);
	assert.deepEqual(readComposerPeriod(query('period=all')), all);
	assert.deepEqual(readComposerPeriod(query('period=current')), {
		period: 'current',
		start: '',
		end: ''
	});
	assert.deepEqual(readComposerPeriod(query('semester_id=7')), SEMESTER);
	assert.deepEqual(readComposerPeriod(query('start=2025-10-01&end=2025-11-30')), RANGE);
	assert.deepEqual(readComposerPeriod(query('start=2025-10-01')), {
		period: 'custom',
		start: '2025-10-01',
		end: ''
	});
	// 학기가 직접 지정보다, 직접 지정이 period 보다 먼저다(통계와 같다).
	assert.deepEqual(readComposerPeriod(query('semester_id=7&start=2025-10-01')), SEMESTER);
	assert.deepEqual(readComposerPeriod(query('period=current&end=2025-11-30')), {
		period: 'custom',
		start: '',
		end: '2025-11-30'
	});
	for (const bad of [
		'semester_id=0',
		'semester_id=abc',
		'start=2025-02-30',
		'end=2025-1-1',
		'period=now',
		'period=custom'
	]) {
		assert.deepEqual(readComposerPeriod(query(bad)), all, bad);
	}
});

test('writing the period round-trips, and 전체 기간 writes nothing', () => {
	for (const filter of [
		{ period: 'current', start: '', end: '' },
		SEMESTER,
		RANGE,
		{ period: 'custom', start: '', end: '2025-11-30' }
	]) {
		const params = query('');
		writeComposerPeriod(params, filter);
		assert.deepEqual(readComposerPeriod(params), filter, params.toString());
	}
	const params = query('semester_id=3&period=current&start=2025-01-01&x=1');
	writeComposerPeriod(params, { period: 'all' });
	assert.equal(params.toString(), 'x=1');
	writeComposerPeriod(params, SEMESTER);
	assert.equal(params.toString(), 'x=1&semester_id=7');
	writeComposerPeriod(params);
	assert.equal(params.toString(), 'x=1');
});

test('composerHref keeps the bare path for 전체 기간 and adds any other period', () => {
	assert.equal(composerHref(5), '/stat/composer/5');
	assert.equal(composerHref(5, { period: 'all', start: '', end: '' }), '/stat/composer/5');
	assert.equal(composerHref(5, { period: '7' }), '/stat/composer/5?semester_id=7');
	assert.equal(composerHref(5, { period: 'current' }), '/stat/composer/5?period=current');
	assert.equal(composerHref(5, RANGE), '/stat/composer/5?start=2025-10-01&end=2025-11-30');
	// 통계의 기간 상태 그대로: 직접 지정이 아니면 남은 날짜는 쓰지 않는다.
	assert.equal(
		composerHref(5, { period: '7', start: '2025-10-01', end: '' }),
		'/stat/composer/5?semester_id=7'
	);
});

test('the request sends 이번 학기 as its dates, like 통계', () => {
	const current = { start: '2026-09-01', end: '2026-10-29' };
	assert.deepEqual(composerPeriodParams({ period: 'all' }, current), {});
	assert.deepEqual(composerPeriodParams({ period: 'current' }, current), current);
	assert.deepEqual(composerPeriodParams(SEMESTER, current), { semester_id: '7' });
	assert.deepEqual(composerPeriodParams(RANGE, current), {
		start: '2025-10-01',
		end: '2025-11-30'
	});
	assert.deepEqual(
		composerPeriodParams({ period: 'custom', start: '', end: '2025-11-30' }, current),
		{ end: '2025-11-30' }
	);
});

test('the period name for subtitles and the tab title', () => {
	const semesters = [{ id: 7, year: 2025, semester_num: 2 }];
	assert.equal(composerPeriodName({ period: 'all' }, semesters), '전체 기간');
	assert.equal(composerPeriodName({ period: 'current' }, semesters), '이번 학기');
	assert.equal(composerPeriodName(SEMESTER, semesters), '2025-2학기');
	assert.equal(composerPeriodName(SEMESTER, []), '');
	assert.equal(composerPeriodName(RANGE, null), '2025-10-01 ~ 2025-11-30');
});

test('links carry a 학기 or 직접 지정 period, and keep today’s URLs without one', () => {
	assert.equal(composerHistoryHref(7, [], SEMESTER), '/stat/history?semester_id=7&composer_id=7');
	assert.equal(
		composerHistoryHref(7, [], RANGE),
		'/stat/history?start=2025-10-01&end=2025-11-30&composer_id=7'
	);
	// 이번 학기는 선곡 기록의 기본값이라 남기지 않는다.
	assert.equal(composerHistoryHref(7, [], { period: 'current' }), '/stat/history?composer_id=7');
	assert.equal(composerHistoryHref(7, []), '/stat/history?period=all&composer_id=7');

	const soloists = { items: [{ id: 2, name: 'a' }] };
	assert.deepEqual(composerRankLinks(7, 'soloists', soloists, RANGE), [
		'/stat/history?start=2025-10-01&end=2025-11-30&composer_id=7&player_id=2'
	]);
	assert.deepEqual(composerRankLinks(7, 'soloists', soloists, SEMESTER), [
		'/stat/history?semester_id=7&composer_id=7&player_id=2'
	]);

	assert.equal(composerWorkHref(11), workHistoryHref(11));
	assert.equal(composerWorkHref(11, SEMESTER), '/stat/history?semester_id=7&music_id=11');
	assert.equal(
		composerWorkHref(11, RANGE),
		'/stat/history?start=2025-10-01&end=2025-11-30&music_id=11'
	);

	assert.equal(composerStatHref(), '/stat?period=all');
	assert.equal(composerStatHref({ period: 'current' }), '/stat');
	assert.equal(composerStatHref(SEMESTER), '/stat?semester_id=7');
	assert.equal(composerStatHref(RANGE), '/stat?start=2025-10-01&end=2025-11-30');
});

test('the 처음·마지막 튼 날 dates open that day’s plays of this composer, with the page’s 지기', () => {
	const read = (href) => readHistoryQuery(new URL(href, 'http://x').searchParams);
	const day = '2019-03-05';
	const mentees = { period: '7', userId: '12', includeMentees: true };

	// 학기(또는 다른 직접 지정)는 그 하루로 바뀐다.
	assert.equal(
		composerDayHref(7, day, SEMESTER),
		'/stat/history?start=2019-03-05&end=2019-03-05&composer_id=7'
	);
	assert.equal(
		composerDayHref(7, day, RANGE),
		'/stat/history?start=2019-03-05&end=2019-03-05&composer_id=7'
	);
	assert.equal(composerDayHref(7, day, { period: 'all' }), composerDayHref(7, day, SEMESTER));

	// 지기를 고르면 그 지기, 견습 포함은 고른 때만.
	assert.equal(
		composerDayHref(7, day, { period: '7', userId: '3', includeMentees: false }),
		'/stat/history?start=2019-03-05&end=2019-03-05&user_id=3&composer_id=7'
	);
	assert.equal(
		composerDayHref(7, day, { period: '7', userId: '3', includeMentees: true }),
		'/stat/history?start=2019-03-05&end=2019-03-05&user_id=3&include_mentees=true&composer_id=7'
	);
	// 지기 없이 견습 포함만 있으면 뜻이 없다.
	assert.equal(
		composerDayHref(7, day, { period: '7', userId: null, includeMentees: true }),
		'/stat/history?start=2019-03-05&end=2019-03-05&composer_id=7'
	);
	// 전체 기록 줄의 날짜: 지기 없이 부른다.
	assert.equal(
		composerDayHref(7, day),
		'/stat/history?start=2019-03-05&end=2019-03-05&composer_id=7'
	);

	// 날짜가 없으면 링크도 없다.
	for (const missing of ['', null, undefined]) {
		assert.equal(composerDayHref(7, missing, SEMESTER), '', String(missing));
		assert.equal(composerDayHref(7, missing, mentees), '', String(missing));
	}

	// 선곡 기록은 그 하루의 직접 지정으로 읽는다.
	const opened = read(composerDayHref(7, day, mentees));
	assert.equal(opened.period, 'custom');
	assert.equal(opened.start, day);
	assert.equal(opened.end, day);
	assert.deepEqual(opened.targets, [{ param: 'composer_id', id: '7' }]);
	assert.equal(opened.userId, '12');
	assert.equal(opened.includeMentees, true);
	const whole = read(composerDayHref(7, day));
	assert.equal(whole.period, 'custom');
	assert.equal(whole.start, day);
	assert.equal(whole.end, day);
	assert.equal(whole.userId, null);
	assert.equal(whole.includeMentees, false);
});

test('the 신청곡 tile opens this composer’s 신청곡만, in the same 기간 and 지기', () => {
	const read = (href) => readHistoryQuery(new URL(href, 'http://x').searchParams);
	const composer = [{ param: 'composer_id', id: '7' }];

	const whole = composerRequestedHref(7);
	assert.equal(whole, '/stat/history?period=all&requested=true&composer_id=7');
	assert.equal(read(whole).period, 'all');
	assert.equal(read(whole).userId, null);
	assert.equal(read(whole).requested, 'true');
	assert.deepEqual(read(whole).targets, composer);

	const member = { period: '7', userId: '12', includeMentees: true };
	const semester = composerRequestedHref(7, member);
	assert.equal(
		semester,
		'/stat/history?semester_id=7&user_id=12&include_mentees=true&requested=true&composer_id=7'
	);
	assert.equal(read(semester).period, '7');
	assert.equal(read(semester).userId, '12');
	assert.equal(read(semester).includeMentees, true);
	assert.equal(read(semester).requested, 'true');
	assert.deepEqual(read(semester).targets, composer);

	const range = composerRequestedHref(7, RANGE);
	assert.equal(range, '/stat/history?start=2025-10-01&end=2025-11-30&requested=true&composer_id=7');
	assert.deepEqual(
		[read(range).period, read(range).start, read(range).end],
		['custom', '2025-10-01', '2025-11-30']
	);
	assert.equal(read(range).requested, 'true');
	assert.deepEqual(read(range).targets, composer);

	// 이번 학기는 선곡 기록의 기본값이라 기간 키를 남기지 않는다(composerHistoryHref 와 같다).
	const current = composerRequestedHref(7, { period: 'current' });
	assert.equal(current, '/stat/history?requested=true&composer_id=7');
	assert.equal(read(current).period, 'current');
	assert.equal(read(current).requested, 'true');

	// 같은 목록에서 신청곡만 더 거른 것이다.
	for (const filter of [undefined, member, RANGE, SEMESTER]) {
		const plain = read(composerHistoryHref(7, [], filter));
		assert.deepEqual(read(composerRequestedHref(7, filter)), { ...plain, requested: 'true' });
	}
});

test('학기별 선곡 links clip to the period the answer applied', () => {
	// 직접 지정 2025-10-01 ~ 2025-11-30: 학기 버킷 하나, 그 범위로 줄인 날짜로 연다.
	const timeline = {
		filters: { bucket: 'semester', start: '2025-10-01', end: '2025-11-30' },
		labels: ['2025-2']
	};
	const semesters = [{ id: 1, year: 2025, semester_num: 2 }];
	assert.deepEqual(composerSemesterLinks('4', timeline, semesters, RANGE), [
		'/stat/history?start=2025-10-01&end=2025-11-30&composer_id=4'
	]);
	// 학기 하나: 줄지 않은 버킷은 그 학기(semester_id)로 연다.
	const whole = {
		filters: { bucket: 'semester', start: '2025-09-01', end: '2026-02-28' },
		labels: ['2025-2']
	};
	assert.deepEqual(composerSemesterLinks('4', whole, semesters, { period: '1' }), [
		'/stat/history?semester_id=1&composer_id=4'
	]);
});

test('월별 선곡 links open each month, clipped to the period the answer applied', () => {
	const semesters = [{ id: 1, year: 2025, semester_num: 2 }];
	const months = {
		filters: { bucket: 'month', start: '2025-09-01', end: '2026-02-28' },
		labels: ['2025-10']
	};
	assert.deepEqual(composerSemesterLinks('4', months, semesters, { period: '1' }), [
		'/stat/history?start=2025-10-01&end=2025-10-31&composer_id=4'
	]);
	// 직접 지정 2025-10-15 ~ 2025-11-20: 처음과 끝 달은 그 범위로 줄인다.
	const clipped = {
		filters: { bucket: 'month', start: '2025-10-15', end: '2025-11-20' },
		labels: ['2025-10', '2025-11']
	};
	assert.deepEqual(
		composerSemesterLinks('4', clipped, semesters, {
			period: 'custom',
			start: '2025-10-15',
			end: '2025-11-20'
		}),
		[
			'/stat/history?start=2025-10-15&end=2025-10-31&composer_id=4',
			'/stat/history?start=2025-11-01&end=2025-11-20&composer_id=4'
		]
	);
});

const NONE = { userId: null, includeMentees: false };
const MEMBER = { period: '7', userId: '12', includeMentees: false };
const MENTEES = { period: '7', userId: '12', includeMentees: true };

test('the 지기 reads from user_id and include_mentees, and defaults to 전체 지기', () => {
	assert.deepEqual(readComposerMember(query('user_id=12&include_mentees=true')), {
		userId: '12',
		includeMentees: true
	});
	assert.deepEqual(readComposerMember(query('semester_id=7&user_id=12')), {
		userId: '12',
		includeMentees: false
	});
	assert.deepEqual(readComposerMember(query('user_id=12&include_mentees=1')), {
		userId: '12',
		includeMentees: false
	});
	// 견습 포함은 지기를 고른 때만 뜻이 있다.
	for (const bad of [
		'',
		'include_mentees=true',
		'user_id=0&include_mentees=true',
		'user_id=abc',
		'user_id=1.5',
		'user_id=-3',
		'user_id='
	]) {
		assert.deepEqual(readComposerMember(query(bad)), NONE, bad);
	}
});

test('writing the 지기 round-trips, keeps other keys, and 전체 지기 writes nothing', () => {
	for (const member of [
		NONE,
		{ userId: '12', includeMentees: false },
		{ userId: '12', includeMentees: true }
	]) {
		const params = query('');
		writeComposerMember(params, member);
		assert.deepEqual(readComposerMember(params), member, params.toString());
	}
	const params = query('semester_id=7&user_id=3&include_mentees=true');
	writeComposerMember(params, { userId: '12', includeMentees: false });
	assert.equal(params.toString(), 'semester_id=7&user_id=12');
	writeComposerMember(params, NONE);
	assert.equal(params.toString(), 'semester_id=7');
	// 견습 포함만으로는 아무것도 남기지 않는다.
	writeComposerMember(params, { userId: null, includeMentees: true });
	assert.equal(params.toString(), 'semester_id=7');
	writeComposerMember(params);
	assert.equal(params.toString(), 'semester_id=7');
});

test('composerHref adds the 지기 after the period', () => {
	assert.equal(
		composerHref(5, { period: '7', userId: '12', includeMentees: true }),
		'/stat/composer/5?semester_id=7&user_id=12&include_mentees=true'
	);
	assert.equal(composerHref(5, MEMBER), '/stat/composer/5?semester_id=7&user_id=12');
	assert.equal(composerHref(5, { period: 'all', userId: '12' }), '/stat/composer/5?user_id=12');
	// 전체 지기면 오늘의 URL 그대로(통계의 전체 보기가 넘기는 값).
	assert.equal(
		composerHref(5, { period: '7', userId: null, includeMentees: true }),
		'/stat/composer/5?semester_id=7'
	);
	const read = new URL(
		composerHref(5, { ...RANGE, userId: '12', includeMentees: true }),
		'http://x'
	).searchParams;
	assert.deepEqual(readComposerPeriod(read), RANGE);
	assert.deepEqual(readComposerMember(read), { userId: '12', includeMentees: true });
});

test('the request sends user_id, and include_mentees only with a 지기', () => {
	assert.deepEqual(composerMemberParams(NONE), {});
	assert.deepEqual(composerMemberParams({}), {});
	assert.deepEqual(composerMemberParams({ userId: null, includeMentees: true }), {});
	assert.deepEqual(composerMemberParams(MEMBER), { user_id: '12' });
	assert.deepEqual(composerMemberParams(MENTEES), { user_id: '12', include_mentees: 'true' });
});

test('links keep the 지기: 통계 opens its 개인 view, 선곡 기록 opens with that 지기', () => {
	assert.equal(composerStatHref(MEMBER), '/stat?semester_id=7&scope=individual&user_id=12');
	assert.equal(
		composerStatHref(MENTEES),
		'/stat?semester_id=7&scope=individual&user_id=12&include_mentees=true'
	);
	assert.equal(
		composerStatHref({ period: 'all', userId: '12' }),
		'/stat?period=all&scope=individual&user_id=12'
	);

	assert.equal(
		composerHistoryHref(7, [], MENTEES),
		'/stat/history?semester_id=7&user_id=12&include_mentees=true&composer_id=7'
	);
	const read = readHistoryQuery(
		new URL(composerHistoryHref(7, [], MENTEES), 'http://x').searchParams
	);
	assert.equal(read.userId, '12');
	assert.equal(read.includeMentees, true);
	assert.deepEqual(read.targets, [{ param: 'composer_id', id: '7' }]);

	assert.equal(composerWorkHref(11, MEMBER), '/stat/history?semester_id=7&user_id=12&music_id=11');
	assert.deepEqual(composerRankLinks(7, 'soloists', { items: [{ id: 2, name: 'a' }] }, MENTEES), [
		'/stat/history?semester_id=7&user_id=12&include_mentees=true&composer_id=7&player_id=2'
	]);
	assert.deepEqual(composerRankLinks(7, 'conductors', { items: [{ id: 5, name: 'b' }] }, MEMBER), [
		'/stat/history?semester_id=7&user_id=12&composer_id=7&conductor_id=5'
	]);

	const timeline = {
		filters: { bucket: 'semester', user_id: 12 },
		labels: ['2024-1', '2025-2']
	};
	const semesters = [{ id: 1, year: 2025, semester_num: 2 }];
	assert.deepEqual(composerSemesterLinks('4', timeline, semesters, { ...MENTEES, period: 'all' }), [
		'/stat/history?start=2024-03-01&end=2024-08-31&user_id=12&include_mentees=true&composer_id=4',
		'/stat/history?semester_id=1&user_id=12&include_mentees=true&composer_id=4'
	]);
});

test('견습 포함 without a 지기 does not reach any link', () => {
	const stray = { period: '7', userId: null, includeMentees: true };
	assert.equal(composerStatHref(stray), '/stat?semester_id=7');
	assert.equal(composerHistoryHref(7, [], stray), '/stat/history?semester_id=7&composer_id=7');
	assert.equal(composerWorkHref(11, stray), '/stat/history?semester_id=7&music_id=11');
});

test('the date tiles get the whole record under them, except in the whole-record view', () => {
	const whole = { date_start: '2019-03-05', date_end: '2026-10-20' };
	const texts = { start: '전체 기록 2019-03-05', end: '전체 기록 2026-10-20' };
	assert.equal(composerWholeDates({ period: 'all' }, whole), null);
	assert.equal(
		composerWholeDates({ period: 'all', userId: null, includeMentees: true }, whole),
		null
	);
	// 날짜가 둘 다 빈 직접 지정은 기간 없이 부르므로 전체 기간과 같다.
	assert.equal(composerWholeDates({ period: 'custom', start: '', end: '' }, whole), null);
	for (const missing of [null, undefined]) {
		assert.equal(composerWholeDates({ period: '7' }, missing), null);
	}
	assert.deepEqual(composerWholeDates({ period: '7' }, whole), texts);
	assert.deepEqual(composerWholeDates({ period: 'current' }, whole), texts);
	assert.deepEqual(
		composerWholeDates({ period: 'custom', start: '2025-03-01', end: '' }, whole),
		texts
	);
	assert.deepEqual(composerWholeDates({ period: 'all', userId: '12' }, whole), texts);
	assert.deepEqual(
		composerWholeDates({ period: '7' }, { date_start: null, date_end: '2026-10-20' }),
		{
			start: '',
			end: '전체 기록 2026-10-20'
		}
	);
	assert.deepEqual(
		composerWholeDates({ period: '7' }, { date_start: '2019-03-05', date_end: null }),
		{
			start: '전체 기록 2019-03-05',
			end: ''
		}
	);

	assert.equal(composerIsWholeRecord({ period: 'all' }), true);
	assert.equal(composerIsWholeRecord({ period: 'custom', start: '', end: '2026-01-01' }), false);
	assert.equal(composerIsWholeRecord({ period: 'all', userId: '12' }), false);
	assert.equal(composerIsWholeRecord({ period: '7' }), false);
});

// stats/composers 의 답(많은 순, 같으면 이름·id 순).
const ranking = (total, counts) => ({
	total_plays: total,
	items: counts.map(([id, count]) => ({ id, name: `작곡가 ${id}`, count }))
});
const SEM2 = ranking(222, [
	[1, 39],
	[8, 34],
	[4, 32],
	[2, 19],
	[6, 18],
	[7, 18],
	[10, 18],
	[3, 16],
	[9, 16],
	[5, 12]
]);

test('rank note: first place and its share of the period', () => {
	assert.equal(
		composerRankNote(SEM2, '1', 39),
		'많이 튼 작곡가 1위 · 이 기간 선곡 222곡 중 39곡 (17.6%)'
	);
	assert.equal(
		composerRankNote(SEM2, 4, 32),
		'많이 튼 작곡가 3위 · 이 기간 선곡 222곡 중 32곡 (14.4%)'
	);
	// 마지막 자리도 다른 작곡가와 같지 않으면 '공동'이 없다
	assert.equal(
		composerRankNote(SEM2, '5', 12),
		'많이 튼 작곡가 10위 · 이 기간 선곡 222곡 중 12곡 (5.4%)'
	);
});

test('rank note: the same count is the same rank, 공동', () => {
	for (const id of ['6', '7', '10']) {
		assert.equal(
			composerRankNote(SEM2, id, 18),
			'많이 튼 작곡가 공동 5위 · 이 기간 선곡 222곡 중 18곡 (8.1%)'
		);
	}
	assert.equal(
		composerRankNote(SEM2, '9', 16),
		'많이 튼 작곡가 공동 8위 · 이 기간 선곡 222곡 중 16곡 (7.2%)'
	);
});

test('rank note: counts get thousands separators', () => {
	const whole = ranking(1970, [
		[1, 1234],
		[2, 736]
	]);
	assert.equal(
		composerRankNote(whole, '1', 1234),
		'많이 튼 작곡가 1위 · 이 기간 선곡 1,970곡 중 1,234곡 (62.6%)'
	);
});

// 모든 작곡가(limit=all)의 답: id 1000 + i 가 i 번째, 횟수는 300 - i(모두 다르다). tie 의 차례는 앞 차례와
// 같은 횟수.
const LONG = (total, length, tie = -1) =>
	ranking(
		total,
		Array.from({ length }, (_, i) => [1000 + i, i === tie ? 300 - (i - 1) : 300 - i])
	);

test('rank note: the whole list is asked for, so a place past 100 is the real one', () => {
	assert.equal(RANK_LIMIT, 'all');
	assert.equal(
		composerRankNote(LONG(2891, 150), '1139', 161),
		'많이 튼 작곡가 140위 · 이 기간 선곡 2,891곡 중 161곡 (5.6%)'
	);
	// 앞 차례와 같은 횟수면 공동, 그 앞 차례의 순위(통계의 표와 같은 경쟁 순위)
	assert.equal(
		composerRankNote(LONG(2891, 150, 139), '1139', 162),
		'많이 튼 작곡가 공동 139위 · 이 기간 선곡 2,891곡 중 162곡 (5.6%)'
	);
	assert.equal(
		composerRankNote(LONG(2891, 150, 139), '1138', 162),
		'많이 튼 작곡가 공동 139위 · 이 기간 선곡 2,891곡 중 162곡 (5.6%)'
	);
	// 횟수는 목록의 것이다(요약의 plays 가 아니다)
	assert.equal(
		composerRankNote(LONG(2891, 150), '1149', 3),
		'많이 튼 작곡가 150위 · 이 기간 선곡 2,891곡 중 151곡 (5.2%)'
	);
	// 다 찬 목록에 없어도 '100위 밖'이 아니다: 요약과 어긋난 답이라 줄이 없다
	assert.equal(composerRankNote(LONG(2891, 150), '1', 3), '');
	assert.equal(composerRankNote(LONG(2891, 100), '1', 3), '');
});

test('rank note: no line when the answer disagrees or there is nothing to rank', () => {
	// 짧은 목록에 없다(요약과 어긋난 답)
	assert.equal(composerRankNote(SEM2, '42', 3), '');
	assert.equal(composerRankNote(SEM2, '1', 0), '');
	assert.equal(composerRankNote(SEM2, '1', null), '');
	assert.equal(composerRankNote(SEM2, '1', undefined), '');
	assert.equal(composerRankNote(null, '1', 39), '');
	assert.equal(composerRankNote(undefined, '1', 39), '');
	assert.equal(composerRankNote(ranking(0, []), '1', 39), '');
	assert.equal(composerRankNote({ items: SEM2.items }, '1', 39), '');
	assert.equal(composerRankNote(SEM2, null, 39), '');
	// id 가 없는 항목은 어느 작곡가와도 맞지 않는다
	assert.equal(
		composerRankNote({ total_plays: 5, items: [{ id: null, name: '', count: 5 }] }, 'null', 5),
		''
	);
});

test("rank lead: the line's opening, the words that link to 통계's 많이 튼 작곡가 table", () => {
	assert.equal(composerRankLead(SEM2, '1'), '많이 튼 작곡가 1위');
	assert.equal(composerRankLead(SEM2, 4), '많이 튼 작곡가 3위');
	assert.equal(composerRankLead(SEM2, '7'), '많이 튼 작곡가 공동 5위');
	assert.equal(composerRankLead(SEM2, '9'), '많이 튼 작곡가 공동 8위');
	// 목록에 없거나(짧은 목록, 요약과 어긋난 답) 물을 것이 없으면 링크가 없다
	assert.equal(composerRankLead(SEM2, '42'), '');
	assert.equal(composerRankLead(SEM2, null), '');
	assert.equal(composerRankLead(null, '1'), '');
	assert.equal(composerRankLead(undefined, '1'), '');
	assert.equal(composerRankLead(ranking(0, []), '1'), '');
	assert.equal(
		composerRankLead({ total_plays: 5, items: [{ id: null, name: '', count: 5 }] }, 'null'),
		''
	);
});

test("rank lead: only a place in 통계's table of 100 rows has a lead", () => {
	// 140위: 표에 없으니 링크가 없고, 줄은 글 그대로
	assert.equal(composerRankLead(LONG(2891, 150), '1139'), '');
	assert.equal(composerRankLead(LONG(2891, 150, 139), '1139'), '');
	assert.equal(
		composerRankNote(LONG(2891, 150), '1139', 161).startsWith('많이 튼 작곡가 140위 · '),
		true
	);
	// 100번째 행은 표에 있다. 101번째와 같은 횟수로 묶여도 그렇다
	assert.equal(composerRankLead(LONG(2891, 150), '1099'), '많이 튼 작곡가 100위');
	assert.equal(composerRankLead(LONG(2891, 150, 100), '1099'), '많이 튼 작곡가 공동 100위');
	// 101번째는 100번째와 같은 '공동 100위'여도 표에 없다
	assert.equal(composerRankLead(LONG(2891, 150, 100), '1100'), '');
	assert.equal(
		composerRankNote(LONG(2891, 150, 100), '1100', 200).startsWith('많이 튼 작곡가 공동 100위 · '),
		true
	);
	assert.equal(composerRankLead(LONG(2891, 150), '1000'), '많이 튼 작곡가 1위');
});

test('rank lead: every rank note starts with its lead', () => {
	const cases = [
		[SEM2, '1', 39],
		[SEM2, 4, 32],
		[SEM2, '5', 12],
		[SEM2, '6', 18],
		[SEM2, '9', 16],
		[
			ranking(1970, [
				[1, 1234],
				[2, 736]
			]),
			'1',
			1234
		]
	];
	for (const [envelope, id, plays] of cases) {
		const lead = composerRankLead(envelope, id);
		const note = composerRankNote(envelope, id, plays);
		assert.ok(lead && note, `${id}: both non-empty`);
		assert.ok(note.startsWith(lead), `${note} starts with ${lead}`);
		// 지난 학기 자리가 붙어도 첫머리는 같다
		const withPrevious = composerRankNote(
			envelope,
			id,
			plays,
			ranking(180, [
				[4, 30],
				[1, 21]
			])
		);
		assert.ok(withPrevious.startsWith(lead), `${withPrevious} starts with ${lead}`);
	}
});

// 지난 학기(같은 지기)의 stats/composers 답.
const SEM1 = ranking(180, [
	[4, 30],
	[8, 25],
	[1, 21],
	[2, 15],
	[6, 12],
	[3, 12],
	[5, 8]
]);

test("rank note: the previous 학기's place follows the current one", () => {
	assert.equal(
		composerRankNote(SEM2, '1', 39, SEM1),
		'많이 튼 작곡가 1위 (지난 학기 3위) · 이 기간 선곡 222곡 중 39곡 (17.6%)'
	);
	// 지난 학기의 같은 횟수는 같은 순위, '공동'
	assert.equal(
		composerRankNote(SEM2, 6, 18, SEM1),
		'많이 튼 작곡가 공동 5위 (지난 학기 공동 5위) · 이 기간 선곡 222곡 중 18곡 (8.1%)'
	);
	assert.equal(
		composerRankNote(SEM2, '3', 16, SEM1),
		'많이 튼 작곡가 공동 8위 (지난 학기 공동 5위) · 이 기간 선곡 222곡 중 16곡 (7.2%)'
	);
});

test("rank note: last 학기's real place past 100, or 틀지 않음 when absent from its list", () => {
	assert.equal(
		composerRankNote(SEM2, '7', 18, SEM1),
		'많이 튼 작곡가 공동 5위 (지난 학기에는 틀지 않음) · 이 기간 선곡 222곡 중 18곡 (8.1%)'
	);
	assert.equal(
		composerRankNote(LONG(2891, 150), '1139', 161, LONG(3000, 230)),
		'많이 튼 작곡가 140위 (지난 학기 140위) · 이 기간 선곡 2,891곡 중 161곡 (5.6%)'
	);
	const previous = ranking(
		3000,
		Array.from({ length: 230 }, (_, i) => [i === 211 ? 1139 : 5000 + i, 300 - i])
	);
	assert.equal(
		composerRankNote(LONG(2891, 150), '1139', 161, previous),
		'많이 튼 작곡가 140위 (지난 학기 212위) · 이 기간 선곡 2,891곡 중 161곡 (5.6%)'
	);
	// 다 찬 150개의 목록에 없으면 그 학기에는 틀지 않았다
	assert.equal(
		composerRankNote(SEM2, '1', 39, LONG(1970, 150)),
		'많이 튼 작곡가 1위 (지난 학기에는 틀지 않음) · 이 기간 선곡 222곡 중 39곡 (17.6%)'
	);
	// 지금 100위 밖이어도 지난 학기의 자리가 뒤따른다
	assert.equal(
		composerRankNote(LONG(2891, 150), '1139', 161, SEM1),
		'많이 튼 작곡가 140위 (지난 학기에는 틀지 않음) · 이 기간 선곡 2,891곡 중 161곡 (5.6%)'
	);
	for (const [envelope, id, plays, before] of [
		[LONG(2891, 150), '1139', 161, LONG(1970, 150)],
		[SEM2, '1', 39, LONG(1970, 150)],
		[LONG(2891, 100), '1099', 201, previous]
	]) {
		assert.ok(!composerRankNote(envelope, id, plays, before).includes('위 밖'));
	}
});

test('rank note: no 지난 학기 clause without a previous 학기 with plays', () => {
	const today = '많이 튼 작곡가 1위 · 이 기간 선곡 222곡 중 39곡 (17.6%)';
	assert.equal(composerRankNote(SEM2, '1', 39, null), today);
	assert.equal(composerRankNote(SEM2, '1', 39, undefined), today);
	assert.equal(composerRankNote(SEM2, '1', 39, ranking(0, [])), today);
	assert.equal(composerRankNote(SEM2, '1', 39, { items: SEM1.items }), today);
	// 지금의 답이 없거나 어긋나면 지난 학기가 있어도 줄이 없다
	assert.equal(composerRankNote(null, '1', 39, SEM1), '');
	assert.equal(composerRankNote(ranking(0, []), '1', 39, SEM1), '');
	assert.equal(composerRankNote(SEM2, '42', 3, SEM1), '');
	assert.equal(composerRankNote(SEM2, '1', 0, SEM1), '');
	assert.equal(composerRankNote(SEM2, null, 39, SEM1), '');
});

test("club new: the club first played the composer on or after the view's start", () => {
	const view = {
		filters: { scope: 'all', semester_id: '3', start: '2026-09-01', end: '2026-12-20' }
	};
	assert.equal(composerIsClubNew({ date_start: '2026-09-15' }, view), true);
	assert.equal(composerIsClubNew({ date_start: '2026-09-01' }, view), true);
	assert.equal(composerIsClubNew({ date_start: '2026-03-04' }, view), false);
	assert.equal(composerIsClubNew({ date_start: '2026-08-31' }, view), false);
});

test('club new: false without both dates (전체 기간, a missing or failed answer)', () => {
	const view = { filters: { start: '2026-09-01' } };
	// 전체 기간: 적용된 시작일이 없다
	assert.equal(
		composerIsClubNew({ date_start: '2026-09-15' }, { filters: { scope: 'all' } }),
		false
	);
	assert.equal(composerIsClubNew({ date_start: '2026-09-15' }, { total_plays: 5 }), false);
	assert.equal(composerIsClubNew({ date_start: '2026-09-15' }, null), false);
	assert.equal(composerIsClubNew(null, view), false);
	assert.equal(composerIsClubNew(undefined, view), false);
	assert.equal(composerIsClubNew({}, view), false);
	assert.equal(composerIsClubNew({ date_start: null }, view), false);
	assert.equal(composerIsClubNew({ date_start: '' }, view), false);
	assert.equal(composerIsClubNew({ date_start: '2026-9-15' }, view), false);
	assert.equal(composerIsClubNew({ date_start: '2026-09-15T00:00' }, view), false);
	assert.equal(composerIsClubNew({ date_start: '2026-09-15' }, { filters: { start: '' } }), false);
	assert.equal(
		composerIsClubNew({ date_start: '2026-09-15' }, { filters: { start: 'bad' } }),
		false
	);
});

test("rank note: '(첫 선곡)' in the bracket when the club first played it in this 기간", () => {
	const note = '많이 튼 작곡가 3위 (첫 선곡) · 이 기간 선곡 222곡 중 32곡 (14.4%)';
	assert.equal(composerRankNote(SEM2, 4, 32, null, true), note);
	// 지난 학기 목록에 없어도 '(지난 학기에는 틀지 않음)'이 아니다
	assert.equal(
		composerRankNote(SEM2, '7', 18, SEM1, true).includes('지난 학기에는 틀지 않음'),
		false
	);
	assert.equal(
		composerRankNote(SEM2, '7', 18, SEM1, true),
		'많이 튼 작곡가 공동 5위 (첫 선곡) · 이 기간 선곡 222곡 중 18곡 (8.1%)'
	);
	// 첫머리(통계의 표로 가는 링크)는 그대로다
	assert.ok(composerRankNote(SEM2, 4, 32, null, true).startsWith(composerRankLead(SEM2, 4)));
	assert.ok(
		composerRankNote(LONG(2891, 150), '1139', 161, null, true).startsWith(
			'많이 튼 작곡가 140위 (첫 선곡) · '
		)
	);
	// clubNew 가 아니면 지금 그대로다
	assert.equal(
		composerRankNote(SEM2, 4, 32, null, false),
		'많이 튼 작곡가 3위 · 이 기간 선곡 222곡 중 32곡 (14.4%)'
	);
	// 줄이 없는 답에는 붙일 곳도 없다
	assert.equal(composerRankNote(SEM2, '42', 3, null, true), '');
	assert.equal(composerRankNote(SEM2, '1', 0, null, true), '');
	assert.equal(composerRankNote(null, '1', 39, null, true), '');
});

test("previous rank lead: the 지난 학기 place that links to that 학기's table on 통계", () => {
	assert.equal(composerPreviousRankLead(SEM1, 4), '지난 학기 1위');
	assert.equal(composerPreviousRankLead(SEM1, '1'), '지난 학기 3위');
	assert.equal(composerPreviousRankLead(SEM1, '6'), '지난 학기 공동 5위');
	assert.equal(composerPreviousRankLead(SEM2, '7'), '지난 학기 공동 5위');
	assert.equal(composerPreviousRankLead(SEM2, '1'), '지난 학기 1위');
});

test("previous rank lead: none when the 학기 has no row for it in 통계's table, or no list", () => {
	// 지난 학기에는 틀지 않음(목록에 없다)
	assert.equal(composerPreviousRankLead(SEM1, '7'), '');
	assert.equal(composerPreviousRankLead(LONG(1970, 150), '1'), '');
	// 212위, 140위: 통계의 100행 표에 없다
	assert.equal(composerPreviousRankLead(LONG(3000, 230), '1211'), '');
	assert.equal(composerPreviousRankLead(LONG(1970, 150), '1139'), '');
	// 100번째 행은 표에 있다. 101번째와 묶여도 그렇다. 101번째는 '공동 100위'여도 없다
	assert.equal(composerPreviousRankLead(LONG(1970, 150), '1099'), '지난 학기 100위');
	assert.equal(composerPreviousRankLead(LONG(1970, 150, 100), '1099'), '지난 학기 공동 100위');
	assert.equal(composerPreviousRankLead(LONG(1970, 150, 100), '1100'), '');
	// 앞 학기가 없거나, 아직 없거나, 선곡이 없으면 괄호도 없다
	assert.equal(composerPreviousRankLead(null, '1'), '');
	assert.equal(composerPreviousRankLead(undefined, '1'), '');
	assert.equal(composerPreviousRankLead({ items: SEM1.items }, '4'), '');
	assert.equal(composerPreviousRankLead(ranking(0, []), '4'), '');
	assert.equal(composerPreviousRankLead(SEM1, null), '');
	assert.equal(
		composerPreviousRankLead({ total_plays: 5, items: [{ id: null, name: '', count: 5 }] }, 'null'),
		''
	);
});

test("previous rank lead: the note has ' (<previous lead>)' right after its lead", () => {
	const cases = [
		[SEM2, 4, 32, SEM2],
		[SEM2, '1', 39, SEM1],
		[SEM2, 6, 18, SEM1],
		[SEM2, '3', 16, SEM1],
		[LONG(2891, 150), '1099', 201, LONG(1970, 150, 100)]
	];
	for (const [envelope, id, plays, previous] of cases) {
		const lead = composerRankLead(envelope, id);
		const previousLead = composerPreviousRankLead(previous, id);
		const note = composerRankNote(envelope, id, plays, previous);
		assert.ok(lead && previousLead, `${id}: both leads non-empty`);
		assert.ok(
			note.startsWith(`${lead} (${previousLead}) · `),
			`${note} starts with ${lead} (${previousLead})`
		);
	}
	assert.equal(
		composerRankNote(SEM2, 4, 32, SEM2).slice(composerRankLead(SEM2, 4).length),
		` (${composerPreviousRankLead(SEM2, 4)}) · 이 기간 선곡 222곡 중 32곡 (14.4%)`
	);
});

test('composerEmptyText: 지기를 고르지 않으면 오늘의 말이고 지기 버튼은 없다', () => {
	assert.deepEqual(composerEmptyText({ period: 'all', userId: null }, null), {
		text: '아직 이 작곡가의 곡을 튼 적이 없습니다.',
		widenMember: false,
		widenMentees: false,
		widenPeriod: false
	});
	assert.deepEqual(composerEmptyText({ period: '12', userId: null }, 12), {
		text: '이 기간에는 이 작곡가의 곡을 튼 적이 없습니다.',
		widenMember: false,
		widenMentees: false,
		widenPeriod: true
	});
	assert.deepEqual(composerEmptyText({ period: 'current' }, undefined), {
		text: '이 기간에는 이 작곡가의 곡을 튼 적이 없습니다.',
		widenMember: false,
		widenMentees: false,
		widenPeriod: true
	});
});

test('composerEmptyText: 지기를 골랐고 클럽이 튼 적이 있으면 그 수와 지기 버튼', () => {
	assert.deepEqual(composerEmptyText({ period: '12', userId: '7' }, 12), {
		text: '이 기간에는 이 지기가 이 작곡가의 곡을 튼 적이 없습니다 · 클럽 전체 12곡',
		widenMember: true,
		widenMentees: false,
		widenPeriod: true
	});
	assert.deepEqual(composerEmptyText({ period: 'all', userId: 7 }, 1234), {
		text: `아직 이 지기가 이 작곡가의 곡을 튼 적이 없습니다 · 클럽 전체 ${(1234).toLocaleString()}곡`,
		widenMember: true,
		widenMentees: false,
		widenPeriod: false
	});
	assert.equal(
		composerEmptyText({ period: 'custom', userId: '7' }, 1).text,
		'이 기간에는 이 지기가 이 작곡가의 곡을 튼 적이 없습니다 · 클럽 전체 1곡'
	);
});

test('composerEmptyText: 클럽 수를 모르면 수 없이 지기 버튼, 클럽도 0이면 오늘의 말', () => {
	for (const unknown of [null, undefined]) {
		assert.deepEqual(composerEmptyText({ period: '12', userId: '7' }, unknown), {
			text: '이 기간에는 이 지기가 이 작곡가의 곡을 튼 적이 없습니다.',
			widenMember: true,
			widenMentees: false,
			widenPeriod: true
		});
		assert.deepEqual(composerEmptyText({ period: 'all', userId: '7' }, unknown), {
			text: '아직 이 지기가 이 작곡가의 곡을 튼 적이 없습니다.',
			widenMember: true,
			widenMentees: false,
			widenPeriod: false
		});
	}
	assert.deepEqual(composerEmptyText({ period: '12', userId: '7' }, 0), {
		text: '이 기간에는 이 지기가 이 작곡가의 곡을 튼 적이 없습니다.',
		widenMember: false,
		widenMentees: false,
		widenPeriod: true
	});
	assert.deepEqual(composerEmptyText({ period: 'all', userId: '7' }, 0), {
		text: '아직 이 지기가 이 작곡가의 곡을 튼 적이 없습니다.',
		widenMember: false,
		widenMentees: false,
		widenPeriod: false
	});
});

test('composerEmptyText: 견습으로 튼 곡이 있으면 그 수를 클럽 수 앞에 넣고 견습 버튼', () => {
	const club = (1268).toLocaleString();
	assert.deepEqual(
		composerEmptyText({ period: '4', userId: '7', includeMentees: false }, 1268, 100),
		{
			text: `이 기간에는 이 지기가 이 작곡가의 곡을 튼 적이 없습니다 · 견습으로 100곡 · 클럽 전체 ${club}곡`,
			widenMember: true,
			widenMentees: true,
			widenPeriod: true
		}
	);
	for (const unknown of [null, undefined]) {
		assert.deepEqual(composerEmptyText({ period: '4', userId: 7 }, unknown, 100), {
			text: '이 기간에는 이 지기가 이 작곡가의 곡을 튼 적이 없습니다 · 견습으로 100곡.',
			widenMember: true,
			widenMentees: true,
			widenPeriod: true
		});
	}
	assert.deepEqual(composerEmptyText({ period: 'all', userId: '7' }, 1268, 1234), {
		text: `아직 이 지기가 이 작곡가의 곡을 튼 적이 없습니다 · 견습으로 ${(1234).toLocaleString()}곡 · 클럽 전체 ${club}곡`,
		widenMember: true,
		widenMentees: true,
		widenPeriod: false
	});
});

test('composerEmptyText: 견습 수가 0·모름이면 오늘의 말, 견습 포함이 켜져 있으면 견습 수 없이 지기·견습으로', () => {
	const today = {
		text: `이 기간에는 이 지기가 이 작곡가의 곡을 튼 적이 없습니다 · 클럽 전체 ${(1268).toLocaleString()}곡`,
		widenMember: true,
		widenMentees: false,
		widenPeriod: true
	};
	for (const mentee of [0, null, undefined])
		assert.deepEqual(composerEmptyText({ period: '4', userId: '7' }, 1268, mentee), today);
	// 견습 포함이면 견습 수와 단추는 없고, 말이 견습으로 든 타임까지 센 것을 말한다(통계와 같다).
	assert.deepEqual(
		composerEmptyText({ period: '4', userId: '7', includeMentees: true }, 1268, 100),
		{
			...today,
			text: `이 기간에는 이 지기가 지기·견습으로 이 작곡가의 곡을 튼 적이 없습니다 · 클럽 전체 ${(1268).toLocaleString()}곡`
		}
	);
	assert.deepEqual(composerEmptyText({ period: 'all', userId: '7', includeMentees: true }, 0, 5), {
		text: '아직 이 지기가 지기·견습으로 이 작곡가의 곡을 튼 적이 없습니다.',
		widenMember: false,
		widenMentees: false,
		widenPeriod: false
	});
});

test('composerEmptyText: 견습 포함이면 지기·견습으로가 이 지기가 바로 뒤, 요일·타임 앞에 온다', () => {
	const member = { period: '4', userId: '7', weekday: '5', slot: '3' };
	const counts = [25, 4, 9, undefined, 12, 6];
	const plain = composerEmptyText(member, ...counts);
	assert.equal(
		plain.text,
		'이 기간에는 이 지기가 토요일 3타임에 이 작곡가의 곡을 튼 적이 없습니다 · 모든 요일 12곡 · 모든 타임 6곡' +
			' · 견습으로 4곡 · 전체 기간 9곡 · 클럽 전체 25곡'
	);
	assert.deepEqual(composerEmptyText({ ...member, includeMentees: true }, ...counts), {
		...plain,
		widenMentees: false,
		text:
			'이 기간에는 이 지기가 지기·견습으로 토요일 3타임에 이 작곡가의 곡을 튼 적이 없습니다 · 모든 요일 12곡' +
			' · 모든 타임 6곡 · 전체 기간 9곡 · 클럽 전체 25곡'
	});
	// 신청곡만이면 '신청곡을', 전체 기간이면 앞말 없이
	assert.equal(
		composerEmptyText(
			{ period: 'all', userId: '7', includeMentees: true, requested: 'true', slot: '3' },
			25
		).text,
		'이 지기가 지기·견습으로 3타임에 이 작곡가의 신청곡을 튼 적이 없습니다 · 클럽 전체 25곡'
	);
	// 전체 지기면 견습 포함이어도 말은 그대로다.
	assert.equal(
		composerEmptyText({ period: '4', userId: null, includeMentees: true, weekday: '5' }, null).text,
		'이 기간에는 토요일에 이 작곡가의 곡을 튼 적이 없습니다.'
	);
});

test('composerEmptyText: 전체 지기면 견습 버튼이 없다', () => {
	assert.deepEqual(composerEmptyText({ period: '4', userId: null }, 1268, 100), {
		text: '이 기간에는 이 작곡가의 곡을 튼 적이 없습니다.',
		widenMember: false,
		widenMentees: false,
		widenPeriod: true
	});
});

test('composerEmptyText: 전체 기간에서 보기가 열 수를 알면 그 수, 전체 지기면 마지막에 마침표 없이', () => {
	assert.deepEqual(composerEmptyText({ period: '4', userId: null }, null, undefined, 52), {
		text: '이 기간에는 이 작곡가의 곡을 튼 적이 없습니다 · 전체 기간 52곡',
		widenMember: false,
		widenMentees: false,
		widenPeriod: true
	});
	assert.deepEqual(
		composerEmptyText({ period: 'custom', start: '2026-03-01', end: '' }, null, null, 1234),
		{
			text: `이 기간에는 이 작곡가의 곡을 튼 적이 없습니다 · 전체 기간 ${(1234).toLocaleString()}곡`,
			widenMember: false,
			widenMentees: false,
			widenPeriod: true
		}
	);
});

test('composerEmptyText: 개인이면 전체 기간 수를 견습 수 뒤, 클럽 수 앞에 넣는다', () => {
	assert.deepEqual(composerEmptyText({ period: '4', userId: '7' }, 52, 3, 20), {
		text: '이 기간에는 이 지기가 이 작곡가의 곡을 튼 적이 없습니다 · 견습으로 3곡 · 전체 기간 20곡 · 클럽 전체 52곡',
		widenMember: true,
		widenMentees: true,
		widenPeriod: true
	});
	assert.deepEqual(composerEmptyText({ period: 'current', userId: 7 }, 0, 0, 20), {
		text: '이 기간에는 이 지기가 이 작곡가의 곡을 튼 적이 없습니다 · 전체 기간 20곡',
		widenMember: false,
		widenMentees: false,
		widenPeriod: true
	});
	// 클럽 수를 모르면 전체 기간 수로 끝난다(마침표 없이).
	assert.equal(
		composerEmptyText({ period: '4', userId: '7' }, null, 3, 20).text,
		'이 기간에는 이 지기가 이 작곡가의 곡을 튼 적이 없습니다 · 견습으로 3곡 · 전체 기간 20곡'
	);
	// 견습 포함이 켜져 있으면 그 수는 견습으로 든 타임까지 센 것이고, 견습 수는 없다.
	assert.deepEqual(
		composerEmptyText({ period: '4', userId: '7', includeMentees: true }, 52, 3, 20),
		{
			text: '이 기간에는 이 지기가 지기·견습으로 이 작곡가의 곡을 튼 적이 없습니다 · 전체 기간 20곡 · 클럽 전체 52곡',
			widenMember: true,
			widenMentees: false,
			widenPeriod: true
		}
	);
});

test('composerEmptyText: 전체 기간도 0 곡이면 그 단추가 없고, 전체 지기면 아직 …', () => {
	assert.deepEqual(composerEmptyText({ period: '4', userId: null }, null, undefined, 0), {
		text: '아직 이 작곡가의 곡을 튼 적이 없습니다.',
		widenMember: false,
		widenMentees: false,
		widenPeriod: false
	});
	assert.deepEqual(composerEmptyText({ period: 'custom', end: '2026-06-30' }, null, null, 0), {
		text: '아직 이 작곡가의 곡을 튼 적이 없습니다.',
		widenMember: false,
		widenMentees: false,
		widenPeriod: false
	});
	// 개인은 오늘의 말 그대로다: 견습으로만 튼 지기면 견습 수와 클럽 수만.
	assert.deepEqual(composerEmptyText({ period: '4', userId: '7' }, 1268, 100, 0), {
		text: `이 기간에는 이 지기가 이 작곡가의 곡을 튼 적이 없습니다 · 견습으로 100곡 · 클럽 전체 ${(1268).toLocaleString()}곡`,
		widenMember: true,
		widenMentees: true,
		widenPeriod: false
	});
	assert.deepEqual(composerEmptyText({ period: '4', userId: '7' }, 0, 0, 0), {
		text: '이 기간에는 이 지기가 이 작곡가의 곡을 튼 적이 없습니다.',
		widenMember: false,
		widenMentees: false,
		widenPeriod: false
	});
});

test('composerEmptyText: 전체 기간 수를 모르면(불러오는 중·실패) 오늘의 말과 단추', () => {
	for (const unknown of [null, undefined]) {
		assert.deepEqual(composerEmptyText({ period: '4', userId: null }, null, null, unknown), {
			text: '이 기간에는 이 작곡가의 곡을 튼 적이 없습니다.',
			widenMember: false,
			widenMentees: false,
			widenPeriod: true
		});
		assert.deepEqual(composerEmptyText({ period: '4', userId: '7' }, 52, 3, unknown), {
			text: '이 기간에는 이 지기가 이 작곡가의 곡을 튼 적이 없습니다 · 견습으로 3곡 · 클럽 전체 52곡',
			widenMember: true,
			widenMentees: true,
			widenPeriod: true
		});
	}
});

test('composerEmptyText: 전체 기간이나 날짜가 빈 직접 지정이면 수와 상관없이 기간 단추도 수도 없다', () => {
	for (const whole of [52, 0, null, undefined]) {
		assert.deepEqual(composerEmptyText({ period: 'all', userId: null }, null, null, whole), {
			text: '아직 이 작곡가의 곡을 튼 적이 없습니다.',
			widenMember: false,
			widenMentees: false,
			widenPeriod: false
		});
		assert.deepEqual(
			composerEmptyText({ period: 'custom', start: '', end: '' }, null, null, whole),
			{
				text: '이 기간에는 이 작곡가의 곡을 튼 적이 없습니다.',
				widenMember: false,
				widenMentees: false,
				widenPeriod: false
			}
		);
		assert.deepEqual(composerEmptyText({ period: 'all', userId: '7' }, 52, 3, whole), {
			text: '아직 이 지기가 이 작곡가의 곡을 튼 적이 없습니다 · 견습으로 3곡 · 클럽 전체 52곡',
			widenMember: true,
			widenMentees: true,
			widenPeriod: false
		});
	}
});
test('composerEmptyText: 시작 전 학기면 아직 시작하지 않은 학기이고 전체 기간 수만, 지기·견습 단추는 없다', () => {
	// 전체 지기
	assert.deepEqual(
		composerEmptyText({ period: '5', userId: null, upcoming: true }, null, undefined, 1734),
		{
			text: `아직 시작하지 않은 학기입니다 · 전체 기간 ${(1734).toLocaleString()}곡`,
			widenMember: false,
			widenMentees: false,
			widenPeriod: true
		}
	);
	// 고른 지기: 클럽·견습 수를 알아도 넣지 않고 단추도 없다.
	assert.deepEqual(composerEmptyText({ period: '5', userId: '7', upcoming: true }, 52, 3, 1202), {
		text: `아직 시작하지 않은 학기입니다 · 전체 기간 ${(1202).toLocaleString()}곡`,
		widenMember: false,
		widenMentees: false,
		widenPeriod: true
	});
	assert.deepEqual(
		composerEmptyText({ period: '5', userId: 7, includeMentees: true, upcoming: true }, 52, 3, 20),
		{
			text: '아직 시작하지 않은 학기입니다 · 전체 기간 20곡',
			widenMember: false,
			widenMentees: false,
			widenPeriod: true
		}
	);
});

test('composerEmptyText: 시작 전 학기에 전체 기간 수가 0이면 단추 없이, 모르면 단추만, 둘 다 마침표로 끝난다', () => {
	for (const userId of [null, '7']) {
		// 전체 기간도 0 곡: '아직 이 작곡가의 곡을 …'보다 시작 전이 먼저다.
		assert.deepEqual(composerEmptyText({ period: '5', userId, upcoming: true }, 0, 0, 0), {
			text: '아직 시작하지 않은 학기입니다.',
			widenMember: false,
			widenMentees: false,
			widenPeriod: false
		});
		for (const unknown of [null, undefined]) {
			assert.deepEqual(
				composerEmptyText({ period: '5', userId, upcoming: true }, unknown, unknown, unknown),
				{
					text: '아직 시작하지 않은 학기입니다.',
					widenMember: false,
					widenMentees: false,
					widenPeriod: true
				}
			);
		}
	}
});

test('composerEmptyText: 전체 기간 보기는 upcoming 이어도 오늘의 말이다', () => {
	assert.deepEqual(
		composerEmptyText({ period: 'all', userId: null, upcoming: true }, null, null, 52),
		{
			text: '아직 이 작곡가의 곡을 튼 적이 없습니다.',
			widenMember: false,
			widenMentees: false,
			widenPeriod: false
		}
	);
	assert.equal(
		composerEmptyText({ period: '5', userId: null, upcoming: false }, null, null, 52).text,
		'이 기간에는 이 작곡가의 곡을 튼 적이 없습니다 · 전체 기간 52곡'
	);
});

const NO_BY_COUNT = { composers: false, works: false };

test('composerReportHref: 학기면 그 학기의 결산, 이번 학기·전체 기간·직접 지정이면 가장 최근 학기의 결산', () => {
	assert.equal(composerReportHref({ period: '3' }, NO_BY_COUNT), '/stat/report?semester_id=3');
	assert.equal(composerReportHref({ period: 'current' }, NO_BY_COUNT), '/stat/report');
	assert.equal(composerReportHref({ period: 'all' }, NO_BY_COUNT), '/stat/report');
	assert.equal(
		composerReportHref({ period: 'custom', start: '2026-03-01', end: '2026-03-20' }, NO_BY_COUNT),
		'/stat/report'
	);
});

test('composerReportHref: 지기를 고르면 그 지기(와 견습 포함)의 개인 결산, 지기가 없으면 클럽 결산', () => {
	assert.equal(
		composerReportHref({ period: '3', userId: '7', includeMentees: true }, NO_BY_COUNT),
		'/stat/report?semester_id=3&scope=individual&user_id=7&include_mentees=true'
	);
	assert.equal(
		composerReportHref({ period: 'all', userId: '7', includeMentees: false }, NO_BY_COUNT),
		'/stat/report?scope=individual&user_id=7'
	);
	assert.equal(
		composerReportHref({ period: '3', userId: null, includeMentees: true }, NO_BY_COUNT),
		'/stat/report?semester_id=3'
	);
});

test('composerReportHref: by_count 를 이어 가고, 통계의 reportLink 와 같은 링크다', () => {
	// 통계(stat/+page.svelte)의 reportLink 와 같은 순서로 만든 링크
	const statReportLink = (period, firsts, member) =>
		statQueryHref(
			new URL(firstsByCountHref(reportHref(period), firsts), 'http://localhost'),
			member
		);
	const member = { scope: 'individual', userId: '7', includeMentees: true };
	const club = { scope: 'all', userId: null, includeMentees: false };
	const worksOnly = { composers: false, works: true };
	const both = { composers: true, works: true };
	assert.equal(
		composerReportHref({ period: '3' }, worksOnly),
		'/stat/report?semester_id=3&by_count=works'
	);
	for (const firsts of [worksOnly, both, NO_BY_COUNT]) {
		assert.equal(
			composerReportHref({ period: '3', userId: '7', includeMentees: true }, firsts),
			statReportLink('3', firsts, member)
		);
		assert.equal(
			composerReportHref({ period: 'current', userId: null }, firsts),
			statReportLink('current', firsts, club)
		);
	}
	assert.equal(
		composerReportHref({ period: '3', userId: '7', includeMentees: true }, both),
		'/stat/report?semester_id=3&by_count=composers%2Cworks&scope=individual&user_id=7&include_mentees=true'
	);
});

test('composerReportHref: 신청곡만·신청곡 제외를 이어 간다(#362)', () => {
	assert.equal(
		composerReportHref({ period: '3', requested: 'true' }, NO_BY_COUNT),
		'/stat/report?semester_id=3&requested=true'
	);
	assert.equal(
		composerReportHref({ period: '3', requested: 'false' }, NO_BY_COUNT),
		'/stat/report?semester_id=3&requested=false'
	);
	assert.equal(
		composerReportHref({ period: 'all', requested: 'true' }, NO_BY_COUNT),
		'/stat/report?requested=true'
	);
});

test('composerReportHref: 지기·by_count 와 함께여도 신청곡을 잇고, 통계의 reportLink 와 같은 링크다(#362)', () => {
	const member = { period: '3', userId: '7', includeMentees: true, requested: 'false' };
	const href = composerReportHref(member, { composers: false, works: true });
	const params = new URL(href, 'http://localhost').searchParams;
	assert.equal(params.get('requested'), 'false');
	assert.equal(params.get('scope'), 'individual');
	assert.equal(params.get('user_id'), '7');
	assert.equal(params.get('include_mentees'), 'true');
	assert.equal(params.get('by_count'), 'works');
	assert.equal(params.get('semester_id'), '3');
	// 통계(stat/+page.svelte)의 reportLink: withStatFilters(…, '', requested) 다음에 statQueryHref
	const statReportLink = (period, firsts, requested, scope) => {
		const url = new URL(firstsByCountHref(reportHref(period), firsts), 'http://localhost');
		writeStatRequested(url.searchParams, requested);
		return statQueryHref(url, scope);
	};
	assert.equal(
		href,
		statReportLink('3', { composers: false, works: true }, 'false', {
			scope: 'individual',
			userId: '7',
			includeMentees: true
		})
	);
	assert.equal(
		composerReportHref({ period: 'current', userId: null, requested: 'true' }, NO_BY_COUNT),
		statReportLink('current', NO_BY_COUNT, 'true', {
			scope: 'all',
			userId: null,
			includeMentees: false
		})
	);
});

test("composerReportHref: 신청곡 포함('')이나 모르는 값이면 지금과 같은 링크다(#362)", () => {
	for (const stray of ['', 'yes', 'TRUE', '1', null, undefined]) {
		assert.equal(
			composerReportHref({ period: '3', requested: stray }, NO_BY_COUNT),
			'/stat/report?semester_id=3'
		);
		assert.equal(
			composerReportHref(
				{ period: '3', userId: '7', includeMentees: true, requested: stray },
				{ composers: true, works: true }
			),
			'/stat/report?semester_id=3&by_count=composers%2Cworks&scope=individual&user_id=7&include_mentees=true'
		);
	}
});

// 신청곡만·신청곡 제외(requested, 통계와 같은 키)로 좁힌 작곡가 페이지(#352).
const ONLY = { period: '7', userId: '12', includeMentees: false, requested: 'true' };
const EXCEPT = { period: '7', userId: null, includeMentees: false, requested: 'false' };

test('composerHref writes requested=true|false after the 지기 and drops other values', () => {
	assert.equal(composerHref(5, ONLY), '/stat/composer/5?semester_id=7&user_id=12&requested=true');
	assert.equal(composerHref(5, EXCEPT), '/stat/composer/5?semester_id=7&requested=false');
	assert.equal(
		composerHref(5, { period: 'all', requested: 'true' }),
		'/stat/composer/5?requested=true'
	);
	for (const stray of ['', 'TRUE', '1', 'yes', null, undefined]) {
		assert.equal(
			composerHref(5, { period: '7', requested: stray }),
			'/stat/composer/5?semester_id=7',
			String(stray)
		);
	}
	for (const filter of [ONLY, EXCEPT, { ...RANGE, requested: 'true' }]) {
		const read = new URL(composerHref(5, filter), 'http://x').searchParams;
		assert.equal(readStatRequested(read), filter.requested);
		assert.deepEqual(readComposerPeriod(read).period, filter.period);
	}
	assert.equal(readStatRequested(new URL(composerHref(5, SEMESTER), 'http://x').searchParams), '');
});

test('선곡 기록 links keep the 신청곡 filter; the 신청곡 number still opens 신청곡만', () => {
	assert.equal(
		composerHistoryHref(7, [], ONLY),
		'/stat/history?semester_id=7&user_id=12&requested=true&composer_id=7'
	);
	assert.equal(
		composerHistoryHref(7, [], EXCEPT),
		'/stat/history?semester_id=7&requested=false&composer_id=7'
	);
	assert.equal(
		readHistoryQuery(new URL(composerHistoryHref(7, [], EXCEPT), 'http://x').searchParams)
			.requested,
		'false'
	);
	assert.equal(
		composerWorkHref(11, EXCEPT),
		'/stat/history?semester_id=7&requested=false&music_id=11'
	);
	assert.equal(
		composerDayHref(7, '2026-03-04', EXCEPT),
		'/stat/history?start=2026-03-04&end=2026-03-04&requested=false&composer_id=7'
	);
	assert.equal(
		composerDayHref(7, '2026-03-04', ONLY),
		'/stat/history?start=2026-03-04&end=2026-03-04&user_id=12&requested=true&composer_id=7'
	);
	assert.deepEqual(composerRankLinks(7, 'soloists', { items: [{ id: 2, name: 'a' }] }, EXCEPT), [
		'/stat/history?semester_id=7&requested=false&composer_id=7&player_id=2'
	]);
	// 신청곡 숫자는 늘 신청곡만이다(신청곡 제외 보기에는 그 칸이 없다).
	for (const filter of [ONLY, EXCEPT]) {
		assert.equal(
			readHistoryQuery(new URL(composerRequestedHref(7, filter), 'http://x').searchParams)
				.requested,
			'true'
		);
	}
	// 그 밖의 값은 잇지 않는다.
	assert.equal(
		composerHistoryHref(7, [], { ...SEMESTER, requested: 'TRUE' }),
		composerHistoryHref(7, [], SEMESTER)
	);
});

test('composerStatHref keeps the 신청곡 filter', () => {
	assert.equal(
		composerStatHref(ONLY),
		'/stat?semester_id=7&scope=individual&user_id=12&requested=true'
	);
	assert.equal(composerStatHref(EXCEPT), '/stat?semester_id=7&requested=false');
	assert.equal(
		composerStatHref({ period: 'all', requested: 'true' }),
		'/stat?period=all&requested=true'
	);
	assert.equal(composerStatHref({ ...SEMESTER, requested: 'x' }), '/stat?semester_id=7');
});

test('a 신청곡 filter is not the whole record, so the 전체 기록 line shows', () => {
	assert.equal(composerIsWholeRecord({ period: 'all', requested: '' }), true);
	assert.equal(composerIsWholeRecord({ period: 'all', requested: 'true' }), false);
	assert.equal(composerIsWholeRecord({ period: 'all', requested: 'false' }), false);
	assert.equal(composerIsWholeRecord({ period: 'all', requested: 'TRUE' }), true);
	assert.deepEqual(
		composerWholeDates(
			{ period: 'all', requested: 'true' },
			{ date_start: '2024-03-04', date_end: '2026-11-30' }
		),
		{ start: '전체 기록 2024-03-04', end: '전체 기록 2026-11-30' }
	);
});

test('composerEmptyText: 신청곡만 says 신청곡, 신청곡 제외 says so, and both offer 신청곡 포함해 보기', () => {
	assert.deepEqual(composerEmptyText({ period: 'all', requested: 'true' }, null), {
		text: '이 작곡가의 신청곡을 튼 적이 없습니다.',
		widenMember: false,
		widenMentees: false,
		widenPeriod: false,
		widenRequested: true
	});
	assert.deepEqual(composerEmptyText({ period: '12', requested: 'true' }, 3), {
		text: '이 기간에는 이 작곡가의 신청곡을 튼 적이 없습니다.',
		widenMember: false,
		widenMentees: false,
		widenPeriod: true,
		widenRequested: true
	});
	assert.deepEqual(composerEmptyText({ period: 'all', requested: 'false' }, null), {
		text: '신청곡 말고는 이 작곡가의 곡을 튼 적이 없습니다.',
		widenMember: false,
		widenMentees: false,
		widenPeriod: false,
		widenRequested: true
	});
	// 전체 지기도 기간이 있으면 같은 신청곡 필터로 센 전체 기간 수(#358): 0 이면 '아직'도 '이 기간에는'도 없이
	// 튼 적이 없다고 하고 '전체 기간에서 보기'를 두지 않는다. 수가 있으면 그 수와 단추를 둔다.
	assert.deepEqual(composerEmptyText({ period: '12', requested: 'true' }, null, undefined, 0), {
		text: '이 작곡가의 신청곡을 튼 적이 없습니다.',
		widenMember: false,
		widenMentees: false,
		widenPeriod: false,
		widenRequested: true
	});
	assert.deepEqual(composerEmptyText({ period: '12', requested: 'true' }, null, undefined, 3), {
		text: '이 기간에는 이 작곡가의 신청곡을 튼 적이 없습니다 · 전체 기간 3곡',
		widenMember: false,
		widenMentees: false,
		widenPeriod: true,
		widenRequested: true
	});
	assert.deepEqual(composerEmptyText({ period: '12', requested: 'false' }, null, undefined, 0), {
		text: '신청곡 말고는 이 작곡가의 곡을 튼 적이 없습니다.',
		widenMember: false,
		widenMentees: false,
		widenPeriod: false,
		widenRequested: true
	});
	// 지기와 수: 같은 신청곡 필터로 센 수를 그대로 붙인다.
	assert.deepEqual(composerEmptyText({ period: '12', userId: '7', requested: 'true' }, 2, 1, 5), {
		text: '이 기간에는 이 지기가 이 작곡가의 신청곡을 튼 적이 없습니다 · 견습으로 1곡 · 전체 기간 5곡 · 클럽 전체 2곡',
		widenMember: true,
		widenMentees: true,
		widenPeriod: true,
		widenRequested: true
	});
	assert.equal(
		composerEmptyText({ period: 'all', userId: '7', requested: 'false' }, 0).text,
		'이 지기가 신청곡 말고는 이 작곡가의 곡을 튼 적이 없습니다.'
	);
});

test('composerEmptyText: no 신청곡 filter or a 학기 not yet begun keeps today’s output', () => {
	for (const requested of ['', undefined, 'TRUE']) {
		assert.deepEqual(composerEmptyText({ period: 'all', requested }, null), {
			text: '아직 이 작곡가의 곡을 튼 적이 없습니다.',
			widenMember: false,
			widenMentees: false,
			widenPeriod: false
		});
		assert.deepEqual(
			composerEmptyText({ period: '12', userId: '7', requested }, 12),
			composerEmptyText({ period: '12', userId: '7' }, 12)
		);
	}
	for (const requested of ['true', 'false']) {
		assert.deepEqual(composerEmptyText({ period: '12', upcoming: true, requested }, 3, 1, 4), {
			text: '아직 시작하지 않은 학기입니다 · 전체 기간 4곡',
			widenMember: false,
			widenMentees: false,
			widenPeriod: true,
			widenRequested: false
		});
	}
});

test('composerEmptyText: 신청곡만·신청곡 제외 says what 신청곡 포함 holds and hides its button at 0 (#369)', () => {
	const base = { widenMember: false, widenMentees: false, widenPeriod: false };
	assert.deepEqual(
		composerEmptyText({ period: 'all', requested: 'true' }, null, undefined, undefined, 52),
		{
			text: '이 작곡가의 신청곡을 튼 적이 없습니다 · 신청곡 포함 52곡',
			...base,
			widenRequested: true
		}
	);
	assert.deepEqual(
		composerEmptyText({ period: 'all', requested: 'true' }, null, undefined, undefined, 0),
		{
			text: '이 작곡가의 신청곡을 튼 적이 없습니다.',
			...base,
			widenRequested: false
		}
	);
	assert.deepEqual(
		composerEmptyText({ period: 'all', requested: 'false' }, null, undefined, undefined, 1234),
		{
			text: '신청곡 말고는 이 작곡가의 곡을 튼 적이 없습니다 · 신청곡 포함 1,234곡',
			...base,
			widenRequested: true
		}
	);
	assert.deepEqual(
		composerEmptyText({ period: 'all', requested: 'false' }, null, undefined, undefined, 0),
		{
			text: '신청곡 말고는 이 작곡가의 곡을 튼 적이 없습니다.',
			...base,
			widenRequested: false
		}
	);
	// 수를 모르면(불러오는 중·실패) 오늘의 말과 단추 그대로다.
	for (const requested of ['true', 'false'])
		for (const count of [null, undefined])
			assert.deepEqual(
				composerEmptyText({ period: 'all', requested }, null, undefined, undefined, count),
				composerEmptyText({ period: 'all', requested }, null)
			);
});

test('composerEmptyText: the 신청곡 포함 count comes first, before 견습, 전체 기간 and 클럽 (#369)', () => {
	assert.deepEqual(
		composerEmptyText({ period: '12', userId: '7', requested: 'true' }, 52, 3, 4, 12),
		{
			text: '이 기간에는 이 지기가 이 작곡가의 신청곡을 튼 적이 없습니다 · 신청곡 포함 12곡 · 견습으로 3곡 · 전체 기간 4곡 · 클럽 전체 52곡',
			widenMember: true,
			widenMentees: true,
			widenPeriod: true,
			widenRequested: true
		}
	);
	// 신청곡 포함이 0 이면 그 단추만 숨고 다른 수와 단추는 그대로다.
	assert.deepEqual(
		composerEmptyText({ period: '12', userId: '7', requested: 'false' }, 52, 0, 0, 0),
		{
			text: '이 기간에는 이 지기가 신청곡 말고는 이 작곡가의 곡을 튼 적이 없습니다 · 클럽 전체 52곡',
			widenMember: true,
			widenMentees: false,
			widenPeriod: false,
			widenRequested: false
		}
	);
	// 그 수만 있으면 마침표 없이 그 수로 끝난다.
	assert.equal(
		composerEmptyText({ period: '12', userId: '7', requested: 'true' }, 0, 0, 0, 5).text,
		'이 기간에는 이 지기가 이 작곡가의 신청곡을 튼 적이 없습니다 · 신청곡 포함 5곡'
	);
});

test('composerEmptyText: a 학기 not yet begun or no 신청곡 filter ignores the 신청곡 포함 count (#369)', () => {
	for (const requested of ['true', 'false']) {
		for (const count of [0, 7])
			assert.deepEqual(
				composerEmptyText({ period: '12', upcoming: true, requested }, 3, 1, 4, count),
				{
					text: '아직 시작하지 않은 학기입니다 · 전체 기간 4곡',
					widenMember: false,
					widenMentees: false,
					widenPeriod: true,
					widenRequested: false
				}
			);
	}
	for (const requested of ['', undefined])
		assert.deepEqual(
			composerEmptyText({ period: '12', userId: '7', requested }, 12, 1, 4, 9),
			composerEmptyText({ period: '12', userId: '7', requested }, 12, 1, 4)
		);
});

// #404: 요일 하나(weekday=0..6, 통계와 같은 키)로 좁힌 작곡가 페이지.
const SATURDAY = { period: '7', userId: null, includeMentees: false, requested: '', weekday: '5' };

test('composerHref writes weekday=0..6 after 신청곡 and drops other values', () => {
	// 전체 기간은 이 페이지의 기본값이라 기간 키를 남기지 않는다(오늘의 규칙 그대로).
	assert.equal(composerHref(7, { period: 'all', weekday: '5' }), '/stat/composer/7?weekday=5');
	assert.equal(composerHref(7, SATURDAY), '/stat/composer/7?semester_id=7&weekday=5');
	assert.equal(
		composerHref(7, { ...ONLY, includeMentees: true, weekday: '0' }),
		'/stat/composer/7?semester_id=7&user_id=12&include_mentees=true&requested=true&weekday=0'
	);
	for (const stray of ['9', '', '7', '토', '05', ' 5', null, undefined]) {
		assert.equal(
			composerHref(7, { period: 'all', weekday: stray }),
			'/stat/composer/7',
			String(stray)
		);
	}
	// 그 링크를 연 페이지는 같은 요일을 읽는다.
	assert.equal(readStatWeekday(new URL(composerHref(7, SATURDAY), 'http://x').searchParams), '5');
});

test('links out of the page keep the 요일: 선곡 기록, 통계, 곡, 날, 신청곡, 학기·달, 연주자', () => {
	const read = (href) => readHistoryQuery(new URL(href, 'http://x').searchParams);
	assert.equal(
		composerHistoryHref(7, [], SATURDAY),
		'/stat/history?semester_id=7&composer_id=7&weekday=5'
	);
	assert.equal(read(composerHistoryHref(7, [], SATURDAY)).weekday, '5');
	assert.equal(composerStatHref(SATURDAY), '/stat?semester_id=7&weekday=5');
	assert.equal(
		composerStatHref({ ...ONLY, weekday: '5' }),
		'/stat?semester_id=7&scope=individual&user_id=12&requested=true&weekday=5'
	);
	assert.equal(composerWorkHref(11, SATURDAY), '/stat/history?semester_id=7&music_id=11&weekday=5');
	assert.equal(
		composerDayHref(7, '2026-03-07', SATURDAY),
		'/stat/history?start=2026-03-07&end=2026-03-07&composer_id=7&weekday=5'
	);
	assert.equal(
		composerRequestedHref(7, SATURDAY),
		'/stat/history?semester_id=7&requested=true&composer_id=7&weekday=5'
	);
	assert.deepEqual(composerRankLinks(7, 'soloists', { items: [{ id: 2 }] }, SATURDAY), [
		'/stat/history?semester_id=7&composer_id=7&player_id=2&weekday=5'
	]);
	const timeline = { filters: { bucket: 'semester' }, labels: ['2025-2'] };
	assert.deepEqual(composerSemesterLinks('4', timeline, [], { ...SATURDAY, period: 'all' }), [
		'/stat/history?start=2025-09-01&end=2026-02-28&composer_id=4&weekday=5'
	]);
	// 전체 기록 줄의 날짜는 filter 없이 부르므로 요일이 없다(오늘과 같다).
	assert.equal(
		composerDayHref(7, '2026-03-07'),
		'/stat/history?start=2026-03-07&end=2026-03-07&composer_id=7'
	);
	// 틀린 값은 잇지 않는다.
	assert.equal(
		composerHistoryHref(7, [], { ...SEMESTER, weekday: '9' }),
		composerHistoryHref(7, [], SEMESTER)
	);
	assert.equal(composerStatHref({ ...SEMESTER, weekday: '월' }), composerStatHref(SEMESTER));
});

test('composerReportHref keeps the 요일 too, after 신청곡, as 통계 writes its 학기 결산 link', () => {
	assert.equal(composerReportHref(SATURDAY, NO_BY_COUNT), '/stat/report?semester_id=7&weekday=5');
	assert.equal(
		composerReportHref({ ...ONLY, weekday: '5' }, NO_BY_COUNT),
		'/stat/report?semester_id=7&requested=true&weekday=5&scope=individual&user_id=12'
	);
	assert.equal(
		composerReportHref({ ...SEMESTER, weekday: '9' }, NO_BY_COUNT),
		composerReportHref(SEMESTER, NO_BY_COUNT)
	);
});

test('a 요일 is not the whole record, so the 전체 기록 line shows', () => {
	assert.equal(composerIsWholeRecord({ period: 'all', weekday: '5' }), false);
	assert.equal(composerIsWholeRecord({ period: 'all', weekday: '0' }), false);
	assert.equal(composerIsWholeRecord({ period: 'all' }), true);
	assert.equal(composerIsWholeRecord({ period: 'all', weekday: '' }), true);
	assert.equal(composerIsWholeRecord({ period: 'all', weekday: '9' }), true);
	assert.deepEqual(
		composerWholeDates(
			{ period: 'all', weekday: '5' },
			{ date_start: '2024-03-02', date_end: null }
		),
		{ start: '전체 기록 2024-03-02', end: '' }
	);
});

test('composerEmptyText: a 요일 is named before what was not played, without 아직', () => {
	// #409: with a 요일 the result also says whether to offer 모든 요일에서 보기 (count unknown here: shown).
	assert.deepEqual(composerEmptyText({ period: 'all', weekday: '5' }, null), {
		text: '토요일에 이 작곡가의 곡을 튼 적이 없습니다.',
		widenMember: false,
		widenMentees: false,
		widenPeriod: false,
		widenWeekday: true
	});
	assert.deepEqual(composerEmptyText({ period: '12', weekday: '6' }, null, undefined, 4), {
		text: '이 기간에는 일요일에 이 작곡가의 곡을 튼 적이 없습니다 · 전체 기간 4곡',
		widenMember: false,
		widenMentees: false,
		widenPeriod: true,
		widenWeekday: true
	});
	assert.equal(
		composerEmptyText({ period: '12', weekday: '6' }, null, undefined, 0).text,
		'일요일에 이 작곡가의 곡을 튼 적이 없습니다.'
	);
	assert.equal(
		composerEmptyText({ period: '12', userId: '3', weekday: '5', requested: 'true' }, 2).text,
		'이 기간에는 이 지기가 토요일에 이 작곡가의 신청곡을 튼 적이 없습니다 · 클럽 전체 2곡'
	);
	// 아직 시작하지 않은 학기는 그대로다.
	assert.equal(
		composerEmptyText({ period: '12', weekday: '5', upcoming: true }, null).text,
		'아직 시작하지 않은 학기입니다.'
	);
	// 틀린 값이나 ''은 오늘의 말이다.
	for (const weekday of ['', '9', undefined]) {
		assert.deepEqual(
			composerEmptyText({ period: 'all', weekday }, null),
			composerEmptyText({ period: 'all' }, null)
		);
	}
	assert.equal(
		composerEmptyText({ period: 'all' }, null).text,
		'아직 이 작곡가의 곡을 튼 적이 없습니다.'
	);
});

// #409: '모든 요일에서 보기' and what 모든 요일 holds on the empty view under a 요일.
test('composerEmptyText: under a 요일 it says what 모든 요일 holds and offers its button (#409)', () => {
	assert.deepEqual(
		composerEmptyText({ period: 'all', weekday: '6' }, null, undefined, undefined, undefined, 12),
		{
			text: '일요일에 이 작곡가의 곡을 튼 적이 없습니다 · 모든 요일 12곡',
			widenMember: false,
			widenMentees: false,
			widenPeriod: false,
			widenWeekday: true
		}
	);
	assert.equal(
		composerEmptyText({ period: 'all', weekday: '0' }, null, null, null, null, 1234).text,
		'월요일에 이 작곡가의 곡을 튼 적이 없습니다 · 모든 요일 1,234곡'
	);
	// 0: no number and no button.
	assert.deepEqual(composerEmptyText({ period: 'all', weekday: '6' }, null, null, null, null, 0), {
		text: '일요일에 이 작곡가의 곡을 튼 적이 없습니다.',
		widenMember: false,
		widenMentees: false,
		widenPeriod: false,
		widenWeekday: false
	});
	// Unknown (loading or failed): no number, but the button.
	for (const unknown of [null, undefined]) {
		assert.deepEqual(
			composerEmptyText({ period: 'all', weekday: '6' }, null, null, null, null, unknown),
			{
				text: '일요일에 이 작곡가의 곡을 튼 적이 없습니다.',
				widenMember: false,
				widenMentees: false,
				widenPeriod: false,
				widenWeekday: true
			}
		);
	}
});

test('composerEmptyText: the 모든 요일 count comes first, before 신청곡 포함, 견습, 전체 기간 and 클럽 (#409)', () => {
	assert.deepEqual(
		composerEmptyText({ period: '4', weekday: '5', requested: 'true' }, null, null, 7, 5, 12),
		{
			text: '이 기간에는 토요일에 이 작곡가의 신청곡을 튼 적이 없습니다 · 모든 요일 12곡 · 신청곡 포함 5곡 · 전체 기간 7곡',
			widenMember: false,
			widenMentees: false,
			widenPeriod: true,
			widenRequested: true,
			widenWeekday: true
		}
	);
	assert.deepEqual(
		composerEmptyText({ period: '4', userId: '7', weekday: '6' }, 52, 3, 20, null, 9),
		{
			text: '이 기간에는 이 지기가 일요일에 이 작곡가의 곡을 튼 적이 없습니다 · 모든 요일 9곡 · 견습으로 3곡 · 전체 기간 20곡 · 클럽 전체 52곡',
			widenMember: true,
			widenMentees: true,
			widenPeriod: true,
			widenWeekday: true
		}
	);
	// The 모든 요일 count at 0 drops only its own part and button.
	assert.deepEqual(
		composerEmptyText({ period: '4', userId: '7', weekday: '6' }, 52, 3, 20, null, 0),
		{
			text: '이 기간에는 이 지기가 일요일에 이 작곡가의 곡을 튼 적이 없습니다 · 견습으로 3곡 · 전체 기간 20곡 · 클럽 전체 52곡',
			widenMember: true,
			widenMentees: true,
			widenPeriod: true,
			widenWeekday: false
		}
	);
});

test('composerEmptyText: a 학기 not yet begun or no 요일 ignores the 모든 요일 count (#409)', () => {
	assert.deepEqual(
		composerEmptyText({ period: '5', weekday: '6', upcoming: true }, null, null, null, null, 12),
		{
			text: '아직 시작하지 않은 학기입니다.',
			widenMember: false,
			widenMentees: false,
			widenPeriod: true,
			widenWeekday: false
		}
	);
	assert.deepEqual(
		composerEmptyText(
			{ period: '5', weekday: '6', requested: 'true', upcoming: true },
			null,
			null,
			8,
			4,
			12
		),
		{
			text: '아직 시작하지 않은 학기입니다 · 전체 기간 8곡',
			widenMember: false,
			widenMentees: false,
			widenPeriod: true,
			widenRequested: false,
			widenWeekday: false
		}
	);
	// No 요일 (or a stray value): exactly today's result, with no widenWeekday key.
	for (const weekday of ['', '9', undefined]) {
		assert.deepEqual(
			composerEmptyText({ period: 'all', weekday }, null, null, null, null, 12),
			composerEmptyText({ period: 'all' }, null)
		);
		assert.deepEqual(
			composerEmptyText({ period: '4', userId: '7', weekday, requested: 'true' }, 52, 3, 20, 5, 12),
			composerEmptyText({ period: '4', userId: '7', requested: 'true' }, 52, 3, 20, 5)
		);
	}
	assert.equal(
		'widenWeekday' in composerEmptyText({ period: '4', userId: '7' }, 52, 3, 20, null, 12),
		false
	);
});

// #417: 타임 하나(slot=1..24, 통계와 같은 키)로 좁힌 작곡가 페이지.
const SLOT3 = { period: '7', userId: null, includeMentees: false, requested: '', slot: '3' };

test('composerHref writes slot=1..24 after the 요일 and drops other values', () => {
	assert.equal(
		composerHref(7, { period: 'all', weekday: '5', slot: '3' }),
		'/stat/composer/7?weekday=5&slot=3'
	);
	assert.equal(composerHref(7, SLOT3), '/stat/composer/7?semester_id=7&slot=3');
	assert.equal(
		composerHref(7, { ...ONLY, includeMentees: true, weekday: '0', slot: '24' }),
		'/stat/composer/7?semester_id=7&user_id=12&include_mentees=true&requested=true&weekday=0&slot=24'
	);
	for (const stray of ['0', '25', '', '03', '1.5', '3타임', ' 3', null, undefined]) {
		assert.equal(
			composerHref(7, { period: 'all', slot: stray }),
			'/stat/composer/7',
			String(stray)
		);
	}
	// 그 링크를 연 페이지는 같은 타임을 읽는다.
	assert.equal(readStatSlot(new URL(composerHref(7, SLOT3), 'http://x').searchParams), '3');
});

test('links out of the page keep the 타임: 선곡 기록, 통계, 곡, 날, 신청곡, 학기·달, 연주자, 요일 막대', () => {
	const read = (href) => readHistoryQuery(new URL(href, 'http://x').searchParams);
	assert.equal(
		composerHistoryHref(7, [], SLOT3),
		'/stat/history?semester_id=7&composer_id=7&slot=3'
	);
	assert.equal(read(composerHistoryHref(7, [], SLOT3)).slot, '3');
	assert.equal(
		composerHistoryHref(7, [], { ...SLOT3, weekday: '5' }),
		'/stat/history?semester_id=7&composer_id=7&weekday=5&slot=3'
	);
	assert.equal(composerStatHref(SLOT3), '/stat?semester_id=7&slot=3');
	assert.equal(
		composerStatHref({ ...ONLY, weekday: '5', slot: '3' }),
		'/stat?semester_id=7&scope=individual&user_id=12&requested=true&weekday=5&slot=3'
	);
	assert.equal(composerWorkHref(11, SLOT3), '/stat/history?semester_id=7&music_id=11&slot=3');
	assert.equal(
		composerDayHref(7, '2026-03-07', SLOT3),
		'/stat/history?start=2026-03-07&end=2026-03-07&composer_id=7&slot=3'
	);
	assert.equal(
		composerRequestedHref(7, SLOT3),
		'/stat/history?semester_id=7&requested=true&composer_id=7&slot=3'
	);
	assert.deepEqual(composerRankLinks(7, 'soloists', { items: [{ id: 2 }] }, SLOT3), [
		'/stat/history?semester_id=7&composer_id=7&player_id=2&slot=3'
	]);
	const timeline = { filters: { bucket: 'semester' }, labels: ['2025-2'] };
	assert.deepEqual(composerSemesterLinks('4', timeline, [], { ...SLOT3, period: 'all' }), [
		'/stat/history?start=2025-09-01&end=2026-02-28&composer_id=4&slot=3'
	]);
	// 요일별 막대는 그 타임 안의 요일을 연다. 타임별 막대는 제 타임을 쓴다(고른 타임이 아니라).
	const weekdays = { labels: ['토'], values: [2], ids: [5] };
	assert.deepEqual(composerScheduleLinks(7, weekdays, 'weekday', SLOT3), [
		'/stat/history?semester_id=7&composer_id=7&weekday=5&slot=3'
	]);
	const slots = { labels: ['2타임'], values: [1], ids: [2] };
	assert.deepEqual(composerScheduleLinks(7, slots, 'slot', SLOT3), [
		'/stat/history?semester_id=7&composer_id=7&slot=2'
	]);
	// 전체 기록 줄의 날짜는 filter 없이 부르므로 타임이 없다(오늘과 같다).
	assert.equal(
		composerDayHref(7, '2026-03-07'),
		'/stat/history?start=2026-03-07&end=2026-03-07&composer_id=7'
	);
	// 틀린 값은 잇지 않는다.
	for (const slot of ['0', '25', '', 'x']) {
		assert.equal(
			composerHistoryHref(7, [], { ...SEMESTER, slot }),
			composerHistoryHref(7, [], SEMESTER)
		);
		assert.equal(composerStatHref({ ...SEMESTER, slot }), composerStatHref(SEMESTER));
	}
});

test('composerReportHref keeps the 타임 too, after the 요일, as 통계 writes its 학기 결산 link', () => {
	assert.equal(composerReportHref(SLOT3, NO_BY_COUNT), '/stat/report?semester_id=7&slot=3');
	assert.equal(
		composerReportHref({ ...ONLY, weekday: '5', slot: '3' }, NO_BY_COUNT),
		'/stat/report?semester_id=7&requested=true&weekday=5&slot=3&scope=individual&user_id=12'
	);
	assert.equal(
		composerReportHref({ ...SEMESTER, slot: '25' }, NO_BY_COUNT),
		composerReportHref(SEMESTER, NO_BY_COUNT)
	);
});

test('a 타임 is not the whole record, so the 전체 기록 line shows', () => {
	assert.equal(composerIsWholeRecord({ period: 'all', slot: '3' }), false);
	assert.equal(composerIsWholeRecord({ period: 'all', slot: '24' }), false);
	assert.equal(composerIsWholeRecord({ period: 'all' }), true);
	assert.equal(composerIsWholeRecord({ period: 'all', slot: '' }), true);
	assert.equal(composerIsWholeRecord({ period: 'all', slot: '0' }), true);
	assert.equal(composerIsWholeRecord({ period: 'all', slot: '25' }), true);
	assert.deepEqual(
		composerWholeDates({ period: 'all', slot: '3' }, { date_start: '2024-03-02', date_end: null }),
		{ start: '전체 기록 2024-03-02', end: '' }
	);
});

// #421: the 모든 타임 count not given (unknown) still shows 모든 타임에서 보기 (widenSlot: true).
test('composerEmptyText: a 타임 is named after the 요일, without 아직', () => {
	assert.deepEqual(composerEmptyText({ period: 'all', slot: '3' }, null), {
		text: '3타임에 이 작곡가의 곡을 튼 적이 없습니다.',
		widenMember: false,
		widenMentees: false,
		widenPeriod: false,
		widenSlot: true
	});
	assert.deepEqual(composerEmptyText({ period: '12', slot: '3' }, null, undefined, 4), {
		text: '이 기간에는 3타임에 이 작곡가의 곡을 튼 적이 없습니다 · 전체 기간 4곡',
		widenMember: false,
		widenMentees: false,
		widenPeriod: true,
		widenSlot: true
	});
	// 요일 뒤에 둔다. 모든 요일의 수도 페이지가 같은 타임으로 센 것이다.
	assert.deepEqual(
		composerEmptyText({ period: '12', weekday: '5', slot: '3' }, null, undefined, 4, null, 2),
		{
			text: '이 기간에는 토요일 3타임에 이 작곡가의 곡을 튼 적이 없습니다 · 모든 요일 2곡 · 전체 기간 4곡',
			widenMember: false,
			widenMentees: false,
			widenPeriod: true,
			widenWeekday: true,
			widenSlot: true
		}
	);
	assert.equal(
		composerEmptyText({ period: '12', userId: '3', weekday: '5', slot: '3', requested: 'true' }, 2)
			.text,
		'이 기간에는 이 지기가 토요일 3타임에 이 작곡가의 신청곡을 튼 적이 없습니다 · 클럽 전체 2곡'
	);
	assert.equal(
		composerEmptyText({ period: '12', slot: '9' }, null, undefined, 0).text,
		'9타임에 이 작곡가의 곡을 튼 적이 없습니다.'
	);
	// 아직 시작하지 않은 학기는 그대로다.
	assert.equal(
		composerEmptyText({ period: '12', slot: '3', upcoming: true }, null).text,
		'아직 시작하지 않은 학기입니다.'
	);
	// 틀린 값이나 ''은 오늘의 말이다.
	for (const slot of ['', '0', '25', undefined]) {
		assert.deepEqual(
			composerEmptyText({ period: 'all', slot }, null),
			composerEmptyText({ period: 'all' }, null)
		);
		assert.deepEqual(
			composerEmptyText({ period: '12', weekday: '5', slot }, null, undefined, 4, null, 2),
			composerEmptyText({ period: '12', weekday: '5' }, null, undefined, 4, null, 2)
		);
	}
});

// #421: '모든 타임에서 보기' and what 모든 타임 holds on the empty view under a 타임.
test('composerEmptyText: under a 타임 it says what 모든 타임 holds and offers its button (#421)', () => {
	assert.deepEqual(
		composerEmptyText({ period: '12', slot: '3' }, 5, undefined, 40, undefined, undefined, 12),
		{
			text: '이 기간에는 3타임에 이 작곡가의 곡을 튼 적이 없습니다 · 모든 타임 12곡 · 전체 기간 40곡',
			widenMember: false,
			widenMentees: false,
			widenPeriod: true,
			widenSlot: true
		}
	);
	assert.equal(
		composerEmptyText({ period: 'all', slot: '24' }, null, null, null, null, null, 1234).text,
		'24타임에 이 작곡가의 곡을 튼 적이 없습니다 · 모든 타임 1,234곡'
	);
	// 0: no number and no button.
	assert.deepEqual(
		composerEmptyText({ period: 'all', slot: '3' }, null, null, null, null, null, 0),
		{
			text: '3타임에 이 작곡가의 곡을 튼 적이 없습니다.',
			widenMember: false,
			widenMentees: false,
			widenPeriod: false,
			widenSlot: false
		}
	);
	// Unknown (loading or failed): no number, but the button.
	for (const unknown of [null, undefined]) {
		assert.deepEqual(
			composerEmptyText({ period: 'all', slot: '3' }, null, null, null, null, null, unknown),
			{
				text: '3타임에 이 작곡가의 곡을 튼 적이 없습니다.',
				widenMember: false,
				widenMentees: false,
				widenPeriod: false,
				widenSlot: true
			}
		);
	}
});

test('composerEmptyText: the 모든 타임 count goes after 모든 요일 and before 신청곡 포함 (#421)', () => {
	assert.deepEqual(
		composerEmptyText(
			{ period: '4', weekday: '5', slot: '3', requested: 'true' },
			null,
			null,
			7,
			5,
			12,
			9
		),
		{
			text: '이 기간에는 토요일 3타임에 이 작곡가의 신청곡을 튼 적이 없습니다 · 모든 요일 12곡 · 모든 타임 9곡 · 신청곡 포함 5곡 · 전체 기간 7곡',
			widenMember: false,
			widenMentees: false,
			widenPeriod: true,
			widenRequested: true,
			widenWeekday: true,
			widenSlot: true
		}
	);
	assert.deepEqual(
		composerEmptyText({ period: '4', userId: '7', slot: '2' }, 52, 3, 20, null, null, 6),
		{
			text: '이 기간에는 이 지기가 2타임에 이 작곡가의 곡을 튼 적이 없습니다 · 모든 타임 6곡 · 견습으로 3곡 · 전체 기간 20곡 · 클럽 전체 52곡',
			widenMember: true,
			widenMentees: true,
			widenPeriod: true,
			widenSlot: true
		}
	);
	// The 모든 타임 count at 0 drops only its own part and button.
	assert.deepEqual(
		composerEmptyText(
			{ period: '4', weekday: '5', slot: '3', requested: 'true' },
			null,
			null,
			7,
			5,
			12,
			0
		),
		{
			text: '이 기간에는 토요일 3타임에 이 작곡가의 신청곡을 튼 적이 없습니다 · 모든 요일 12곡 · 신청곡 포함 5곡 · 전체 기간 7곡',
			widenMember: false,
			widenMentees: false,
			widenPeriod: true,
			widenRequested: true,
			widenWeekday: true,
			widenSlot: false
		}
	);
});

test('composerEmptyText: a 학기 not yet begun or no 타임 ignores the 모든 타임 count (#421)', () => {
	assert.deepEqual(
		composerEmptyText({ period: '5', slot: '3', upcoming: true }, null, null, null, null, null, 12),
		{
			text: '아직 시작하지 않은 학기입니다.',
			widenMember: false,
			widenMentees: false,
			widenPeriod: true,
			widenSlot: false
		}
	);
	assert.deepEqual(
		composerEmptyText(
			{ period: '5', weekday: '6', slot: '3', upcoming: true },
			null,
			null,
			8,
			null,
			4,
			12
		),
		{
			text: '아직 시작하지 않은 학기입니다 · 전체 기간 8곡',
			widenMember: false,
			widenMentees: false,
			widenPeriod: true,
			widenWeekday: false,
			widenSlot: false
		}
	);
	// No 타임 (or a stray value): exactly the result without the count, with no widenSlot key.
	for (const slot of ['', '0', '25', undefined]) {
		assert.deepEqual(
			composerEmptyText({ period: 'all', slot }, null, null, null, null, null, 12),
			composerEmptyText({ period: 'all' }, null)
		);
		assert.deepEqual(
			composerEmptyText(
				{ period: '4', userId: '7', weekday: '5', slot, requested: 'true' },
				52,
				3,
				20,
				5,
				12,
				9
			),
			composerEmptyText(
				{ period: '4', userId: '7', weekday: '5', requested: 'true' },
				52,
				3,
				20,
				5,
				12
			)
		);
	}
	assert.equal(
		'widenSlot' in composerEmptyText({ period: '4', userId: '7' }, 52, 3, 20, null, null, 12),
		false
	);
});
