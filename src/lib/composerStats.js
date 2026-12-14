// 작곡가 페이지(/stat/composer/<id>): 경로의 id, 기간·지기와 URL, 머리말 문구, 학기 라벨, 곡 표, 링크.
// 기간은 통계와 같은 키(statPeriod.js)로 URL에 두지만, 기본값이 전체 기간이다: 전체 기간은
// 아무것도 남기지 않고, 이번 학기는 period=current 로 남긴다. 지기는 선곡 기록과 같은 키
// (user_id, include_mentees)로 두고, 기본값(전체 지기)은 남기지 않는다. 신청곡만·신청곡 제외는 통계와 같은 키
// (requested, statQuery.js)로 두고, 기본값(신청곡 포함)은 남기지 않는다. 요일 하나(weekday=0..6, 0 = 월 … 6 = 일)도
// 통계와 같은 키로 두고, 기본값(모든 요일)은 남기지 않는다. 타임 하나(slot=1..24, 3 은 3타임)도 통계와 같은 키로
// 두고, 기본값(모든 타임)은 남기지 않는다. 링크는 모두 그 기간·지기·신청곡·요일·타임을 연다(학기 결산도).
import { CURRENT, ALL, CUSTOM, isIsoDate, readStatPeriod, readStatRange } from './statPeriod.js';
import {
	historyHref,
	bucketHistoryLinks,
	statHref,
	readWeekday,
	weekdayText,
	readSlot,
	slotText
} from './playHistory.js';
import { DRILL_CARDS, previousWorkValue, WORKS_LIMIT } from './statDrill.js';
import { competitionRanks, formatCount, formatShare } from './statTable.js';
import { periodTitle } from './statTitle.js';
import { spansSemesters } from './statBucket.js';
import { firstsTable, reportHref } from './semesterReport.js';
import {
	statQueryHref,
	firstsByCountHref,
	writeStatRequested,
	writeStatWeekday,
	writeStatSlot
} from './statQuery.js';
import { tableCsv } from './csvTable.js';
import { scheduleHistoryLinks } from './statSchedule.js';
import { ERAS, catalogEraHref } from './composerCatalog.js';

const ID = /^[1-9]\d*$/;
const UNKNOWN_ERA = '미상';

// 경로의 id. 양의 정수가 아니면 null(요청하지 않고 '찾을 수 없음'을 보인다).
/** @param {string | null | undefined} raw */
export function readComposerId(raw) {
	return raw && ID.test(raw) && Number.isSafeInteger(Number(raw)) ? raw : null;
}

/**
 * @typedef {{ period: string, start?: string, end?: string, userId?: string | null,
 *   includeMentees?: boolean, requested?: string, weekday?: string, slot?: string }} ComposerPeriod
 */
/** @type {ComposerPeriod} */
const WHOLE = { period: ALL, start: '', end: '' };
const PERIOD_KEYS = ['semester_id', 'period', 'start', 'end'];
const MEMBER_KEYS = ['user_id', 'include_mentees'];

// URL의 기간. 학기, 직접 지정, period=current(이번 학기) 순으로 따르고, 없거나 형식이 틀리면 전체 기간.
/**
 * @param {URLSearchParams} params
 * @returns {{ period: string, start: string, end: string }}
 */
export function readComposerPeriod(params) {
	const period = readStatPeriod(params);
	if (period === CUSTOM) return { period, ...readStatRange(params) };
	// readStatPeriod 는 기간 키가 없으면 이번 학기로 읽는다. 여기서는 period=current 만 이번 학기다.
	const read = period === CURRENT && params.get('period') !== CURRENT ? ALL : period;
	return { period: read, start: '', end: '' };
}

// params 의 기간 키만 filter 에 맞춘다(다른 키는 그대로). 전체 기간은 아무것도 남기지 않는다.
/**
 * @param {URLSearchParams} params
 * @param {ComposerPeriod} [filter]
 */
export function writeComposerPeriod(params, { period, start = '', end = '' } = WHOLE) {
	for (const key of PERIOD_KEYS) params.delete(key);
	if (period === CURRENT) params.set('period', CURRENT);
	else if (period === CUSTOM) {
		if (start) params.set('start', start);
		if (end) params.set('end', end);
	} else if (period !== ALL) params.set('semester_id', String(period));
}

// URL의 지기. 없거나 형식이 틀리면 전체 지기(null). 견습 포함은 지기를 고른 때만 뜻이 있다(선곡 기록과 같다).
/**
 * @param {URLSearchParams} params
 * @returns {{ userId: string | null, includeMentees: boolean }}
 */
export function readComposerMember(params) {
	const userId = readComposerId(params.get('user_id'));
	return { userId, includeMentees: userId !== null && params.get('include_mentees') === 'true' };
}

// params 의 지기 키만 filter 에 맞춘다(다른 키는 그대로). 전체 지기는 아무것도 남기지 않는다.
/**
 * @param {URLSearchParams} params
 * @param {{ userId?: string | null, includeMentees?: boolean }} [filter]
 */
export function writeComposerMember(params, { userId = null, includeMentees = false } = {}) {
	for (const key of MEMBER_KEYS) params.delete(key);
	if (!userId) return;
	params.set('user_id', String(userId));
	if (includeMentees) params.set('include_mentees', 'true');
}

