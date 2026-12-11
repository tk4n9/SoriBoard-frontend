import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	readStatQuery,
	statQueryHref,
	knownUser,
	readTableView,
	writeTableView,
	tableViewHref,
	readFirstsByCount,
	writeFirstsByCount,
	firstsByCountHref,
	readTableSorts,
	writeTableSorts,
	readToggledCards,
	writeToggledCards,
	readLinkedCard,
	cardHref,
	readStatEra,
	writeStatEra,
	readStatRequested,
	writeStatRequested,
	readStatWeekday,
	writeStatWeekday,
	readStatSlot,
	writeStatSlot,
	REQUESTED_LABEL
} from '../../src/lib/statQuery.js';
import { ERAS } from '../../src/lib/composerCatalog.js';
import { composerHref, composerStatHref } from '../../src/lib/composerStats.js';
import { statHref } from '../../src/lib/playHistory.js';
import { reportHref } from '../../src/lib/semesterReport.js';

const read = (search) => readStatQuery(new URLSearchParams(search));
const href = (url, state) => statQueryHref(new URL(url, 'http://localhost'), state);
const ALL = { scope: 'all', userId: null, includeMentees: false };

test('no parameters read as the default 전체 view', () => {
	assert.deepEqual(read(''), ALL);
});

test('a linked 개인 view is read back', () => {
	assert.deepEqual(read('scope=individual&user_id=12'), {
		scope: 'individual',
		userId: '12',
		includeMentees: false
	});
	assert.deepEqual(read('scope=individual&user_id=12&include_mentees=true'), {
		scope: 'individual',
		userId: '12',
		includeMentees: true
	});
	assert.deepEqual(read('scope=individual'), {
		scope: 'individual',
		userId: null,
		includeMentees: false
	});
});

test('an invalid scope falls back to 전체 and drops the 지기 keys', () => {
	for (const search of [
		'scope=foo&user_id=12',
		'scope=all&user_id=12',
		'scope=Individual&user_id=12',
		'user_id=12&include_mentees=true'
	]) {
		assert.deepEqual(read(search), ALL, search);
	}
});

test('an invalid user_id is ignored', () => {
	for (const raw of ['abc', '0', '-3', '012', '1.5', '1e3', ' 12', '', '99999999999999999999']) {
		const got = read(`scope=individual&user_id=${encodeURIComponent(raw)}`);
		assert.equal(got.scope, 'individual', raw);
		assert.equal(got.userId, null, raw);
	}
});

test('include_mentees counts only as "true"', () => {
	for (const raw of ['1', 'yes', 'TRUE', 'false', '']) {
		assert.equal(read(`scope=individual&user_id=3&include_mentees=${raw}`).includeMentees, false);
	}
});

test('the default view leaves the URL bare', () => {
	assert.equal(href('/stat', ALL), '/stat');
	assert.equal(href('/stat?scope=individual&user_id=3&include_mentees=true', ALL), '/stat');
	// a 지기 kept while 전체 is shown stays out of the URL
	assert.equal(href('/stat', { scope: 'all', userId: '3', includeMentees: true }), '/stat');
});

test('a 개인 view writes only the keys it uses', () => {
	const ind = (userId, includeMentees) => ({ scope: 'individual', userId, includeMentees });
	assert.equal(href('/stat', ind(null, false)), '/stat?scope=individual');
	assert.equal(href('/stat', ind('12', false)), '/stat?scope=individual&user_id=12');
	assert.equal(href('/stat', ind(12, false)), '/stat?scope=individual&user_id=12');
	assert.equal(
		href('/stat', ind('12', true)),
		'/stat?scope=individual&user_id=12&include_mentees=true'
	);
	assert.equal(
		href('/stat?scope=individual&user_id=12&include_mentees=true', ind('12', false)),
		'/stat?scope=individual&user_id=12'
	);
});

test('other parameters and the hash are kept', () => {
	assert.equal(
		href('/stat?semester_id=4&user_id=9#top', {
			scope: 'individual',
			userId: '2',
			includeMentees: false
		}),
		'/stat?semester_id=4&scope=individual&user_id=2#top'
	);
	assert.equal(href('/stat?semester_id=4&scope=individual', ALL), '/stat?semester_id=4');
});

