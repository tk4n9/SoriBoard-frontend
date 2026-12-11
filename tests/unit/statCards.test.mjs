import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	requestGroups,
	eraDistribution,
	genreDistribution,
	diversityTiles,
	DERIVED_CARDS,
	retryKeys,
	previousRetryRequests,
	failedCardNames,
	loadStatusText,
	withPreviousFailure,
	withFailedLines,
	emptyPeriodText,
	emptyPeriodState,
	withEmptyPeriod
} from '../../src/lib/statCards.js';
import { unknownEraNote } from '../../src/lib/statTable.js';

test('the genre card is drawn from the diversity answer', () => {
	assert.equal(DERIVED_CARDS.genres, 'diversity');
});

test('a full load asks for diversity once, for both its cards', () => {
	assert.deepEqual(requestGroups(['summary', 'composers', 'diversity', 'genres']), [
		['summary', ['summary']],
		['composers', ['composers']],
		['diversity', ['diversity', 'genres']]
	]);
});

test('a derived card listed first still groups under its request', () => {
	assert.deepEqual(requestGroups(['genres', 'summary', 'diversity']), [
		['diversity', ['genres', 'diversity']],
		['summary', ['summary']]
	]);
});

test('a diversity-only reload does not cover the genre card', () => {
	assert.deepEqual(requestGroups(['diversity']), [['diversity', ['diversity']]]);
});

test('the genre card alone still asks for diversity', () => {
	assert.deepEqual(requestGroups(['genres']), [['diversity', ['genres']]]);
});

test('cards with no derived entry ask for themselves', () => {
	assert.deepEqual(requestGroups(['a', 'b'], {}), [
		['a', ['a']],
		['b', ['b']]
	]);
});

test('genreDistribution takes summary.genre and the answer total and filters', () => {
	const diversity = {
		filters: { start: '2026-09-01', end: '2026-10-26', bucket: 'week' },
		total_plays: 134,
		summary: {
			distinct_works: 18,
			era: { labels: ['바로크'], values: [134], unknown_share: 0, entropy: 0, evenness: 0 },
			genre: { labels: ['교향곡', '기타'], values: [100, 34], entropy: 0.56, evenness: 0.31 }
		},
		timeline: { bucket: 'week', labels: [], plays: [] }
	};
	assert.deepEqual(genreDistribution(diversity), {
		filters: { start: '2026-09-01', end: '2026-10-26', bucket: 'week' },
		total_plays: 134,
		labels: ['교향곡', '기타'],
		values: [100, 34]
	});
});

test('genreDistribution of an empty answer has no labels', () => {
	const empty = genreDistribution({
		filters: {},
		total_plays: 0,
		summary: { genre: { labels: [], values: [] } }
	});
	assert.deepEqual(empty.labels, []);
	assert.equal(empty.total_plays, 0);
});

// 시대별 분포도 다양성 응답으로 그린다: summary.era 는 '미상'을 빼고 주므로 총계에서 모자란 수를 '미상'으로 붙인다.
/** @param {number} total @param {string[]} labels @param {number[]} values @param {number} share */
const eraAnswer = (total, labels, values, share) => ({
	filters: { semester_id: '2', start: '2026-03-01', end: '2026-08-31', bucket: 'month' },
	total_plays: total,
	summary: {
		distinct_works: 30,
		era: { labels, values, unknown_share: share, entropy: 1.2, evenness: 0.7 },
		genre: { labels: ['교향곡'], values: [total], entropy: 0, evenness: 0 }
	},
	timeline: { bucket: 'month', labels: [], plays: [] }
});

test('the era card is drawn from the diversity answer', () => {
	assert.equal(DERIVED_CARDS.eras, 'diversity');
	assert.deepEqual(requestGroups(['summary', 'eras', 'diversity', 'genres', 'diversityTiles']), [
		['summary', ['summary']],
		['diversity', ['eras', 'diversity', 'genres', 'diversityTiles']]
	]);
	// A 주별/월별 reload does not cover the era card (it stays drawn).
	assert.deepEqual(requestGroups(['diversity']), [['diversity', ['diversity']]]);
});

test('eraDistribution appends 미상 = total − the known 시대 after them', () => {
	const eras = eraDistribution(eraAnswer(520, ['중세', '바로크', '낭만'], [47, 92, 274], 0.2058));
	assert.deepEqual(eras.labels, ['중세', '바로크', '낭만', '미상']);
	assert.deepEqual(eras.values, [47, 92, 274, 107]);
});

test('eraDistribution adds no 미상 when the 시대 add up to the total', () => {
	const eras = eraDistribution(eraAnswer(134, ['바로크', '고전'], [100, 34], 0));
	assert.deepEqual(eras.labels, ['바로크', '고전']);
	assert.deepEqual(eras.values, [100, 34]);
	assert.equal(eras.unknown_share, 0);
});

test('eraDistribution of an empty answer has no labels', () => {
	const eras = eraDistribution(eraAnswer(0, [], [], 0));
	assert.deepEqual(eras.labels, []);
	assert.deepEqual(eras.values, []);
	assert.equal(eras.total_plays, 0);
});

test('eraDistribution of a 미상-only answer is one 미상 slice', () => {
	const eras = eraDistribution(eraAnswer(108, [], [], 1));
	assert.deepEqual(eras.labels, ['미상']);
	assert.deepEqual(eras.values, [108]);
	assert.equal(eras.unknown_share, 1);
});

test('eraDistribution keeps the filters, the total and unknown_share, like stats/eras', () => {
	const answer = eraAnswer(520, ['중세', '낭만'], [100, 300], 0.2308);
	assert.deepEqual(eraDistribution(answer), {
		filters: answer.filters,
		total_plays: 520,
		labels: ['중세', '낭만', '미상'],
		values: [100, 300, 120],
		unknown_share: 0.2308
	});
	// The answer itself is left as it was.
	assert.deepEqual(answer.summary.era.labels, ['중세', '낭만']);
	assert.deepEqual(answer.summary.era.values, [100, 300]);
});

test('eraDistribution gives the same 시대 미상 note as the stats/eras envelope', () => {
	const fromEras = {
		filters: {},
		total_plays: 520,
		labels: ['중세', '바로크', '고전', '낭만', '근현대', '미상'],
		values: [47, 92, 48, 183, 43, 107],
		items: [],
		unknown_share: 0.2058
	};
	const derived = eraDistribution(
		eraAnswer(520, ['중세', '바로크', '고전', '낭만', '근현대'], [47, 92, 48, 183, 43], 0.2058)
	);
	assert.equal(unknownEraNote(derived), unknownEraNote(fromEras));
	assert.equal(unknownEraNote(derived), '시대 미상 비율 20.6% — 일부 작곡가 데이터 미반영');
	// Below 20%: no note either way.
	const quiet = eraDistribution(eraAnswer(184, ['낭만'], [150], 0.1848));
	assert.equal(unknownEraNote(quiet), '');
});

test('retryKeys: the era card retries every failed card of the diversity request', () => {
	const errors = {
		eras: '불러오지 못했습니다',
		diversity: '불러오지 못했습니다',
		genres: '불러오지 못했습니다',
		diversityTiles: '불러오지 못했습니다',
		composers: '불러오지 못했습니다'
	};
	const keys = retryKeys('eras', errors);
	assert.deepEqual(keys, ['diversity', 'eras', 'genres', 'diversityTiles']);
	assert.deepEqual(requestGroups(keys), [['diversity', keys]]);
	assert.deepEqual(retryKeys('genres', errors), keys);
	// Its 지난 학기 retry re-asks the previous diversity, once.
	assert.deepEqual(previousRetryRequests(keys, ['diversity', 'works']), ['diversity']);
});

test('the 선곡 다양성 tiles are drawn from the diversity answer', () => {
	assert.equal(DERIVED_CARDS.diversityTiles, 'diversity');
});

test('a full load asks for diversity once, for the tiles too', () => {
	assert.deepEqual(requestGroups(['summary', 'diversity', 'genres', 'diversityTiles']), [
		['summary', ['summary']],
		['diversity', ['diversity', 'genres', 'diversityTiles']]
	]);
});

test('a 주별/월별 reload covers neither the genre card nor the tiles', () => {
	assert.deepEqual(requestGroups(['diversity', 'timeline']), [
		['diversity', ['diversity']],
		['timeline', ['timeline']]
	]);
});

test('diversityTiles takes the summary, which does not depend on the bucket', () => {
	const summary = {
		distinct_works: 18,
		era: { labels: ['바로크'], values: [134], unknown_share: 0, entropy: 0, evenness: 0 },
		genre: { labels: ['교향곡', '기타'], values: [100, 34], entropy: 0.56, evenness: 0.31 }
	};
	const answer = (bucket) => ({
		filters: { bucket },
		total_plays: 134,
		summary,
		timeline: { bucket, labels: [], plays: [] }
	});
	assert.equal(diversityTiles(answer('week')), summary);
	assert.deepEqual(diversityTiles(answer('week')), diversityTiles(answer('month')));
});

