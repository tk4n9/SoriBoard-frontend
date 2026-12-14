// 선곡 기록(/stat/history): 필터와 URL 쿼리스트링, plays/ 요청 파라미터, 표의 문구 사이의 변환.
// 기간은 통계 페이지와 같은 키(statPeriod.js)를 쓰므로, 통계의 링크가 그대로 같은 기간을 연다.
// 그 밖에 q(검색어), user_id·include_mentees(지기, 없으면 전체), requested(true = 신청곡만,
// false = 신청곡 제외), era(시대 하나: 중세·바로크·고전·낭만·근현대·미상, 없으면 모든 시대), 그리고 id 필터(통계
// drill-down 의 composer_id, player_id, conductor_id, orchestra_id 와 곡 하나의 music_id, 함께 주면 모두 맞는 선곡),
// cd_id(음반 번호 하나, 대소문자·앞뒤 공백 무시하고 같은 선곡), weekday(요일 하나: 0 = 월 … 6 = 일, 통계의 요일별 선곡과
// 같은 id), slot(타임 하나: 타임 번호 1–24, 타임별 선곡과 같은 id), order(oldest = 오래된 순, 없으면 최근 순)를 둔다.
// 기본값은 URL에 남기지 않고, 형식이 틀린 값은 기본값으로 읽는다(그래서 틀린 링크가 백엔드의 400 을 부르지 않는다).
import {
	CURRENT,
	ALL,
	CUSTOM,
	readStatPeriod,
	readStatRange,
	writeStatPeriod,
	periodRangeText
} from './statPeriod.js';
import { DRILL_CARDS } from './statDrill.js';
import { bucketRange, clipRange, semesterIdOf, semesterRangeOf } from './statBucket.js';
import { ERAS, UNKNOWN_ERA } from './composerCatalog.js';
import { writeStatEra, writeStatRequested, writeStatWeekday, writeStatSlot } from './statQuery.js';

// 한 번에 불러오는 선곡 수(plays/ 의 기본값).
export const PAGE_SIZE = 50;
// CSV 저장이 한 번에 받는 선곡 수(plays/ 의 limit 최댓값).
export const EXPORT_PAGE_SIZE = 100;
// 선곡 기록의 '모두 보기'(남은 선곡을 한 번에 불러온다)를 두는 목록의 최대 선곡 수. 한 학기는 넉넉히
// 들고, 수천 곡의 전체 기간은 '더 보기'와 CSV 저장만 둔다.
export const SHOW_ALL_LIMIT = 1000;
const ID = /^[1-9]\d*$/;
// 선곡 기록의 순서: plays/?order=oldest 는 오래된 선곡부터, 없으면 최근 선곡부터(백엔드의 기본값).
export const ORDER_OLDEST = 'oldest';
// 대상의 이름을 찾을 때 받는 순위의 길이(백엔드 limit 의 최댓값).
const LOOKUP_LIMIT = 100;
// 음반 번호(cd_id)의 최대 글자 수(백엔드 열의 max_length). 더 길면 plays/ 가 400 을 준다.
const CD_MAX_LENGTH = 20;
// 요일 필터의 글자(0 = 월 … 6 = 일, 백엔드 stats/weekdays 의 id). statSchedule.js 와 같지만 그 파일을 부르지 않는다.
const WEEKDAY_NAMES = ['월', '화', '수', '목', '금', '토', '일'];
// 타임 필터로 믿을 만한 가장 큰 타임 번호(statSchedule.js 의 MAX_SLOT 과 같다).
const MAX_SLOT = 24;

/** @typedef {{ param: string, id: string }} HistoryTarget */
/**
 * era 는 ERAS 중 하나, 없거나 '' 이면 모든 시대. order 는 'oldest'(오래된 순), 없거나 '' 이면 최근 순.
 * cd 는 음반 번호 하나(앞뒤 공백을 뺀 것), 없거나 '' 이면 모든 음반.
 * weekday 는 요일 하나('0' = 월 … '6' = 일), slot 은 타임 번호 하나('1'–'24'), 없거나 '' 이면 모든 요일·타임.
 * @typedef {{ period: string, start: string, end: string, q: string, userId: string | null,
 *   includeMentees: boolean, requested: '' | 'true' | 'false', era?: string,
 *   order?: string, targets?: HistoryTarget[], cd?: string, weekday?: string,
 *   slot?: string }} HistoryFilter
 */

// 시대 select 와 CSV 파일 이름의 시대 문구: 미상은 '시대 미상', 나머지는 그 이름.
/** @param {string} era */
export const eraText = (era) => (era === UNKNOWN_ERA ? '시대 미상' : era);

/** @param {string | null} raw */
const readId = (raw) => (raw && ID.test(raw) && Number.isSafeInteger(Number(raw)) ? raw : null);

// 음반 번호 필터: 앞뒤 공백을 뺀 값. 비었거나 CD_MAX_LENGTH 자(백엔드처럼 UTF-16 단위가 아니라 글자로 센다)보다
// 길면 ''(필터 없음): 틀린 링크가 백엔드의 400 을 부르지 않는다.
/** @param {unknown} raw */
export function readCd(raw) {
	const cd = typeof raw === 'string' ? raw.trim() : '';
	return Array.from(cd).length <= CD_MAX_LENGTH ? cd : '';
}

// 요일 필터: 한 자리 '0'–'6' 만 그 값, 그 밖('7', '월', '00', '1.5', '')은 ''(필터 없음). 백엔드는 0..6 밖을
// 400 으로 받으므로 틀린 링크가 그것을 부르지 않는다.
/** @param {unknown} raw */
export const readWeekday = (raw) => (typeof raw === 'string' && /^[0-6]$/.test(raw) ? raw : '');

// 타임 필터: 양의 정수(readId 와 같은 규칙)이고 MAX_SLOT 이하인 타임 번호, 그 밖('0', '1.5', '99')은 ''.
/** @param {unknown} raw */
export function readSlot(raw) {
	const id = typeof raw === 'string' ? readId(raw) : null;
	return id && Number(id) <= MAX_SLOT ? id : '';
}

// 필터 표시·탭 제목·CSV 파일 이름의 요일과 타임: '월요일', '3타임'. 틀린 값이나 ''이면 ''.
/** @param {unknown} weekday */
export function weekdayText(weekday) {
	const id = readWeekday(weekday);
	return id ? `${WEEKDAY_NAMES[Number(id)]}요일` : '';
}
/** @param {unknown} slot */
export function slotText(slot) {
	const id = readSlot(slot);
	return id ? `${id}타임` : '';
}

// id 필터가 걸러 내는 대상: drill-down 의 카드들과 곡(stats/works 의 music_id).
/** @type {Record<string, { param: string, noun: string }>} */
const TARGETS = { ...DRILL_CARDS, works: { param: 'music_id', noun: '곡' } };

