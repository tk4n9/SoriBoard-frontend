import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	competitionRanks,
	sharePercents,
	rankTable,
	shareTable,
	formatShare,
	seriesTable,
	formatCount,
	formatEvenness,
	groupEvenness,
	chartLabel,
	tableRegionLabel,
	placeholderText,
	PERFORMER_EMPTY,
	unknownEraNote,
	eraOnlyText,
	weekdayOnlyText,
	oneGenreText,
	oneEraText,
	oneKnownEraText,
	diversityTrendPlan,
	topOf,
	rankCapNote,
	rankCapSubtitle
} from '../../src/lib/statTable.js';

test('equal counts share a rank and the next rank skips', () => {
	assert.deepEqual(competitionRanks([28, 24, 24, 21, 21, 21, 18]), [1, 2, 2, 4, 4, 4, 7]);
	assert.deepEqual(competitionRanks([5, 5]), [1, 1]);
	assert.deepEqual(competitionRanks([]), []);
});

test('shares add up to 100 and round as the pie does (largest remainder)', () => {
	// 1/3 each: plain rounding gives 33.33 × 3 = 99.99; the pie gives one slice 33.34.
	const thirds = sharePercents([1, 1, 1]);
	assert.deepEqual(thirds, [33.34, 33.33, 33.33]);
	assert.equal(Math.round(thirds.reduce((a, b) => a + b) * 100), 10000);
	assert.deepEqual(sharePercents([21, 20, 18, 23, 34]), [18.1, 17.24, 15.52, 19.83, 29.31]);
	assert.deepEqual(sharePercents([0, 4]), [0, 100]);
	assert.deepEqual(sharePercents([0, 0]), [0, 0]);
});

test('a ranking table has 순위, the name as row header, and 횟수', () => {
	const table = rankTable(
		{ labels: ['가상 A', '가상 B', '가상 C'], values: [1200, 14, 14] },
		'연주자'
	);
	assert.deepEqual(
		table.columns.map((c) => c.name),
		['순위', '연주자', '횟수']
	);
	assert.equal(table.rowHeader, 1);
	assert.deepEqual(table.rows, [
		['1', '가상 A', '1,200'],
		['2', '가상 B', '14'],
		['2', '가상 C', '14']
	]);
	assert.deepEqual(
		table.columns.map((c) => Boolean(c.numeric)),
		[true, false, true]
	);
});

test('a share table gives the count and the pie percentage', () => {
	const table = shareTable({ labels: ['바로크', '미상'], values: [3, 1] }, '시대');
	assert.deepEqual(
		table.columns.map((c) => c.name),
		['시대', '횟수', '비율']
	);
	assert.equal(table.rowHeader, 0);
	assert.deepEqual(table.rows, [
		['바로크', '3', '75.0%'],
		['미상', '1', '25.0%']
	]);
});

test('share tables give one fixed decimal, so equal counts read the same', () => {
	// 이번 학기 장르: two decimals read 39.85% · 30.08% · 30.07%.
	const table = shareTable({ labels: ['교향곡', '협주곡', '기타'], values: [53, 40, 40] }, '장르');
	assert.deepEqual(
		table.rows.map((row) => row[2]),
		['39.8%', '30.1%', '30.1%']
	);
	assert.equal(formatShare(16), '16.0%');
	assert.equal(formatShare(22.6), '22.6%');
});

// The 미상 cell of the era card's table (shareTable), for the note to match.
const unknownCell = (eras) => shareTable(eras, '시대').rows.find((row) => row[0] === '미상')[2];

test('the 시대 미상 note gives the share as the table does, with one decimal', () => {
	// 201 plays, 47 미상: the backend's unknown_share is round(47 / 201, 4).
	const eras = {
		labels: ['중세', '바로크', '고전', '낭만', '미상'],
		values: [40, 50, 45, 19, 47],
		unknown_share: 0.2338
	};
	assert.equal(unknownEraNote(eras), '시대 미상 비율 23.4% — 일부 작곡가 데이터 미반영');
	assert.equal(unknownCell(eras), '23.4%');
});