test('retryKeys: a card with its own request retries only itself', () => {
	const errors = { works: '불러오지 못했습니다', composers: '불러오지 못했습니다' };
	assert.deepEqual(retryKeys('composers', errors), ['composers']);
});

test('retryKeys: the genre card retries every failed card of the diversity request', () => {
	const errors = {
		diversity: '불러오지 못했습니다',
		genres: '불러오지 못했습니다',
		diversityTiles: '불러오지 못했습니다',
		composers: '불러오지 못했습니다'
	};
	const keys = retryKeys('genres', errors);
	assert.deepEqual(keys, ['diversity', 'genres', 'diversityTiles']);
	// one fetch for all three
	assert.deepEqual(requestGroups(keys), [['diversity', keys]]);
	assert.deepEqual(retryKeys('diversity', errors), keys);
	assert.deepEqual(retryKeys('diversityTiles', errors), keys);
});

test('retryKeys: when only the genre card failed, it retries the genre card alone', () => {
	assert.deepEqual(retryKeys('genres', { diversity: '', genres: '불러오지 못했습니다' }), [
		'genres'
	]);
});

test('retryKeys never includes a card without an error', () => {
	const errors = { diversity: '', genres: '불러오지 못했습니다', diversityTiles: '' };
	assert.deepEqual(retryKeys('diversity', errors), ['genres']);
	assert.deepEqual(retryKeys('composers', errors), []);
	assert.deepEqual(retryKeys('summary', {}), []);
});

test('previousRetryRequests: the tiles retry re-asks the failed previous diversity only', () => {
	assert.deepEqual(previousRetryRequests(['diversityTiles'], ['summary', 'diversity', 'works']), [
		'diversity'
	]);
});

test('previousRetryRequests: the cards of one request re-ask it once', () => {
	assert.deepEqual(
		previousRetryRequests(['diversity', 'genres', 'diversityTiles'], ['diversity']),
		['diversity']
	);
});

test("previousRetryRequests: a card never re-asks another card's previous request", () => {
	assert.deepEqual(previousRetryRequests(['composers'], ['diversity']), []);
	assert.deepEqual(previousRetryRequests(['works'], ['works', 'firstWorks']), ['works']);
	assert.deepEqual(previousRetryRequests(['firstComposers'], ['firstComposers', 'firstWorks']), [
		'firstComposers'
	]);
});

test('previousRetryRequests: nothing failed, nothing re-asked', () => {
	assert.deepEqual(previousRetryRequests(['diversity', 'genres', 'eras'], []), []);
	assert.deepEqual(previousRetryRequests([], ['diversity']), []);
});

// 페이지 순서의 [카드, 이름]. 선곡 다양성의 칸과 다양성 차트는 같은 이름으로 읽는다.
const CARDS = [
	['summary', '요약'],
	['eras', '시대별 분포'],
	['genres', '장르별 분포'],
	['works', '많이 튼 곡'],
	['diversityTiles', '선곡 다양성'],
	['diversity', '선곡 다양성']
];
const settled = {
	summary: false,
	eras: false,
	genres: false,
	works: false,
	diversityTiles: false,
	diversity: false
};
const AGAIN = '각 카드의 다시 시도로 다시 부를 수 있습니다.';

test('loadStatusText: silent while any card is loading', () => {
	assert.equal(loadStatusText({ ...settled, works: true }, {}, CARDS), '');
	assert.equal(
		loadStatusText({ ...settled, works: true }, { eras: '불러오지 못했습니다' }, CARDS),
		''
	);
});

test('loadStatusText: every card loaded', () => {
	assert.equal(loadStatusText(settled, {}, CARDS), '모든 카드를 불러왔습니다.');
	assert.equal(
		loadStatusText(settled, { eras: '', works: '' }, CARDS),
		'모든 카드를 불러왔습니다.'
	);
});

test('loadStatusText: one failed card is named', () => {
	assert.equal(
		loadStatusText(settled, { works: '불러오지 못했습니다' }, CARDS),
		`카드 1개를 불러오지 못했습니다: 많이 튼 곡. ${AGAIN}`
	);
});

test('loadStatusText: failed cards in page order, a shared name once', () => {
	const errors = {
		diversity: '불러오지 못했습니다',
		diversityTiles: '불러오지 못했습니다',
		genres: '불러오지 못했습니다'
	};
	assert.equal(
		loadStatusText(settled, errors, CARDS),
		`카드 2개를 불러오지 못했습니다: 장르별 분포, 선곡 다양성. ${AGAIN}`
	);
	assert.equal(
		loadStatusText(settled, { works: 'x', summary: 'x', eras: 'x' }, CARDS),
		`카드 3개를 불러오지 못했습니다: 요약, 시대별 분포, 많이 튼 곡. ${AGAIN}`
	);
});

test('loadStatusText: one request drawing several cards names each of them (학기 결산)', () => {
	const cards = [
		['eras', '시대별 분포'],
		['diversity', '장르별 분포'],
		['diversity', '선곡 다양성']
	];
	assert.equal(
		loadStatusText({ eras: false, diversity: false }, { diversity: '불러오지 못했습니다' }, cards),
		`카드 2개를 불러오지 못했습니다: 장르별 분포, 선곡 다양성. ${AGAIN}`
	);
	assert.equal(loadStatusText({ eras: false, diversity: true }, {}, cards), '');
});

test('loadStatusText: an error on an unlisted card is ignored', () => {
	assert.equal(
		loadStatusText(settled, { drill: '불러오지 못했습니다' }, CARDS),
		'모든 카드를 불러왔습니다.'
	);
});

test('failedCardNames: empty while any card is loading', () => {
	assert.deepEqual(
		failedCardNames({ ...settled, works: true }, { eras: 'x', summary: 'x' }, CARDS),
		[]
	);
});

test('failedCardNames: distinct names in page order, a shared name once', () => {
	const errors = { works: 'x', diversity: 'x', diversityTiles: 'x', summary: 'x', eras: 'x' };
	assert.deepEqual(failedCardNames(settled, errors, CARDS), [
		'요약',
		'시대별 분포',
		'많이 튼 곡',
		'선곡 다양성'
	]);
});

test('failedCardNames: empty when nothing failed', () => {
	assert.deepEqual(failedCardNames(settled, {}, CARDS), []);
	assert.deepEqual(failedCardNames(settled, { eras: '', drill: 'x' }, CARDS), []);
});

test('loadStatusText: with retryAll the last sentence names 모두 다시 시도 as well', () => {
	const errors = { summary: 'x', works: 'x' };
	assert.equal(
		loadStatusText(settled, errors, CARDS, { retryAll: true }),
		'카드 2개를 불러오지 못했습니다: 요약, 많이 튼 곡. 각 카드의 다시 시도나 모두 다시 시도로 다시 부를 수 있습니다.'
	);
	assert.equal(
		loadStatusText(settled, errors, CARDS, { retryAll: false }),
		`카드 2개를 불러오지 못했습니다: 요약, 많이 튼 곡. ${AGAIN}`
	);
	assert.equal(loadStatusText(settled, {}, CARDS, { retryAll: true }), '모든 카드를 불러왔습니다.');
	assert.equal(loadStatusText({ ...settled, works: true }, errors, CARDS, { retryAll: true }), '');
});

test('loadStatusText: a card missing from loading counts as settled', () => {
	assert.equal(loadStatusText({ summary: false }, {}, CARDS), '모든 카드를 불러왔습니다.');
	assert.equal(
		loadStatusText({}, { eras: '불러오지 못했습니다' }, CARDS),
		`카드 1개를 불러오지 못했습니다: 시대별 분포. ${AGAIN}`
	);
});

const PREVIOUS =
	'지난 학기(2025-2학기)와 견준 수치를 불러오지 못했습니다. 지난 학기 수치 다시 시도로 다시 부를 수 있습니다.';

test('withPreviousFailure: an empty status stays empty (cards still loading)', () => {
	assert.equal(withPreviousFailure('', '2025-2학기'), '');
});

test('withPreviousFailure: no failed 지난 학기 leaves the status as it is', () => {
	assert.equal(withPreviousFailure('모든 카드를 불러왔습니다.', ''), '모든 카드를 불러왔습니다.');
});

test('withPreviousFailure: the success sentence, then the 지난 학기 sentence', () => {
	assert.equal(
		withPreviousFailure('모든 카드를 불러왔습니다.', '2025-2학기'),
		`모든 카드를 불러왔습니다. ${PREVIOUS}`
	);
});

test('withPreviousFailure: failed cards first, then the 지난 학기 sentence', () => {
	const cards = loadStatusText(settled, { works: '불러오지 못했습니다' }, CARDS);
	assert.equal(
		withPreviousFailure(cards, '2025-2학기'),
		`카드 1개를 불러오지 못했습니다: 많이 튼 곡. ${AGAIN} ${PREVIOUS}`
	);
});

