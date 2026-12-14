// 통계의 '처음 튼 작곡가·곡'(stats/firsts): 클럽 전체에서 처음 튼 날이 보기의 기간에 드는 작곡가·곡.

import { CURRENT, ALL, CUSTOM, isIsoDate } from './statPeriod.js';
import { historyHref } from './playHistory.js';
import { DRILL_CARDS } from './statDrill.js';

// 기간의 시작이 있는가. stats/firsts 는 시작(start)이 있을 때만 '그 뒤에 처음 튼 것'으로 거르고,
// 없으면 지금까지 튼 모든 작곡가·곡을 준다. 그래서 시작이 없는 보기(전체 기간, 시작을 비운 직접 지정)는
// 묻지 않는다. 이번 학기는 통계가 시작 날짜를 보낼 때만(buildQuery), 학기는 언제나 시작이 있다.
/** @param {{ period: string, start?: string }} view */
export function hasPeriodStart({ period, start = '' }) {
	if (period === CURRENT || period === CUSTOM) return Boolean(start);
	return period !== ALL;
}

// 카드 부제(표의 설명): '2025-2학기 · 전체 · 클럽에서 처음 튼 곡 18곡'. 불러오는 동안(firsts 가 없으면)
// 개수를 붙이지 않는다. 학기를 고르면 앞 학기의 같은 목록(previous)의 개수를 덧붙인다:
// '… 18곡 · 지난 학기 12곡'. 앞 학기가 없거나 아직 없거나 실패했으면 붙이지 않는다.
/**
 * @param {string} viewLabel
 * @param {{ items: unknown[] } | null | undefined} firsts
 * @param {string} noun
 * @param {string} unit
 * @param {{ items: unknown[] } | null | undefined} [previous]
 */
export function firstsSubtitle(viewLabel, firsts, noun, unit, previous = null) {
	const before =
		firsts && previous
			? ` · 지난 학기 ${previous.items.length.toLocaleString('ko-KR')}${unit}`
			: '';
	const count = firsts ? ` ${firsts.items.length.toLocaleString('ko-KR')}${unit}${before}` : '';
	const text = `클럽에서 처음 튼 ${noun}${count}`;
	return viewLabel.trim() ? `${viewLabel.trim()} · ${text}` : text;
}

// 목록을 불러왔는데 비었을 때 카드의 자리 문구: '처음 튼 곡 — 이 기간에는 없습니다'. 표가 없으면 부제도
// 보이지 않으므로, 앞 학기의 같은 목록(previous)이 있으면 그 개수를 여기에 덧붙인다:
// '… · 지난 학기 12곡'. 앞 학기가 없거나 아직 없거나 실패했으면 붙이지 않는다.
/**
 * @param {string} title
 * @param {string} unit
 * @param {{ items: unknown[] } | null | undefined} [previous]
 */
export function firstsEmptyText(title, unit, previous = null) {
	const before = previous
		? ` · 지난 학기 ${previous.items.length.toLocaleString('ko-KR')}${unit}`
		: '';
	return `${title} — 이 기간에는 없습니다${before}`;
}

// 한 섹션의 카드가 모두 불러왔는데 모두 비었을 때 카드 대신 섹션 제목 아래 한 줄:
// '이 기간에는 처음 튼 작곡가도 곡도 없습니다 · 지난 학기 작곡가 3명, 곡 3곡'. 지난 학기 부분은 카드마다의
// firstsEmptyText 와 같은 앞 학기 목록(previous)으로 쓰고(0 도 쓴다), 하나라도 없거나 아직 없거나 실패했으면
// 통째로 붙이지 않는다. names: '작곡가도 곡도' | '연주자·지휘자·오케스트라가'.
/**
 * @param {string} names
 * @param {{ label: string, unit: string, previous?: { items: unknown[] } | null }[]} parts
 */
export function firstsNoneText(names, parts) {
	const text = `이 기간에는 처음 튼 ${names} 없습니다`;
	if (!parts.length || parts.some((part) => !part.previous)) return text;
	const counts = parts.map(
		({ label, unit, previous }) =>
			`${label} ${(previous?.items.length ?? 0).toLocaleString('ko-KR')}${unit}`
	);
	return `${text} · 지난 학기 ${counts.join(', ')}`;
}

// 기록의 첫 학기(앞 학기가 없는 학기)에는 튼 것이 모두 '처음'이라 처음 튼 표가 순위 카드를 되풀이할 뿐이다.
// 그때 한 섹션의 카드 대신 섹션 제목 아래 한 줄:
// '기록의 첫 학기라 이 학기에 튼 작곡가 1명·곡 1곡이 모두 처음 튼 것입니다'. 목록(firsts)마다 그 수가
// 같은 보기의 요약 수(total, stats/summary 의 composers·works·players·conductors·orchestras)와 같을 때만 쓴다.
// 목록이나 요약이 없거나(불러오는 중·실패) 수가 하나라도 다르거나 0 이면 null(카드가 그대로 있다).
/**
 * @param {{ label: string, unit: string, firsts?: { items: unknown[] } | null, total?: unknown }[]} parts
 * @returns {string | null}
 */