// id 필터 → 그 카드(stats/<card>)와 대상을 부르는 말.
/** @param {HistoryTarget | null | undefined} target */
const targetCard = (target) =>
	target ? Object.entries(TARGETS).find(([, spec]) => spec.param === target.param) : undefined;

// URL의 id 필터들, TARGETS 순서로. 형식이 틀린 값은 건너뛴다.
/**
 * @param {URLSearchParams} params
 * @returns {HistoryTarget[]}
 */
function readTargets(params) {
	return Object.values(TARGETS).flatMap(({ param }) => {
		const id = readId(params.get(param));
		return id ? [{ param, id }] : [];
	});
}

/**
 * @param {URLSearchParams} params
 * @param {HistoryTarget[] | undefined} targets
 */
function writeTargets(params, targets = []) {
	for (const target of targets) if (targetCard(target)) params.set(target.param, target.id);
}

/**
 * @param {URLSearchParams} params
 * @returns {HistoryFilter}
 */
export function readHistoryQuery(params) {
	const period = readStatPeriod(params);
	const { start, end } = period === CUSTOM ? readStatRange(params) : { start: '', end: '' };
	const userId = readId(params.get('user_id'));
	const requested = params.get('requested');
	const era = params.get('era') ?? '';
	const cd = readCd(params.get('cd_id'));
	const weekday = readWeekday(params.get('weekday'));
	const slot = readSlot(params.get('slot'));
	return {
		period,
		start,
		end,
		q: (params.get('q') ?? '').trim(),
		userId,
		// 견습 포함은 지기를 고른 때만 뜻이 있다.
		includeMentees: userId !== null && params.get('include_mentees') === 'true',
		requested: requested === 'true' || requested === 'false' ? requested : '',
		// 시대는 고른 때만 둔다(없으면 모든 시대).
		...(ERAS.includes(era) ? { era } : {}),
		// 오래된 순도 고른 때만 둔다. 그 밖의 값(newest, asc, OLDEST)은 최근 순으로 읽는다.
		...(params.get('order') === ORDER_OLDEST ? { order: ORDER_OLDEST } : {}),
		targets: readTargets(params),
		// 음반 번호도 고른 때만 둔다(비었거나 너무 길면 모든 음반).
		...(cd ? { cd } : {}),
		// 요일·타임도 고른 때만 둔다(형식이 틀리면 모든 요일·타임).
		...(weekday ? { weekday } : {}),
		...(slot ? { slot } : {})
	};
}

/**
 * @param {URLSearchParams} params
 * @param {string | undefined} cd
 */
function writeCd(params, cd) {
	const value = readCd(cd);
	if (value) params.set('cd_id', value);
}

// 요일·타임 필터를 URL·plays/ 쿼리에 쓴다(틀린 값은 쓰지 않는다).
/**
 * @param {URLSearchParams} params
 * @param {Pick<HistoryFilter, 'weekday' | 'slot'>} filter
 */
function writeSchedule(params, { weekday, slot }) {
	const day = readWeekday(weekday);
	const time = readSlot(slot);
	if (day) params.set('weekday', day);
	if (time) params.set('slot', time);
}

// 필터 → 선곡 기록의 경로(pathname?search).
/** @param {HistoryFilter} filter */
export function historyHref(filter, pathname = '/stat/history') {
	const params = new URLSearchParams();
	writeStatPeriod(params, filter.period, filter);
	if (filter.q.trim()) params.set('q', filter.q.trim());
	if (filter.userId) {
		params.set('user_id', String(filter.userId));
		if (filter.includeMentees) params.set('include_mentees', 'true');
	}
	if (filter.requested) params.set('requested', filter.requested);
	if (filter.era) params.set('era', filter.era);
	writeTargets(params, filter.targets);
	writeCd(params, filter.cd);
	writeSchedule(params, filter);
	if (filter.order === ORDER_OLDEST) params.set('order', ORDER_OLDEST);
	const search = params.toString();
	return `${pathname}${search ? `?${search}` : ''}`;
}

// 대상 하나(id 필터 하나, 예: player_id)의 선곡 기록. period 는 statPeriod.js 의 기간(전체 기간 또는 학기 id).
// member 를 주면 그 지기(와 견습 포함)의 선곡만 연다(학기 결산의 개인 보기). 없으면 전체 지기.
// member.requested('true'·'false')를 주면 신청곡만·신청곡 제외로 연다(학기 결산의 신청곡 필터). 없으면 신청곡 포함.
// member.era(ERAS 중 하나)를 주면 그 시대만 연다(학기 결산의 시대 필터). 없거나 그 밖의 값이면 모든 시대.
// member.weekday('0' = 월 … '6' = 일)를 주면 그 요일만 연다(학기 결산의 요일 필터). 없거나 틀린 값이면 모든 요일.
// member.slot('1'–'24')를 주면 그 타임만 연다(학기 결산의 타임 필터). 없거나 틀린 값이면 모든 타임.
/**
 * @param {string} param
 * @param {number | string} id
 * @param {string} [period]
 * @param {{ userId?: string | number | null, includeMentees?: boolean, requested?: string, era?: string, weekday?: string, slot?: string }} [member]
 */
export function targetHistoryHref(param, id, period = ALL, member = {}) {
	const userId = member.userId ? String(member.userId) : null;
	return historyHref({
		period: String(period),
		start: '',
		end: '',
		q: '',
		userId,
		includeMentees: Boolean(userId && member.includeMentees),
		requested: member.requested === 'true' || member.requested === 'false' ? member.requested : '',
		era: ERAS.includes(member.era) ? member.era : '',
		targets: [{ param, id: String(id) }],
		weekday: readWeekday(member.weekday),
		slot: readSlot(member.slot)
	});
}

// 곡 하나(stats/works·stats/firsts 의 id)의 선곡 기록. member 는 targetHistoryHref 와 같다.
/**
 * @param {number | string} musicId
 * @param {string} [period]
 * @param {{ userId?: string | number | null, includeMentees?: boolean, requested?: string, era?: string, weekday?: string, slot?: string }} [member]
 */
export function workHistoryHref(musicId, period = ALL, member = {}) {
	return targetHistoryHref('music_id', musicId, period, member);
}

// 시대별 분포(stats/eras)의 시대마다 → filter 의 기간·지기에서 그 시대(?era=)의 선곡 기록. 백엔드는
// plays/?era= 를 시대 카드와 같이 세므로 선곡 기록의 '총 N곡'이 조각의 수와 같다. labels 는 링크의
// 순서다: 차트의 조각은 eras.labels(dataIndex), 표로 보기는 지난 학기의 시대까지 합친 표의 행(mixTable).
// 이 기간에 선곡이 없는 시대(지난 학기에만 있는 행)와 ERAS 가 아닌 라벨은 null.
/**
 * @param {HistoryFilter} filter
 * @param {{ labels: string[], values: number[] } | null | undefined} eras
 * @param {string[]} [labels]
 * @returns {(string | null)[]}
 */