const ALL_LOADED = '모든 카드를 불러왔습니다.';
const COMPOSER_LINE = ['작곡가 정보를 불러오지 못했습니다.', '작곡가 정보 다시 시도'];
const WHOLE_LINE = ['전체 기록의 처음·마지막 날을 불러오지 못했습니다.', '전체 기록 다시 시도'];
const COMPOSER_SENTENCE =
	'작곡가 정보를 불러오지 못했습니다. 작곡가 정보 다시 시도로 다시 부를 수 있습니다.';
const WHOLE_SENTENCE =
	'전체 기록의 처음·마지막 날을 불러오지 못했습니다. 전체 기록 다시 시도로 다시 부를 수 있습니다.';

test('withFailedLines: an empty status stays empty even with failed lines', () => {
	assert.equal(withFailedLines('', { lead: [COMPOSER_LINE], tail: [WHOLE_LINE] }), '');
});

test('withFailedLines: no failed lines leave the status as it is', () => {
	assert.equal(withFailedLines(ALL_LOADED, {}), ALL_LOADED);
	assert.equal(withFailedLines(ALL_LOADED), ALL_LOADED);
	assert.equal(withFailedLines(ALL_LOADED, { lead: [false, ''], tail: [null] }), ALL_LOADED);
});

test('withFailedLines: a lead line goes before the status', () => {
	assert.equal(
		withFailedLines(ALL_LOADED, { lead: [COMPOSER_LINE] }),
		`${COMPOSER_SENTENCE} ${ALL_LOADED}`
	);
});

test('withFailedLines: a tail line goes after the status and any 지난 학기 sentence', () => {
	assert.equal(
		withFailedLines(withPreviousFailure(ALL_LOADED, '2025-2학기'), { tail: [WHOLE_LINE] }),
		`${ALL_LOADED} ${PREVIOUS} ${WHOLE_SENTENCE}`
	);
});

test('withFailedLines: several lines keep their order, falsy ones are skipped', () => {
	assert.equal(
		withFailedLines('상태.', {
			lead: [['가.', '가 다시 시도'], false, ['나.', '나 다시 시도']],
			tail: [
				['다.', '다 다시 시도'],
				['라.', '라 다시 시도']
			]
		}),
		'가. 가 다시 시도로 다시 부를 수 있습니다. 나. 나 다시 시도로 다시 부를 수 있습니다. 상태. ' +
			'다. 다 다시 시도로 다시 부를 수 있습니다. 라. 라 다시 시도로 다시 부를 수 있습니다.'
	);
});

test('withFailedLines: 작곡가 정보 and 전체 기록 both failed around loaded cards', () => {
	assert.equal(
		withFailedLines(ALL_LOADED, { lead: [COMPOSER_LINE], tail: [WHOLE_LINE] }),
		'작곡가 정보를 불러오지 못했습니다. 작곡가 정보 다시 시도로 다시 부를 수 있습니다. ' +
			'모든 카드를 불러왔습니다. ' +
			'전체 기록의 처음·마지막 날을 불러오지 못했습니다. 전체 기록 다시 시도로 다시 부를 수 있습니다.'
	);
});

test('emptyPeriodText: 전체 view says the period has no plays', () => {
	assert.equal(
		emptyPeriodText({ wholePeriod: false, individual: false }),
		'이 기간에는 선곡이 없습니다.'
	);
	assert.equal(emptyPeriodText({ wholePeriod: true, individual: false }), '아직 선곡이 없습니다.');
});

test('emptyPeriodText: 전체 view ignores 견습 포함', () => {
	assert.equal(
		emptyPeriodText({ wholePeriod: false, individual: false, includeMentees: true }),
		'이 기간에는 선곡이 없습니다.'
	);
});

test('emptyPeriodText: 개인 view says this 지기 played nothing', () => {
	assert.equal(
		emptyPeriodText({ wholePeriod: false, individual: true }),
		'이 기간에는 이 지기가 튼 곡이 없습니다.'
	);
	assert.equal(
		emptyPeriodText({ wholePeriod: true, individual: true }),
		'아직 이 지기가 튼 곡이 없습니다.'
	);
});

test('emptyPeriodText: 견습 포함 counts the 지기 as 지기 or 견습 (학기 결산 wording)', () => {
	assert.equal(
		emptyPeriodText({ wholePeriod: false, individual: true, includeMentees: true }),
		'이 기간에는 이 지기가 지기·견습으로 튼 곡이 없습니다.'
	);
	assert.equal(
		emptyPeriodText({ wholePeriod: true, individual: true, includeMentees: true }),
		'아직 이 지기가 지기·견습으로 튼 곡이 없습니다.'
	);
});

const SEMESTER = { wholePeriod: false, wholeRecord: false };
const WHOLE = { wholePeriod: true, wholeRecord: true };

test('emptyPeriodState: 전체 view in a 학기 offers 전체 기간 only and ignores the club count', () => {
	assert.deepEqual(emptyPeriodState({ ...SEMESTER, individual: false }, 2887), {
		text: '이 기간에는 선곡이 없습니다.',
		widenWeekday: false,
		widenSlot: false,
		widenEra: false,
		widenRequested: false,
		widenPeriod: true,
		widenScope: false,
		widenMentees: false
	});
});

test('emptyPeriodState: 전체 view over the whole record offers nothing', () => {
	assert.deepEqual(emptyPeriodState({ ...WHOLE, individual: false }, undefined), {
		text: '아직 선곡이 없습니다.',
		widenWeekday: false,
		widenSlot: false,
		widenEra: false,
		widenRequested: false,
		widenPeriod: false,
		widenScope: false,
		widenMentees: false
	});
});

test("emptyPeriodState: 개인 view names the club's count and offers both", () => {
	assert.deepEqual(emptyPeriodState({ ...SEMESTER, individual: true }, 2887), {
		text: '이 기간에는 이 지기가 튼 곡이 없습니다 · 클럽 전체 2,887곡',
		widenWeekday: false,
		widenSlot: false,
		widenEra: false,
		widenRequested: false,
		widenPeriod: true,
		widenScope: true,
		widenMentees: false
	});
	assert.deepEqual(emptyPeriodState({ ...WHOLE, individual: true }, 5486), {
		text: '아직 이 지기가 튼 곡이 없습니다 · 클럽 전체 5,486곡',
		widenWeekday: false,
		widenSlot: false,
		widenEra: false,
		widenRequested: false,
		widenPeriod: false,
		widenScope: true,
		widenMentees: false
	});
});

test('emptyPeriodState: 견습 포함 keeps its wording and the count', () => {
	assert.equal(
		emptyPeriodState({ ...SEMESTER, individual: true, includeMentees: true }, 12).text,
		'이 기간에는 이 지기가 지기·견습으로 튼 곡이 없습니다 · 클럽 전체 12곡'
	);
});

test('emptyPeriodState: 개인 view without the club count (loading or failed) still offers 전체 통계', () => {
	for (const clubCount of [null, undefined]) {
		assert.deepEqual(emptyPeriodState({ ...SEMESTER, individual: true }, clubCount), {
			text: '이 기간에는 이 지기가 튼 곡이 없습니다.',
			widenWeekday: false,
			widenSlot: false,
			widenEra: false,
			widenRequested: false,
			widenPeriod: true,
			widenScope: true,
			widenMentees: false
		});
	}
});

test('emptyPeriodState: 개인 view where the club played nothing either offers no 전체 통계', () => {
	assert.deepEqual(emptyPeriodState({ ...SEMESTER, individual: true }, 0), {
		text: '이 기간에는 이 지기가 튼 곡이 없습니다.',
		widenWeekday: false,
		widenSlot: false,
		widenEra: false,
		widenRequested: false,
		widenPeriod: true,
		widenScope: false,
		widenMentees: false
	});
});

test('emptyPeriodState: 직접 지정 with both dates empty is the whole record', () => {
	const state = emptyPeriodState({ wholePeriod: false, wholeRecord: true, individual: false });
	assert.equal(state.widenPeriod, false);
	assert.equal(state.text, '이 기간에는 선곡이 없습니다.');
});

test('emptyPeriodState: 개인 view offers 견습 포함 first when the 지기 played as 견습', () => {
	assert.deepEqual(emptyPeriodState({ ...SEMESTER, individual: true }, 2887, 591), {
		text: '이 기간에는 이 지기가 튼 곡이 없습니다 · 견습으로 591곡 · 클럽 전체 2,887곡',
		widenWeekday: false,
		widenSlot: false,
		widenEra: false,
		widenRequested: false,
		widenPeriod: true,
		widenScope: true,
		widenMentees: true
	});
	assert.deepEqual(emptyPeriodState({ ...WHOLE, individual: true }, 5486, 1204), {
		text: '아직 이 지기가 튼 곡이 없습니다 · 견습으로 1,204곡 · 클럽 전체 5,486곡',
		widenWeekday: false,
		widenSlot: false,
		widenEra: false,
		widenRequested: false,
		widenPeriod: false,
		widenScope: true,
		widenMentees: true
	});
});

