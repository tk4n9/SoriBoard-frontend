// 학기 결산(/stat/report?semester_id=<id>): 학기 고르기, 지난 학기, 상위 10·시대·장르 비교 표,
// 처음 튼 작곡가·곡 표, 링크. 결산은 클럽 전체의 기록이다(지기별 순위는 없다).
import {
	formatCount,
	sharePercents,
	formatShare,
	SHARE_PRECISION,
	rankTable,
	competitionRanks,
	seriesTable
} from './statTable.js';
import { periodRangeText, semesterLabel, isIsoDate } from './statPeriod.js';
import { bucketRange, timelineView, semesterOf, sameSpanBefore } from './statBucket.js';
import { eraDistribution, genreDistribution } from './statCards.js';

const ID = /^[1-9]\d*$/;

// 결산 링크. 학기 id 가 아니면(통계의 이번 학기·전체 기간·직접 지정) 가장 최근의 시작한 학기의 결산.
/** @param {string | number | null | undefined} id */
export function reportHref(id) {
	return ID.test(String(id ?? '')) ? `/stat/report?semester_id=${id}` : '/stat/report';
}

// URL 의 semester_id 에 맞는 학기. 없거나 목록에 없으면 가장 최근의 시작한 학기(오늘의 학기,
// semesterOf, 보다 늦지 않은 학기 중 첫째. 목록은 sortSemesters 순). 다음 학기를 미리 만들어 두어도
// 통계의 이번 학기와 같은 학기를 연다. 모두 앞으로의 학기이거나 today 가 없으면 가장 최근 학기.
/**
 * @template {{ id: number, year: number, semester_num: number }} S
 * @param {string | null} raw
 * @param {S[]} sorted
 * @param {string} [today] YYYY-MM-DD
 * @returns {S | null}
 */
export function pickSemester(raw, sorted, today = '') {
	const linked = sorted.find((s) => String(s.id) === raw);
	if (linked) return linked;
	if (today) {
		/** @param {{ year: number, semester_num: number }} s */
		const order = (s) => s.year * 10 + s.semester_num;
		const [year, semester_num] = semesterOf(today).split('-').map(Number);
		const limit = order({ year, semester_num });
		const started = sorted.find((s) => order(s) <= limit);
		if (started) return started;
	}
	return sorted[0] ?? null;
}

// 바로 앞 학기(연도·학기 순으로 다음 칸). 없으면 null.
/**
 * @template {{ id: number }} S
 * @param {S} semester
 * @param {S[]} sorted
 * @returns {S | null}
 */
export function previousSemester(semester, sorted) {
	const i = sorted.findIndex((s) => s.id === semester.id);
	return i >= 0 ? sorted[i + 1] ?? null : null;
}

// 머리말의 날짜 범위: 요약(stats/summary)이 돌려준 적용 기간. 그 전(또는 요약을 받지 못하면)에는
// 학기의 연도·학기로 짐작한 날짜다(백엔드의 semester_id 와 같은 규칙, statBucket.js). 없으면 null.
/**
 * @param {{ filters?: { start?: string, end?: string } } | null | undefined} summary
 * @param {{ year: number, semester_num: number } | null} semester
 * @returns {{ start?: string, end?: string } | null}
 */
export function reportRange(summary, semester) {
	if (summary?.filters) return summary.filters;
	if (!semester) return null;
	return bucketRange('semester', `${semester.year}-${semester.semester_num}`);
}

/**
 * @param {{ filters?: { start?: string, end?: string } } | null | undefined} summary
 * @param {{ year: number, semester_num: number } | null} semester
 */
export function reportRangeText(summary, semester) {
	return periodRangeText(reportRange(summary, semester));
}

// 아직 끝나지 않은 학기(시작일 ≤ 오늘 ≤ 끝날)면 머리말에 '진행 중 · 2026-11-01까지'. 날짜는 모두
// YYYY-MM-DD 라 문자열 비교가 날짜 비교다. 끝난 학기, 시작 전인 학기, 범위가 없으면 ''.
/**
 * @param {{ start?: string, end?: string } | null | undefined} range
 * @param {string} today YYYY-MM-DD
 */
export function ongoingText(range, today) {
	if (!range?.start || !range.end || !today) return '';
	return range.start <= today && today <= range.end ? `진행 중 · ${today}까지` : '';
}

// 진행 중인 학기(own)와 견줄 지난 학기의 같은 기간: 첫날부터 같은 날수만큼(통계와 같다, sameSpanBefore). 아니면 null.
/**
 * @param {{ start?: string, end?: string } | null | undefined} own 이 학기의 범위
 * @param {{ year: number, semester_num: number } | null | undefined} previous 지난 학기
 * @param {string} today YYYY-MM-DD
 * @returns {{ start: string, end: string } | null}
 */
export function previousSpan(own, previous, today) {
	if (!previous || !own?.start || !ongoingText(own, today)) return null;
	const range = bucketRange('semester', `${previous.year}-${previous.semester_num}`);
	return sameSpanBefore(range, own.start, today);
}

// 지난 학기 요청의 기간: 같은 기간(span)이면 그 날짜, 아니면 학기 전체(semester_id). 둘을 함께 보내지 않는다.
/**
 * @param {{ start: string, end: string } | null | undefined} span
 * @param {{ id: number }} previous
 * @returns {Record<string, string>}
 */
export function previousPeriodParams(span, previous) {
	return span ? { start: span.start, end: span.end } : { semester_id: String(previous.id) };
}