test('the 시대 미상 note follows the table when the pie rounding moves 미상', () => {
	// 3 / 7 = 42.857…%, but the largest remainders go to the other slices: the table reads 42.8%.
	const eras = {
		labels: ['바로크', '고전', '낭만', '미상'],
		values: [1, 1, 2, 3],
		unknown_share: 0.4286
	};
	assert.equal(unknownCell(eras), '42.8%');
	assert.equal(unknownEraNote(eras), '시대 미상 비율 42.8% — 일부 작곡가 데이터 미반영');
});

test('there is no 시대 미상 note at 20% or less, or without an answer', () => {
	const eras = { labels: ['낭만', '미상'], values: [4, 1], unknown_share: 0.2 };
	assert.equal(unknownEraNote(eras), '');
	assert.equal(unknownEraNote({ labels: ['낭만'], values: [5], unknown_share: 0 }), '');
	assert.equal(unknownEraNote(null), '');
	assert.equal(unknownEraNote(undefined), '');
});

test('without a 미상 label, the 시대 미상 note uses unknown_share', () => {
	const eras = { labels: ['바로크', '낭만'], values: [3, 1], unknown_share: 0.2338 };
	assert.equal(unknownEraNote(eras), '시대 미상 비율 23.4% — 일부 작곡가 데이터 미반영');
});

test('a series table has one column per series, each with its own format', () => {
	const table = seriesTable(['2026-09', '2026-10'], '기간', [
		{ name: '시대 다양성', values: [0.8432, null], format: formatEvenness },
		{ name: '장르 다양성', values: [0.6, 0.61], format: formatEvenness }
	]);
	assert.deepEqual(
		table.columns.map((c) => c.name),
		['기간', '시대 다양성', '장르 다양성']
	);
	assert.deepEqual(table.rows, [
		['2026-09', '84%', '60%'],
		['2026-10', '—', '61%']
	]);
});

test('evenness reads in whole percents, as the 선곡 다양성 tiles and 학기 결산 do', () => {
	assert.equal(formatEvenness(0), '0%');
	assert.equal(formatEvenness(1), '100%');
	assert.equal(formatEvenness(0.005), '1%');
	assert.equal(formatEvenness(0.4096), '41%');
	assert.equal(formatEvenness(null), '—');
	assert.equal(formatEvenness(undefined), '—');
});

test('a diversity group with counted plays keeps its evenness, even 0', () => {
	assert.equal(
		groupEvenness({ labels: ['고전', '근현대'], values: [1, 2], evenness: 0.3955 }),
		0.3955
	);
	// one genre only: fully concentrated, a real 0
	assert.equal(groupEvenness({ labels: ['교향곡'], values: [1], evenness: 0 }), 0);
});

test('a diversity group with nothing counted has no evenness', () => {
	// no plays in the range
	assert.equal(groupEvenness({ labels: [], values: [], evenness: 0 }), null);
	// every play 시대 미상: summary.era is empty, the backend still says 0
	assert.equal(groupEvenness({ labels: [], values: [], unknown_share: 1, evenness: 0 }), null);
	assert.equal(groupEvenness({ labels: ['고전'], values: [0], evenness: 0 }), null);
	assert.equal(groupEvenness(null), null);
	assert.equal(groupEvenness(undefined), null);
});

test('a series without a format counts', () => {
	const table = seriesTable(['2025-1학기'], '기간', [{ name: '횟수', values: [1908] }]);
	assert.deepEqual(table.rows, [['2025-1학기', '1,908']]);
	assert.equal(formatCount(null), '—');
	assert.equal(formatCount(0), '0');
});

test('a chart is named by its title and subtitle and points to the table', () => {
	assert.equal(
		chartLabel('많이 튼 작곡가', '전체 · 총 120곡'),
		"많이 튼 작곡가 차트 — 전체 · 총 120곡. 수치는 '표로 보기'에서 볼 수 있습니다."
	);
	assert.equal(
		chartLabel(' 월별 선곡 수 ', '  '),
		"월별 선곡 수 차트. 수치는 '표로 보기'에서 볼 수 있습니다."
	);
	assert.equal(chartLabel('', ''), "차트. 수치는 '표로 보기'에서 볼 수 있습니다.");
});