test('emptyPeriodState: 견습 count without the club count ends the sentence after it', () => {
	for (const clubCount of [null, undefined]) {
		assert.deepEqual(emptyPeriodState({ ...SEMESTER, individual: true }, clubCount, 591), {
			text: '이 기간에는 이 지기가 튼 곡이 없습니다 · 견습으로 591곡.',
			widenWeekday: false,
			widenSlot: false,
			widenEra: false,
			widenRequested: false,
			widenPeriod: true,
			widenScope: true,
			widenMentees: true
		});
	}
});

test('emptyPeriodState: no 견습 offer when the count is 0, unknown, or 견습 포함 is on', () => {
	for (const menteeCount of [0, null, undefined]) {
		assert.deepEqual(emptyPeriodState({ ...SEMESTER, individual: true }, 2887, menteeCount), {
			text: '이 기간에는 이 지기가 튼 곡이 없습니다 · 클럽 전체 2,887곡',
			widenWeekday: false,
			widenSlot: false,
			widenEra: false,
			widenRequested: false,
			widenPeriod: true,
			widenScope: true,
			widenMentees: false
		});
		assert.deepEqual(emptyPeriodState({ ...SEMESTER, individual: true }, 0, menteeCount), {
			text: '이 기간에는 이 지기가 튼 곡이 없습니다.',
			widenWeekday: false,
			widenSlot: false,
			widenEra: false,
			widenRequested: false,
			widenPeriod: true,
			widenScope: false,
			widenMentees: false
		});
	}
	assert.deepEqual(
		emptyPeriodState({ ...SEMESTER, individual: true, includeMentees: true }, 12, 591),
		{
			text: '이 기간에는 이 지기가 지기·견습으로 튼 곡이 없습니다 · 클럽 전체 12곡',
			widenWeekday: false,
			widenSlot: false,
			widenEra: false,
			widenRequested: false,
			widenPeriod: true,
			widenScope: true,
			widenMentees: false
		}
	);
});

test('emptyPeriodState: 전체 view never offers 견습 포함', () => {
	assert.deepEqual(emptyPeriodState({ ...SEMESTER, individual: false }, 2887, 591), {
		text: '이 기간에는 선곡이 없습니다.',
		widenWeekday: false,
		widenSlot: false,
		widenEra: false,
		widenRequested: false,
		widenPeriod: true,
		widenScope: false,
		widenMentees: false
	});
});

test('emptyPeriodState: 전체 view names what 전체 기간 holds', () => {
	assert.deepEqual(emptyPeriodState({ ...SEMESTER, individual: false }, 2887, undefined, 5486), {
		text: '이 기간에는 선곡이 없습니다 · 전체 기간 5,486곡',
		widenWeekday: false,
		widenSlot: false,
		widenEra: false,
		widenRequested: false,
		widenPeriod: true,
		widenScope: false,
		widenMentees: false
	});
});

test('emptyPeriodState: 개인 view puts 전체 기간 between the 견습 and club counts', () => {
	assert.deepEqual(emptyPeriodState({ ...SEMESTER, individual: true }, 2887, 12, 230), {
		text: '이 기간에는 이 지기가 튼 곡이 없습니다 · 견습으로 12곡 · 전체 기간 230곡 · 클럽 전체 2,887곡',
		widenWeekday: false,
		widenSlot: false,
		widenEra: false,
		widenRequested: false,
		widenPeriod: true,
		widenScope: true,
		widenMentees: true
	});
	assert.equal(
		emptyPeriodState({ ...SEMESTER, individual: true }, 2887, 0, 5486).text,
		'이 기간에는 이 지기가 튼 곡이 없습니다 · 전체 기간 5,486곡 · 클럽 전체 2,887곡'
	);
	for (const clubCount of [null, undefined]) {
		assert.equal(
			emptyPeriodState({ ...SEMESTER, individual: true }, clubCount, 591, 5486).text,
			'이 기간에는 이 지기가 튼 곡이 없습니다 · 견습으로 591곡 · 전체 기간 5,486곡'
		);
		assert.equal(
			emptyPeriodState({ ...SEMESTER, individual: true }, clubCount, undefined, 5486).text,
			'이 기간에는 이 지기가 튼 곡이 없습니다 · 전체 기간 5,486곡'
		);
	}
	assert.equal(
		emptyPeriodState({ ...SEMESTER, individual: true, includeMentees: true }, 2887, 591, 5486).text,
		'이 기간에는 이 지기가 지기·견습으로 튼 곡이 없습니다 · 전체 기간 5,486곡 · 클럽 전체 2,887곡'
	);
});

test('emptyPeriodState: no 전체 기간 offer when 전체 기간 holds nothing either', () => {
	assert.deepEqual(emptyPeriodState({ ...SEMESTER, individual: false }, undefined, undefined, 0), {
		text: '이 기간에는 선곡이 없습니다.',
		widenWeekday: false,
		widenSlot: false,
		widenEra: false,
		widenRequested: false,
		widenPeriod: false,
		widenScope: false,
		widenMentees: false
	});
	assert.deepEqual(emptyPeriodState({ ...SEMESTER, individual: true }, 2887, 591, 0), {
		text: '이 기간에는 이 지기가 튼 곡이 없습니다 · 견습으로 591곡 · 클럽 전체 2,887곡',
		widenWeekday: false,
		widenSlot: false,
		widenEra: false,
		widenRequested: false,
		widenPeriod: false,
		widenScope: true,
		widenMentees: true
	});
});

test('emptyPeriodState: without the 전체 기간 count (loading or failed) the result is as before', () => {
	for (const wholeCount of [null, undefined]) {
		assert.deepEqual(
			emptyPeriodState({ ...SEMESTER, individual: true }, 2887, 591, wholeCount),
			emptyPeriodState({ ...SEMESTER, individual: true }, 2887, 591)
		);
		assert.deepEqual(emptyPeriodState({ ...SEMESTER, individual: false }, 2887, 591, wholeCount), {
			text: '이 기간에는 선곡이 없습니다.',
			widenWeekday: false,
			widenSlot: false,
			widenEra: false,
			widenRequested: false,
			widenPeriod: true,
			widenScope: false,
			widenMentees: false
		});
	}
});

test('emptyPeriodState: 전체 기간 or an empty 직접 지정 ignores the 전체 기간 count', () => {
	for (const wholeCount of [0, 5486]) {
		assert.deepEqual(emptyPeriodState({ ...WHOLE, individual: true }, 5486, 1204, wholeCount), {
			text: '아직 이 지기가 튼 곡이 없습니다 · 견습으로 1,204곡 · 클럽 전체 5,486곡',
			widenWeekday: false,
			widenSlot: false,
			widenEra: false,
			widenRequested: false,
			widenPeriod: false,
			widenScope: true,
			widenMentees: true
		});
		assert.deepEqual(
			emptyPeriodState(
				{ wholePeriod: false, wholeRecord: true, individual: false },
				undefined,
				undefined,
				wholeCount
			),
			{
				text: '이 기간에는 선곡이 없습니다.',
				widenWeekday: false,
				widenSlot: false,
				widenEra: false,
				widenRequested: false,
				widenPeriod: false,
				widenScope: false,
				widenMentees: false
			}
		);
	}
});

const UPCOMING = { ...SEMESTER, upcoming: true };

test('emptyPeriodText: a 학기 not yet begun says so in 전체 and 개인', () => {
	for (const individual of [false, true])
		for (const includeMentees of [false, true])
			assert.equal(
				emptyPeriodText({ wholePeriod: false, individual, includeMentees, upcoming: true }),
				'아직 시작하지 않은 학기입니다.'
			);
});

test('emptyPeriodState: a 학기 not yet begun names 전체 기간 only, in 전체 and 개인', () => {
	for (const individual of [false, true]) {
		assert.deepEqual(emptyPeriodState({ ...UPCOMING, individual }, 2887, 591, 5755), {
			text: '아직 시작하지 않은 학기입니다 · 전체 기간 5,755곡',
			widenWeekday: false,
			widenSlot: false,
			widenEra: false,
			widenRequested: false,
			widenPeriod: true,
			widenScope: false,
			widenMentees: false
		});
		assert.deepEqual(
			emptyPeriodState({ ...UPCOMING, individual, includeMentees: true }, 2887, 591, 5755),
			{
				text: '아직 시작하지 않은 학기입니다 · 전체 기간 5,755곡',
				widenWeekday: false,
				widenSlot: false,
				widenEra: false,
				widenRequested: false,
				widenPeriod: true,
				widenScope: false,
				widenMentees: false
			}
		);
	}
});

test('emptyPeriodState: a 학기 not yet begun with 전체 기간 empty offers nothing', () => {
	for (const individual of [false, true])
		assert.deepEqual(emptyPeriodState({ ...UPCOMING, individual }, 0, 0, 0), {
			text: '아직 시작하지 않은 학기입니다.',
			widenWeekday: false,
			widenSlot: false,
			widenEra: false,
			widenRequested: false,
			widenPeriod: false,
			widenScope: false,
			widenMentees: false
		});
});