test('what is written reads back the same', () => {
	for (const state of [
		ALL,
		{ scope: 'individual', userId: null, includeMentees: false },
		{ scope: 'individual', userId: null, includeMentees: true },
		{ scope: 'individual', userId: '7', includeMentees: false },
		{ scope: 'individual', userId: '7', includeMentees: true }
	]) {
		const written = new URL(href('/stat', state), 'http://localhost');
		assert.deepEqual(readStatQuery(written.searchParams), state);
	}
});

test('a 지기 id that is in the 지기 list is kept', () => {
	const users = [{ id: 1 }, { id: 12 }];
	assert.equal(knownUser('12', users), '12');
	assert.equal(knownUser(12, users), 12);
});

test('a 지기 id that is not in the 지기 list falls back to no 지기', () => {
	assert.equal(knownUser('9999', [{ id: 1 }, { id: 12 }]), null);
	assert.equal(knownUser('12', []), null);
});

test('no 지기, or no 지기 list, is left as it is', () => {
	assert.equal(knownUser(null, [{ id: 1 }]), null);
	assert.equal(knownUser('12', null), '12');
	assert.equal(knownUser('12', { message: 'Error' }), '12');
});

const tableView = (search) => readTableView(new URLSearchParams(search));

test('모든 차트 표로 보기 is read only from view=table', () => {
	assert.equal(tableView('view=table'), true);
	assert.equal(tableView('semester_id=3&view=table'), true);
	assert.equal(tableView(''), false);
	assert.equal(tableView('view=chart'), false);
	assert.equal(tableView('view=TABLE'), false);
	assert.equal(tableView('view='), false);
});

test('모든 차트 표로 보기 writes view=table, removes it when off, and keeps the other keys', () => {
	const params = new URLSearchParams('semester_id=3&scope=individual&user_id=12&drill=composers:5');
	writeTableView(params, true);
	assert.equal(params.get('view'), 'table');
	assert.equal(params.get('semester_id'), '3');
	assert.equal(params.get('scope'), 'individual');
	assert.equal(params.get('drill'), 'composers:5');
	writeTableView(params, true);
	assert.deepEqual(params.getAll('view'), ['table']);
	writeTableView(params, false);
	assert.equal(params.has('view'), false);
	assert.equal(params.toString(), 'semester_id=3&scope=individual&user_id=12&drill=composers%3A5');
	writeTableView(params, false);
	assert.equal(params.has('view'), false);
});

const firstsByCount = (search) => readFirstsByCount(new URLSearchParams(search));
const NONE = { composers: false, works: false };

test('처음 튼 많이 튼 순 is read from by_count, either order', () => {
	assert.deepEqual(firstsByCount(''), NONE);
	assert.deepEqual(firstsByCount('by_count=works'), { composers: false, works: true });
	assert.deepEqual(firstsByCount('by_count=composers'), { composers: true, works: false });
	assert.deepEqual(firstsByCount('by_count=composers,works'), { composers: true, works: true });
	assert.deepEqual(firstsByCount('by_count=works,composers'), { composers: true, works: true });
	assert.deepEqual(firstsByCount('view=table&by_count=works'), { composers: false, works: true });
	assert.deepEqual(firstsByCount('semester_id=3&by_count=works&view=table'), {
		composers: false,
		works: true
	});
});

test('처음 튼 많이 튼 순 ignores unknown and repeated names', () => {
	assert.deepEqual(firstsByCount('by_count=foo'), NONE);
	assert.deepEqual(firstsByCount('by_count='), NONE);
	assert.deepEqual(firstsByCount('by_count=works,works,foo'), { composers: false, works: true });
	assert.deepEqual(firstsByCount('by_count=foo,works,works'), { composers: false, works: true });
	assert.deepEqual(firstsByCount('by_count=WORKS'), NONE);
	assert.deepEqual(firstsByCount('by_count=works%20'), NONE);
});

test('처음 튼 많이 튼 순 writes by_count as composers,works and removes it when both are off', () => {
	const params = new URLSearchParams('semester_id=3&view=table');
	writeFirstsByCount(params, NONE);
	assert.equal(params.toString(), 'semester_id=3&view=table');
	writeFirstsByCount(params, { composers: false, works: true });
	assert.equal(params.get('by_count'), 'works');
	writeFirstsByCount(params, { composers: true, works: false });
	assert.equal(params.get('by_count'), 'composers');
	writeFirstsByCount(params, { composers: true, works: true });
	assert.deepEqual(params.getAll('by_count'), ['composers,works']);
	assert.equal(params.get('semester_id'), '3');
	assert.equal(params.get('view'), 'table');
	writeFirstsByCount(params, NONE);
	assert.equal(params.has('by_count'), false);
	assert.equal(params.toString(), 'semester_id=3&view=table');
	const messy = new URLSearchParams('by_count=foo,works,works&semester_id=3');
	writeFirstsByCount(messy, firstsByCount(messy.toString()));
	assert.equal(messy.get('by_count'), 'works');
});