// 아직 시작하지 않은 학기(오늘 < 시작일)면 머리말에 '시작 전 · 2027-03-01부터'. 아니면 ''.
/**
 * @param {{ start?: string, end?: string } | null | undefined} range
 * @param {string} today YYYY-MM-DD
 */
export function upcomingText(range, today) {
	if (!range?.start || !today) return '';
	return today < range.start ? `시작 전 · ${range.start}부터` : '';
}

// 아직 시작하지 않은 학기인가: 오늘이 학기의 첫날(백엔드의 semester_id 와 같은 규칙) 전이다. today 가 없으면 false.
/**
 * @param {{ year: number, semester_num: number }} semester
 * @param {string | null | undefined} today YYYY-MM-DD
 */
export function semesterUpcoming(semester, today) {
	const range = bucketRange('semester', `${semester.year}-${semester.semester_num}`);
	return !!upcomingText(range, today ?? '');
}

// 학기 목록(통계의 기간, 학기 결산의 학기)의 글자: 아직 시작하지 않은 학기면 '2027-1학기 (시작 전)'.
/**
 * @param {{ year: number, semester_num: number }} semester
 * @param {string} today YYYY-MM-DD
 */
export function semesterOptionLabel(semester, today) {
	const label = semesterLabel(semester);
	return semesterUpcoming(semester, today) ? `${label} (시작 전)` : label;
}

// 선곡이 없는 학기에 카드 대신 보이는 말과, '전체 결산 보기'(개인 → 전체)·'견습 포함해 보기'를 보일지.
// 화면 낭독기도 같은 말을 한다.
// 개인에서는 그 지기의 선곡만 센 요약이므로 이 지기가 튼 곡이 없다고 한다. 작곡가 페이지(composerEmptyText)와
// 같다: 같은 학기 클럽의 선곡 수가 0 이 아니면 단추를 보이고, 수를 알면 말에 넣는다(모르면 수 없이 보인다).
// 클럽도 0 이면 단추가 없다. 시작 전 학기와 전체 보기는 단추가 없다(시작 전 학기의 단추는 페이지가 따로 단다).
// 견습 포함이 꺼져 있고 같은 지기가 견습으로 들어간 타임까지 센 선곡 수(menteeCount)가 0 보다 크면
// '· 견습으로 177곡'을 클럽의 수 앞에 넣고 '견습 포함해 보기'(widenMentees)를 보인다. 그 수가 0 이거나
// 모르면(불러오지 못했으면) 오늘의 말과 같다.
// 신청곡만(requested 'true')이면 '이 학기에는 신청곡이 없습니다.'(개인: '… 이 지기가 튼 신청곡이 없습니다'), 신청곡
// 제외('false')면 '이 학기에는 신청곡 말고는 선곡이 없습니다.'(개인: '… 이 지기가 신청곡 말고는 튼 곡이 없습니다',
// 작곡가 페이지의 composerEmptyText 와 같은 말)라 하고, '신청곡 포함해 보기'(widenRequested)를 다른 단추보다 먼저
// 보인다. 시작 전 학기면 보이지 않는다. 견습·클럽의 수는 페이지가 같은 신청곡 필터로 센 것이다.
// 신청곡 포함('' 이나 그 밖의 값)이면 위의 말 그대로이고 widenRequested 가 없다.
// 시대 하나로 좁힌 결산(era, 그 시대의 이름: '바로크', '시대 미상')이면 말이 그 시대를 말하고(통계의 emptyPeriodText 와
// 같은 말: '이 학기에는 바로크 선곡이 없습니다.', 신청곡만 '… 바로크 신청곡이 …', 개인 '… 이 지기가 튼 바로크 곡이 …'),
// '모든 시대에서 보기'(widenEra)를 '신청곡 포함해 보기'보다도 먼저 보인다(통계와 같은 차례). 시작 전 학기면 보이지
// 않는다. 견습·클럽의 수는 페이지가 같은 시대로 센 것이다. era 가 없거나 ''이면 위의 말 그대로이고 widenEra 가 없다.
// 두 단추가 열 결산의 선곡 수를 알면(선곡 기록·통계와 같은 말) 첫 문장 바로 뒤, 단추의 차례로 넣는다:
// 시대를 뺀 같은 학기·범위·지기·견습·신청곡의 수(eraWideCount)는 '· 모든 시대 41곡', 신청곡 필터를 뺀(시대는 둔)
// 수(requestedWideCount)는 '· 신청곡 포함 7곡'. 그 수가 0 이면 그 단추를 숨기고(또 빈 결산을 열 뿐이다), 모르면
// (불러오는 중이거나 실패했으면) 수 없이 단추를 보인다. 끝의 '.'은 뒤에 수가 없을 때만 찍는다(클럽의 수와 같다).
// 시작 전 학기는 수를 쓰지 않는다.
// 요일 하나로 좁힌 결산(weekday, 그 요일의 이름: '토요일')이면 시대보다 앞에 그 요일을 말한다(통계의 emptyPeriodText 와
// 같은 차례): '이 학기에는 토요일 바로크 선곡이 없습니다.', 개인 '… 이 지기가 튼 토요일 곡이 …'. 단추는 요일과
// 상관없다(요일 select 가 바로 옆에 있다). 견습·클럽·두 단추의 수는 페이지가 같은 요일로 센 것이다.
// 타임 하나로 좁힌 결산(slot, 그 타임의 이름: '3타임')이면 요일 뒤, 시대 앞에 그 타임을 말한다(통계의 emptyPeriodText 와
// 같은 차례): '이 학기에는 토요일 3타임 선곡이 없습니다.'. 단추와 수는 요일과 같은 규칙이다(타임 select 가 바로 옆에 있다).
/**
 * @param {{ upcoming: boolean, userId?: number | string | null, includeMentees?: boolean, requested?: string, era?: string, weekday?: string, slot?: string }} view
 * @param {number | null | undefined} clubCount 같은 학기(지기 파라미터 없이) 클럽의 선곡 수
 * @param {number | null | undefined} [menteeCount] 같은 학기 이 지기의 견습 포함 선곡 수
 * @param {number | null | undefined} [eraWideCount] 시대만 뺀 같은 결산의 선곡 수
 * @param {number | null | undefined} [requestedWideCount] 신청곡 필터만 뺀 같은 결산의 선곡 수
 * @returns {{ text: string, widenMember: boolean, widenMentees: boolean, widenEra?: boolean, widenRequested?: boolean }}
 */