test('emptyPeriodState: a 학기 not yet begun without the 전체 기간 count keeps the button', () => {
	for (const individual of [false, true])
		for (const wholeCount of [null, undefined])
			assert.deepEqual(emptyPeriodState({ ...UPCOMING, individual }, 2887, 591, wholeCount), {
				text: '아직 시작하지 않은 학기입니다.',
				widenWeekday: false,
				widenSlot: false,
				widenEra: false,
				widenRequested: false,
				widenPeriod: true,
				widenScope: false,
				widenMentees: false
			});
});

test('emptyPeriodState: upcoming false is the same as omitting it', () => {
	for (const individual of [false, true])
		assert.deepEqual(
			emptyPeriodState({ ...SEMESTER, individual, upcoming: false }, 2887, 591, 5486),
			emptyPeriodState({ ...SEMESTER, individual }, 2887, 591, 5486)
		);
});

test('emptyPeriodText: a 시대 names it in 전체 and 개인', () => {
	assert.equal(
		emptyPeriodText({ wholePeriod: false, individual: false, era: '중세' }),
		'이 기간에는 중세 선곡이 없습니다.'
	);
	assert.equal(
		emptyPeriodText({ wholePeriod: true, individual: false, era: '중세' }),
		'아직 중세 선곡이 없습니다.'
	);
	assert.equal(
		emptyPeriodText({ wholePeriod: false, individual: true, era: '중세' }),
		'이 기간에는 이 지기가 튼 중세 곡이 없습니다.'
	);
	assert.equal(
		emptyPeriodText({ wholePeriod: true, individual: true, includeMentees: true, era: '중세' }),
		'아직 이 지기가 지기·견습으로 튼 중세 곡이 없습니다.'
	);
	assert.equal(
		emptyPeriodText({ wholePeriod: false, individual: false, era: '중세', upcoming: true }),
		'아직 시작하지 않은 학기입니다.'
	);
});

test('emptyPeriodState: a 시대 in a 학기 names it and offers 모든 시대 first', () => {
	assert.deepEqual(
		emptyPeriodState({ ...SEMESTER, individual: false, era: '중세' }, 2887, undefined, 12),
		{
			text: '이 기간에는 중세 선곡이 없습니다 · 전체 기간 12곡',
			widenWeekday: false,
			widenSlot: false,
			widenEra: true,
			widenRequested: false,
			widenPeriod: true,
			widenScope: false,
			widenMentees: false
		}
	);
	assert.deepEqual(
		Object.keys(emptyPeriodState({ ...SEMESTER, individual: false, era: '중세' }, 1)),
		[
			'text',
			'widenWeekday',
			'widenSlot',
			'widenEra',
			'widenRequested',
			'widenPeriod',
			'widenScope',
			'widenMentees'
		]
	);
});

test('emptyPeriodState: a 시대 nobody ever played still offers 모든 시대', () => {
	assert.deepEqual(emptyPeriodState({ ...WHOLE, individual: false, era: '중세' }, undefined), {
		text: '아직 중세 선곡이 없습니다.',
		widenWeekday: false,
		widenSlot: false,
		widenEra: true,
		widenRequested: false,
		widenPeriod: false,
		widenScope: false,
		widenMentees: false
	});
	assert.deepEqual(
		emptyPeriodState({ ...SEMESTER, individual: false, era: '중세' }, undefined, undefined, 0),
		{
			text: '이 기간에는 중세 선곡이 없습니다.',
			widenWeekday: false,
			widenSlot: false,
			widenEra: true,
			widenRequested: false,
			widenPeriod: false,
			widenScope: false,
			widenMentees: false
		}
	);
});

test('emptyPeriodState: a 시대 in 개인 keeps the 견습, 전체 기간 and 클럽 tails', () => {
	assert.deepEqual(emptyPeriodState({ ...SEMESTER, individual: true, era: '중세' }, 3, 2, 5), {
		text: '이 기간에는 이 지기가 튼 중세 곡이 없습니다 · 견습으로 2곡 · 전체 기간 5곡 · 클럽 전체 3곡',
		widenWeekday: false,
		widenSlot: false,
		widenEra: true,
		widenRequested: false,
		widenPeriod: true,
		widenScope: true,
		widenMentees: true
	});
	assert.deepEqual(
		emptyPeriodState({ ...SEMESTER, individual: true, includeMentees: true, era: '중세' }, 3, 2, 5),
		{
			text: '이 기간에는 이 지기가 지기·견습으로 튼 중세 곡이 없습니다 · 전체 기간 5곡 · 클럽 전체 3곡',
			widenWeekday: false,
			widenSlot: false,
			widenEra: true,
			widenRequested: false,
			widenPeriod: true,
			widenScope: true,
			widenMentees: false
		}
	);
	assert.deepEqual(emptyPeriodState({ ...WHOLE, individual: true, era: '중세' }, 0), {
		text: '아직 이 지기가 튼 중세 곡이 없습니다.',
		widenWeekday: false,
		widenSlot: false,
		widenEra: true,
		widenRequested: false,
		widenPeriod: false,
		widenScope: false,
		widenMentees: false
	});
});

test('emptyPeriodState: 시대 미상 reads as the page labels it', () => {
	assert.equal(
		emptyPeriodState({ ...SEMESTER, individual: false, era: '시대 미상' }, undefined, undefined, 0)
			.text,
		'이 기간에는 시대 미상 선곡이 없습니다.'
	);
});

test('emptyPeriodState: a 학기 not yet begun with a 시대 offers no 모든 시대', () => {
	for (const individual of [false, true])
		assert.deepEqual(emptyPeriodState({ ...UPCOMING, individual, era: '중세' }, 2887, 591, 0), {
			text: '아직 시작하지 않은 학기입니다.',
			widenWeekday: false,
			widenSlot: false,
			widenEra: false,
			widenRequested: false,
			widenPeriod: false,
			widenScope: false,
			widenMentees: false
		});
});

test("emptyPeriodState: era '' is the same as omitting it", () => {
	for (const view of [SEMESTER, WHOLE, UPCOMING])
		for (const individual of [false, true]) {
			const state = emptyPeriodState({ ...view, individual, era: '' }, 2887, 591, 5486);
			assert.deepEqual(state, emptyPeriodState({ ...view, individual }, 2887, 591, 5486));
			assert.equal(state.widenEra, false);
		}
});

test('emptyPeriodText: 신청곡만 says 신청곡 for 선곡, with and without a 시대, in 전체 and 개인', () => {
	assert.equal(
		emptyPeriodText({ wholePeriod: false, individual: false, requested: 'true' }),
		'이 기간에는 신청곡이 없습니다.'
	);
	assert.equal(
		emptyPeriodText({ wholePeriod: false, individual: false, era: '바로크', requested: 'true' }),
		'이 기간에는 바로크 신청곡이 없습니다.'
	);
	assert.equal(
		emptyPeriodText({ wholePeriod: true, individual: false, requested: 'true' }),
		'아직 신청곡이 없습니다.'
	);
	assert.equal(
		emptyPeriodText({ wholePeriod: false, individual: true, requested: 'true' }),
		'이 기간에는 이 지기가 튼 신청곡이 없습니다.'
	);
	assert.equal(
		emptyPeriodText({
			wholePeriod: true,
			individual: true,
			includeMentees: true,
			era: '바로크',
			requested: 'true'
		}),
		'아직 이 지기가 지기·견습으로 튼 바로크 신청곡이 없습니다.'
	);
	assert.equal(
		emptyPeriodText({ wholePeriod: false, individual: false, requested: 'true', upcoming: true }),
		'아직 시작하지 않은 학기입니다.'
	);
});

test('emptyPeriodText: 신청곡 제외 and 신청곡 포함 keep the 선곡 wording', () => {
	for (const requested of ['false', '']) {
		assert.equal(
			emptyPeriodText({ wholePeriod: false, individual: false, era: '바로크', requested }),
			'이 기간에는 바로크 선곡이 없습니다.'
		);
		assert.equal(
			emptyPeriodText({ wholePeriod: false, individual: true, requested }),
			'이 기간에는 이 지기가 튼 곡이 없습니다.'
		);
	}
});

test('emptyPeriodState: 신청곡만 in a 학기 offers 모든 시대, then 신청곡 포함, then 전체 기간', () => {
	assert.deepEqual(
		emptyPeriodState(
			{ ...SEMESTER, individual: false, era: '바로크', requested: 'true' },
			undefined,
			undefined,
			2
		),
		{
			text: '이 기간에는 바로크 신청곡이 없습니다 · 전체 기간 2곡',
			widenWeekday: false,
			widenSlot: false,
			widenEra: true,
			widenRequested: true,
			widenPeriod: true,
			widenScope: false,
			widenMentees: false
		}
	);
	assert.deepEqual(
		emptyPeriodState({ ...SEMESTER, individual: true, requested: 'true' }, 1, undefined, 3),
		{
			text: '이 기간에는 이 지기가 튼 신청곡이 없습니다 · 전체 기간 3곡 · 클럽 전체 1곡',
			widenWeekday: false,
			widenSlot: false,
			widenEra: false,
			widenRequested: true,
			widenPeriod: true,
			widenScope: true,
			widenMentees: false
		}
	);
});