test('처음 튼 많이 튼 순 reads back what it writes', () => {
	for (const composers of [false, true]) {
		for (const works of [false, true]) {
			const params = new URLSearchParams('semester_id=3');
			writeFirstsByCount(params, { composers, works });
			assert.deepEqual(readFirstsByCount(params), { composers, works });
		}
	}
});

test('a link with 모든 차트 표로 보기 off is left exactly as it is', () => {
	for (const href of [
		'/stat/composer/5',
		'/stat/composer/5?semester_id=3&user_id=12&include_mentees=true',
		'/stat?period=all'
	]) {
		assert.equal(tableViewHref(href, false), href);
	}
});

test('a link with 모든 차트 표로 보기 on carries view=table and keeps its other keys', () => {
	assert.equal(tableViewHref('/stat/composer/5', true), '/stat/composer/5?view=table');
	assert.equal(tableViewHref('/stat', true), '/stat?view=table');
	assert.equal(
		tableViewHref('/stat/composer/5?semester_id=3&user_id=12', true),
		'/stat/composer/5?semester_id=3&user_id=12&view=table'
	);
	assert.equal(tableViewHref('/stat?view=table&period=all', true), '/stat?view=table&period=all');
	assert.equal(tableViewHref('/stat?view=chart', true), '/stat?view=table');
	assert.equal(tableViewHref('/stat?period=all#kpi', true), '/stat?period=all&view=table#kpi');
	const url = new URL(tableViewHref('/stat/composer/5?semester_id=3', true), 'http://localhost');
	assert.deepEqual(url.searchParams.getAll('view'), ['table']);
	assert.equal(readTableView(url.searchParams), true);
});

test('the 작곡가 page and 통계 links keep their 기간 and 지기 through the view', () => {
	const filter = { period: '7', userId: '12', includeMentees: true };
	const range = { period: 'custom', start: '2025-10-01', end: '2025-11-30' };
	for (const href of [
		composerHref(5, filter),
		composerHref(5, range),
		composerStatHref(filter),
		composerStatHref(),
		statHref({ period: 'current', userId: '12', includeMentees: false })
	]) {
		assert.equal(tableViewHref(href, false), href);
		const [path, search = ''] = href.split('?');
		const on = tableViewHref(href, true);
		assert.equal(on, `${path}?${search ? `${search}&` : ''}view=table`);
	}
	assert.equal(
		tableViewHref(composerHref(5, filter), true),
		'/stat/composer/5?semester_id=7&user_id=12&include_mentees=true&view=table'
	);
	assert.equal(
		tableViewHref(composerStatHref(filter), true),
		'/stat?semester_id=7&scope=individual&user_id=12&include_mentees=true&view=table'
	);
});

test('통계, 학기 결산 and 작곡가 links keep the 처음 튼 많이 튼 순 (by_count)', () => {
	const none = { composers: false, works: false };
	const works = { composers: false, works: true };
	const both = { composers: true, works: true };
	for (const href of [
		'/stat/report?semester_id=3',
		'/stat?semester_id=3&view=table',
		'/stat/composer/5?semester_id=3&user_id=12&include_mentees=true'
	]) {
		assert.equal(firstsByCountHref(href, none), href);
	}
	assert.equal(firstsByCountHref('/stat/composer/5', works), '/stat/composer/5?by_count=works');
	assert.equal(
		firstsByCountHref('/stat/report?semester_id=3', works),
		'/stat/report?semester_id=3&by_count=works'
	);
	const on = firstsByCountHref('/stat?semester_id=3', both);
	assert.equal(on, '/stat?semester_id=3&by_count=composers%2Cworks');
	assert.deepEqual(readFirstsByCount(new URL(on, 'http://localhost').searchParams), both);
	// 이미 있는 by_count 는 고쳐 쓴다(하나만 남는다).
	const replaced = new URL(
		firstsByCountHref('/stat/report?semester_id=3&by_count=composers', works),
		'http://localhost'
	);
	assert.deepEqual(replaced.searchParams.getAll('by_count'), ['works']);
	// 모든 차트 표로 보기와 어느 순서로 감싸도 같은 쿼리다.
	const href = composerHref(5, { period: '3', userId: '12', includeMentees: true });
	const params = (h) => [...new URL(h, 'http://localhost').searchParams].sort();
	const outer = firstsByCountHref(tableViewHref(href, true), works);
	const inner = tableViewHref(firstsByCountHref(href, works), true);
	assert.equal(
		outer,
		'/stat/composer/5?semester_id=3&user_id=12&include_mentees=true&view=table&by_count=works'
	);
	assert.deepEqual(params(outer), params(inner));
	assert.deepEqual(params(outer), [
		['by_count', 'works'],
		['include_mentees', 'true'],
		['semester_id', '3'],
		['user_id', '12'],
		['view', 'table']
	]);
});