export function reportEmptyText(
	{
		upcoming,
		userId = null,
		includeMentees = false,
		requested = '',
		era = '',
		weekday = '',
		slot = ''
	},
	clubCount,
	menteeCount,
	eraWideCount,
	requestedWideCount
) {
	const narrowed = requested === 'true' || requested === 'false';
	const widen = {
		...(era ? { widenEra: !upcoming && eraWideCount !== 0 } : {}),
		...(narrowed ? { widenRequested: !upcoming && requestedWideCount !== 0 } : {})
	};
	const counted = (count) => typeof count === 'number' && count > 0;
	const wide =
		(era && counted(eraWideCount) ? ` · 모든 시대 ${eraWideCount.toLocaleString('ko-KR')}곡` : '') +
		(narrowed && counted(requestedWideCount)
			? ` · 신청곡 포함 ${requestedWideCount.toLocaleString('ko-KR')}곡`
			: '');
	const words = [weekday, slot, era].filter(Boolean).join(' ');
	const what = words ? `${words} ` : '';
	if (upcoming)
		return {
			text: '아직 시작하지 않은 학기입니다.',
			widenMember: false,
			widenMentees: false,
			...widen
		};
	if (!userId)
		return {
			text:
				(requested === 'true'
					? `이 학기에는 ${what}신청곡이 없습니다`
					: requested === 'false'
						? `이 학기에는 신청곡 말고는 ${what}선곡이 없습니다`
						: `이 학기에는 ${what}선곡이 없습니다`) + (wide || '.'),
			widenMember: false,
			widenMentees: false,
			...widen
		};
	const widenMentees = !includeMentees && typeof menteeCount === 'number' && menteeCount > 0;
	const how = includeMentees ? '지기·견습으로 ' : '';
	const played =
		requested === 'true'
			? `${how}튼 ${what}신청곡이`
			: requested === 'false'
				? `${how}신청곡 말고는 튼 ${what}곡이`
				: `${how}튼 ${what}곡이`;
	const text =
		`이 학기에 이 지기가 ${played} 없습니다` +
		wide +
		(widenMentees ? ` · 견습으로 ${menteeCount.toLocaleString('ko-KR')}곡` : '');
	const widenMember = clubCount !== 0;
	if (widenMember && typeof clubCount === 'number')
		return {
			text: `${text} · 클럽 전체 ${clubCount.toLocaleString('ko-KR')}곡`,
			widenMember,
			widenMentees,
			...widen
		};
	// 두 수 중 하나라도 넣었으면 '.' 없이 끝난다(견습의 수만 있을 때의 '.'은 오늘 그대로).
	return { text: wide ? text : `${text}.`, widenMember, widenMentees, ...widen };
}

// 시대·장르처럼 지난 학기와 견주는 카드의 응답 한 쌍. 두 요청은 함께 보낸다.
// 이 학기가 실패하면 카드가 실패하고, 지난 학기만 실패하면 이 학기만으로 그린다(previousError).
// loadBefore 가 없으면(지난 학기 없음) previous 는 null 이다.
/**
 * @template T
 * @param {() => Promise<T>} loadNow
 * @param {(() => Promise<T>) | null} loadBefore
 * @returns {Promise<{ current: T, previous: T | null, previousError: unknown }>}
 */
export async function loadWithPrevious(loadNow, loadBefore) {
	const [now, before] = await Promise.allSettled([
		loadNow(),
		loadBefore ? loadBefore() : Promise.resolve(null)
	]);
	if (now.status === 'rejected') throw now.reason;
	return before.status === 'fulfilled'
		? { current: now.value, previous: before.value, previousError: null }
		: { current: now.value, previous: null, previousError: before.reason ?? 'failed' };
}

// 장르 카드의 짝: 다양성 응답의 짝(loadWithPrevious)에서 summary.genre 로 만든 장르 봉투(통계처럼,
// stats/genres 와 같은 분류). previousError·retryingPrevious 는 그대로 둔다. 짝이 없으면 null.
/** @param {{ current: any, previous: any, previousError?: unknown, retryingPrevious?: boolean } | null | undefined} pair */
export function genrePair(pair) {
	if (!pair) return null;
	return {
		...pair,
		current: genreDistribution(pair.current),
		previous: pair.previous ? genreDistribution(pair.previous) : null
	};
}

// 시대 카드의 짝: 장르처럼 다양성 응답의 짝에서 summary.era 로 만든 시대 봉투(stats/eras 와 같은 수,
// eraDistribution). previousError·retryingPrevious 는 그대로 둔다. 짝이 없으면 null.
/** @param {{ current: any, previous: any, previousError?: unknown, retryingPrevious?: boolean } | null | undefined} pair */
export function eraPair(pair) {
	if (!pair) return null;
	return {
		...pair,
		current: eraDistribution(pair.current),
		previous: pair.previous ? eraDistribution(pair.previous) : null
	};
}