// 신청곡(requested)은 기간·지기 뒤에 쓴다. 'true'·'false' 가 아니면 쓰지 않는다(신청곡 포함).
// 요일(weekday)은 그 뒤에 쓴다(통계의 statHref 와 같은 순서). 한 자리 '0'–'6' 이 아니면 쓰지 않는다(모든 요일).
// 타임(slot)은 요일 뒤에 쓴다(statHref 와 같다). 1–24 의 정수가 아니면 쓰지 않는다(모든 타임).
/**
 * @param {number | string} id
 * @param {ComposerPeriod} [filter] 없으면 전체 기간·전체 지기·신청곡 포함·모든 요일·모든 타임
 */
export function composerHref(id, filter = WHOLE) {
	const params = new URLSearchParams();
	writeComposerPeriod(params, filter);
	writeComposerMember(params, filter);
	writeStatRequested(params, filter.requested ?? '');
	writeStatWeekday(params, filter.weekday ?? '');
	writeStatSlot(params, filter.slot ?? '');
	const search = params.toString();
	return `/stat/composer/${id}${search ? `?${search}` : ''}`;
}

// stats/ 요청의 기간 파라미터. 이번 학기는 그 날짜 범위(current)로 보낸다(통계와 같다).
/**
 * @param {ComposerPeriod} filter
 * @param {{ start: string, end: string }} current
 * @returns {Record<string, string>}
 */
export function composerPeriodParams({ period, start = '', end = '' }, current) {
	const range = period === CURRENT ? current : period === CUSTOM ? { start, end } : null;
	if (!range) return period === ALL ? {} : { semester_id: String(period) };
	/** @type {Record<string, string>} */
	const params = {};
	if (range.start) params.start = range.start;
	if (range.end) params.end = range.end;
	return params;
}

// stats/ 요청의 지기 파라미터(통계의 개인 보기와 같다). 전체 지기면 {}.
/**
 * @param {{ userId?: string | null, includeMentees?: boolean }} filter
 * @returns {Record<string, string>}
 */
export function composerMemberParams({ userId = null, includeMentees = false }) {
	if (!userId) return {};
	return includeMentees
		? { user_id: String(userId), include_mentees: 'true' }
		: { user_id: String(userId) };
}

// 보기가 이 작곡가의 전체 기록인가: 전체 기간(또는 날짜가 둘 다 빈 직접 지정)에 전체 지기, 신청곡 포함, 모든 요일,
// 모든 타임.
/** @param {ComposerPeriod} filter */
export function composerIsWholeRecord({
	period,
	start = '',
	end = '',
	userId = null,
	requested = '',
	weekday = '',
	slot = ''
}) {
	return (
		!userId &&
		!isRequestedFilter(requested) &&
		!readWeekday(weekday) &&
		!readSlot(slot) &&
		(period === ALL || (period === CUSTOM && !start && !end))
	);
}

// 신청곡만('true')·신청곡 제외('false')로 좁힌 보기인가. 그 밖의 값은 신청곡 포함이다(readStatRequested 와 같다).
/** @param {string | null | undefined} requested */
const isRequestedFilter = (requested) => requested === 'true' || requested === 'false';