test('a table area is named by its title and 표, apart from the card that has that title', () => {
	assert.equal(tableRegionLabel('많이 튼 곡'), '많이 튼 곡 표');
	assert.equal(tableRegionLabel(' 가상스키의 곡 '), '가상스키의 곡 표');
	assert.equal(tableRegionLabel(''), '표');
	assert.equal(tableRegionLabel('  '), '표');
	for (const t of ['많이 튼 곡', ' 가상스키의 곡 ', '시대별 분포', '', '  ']) {
		assert.notEqual(tableRegionLabel(t), t.trim());
	}
});

test('a card without a chart names itself, except while it loads', () => {
	assert.equal(placeholderText('많이 튼 지휘자', { loading: true }), '불러오는 중...');
	assert.equal(
		placeholderText('많이 튼 지휘자', { loading: true, error: '불러오지 못했습니다' }),
		'불러오는 중...'
	);
	assert.equal(
		placeholderText('많이 튼 지휘자', { error: '불러오지 못했습니다' }),
		'많이 튼 지휘자 — 불러오지 못했습니다'
	);
	assert.equal(placeholderText('많이 튼 지휘자'), '많이 튼 지휘자 — 데이터가 없습니다');
	assert.equal(
		placeholderText(' 월별 선곡 수 ', { error: '' }),
		'월별 선곡 수 — 데이터가 없습니다'
	);
	assert.equal(placeholderText(''), '데이터가 없습니다');
});

test('an empty performer card says why it is empty, but loading and errors still win', () => {
	const empty = PERFORMER_EMPTY.conductors;
	assert.equal(
		placeholderText('많이 튼 지휘자', { empty }),
		'많이 튼 지휘자 — 지휘자가 적힌 선곡이 없습니다'
	);
	assert.equal(placeholderText('많이 튼 지휘자', { loading: true, empty }), '불러오는 중...');
	assert.equal(
		placeholderText('많이 튼 지휘자', { error: '불러오지 못했습니다', empty }),
		'많이 튼 지휘자 — 불러오지 못했습니다'
	);
	assert.equal(
		placeholderText('많이 튼 지휘자', { empty: undefined }),
		'많이 튼 지휘자 — 데이터가 없습니다'
	);
	assert.equal(
		placeholderText('많이 튼 지휘자', { empty: '' }),
		'많이 튼 지휘자 — 데이터가 없습니다'
	);
	assert.equal(placeholderText('', { empty }), '지휘자가 적힌 선곡이 없습니다');
	assert.deepEqual(Object.keys(PERFORMER_EMPTY).sort(), ['conductors', 'orchestras', 'soloists']);
	assert.equal(
		placeholderText('많이 튼 오케스트라', { empty: PERFORMER_EMPTY.orchestras }),
		'많이 튼 오케스트라 — 오케스트라가 적힌 선곡이 없습니다'
	);
	assert.equal(PERFORMER_EMPTY.soloists, '독주자가 적힌 선곡이 없습니다');
});

// 지어낸 순위 응답: n명, 많은 순.
const envelope = (n) => ({
	labels: Array.from({ length: n }, (_, i) => `가상 작곡가 ${i + 1}`),
	values: Array.from({ length: n }, (_, i) => 100 - i),
	items: Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `가상 작곡가 ${i + 1}` })),
	total_plays: 396,
	filters: { semester_id: 1 }
});

test('the chart takes the first n of a ranking, the rest of the answer stays as it is', () => {
	const full = envelope(45);
	const before = structuredClone(full);
	const top = topOf(full, 12);
	assert.deepEqual(top.labels, full.labels.slice(0, 12));
	assert.deepEqual(top.values, full.values.slice(0, 12));
	assert.deepEqual(top.items, full.items.slice(0, 12));
	assert.equal(top.labels[11], '가상 작곡가 12');
	assert.equal(top.total_plays, 396);
	assert.deepEqual(top.filters, { semester_id: 1 });
	assert.deepEqual(full, before);
	assert.deepEqual(topOf(envelope(5), 12), envelope(5));
	assert.equal(topOf(null, 12), null);
});