test('emptyPeriodState: 신청곡 제외 keeps the text and offers 신청곡 포함', () => {
	assert.deepEqual(
		emptyPeriodState({ ...SEMESTER, individual: false, requested: 'false' }, 2887, undefined, 12),
		{
			text: '이 기간에는 선곡이 없습니다 · 전체 기간 12곡',
			widenWeekday: false,
			widenSlot: false,
			widenEra: false,
			widenRequested: true,
			widenPeriod: true,
			widenScope: false,
			widenMentees: false
		}
	);
});

test('emptyPeriodState: 신청곡 nobody ever played over 전체 기간 still offers 신청곡 포함', () => {
	for (const individual of [false, true])
		assert.deepEqual(emptyPeriodState({ ...WHOLE, individual, requested: 'true' }, 0, 0, 0), {
			text: individual ? '아직 이 지기가 튼 신청곡이 없습니다.' : '아직 신청곡이 없습니다.',
			widenWeekday: false,
			widenSlot: false,
			widenEra: false,
			widenRequested: true,
			widenPeriod: false,
			widenScope: false,
			widenMentees: false
		});
});

test('emptyPeriodState: a 학기 not yet begun offers no 신청곡 포함', () => {
	for (const individual of [false, true])
		for (const requested of ['true', 'false'])
			assert.deepEqual(emptyPeriodState({ ...UPCOMING, individual, requested }, 2887, 591, 0), {
				text: '아직 시작하지 않은 학기입니다.',
				widenWeekday: false,
				widenSlot: false,
				widenEra: false,
				widenRequested: false,
				widenPeriod: false,
				widenScope: false,
				widenMentees: false
			});
});

test("emptyPeriodState: requested '' or a bad value is the same as omitting it", () => {
	for (const view of [SEMESTER, WHOLE, UPCOMING])
		for (const individual of [false, true])
			for (const requested of ['', '1', 'TRUE']) {
				const state = emptyPeriodState({ ...view, individual, requested }, 2887, 591, 5486);
				assert.deepEqual(state, emptyPeriodState({ ...view, individual }, 2887, 591, 5486));
				assert.equal(state.widenRequested, false);
			}
});

test('emptyPeriodState: a 시대 names what 모든 시대 holds right after the sentence', () => {
	assert.deepEqual(
		emptyPeriodState({ ...SEMESTER, individual: false, era: '중세' }, 2887, undefined, 12, 41),
		{
			text: '이 기간에는 중세 선곡이 없습니다 · 모든 시대 41곡 · 전체 기간 12곡',
			widenWeekday: false,
			widenSlot: false,
			widenEra: true,
			widenRequested: false,
			widenPeriod: true,
			widenScope: false,
			widenMentees: false
		}
	);
	assert.equal(
		emptyPeriodState({ ...WHOLE, individual: false, era: '중세' }, undefined, undefined, 0, 5486)
			.text,
		'아직 중세 선곡이 없습니다 · 모든 시대 5,486곡'
	);
	assert.equal(
		emptyPeriodState({ ...SEMESTER, individual: true, era: '중세' }, undefined, 591, 0, 41).text,
		'이 기간에는 이 지기가 튼 중세 곡이 없습니다 · 모든 시대 41곡 · 견습으로 591곡.'
	);
});

test('emptyPeriodState: 모든 시대 0 hides 모든 시대에서 보기 and says no count', () => {
	for (const view of [SEMESTER, WHOLE])
		for (const individual of [false, true]) {
			const state = emptyPeriodState({ ...view, individual, era: '중세' }, 2887, 591, 12, 0);
			assert.equal(state.widenEra, false);
			assert.doesNotMatch(state.text, /모든 시대/);
			assert.deepEqual(
				{ ...state, widenEra: true },
				emptyPeriodState({ ...view, individual, era: '중세' }, 2887, 591, 12)
			);
		}
});

test('emptyPeriodState: without the 모든 시대 count (loading, failed) the result is as before', () => {
	for (const view of [SEMESTER, WHOLE, UPCOMING])
		for (const individual of [false, true])
			for (const eraWideCount of [null, undefined])
				assert.deepEqual(
					emptyPeriodState({ ...view, individual, era: '중세' }, 2887, 591, 12, eraWideCount),
					emptyPeriodState({ ...view, individual, era: '중세' }, 2887, 591, 12)
				);
});

test('emptyPeriodState: 신청곡만 or 신청곡 제외 names what 신청곡 포함 holds, 0 hides the button', () => {
	for (const requested of ['true', 'false']) {
		const plain =
			requested === 'true' ? '이 기간에는 신청곡이 없습니다' : '이 기간에는 선곡이 없습니다';
		assert.deepEqual(
			emptyPeriodState(
				{ ...SEMESTER, individual: false, requested },
				2887,
				undefined,
				12,
				undefined,
				7
			),
			{
				text: `${plain} · 신청곡 포함 7곡 · 전체 기간 12곡`,
				widenWeekday: false,
				widenSlot: false,
				widenEra: false,
				widenRequested: true,
				widenPeriod: true,
				widenScope: false,
				widenMentees: false
			}
		);
		const zero = emptyPeriodState(
			{ ...SEMESTER, individual: false, requested },
			2887,
			undefined,
			12,
			undefined,
			0
		);
		assert.equal(zero.widenRequested, false);
		assert.equal(zero.text, `${plain} · 전체 기간 12곡`);
		for (const requestedWideCount of [null, undefined])
			assert.deepEqual(
				emptyPeriodState(
					{ ...SEMESTER, individual: true, requested },
					2887,
					591,
					12,
					undefined,
					requestedWideCount
				),
				emptyPeriodState({ ...SEMESTER, individual: true, requested }, 2887, 591, 12)
			);
	}
	assert.equal(
		emptyPeriodState({ ...WHOLE, individual: false, requested: 'true' }, 0, 0, 0, undefined, 1204)
			.text,
		'아직 신청곡이 없습니다 · 신청곡 포함 1,204곡'
	);
});

test('emptyPeriodState: both counts come first, in the buttons order, before 견습, 전체 기간 and 클럽', () => {
	assert.deepEqual(
		emptyPeriodState(
			{ ...SEMESTER, individual: true, era: '중세', requested: 'true' },
			90,
			3,
			12,
			41,
			7
		),
		{
			text: '이 기간에는 이 지기가 튼 중세 신청곡이 없습니다 · 모든 시대 41곡 · 신청곡 포함 7곡 · 견습으로 3곡 · 전체 기간 12곡 · 클럽 전체 90곡',
			widenWeekday: false,
			widenSlot: false,
			widenEra: true,
			widenRequested: true,
			widenPeriod: true,
			widenScope: true,
			widenMentees: true
		}
	);
	assert.deepEqual(
		emptyPeriodState(
			{ ...SEMESTER, individual: true, era: '중세', requested: 'true' },
			90,
			3,
			12,
			0,
			7
		),
		{
			text: '이 기간에는 이 지기가 튼 중세 신청곡이 없습니다 · 신청곡 포함 7곡 · 견습으로 3곡 · 전체 기간 12곡 · 클럽 전체 90곡',
			widenWeekday: false,
			widenSlot: false,
			widenEra: false,
			widenRequested: true,
			widenPeriod: true,
			widenScope: true,
			widenMentees: true
		}
	);
});

test('emptyPeriodState: a 학기 not yet begun ignores the 모든 시대 and 신청곡 포함 counts', () => {
	for (const individual of [false, true])
		for (const [eraWideCount, requestedWideCount] of [
			[41, 7],
			[0, 0],
			[null, undefined]
		])
			assert.deepEqual(
				emptyPeriodState(
					{ ...UPCOMING, individual, era: '중세', requested: 'true' },
					2887,
					591,
					5755,
					eraWideCount,
					requestedWideCount
				),
				{
					text: '아직 시작하지 않은 학기입니다 · 전체 기간 5,755곡',
					widenWeekday: false,
					widenSlot: false,
					widenEra: false,
					widenRequested: false,
					widenPeriod: true,
					widenScope: false,
					widenMentees: false
				}
			);
});

test('emptyPeriodState: without a 시대 or 신청곡 filter both counts are ignored', () => {
	for (const view of [SEMESTER, WHOLE])
		for (const individual of [false, true])
			assert.deepEqual(
				emptyPeriodState({ ...view, individual }, 2887, 591, 5486, 41, 7),
				emptyPeriodState({ ...view, individual }, 2887, 591, 5486)
			);
});

test('withEmptyPeriod: while cards load the status stays empty', () => {
	assert.equal(withEmptyPeriod('', '이 기간에는 선곡이 없습니다.'), '');
});

test('withEmptyPeriod: an empty period reads the hint instead of the card status', () => {
	assert.equal(
		withEmptyPeriod(ALL_LOADED, '이 기간에는 선곡이 없습니다.'),
		'이 기간에는 선곡이 없습니다.'
	);
	assert.equal(
		withEmptyPeriod(
			'카드 1개를 불러오지 못했습니다: 많이 튼 곡. 각 카드의 다시 시도로 다시 부를 수 있습니다.',
			'아직 선곡이 없습니다.'
		),
		'아직 선곡이 없습니다.'
	);
});