// 기간에 이 작곡가의 선곡이 없을 때 카드 대신 보이는 말과, '전체 지기에서 보기'(지기만 풀기)를 보일지.
// 선곡 기록의 빈 목록(emptyListText)과 같다: 지기를 골랐고 같은 기간의 클럽 수가 0 이 아니면 보인다.
// 수를 알면 말에 넣고, 모르면(불러오는 중·실패) 수 없이 보인다. 클럽도 0 이면 오늘의 말 그대로이고 보이지 않는다.
// 견습 포함을 끄고 고른 지기가 같은 기간 견습으로 들어간 타임에서 이 작곡가를 튼 적이 있으면(menteeCount > 0)
// '· 견습으로 100곡'을 클럽 수 앞에 넣고 '견습 포함해 보기'(widenMentees)를 보인다(학기 결산의 reportEmptyText 와 같다).
// 그 수를 모르거나 0 이거나 견습 포함이 이미 켜져 있으면 그 수를 넣지 않고 보이지 않는다. 견습 포함이 켜져 있으면
// 말이 견습으로 들어간 타임도 센 것을 말한다(통계와 같다): '이 기간에는 이 지기가 지기·견습으로 토요일 3타임에
// 이 작곡가의 곡을 튼 적이 없습니다'.
// 기간이 전체 기간(또는 날짜가 둘 다 빈 직접 지정)이 아니면 '전체 기간에서 보기'(widenPeriod)를 보인다. 그 단추가
// 열 수(wholeCount: 같은 지기·견습 포함, 기간 없이)를 알면 '· 전체 기간 52곡'을 견습 수 뒤, 클럽 수 앞에 넣는다.
// 그 수가 0 이면 단추를 보이지 않고, 전체 지기면 '아직 이 작곡가의 곡을 튼 적이 없습니다.'라고 한다(개인은 오늘의 말).
// 수를 모르면(불러오는 중·실패) 오늘의 말과 단추 그대로다. 말은 클럽이나 전체 기간의 수로 끝나면 마침표가 없다.
// 아직 시작하지 않은 학기(upcoming, 전체 기간이 아닐 때)는 아직 아무것도 틀지 않았으므로 '아직 시작하지 않은
// 학기입니다'에 전체 기간의 수만 붙이고(위와 같은 규칙), 지기·견습 단추는 두지 않는다(선곡 기록의 emptyListText 와 같다).
// 신청곡만(requested 'true')이면 '곡'이 '신청곡'이고('이 기간에는 이 작곡가의 신청곡을 튼 적이 없습니다'), 신청곡
// 제외('false')면 '신청곡 말고는 이 작곡가의 곡을 튼 적이 없습니다'라고 한다. 둘 다 '아직'이라 하지 않는다(필터만이
// 보기를 비웠을 수 있다): 전체 기간이면 앞말이 없고, 아니면 '이 기간에는'이다. 그리고 '신청곡 포함해 보기'
// (widenRequested)를 다른 단추보다 먼저 보인다(통계와 같다). 그 단추가 열 수(requestedWideCount: 같은 기간·지기·
// 견습으로 신청곡 필터 없이)를 알면 '· 신청곡 포함 52곡'을 첫 말 바로 뒤, 견습 수 앞에 넣고, 0 이면 단추를 보이지
// 않는다(선곡 기록의 emptyListText 와 같다). 수를 모르면(불러오는 중·실패) 수 없이 단추만 보인다. 아직 시작하지 않은
// 학기면 그 수를 쓰지 않고 단추도 보이지 않는다. 견습·전체 기간·클럽의 수는 페이지가 같은 신청곡 필터로 센 것이다.
// 신청곡 포함('')이면 위의 말 그대로이고 widenRequested 가 없다(requestedWideCount 도 쓰지 않는다).
// 요일 하나(weekday '0'–'6')로 좁혔으면 '곡' 앞에 그 요일을 넣는다('이 기간에는 토요일에 이 작곡가의 곡을 튼 적이
// 없습니다'). 신청곡 필터처럼 '아직'이라 하지 않는다. 견습·전체 기간·클럽·신청곡 포함의 수도 페이지가 같은 요일로
// 센 것이다. 그리고 '모든 요일에서 보기'(widenWeekday)를 다른 단추보다 먼저 보인다(요일 select 로 모든 요일을 고른 것과
// 같다). 그 단추가 열 수(weekdayWideCount: 같은 기간·지기·견습 포함·신청곡 필터로 요일 없이)를 알면 '· 모든 요일 12곡'을
// 첫 말 바로 뒤, 신청곡 포함 수 앞에 넣고(말의 차례 '토요일에 … 신청곡을'과 같다), 0 이면 단추를 보이지 않는다.
// 수를 모르면(불러오는 중·실패) 수 없이 단추만 보인다. 아직 시작하지 않은 학기면 그 수를 쓰지 않고 단추도 보이지
// 않는다. 요일을 고르지 않았으면 위의 말 그대로이고 widenWeekday 가 없다(weekdayWideCount 도 쓰지 않는다).
// 타임 하나(slot '1'–'24')로 좁혔으면 요일 뒤, '곡' 앞에 그 타임을 넣는다('이 기간에는 토요일 3타임에 이 작곡가의
// 곡을 튼 적이 없습니다', 타임만이면 '3타임에'). 요일처럼 '아직'이라 하지 않고, 모든 수(모든 요일 포함)도 페이지가
// 같은 타임으로 센 것이다. 그리고 '모든 타임에서 보기'(widenSlot)를 모든 요일 단추 뒤, 신청곡 포함 단추 앞에 보인다
// (타임 select 로 모든 타임을 고른 것과 같다). 그 단추가 열 수(slotWideCount: 같은 기간·지기·견습 포함·신청곡·요일
// 필터로 타임 없이)를 알면 '· 모든 타임 12곡'을 모든 요일 수 뒤, 신청곡 포함 수 앞에 넣고(말의 차례 '토요일 3타임에 …
// 신청곡을'과 같다), 0 이면 단추를 보이지 않는다. 수를 모르면(불러오는 중·실패) 수 없이 단추만 보인다. 아직 시작하지
// 않은 학기면 그 수를 쓰지 않고 단추도 보이지 않는다. 타임을 고르지 않았으면 widenSlot 이 없다(slotWideCount 도
// 쓰지 않는다).
/**
 * @param {{ period: string, start?: string, end?: string, userId?: number | string | null, includeMentees?: boolean, upcoming?: boolean, requested?: string, weekday?: string, slot?: string }} filter
 * @param {number | null | undefined} clubCount 같은 기간(지기·견습 없이) 클럽이 이 작곡가를 튼 선곡 수
 * @param {number | null | undefined} [menteeCount] 같은 기간 같은 지기가 견습 포함으로 이 작곡가를 튼 선곡 수
 * @param {number | null | undefined} [wholeCount] 같은 지기·견습 포함으로 기간 없이 이 작곡가를 튼 선곡 수
 * @param {number | null | undefined} [requestedWideCount] 같은 기간·지기·견습 포함으로 신청곡 필터 없이 튼 선곡 수
 * @param {number | null | undefined} [weekdayWideCount] 같은 기간·지기·견습 포함·신청곡 필터로 요일 없이 튼 선곡 수
 * @param {number | null | undefined} [slotWideCount] 같은 기간·지기·견습 포함·신청곡·요일 필터로 타임 없이 튼 선곡 수
 * @returns {{ text: string, widenMember: boolean, widenMentees: boolean, widenPeriod: boolean, widenRequested?: boolean, widenWeekday?: boolean, widenSlot?: boolean }}
 */