/** @param {{ total_plays: number } | null | undefined} envelope */
const totalText = (envelope) =>
	envelope ? `총 ${envelope.total_plays.toLocaleString('ko-KR')}곡` : '';

// 시대·장르 카드의 부제: 이 학기와 지난 학기의 선곡 수. 지난 학기를 못 받았으면 그렇다고 쓴다.
// 불러오는 중이거나 실패해 pair 가 없으면 학기 이름만 쓴다(상위 10 카드처럼 줄을 비우지 않는다).
// hidePrevious: 지난 학기에 선곡이 없다고 페이지가 이미 알렸으면 지난 학기의 수('총 0곡')를 쓰지 않는다.
/**
 * @param {{ current: { total_plays: number }, previous: { total_plays: number } | null, previousError?: unknown } | null | undefined} pair
 * @param {string} now 이 학기 이름
 * @param {string} before 지난 학기 이름(없으면 '')
 * @param {boolean} [hidePrevious]
 */
export function mixSubtitle(pair, now, before, hidePrevious = false) {
	if (!pair) return now;
	const head = `${now} ${totalText(pair.current)}`;
	if (pair.previous && hidePrevious) return head;
	if (pair.previous) return `${head} · 지난 학기(${before}) ${totalText(pair.previous)}`;
	if (pair.previousError) return `${head} · 지난 학기(${before})를 불러오지 못했습니다`;
	return `${head} · 지난 학기 없음`;
}

// 두 분포의 이름을 합친다. 둘 다 백엔드의 같은 순서(시대·장르 순)를 따르고 0인 칸만 빠지므로,
// 그 순서를 지키며 섞는다.
/**
 * @param {string[]} a
 * @param {string[]} b
 */
export function mergeLabels(a, b) {
	const out = [];
	let i = 0;
	let j = 0;
	while (i < a.length || j < b.length) {
		if (i < a.length && j < b.length && a[i] === b[j]) {
			out.push(a[i++]);
			j++;
		} else if (i < a.length && !b.includes(a[i])) out.push(a[i++]);
		else if (j < b.length && (i >= a.length || !a.includes(b[j]))) out.push(b[j++]);
		else out.push(a[i++]); // 순서가 엇갈린 경우: a 쪽을 먼저(중복은 아래에서 뺀다)
	}
	return [...new Set(out)];
}

// 비율의 변화(%p, 소수 한 자리). 보이는 두 비율의 차이다.
/** @param {number} v */
export function formatChange(v) {
	const rounded = Math.round(v * 10) / 10;
	if (rounded === 0) return '0.0%p';
	return `${rounded > 0 ? '+' : '-'}${Math.abs(rounded).toFixed(1)}%p`;
}

// KPI 칸 아래의 지난 학기 비교: '+32 · 지난 학기 280'. 어느 한쪽이 없으면(지난 학기 없음,
// 불러오는 중, 실패) ''.
/**
 * @param {number | null | undefined} now
 * @param {number | null | undefined} before
 */
export function kpiChangeText(now, before) {
	if (now == null || before == null) return '';
	const diff = now - before;
	const sign = diff > 0 ? '+' : diff < 0 ? '-' : '';
	return `${sign}${formatCount(Math.abs(diff))} · 지난 학기 ${formatCount(before)}`;
}

// 고른 지기가 그 기간에 튼 곡이 없는 개인 보기(empty)의 KPI 칸 아래 줄: 지난 학기도 0 이면 '0 · 지난 학기 0'은
// 아무것도 견주지 않으므로 ''. 지난 학기에 틀었으면('-645 · 지난 학기 645') 알릴 만하니 그대로 쓴다.
// empty 가 아니면(선곡이 있거나, 불러오는 중·실패) kpiChangeText 와 같다.
// 지난 학기의 요약에 선곡이 하나도 없을 때(보기에는 있고)도 empty 로 넘긴다: 그 요약의 수는 모두 0 이라
// '+217 · 지난 학기 0' 줄이 모두 빠지고, 대신 KPI 칸 아래에 한 줄(noPreviousPlaysText)이 그렇다고 말한다.
/**
 * @param {number | null | undefined} now
 * @param {number | null | undefined} before
 * @param {boolean} empty
 */
export function emptyViewChangeText(now, before, empty) {
	if (empty && !before) return '';
	return kpiChangeText(now, before);
}

// KPI 칸이 지난 학기와 견주는지: 지기가 이 보기에도 지난 학기에도 튼 곡이 없으면(emptyViewChangeText 가 줄을 모두 뺀다) 아니다.
// 지난 학기 요약을 아직 모르면(null) 견준다고 본다. 페이지는 '진행 중인 학기입니다 … 셌습니다' 줄을 이때만 쓴다.
/**
 * @param {boolean} individualEmpty
 * @param {number | null | undefined} previousTotal
 */
export function comparesWithPrevious(individualEmpty, previousTotal) {
	return !(individualEmpty && previousTotal === 0);
}