export function eraHistoryLinks(filter, eras, labels = eras?.labels ?? []) {
	if (!eras) return [];
	const counts = new Map(eras.labels.map((label, i) => [label, eras.values[i]]));
	return labels.map((label) =>
		ERAS.includes(label) && counts.get(label) > 0 ? historyHref({ ...filter, era: label }) : null
	);
}

// 시계열 카드(선곡 추이, 선곡 수, 학기별 선곡)의 버킷마다 → 그 주·월·학기의 선곡 기록. filter 의
// 지기·id 필터는 그대로 두고, 기간은 버킷의 날짜를 응답이 적용한 기간(filters)으로 줄인 직접 지정이다.
// 그래서 선곡 기록의 '총 N곡'이 차트의 수와 같다. 라벨을 날짜로 읽을 수 없으면 null.
// 0곡인 버킷도 null 이다(시대·요일·타임의 0곡인 행처럼 열어 볼 선곡이 없다): envelope 에 values(라벨과
// 같은 순서의 선곡 수)가 있으면 그 수가 0보다 크지 않은 버킷. values 가 없으면 수를 보지 않는다.
// 다만 줄지 않은 학기 버킷이 학기 목록(semesters)에 있으면 그 학기(semester_id)로 열어, 선곡 기록의
// 기간이 '2025-2학기'로 보인다. 백엔드의 학기 범위가 버킷의 날짜와 같으므로 수는 그대로다.
/**
 * @param {HistoryFilter} filter
 * @param {{ filters?: { bucket?: string, start?: string | null, end?: string | null },
 *   labels: string[], values?: number[] } | null | undefined} envelope 버킷 라벨, 그 선곡 수(있으면)와
 *   filters(bucket 포함)를 담은 응답
 * @param {{ id: number, year: number, semester_num: number }[] | null} [semesters] /api/semester
 * @returns {(string | null)[]}
 */
export function bucketHistoryLinks(filter, envelope, semesters = []) {
	if (!envelope) return [];
	const bucket = envelope.filters?.bucket ?? '';
	const values = Array.isArray(envelope.values) ? envelope.values : null;
	return envelope.labels.map((label, i) => {
		if (values && !(values[i] > 0)) return null;
		const full = bucketRange(bucket, label);
		const range = clipRange(full, envelope.filters);
		if (!range) return null;
		const whole = bucket === 'semester' && range.start === full?.start && range.end === full?.end;
		const semesterId = whole ? semesterIdOf(label, semesters) : null;
		return historyHref(
			semesterId
				? { ...filter, period: semesterId, start: '', end: '' }
				: { ...filter, period: CUSTOM, ...range }
		);
	});
}

// drill-down 패널의 곡 하나 → 선곡 기록의 id 필터: 그 패널의 대상과 그 곡. 곡의 작곡가는
// 하나뿐이므로 작곡가 패널에서는 곡만 둔다(작곡가 페이지의 곡 링크와 같다).
/**
 * @param {{ param: string, id: number | string }} drill
 * @param {number | string} musicId
 * @returns {HistoryTarget[]}
 */
export function drillWorkTargets(drill, musicId) {
	const work = { param: 'music_id', id: String(musicId) };
	return drill.param === 'composer_id'
		? [work]
		: [{ param: drill.param, id: String(drill.id) }, work];
}

// 필터 → 같은 기간·지기·시대·신청곡·요일·타임의 통계 보기 경로(검색어, id 필터, 음반과 순서는 통계에 없다).
// 시대·신청곡·요일·타임은 통계와 같은 키(statQuery.js)로 쓰고, 틀린 값은 쓰지 않는다.
/** @param {HistoryFilter} filter */
export function statHref(filter) {
	const params = new URLSearchParams();
	writeStatPeriod(params, filter.period, filter);
	if (filter.userId) {
		params.set('scope', 'individual');
		params.set('user_id', String(filter.userId));
		if (filter.includeMentees) params.set('include_mentees', 'true');
	}
	writeStatEra(params, filter.era ?? '');
	writeStatRequested(params, filter.requested ?? '');
	writeStatWeekday(params, filter.weekday ?? '');
	writeStatSlot(params, filter.slot ?? '');
	const search = params.toString();
	return `/stat${search ? `?${search}` : ''}`;
}

// plays/ 에 보낼 쿼리. 이번 학기는 그 날짜 범위(current)로 보낸다. offset 부터 limit 개. 검색어가 있으면
// loose=true 도 보내, 띄어쓰기·점·줄표·대소문자만 다른 표기('JS Bach' → J.S. Bach, J. S. Bach)까지 찾는다.
// 목록·더 보기·CSV·곁의 수(클럽 몫·견습 포함·전체 기간)가 모두 이것을 거쳐 같은 선곡을 센다(음반 번호 cd_id,
// 요일 weekday·타임 slot 도).
// URL에는 쓰지 않는다.
// 오래된 순이면 order=oldest 도 보내, 목록·더 보기·모두 보기·CSV 가 같은 순서로 이어진다.
/**
 * @param {HistoryFilter} filter
 * @param {{ start: string, end: string }} current
 * @param {number} [offset]
 * @param {number} [limit]
 */
export function playsParams(filter, current, offset = 0, limit = PAGE_SIZE) {
	const params = new URLSearchParams();
	const range = filter.period === CURRENT ? current : filter.period === CUSTOM ? filter : null;
	if (range) {
		if (range.start) params.set('start', range.start);
		if (range.end) params.set('end', range.end);
	} else if (filter.period !== ALL) params.set('semester_id', filter.period);
	if (filter.q.trim()) {
		params.set('q', filter.q.trim());
		params.set('loose', 'true');
	}
	if (filter.userId) {
		params.set('user_id', String(filter.userId));
		if (filter.includeMentees) params.set('include_mentees', 'true');
	}
	if (filter.requested) params.set('requested', filter.requested);
	if (filter.era) params.set('era', filter.era);
	writeTargets(params, filter.targets);
	writeCd(params, filter.cd);
	writeSchedule(params, filter);
	if (filter.order === ORDER_OLDEST) params.set('order', ORDER_OLDEST);
	params.set('limit', String(limit));
	if (offset > 0) params.set('offset', String(offset));
	return params;
}

// 지기를 고른 목록과 같은 조건(기간·검색·신청곡·시대·id 필터)에서 클럽 전체가 튼 선곡 수를 묻는 쿼리.
// 수(count)만 쓰므로 한 행(limit=1)만 받는다. 지기를 고르지 않았으면(전체 지기) null 이다. 셋 다 순서(order)는
// 보내지 않는다: 수는 순서와 상관이 없고, 그래서 순서만 바꾸면 기억한 수(answerCache)를 그대로 쓴다.
/**
 * @param {HistoryFilter} filter
 * @param {{ start: string, end: string }} current
 */