export function composerEmptyText(
	{
		period,
		start = '',
		end = '',
		userId = null,
		includeMentees = false,
		upcoming = false,
		requested = '',
		weekday = '',
		slot = ''
	},
	clubCount,
	menteeCount,
	wholeCount,
	requestedWideCount,
	weekdayWideCount,
	slotWideCount
) {
	const wholePeriod = period === ALL || (period === CUSTOM && !start && !end);
	const widenPeriod = !wholePeriod && wholeCount !== 0;
	const showsWhole = widenPeriod && typeof wholeCount === 'number';
	const narrowed = isRequestedFilter(requested);
	const hasDay = !!readWeekday(weekday);
	const hasSlot = !!readSlot(slot);
	if (upcoming && !wholePeriod)
		return {
			text: showsWhole
				? `아직 시작하지 않은 학기입니다 · 전체 기간 ${wholeCount.toLocaleString('ko-KR')}곡`
				: '아직 시작하지 않은 학기입니다.',
			widenMember: false,
			widenMentees: false,
			widenPeriod,
			...(narrowed ? { widenRequested: false } : {}),
			...(hasDay ? { widenWeekday: false } : {}),
			...(hasSlot ? { widenSlot: false } : {})
		};
	const never = period === ALL || (!wholePeriod && !userId && wholeCount === 0);
	const widenMentees =
		!!userId && !includeMentees && typeof menteeCount === 'number' && menteeCount > 0;
	const widenMember = !!userId && clubCount !== 0;
	const showsClub = widenMember && typeof clubCount === 'number';
	const widenRequested = narrowed && requestedWideCount !== 0;
	const showsRequested = widenRequested && typeof requestedWideCount === 'number';
	const widenWeekday = hasDay && weekdayWideCount !== 0;
	const showsWeekday = widenWeekday && typeof weekdayWideCount === 'number';
	const widenSlot = hasSlot && slotWideCount !== 0;
	const showsSlot = widenSlot && typeof slotWideCount === 'number';
	const day = weekdayText(weekday);
	const time = slotText(slot);
	// '토요일 3타임', '토요일', '3타임'
	const when = [day, time].filter(Boolean).join(' ');
	const lead = !never ? '이 기간에는 ' : narrowed || when ? '' : '아직 ';
	const what =
		requested === 'true'
			? '이 작곡가의 신청곡을'
			: requested === 'false'
				? '신청곡 말고는 이 작곡가의 곡을'
				: '이 작곡가의 곡을';
	const who = userId ? `이 지기가 ${includeMentees ? '지기·견습으로 ' : ''}` : '';
	const text =
		`${lead}${who}${when ? `${when}에 ` : ''}${what} 튼 적이 없습니다` +
		(showsWeekday ? ` · 모든 요일 ${weekdayWideCount.toLocaleString('ko-KR')}곡` : '') +
		(showsSlot ? ` · 모든 타임 ${slotWideCount.toLocaleString('ko-KR')}곡` : '') +
		(showsRequested ? ` · 신청곡 포함 ${requestedWideCount.toLocaleString('ko-KR')}곡` : '') +
		(widenMentees ? ` · 견습으로 ${menteeCount.toLocaleString('ko-KR')}곡` : '') +
		(showsWhole ? ` · 전체 기간 ${wholeCount.toLocaleString('ko-KR')}곡` : '') +
		(showsClub ? ` · 클럽 전체 ${clubCount.toLocaleString('ko-KR')}곡` : '') +
		(showsWeekday || showsSlot || showsRequested || showsWhole || showsClub ? '' : '.');
	return {
		text,
		widenMember,
		widenMentees,
		widenPeriod,
		...(narrowed ? { widenRequested } : {}),
		...(hasDay ? { widenWeekday } : {}),
		...(hasSlot ? { widenSlot } : {})
	};
}

// 처음·마지막 튼 날 칸 아래의 줄: 기간·지기 없는 stats/summary(whole)의 날짜. 보기가 전체 기록이거나
// whole 이 없으면 null(줄이 없다). 날짜가 없으면 ''.
/**
 * @param {ComposerPeriod} filter
 * @param {{ date_start?: string | null, date_end?: string | null } | null | undefined} whole
 * @returns {{ start: string, end: string } | null}
 */
export function composerWholeDates(filter, whole) {
	if (!whole || composerIsWholeRecord(filter)) return null;
	const text = (/** @type {string | null | undefined} */ date) => (date ? `전체 기록 ${date}` : '');
	return { start: text(whole.date_start), end: text(whole.date_end) };
}