test('a ranking table says it stops at the cap only when it reaches it', () => {
	assert.equal(rankCapNote(envelope(99), 100), '');
	assert.equal(rankCapNote(envelope(100), 100), '표로 보기·CSV는 상위 100위까지');
	assert.equal(rankCapNote(null, 100), '');
});

test('a capped ranking table says out of how many, from the summary total', () => {
	const cap = '표로 보기·CSV는 상위 100위까지';
	assert.equal(rankCapNote(envelope(100), 100, 312, ['작곡가', '명']), `${cap} (작곡가 312명 중)`);
	assert.equal(rankCapNote(envelope(100), 100, 1204, ['곡', '곡']), `${cap} (곡 1,204곡 중)`);
	assert.equal(
		rankCapNote(envelope(100), 100, 118, ['오케스트라', '곳']),
		`${cap} (오케스트라 118곳 중)`
	);
	// 많이 튼 독주자: 요약의 players, 표의 열 이름 '연주자'.
	assert.equal(rankCapNote(envelope(100), 100, 131, ['연주자', '명']), `${cap} (연주자 131명 중)`);
	assert.equal(rankCapNote(envelope(100), 100, 100, ['연주자', '명']), '');
	// 표에 모두 있으면(전체가 줄 수보다 많지 않으면) 적지 않는다.
	assert.equal(rankCapNote(envelope(100), 100, 100, ['작곡가', '명']), '');
	assert.equal(rankCapNote(envelope(100), 100, 99, ['작곡가', '명']), '');
	// 전체를 모르면(요약을 불러오는 중, 실패, 그 칸이 없는 응답) 지금의 문구.
	assert.equal(rankCapNote(envelope(100), 100, undefined, ['작곡가', '명']), cap);
	assert.equal(rankCapNote(envelope(100), 100, null, ['작곡가', '명']), cap);
	// 상한에 닿지 않았거나 응답이 없으면 없다.
	assert.equal(rankCapNote(envelope(99), 100, 312, ['작곡가', '명']), '');
	assert.equal(rankCapNote(null, 100, 312, ['작곡가', '명']), '');
});

test("a 작곡가 page's capped 많이 튼 곡 subtitle says out of how many", () => {
	assert.equal(rankCapSubtitle(envelope(100), 100, 212, '곡'), ' · 상위 100곡 (212곡 중)');
	assert.equal(rankCapSubtitle(envelope(100), 100, 1204, '곡'), ' · 상위 100곡 (1,204곡 중)');
	assert.equal(rankCapSubtitle(envelope(100), 100, undefined, '곡'), ' · 상위 100곡');
	assert.equal(rankCapSubtitle(envelope(100), 100, null, '곡'), ' · 상위 100곡');
	assert.equal(rankCapSubtitle(envelope(100), 100, 100, '곡'), '');
	assert.equal(rankCapSubtitle(envelope(99), 100, 212, '곡'), '');
	assert.equal(rankCapSubtitle(null, 100, 212, '곡'), '');
});

test('under one 시대 the 시대별 분포 card says why it shows no 비율', () => {
	assert.equal(eraOnlyText('바로크'), '바로크만 보고 있습니다 · 비율은 모든 시대에서 보입니다');
	assert.equal(
		eraOnlyText('시대 미상'),
		'시대 미상만 보고 있습니다 · 비율은 모든 시대에서 보입니다'
	);
	// 모든 시대: 말이 없고 카드는 그대로다.
	assert.equal(eraOnlyText(''), '');
});

test('under one 요일 the 요일별 선곡 card says why it shows no 비율', () => {
	assert.equal(weekdayOnlyText('토요일'), '토요일만 보고 있습니다 · 비율은 모든 요일에서 보입니다');
	// 모든 요일: 말이 없고 카드는 그대로다.
	assert.equal(weekdayOnlyText(''), '');
});

