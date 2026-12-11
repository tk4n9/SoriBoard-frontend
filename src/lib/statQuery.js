// 통계 페이지의 보기 상태(범위, 지기, 견습 포함)와 URL 쿼리스트링 사이의 변환.
// `/stat?scope=individual&user_id=12` 처럼 링크로 같은 보기를 열 수 있게 한다.
// 기본값(전체 범위)은 URL에 남기지 않고, 형식이 틀린 값은 기본값으로 읽는다.
// user_id·include_mentees 는 개인 범위에서만 보기를 바꾸므로 그때만 읽고 쓴다.
// 시대 하나로 좁힌 보기는 era(readStatEra·writeStatEra, 아래)에, 신청곡만·신청곡 제외는 requested 에, 요일 하나는
// weekday 에, 타임 하나는 slot 에 둔다.

import { ERAS } from './composerCatalog.js';

const KEYS = ['scope', 'user_id', 'include_mentees'];
const ID = /^[1-9]\d*$/;

/** @param {URLSearchParams} params */
export function readStatQuery(params) {
	if (params.get('scope') !== 'individual') {
		return { scope: 'all', userId: null, includeMentees: false };
	}
	const raw = params.get('user_id');
	const userId = raw && ID.test(raw) && Number.isSafeInteger(Number(raw)) ? raw : null;
	return { scope: 'individual', userId, includeMentees: params.get('include_mentees') === 'true' };
}

// url 의 다른 파라미터와 해시는 그대로 두고 세 키만 state 에 맞춘 경로(pathname?search#hash).
/**
 * @param {URL} url
 * @param {{ scope: string, userId: string | number | null, includeMentees: boolean }} state
 */
export function statQueryHref(url, { scope, userId, includeMentees }) {
	const params = new URLSearchParams(url.search);
	for (const key of KEYS) params.delete(key);
	if (scope === 'individual') {
		params.set('scope', 'individual');
		if (userId) params.set('user_id', String(userId));
		if (includeMentees) params.set('include_mentees', 'true');
	}
	const search = params.toString();
	return `${url.pathname}${search ? `?${search}` : ''}${url.hash}`;
}

// 지기 목록에 없는 지기 id 는 지기 없음(null)으로 읽는다(백엔드는 모르는 지기를 0곡으로 센다).
// 학기의 knownPeriod(statPeriod.js)와 같다. 목록을 받지 못했으면(배열이 아니면) 그대로 둔다.
/**
 * @param {string | number | null} userId
 * @param {{ id: number }[] | null | undefined} users
 */
export function knownUser(userId, users) {
	if (userId == null || !Array.isArray(users)) return userId;
	return users.some((u) => String(u.id) === String(userId)) ? userId : null;
}

// 통계를 시대 하나로 좁힌 보기는 URL의 era 에 둔다(era=바로크, 시대 미상은 era=미상). 백엔드는 모든 stats/ 카드를
// 그 시대로 센다. 기본값(모든 시대, '')은 URL에 남기지 않고, ERAS 밖의 값(baroque, 앞뒤 빈칸)은 모든 시대로 읽는다:
// 백엔드는 모르는 시대에 400 을 답한다.
/** @param {URLSearchParams} params */
export function readStatEra(params) {
	const era = params.get('era') ?? '';
	return ERAS.includes(era) ? era : '';
}

/**
 * @param {URLSearchParams} params
 * @param {string} era '' 이면 모든 시대
 */
export function writeStatEra(params, era) {
	if (ERAS.includes(era)) params.set('era', era);
	else params.delete('era');
}

// 통계를 신청곡만(requested=true) 또는 신청곡 제외(requested=false)로 좁힌 보기도 URL에 둔다(선곡 기록과 같은 키).
// 백엔드는 모든 stats/ 카드를 그렇게 센다. 기본값(신청곡 포함, '')은 URL에 남기지 않고, 그 밖의 값(1, TRUE)은
// 신청곡 포함으로 읽는다: 백엔드는 모르는 값에 400 을 답한다. 이름은 파일 이름·제목에 쓴다(선곡 기록과 같은 말).
export const REQUESTED_LABEL = { true: '신청곡만', false: '신청곡 제외' };

/** @param {URLSearchParams} params */
export function readStatRequested(params) {
	const requested = params.get('requested');
	return requested === 'true' || requested === 'false' ? requested : '';
}

/**
 * @param {URLSearchParams} params
 * @param {string} requested '' 이면 신청곡 포함
 */
export function writeStatRequested(params, requested) {
	if (requested === 'true' || requested === 'false') params.set('requested', requested);
	else params.delete('requested');
}