export function clubPlaysParams(filter, current) {
	if (!filter.userId) return null;
	return playsParams({ ...filter, userId: null, includeMentees: false, order: '' }, current, 0, 1);
}

// 지기를 고른 목록과 같은 조건(기간·검색·신청곡·시대·id 필터)에서 그 지기가 견습으로 들어간 타임까지 센 선곡 수를
// 묻는 쿼리(견습 포함을 켠 목록과 같다). 수만 쓰므로 한 행(limit=1)만 받는다. 전체 지기이거나 견습 포함이
// 이미 켜져 있으면 null 이다.
/**
 * @param {HistoryFilter} filter
 * @param {{ start: string, end: string }} current
 */
export function menteePlaysParams(filter, current) {
	if (!filter.userId || filter.includeMentees) return null;
	return playsParams({ ...filter, includeMentees: true, order: '' }, current, 0, 1);
}

// 빈 목록과 같은 조건(검색·지기·견습 포함·신청곡·시대·id 필터)에서 기간만 전체 기간으로 바꾼 선곡 수를 묻는 쿼리.
// 수만 쓰므로 한 행(limit=1)만 받는다. 이미 전체 기간이면 null 이다.
/**
 * @param {HistoryFilter} filter
 * @param {{ start: string, end: string }} current
 */
export function wholePeriodPlaysParams(filter, current) {
	if (filter.period === ALL) return null;
	return playsParams({ ...filter, period: ALL, order: '' }, current, 0, 1);
}

// 빈 목록과 같은 조건(기간·검색·지기·견습 포함·신청곡·id 필터·음반)에서 시대만 모든 시대로 바꾼 선곡 수를 묻는
// 쿼리. 수만 쓰므로 한 행(limit=1)만 받는다. 시대를 고르지 않았으면 null 이다.
/**
 * @param {HistoryFilter} filter
 * @param {{ start: string, end: string }} current
 */
export function eraWidePlaysParams(filter, current) {
	if (!filter.era) return null;
	return playsParams({ ...filter, era: '', order: '' }, current, 0, 1);
}

// 빈 목록과 같은 조건(기간·검색·지기·견습 포함·신청곡·시대·id 필터·음반)에서 요일·타임 필터만 푼 선곡 수를 묻는
// 쿼리. 수만 쓰므로 한 행(limit=1)만 받는다. 요일도 타임도 없으면(틀린 값은 없는 것) null 이다.
/**
 * @param {HistoryFilter} filter
 * @param {{ start: string, end: string }} current
 */
export function scheduleWidePlaysParams(filter, current) {
	if (!readWeekday(filter.weekday) && !readSlot(filter.slot)) return null;
	return playsParams({ ...filter, weekday: '', slot: '', order: '' }, current, 0, 1);
}

// 빈 목록의 '모든 요일'·'모든 타임'·'모든 요일·타임'에 들어갈 말: 건 필터에 따라 '요일'·'타임'·'요일·타임',
// 둘 다 없으면(틀린 값은 없는 것) ''.
/** @param {{ weekday?: unknown, slot?: unknown }} filter */
export function scheduleWideLabel({ weekday, slot }) {
	return [readWeekday(weekday) ? '요일' : '', readSlot(slot) ? '타임' : '']
		.filter(Boolean)
		.join('·');
}

// 빈 목록과 같은 조건(기간·검색·지기·견습 포함·시대·id 필터·음반)에서 신청곡 필터만 푼(신청곡 포함) 선곡 수를
// 묻는 쿼리. 수만 쓰므로 한 행(limit=1)만 받는다. 신청곡 필터가 없으면 null 이다.
/**
 * @param {HistoryFilter} filter
 * @param {{ start: string, end: string }} current
 */
export function requestedWidePlaysParams(filter, current) {
	if (!filter.requested) return null;
	return playsParams({ ...filter, requested: '', order: '' }, current, 0, 1);
}

// 빈 목록의 검색어를 음반 번호로 읽은 선곡 수를 묻는 쿼리: 같은 조건(기간·지기·견습 포함·신청곡·시대·id 필터)에서
// 검색어 대신 cd_id(음반 번호, 백엔드가 대소문자·앞뒤 공백을 가리지 않고 통째로 맞춘다)로 거른다. 수만 쓰므로
// 한 행(limit=1)만 받는다. 검색어가 비었거나 음반 번호로 못 읽거나(20자 넘음) 음반 필터가 이미 있으면 null 이다.
/**
 * @param {HistoryFilter} filter
 * @param {{ start: string, end: string }} current
 */
export function cdSearchPlaysParams(filter, current) {
	const cd = readCd(filter.q);
	if (!cd || filter.cd) return null;
	return playsParams({ ...filter, q: '', cd, order: '' }, current, 0, 1);
}

// id 필터의 이름을 찾는 요청: 그 대상으로 거른 전체 기간의 순위(stats/<card>). 이름은 URL에
// 두지 않는다(이름은 겹칠 수 있고, 링크가 틀린 이름을 보이면 안 된다). 필터가 없으면 null.
/** @param {HistoryTarget | null | undefined} target */
export function targetLookup(target) {
	const entry = targetCard(target);
	if (!entry || !target) return null;
	const params = new URLSearchParams({ [target.param]: target.id, limit: String(LOOKUP_LIMIT) });
	return { endpoint: entry[0], params };
}

// 그 순위에서 대상의 이름. 없으면 null.
/**
 * @param {{ items?: { id: number | null, name: string }[] } | null | undefined} envelope
 * @param {HistoryTarget} target
 */
export function targetName(envelope, target) {
	const item = envelope?.items?.find((i) => i.id != null && String(i.id) === target.id);
	return item ? item.name : null;
}

// 필터 표시: '작곡가: 이름', 이름을 모르면 '작곡가 #12'.
/**
 * @param {HistoryTarget} target
 * @param {string | null} name
 */
export function targetText(target, name) {
	const noun = targetCard(target)?.[1].noun ?? '';
	return name ? `${noun}: ${name}` : `${noun} #${target.id}`;
}

// CSV 파일 이름에 넣을 기간·지기 밖의 조건: id 필터마다 그 이름(모르면 '작곡가 #12'), 음반 번호(고른 때만,
// '음반 DG-4471'), 요일·타임(고른 때만, '월요일'·'3타임'), 시대(고른 때만,
// '바로크'·'시대 미상'), 신청곡, 검색어('검색 베토벤'). 긴 이름과 검색어는 앞의 FILE_TEXT_LENGTH 자에 '…' 를 붙인다.
const FILE_TEXT_LENGTH = 40;
/** @type {Record<string, string>} */
const REQUESTED_FILE_TEXT = { true: '신청곡만', false: '신청곡 제외' };
/** @param {string} text */
function clipFileText(text) {
	const chars = Array.from(text);
	return chars.length > FILE_TEXT_LENGTH ? `${chars.slice(0, FILE_TEXT_LENGTH).join('')}…` : text;
}
/**
 * @param {HistoryFilter} filter
 * @param {Record<string, string | null>} [names] 필터(param)마다 찾은 이름
 * @returns {string[]}
 */