export function firstsAllNewText(parts) {
	if (!parts.length) return null;
	const same = parts.every(
		({ firsts, total }) =>
			Array.isArray(firsts?.items) &&
			typeof total === 'number' &&
			total > 0 &&
			firsts.items.length === total
	);
	if (!same) return null;
	const counts = parts.map(
		({ label, unit, total }) => `${label} ${Number(total).toLocaleString('ko-KR')}${unit}`
	);
	return `기록의 첫 학기라 이 학기에 튼 ${counts.join('·')}이 모두 처음 튼 것입니다`;
}

// 작곡가 페이지: 이 기간에 튼 이 작곡가의 곡이 모두 클럽에서 처음 튼 곡이면(작곡가를 처음 튼 학기라면 늘 그렇다)
// 처음 튼 곡 표는 위의 많이 튼 곡 표를 되풀이할 뿐이라, 카드 대신 한 줄:
// '이 기간에 튼 곡 3곡이 모두 클럽에서 처음 튼 곡입니다'. 목록(firsts, stats/firsts?kind=work)의 수가
// 같은 보기의 요약 곡 수(total, stats/summary 의 works)와 같을 때만 쓴다. 목록이나 요약이 없거나
// (불러오는 중·실패) 곡 수가 0 이거나 수가 다르면 null(카드가 그대로 있다).
/**
 * @param {{ items: unknown[] } | null | undefined} firsts
 * @param {unknown} total
 * @returns {string | null}
 */
export function firstWorksAllNewText(firsts, total) {
	if (!Array.isArray(firsts?.items) || typeof total !== 'number' || !(total > 0)) return null;
	if (firsts.items.length !== total) return null;
	return `이 기간에 튼 곡 ${total.toLocaleString('ko-KR')}곡이 모두 클럽에서 처음 튼 곡입니다`;
}

// 카드의 '많이 튼 순': 같은 목록을 횟수가 많은 것부터. 횟수가 같으면 받은 순서(처음 튼 날, 이름 순)를
// 지킨다(정렬은 안정적이다). 받은 목록은 바꾸지 않는다. 표와 이름의 링크는 모두 items 에서 만든다.
/**
 * @template {{ count: number }} T
 * @param {{ items: T[] } | null | undefined} firsts
 * @returns {{ items: T[] } | null}
 */
export function byCount(firsts) {
	if (!firsts) return null;
	return { ...firsts, items: [...firsts.items].sort((a, b) => b.count - a.count) };
}

// stats/firsts 의 kind → 선곡 기록의 id 파라미터. 연주자·지휘자·오케스트라는 drill-down 과 같다(DRILL_CARDS).
/** @type {Record<string, string>} */
const FIRST_DAY_PARAMS = {
	composer: 'composer_id',
	work: 'music_id',
	player: DRILL_CARDS.soloists.param,
	conductor: DRILL_CARDS.conductors.param,
	orchestra: DRILL_CARDS.orchestras.param
};

// 표의 처음 튼 날 → 그 하루, 그 작곡가(composer_id)·곡(music_id)·연주자(player_id)·지휘자(conductor_id)·
// 오케스트라(orchestra_id)의 선곡 기록(kind: 'composer' | 'work' | 'player' | 'conductor' | 'orchestra').
// 처음 튼 날은 클럽 전체의 첫 선곡일이라 지기를 두면 그 선곡이 빠질 수 있으므로, 지기 없이(전체) 연다.
// kind 를 모르거나 id 가 양의 정수가 아니거나 날짜가 YYYY-MM-DD 가 아니면 null(글자 그대로).
/**
 * @param {string} kind
 * @param {unknown} id
 * @param {unknown} date
 * @returns {string | null}
 */
export function firstDayHref(kind, id, date) {
	const param = Object.prototype.hasOwnProperty.call(FIRST_DAY_PARAMS, kind)
		? FIRST_DAY_PARAMS[kind]
		: null;
	if (!param || !Number.isSafeInteger(id) || Number(id) <= 0) return null;
	if (typeof date !== 'string' || !isIsoDate(date)) return null;
	return historyHref({
		period: CUSTOM,
		start: date,
		end: date,
		q: '',
		userId: null,
		includeMentees: false,
		requested: '',
		targets: [{ param, id: String(id) }]
	});
}

// 곡 표(statDrill.js 의 drillWorksTable, composerStats.js 의 composerWorksTable: 순위·곡·횟수·처음·마지막
// [·지난 학기])의 처음(3)·마지막(4) 칸 → 그 하루, 그 곡의 선곡 기록(DataTable 의 cellLinks, firstDayHref).
/**
 * @param {{ id: unknown, first_played?: unknown, last_played?: unknown }[]} items
 * @returns {Record<number, { hrefs: (string | null)[], title: string }>}
 */
export function workDateLinks(items) {
	return {
		3: {
			hrefs: items.map((item) => firstDayHref('work', item.id, item.first_played)),
			title: '이 날 처음 튼 선곡 보기'
		},
		4: {
			hrefs: items.map((item) => firstDayHref('work', item.id, item.last_played)),
			title: '이 날 마지막으로 튼 선곡 보기'
		}
	};
}