// 통계를 요일 하나로 좁힌 보기도 URL에 둔다(weekday=5 는 토요일, 0 = 월 … 6 = 일: stats/weekdays 의 id, 선곡 기록과
// 같은 키). 백엔드는 모든 stats/ 카드를 그 요일로 센다. 기본값(모든 요일, '')은 URL에 남기지 않고, 한 자리 0–6 밖의
// 값('7', '월', '1.5', ' 3')은 모든 요일로 읽는다: 백엔드는 모르는 값에 400 을 답한다. 선곡 기록의 readWeekday 와
// 같은 규칙이지만 그 파일(playHistory.js)이 이 파일을 부르므로 따로 둔다.
const WEEKDAY = /^[0-6]$/;

/** @param {URLSearchParams} params */
export function readStatWeekday(params) {
	const weekday = params.get('weekday') ?? '';
	return WEEKDAY.test(weekday) ? weekday : '';
}

/**
 * @param {URLSearchParams} params
 * @param {string} weekday '' 이면 모든 요일
 */
export function writeStatWeekday(params, weekday) {
	if (typeof weekday === 'string' && WEEKDAY.test(weekday)) params.set('weekday', weekday);
	else params.delete('weekday');
}

// 통계를 타임 하나로 좁힌 보기도 URL에 둔다(slot=3 은 3타임: stats/slots 의 id, 선곡 기록과 같은 키). 백엔드는 모든
// stats/ 카드를 그 타임으로 센다. 기본값(모든 타임, '')은 URL에 남기지 않고, 1–24 의 정수가 아닌 값('0', '03', '25',
// '1.5', '3타임')은 모든 타임으로 읽는다. 선곡 기록의 readSlot 과 같은 규칙이지만 그 파일(playHistory.js)이 이
// 파일을 부르므로 따로 둔다.
const SLOT = /^[1-9]\d*$/;
const MAX_SLOT = 24;
/** @param {unknown} slot */
const validSlot = (slot) => typeof slot === 'string' && SLOT.test(slot) && Number(slot) <= MAX_SLOT;

/** @param {URLSearchParams} params */
export function readStatSlot(params) {
	const slot = params.get('slot') ?? '';
	return validSlot(slot) ? slot : '';
}

/**
 * @param {URLSearchParams} params
 * @param {string} slot '' 이면 모든 타임
 */
export function writeStatSlot(params, slot) {
	if (validSlot(slot)) params.set('slot', slot);
	else params.delete('slot');
}

// 통계의 '모든 차트 표로 보기'는 URL의 view=table 에 둔다(링크로 표만 보는 통계를 연다).
// 기본값(차트)은 URL에 남기지 않고, table 이 아닌 값은 차트로 읽는다.
/** @param {URLSearchParams} params */
export function readTableView(params) {
	return params.get('view') === 'table';
}

/**
 * @param {URLSearchParams} params
 * @param {boolean} on
 */
export function writeTableView(params, on) {
	if (on) params.set('view', 'table');
	else params.delete('view');
}

// 통계의 처음 튼 작곡가·곡 '많이 튼 순'은 URL의 by_count 에 둔다(by_count=works, by_count=composers,works).
// 둘 다 꺼진 기본값은 URL에 남기지 않는다. 모르는 이름은 버리고, 겹친 이름은 한 번으로 읽는다.
const FIRSTS = ['composers', 'works'];

/** @param {URLSearchParams} params */
export function readFirstsByCount(params) {
	const names = (params.get('by_count') ?? '').split(',');
	return { composers: names.includes('composers'), works: names.includes('works') };
}

/**
 * @param {URLSearchParams} params
 * @param {{ composers: boolean, works: boolean }} flags
 */
export function writeFirstsByCount(params, flags) {
	const names = FIRSTS.filter((name) => flags[name]);
	if (names.length) params.set('by_count', names.join(','));
	else params.delete('by_count');
}

// 표의 정렬(DataTable)은 URL의 sort 에 카드마다 '카드:열 이름:asc|desc' 로 둔다
// (sort=works:마지막:asc,soloists:연주자:desc). 열은 이름으로 둔다: DataTable 이 정렬을 열 이름으로 들고 있다.
// 정렬이 없으면 URL에 남기지 않는다. 형식이 틀린 항목은 버리고, 같은 카드가 두 번 있으면 뒤의 것으로 읽는다.
const CARD_KEY = /^[a-z_]+$/;
/** @param {unknown} name */
const sortColumnName = (name) => typeof name === 'string' && /^[^:,]+$/.test(name);