test('통계 → 작곡가 page → 통계 gives back 처음 튼 작곡가 많이 튼 순 (by_count=composers)', () => {
	const composers = { composers: true, works: false };
	const readBack = (h) => readFirstsByCount(new URL(h, 'http://localhost').searchParams);
	const composerPage = firstsByCountHref('/stat/composer/5?semester_id=3', composers);
	assert.equal(composerPage, '/stat/composer/5?semester_id=3&by_count=composers');
	assert.deepEqual(readBack(composerPage), composers);
	// 작곡가 페이지의 통계 링크는 읽은 그대로 잇는다.
	const statLink = firstsByCountHref(
		composerStatHref({ period: '3', start: '', end: '' }),
		readBack(composerPage)
	);
	assert.equal(statLink, '/stat?semester_id=3&by_count=composers');
	assert.deepEqual(readBack(statLink), composers);
});

test("a card hash names one of 통계's five 많이 튼 cards", () => {
	for (const key of ['composers', 'soloists', 'conductors', 'orchestras', 'works']) {
		assert.equal(readLinkedCard(`#${key}`), key);
	}
});

test('no hash or an unknown one names no card', () => {
	for (const hash of [
		'',
		'#',
		'#eras',
		'#Works',
		'#works?x',
		'works',
		'##works',
		null,
		undefined
	]) {
		assert.equal(readLinkedCard(hash), null, String(hash));
	}
});

test("학기 결산's 통계에서 모두 보기 opens 통계 at that card", () => {
	assert.equal(
		cardHref('/stat?semester_id=3&view=table', 'works'),
		'/stat?semester_id=3&view=table#works'
	);
	const linked = cardHref(
		firstsByCountHref('/stat?semester_id=3&view=table', { composers: true, works: false }),
		'composers'
	);
	assert.equal(linked, '/stat?semester_id=3&view=table&by_count=composers#composers');
	const url = new URL(linked, 'http://localhost');
	assert.deepEqual(readFirstsByCount(url.searchParams), { composers: true, works: false });
	assert.equal(readLinkedCard(url.hash), 'composers');
	// 다른 해시가 있으면 바꾼다.
	assert.equal(
		cardHref('/stat?semester_id=3#works', 'orchestras'),
		'/stat?semester_id=3#orchestras'
	);
});

test("통계's URL state keeps the card hash, so a reload lands on the card again", () => {
	const url = new URL('/stat?semester_id=3&view=table#works', 'http://localhost');
	const next = statQueryHref(url, { scope: 'individual', userId: '12', includeMentees: false });
	assert.equal(next, '/stat?semester_id=3&view=table&scope=individual&user_id=12#works');
	assert.equal(readLinkedCard(new URL(next, 'http://localhost').hash), 'works');
});

test('statQueryHref adds a 지기 to a 학기 결산 URL and keeps its 학기 and by_count (학기 결산의 개인 보기)', () => {
	const report = '/stat/report?semester_id=12&by_count=works';
	assert.equal(
		href(report, { scope: 'individual', userId: '5', includeMentees: true }),
		'/stat/report?semester_id=12&by_count=works&scope=individual&user_id=5&include_mentees=true'
	);
	assert.equal(
		href(report, { scope: 'individual', userId: null, includeMentees: false }),
		'/stat/report?semester_id=12&by_count=works&scope=individual'
	);
	// 전체로 돌아가면 세 키를 지우고 나머지는 그대로다.
	assert.equal(
		href('/stat/report?semester_id=12&by_count=works&scope=individual&user_id=5', ALL),
		report
	);
	assert.equal(href('/stat/report?semester_id=12', ALL), '/stat/report?semester_id=12');
});