export function historyFileTags(filter, names = {}) {
	return [
		...(filter.targets ?? []).map((target) =>
			clipFileText(names[target.param] || targetText(target, null))
		),
		...(filter.cd ? [`음반 ${clipFileText(filter.cd)}`] : []),
		...[weekdayText(filter.weekday), slotText(filter.slot)].filter(Boolean),
		...(filter.era ? [eraText(filter.era)] : []),
		REQUESTED_FILE_TEXT[filter.requested] ?? '',
		filter.q ? `검색 ${clipFileText(filter.q)}` : ''
	];
}

// 머리말의 기간 문구(text)와 직접 지정을 고를 때 입력란에 채울 범위(shown). 학기는 학기 목록의
// 연도·학기로 정한 날짜(백엔드가 semester_id 에 적용하는 규칙과 같다)를 보인다. 그 학기가 목록에
// 없으면(목록을 못 받았으면) 문구가 비고 범위는 이번 학기다.
/**
 * @param {Pick<HistoryFilter, 'period' | 'start' | 'end'>} filter
 * @param {{ start: string, end: string }} current
 * @param {{ id: number, year: number, semester_num: number }[] | null} [semesters] /api/semester
 */
export function historyPeriod(filter, current, semesters = null) {
	const { period } = filter;
	if (period === CURRENT) return { text: periodRangeText(current), shown: current };
	if (period === ALL) return { text: '전체 기간', shown: current };
	if (period === CUSTOM) {
		const custom = { start: filter.start, end: filter.end };
		return { text: periodRangeText(custom), shown: custom };
	}
	const range = semesterRangeOf(period, semesters);
	return range ? { text: periodRangeText(range), shown: range } : { text: '', shown: current };
}

// 이미 받은 행 뒤에 다음 쪽을 붙인다. 그 사이에 새 선곡이 들어와 쪽이 밀리면 같은 선곡이 다시
// 오므로 id 로 한 번만 남긴다.
/**
 * @template {{ id: number }} T
 * @param {T[]} rows
 * @param {T[]} page
 */
export function appendPage(rows, page) {
	const seen = new Set(rows.map((row) => row.id));
	return [...rows, ...page.filter((row) => !seen.has(row.id))];
}

// 인쇄본에 불러온 행만 실릴 때 개수 줄 아래에 붙이는 말. 다 불러왔거나 개수를 모르면(null) ''.
// 모두 보기가 있는 목록(showAllLimit 곡 이하)은 그것을, 더 긴 목록은 CSV 저장을 권한다.
/**
 * @param {number} loaded 불러온 행 수
 * @param {number | null} count 조건에 맞는 선곡 수
 * @param {number} [showAllLimit]
 */
export function partialPrintText(loaded, count, showAllLimit = SHOW_ALL_LIMIT) {
	if (typeof count !== 'number' || !(loaded < count)) return '';
	const head = `이 인쇄본에는 불러온 ${loaded.toLocaleString('ko-KR')}곡만 있습니다(총 ${count.toLocaleString('ko-KR')}곡 중).`;
	return count <= showAllLimit
		? `${head} 화면에서 모두 보기를 누른 뒤 인쇄하면 모두 실립니다.`
		: `${head} 모든 선곡은 CSV 저장으로 받을 수 있습니다.`;
}

// 빈 목록의 말과, '전체 지기에서 찾기'(지기만 풀기)를 보일지. 지기를 골랐고 같은 조건의 클럽 수가
// 0 이 아니면 보인다: 수를 알면 말에 넣고, 모르면(불러오는 중·실패) 수 없이 보인다. 클럽도 0 이거나
// 시작하지 않은 학기면 오늘의 말 그대로이고 보이지 않는다.
// '전체 기간에서 찾기'(widenPeriod)는 전체 기간이 아니고 같은 조건에서 기간만 전체 기간으로 바꾼 선곡 수
// (wholeCount)가 0 이 아니면 보인다. 그 수가 0 보다 크면 '· 전체 기간 12곡'을 견습의 수 뒤, 클럽의 수 앞에
// (버튼과 같은 차례로) 넣고, 시작하지 않은 학기면 '아직 시작하지 않은 학기입니다' 뒤에 넣는다. 모르면(불러오는
// 중·실패) 수 없이 보인다.
// 신청곡만(requested 'true')이면 말의 '선곡'이 '신청곡'이 된다(클럽 수도 신청곡 수다). 신청곡 필터가
// 있으면('true'·'false') '신청곡 포함해 찾기'(widenRequested)를 보인다. 시작하지 않은 학기면 보이지 않는다.
// 견습 포함이 꺼져 있고 같은 조건에서 이 지기가 견습으로 들어간 타임까지 센 선곡 수(menteeCount)가 0 보다 크면
// '· 견습으로 591곡'을 클럽의 수 앞에 넣고 '견습 포함해 찾기'(widenMentees)를 보인다(클럽 수를 몰라도 '이 지기의'
// 말이다). 그 수가 0 이거나 모르면(불러오는 중·실패) 오늘의 말과 같다. 신청곡만이면 그 수도 견습 신청곡 수다.
// 신청곡 필터가 있으면 같은 조건에서 신청곡 필터만 푼 선곡 수(requestedWideCount)가 0 이면 '신청곡 포함해
// 찾기'를 감추고, 0 보다 크면 '· 신청곡 포함 3곡'을 전체 기간의 수 뒤에 넣는다. 시대(era)를 넘기면
// '모든 시대에서 찾기'(widenEra)도 돌려준다: 시대를 골랐고 시작하지 않은 학기가 아니면 보이고, 같은 조건에서
// 시대만 모든 시대로 바꾼 선곡 수(eraWideCount)가 0 이면 감추며, 0 보다 크면 '· 모든 시대 12곡'을 신청곡
// 포함의 수 뒤, 클럽의 수 앞에 넣는다(버튼은 오늘의 차례 그대로다). 둘 다 모르면(불러오는 중·실패) 수 없이
// 버튼을 보인다. 시작하지 않은 학기는 두 수를 쓰지 않는다. era 를 넘기지 않으면 widenEra 는 없다.
// 검색어를 음반 번호로 읽은 선곡 수(cdSearch: { cd, count })를 넘기면 '음반 번호로 찾기'(searchCd)도 돌려준다:
// 그 수가 0 보다 크고 시작하지 않은 학기가 아니면 보이고, 첫 문장 바로 뒤(견습으로·전체 기간 등의 앞)에
// '· 음반 번호 DG-4471 3곡'을 넣는다. 0 이거나 모르면 감추고 말도 오늘과 같다. 넘기지 않으면 searchCd 는 없다.
// 요일·타임 필터를 푼 수(scheduleWide: { label, count }, label 은 scheduleWideLabel)를 넘기면 '모든 요일에서 찾기'
// (widenSchedule)도 돌려준다: label 이 있고 시작하지 않은 학기가 아니면 보이고, 그 수가 0 이면 감추며, 0 보다 크면
// '· 모든 요일 12곡'을 모든 시대의 수 뒤, 클럽의 수 앞에 넣는다. 모르면 수 없이 버튼을 보인다. 넘기지 않으면
// widenSchedule 은 없다.
// 고른 요일·타임·시대의 이름(narrowed, 통계처럼 요일·타임·시대 차례로 띄어 쓴 것)을 넘기면 지기의 말에 넣는다:
// '이 기간에는 이 지기의 2타임 낭만 선곡이 없습니다'. 지기가 없는 말('조건에 맞는')과 시작하지 않은 학기의 말은
// 그대로다. 비었으면 오늘의 말과 같다.
// 견습 포함이 켜져 있으면 지기의 말이 견습으로 들어간 타임도 센 것을 말한다(통계의 emptyPeriodText 와 같다):
// '이 기간에는 이 지기가 지기·견습으로 튼 2타임 낭만 선곡이 없습니다'. 뒤의 수와 단추는 그대로다.
/**
 * @param {{ period: string, userId: number | string | null, upcoming?: string | boolean,
 *   requested?: string, includeMentees?: boolean, era?: string, narrowed?: string }} filter
 * @param {number | null | undefined} clubCount 같은 조건(지기·견습 없이)의 클럽 선곡 수
 * @param {number | null | undefined} [menteeCount] 같은 조건에서 이 지기의 견습 포함 선곡 수
 * @param {number | null | undefined} [wholeCount] 같은 조건에서 기간만 전체 기간으로 바꾼 선곡 수
 * @param {number | null | undefined} [eraWideCount] 같은 조건에서 시대만 모든 시대로 바꾼 선곡 수
 * @param {number | null | undefined} [requestedWideCount] 같은 조건에서 신청곡 필터만 푼 선곡 수
 * @param {{ cd: string, count: number | null | undefined }} [cdSearch] 검색어를 음반 번호로 읽은 선곡 수
 * @param {{ label: string, count: number | null | undefined }} [scheduleWide] 요일·타임 필터만 푼 선곡 수
 * @returns {{ text: string, widenMember: boolean, widenRequested: boolean, widenMentees: boolean,
 *   widenPeriod: boolean, widenEra?: boolean, searchCd?: boolean, widenSchedule?: boolean }}
 */