// 지난 학기에 선곡이 없었다는 KPI 칸 아래의 한 줄(칸마다 '지난 학기 0'을 쓰는 대신):
// '지난 학기(2025-2학기)에는 이 지기의 선곡이 없습니다.' 진행 중인 학기라 지난 학기도 같은 시점까지만
// 셌으면(partial) '지난 학기(2025-2학기) 같은 시점까지는 …'. subject 는 누구의 선곡인지다:
// club(전체), member(고른 지기), composer(작곡가 페이지의 전체), memberComposer(작곡가 페이지의 지기).
// 지난 학기 요약은 보기와 같은 시대·신청곡으로 세므로, 말도 빈 보기(reportEmptyText)처럼 그것을 말한다:
// era 는 보이는 이름('바로크', '시대 미상')이고 '…에는 바로크 선곡이 없습니다.', requested 는 URL 값으로
// 'true' 면 '…에는 신청곡이 없습니다.', 'false' 면 '…에는 신청곡 말고는 선곡이 없습니다.'(그 밖의 값은 거르지 않음).
// 둘 다 없으면 위의 말 그대로다. label 이 없거나 subject 를 모르면 ''이고 줄을 쓰지 않는다.
// subject 마다 시대 말(what)을 받아 [거르지 않음, 신청곡만, 신청곡 제외]의 말을 준다.
const NO_PREVIOUS_PLAYS = {
	club: (what) => [
		`${what}선곡이 없습니다.`,
		`${what}신청곡이 없습니다.`,
		`신청곡 말고는 ${what}선곡이 없습니다.`
	],
	member: (what) => [
		`이 지기의 ${what}선곡이 없습니다.`,
		`이 지기의 ${what}신청곡이 없습니다.`,
		`이 지기의 신청곡 말고는 ${what}선곡이 없습니다.`
	],
	composer: (what) => [
		`이 작곡가의 ${what}선곡이 없습니다.`,
		`이 작곡가의 ${what}신청곡이 없습니다.`,
		`신청곡 말고는 이 작곡가의 ${what}선곡이 없습니다.`
	],
	memberComposer: (what) => [
		`이 지기가 이 작곡가의 ${what}곡을 틀지 않았습니다.`,
		`이 지기가 이 작곡가의 ${what}신청곡을 틀지 않았습니다.`,
		`이 지기가 신청곡 말고는 이 작곡가의 ${what}곡을 틀지 않았습니다.`
	]
};
/**
 * @param {{ label: string, subject: 'club' | 'member' | 'composer' | 'memberComposer', partial?: boolean, era?: string, requested?: string }} options
 */
export function noPreviousPlaysText({ label, subject, partial = false, era = '', requested = '' }) {
	const which = requested === 'true' ? 1 : requested === 'false' ? 2 : 0;
	const rest = Object.prototype.hasOwnProperty.call(NO_PREVIOUS_PLAYS, subject)
		? NO_PREVIOUS_PLAYS[subject](era ? `${era} ` : '')[which]
		: '';
	if (!label || !rest) return '';
	return `지난 학기(${label})${partial ? ' 같은 시점까지는' : '에는'} ${rest}`;
}

// 다양성 칸(고른정도 0–1) 아래의 지난 학기 비교: '+4%p · 지난 학기 58%'. 칸처럼 먼저 각각을
// 정수 %로 반올림하고 뺀다(보이는 두 값의 차이). 어느 한쪽이 없으면('—') ''.
/**
 * @param {number | null | undefined} now
 * @param {number | null | undefined} before
 */
export function evennessChangeText(now, before) {
	if (now == null || before == null) return '';
	const [n, b] = [now, before].map((v) => Math.round(v * 100));
	const sign = n > b ? '+' : n < b ? '-' : '';
	return `${sign}${Math.abs(n - b)}%p · 지난 학기 ${b}%`;
}

// 이름 → 비율(%, 소수 한 자리, 합계 100). 선곡이 없으면 null.
/** @param {{ labels: string[], values: number[] }} data */
function shareByLabel({ labels, values }) {
	if (values.reduce((acc, v) => acc + v, 0) === 0) return null;
	const shares = sharePercents(values, SHARE_PRECISION);
	return new Map(labels.map((label, i) => [label, shares[i]]));
}

// 시대·장르 분포 표: 이름, 횟수, 비율, 그리고 지난 학기가 있으면 지난 학기 비율과 변화.
// 지난 학기에 선곡이 없으면(값의 합이 0) 지난 학기가 없을 때처럼 그 두 칸을 두지 않는다: KPI 아래의 말이
// 이미 그렇다고 한다. 한쪽에만 있는 이름은 다른 쪽에서 0곡이다.
/**
 * @param {{ labels: string[], values: number[] }} current
 * @param {{ labels: string[], values: number[] } | null} previous 지난 학기가 없으면 null
 * @param {string} nameHeader
 * @returns {import('./statTable.js').Table}
 */
export function mixTable(current, previous, nameHeader) {
	const before = previous && shareByLabel(previous);
	const labels = previous && before ? mergeLabels(current.labels, previous.labels) : current.labels;
	const counts = new Map(current.labels.map((label, i) => [label, current.values[i]]));
	const now = shareByLabel(current);
	const columns = [
		{ name: nameHeader },
		{ name: '횟수', numeric: true },
		{ name: '비율', numeric: true }
	];
	if (before) columns.push({ name: '지난 학기', numeric: true }, { name: '변화', numeric: true });
	return {
		columns,
		rowHeader: 0,
		rows: labels.map((label) => {
			const share = now ? now.get(label) ?? 0 : 0;
			const row = [label, formatCount(counts.get(label) ?? 0), formatShare(share)];
			if (before) {
				const was = before.get(label) ?? 0;
				row.push(formatShare(was), formatChange(share - was));
			}
			return row;
		})
	};
}