// 카드 부제와 탭 제목에 넣을 기간의 이름. 학기가 목록에 아직 없으면 ''.
/**
 * @param {ComposerPeriod} filter
 * @param {{ id: number, year: number, semester_num: number }[] | null | undefined} semesters
 */
export function composerPeriodName(filter, semesters) {
	return filter.period === CURRENT ? '이번 학기' : periodTitle(filter, semesters);
}

// 같은 기간의 통계(전체 기간이면 period=all). 지기를 고르면 그 지기의 개인 보기. 신청곡·요일·타임 필터도 잇는다.
/** @param {ComposerPeriod} [filter] */
export const composerStatHref = (filter = WHOLE) =>
	statHref(composerHistoryFilter(null, [], filter));

// 머리말의 학기 결산: 학기면 그 학기의, 아니면(이번 학기·전체 기간·직접 지정) 가장 최근의 시작한 학기의 결산.
// 지기를 고르면 그 지기(와 견습 포함)의 개인 결산. 처음 튼 '많이 튼 순'(by_count)과 신청곡만·신청곡 제외
// (requested)와 요일(weekday)·타임(slot)을 이어 간다(결산에도 그 select 가 있다). 통계의 reportLink 와 같은 순서로 만들어
// 같은 보기에서 같은 링크가 된다.
/**
 * @param {ComposerPeriod} filter
 * @param {{ composers: boolean, works: boolean }} byCount
 */
export function composerReportHref(filter, byCount) {
	const url = new URL(firstsByCountHref(reportHref(filter.period), byCount), 'http://localhost');
	writeStatRequested(url.searchParams, filter.requested);
	writeStatWeekday(url.searchParams, filter.weekday ?? '');
	writeStatSlot(url.searchParams, filter.slot ?? '');
	return statQueryHref(
		url,
		filter.userId
			? { scope: 'individual', userId: filter.userId, includeMentees: !!filter.includeMentees }
			: { scope: 'all', userId: null, includeMentees: false }
	);
}

// 이 작곡가의 선곡 기록(filter 의 기간·지기·신청곡·요일·타임, 없으면 전체 기간·전체 지기·신청곡 포함·모든 요일·모든 타임). extra 를 주면 그 대상(예: 연주자)과 함께 튼 것만.
/**
 * @param {number | string} id
 * @param {import('./playHistory.js').HistoryTarget[]} [extra]
 * @param {ComposerPeriod} [filter]
 */
export function composerHistoryHref(id, extra = [], filter = WHOLE) {
	return historyHref(composerHistoryFilter(id, extra, filter));
}

// 이 작곡가의 신청곡만 연 선곡 기록(같은 기간·지기). 신청곡 칸의 숫자가 연다(통계와 같다).
/**
 * @param {number | string} id
 * @param {ComposerPeriod} [filter]
 */
export function composerRequestedHref(id, filter = WHOLE) {
	return historyHref({ ...composerHistoryFilter(id, [], filter), requested: 'true' });
}

// 그날 이 작곡가의 선곡 기록: 처음·마지막 튼 날 칸의 날짜가 연다. 기간은 그 하루(직접 지정)로 바꾸고 지기·신청곡·요일·
// 타임은 filter 의 것을 둔다(그 지기·신청곡·요일·타임 기준으로 구한 날짜다). 전체 기록 줄의 날짜는 filter 없이(지기 없이) 부른다. 날짜가 없으면 ''.
/**
 * @param {number | string} id
 * @param {string | null | undefined} date YYYY-MM-DD
 * @param {ComposerPeriod} [filter]
 */
export function composerDayHref(
	id,
	date,
	{ userId = null, includeMentees = false, requested = '', weekday = '', slot = '' } = WHOLE
) {
	if (!date) return '';
	return historyHref(
		composerHistoryFilter(id, [], {
			period: CUSTOM,
			start: date,
			end: date,
			userId,
			includeMentees,
			requested,
			weekday,
			slot
		})
	);
}

// 곡 하나의 선곡 기록(같은 기간·지기). 곡의 작곡가는 하나뿐이므로 곡만 거른다.
/**
 * @param {number | string} musicId
 * @param {ComposerPeriod} [filter]
 */
export function composerWorkHref(musicId, filter = WHOLE) {
	return historyHref({
		...composerHistoryFilter(null, [], filter),
		targets: [{ param: 'music_id', id: String(musicId) }]
	});
}

// 요일·타임은 고른 때만 둔다(historyHref·statHref 가 그 키를 쓴다). 그래서 고르지 않은 보기의 링크는 그대로다.
/**
 * @param {number | string | null} id 없으면 작곡가로 거르지 않는다
 * @param {import('./playHistory.js').HistoryTarget[]} [extra]
 * @param {ComposerPeriod} [filter]
 * @returns {import('./playHistory.js').HistoryFilter}
 */
function composerHistoryFilter(
	id,
	extra = [],
	{
		period,
		start = '',
		end = '',
		userId = null,
		includeMentees = false,
		requested = '',
		weekday = '',
		slot = ''
	} = WHOLE
) {
	const custom = period === CUSTOM;
	const day = readWeekday(weekday);
	const time = readSlot(slot);
	return {
		period,
		start: custom ? start : '',
		end: custom ? end : '',
		q: '',
		userId: userId || null,
		includeMentees: Boolean(userId) && includeMentees,
		requested: isRequestedFilter(requested) ? requested : '',
		targets: [...(id == null ? [] : [{ param: 'composer_id', id: String(id) }]), ...extra],
		...(day ? { weekday: day } : {}),
		...(time ? { slot: time } : {})
	};
}