export function emptyListText(
	{ period, userId, upcoming, requested = '', includeMentees = false, era, narrowed = '' },
	clubCount,
	menteeCount,
	wholeCount,
	eraWideCount,
	requestedWideCount,
	cdSearch,
	scheduleWide
) {
	const wholePeriod = period === ALL;
	const widenPeriod = !wholePeriod && wholeCount !== 0;
	const whole =
		widenPeriod && typeof wholeCount === 'number' && wholeCount > 0
			? ` · 전체 기간 ${wholeCount.toLocaleString('ko-KR')}곡`
			: '';
	const eraFlag = era === undefined ? {} : { widenEra: false };
	const cdFlag = cdSearch === undefined ? {} : { searchCd: false };
	const scheduleFlag = scheduleWide === undefined ? {} : { widenSchedule: false };
	if (upcoming && !wholePeriod)
		return {
			text: whole ? `아직 시작하지 않은 학기입니다${whole}` : '아직 시작하지 않은 학기입니다.',
			widenMember: false,
			widenRequested: false,
			widenMentees: false,
			widenPeriod,
			...eraFlag,
			...cdFlag,
			...scheduleFlag
		};
	const where = wholePeriod ? '' : '이 기간에는 ';
	const noun = requested === 'true' ? '신청곡' : '선곡';
	const widenMember = !!userId && clubCount !== 0;
	const widenRequested =
		(requested === 'true' || requested === 'false') && requestedWideCount !== 0;
	const widenMentees =
		!!userId && !includeMentees && typeof menteeCount === 'number' && menteeCount > 0;
	const widenEra = !!era && eraWideCount !== 0;
	const scheduleCount = scheduleWide?.count;
	const widenSchedule = !!scheduleWide?.label && scheduleCount !== 0;
	const cdCount = cdSearch?.count;
	const byCd =
		cdSearch?.cd && typeof cdCount === 'number' && cdCount > 0
			? ` · 음반 번호 ${cdSearch.cd} ${cdCount.toLocaleString('ko-KR')}곡`
			: '';
	const searchCd = byCd !== '';
	const who = includeMentees ? '이 지기가 지기·견습으로 튼 ' : '이 지기의 ';
	const mine = `${where}${who}${narrowed ? `${narrowed} ` : ''}${noun}이 없습니다${byCd}`;
	const mentees = widenMentees ? ` · 견습으로 ${menteeCount.toLocaleString('ko-KR')}곡` : '';
	const wider =
		(widenRequested && typeof requestedWideCount === 'number' && requestedWideCount > 0
			? ` · 신청곡 포함 ${requestedWideCount.toLocaleString('ko-KR')}곡`
			: '') +
		(widenEra && typeof eraWideCount === 'number' && eraWideCount > 0
			? ` · 모든 시대 ${eraWideCount.toLocaleString('ko-KR')}곡`
			: '') +
		(widenSchedule && typeof scheduleCount === 'number' && scheduleCount > 0
			? ` · 모든 ${scheduleWide.label} ${scheduleCount.toLocaleString('ko-KR')}곡`
			: '');
	const flags = {
		widenMember,
		widenRequested,
		widenMentees,
		widenPeriod,
		...(era === undefined ? {} : { widenEra }),
		...(cdSearch === undefined ? {} : { searchCd }),
		...(scheduleWide === undefined ? {} : { widenSchedule })
	};
	if (widenMember && typeof clubCount === 'number')
		return {
			text: `${mine}${mentees}${whole}${wider} · 클럽 전체 ${clubCount.toLocaleString('ko-KR')}곡`,
			...flags
		};
	if (widenMentees) return { text: `${mine}${mentees}${whole}${wider}`, ...flags };
	return { text: `${where}조건에 맞는 ${noun}이 없습니다${byCd}${whole}${wider}`, ...flags };
}

// 조건에 맞는 선곡을 모두 받는다(CSV 저장). fetchPage(offset) 은 plays/ 의 한 쪽
// ({ count, results })을 돌려준다. count 만큼 받았거나 빈 쪽이 오면 멈춘다. 쪽이 밀려 같은 선곡이
// 다시 오면 한 번만 남긴다(appendPage). onProgress(받은 수, count)로 진행을 알린다.
/**
 * @template {{ id: number }} T
 * @param {(offset: number) => Promise<{ count: number, results: T[] }>} fetchPage
 * @param {(done: number, count: number) => void} [onProgress]
 * @returns {Promise<T[]>}
 */