// 상위 10 표(순위, 이름, 횟수)에 지난 학기 칸: 그 행의 지난 학기 목록에서의 순위(순위 칸처럼
// 같은 횟수는 같은 순위). limit 은 지난 학기 목록을 부른 길이다(학기 결산·통계는 WORKS_LIMIT 100,
// 작곡가 페이지는 10). 목록에 없는 행은, 목록이 limit 보다 짧으면(잘리지 않았으면) 그 학기에
// 틀지 않은 것이므로 '없음', limit 에서 잘렸으면 '10위 밖'처럼 '<limit>위 밖'. 앞 학기의 목록을 모두 받았으면
// (통계는 limit=all) limit 을 Infinity 로 준다: 동점인 행은 모두 같은 순위이고, 없는 행은 늘 '없음'이다.
// firstIds(이 기간에 클럽에서 처음 튼 대상의 id)에 들면 둘 대신 '첫 선곡'.
// 지난 학기에 선곡은 있었는데 이 목록이 비었으면(예: 지휘자가 있는 곡을 틀지 않음) '—'.
// 이름이 아니라 id 로 맞춘다(이름이 같은 다른 대상). 지난 학기가 없거나 받지 못하면(null), 또는
// 지난 학기에 선곡이 없으면(total_plays 0: KPI 아래의 말이 이미 그렇다고 한다) 칸을 두지 않는다.
/**
 * @param {{ labels: string[], values: number[], items: { id: number }[] }} current
 * @param {{ total_plays: number, values: number[], items: { id: number }[] } | null} previous
 * @param {string} nameHeader
 * @param {number} [limit]
 * @param {Set<number> | null} [firstIds]
 * @returns {import('./statTable.js').Table}
 */
export function rankChangeTable(current, previous, nameHeader, limit = 10, firstIds = null) {
	const table = rankTable(current, nameHeader);
	if (!previous || previous.total_plays === 0) return table;
	const empty = !previous.items.length;
	const complete = previous.items.length < limit;
	const ranks = competitionRanks(previous.values);
	const before = new Map(previous.items.map((item, i) => [item.id, ranks[i]]));
	return {
		...table,
		columns: [...table.columns, { name: '지난 학기', numeric: true }],
		rows: table.rows.map((row, i) => {
			const id = current.items[i]?.id;
			const rank = before.get(id);
			const outside = firstIds?.has(id) ? '첫 선곡' : complete ? '없음' : `${limit}위 밖`;
			return [...row, empty ? '—' : rank ? `${rank}위` : outside];
		})
	};
}

// rankChangeTable 의 지난 학기 칸 링크: 행마다, 그 칸이 순위('3위', '23위')면 href(통계의 지난 학기 표),
// 아니면('없음', '10위 밖', '첫 선곡', '—') null. 마지막 열이 '지난 학기'가 아니면(지난 학기 없음) [].
// shown(행마다 참·거짓, rankedWithin)을 주면 참인 행의 순위만 href 다: 지난 학기 표가 싣는 행(상위 100)에
// 든 대상만 링크가 그 행에 닿는다. '140위'처럼 그 밖의 순위는 outside(행마다 주소, 통계는 지난 학기의 그 대상의
// 선곡 기록)의 그 행이고, outside 가 없거나 그 행이 비면 글자.
/**
 * @param {import('./statTable.js').Table | null} table
 * @param {string} href
 * @param {boolean[] | null} [shown]
 * @param {(string | null | undefined)[] | null} [outside]
 * @returns {(string | null)[]}
 */
export function previousRankHrefs(table, href, shown = null, outside = null) {
	if (!table) return [];
	const last = table.columns.length - 1;
	if (table.columns[last]?.name !== '지난 학기') return [];
	return table.rows.map((row, i) => {
		if (!/^\d+위$/.test(String(row[last]))) return null;
		return !shown || shown[i] ? href : outside?.[i] ?? null;
	});
}

// 이번 목록(current)의 행마다, 그 대상(id)이 앞 학기 목록(previous)의 처음 cap 행에 드는지. 통계의 지난 학기
// 표는 cap(WORKS_LIMIT)행까지 싣는다(previousRankHrefs 의 shown). 앞 학기 목록이 없으면 [].
/**
 * @param {{ items: { id: number }[] } | null | undefined} current
 * @param {{ items: { id: number }[] } | null | undefined} previous
 * @param {number} cap
 * @returns {boolean[]}
 */
export function rankedWithin(current, previous, cap) {
	if (!current || !previous) return [];
	const shown = new Set(previous.items.slice(0, cap).map((item) => item.id));
	return current.items.map((item) => shown.has(item.id));
}

// 상위 10 표가 동점을 자르면 표 아래에 적는 말: 보인 마지막 행(shown 번째)과 횟수가 같은데 표에
// 들지 못한 행의 수. 예: '9회로 공동 8위인 작곡가가 1명 더 있습니다'. 순위는 순위 칸처럼 같은 횟수는
// 같은 순위(competitionRanks). 목록(envelope)이 cap 행까지 찼고 동점이 그 끝까지 이어지면 그 뒤가 더
// 있을 수 있으므로 '… 90명 이상'. 다만 그 동점이 1회이고 목록 전체의 행 수(total, 학기 결산이 요약에서
// 받는 '곡 212')를 알면 cap 뒤의 행도 모두 1회(가장 적은 횟수)이므로 수가 정확하다: '… 202곡 더 있습니다'
// (total − shown). 2회 이상의 동점은 cap 뒤에 1회 행이 섞일 수 있어 그대로 '… 이상'. total 이 수가 아니거나
// 목록의 행 수보다 작으면 쓰지 않는다. noun 은 조사까지('작곡가가', '곡이'), unit 은 세는 말('명', '곡', '곳').
// 잘린 동점이 없거나 목록이 없으면 ''.
/**
 * @param {{ values: number[] } | null | undefined} envelope
 * @param {number} shown
 * @param {number} cap
 * @param {string} noun
 * @param {string} unit
 * @param {number | null} [total]
 * @returns {string}
 */