// 학기별·월별 선곡의 막대마다 → 그 학기·달에 이 작곡가의 곡을 튼 선곡 기록(stats/timeline 의 학기·월 버킷).
// 학기 목록에 있는 학기는 semester_id 로, 없으면(달도) 그 날짜로 연다. 기간이 학기·달의 일부만 덮으면
// 응답의 filters 로 줄인 날짜로 연다(bucketHistoryLinks).
/**
 * @param {number | string | null} id
 * @param {{ filters?: { bucket?: string }, labels: string[] } | null | undefined} timeline
 * @param {{ id: number, year: number, semester_num: number }[] | null} [semesters] /api/semester
 * @param {ComposerPeriod} [filter]
 */
export function composerSemesterLinks(id, timeline, semesters = [], filter = WHOLE) {
	return id ? bucketHistoryLinks(composerHistoryFilter(id, [], filter), timeline, semesters) : [];
}

// 요일별·타임별 선곡의 막대(또는 표의 행, labels)마다 → 같은 기간·지기·신청곡에서 그 요일(?weekday=)·타임(?slot=)에
// 이 작곡가의 곡을 튼 선곡 기록(통계의 scheduleHistoryLinks 와 같다). 요일을 골랐으면 타임별 막대는 그 요일도,
// 타임을 골랐으면 요일별 막대는 그 타임도 연다.
// 0곡인 막대·행이나 알 수 없는 id 는 null, 작곡가나 보기가 없으면 [].
/**
 * @param {number | string | null} id
 * @param {{ labels: string[], values: number[], ids?: number[] } | null | undefined} view scheduleView 의 보기
 * @param {'weekday' | 'slot'} axis
 * @param {ComposerPeriod} [filter]
 * @param {string[]} [labels] 표의 행 이름(없으면 막대의 순서)
 * @returns {(string | null)[]}
 */
export function composerScheduleLinks(id, view, axis, filter = WHOLE, labels = undefined) {
	return id ? scheduleHistoryLinks(composerHistoryFilter(id, [], filter), view, axis, labels) : [];
}

// 순위 카드(독주자·지휘자)의 항목마다 → 이 작곡가의 곡을 그 대상과 튼 선곡 기록. 이름이 아니라
// id 로 거른다(이름은 겹칠 수 있다). id 가 없는 항목이나 drill-down 카드가 아니면 null.
/**
 * @param {number | string} composerId
 * @param {string} card
 * @param {{ items?: { id: number | null }[] } | null | undefined} envelope
 * @param {ComposerPeriod} [filter]
 * @returns {(string | null)[]}
 */
export function composerRankLinks(composerId, card, envelope, filter = WHOLE) {
	const spec = DRILL_CARDS[card];
	return (envelope?.items ?? []).map((item) =>
		spec && item.id != null
			? composerHistoryHref(composerId, [{ param: spec.param, id: String(item.id) }], filter)
			: null
	);
}

// 많이 튼 작곡가(stats/composers)를 묻는 길이: 'all', 모든 작곡가(통계의 limit=100 과 같은 순서). 그래서 100위
// 밖의 작곡가도 제 자리('140위')를 안다.
export const RANK_LIMIT = 'all';

// 많이 튼 작곡가 목록(모든 작곡가)에서 이 작곡가의 자리: 같은 횟수는 같은 순위(통계의 표와 같다), 다른 작곡가와
// 같으면 '공동'. index 는 목록에서의 차례(0부터)다. 목록에 없으면 null(그 기간에 틀지 않았다).
/**
 * @param {{ items?: { id: number | null, count: number }[] } | null | undefined} envelope
 * @param {number | string} composerId
 * @returns {{ place: string, count: number, index: number } | null}
 */
function rankPlace(envelope, composerId) {
	const items = envelope?.items ?? [];
	const i = items.findIndex((item) => item.id != null && String(item.id) === String(composerId));
	if (i < 0) return null;
	const values = items.map((item) => item.count);
	const tied = values.some((v, j) => j !== i && v === values[i]);
	return {
		place: `${tied ? '공동 ' : ''}${competitionRanks(values)[i]}위`,
		count: values[i],
		index: i
	};
}

// 통계의 많이 튼 작곡가 표에 행이 있는 자리인가: 그 표는 WORKS_LIMIT(100)행이다. 자리가 아니라 목록의
// 차례로 본다(100번째 행과 같은 횟수로 묶인 101번째는 표에 없다).
/** @param {{ index: number } | null} place */
const inStatTable = (place) => place != null && place.index < WORKS_LIMIT;

/** @param {string} place */
const rankLeadText = (place) => `많이 튼 작곡가 ${place}`;
/** @param {string} place */
const previousRankText = (place) => `지난 학기 ${place}`;