test('a period with one 장르 says so instead of a 100% 장르 donut', () => {
	const one = (genre, count) => ({ total_plays: count, labels: [genre], values: [count] });
	// 지난 학기가 없다(전체 기간, 첫 학기).
	assert.equal(oneGenreText(one('협주곡', 18)), '이 기간에 튼 18곡이 모두 협주곡입니다');
	assert.equal(oneGenreText(one('협주곡', 1234), null), '이 기간에 튼 1,234곡이 모두 협주곡입니다');
	assert.equal(oneGenreText(one('기타', 3), undefined), '이 기간에 튼 3곡이 모두 기타입니다');
	assert.equal(oneGenreText(one('독주곡', 1)), '이 기간에 튼 1곡은 독주곡입니다');
	// values 가 없으면 total_plays 로 센다.
	assert.equal(
		oneGenreText({ total_plays: 7, labels: ['교향곡'] }),
		'이 기간에 튼 7곡이 모두 교향곡입니다'
	);
	// 지난 학기에도 같은 장르뿐이거나, 지난 학기에 선곡이 없다: 견줄 것이 없다.
	assert.equal(
		oneGenreText(one('협주곡', 5), one('협주곡', 12)),
		'이 기간에 튼 5곡이 모두 협주곡입니다'
	);
	assert.equal(
		oneGenreText(one('협주곡', 5), { total_plays: 0, labels: [], values: [] }),
		'이 기간에 튼 5곡이 모두 협주곡입니다'
	);
	// 학기 결산은 기간을 '이 학기에'라 부른다(통계와 작곡가 페이지는 그대로 '이 기간에').
	assert.equal(
		oneGenreText(one('협주곡', 200), null, '이 학기에'),
		'이 학기에 튼 200곡이 모두 협주곡입니다'
	);
	assert.equal(
		oneGenreText(one('협주곡', 1), null, '이 학기에'),
		'이 학기에 튼 1곡은 협주곡입니다'
	);
	assert.equal(
		oneGenreText(one('협주곡', 160), one('협주곡', 12), undefined),
		'이 기간에 튼 160곡이 모두 협주곡입니다'
	);
	assert.equal(oneGenreText(one('협주곡', 2), one('교향곡', 3), '이 학기에'), '');
});

test('a period with one 시대 says so instead of a 100% 시대 donut', () => {
	const one = (era, count) => ({ total_plays: count, labels: [era], values: [count] });
	assert.equal(
		oneEraText({ labels: ['낭만'], values: [160], total_plays: 160 }),
		'이 기간에 튼 160곡이 모두 낭만입니다'
	);
	assert.equal(oneEraText(one('낭만', 1)), '이 기간에 튼 1곡은 낭만입니다');
	assert.equal(oneEraText(one('바로크', 1234), null), '이 기간에 튼 1,234곡이 모두 바로크입니다');
	// 모든 선곡이 시대 미상(eraDistribution 의 맨 뒤 '미상')이면 화면의 이름으로 쓴다.
	assert.equal(oneEraText(one('미상', 12)), '이 기간에 튼 12곡이 모두 시대 미상입니다');
	// 0곡인 시대는 세지 않는다.
	assert.equal(
		oneEraText({ total_plays: 5, labels: ['낭만', '바로크'], values: [5, 0] }),
		'이 기간에 튼 5곡이 모두 낭만입니다'
	);
	// 지난 학기에도 같은 시대뿐이거나, 지난 학기에 선곡이 없다: 견줄 것이 없다.
	assert.equal(oneEraText(one('낭만', 5), one('낭만', 12)), '이 기간에 튼 5곡이 모두 낭만입니다');
	assert.equal(
		oneEraText(one('낭만', 5), { total_plays: 0, labels: [], values: [] }),
		'이 기간에 튼 5곡이 모두 낭만입니다'
	);
	assert.equal(
		oneEraText(one('낭만', 5), { total_plays: 3, labels: ['낭만', '바로크'], values: [3, 0] }),
		'이 기간에 튼 5곡이 모두 낭만입니다'
	);
	// 학기 결산은 기간을 '이 학기에'라 부른다.
	assert.equal(
		oneEraText(one('낭만', 160), null, '이 학기에'),
		'이 학기에 튼 160곡이 모두 낭만입니다'
	);
	assert.equal(oneEraText(one('미상', 1), null, '이 학기에'), '이 학기에 튼 1곡은 시대 미상입니다');
});