export async function fetchAllPlays(fetchPage, onProgress = () => {}) {
	/** @type {T[]} */
	let rows = [];
	let offset = 0;
	for (;;) {
		const page = await fetchPage(offset);
		rows = appendPage(rows, page.results);
		offset += page.results.length;
		onProgress(rows.length, page.count);
		if (page.results.length === 0 || offset >= page.count) return rows;
	}
}

/** @typedef {{ id: number, time_id: number, date: string, time: number, is_requested: boolean,
 *   composer_id?: number | null, composer_name?: string, music_id?: number | null,
 *   music_title?: string, music_semi_title?: string, source?: string, cd_id?: string | null,
 *   conductor_name?: string, orchestra_name?: string, player_names?: string[],
 *   conductor_id?: number | null, orchestra_id?: number | null, player_ids?: number[],
 *   jigi_names?: string[], mentee_names?: string[], jigi_ids?: number[],
 *   mentee_ids?: number[] }} Play */

// 'YYYY-MM-DD' 날짜의 요일 글자('수'). 시간대 없이 그 달력의 날로 읽는다(UTC). 형식이 다르거나 없는 날
// ('2024-02-30')이면 ''. 백엔드의 요일별 선곡(stats/weekdays)도 같은 날짜로 센다.
/** @param {string | null | undefined} date */
export function weekdayOfDate(date) {
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date ?? ''));
	if (!m) return '';
	const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
	const day = new Date(Date.UTC(y, mo - 1, d));
	// '2024-02-30' 은 3월 1일로, '0024-…' 는 1924년으로 넘어간다: 그런 날은 요일을 쓰지 않는다.
	const same = day.getUTCFullYear() === y && day.getUTCMonth() === mo - 1 && day.getUTCDate() === d;
	if (!same) return '';
	return WEEKDAY_NAMES[(day.getUTCDay() + 6) % 7];
}

// '2024-03-06(수) 2타임'. 요일을 모르는 날짜는 '2024-03-06 2타임'.
/** @param {Play} play */
export function sessionText(play) {
	const weekday = weekdayOfDate(play.date);
	return `${play.date}${weekday ? `(${weekday})` : ''} ${play.time}타임`;
}

// '작곡가 - 곡'. 곡이 지워진 선곡은 composer_name·music_title 이 없다.
/** @param {Play} play */
export function workText(play) {
	const parts = [play.composer_name, play.music_title].filter(Boolean);
	return parts.length ? parts.join(' - ') : '곡 정보 없음';
}

// workText 의 두 부분. 작곡가 id 가 있으면 표가 작곡가 이름을 그 작곡가 페이지로 잇는다.
/** @param {Play} play */
export function workParts(play) {
	const composer = play.composer_name || '';
	const id = play.composer_id;
	const composerId =
		composer && typeof id === 'number' && Number.isSafeInteger(id) && id > 0 ? id : null;
	return { composer, composerId, title: play.music_title || '' };
}

// 선곡의 곡 → 목록과 같은 기간·지기·순서에서 그 곡의 선곡 기록. view 는 목록의 { period, start, end, userId,
// includeMentees, order, targets }. 곡 id·제목이 없거나 목록이 이미 그 곡이면 null(링크하지 않는다).
/**
 * @param {Play} play
 * @param {{ period: string, start: string, end: string, userId: string | null,
 *   includeMentees: boolean, order?: string, targets?: HistoryTarget[] }} view
 */
export function playWorkHref(play, view) {
	if (!play.music_title) return null;
	return narrowedHref('music_id', play.music_id, view);
}

/** @param {unknown} id */
const isRowId = (id) => typeof id === 'number' && Number.isSafeInteger(id) && id > 0;

// 표의 한 이름 → 목록과 같은 기간·지기·견습 포함·순서에서 그 대상(id 필터 하나)만 고른 선곡 기록. 검색어·신청곡·
// 시대·음반·요일·타임과 다른 id 필터는 버린다. id 가 양의 정수가 아니거나 목록이 이미 그 대상이면 null(링크하지 않는다).
/**
 * @param {string} param
 * @param {unknown} id
 * @param {{ period: string, start: string, end: string, userId: string | null,
 *   includeMentees: boolean, order?: string, targets?: HistoryTarget[] }} view
 */
function narrowedHref(param, id, view) {
	if (!isRowId(id)) return null;
	const target = { param, id: String(id) };
	if ((view.targets ?? []).some((t) => t.param === target.param && t.id === target.id)) return null;
	const { period, start, end, userId, includeMentees, order } = view;
	return historyHref({
		period,
		start,
		end,
		q: '',
		userId,
		includeMentees,
		requested: '',
		order,
		targets: [target]
	});
}

// 선곡의 연주자('악기: 이름'), 오케스트라, 지휘자, 하나씩 performersText 의 순서로: 앞말(lead, '피아노: '·'지휘: '
// 또는 ''), 이름, 그 대상의 id 필터(param)와 행의 id, 대상을 부르는 말(noun). 빈 이름은 건너뛴다.
// player_ids 가 player_names 와 길이가 다르면 이름과 id 를 짝짓지 않는다(연주자 id 없음).
/**
 * @param {Play} play
 * @returns {{ lead: string, name: string, param: string, id: unknown, noun: string }[]}
 */
function performerParts(play) {
	const names = play.player_names ?? [];
	const ids =
		Array.isArray(play.player_ids) && play.player_ids.length === names.length
			? play.player_ids
			: [];
	const parts = names.flatMap((text, i) => {
		if (!text) return [];
		const at = text.indexOf(': ');
		const lead = at < 0 ? '' : text.slice(0, at + 2);
		const name = at < 0 ? text : text.slice(at + 2);
		return [{ lead, name, param: 'player_id', id: ids[i], noun: '연주자' }];
	});
	if (play.orchestra_name) {
		parts.push({
			lead: '',
			name: play.orchestra_name,
			param: 'orchestra_id',
			id: play.orchestra_id,
			noun: '오케스트라'
		});
	}
	if (play.conductor_name) {
		parts.push({
			lead: '지휘: ',
			name: play.conductor_name,
			param: 'conductor_id',
			id: play.conductor_id,
			noun: '지휘자'
		});
	}
	return parts;
}

// 표의 연주 칸: 연주자·오케스트라·지휘자마다 앞말(lead), 이름, 그 대상만 고른 선곡 기록(href, 곡 제목 링크처럼
// 목록의 기간·지기·견습 포함·순서만 둔다), 대상을 부르는 말(noun). 표는 이름만 링크한다. 행에 그 id 가 없으면(이전
// 백엔드의 답, null, player_ids 가 player_names 와 길이가 다름) 또는 목록이 이미 그 대상이면 href 는 null 이다.
/**
 * @param {Play} play
 * @param {{ period: string, start: string, end: string, userId: string | null,
 *   includeMentees: boolean, order?: string, targets?: HistoryTarget[] }} view
 * @returns {{ lead: string, name: string, href: string | null, noun: string }[]}
 */