// 순위 줄의 첫머리 '많이 튼 작곡가 3위'(공동이면 '공동 3위'): 통계의 많이 튼 작곡가 표로 가는 링크의 글.
// 이 작곡가가 그 표의 행(목록의 처음 WORKS_LIMIT)에 있을 때만이다. 그 뒤('140위')거나 목록에 없으면
// ''(링크 없이 줄 그대로).
/**
 * @param {{ items?: { id: number | null, count: number }[] } | null | undefined} envelope
 * @param {number | string | null} composerId
 */
export function composerRankLead(envelope, composerId) {
	if (composerId == null) return '';
	const current = rankPlace(envelope, composerId);
	return inStatTable(current) ? rankLeadText(current.place) : '';
}

// 순위 줄 괄호 안의 '지난 학기 5위'(공동이면 '공동 5위'): 통계의 그 학기 많이 튼 작곡가 표로 가는 링크의 글.
// previous(지난 학기의 같은 목록)에 선곡이 있고 이 작곡가가 그 표의 행(목록의 처음 WORKS_LIMIT)에 있을 때만이다.
// 그 학기에 틀지 않았거나 그 뒤('212위')거나, 앞 학기의 목록이 없으면 ''(링크 없이 줄 그대로).
/**
 * @param {{ total_plays?: number, items?: { id: number | null, count: number }[] } | null | undefined} previous
 * @param {number | string | null} composerId
 */
export function composerPreviousRankLead(previous, composerId) {
	if (composerId == null || !previous?.total_plays) return '';
	const last = rankPlace(previous, composerId);
	return inStatTable(last) ? previousRankText(last.place) : '';
}

// 클럽이 이 작곡가를 처음 튼 날(whole.date_start, 기간·지기·필터 없는 전체 기록)이 이 보기의 시작
// (envelope.filters.start, 답에 적힌 적용된 기간) 이후인가: 이 기간에 처음 틀었다. 통계의 '첫 선곡'처럼 필터와
// 상관없는 클럽 전체의 첫 날이다. 둘 중 하나라도 날짜가 아니면(전체 기간, 아직 없거나 실패한 답) false.
/**
 * @param {{ date_start?: string | null } | null | undefined} whole
 * @param {{ filters?: { start?: string } } | null | undefined} envelope
 */
export function composerIsClubNew(whole, envelope) {
	const first = whole?.date_start;
	const start = envelope?.filters?.start;
	if (typeof first !== 'string' || typeof start !== 'string') return false;
	return isIsoDate(first) && isIsoDate(start) && first >= start;
}

// KPI 칸 아래의 순위 줄: 같은 기간·지기의 많이 튼 작곡가에서 이 작곡가의 자리(rankPlace)와 기간 선곡 중 몫.
// 횟수는 목록의 것이다. 선곡이 없거나, 목록에 없으면(요약과 어긋난 답) ''(줄이 없다).
// previous(지난 학기의 같은 목록, 같은 지기)에 선곡이 있으면 자리 뒤에 '(지난 학기 3위)'를 붙인다. 그
// 목록에 없으면 그 학기에는 틀지 않았다. 앞 학기가 없거나, 아직 오지 않았거나, 실패했으면(null) 붙이지 않는다.
// clubNew(이 기간에 클럽이 이 작곡가를 처음 틀었다, composerIsClubNew)면 그 자리에 '(첫 선곡)'을 붙인다(통계의
// 많이 튼 작곡가 표에서 그 행의 지난 학기 칸과 같다).
/**
 * @param {{ total_plays?: number, items?: { id: number | null, count: number }[] } | null | undefined} envelope
 * @param {number | string | null} composerId
 * @param {number | null | undefined} plays
 * @param {{ total_plays?: number, items?: { id: number | null, count: number }[] } | null | undefined} [previous]
 * @param {boolean} [clubNew]
 */
export function composerRankNote(envelope, composerId, plays, previous = null, clubNew = false) {
	const total = envelope?.total_plays;
	if (!plays || !total || composerId == null) return '';
	const current = rankPlace(envelope, composerId);
	if (!current) return '';
	const count = current.count;
	let before = '';
	if (clubNew) {
		before = ' (첫 선곡)';
	} else if (previous?.total_plays) {
		const last = rankPlace(previous, composerId);
		before = ` (${last ? previousRankText(last.place) : '지난 학기에는 틀지 않음'})`;
	}
	const share = formatShare((count / total) * 100);
	return `${rankLeadText(current.place)}${before} · 이 기간 선곡 ${formatCount(total)}곡 중 ${formatCount(count)}곡 (${share})`;
}

// 머리말의 '시대 · 출생 연도'를 둘로: era('바로크', '시대 미상'), eraHref(그 시대의 작곡가 정리,
// ?era=바로크 · ?era=미상; era 가 없거나 ERAS 밖이면 null = 글자 그대로), born('1685년생').
// composers/<id>/ 의 era 는 출생 연도와 보정값으로 정한 시대다.
/** @param {{ era?: string | null, birth_year?: number | null } | null | undefined} composer */
export function composerFactsParts(composer) {
	if (!composer) return null;
	const raw = composer.era ?? '';
	const era = raw && raw !== UNKNOWN_ERA ? raw : '시대 미상';
	const eraHref = ERAS.includes(raw) ? catalogEraHref('/stat/composers', raw) : null;
	const born = composer.birth_year != null ? `${composer.birth_year}년생` : '출생 연도 미상';
	return { era, eraHref, born };
}