test("통계's 학기 결산 link opens the chosen 지기's 결산 and keeps its 학기 and by_count", () => {
	// 통계 머리말의 링크와 같은 조합: by_count 를 이은 결산 링크에 범위·지기·견습 포함을 더한다.
	const link = (period, flags, state) => href(firstsByCountHref(reportHref(period), flags), state);
	const works = { composers: false, works: true };
	const none = { composers: false, works: false };
	const member = { scope: 'individual', userId: '5', includeMentees: true };
	assert.equal(
		link('12', works, member),
		'/stat/report?semester_id=12&by_count=works&scope=individual&user_id=5&include_mentees=true'
	);
	assert.equal(
		link('12', none, { ...member, includeMentees: false }),
		'/stat/report?semester_id=12&scope=individual&user_id=5'
	);
	// 기간이 학기가 아니면(이번 학기·전체 기간·직접 지정) 가장 최근 학기의 그 지기 결산.
	for (const period of ['current', 'all', 'custom']) {
		assert.equal(
			link(period, none, member),
			'/stat/report?scope=individual&user_id=5&include_mentees=true',
			period
		);
	}
	assert.equal(
		link('current', works, member),
		'/stat/report?by_count=works&scope=individual&user_id=5&include_mentees=true'
	);
	// 전체면 링크는 예전과 같다.
	assert.equal(link('12', works, ALL), firstsByCountHref(reportHref('12'), works));
	assert.equal(link('12', works, ALL), '/stat/report?semester_id=12&by_count=works');
	assert.equal(link('current', none, ALL), '/stat/report');
});

const sorts = (search) => readTableSorts(new URLSearchParams(search));
const ASC = (name) => ({ name, direction: 'ascending' });
const DESC = (name) => ({ name, direction: 'descending' });

test('table sorts round-trip through the URL, Korean column names included', () => {
	const params = new URLSearchParams('semester_id=4');
	writeTableSorts(params, { works: ASC('마지막'), soloists: DESC('지난 학기') });
	const search = params.toString();
	assert.equal(new URLSearchParams(search).get('sort'), 'soloists:지난 학기:desc,works:마지막:asc');
	assert.deepEqual(sorts(search), { works: ASC('마지막'), soloists: DESC('지난 학기') });
	assert.equal(new URLSearchParams(search).get('semester_id'), '4');
});

test('table sorts read asc and desc as ascending and descending', () => {
	assert.deepEqual(sorts('sort=works:마지막:asc'), { works: ASC('마지막') });
	assert.deepEqual(sorts('sort=works:마지막:desc'), { works: DESC('마지막') });
	assert.deepEqual(sorts('sort=works%3A%EB%A7%88%EC%A7%80%EB%A7%89%3Aasc'), {
		works: ASC('마지막')
	});
	assert.deepEqual(sorts('sort=soloists:%EC%A7%80%EB%82%9C+%ED%95%99%EA%B8%B0:desc'), {
		soloists: DESC('지난 학기')
	});
});

test('table sorts drop malformed entries and keep the rest', () => {
	assert.deepEqual(sorts(''), {});
	assert.deepEqual(sorts('sort='), {});
	assert.deepEqual(sorts('sort=works:마지막:up'), {});
	assert.deepEqual(sorts('sort=works:마지막:ASC'), {});
	assert.deepEqual(sorts('sort=works::asc'), {});
	assert.deepEqual(sorts('sort=Works:마지막:asc'), {});
	assert.deepEqual(sorts('sort=work1:마지막:asc'), {});
	assert.deepEqual(sorts('sort=:마지막:asc'), {});
	assert.deepEqual(sorts('sort=works'), {});
	assert.deepEqual(sorts('sort=works:마지막'), {});
	assert.deepEqual(sorts('sort=works:a:b:asc'), {});
	assert.deepEqual(sorts('sort=works:마지막:up,soloists:연주자:asc,BAD:곡:asc,works'), {
		soloists: ASC('연주자')
	});
});