export function tieNote(envelope, shown, cap, noun, unit, total = null) {
	const values = envelope?.values ?? [];
	if (shown < 1 || values.length <= shown) return '';
	const value = values[shown - 1];
	let end = shown;
	while (end < values.length && values[end] === value) end++;
	let hidden = end - shown;
	if (!hidden) return '';
	const rank = competitionRanks(values)[shown - 1];
	let more = '';
	if (end === values.length && values.length >= cap) {
		if (value === 1 && knownTotal(total, values.length)) hidden = total - shown;
		else more = ' 이상';
	}
	return `${formatCount(value)}회로 공동 ${rank}위인 ${noun} ${hidden.toLocaleString('ko-KR')}${unit}${more} 더 있습니다`;
}

// 목록 전체의 행 수(total)를 쓸 수 있는지: 유한한 수이고 받은 목록의 행 수(rows) 이상. 요약이 아직 없거나
// 실패했거나 그 수를 싣지 않으면(null, undefined) 거짓이라 tieNote·moreRowsText 는 cap 까지의 말을 쓴다.
/**
 * @param {unknown} total
 * @param {number} rows
 * @returns {total is number}
 */
function knownTotal(total, rows) {
	return typeof total === 'number' && Number.isFinite(total) && total >= rows;
}

// 상위 10 표보다 목록이 길 때 표 아래 링크('통계에서 모두 보기 (작곡가 30명)')의 괄호 안 말: 목록의 행 수.
// 목록(envelope)이 cap 행까지 찼으면 그 뒤가 더 있을 수 있으므로 '곡 100곡 이상'. 다만 목록 전체의 행 수
// (total, 학기 결산이 요약에서 받는 '곡 212')를 알면 그 수를 쓴다: '곡 212곡'. noun 은 조사 없이
// ('작곡가', '곡'), unit 은 세는 말('명', '곡', '곳'). 목록이 없거나 shown 행 이하면 ''.
/**
 * @param {{ values: number[] } | null | undefined} envelope
 * @param {number} shown
 * @param {number} cap
 * @param {string} noun
 * @param {string} unit
 * @param {number | null} [total]
 * @returns {string}
 */
export function moreRowsText(envelope, shown, cap, noun, unit, total = null) {
	const n = envelope?.values?.length ?? 0;
	if (n <= shown) return '';
	if (n >= cap && knownTotal(total, n)) return `${noun} ${total.toLocaleString('ko-KR')}${unit}`;
	if (n >= cap) return `${noun} ${cap.toLocaleString('ko-KR')}${unit} 이상`;
	return `${noun} ${n.toLocaleString('ko-KR')}${unit}`;
}

// 순위 차트(통계, 작곡가 페이지)가 마지막 막대에서 동점을 자르면 차트 아래에 적는 말(ChartCard 의 chartNote).
// tieNote 와 같은 말에, 잘린 행이 모두 표로 보기에 있으면 ' · 표로 보기에 모두 있습니다'를 붙인다.
// 목록이 cap 행까지 찼고 동점이 그 끝까지 이어지면('… 이상') 표도 거기서 끝나므로 붙이지 않는다.
// total 은 목록 전체의 행 수(카드의 rankCapNote 가 쓰는 요약의 수, '연주자 131명 중'): 주면 1회 동점이
// cap 끝까지 이어질 때 tieNote 처럼 정확한 수를 쓴다('… 119명 더 있습니다'). 그때도 표는 cap 에서 끝나므로
// 꼬리는 붙이지 않는다. 요약이 아직 없거나 실패했으면(null) 오늘의 '… 이상'.
// 잘린 동점이 없거나 목록이 없으면 ''.
/**
 * @param {{ values: number[], items: unknown[] } | null | undefined} envelope
 * @param {number} shown
 * @param {number} cap
 * @param {string} noun
 * @param {string} unit
 * @param {number | null} [total]
 * @returns {string}
 */
export function chartTieNote(envelope, shown, cap, noun, unit, total = null) {
	const note = tieNote(envelope, shown, cap, noun, unit, total);
	if (!note || !envelope) return note;
	const { values, items } = envelope;
	const cutAtCap = items.length >= cap && values[values.length - 1] === values[shown - 1];
	return cutAtCap ? note : `${note} · 표로 보기에 모두 있습니다`;
}

// 막대 툴팁의 셋째 줄(horizontalBarOption 의 notes): rankChangeTable 의 지난 학기 칸을 그대로
// '지난 학기 3위'·'지난 학기 없음'처럼, '—'(지난 학기 목록이 비었음)이면 ''. 지난 학기 칸이 없으면 null(툴팁 그대로).
// 표에서 읽으므로 툴팁과 표로 보기가 늘 같은 말을 한다.
/**
 * @param {import('./statTable.js').Table | null | undefined} table
 * @returns {string[] | null}
 */
export function rankNotes(table) {
	if (!table || table.columns[table.columns.length - 1]?.name !== '지난 학기') return null;
	return table.rows.map((row) => {
		const cell = row[row.length - 1];
		return cell === '—' ? '' : `지난 학기 ${cell}`;
	});
}

// 처음 튼 목록(stats/firsts)의 id 모음(rankChangeTable 의 firstIds). 받지 못했으면 null.
/**
 * @param {{ items: { id: number }[] } | null | undefined} firsts
 * @returns {Set<number> | null}
 */
export function firstIdSet(firsts) {
	return firsts ? new Set(firsts.items.map((item) => item.id)) : null;
}