test('withEmptyPeriod: a period with plays keeps the card status', () => {
	assert.equal(withEmptyPeriod(ALL_LOADED, ''), ALL_LOADED);
	assert.equal(withEmptyPeriod(ALL_LOADED, false), ALL_LOADED);
});

test('withEmptyPeriod: the 지난 학기 sentence still follows the hint', () => {
	assert.equal(
		withPreviousFailure(withEmptyPeriod(ALL_LOADED, '이 기간에는 선곡이 없습니다.'), '2025-2학기'),
		`이 기간에는 선곡이 없습니다. ${PREVIOUS}`
	);
});

test('emptyPeriodText: a 요일 names it before the 시대, in 전체 and 개인', () => {
	const day = { weekday: '토요일' };
	assert.equal(
		emptyPeriodText({ wholePeriod: false, individual: false, ...day }),
		'이 기간에는 토요일 선곡이 없습니다.'
	);
	assert.equal(
		emptyPeriodText({ wholePeriod: false, individual: false, era: '바로크', ...day }),
		'이 기간에는 토요일 바로크 선곡이 없습니다.'
	);
	assert.equal(
		emptyPeriodText({ wholePeriod: false, individual: false, requested: 'true', ...day }),
		'이 기간에는 토요일 신청곡이 없습니다.'
	);
	assert.equal(
		emptyPeriodText({
			wholePeriod: false,
			individual: false,
			era: '바로크',
			requested: 'true',
			...day
		}),
		'이 기간에는 토요일 바로크 신청곡이 없습니다.'
	);
	assert.equal(
		emptyPeriodText({ wholePeriod: false, individual: true, ...day }),
		'이 기간에는 이 지기가 튼 토요일 곡이 없습니다.'
	);
	assert.equal(
		emptyPeriodText({ wholePeriod: false, individual: true, includeMentees: true, ...day }),
		'이 기간에는 이 지기가 지기·견습으로 튼 토요일 곡이 없습니다.'
	);
	assert.equal(
		emptyPeriodText({ wholePeriod: true, individual: false, ...day }),
		'아직 토요일 선곡이 없습니다.'
	);
	assert.equal(
		emptyPeriodText({ wholePeriod: true, individual: true, era: '중세', ...day }),
		'아직 이 지기가 튼 토요일 중세 곡이 없습니다.'
	);
	assert.equal(
		emptyPeriodText({ wholePeriod: false, individual: false, upcoming: true, ...day }),
		'아직 시작하지 않은 학기입니다.'
	);
});

test('emptyPeriodText: no 요일, or an empty one, keeps the words as they were', () => {
	for (const view of [
		{ wholePeriod: false, individual: false },
		{ wholePeriod: true, individual: false, era: '바로크' },
		{ wholePeriod: false, individual: true, includeMentees: true, requested: 'true' },
		{ wholePeriod: false, individual: false, upcoming: true }
	]) {
		assert.equal(emptyPeriodText({ ...view, weekday: '' }), emptyPeriodText(view));
	}
	assert.equal(
		emptyPeriodText({ wholePeriod: false, individual: false, era: '바로크' }),
		'이 기간에는 바로크 선곡이 없습니다.'
	);
});

test('emptyPeriodState: a 요일 names it in the text and leaves the other buttons as they were', () => {
	assert.deepEqual(
		emptyPeriodState({ ...SEMESTER, individual: false, weekday: '일요일' }, 2887, undefined, 12),
		{
			text: '이 기간에는 일요일 선곡이 없습니다 · 전체 기간 12곡',
			widenWeekday: true,
			widenSlot: false,
			widenEra: false,
			widenRequested: false,
			widenPeriod: true,
			widenScope: false,
			widenMentees: false
		}
	);
	assert.equal(
		emptyPeriodState(
			{ ...SEMESTER, individual: true, era: '바로크', weekday: '토요일' },
			40,
			3,
			12,
			5
		).text,
		'이 기간에는 이 지기가 튼 토요일 바로크 곡이 없습니다 · 모든 시대 5곡 · 견습으로 3곡 · 전체 기간 12곡 · 클럽 전체 40곡'
	);
	// 요일만 뺀 수(7번째)가 없으면 요일은 '모든 요일에서 보기'만 더한다: 다른 단추는 요일 없는 보기와 같다.
	const flags = ({ text, widenWeekday, ...rest }) => (
		assert.ok(text), assert.equal(typeof widenWeekday, 'boolean'), rest
	);
	for (const view of [
		{ ...SEMESTER, individual: false },
		{ ...WHOLE, individual: false, era: '중세' },
		{ ...SEMESTER, individual: true, requested: 'false' },
		{ ...SEMESTER, individual: true, includeMentees: true, upcoming: true }
	]) {
		for (const counts of [[], [0, 0, 0, 0, 0], [40, 3, 12, 5, 7]]) {
			const narrowed = emptyPeriodState({ ...view, weekday: '토요일' }, ...counts);
			assert.deepEqual(flags(narrowed), flags(emptyPeriodState(view, ...counts)));
			assert.equal(narrowed.widenWeekday, !view.upcoming);
			assert.doesNotMatch(narrowed.text, /모든 요일/);
		}
	}
});

test('emptyPeriodState: a 요일 names what 모든 요일 holds right after the sentence', () => {
	assert.deepEqual(
		emptyPeriodState(
			{ ...SEMESTER, individual: false, weekday: '일요일' },
			2887,
			undefined,
			12,
			undefined,
			undefined,
			41
		),
		{
			text: '이 기간에는 일요일 선곡이 없습니다 · 모든 요일 41곡 · 전체 기간 12곡',
			widenWeekday: true,
			widenSlot: false,
			widenEra: false,
			widenRequested: false,
			widenPeriod: true,
			widenScope: false,
			widenMentees: false
		}
	);
	assert.equal(
		emptyPeriodState({ ...WHOLE, individual: false, weekday: '일요일' }, 0, 0, 0, null, null, 1204)
			.text,
		'아직 일요일 선곡이 없습니다 · 모든 요일 1,204곡'
	);
});

test('emptyPeriodState: 모든 요일 comes first, in the words order 토요일 바로크 신청곡', () => {
	assert.deepEqual(
		emptyPeriodState(
			{ ...SEMESTER, individual: true, era: '바로크', requested: 'true', weekday: '토요일' },
			90,
			3,
			12,
			41,
			7,
			20
		),
		{
			text: '이 기간에는 이 지기가 튼 토요일 바로크 신청곡이 없습니다 · 모든 요일 20곡 · 모든 시대 41곡 · 신청곡 포함 7곡 · 견습으로 3곡 · 전체 기간 12곡 · 클럽 전체 90곡',
			widenWeekday: true,
			widenSlot: false,
			widenEra: true,
			widenRequested: true,
			widenPeriod: true,
			widenScope: true,
			widenMentees: true
		}
	);
	assert.equal(
		emptyPeriodState(
			{ ...SEMESTER, individual: false, era: '바로크', weekday: '월요일' },
			undefined,
			undefined,
			30,
			12,
			undefined,
			8
		).text,
		'이 기간에는 월요일 바로크 선곡이 없습니다 · 모든 요일 8곡 · 모든 시대 12곡 · 전체 기간 30곡'
	);
});

test('emptyPeriodState: 모든 요일 0 hides 모든 요일에서 보기 and says no count', () => {
	for (const view of [SEMESTER, WHOLE])
		for (const individual of [false, true]) {
			const state = emptyPeriodState(
				{ ...view, individual, era: '바로크', weekday: '일요일' },
				2887,
				591,
				12,
				41,
				undefined,
				0
			);
			assert.equal(state.widenWeekday, false);
			assert.doesNotMatch(state.text, /모든 요일/);
			assert.deepEqual(
				{ ...state, widenWeekday: true },
				emptyPeriodState(
					{ ...view, individual, era: '바로크', weekday: '일요일' },
					2887,
					591,
					12,
					41
				)
			);
		}
});

test('emptyPeriodState: without the 모든 요일 count (loading, failed) the button shows with no number', () => {
	for (const weekdayWideCount of [null, undefined]) {
		const state = emptyPeriodState(
			{ ...SEMESTER, individual: false, weekday: '일요일' },
			2887,
			undefined,
			12,
			undefined,
			undefined,
			weekdayWideCount
		);
		assert.equal(state.widenWeekday, true);
		assert.equal(state.text, '이 기간에는 일요일 선곡이 없습니다 · 전체 기간 12곡');
	}
});

test('emptyPeriodState: a 학기 not yet begun ignores the 모든 요일 count', () => {
	for (const individual of [false, true])
		for (const weekdayWideCount of [41, 0, null, undefined]) {
			const state = emptyPeriodState(
				{ ...UPCOMING, individual, weekday: '토요일' },
				2887,
				591,
				5755,
				undefined,
				undefined,
				weekdayWideCount
			);
			assert.equal(state.widenWeekday, false);
			assert.equal(state.text, '아직 시작하지 않은 학기입니다 · 전체 기간 5,755곡');
		}
});