test('table sorts keep the 처음 튼 연주자·지휘자·오케스트라 cards under snake_case keys', () => {
	const read = sorts('sort=first_players:횟수:desc,first_orchestras:처음 튼 날:asc');
	assert.deepEqual(read, { first_players: DESC('횟수'), first_orchestras: ASC('처음 튼 날') });
	const params = new URLSearchParams();
	writeTableSorts(params, { ...read, first_conductors: DESC('지휘자') });
	assert.equal(
		params.get('sort'),
		'first_conductors:지휘자:desc,first_orchestras:처음 튼 날:asc,first_players:횟수:desc'
	);
	assert.deepEqual(sorts(params.toString()), {
		first_players: DESC('횟수'),
		first_conductors: DESC('지휘자'),
		first_orchestras: ASC('처음 튼 날')
	});
	// 카드 이름은 소문자와 _ 만 읽고 쓴다: camelCase 는 버린다.
	assert.deepEqual(sorts('sort=firstPlayers:횟수:desc'), {});
	const camel = new URLSearchParams();
	writeTableSorts(camel, { firstPlayers: DESC('횟수') });
	assert.equal(camel.get('sort'), null);
});

test('table sorts read a card given twice as its later entry', () => {
	assert.deepEqual(sorts('sort=works:마지막:asc,works:곡:desc'), { works: DESC('곡') });
	assert.deepEqual(sorts('sort=works:마지막:asc,works:곡:up'), { works: ASC('마지막') });
});

test('table sorts write in card order, skip empty and invalid sorts, and remove sort when none are left', () => {
	const params = new URLSearchParams('semester_id=3&view=table');
	writeTableSorts(params, {});
	assert.equal(params.toString(), 'semester_id=3&view=table');
	writeTableSorts(params, {
		works: ASC('마지막'),
		genres: null,
		timeline: undefined,
		conductors: DESC('횟수')
	});
	assert.equal(params.get('sort'), 'conductors:횟수:desc,works:마지막:asc');
	writeTableSorts(params, {
		works: ASC('a,b'),
		soloists: ASC('a:b'),
		BAD: ASC('곡'),
		orchestras: ASC('')
	});
	assert.equal(params.has('sort'), false);
	writeTableSorts(params, { works: ASC('곡') });
	writeTableSorts(params, { works: null });
	assert.equal(params.has('sort'), false);
	assert.equal(params.toString(), 'semester_id=3&view=table');
});

const toggled = (search) => readToggledCards(new URLSearchParams(search));

test('toggled cards are read deduplicated and sorted, without bad keys', () => {
	assert.deepEqual(toggled(''), []);
	assert.deepEqual(toggled('toggled='), []);
	assert.deepEqual(toggled('toggled=soloists'), ['soloists']);
	assert.deepEqual(toggled('toggled=timeline,soloists,timeline'), ['soloists', 'timeline']);
	assert.deepEqual(toggled('toggled=soloists,Nope,genres%20,,1,genres'), ['genres', 'soloists']);
});

test('toggled cards are written deduplicated and sorted, and removed when none are left', () => {
	const params = new URLSearchParams('semester_id=3&view=table');
	writeToggledCards(params, ['timeline', 'soloists', 'timeline', 'BAD']);
	assert.equal(params.get('toggled'), 'soloists,timeline');
	assert.deepEqual(toggled(params.toString()), ['soloists', 'timeline']);
	writeToggledCards(params, ['BAD']);
	assert.equal(params.has('toggled'), false);
	writeToggledCards(params, ['genres']);
	writeToggledCards(params, []);
	assert.equal(params.toString(), 'semester_id=3&view=table');
});

test('시대 is read from era: each of ERAS', () => {
	for (const era of ERAS) {
		assert.equal(readStatEra(new URLSearchParams({ era })), era);
	}
	assert.equal(readStatEra(new URLSearchParams('era=%EB%B0%94%EB%A1%9C%ED%81%AC')), '바로크');
});

test('시대 outside ERAS, blank or missing reads as 모든 시대', () => {
	for (const era of ['baroque', '20세기', ' 바로크', '바로크 ', '', '시대 미상', '전체']) {
		assert.equal(readStatEra(new URLSearchParams({ era })), '', era);
	}
	assert.equal(readStatEra(new URLSearchParams('era=+%EB%B0%94%EB%A1%9C%ED%81%AC')), '');
	assert.equal(readStatEra(new URLSearchParams('semester_id=3')), '');
	assert.equal(readStatEra(new URLSearchParams('')), '');
});