/**
 * @typedef {{ name: string, direction: 'ascending' | 'descending' }} TableSort
 */

/**
 * @param {URLSearchParams} params
 * @returns {Record<string, TableSort>}
 */
export function readTableSorts(params) {
	/** @type {Record<string, TableSort>} */
	const sorts = {};
	for (const entry of (params.get('sort') ?? '').split(',')) {
		const parts = entry.split(':');
		if (parts.length !== 3) continue;
		const [card, name, dir] = parts;
		const valid = CARD_KEY.test(card) && sortColumnName(name) && (dir === 'asc' || dir === 'desc');
		if (valid) sorts[card] = { name, direction: dir === 'asc' ? 'ascending' : 'descending' };
	}
	return sorts;
}

/**
 * @param {URLSearchParams} params
 * @param {Record<string, TableSort | null | undefined>} sorts
 */
export function writeTableSorts(params, sorts) {
	const entries = Object.keys(sorts)
		.filter((card) => {
			const sort = sorts[card];
			return CARD_KEY.test(card) && sort && sortColumnName(sort.name);
		})
		.sort()
		.map((card) => {
			const sort = /** @type {TableSort} */ (sorts[card]);
			return `${card}:${sort.name}:${sort.direction === 'ascending' ? 'asc' : 'desc'}`;
		});
	if (entries.length) params.set('sort', entries.join(','));
	else params.delete('sort');
}

// 카드의 '표로 보기' 단추로 페이지의 보기(모든 차트 표로 보기)와 달리 둔 카드는 URL의 toggled 에 둔다
// (toggled=soloists,timeline): view=table 이 없으면 그 카드는 표를, 있으면 차트를 보인다.
// 없으면 URL에 남기지 않는다. 형식이 틀린 이름은 버리고, 겹친 이름은 한 번으로 읽는다.
/**
 * @param {URLSearchParams} params
 * @returns {string[]}
 */
export function readToggledCards(params) {
	const keys = (params.get('toggled') ?? '').split(',').filter((key) => CARD_KEY.test(key));
	return [...new Set(keys)].sort();
}

/**
 * @param {URLSearchParams} params
 * @param {string[]} keys
 */
export function writeToggledCards(params, keys) {
	const valid = [...new Set(keys.filter((key) => CARD_KEY.test(key)))].sort();
	if (valid.length) params.set('toggled', valid.join(','));
	else params.delete('toggled');
}

// 모든 차트 표로 보기를 켠 페이지의 통계·작곡가 링크는 view=table 을 이어 간다.
/**
 * @param {string} href 경로와 쿼리(예: /stat/composer/5?semester_id=3)
 * @param {boolean} on
 */
export function tableViewHref(href, on) {
	if (!on) return href;
	const url = new URL(href, 'http://localhost');
	writeTableView(url.searchParams, true);
	return url.pathname + url.search + url.hash;
}

// 처음 튼 '많이 튼 순'을 켠 페이지의 통계·학기 결산·작곡가 링크는 by_count 를 이어 간다.
/**
 * @param {string} href 경로와 쿼리(예: /stat/report?semester_id=3)
 * @param {{ composers: boolean, works: boolean }} flags
 */
export function firstsByCountHref(href, flags) {
	if (!flags.composers && !flags.works) return href;
	const url = new URL(href, 'http://localhost');
	writeFirstsByCount(url.searchParams, flags);
	return url.pathname + url.search + url.hash;
}

// 학기 결산의 '통계에서 모두 보기'는 통계를 그 카드에서 연다: /stat?semester_id=3&view=table#works.
// 통계는 처음 불러온 뒤 한 번 그 카드로 스크롤해 표에 포커스를 둔다(ChartCard 의 openTable).
const LINKED_CARDS = ['composers', 'soloists', 'conductors', 'orchestras', 'works'];

// 해시(#works)를 카드 이름으로 읽는다. 없거나 모르는 해시는 null 이다.
/** @param {string | null | undefined} hash */
export function readLinkedCard(hash) {
	const key = typeof hash === 'string' && hash.startsWith('#') ? hash.slice(1) : '';
	return LINKED_CARDS.includes(key) ? key : null;
}

/**
 * @param {string} href 경로와 쿼리(예: /stat?semester_id=3&view=table)
 * @param {string} key 카드 이름(예: works)
 */
export function cardHref(href, key) {
	const url = new URL(href, 'http://localhost');
	url.hash = key;
	return url.pathname + url.search + url.hash;
}