// 머리말의 '시대 · 출생 연도'(글자만).
/** @param {{ era?: string | null, birth_year?: number | null } | null | undefined} composer */
export function composerFacts(composer) {
	const parts = composerFactsParts(composer);
	return parts ? `${parts.era} · ${parts.born}` : '';
}

// 선곡 카드의 stats/timeline bucket: 기간이 여러 학기에 걸치면(전체 기간, 학기를 넘는 직접 지정) 학기별,
// 한 학기 안이면(학기, 이번 학기, 한 학기 안의 직접 지정) 월별. 한 작곡가의 한 학기 선곡은 적어서 주별은 쓰지 않는다.
/**
 * @param {ComposerPeriod} filter
 * @param {{ start: string, end: string }} current 이번 학기(end 가 오늘)
 * @returns {'semester' | 'month'}
 */
export function composerTimelineBucket({ period, start = '', end = '' }, current) {
	if (period === ALL) return 'semester';
	if (period === CUSTOM && spansSemesters({ start, end }, current.end)) return 'semester';
	return 'month';
}

// stats/works 는 곡을 '작곡가 - 곡' 으로 주므로, 이 작곡가의 곡이면 곡 이름만 남긴다.
/**
 * @param {{ name: string, composer_id?: number | null }} item
 * @param {{ id: number, name: string }} composer
 */
export function composerWorkName(item, composer) {
	const prefix = `${composer.name} - `;
	if (item.composer_id === composer.id && item.name.startsWith(prefix)) {
		return item.name.slice(prefix.length);
	}
	return item.name;
}

// 곡 표: 순위, 곡, 횟수, 처음 튼 날, 마지막으로 튼 날(날짜는 기간과 상관없이 그 곡의 전체 선곡 기준).
// 앞 학기의 목록(previous)을 주면 마지막에 지난 학기 칸을 둔다. 없으면(null) 칸을 두지 않는다.
// 이 학기(works.filters.start)에 클럽이 처음 튼 곡은 그 칸이 '첫 선곡'(statDrill.js 의 previousWorkValue).
/**
 * @param {{ filters?: { start?: string }, items: { id: number, name: string, count: number,
 *   composer_id?: number | null, first_played?: string | null, last_played?: string | null }[] }} works
 * @param {{ id: number, name: string } | null} composer
 * @param {{ items: { id: number, count: number }[] } | null} [previous]
 * @returns {import('./statTable.js').Table}
 */
export function composerWorksTable(works, composer, previous = null) {
	const ranks = competitionRanks(works.items.map((item) => item.count));
	const start = works.filters?.start;
	const columns = [
		{ name: '순위', numeric: true },
		{ name: '곡' },
		{ name: '횟수', numeric: true },
		{ name: '처음', numeric: true },
		{ name: '마지막', numeric: true }
	];
	return {
		columns: previous ? [...columns, { name: '지난 학기', numeric: true }] : columns,
		rowHeader: 1,
		rows: works.items.map((item, i) => {
			const row = [
				String(ranks[i]),
				composer ? composerWorkName(item, composer) : item.name,
				formatCount(item.count),
				item.first_played ?? '—',
				item.last_played ?? '—'
			];
			if (!previous) return row;
			const value = previousWorkValue(previous, item, start);
			return [...row, typeof value === 'string' ? value : formatCount(value)];
		})
	};
}

// 처음 튼 곡(stats/firsts, 이 작곡가로 거른 것): 통계의 표와 같고, 곡 이름에서 작곡가를 뺀다(항목에 composer_id 는 없다).
/**
 * @param {{ items: { id: number, name: string, count: number, first_played: string }[] }} firsts
 * @param {{ id: number, name: string } | null} composer
 * @returns {import('./statTable.js').Table}
 */
export function composerFirstsTable(firsts, composer) {
	const items = composer
		? firsts.items.map((item) => ({
				...item,
				name: composerWorkName({ ...item, composer_id: composer.id }, composer)
			}))
		: firsts.items;
	return firstsTable({ items }, '곡');
}

// 곡 표의 CSV: 표로 보기에 보이는 그대로(csvTable.js 의 tableCsv), 통계의 차트 카드·drill-down 패널의 CSV 처럼.
// 순위(동점은 같은 순위)도 두고, 수치 칸의 천 단위 쉼표만 빼며(1,234 → 1234), 없는 날짜는 '—',
// 이 학기에 처음 튼 곡은 '첫 선곡' 그대로다.
/**
 * @param {{ filters?: { start?: string }, items: { id: number, name: string, count: number,
 *   composer_id?: number | null, first_played?: string | null, last_played?: string | null }[] }} works
 * @param {{ id: number, name: string } | null} composer
 * @param {{ items: { id: number, count: number }[] } | null} [previous]
 * @returns {{ headers: string[], rows: string[][] }}
 */
export function composerWorksCsv(works, composer, previous = null) {
	return tableCsv(composerWorksTable(works, composer, previous));
}