test('시대 writes era=바로크 and removes era for 모든 시대', () => {
	const params = new URLSearchParams('semester_id=3');
	writeStatEra(params, '바로크');
	assert.equal(params.get('era'), '바로크');
	assert.equal(params.toString(), 'semester_id=3&era=%EB%B0%94%EB%A1%9C%ED%81%AC');
	writeStatEra(params, '미상');
	assert.equal(params.get('era'), '미상');
	assert.equal(params.getAll('era').length, 1);
	writeStatEra(params, '');
	assert.equal(params.has('era'), false);
	assert.equal(params.toString(), 'semester_id=3');
	writeStatEra(params, 'baroque');
	assert.equal(params.has('era'), false);
});

test('시대 reads back what it writes and keeps the other keys', () => {
	const others =
		'semester_id=3&scope=individual&user_id=12&sort=works%3A%EB%A7%88%EC%A7%80%EB%A7%89%3Aasc';
	for (const era of ['', ...ERAS]) {
		const params = new URLSearchParams(others);
		writeStatEra(params, era);
		assert.equal(readStatEra(new URLSearchParams(params.toString())), era);
		assert.equal(params.get('semester_id'), '3');
		assert.equal(params.get('user_id'), '12');
		assert.equal(params.get('sort'), 'works:마지막:asc');
		params.delete('era');
		assert.equal(params.toString(), others);
	}
});

const requestedOf = (search) => readStatRequested(new URLSearchParams(search));

test('신청곡 is read from requested: true and false', () => {
	assert.equal(requestedOf('requested=true'), 'true');
	assert.equal(requestedOf('semester_id=3&requested=false'), 'false');
});

test('신청곡 other than true or false, blank or missing reads as 신청곡 포함', () => {
	for (const requested of ['1', '0', 'yes', 'TRUE', 'False', ' true', 'true ', '']) {
		assert.equal(readStatRequested(new URLSearchParams({ requested })), '', requested);
	}
	assert.equal(requestedOf('semester_id=3&era=%EB%B0%94%EB%A1%9C%ED%81%AC'), '');
	assert.equal(requestedOf(''), '');
});

test('신청곡 writes requested=true or false and removes it for 신청곡 포함 or a bad value', () => {
	const params = new URLSearchParams('semester_id=3');
	writeStatRequested(params, 'true');
	assert.equal(params.toString(), 'semester_id=3&requested=true');
	writeStatRequested(params, 'false');
	assert.equal(params.get('requested'), 'false');
	assert.equal(params.getAll('requested').length, 1);
	writeStatRequested(params, '');
	assert.equal(params.has('requested'), false);
	assert.equal(params.toString(), 'semester_id=3');
	for (const bad of ['1', 'yes', 'TRUE']) {
		writeStatRequested(params, 'true');
		writeStatRequested(params, bad);
		assert.equal(params.has('requested'), false, bad);
	}
});

test('신청곡 reads back what it writes and keeps the other keys', () => {
	const others =
		'semester_id=3&era=%EB%B0%94%EB%A1%9C%ED%81%AC&sort=works%3A%EB%A7%88%EC%A7%80%EB%A7%89%3Aasc';
	for (const requested of ['', 'true', 'false']) {
		const params = new URLSearchParams(others);
		writeStatRequested(params, requested);
		writeStatRequested(params, requested);
		assert.equal(params.getAll('requested').length, requested ? 1 : 0);
		assert.equal(readStatRequested(new URLSearchParams(params.toString())), requested);
		assert.equal(params.get('semester_id'), '3');
		assert.equal(params.get('era'), '바로크');
		assert.equal(params.get('sort'), 'works:마지막:asc');
		params.delete('requested');
		assert.equal(params.toString(), others);
	}
});

test('신청곡 names the narrowed views as 선곡 기록 does, and nothing for 신청곡 포함', () => {
	assert.equal(REQUESTED_LABEL.true, '신청곡만');
	assert.equal(REQUESTED_LABEL.false, '신청곡 제외');
	assert.equal(
		REQUESTED_LABEL[readStatRequested(new URLSearchParams('requested=TRUE'))],
		undefined
	);
});

const weekdayOf = (search) => readStatWeekday(new URLSearchParams(search));

test('요일 is read from weekday=0 (월) to weekday=6 (일)', () => {
	assert.equal(weekdayOf('weekday=0'), '0');
	assert.equal(weekdayOf('semester_id=3&weekday=6'), '6');
	assert.equal(weekdayOf('era=%EB%B0%94%EB%A1%9C%ED%81%AC&weekday=5&requested=true'), '5');
});