test('emptyPeriodState: without a 요일 the 모든 요일 count is ignored', () => {
	for (const view of [SEMESTER, WHOLE, UPCOMING])
		for (const individual of [false, true])
			for (const weekday of [undefined, ''])
				for (const weekdayWideCount of [41, 0, null, undefined]) {
					const state = emptyPeriodState(
						{ ...view, individual, era: '바로크', requested: 'true', weekday },
						2887,
						591,
						5486,
						41,
						7,
						weekdayWideCount
					);
					assert.equal(state.widenWeekday, false);
					assert.deepEqual(
						state,
						emptyPeriodState(
							{ ...view, individual, era: '바로크', requested: 'true' },
							2887,
							591,
							5486,
							41,
							7
						)
					);
				}
});

test('emptyPeriodText: a 타임 names it after the 요일 and before the 시대', () => {
	assert.equal(
		emptyPeriodText({ wholePeriod: false, individual: false, slot: '3타임' }),
		'이 기간에는 3타임 선곡이 없습니다.'
	);
	assert.equal(
		emptyPeriodText({
			wholePeriod: false,
			individual: false,
			weekday: '토요일',
			slot: '3타임',
			era: '바로크'
		}),
		'이 기간에는 토요일 3타임 바로크 선곡이 없습니다.'
	);
	assert.equal(
		emptyPeriodText({ wholePeriod: false, individual: true, slot: '3타임' }),
		'이 기간에는 이 지기가 튼 3타임 곡이 없습니다.'
	);
	assert.equal(
		emptyPeriodText({ wholePeriod: true, individual: false, slot: '3타임', requested: 'true' }),
		'아직 3타임 신청곡이 없습니다.'
	);
	assert.equal(
		emptyPeriodText({ wholePeriod: false, individual: false, upcoming: true, slot: '3타임' }),
		'아직 시작하지 않은 학기입니다.'
	);
});

test('emptyPeriodState: a 타임 names it in the text and adds only 모든 타임에서 보기', () => {
	// 타임만 뺀 수(8번째)가 없으면 타임은 '모든 타임에서 보기'만 더한다: 다른 단추는 타임 없는 보기와 같다.
	const flags = ({ text, widenSlot, ...rest }) => (
		assert.ok(text), assert.equal(typeof widenSlot, 'boolean'), rest
	);
	for (const view of [
		{ ...SEMESTER, individual: false },
		{ ...WHOLE, individual: false, era: '중세' },
		{ ...SEMESTER, individual: true, requested: 'false', weekday: '토요일' },
		{ ...SEMESTER, individual: true, includeMentees: true, upcoming: true }
	]) {
		for (const counts of [[], [0, 0, 0, 0, 0, 0], [40, 3, 12, 5, 7, 9]]) {
			const narrowed = emptyPeriodState({ ...view, slot: '3타임' }, ...counts);
			assert.deepEqual(flags(narrowed), flags(emptyPeriodState(view, ...counts)));
			assert.equal(narrowed.widenSlot, !view.upcoming);
			if (!view.upcoming) assert.match(narrowed.text, /3타임/);
			assert.doesNotMatch(narrowed.text, /모든 타임/);
		}
	}
	assert.equal(
		emptyPeriodState(
			{ ...SEMESTER, individual: true, weekday: '토요일', slot: '3타임', era: '바로크' },
			40,
			undefined,
			12,
			5,
			undefined,
			20
		).text,
		'이 기간에는 이 지기가 튼 토요일 3타임 바로크 곡이 없습니다 · 모든 요일 20곡 · 모든 시대 5곡 · 전체 기간 12곡 · 클럽 전체 40곡'
	);
});

test('emptyPeriodState: a 타임 names what 모든 타임 holds right after the sentence', () => {
	assert.deepEqual(
		emptyPeriodState(
			{ ...SEMESTER, individual: false, slot: '3타임' },
			2887,
			undefined,
			12,
			undefined,
			undefined,
			undefined,
			41
		),
		{
			text: '이 기간에는 3타임 선곡이 없습니다 · 모든 타임 41곡 · 전체 기간 12곡',
			widenWeekday: false,
			widenSlot: true,
			widenEra: false,
			widenRequested: false,
			widenPeriod: true,
			widenScope: false,
			widenMentees: false
		}
	);
	assert.equal(
		emptyPeriodState(
			{ ...WHOLE, individual: false, slot: '5타임' },
			0,
			0,
			0,
			null,
			null,
			null,
			1204
		).text,
		'아직 5타임 선곡이 없습니다 · 모든 타임 1,204곡'
	);
});

test('emptyPeriodState: 모든 타임 goes between 모든 요일 and 모든 시대, in the words order 토요일 3타임 바로크', () => {
	assert.equal(
		emptyPeriodState(
			{ ...SEMESTER, individual: false, weekday: '토요일', slot: '3타임', era: '바로크' },
			undefined,
			undefined,
			undefined,
			10,
			undefined,
			30,
			20
		).text,
		'이 기간에는 토요일 3타임 바로크 선곡이 없습니다 · 모든 요일 30곡 · 모든 타임 20곡 · 모든 시대 10곡'
	);
	assert.deepEqual(
		emptyPeriodState(
			{
				...SEMESTER,
				individual: true,
				era: '바로크',
				requested: 'true',
				weekday: '토요일',
				slot: '3타임'
			},
			90,
			3,
			12,
			41,
			7,
			20,
			15
		),
		{
			text: '이 기간에는 이 지기가 튼 토요일 3타임 바로크 신청곡이 없습니다 · 모든 요일 20곡 · 모든 타임 15곡 · 모든 시대 41곡 · 신청곡 포함 7곡 · 견습으로 3곡 · 전체 기간 12곡 · 클럽 전체 90곡',
			widenWeekday: true,
			widenSlot: true,
			widenEra: true,
			widenRequested: true,
			widenPeriod: true,
			widenScope: true,
			widenMentees: true
		}
	);
	assert.equal(
		emptyPeriodState(
			{ ...SEMESTER, individual: true, slot: '3타임' },
			40,
			3,
			12,
			undefined,
			undefined,
			undefined,
			9
		).text,
		'이 기간에는 이 지기가 튼 3타임 곡이 없습니다 · 모든 타임 9곡 · 견습으로 3곡 · 전체 기간 12곡 · 클럽 전체 40곡'
	);
});

test('emptyPeriodState: 모든 타임 0 hides 모든 타임에서 보기 and says no count', () => {
	for (const view of [SEMESTER, WHOLE])
		for (const individual of [false, true]) {
			const state = emptyPeriodState(
				{ ...view, individual, era: '바로크', weekday: '일요일', slot: '3타임' },
				2887,
				591,
				12,
				41,
				undefined,
				20,
				0
			);
			assert.equal(state.widenSlot, false);
			assert.doesNotMatch(state.text, /모든 타임/);
			assert.deepEqual(
				{ ...state, widenSlot: true },
				emptyPeriodState(
					{ ...view, individual, era: '바로크', weekday: '일요일', slot: '3타임' },
					2887,
					591,
					12,
					41,
					undefined,
					20
				)
			);
		}
});

test('emptyPeriodState: without the 모든 타임 count (loading, failed) the button shows with no number', () => {
	for (const slotWideCount of [null, undefined]) {
		const state = emptyPeriodState(
			{ ...SEMESTER, individual: false, slot: '3타임' },
			2887,
			undefined,
			12,
			undefined,
			undefined,
			undefined,
			slotWideCount
		);
		assert.equal(state.widenSlot, true);
		assert.equal(state.text, '이 기간에는 3타임 선곡이 없습니다 · 전체 기간 12곡');
	}
});

test('emptyPeriodState: a 학기 not yet begun ignores the 모든 타임 count', () => {
	for (const individual of [false, true])
		for (const slotWideCount of [41, 0, null, undefined]) {
			const state = emptyPeriodState(
				{ ...UPCOMING, individual, slot: '3타임' },
				2887,
				591,
				5755,
				undefined,
				undefined,
				undefined,
				slotWideCount
			);
			assert.equal(state.widenSlot, false);
			assert.equal(state.text, '아직 시작하지 않은 학기입니다 · 전체 기간 5,755곡');
		}
});

test('emptyPeriodState: without a 타임 the 모든 타임 count is ignored', () => {
	for (const view of [SEMESTER, WHOLE, UPCOMING])
		for (const individual of [false, true])
			for (const slot of [undefined, ''])
				for (const slotWideCount of [41, 0, null, undefined]) {
					const state = emptyPeriodState(
						{ ...view, individual, era: '바로크', requested: 'true', weekday: '토요일', slot },
						2887,
						591,
						5486,
						41,
						7,
						20,
						slotWideCount
					);
					assert.equal(state.widenSlot, false);
					assert.deepEqual(
						state,
						emptyPeriodState(
							{ ...view, individual, era: '바로크', requested: 'true', weekday: '토요일' },
							2887,
							591,
							5486,
							41,
							7,
							20
						)
					);
				}
});