test('the 시대 donut stays when there is more than one 시대 to show', () => {
	const one = (era, count) => ({ total_plays: count, labels: [era], values: [count] });
	// 이 기간에 시대가 둘이다(시대 미상도 하나로 센다).
	assert.equal(oneEraText({ total_plays: 5, labels: ['낭만', '바로크'], values: [3, 2] }), '');
	assert.equal(oneEraText({ total_plays: 5, labels: ['낭만', '미상'], values: [3, 2] }), '');
	// 지난 학기에 다른 시대가 있었다: 표로 보기의 변화가 뜻이 있다.
	assert.equal(
		oneEraText(one('낭만', 3), { total_plays: 2, labels: ['낭만', '바로크'], values: [1, 1] }),
		''
	);
	assert.equal(oneEraText(one('낭만', 3), one('미상', 2)), '');
	// 선곡이 없거나, 아직 답이 없다.
	assert.equal(oneEraText({ total_plays: 0, labels: [], values: [] }), '');
	assert.equal(oneEraText({ total_plays: 0, labels: ['낭만'], values: [0] }), '');
	assert.equal(oneEraText(null), '');
	assert.equal(oneEraText(undefined), '');
});

test('the 장르 donut stays when there is more than one 장르 to show', () => {
	const one = (genre, count) => ({ total_plays: count, labels: [genre], values: [count] });
	// 지난 학기에 다른 장르가 있었다: 표로 보기의 변화가 뜻이 있다.
	assert.equal(oneGenreText(one('협주곡', 2), one('교향곡', 3)), '');
	assert.equal(
		oneGenreText(one('협주곡', 2), {
			total_plays: 5,
			labels: ['교향곡', '협주곡'],
			values: [3, 2]
		}),
		''
	);
	// 이 기간에 장르가 둘이다.
	assert.equal(oneGenreText({ total_plays: 5, labels: ['교향곡', '협주곡'], values: [3, 2] }), '');
	// 선곡이 없거나, 아직 답이 없다.
	assert.equal(oneGenreText({ total_plays: 0, labels: [], values: [] }), '');
	assert.equal(oneGenreText(null), '');
	assert.equal(oneGenreText(undefined), '');
	assert.equal(oneGenreText({ total_plays: 0, labels: ['협주곡'], values: [0] }), '');
});

test('one known 시대 beside 시대 미상 gives the reason 시대 다양성 is 0%', () => {
	const env = (labels, values) => ({ labels, values });
	assert.equal(
		oneKnownEraText(env(['바로크', '낭만', '미상'], [0, 31, 9])),
		'시대를 아는 31곡이 모두 낭만'
	);
	assert.equal(oneKnownEraText(env(['낭만', '미상'], [1, 4])), '시대를 아는 1곡은 낭만');
	assert.equal(oneKnownEraText(env(['바로크', '낭만', '미상'], [2, 3, 5])), '');
	// 모두 시대 미상, 또는 미상이 없으면 oneEraText 의 일이다.
	assert.equal(oneKnownEraText(env(['낭만', '미상'], [0, 4])), '');
	assert.equal(oneKnownEraText(env(['낭만', '미상'], [31, 0])), '');
	assert.equal(oneKnownEraText(env(['낭만'], [31])), '');
	assert.equal(oneKnownEraText(null), '');
	assert.equal(oneKnownEraText(undefined), '');
});