test('요일 outside one digit 0–6, blank or missing reads as 모든 요일', () => {
	for (const weekday of ['7', '-1', '월', '1.5', ' 3', '3 ', '00', '05', '']) {
		assert.equal(readStatWeekday(new URLSearchParams({ weekday })), '', weekday);
	}
	assert.equal(weekdayOf('semester_id=3&requested=true'), '');
	assert.equal(weekdayOf(''), '');
});

test('요일 writes weekday=5 and removes it for 모든 요일 or a bad value', () => {
	const params = new URLSearchParams('semester_id=3');
	writeStatWeekday(params, '5');
	assert.equal(params.toString(), 'semester_id=3&weekday=5');
	writeStatWeekday(params, '0');
	assert.equal(params.get('weekday'), '0');
	assert.equal(params.getAll('weekday').length, 1);
	writeStatWeekday(params, '');
	assert.equal(params.has('weekday'), false);
	assert.equal(params.toString(), 'semester_id=3');
	for (const bad of ['7', '월', '1.5', ' 3', undefined, null, 5]) {
		writeStatWeekday(params, '5');
		writeStatWeekday(params, bad);
		assert.equal(params.has('weekday'), false, String(bad));
	}
});

test('요일 reads back what it writes and keeps the other keys', () => {
	const others =
		'semester_id=3&era=%EB%B0%94%EB%A1%9C%ED%81%AC&requested=true&sort=works%3A%EB%A7%88%EC%A7%80%EB%A7%89%3Aasc';
	for (const weekday of ['', '0', '5', '6']) {
		const params = new URLSearchParams(others);
		writeStatWeekday(params, weekday);
		writeStatWeekday(params, weekday);
		assert.equal(params.getAll('weekday').length, weekday ? 1 : 0);
		assert.equal(readStatWeekday(new URLSearchParams(params.toString())), weekday);
		assert.equal(params.get('semester_id'), '3');
		assert.equal(params.get('era'), '바로크');
		assert.equal(params.get('requested'), 'true');
		assert.equal(params.get('sort'), 'works:마지막:asc');
		params.delete('weekday');
		assert.equal(params.toString(), others);
	}
});

const slotOf = (search) => readStatSlot(new URLSearchParams(search));

test('타임 is read from slot=1 to slot=24', () => {
	assert.equal(slotOf('slot=3'), '3');
	assert.equal(slotOf('semester_id=3&slot=24'), '24');
	assert.equal(slotOf('weekday=5&slot=1&requested=true'), '1');
});

test('타임 outside 1–24, not a plain whole number, blank or missing reads as 모든 타임', () => {
	for (const slot of ['0', '03', '25', '99', '-1', '1.5', '3타임', ' 3', '3 ', '']) {
		assert.equal(readStatSlot(new URLSearchParams({ slot })), '', slot);
	}
	assert.equal(slotOf('semester_id=3&weekday=5'), '');
	assert.equal(slotOf(''), '');
});

test('타임 writes slot=3 and removes it for 모든 타임 or a bad value', () => {
	const params = new URLSearchParams('semester_id=3&weekday=5');
	writeStatSlot(params, '3');
	assert.equal(params.toString(), 'semester_id=3&weekday=5&slot=3');
	writeStatSlot(params, '24');
	assert.equal(params.get('slot'), '24');
	assert.equal(params.getAll('slot').length, 1);
	writeStatSlot(params, '');
	assert.equal(params.has('slot'), false);
	assert.equal(params.toString(), 'semester_id=3&weekday=5');
	for (const bad of ['0', '25', '1.5', '3타임', undefined, null, 3]) {
		writeStatSlot(params, '3');
		writeStatSlot(params, bad);
		assert.equal(params.has('slot'), false, String(bad));
	}
});

test('타임 reads back what it writes and keeps the other keys', () => {
	for (const slot of ['', '1', '3', '24']) {
		const params = new URLSearchParams('semester_id=3&weekday=5&requested=true');
		writeStatSlot(params, slot);
		writeStatSlot(params, slot);
		assert.equal(params.getAll('slot').length, slot ? 1 : 0);
		assert.equal(readStatSlot(new URLSearchParams(params.toString())), slot);
		assert.equal(params.get('semester_id'), '3');
		assert.equal(params.get('weekday'), '5');
		assert.equal(params.get('requested'), 'true');
	}
});