// 처음 튼 작곡가·곡(stats/firsts): 이름, 처음 튼 날, 이 학기 횟수(백엔드 순서 = 처음 튼 날 순).
// 날짜는 작곡가 페이지의 곡 표처럼 수치 칸(내용만큼, 오른쪽 정렬)이다.
/**
 * @param {{ items: { name: string, count: number, first_played: string }[] }} firsts
 * @param {string} nameHeader
 * @returns {import('./statTable.js').Table}
 */
export function firstsTable(firsts, nameHeader) {
	return {
		columns: [
			{ name: nameHeader },
			{ name: '처음 튼 날', numeric: true },
			{ name: '횟수', numeric: true }
		],
		rowHeader: 0,
		rows: firsts.items.map((item) => [item.name, item.first_played, formatCount(item.count)])
	};
}

// 월별 선곡: 다양성 응답(bucket=month)의 timeline 으로 달마다 선곡 수와 곡 수(오래된 달부터. 선곡이 없는
// 달은 fillMonths 가 0 으로 채운다). 오늘이 든 달은 통계의 차트처럼 '2026-11 (진행 중)' 이다(timelineView).
// 응답이 없거나 선곡이 있는 달이 없으면 null.
/**
 * @param {{ filters?: { bucket?: string, end?: string | null },
 *   timeline: { labels: string[], plays: number[], distinct_works: number[] } } | null | undefined} envelope
 * @param {string} [today] YYYY-MM-DD
 * @returns {import('./statTable.js').Table | null}
 */
export function monthlyTable(envelope, today = '') {
	if (!envelope?.timeline?.labels.length) return null;
	const { labels, plays, distinct_works } = envelope.timeline;
	return seriesTable(timelineView({ filters: envelope.filters, labels }, today).labels, '월', [
		{ name: '선곡', values: plays },
		{ name: '곡', values: distinct_works }
	]);
}

// fillMonths 가 한 번에 늘어놓는 달의 상한. 학기는 4~6달 남짓이다.
const FILL_LIMIT = 12;

// 'YYYY-MM' 의 다음 달(12 월 다음은 이듬해 1 월).
/** @param {string} label */
function nextMonth(label) {
	const [year, month] = label.split('-').map(Number);
	return month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, '0')}`;
}

// 월별 선곡의 빈 달: 백엔드는 선곡이 있는 달만 보내므로, 첫 선곡과 마지막 선곡 사이의 빈 달을 0 으로 채운다.
// 진행 중인 학기(filters.end 가 없거나 오늘 이후)는 통계의 선곡 추이(padRunning)처럼 학기의 첫 달(filters.start 가
// 든 달)부터 오늘이 든 달까지 잇는다. 끝난 학기는 앞뒤에 빈 달을 붙이지 않는다(방학 달이 생기지 않는다).
// 빈 달의 plays·distinct_works 는 0, timeline 의 다른 배열(era_evenness·genre_evenness 등)은 null 이다.
// labels 와 그 배열들만 늘고 filters·total_plays·summary 는 그대로다. 응답이 없거나 빈 응답, bucket 이 month 가
// 아니거나 filters.start 가 날짜가 아니거나, 읽을 수 없는(또는 차례가 어긋난) 라벨, 길이가 다른 배열, FILL_LIMIT
// 를 넘는 달, 채울 달이 없으면 받은 응답을 그대로 돌려준다.
/**
 * @template {{ filters?: { bucket?: string, start?: string | null, end?: string | null },
 *   timeline: { labels: string[], plays: number[], distinct_works: number[] } } | null | undefined} E
 * @param {E} envelope stats/diversity 응답
 * @param {string} [today] YYYY-MM-DD
 * @returns {E}
 */
export function fillMonths(envelope, today = '') {
	const labels = envelope?.timeline?.labels;
	const filters = envelope?.filters;
	if (!envelope || !Array.isArray(labels) || !labels.length) return envelope;
	if (filters?.bucket !== 'month' || !filters.start || !isIsoDate(filters.start)) return envelope;
	if (!labels.every((label, i) => bucketRange('month', label) && (!i || labels[i - 1] < label)))
		return envelope;
	/** @type {Record<string, unknown>} */
	const timeline = envelope.timeline;
	const arrays = Object.keys(timeline).filter(
		(key) => key !== 'labels' && Array.isArray(timeline[key])
	);
	if (arrays.some((key) => /** @type {unknown[]} */ (timeline[key]).length !== labels.length))
		return envelope;
	let first = labels[0];
	let last = /** @type {string} */ (labels.at(-1));
	const running =
		isIsoDate(today) && filters.start <= today && (!filters.end || filters.end >= today);
	if (running) {
		const startMonth = filters.start.slice(0, 7);
		const todayMonth = today.slice(0, 7);
		if (startMonth < first) first = startMonth;
		if (todayMonth > last) last = todayMonth;
	}
	/** @type {string[]} */
	const months = [];
	for (let label = first; label <= last; label = nextMonth(label)) {
		if (months.push(label) > FILL_LIMIT) return envelope;
	}
	if (months.length === labels.length) return envelope;
	const at = new Map(labels.map((label, i) => [label, i]));
	const filled = Object.fromEntries(
		arrays.map((key) => {
			const values = /** @type {unknown[]} */ (timeline[key]);
			const empty = key === 'plays' || key === 'distinct_works' ? 0 : null;
			return [key, months.map((label) => (at.has(label) ? values[at.get(label) ?? 0] : empty))];
		})
	);
	return /** @type {E} */ ({
		...envelope,
		timeline: { ...timeline, ...filled, labels: months }
	});
}