test('the 다양성 추이 leaves out a line that is 0% all along', () => {
	const env = (labels, values) => ({
		total_plays: values.reduce((a, b) => a + b, 0),
		labels,
		values
	});
	const eras = env(['바로크', '고전', '낭만', '미상'], [12, 9, 10, 0]);
	const genres = env(['교향곡', '협주곡'], [20, 11]);
	const both = { era: true, genre: true, note: '', empty: '' };
	// 시대도 장르도 여럿: 두 계열을 그대로.
	assert.deepEqual(diversityTrendPlan({ eraName: '', eras, genres }), both);
	// 모두 한 장르: 장르 다양성을 빼고 까닭을 적는다.
	assert.deepEqual(diversityTrendPlan({ eraName: '', eras, genres: env(['협주곡'], [31]) }), {
		era: true,
		genre: false,
		note: '이 기간에 튼 31곡이 모두 협주곡이라 장르 다양성(늘 0%)은 긋지 않습니다',
		empty: ''
	});
	// 모두 한 시대(0곡인 시대는 세지 않는다): 시대 다양성을 뺀다.
	assert.deepEqual(
		diversityTrendPlan({ eras: env(['바로크', '낭만', '미상'], [0, 31, 0]), genres }),
		{
			era: false,
			genre: true,
			note: '이 기간에 튼 31곡이 모두 낭만이라 시대 다양성(늘 0%)은 긋지 않습니다',
			empty: ''
		}
	);
	// 받침이 없는 이름은 '라'.
	assert.equal(
		diversityTrendPlan({ eras: env(['바로크'], [4]), genres }).note,
		'이 기간에 튼 4곡이 모두 바로크라 시대 다양성(늘 0%)은 긋지 않습니다'
	);
	// 모두 시대 미상: 시대 다양성은 미상을 빼고 재므로 역시 늘 0%.
	assert.equal(
		diversityTrendPlan({ eras: env(['낭만', '미상'], [0, 4]), genres }).note,
		'이 기간에 튼 4곡이 모두 시대 미상이라 시대 다양성(늘 0%)은 긋지 않습니다'
	);
	// 시대를 아는 선곡이 모두 한 시대이고 나머지가 시대 미상: 시대 다양성은 미상을 빼고 재므로 역시 늘 0%.
	assert.deepEqual(diversityTrendPlan({ eras: env(['낭만', '미상'], [3, 2]), genres }), {
		era: false,
		genre: true,
		note: '이 기간에 시대를 아는 3곡이 모두 낭만이라 시대 다양성(늘 0%)은 긋지 않습니다',
		empty: ''
	});
	assert.equal(
		diversityTrendPlan({ eras: env(['바로크', '낭만', '미상'], [0, 1, 5]), genres }).note,
		'이 기간에 시대를 아는 1곡은 낭만이라 시대 다양성(늘 0%)은 긋지 않습니다'
	);
	// 시대를 아는 선곡이 두 시대면 미상이 있어도 그대로.
	assert.deepEqual(
		diversityTrendPlan({ eras: env(['바로크', '낭만', '미상'], [2, 3, 5]), genres }),
		both
	);
	// 시대 하나를 고르면(?era=) 시대 계열은 원래 없고, 말은 그대로.
	assert.deepEqual(
		diversityTrendPlan({ eraName: '낭만', eras: env(['낭만', '미상'], [3, 2]), genres }),
		{ era: false, genre: true, note: '', empty: '' }
	);
	// 1곡.
	assert.equal(
		diversityTrendPlan({ eras, genres: env(['협주곡'], [1]) }).note,
		'이 기간에 튼 1곡은 협주곡이라 장르 다양성(늘 0%)은 긋지 않습니다'
	);
});