export function performerEntries(play, view) {
	return performerParts(play).map(({ lead, name, param, id, noun }) => ({
		lead,
		name,
		href: narrowedHref(param, id, view),
		noun
	}));
}

// 연주자('악기: 이름'), 오케스트라, '지휘: 이름'. 없으면 ''.
/** @param {Play} play */
export function performersText(play) {
	return performerParts(play)
		.map((part) => part.lead + part.name)
		.join(' · ');
}

// 그 선곡의 음반 번호(cd_id)와 음원 종류(source), 앞뒤 공백을 뺀 것. 없거나 비었으면 ''.
/** @param {Play} play */
export function recordingParts(play) {
	const trim = (/** @type {unknown} */ value) => (typeof value === 'string' ? value.trim() : '');
	return { number: trim(play.cd_id), source: trim(play.source) };
}

// 선곡의 음반 번호 → 목록과 같은 기간·지기·견습 포함·순서에서 그 음반(?cd_id=)으로 튼 선곡 기록. 곡 제목·연주자
// 링크처럼 검색어·신청곡·시대·요일·타임·id 필터는 버린다. 음반 번호가 없거나(너무 길어 백엔드가 받지 않는 것도) 목록이 이미
// 그 음반이면(대소문자·앞뒤 공백 무시) null(링크하지 않는다).
/**
 * @param {Play} play
 * @param {{ period: string, start: string, end: string, userId: string | null,
 *   includeMentees: boolean, order?: string, cd?: string }} view
 */
export function recordingHref(play, view) {
	const cd = readCd(recordingParts(play).number);
	if (!cd || cd.toLowerCase() === readCd(view.cd).toLowerCase()) return null;
	const { period, start, end, userId, includeMentees, order } = view;
	return historyHref({
		period,
		start,
		end,
		q: '',
		userId,
		includeMentees,
		requested: '',
		order,
		targets: [],
		cd
	});
}

// 그 타임의 지기와 견습 지기, 한 사람에 하나씩: 이름, 견습인지, 보일 글자('이름' 또는 '이름(견습)'), 그 사람의
// id(jigi_ids·mentee_ids 의 같은 자리). id 목록이 없거나 이름 목록과 길이가 다르면(이전 백엔드) 짝짓지 않고 null.
/**
 * @param {Play} play
 * @returns {{ name: string, mentee: boolean, text: string, id: unknown }[]}
 */
export function jigiEntries(play) {
	/** @param {string[] | undefined} names @param {unknown} ids @param {boolean} mentee */
	const entries = (names, ids, mentee) => {
		const list = names ?? [];
		const paired = Array.isArray(ids) && ids.length === list.length;
		return list.map((name, i) => ({
			name,
			mentee,
			text: mentee ? `${name}(견습)` : name,
			id: paired ? ids[i] : null
		}));
	};
	return [
		...entries(play.jigi_names, play.jigi_ids, false),
		...entries(play.mentee_names, play.mentee_ids, true)
	];
}

// 그 타임의 지기와 견습 지기, 한 사람에 하나씩(견습은 '이름(견습)').
/** @param {Play} play */
export function jigiNames(play) {
	return jigiEntries(play).map((entry) => entry.text);
}

// 선곡의 지기 이름 하나 → 목록의 다른 조건(기간·검색어·신청곡·시대·순서·id 필터·음반·요일·타임)은 그대로 두고 그 지기만 고른
// 선곡 기록. 견습 이름(mentee)이면 견습 포함을 켜고, 지기 이름이면 끈다. 그 행이 준 id(jigiEntries 의 id,
// 양의 정수)가 있으면 그 사람이다: 동명이인도 저마다 링크되고, 지기 목록을 기다리지 않는다. id 가 없으면(이전
// 백엔드) 지기 목록(users, /api/user/ 의 { id, name })에서 이름이 같은 사람을 찾는다. 목록이 없거나, 그 이름이
// 없거나 둘 이상이면(동명이인) 짐작하지 않고 null. 목록이 이미 그 지기(견습 이름이면 견습 포함까지)여도 null.
/**
 * @param {string} name
 * @param {boolean} mentee
 * @param {{ id: number | string, name: string }[] | null | undefined} users
 * @param {HistoryFilter} view
 * @param {unknown} [id]
 */
export function jigiHistoryHref(name, mentee, users, view, id = null) {
	if (!name) return null;
	let userId = typeof id === 'number' || typeof id === 'string' ? readId(String(id)) : null;
	if (!userId) {
		if (!Array.isArray(users)) return null;
		const matches = users.filter((user) => user?.name === name);
		if (matches.length !== 1) return null;
		userId = readId(String(matches[0].id));
		if (!userId) return null;
	}
	if (String(view.userId ?? '') === userId && (!mentee || view.includeMentees)) return null;
	return historyHref({ ...view, userId, includeMentees: mentee });
}

// 그 타임의 지기와 견습 지기.
/** @param {Play} play */
export function jigiText(play) {
	return jigiNames(play).join(', ');
}

// 선곡 기록 CSV 의 열과 한 선곡의 행. 여러 연주자·지기는 한 칸에 ', ' 로 잇는다.
// 음원 종류·음반 번호·요일·첫 선곡은 나중에 더한 열이라, 이전 CSV 의 열 위치가 그대로이도록 맨 끝에 둔다.
// 첫 선곡은 클럽이 그 곡을 처음 튼 선곡(#452, playFirsts.js)이라 행만으로는 알 수 없어, 부르는 쪽이 정해 넘긴다.
export const PLAY_CSV_HEADERS = [
	'날짜',
	'타임',
	'작곡가',
	'곡',
	'세부 제목',
	'연주자',
	'오케스트라',
	'지휘자',
	'지기',
	'견습 지기',
	'신청곡',
	'음원 종류',
	'음반 번호',
	'요일',
	'첫 선곡'
];

// first 가 꼭 true 일 때만 'O': plays.map(playCsvRow) 처럼 부르면 map 이 넘기는 자리 번호가 들어온다.
/**
 * @param {Play} play
 * @param {unknown} [first] 클럽이 그 곡을 처음 튼 선곡인가
 */
export const playCsvRow = (play, first = false) => [
	play.date,
	play.time,
	play.composer_name,
	play.music_title,
	play.music_semi_title,
	(play.player_names ?? []).join(', '),
	play.orchestra_name,
	play.conductor_name,
	(play.jigi_names ?? []).join(', '),
	(play.mentee_names ?? []).join(', '),
	play.is_requested ? 'O' : '',
	recordingParts(play).source,
	recordingParts(play).number,
	weekdayOfDate(play.date),
	first === true ? 'O' : ''
];