test('the 다양성 추이 says it is 0% all along when no line is left', () => {
	const one = (label, count) => ({ total_plays: count, labels: [label], values: [count] });
	// 모두 한 시대의 한 장르.
	assert.deepEqual(diversityTrendPlan({ eras: one('낭만', 31), genres: one('협주곡', 31) }), {
		era: false,
		genre: false,
		note: '',
		empty: '이 기간에 튼 31곡이 모두 낭만 협주곡이라 다양성 추이는 늘 0%입니다'
	});
	assert.equal(
		diversityTrendPlan({ eras: one('미상', 4), genres: one('기타', 4) }).empty,
		'이 기간에 튼 4곡이 모두 시대 미상 기타라 다양성 추이는 늘 0%입니다'
	);
	assert.equal(
		diversityTrendPlan({ eras: one('낭만', 1), genres: one('협주곡', 1) }).empty,
		'이 기간에 튼 1곡은 낭만 협주곡이라 다양성 추이는 늘 0%입니다'
	);
	// 모두 한 장르이고 시대를 아는 선곡이 모두 한 시대(나머지는 시대 미상): 두 수를 다 말한다.
	const eras = { labels: ['바로크', '낭만', '미상'], values: [0, 31, 9] };
	assert.deepEqual(diversityTrendPlan({ eras, genres: one('협주곡', 40) }), {
		era: false,
		genre: false,
		note: '',
		empty:
			'이 기간에 튼 40곡이 모두 협주곡이고 시대를 아는 31곡이 모두 낭만이라 다양성 추이는 늘 0%입니다'
	});
	// 받침이 없는 장르는 '고'.
	assert.equal(
		diversityTrendPlan({ eras, genres: one('소나타', 40) }).empty,
		'이 기간에 튼 40곡이 모두 소나타고 시대를 아는 31곡이 모두 낭만이라 다양성 추이는 늘 0%입니다'
	);
	// ?era= 를 고르면 지금처럼 '낭만만 보고 있고 …'.
	assert.equal(
		diversityTrendPlan({ eraName: '낭만', eras, genres: one('협주곡', 31) }).empty,
		'낭만만 보고 있고 그 31곡이 모두 협주곡이라 다양성 추이는 늘 0%입니다'
	);
	// 시대 하나를 고르고(?era=) 모두 한 장르.
	assert.deepEqual(
		diversityTrendPlan({ eraName: '낭만', eras: one('낭만', 31), genres: one('협주곡', 31) }),
		{
			era: false,
			genre: false,
			note: '',
			empty: '낭만만 보고 있고 그 31곡이 모두 협주곡이라 다양성 추이는 늘 0%입니다'
		}
	);
	assert.equal(
		diversityTrendPlan({ eraName: '시대 미상', eras: null, genres: one('협주곡', 1) }).empty,
		'시대 미상만 보고 있고 그 1곡은 협주곡이라 다양성 추이는 늘 0%입니다'
	);
});

test('the 다양성 추이 keeps its lines while loading and under one 시대 with several 장르', () => {
	const genres = { total_plays: 5, labels: ['교향곡', '협주곡'], values: [3, 2] };
	const one = (label, count) => ({ total_plays: count, labels: [label], values: [count] });
	// 시대 하나만 보면 시대 계열은 원래 없다(#374): 말도 없다.
	assert.deepEqual(diversityTrendPlan({ eraName: '낭만', eras: one('낭만', 5), genres }), {
		era: false,
		genre: true,
		note: '',
		empty: ''
	});
	// 아직 답이 없다: 두 계열을 모두 둔다.
	const both = { era: true, genre: true, note: '', empty: '' };
	assert.deepEqual(diversityTrendPlan({ eraName: '', eras: null, genres: null }), both);
	assert.deepEqual(diversityTrendPlan({ eras: one('낭만', 5), genres: undefined }), both);
	assert.deepEqual(diversityTrendPlan({ eras: undefined, genres: one('협주곡', 5) }), both);
	assert.deepEqual(diversityTrendPlan(), both);
	assert.deepEqual(diversityTrendPlan({ eraName: '낭만', eras: null, genres: null }), {
		...both,
		era: false
	});
	// 선곡이 없다: 그릴 것이 없으니 말도 없다(카드는 '데이터가 없습니다').
	const none = { total_plays: 0, labels: [], values: [] };
	assert.deepEqual(diversityTrendPlan({ eras: none, genres: none }), both);
});
