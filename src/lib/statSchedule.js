// 통계의 요일별·타임별 선곡(stats/weekdays/, stats/slots/). 백엔드는 선곡이 있는 요일·타임만 준다:
// 빈 요일·타임이 차트에서 사라져 틈이 가려지지 않도록 0 으로 채운다.
// 응답: { filters, total_plays, labels, values, items: [{ id, name, count, sessions }] }.
// count 는 선곡 수, sessions 는 그 선곡이 든 타임의 수(서로 다른 날짜·타임)다.
// 막대와 표의 횟수는 그 요일·타임의 선곡 기록(?weekday=·?slot=, 같은 id)을 연다(scheduleHistoryLinks).
import { formatCount, formatShare, sharePercents, SHARE_PRECISION } from './statTable.js';
import { formatChange, mergeLabels } from './semesterReport.js';
import { historyHref } from './playHistory.js';

// 요일의 id 는 0 = 월 … 6 = 일(백엔드, TimetableUnit.day 와 같다).
const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'];
// 하루의 타임 번호로 믿을 만한 가장 큰 수. 그보다 크거나 정수가 아닌 id 는 채우지 않는다(받은 그대로).
const MAX_SLOT = 24;

const AXES = {
	// 월–금은 늘 보이고, 토·일은 그날(토는 일요일까지) 선곡이 있을 때만 보인다.
	weekday: { min: 0, max: 6, first: 0, shown: 5, name: (id) => WEEKDAYS[id] },
	// 1타임부터 선곡이 있는 가장 늦은 타임까지.
	slot: { min: 1, max: MAX_SLOT, first: 1, shown: 0, name: (id) => `${id}타임` }
};

/**
 * 응답 → 빈 칸을 0 으로 채운 labels·values 와 나란한 sessions(타임 수)·ids(요일·타임의 id, 채운 칸도). 다른 키(filters, total_plays,
 * items)는 그대로 두므로 subtitleFor 등이 stats/eras 처럼 읽는다. null·undefined 는 그대로 돌려준다.
 * @template {{ labels?: string[], values?: number[], items?: { id: number, name: string, count: number, sessions: number }[] } | null | undefined} T
 * @param {T} answer
 * @param {'weekday' | 'slot'} axis
 */
export function scheduleView(answer, axis) {
	if (!answer) return answer;
	const items = answer.items ?? [];
	const spec = AXES[axis];
	const valid = items.every(
		(item) => Number.isInteger(item.id) && item.id >= spec.min && item.id <= spec.max
	);
	if (!valid) {
		// 알 수 없는 id: 채우지 않고 받은 그대로 그린다.
		return {
			...answer,
			labels: answer.labels ?? items.map((item) => item.name),
			values: answer.values ?? items.map((item) => item.count),
			sessions: items.map((item) => item.sessions),
			ids: items.map((item) => item.id)
		};
	}
	if (!items.length) return { ...answer, labels: [], values: [], sessions: [], ids: [] };
	const byId = new Map(items.map((item) => [item.id, item]));
	const last = Math.max(spec.first + spec.shown - 1, ...items.map((item) => item.id));
	/** @type {string[]} */
	const labels = [];
	/** @type {number[]} */
	const values = [];
	/** @type {number[]} */
	const sessions = [];
	/** @type {number[]} */
	const ids = [];
	for (let id = spec.first; id <= last; id++) {
		const item = byId.get(id);
		labels.push(item?.name ?? spec.name(id));
		values.push(item?.count ?? 0);
		sessions.push(item?.sessions ?? 0);
		ids.push(id);
	}
	return { ...answer, labels, values, sessions, ids };
}

// 막대(view 의 순서) 또는 표의 행(labels, 지난 학기에만 있는 행이 끼면 다르다)마다 → 같은 기간·지기·시대·신청곡에서
// 그 요일(?weekday=)·타임(?slot=)의 선곡 기록. 백엔드는 plays/ 를 stats/weekdays·slots 와 같이 세므로 선곡 기록의
// '총 N곡'이 막대와 같다. 0곡(채운 0 막대, 보기에 없는 행)이나 알 수 없는 id 는 null(열 것이 없다).
/**
 * @param {import('./playHistory.js').HistoryFilter} filter
 * @param {{ labels: string[], values: number[], ids?: number[] } | null | undefined} view scheduleView 의 보기
 * @param {'weekday' | 'slot'} axis
 * @param {string[]} [labels]
 * @returns {(string | null)[]}
 */
export function scheduleHistoryLinks(filter, view, axis, labels = view?.labels ?? []) {
	if (!view) return [];
	const spec = AXES[axis];
	const index = new Map(view.labels.map((label, i) => [label, i]));
	return labels.map((label) => {
		const i = index.get(label);
		if (i === undefined || !(view.values[i] > 0)) return null;
		const id = view.ids?.[i];
		if (!Number.isInteger(id) || id < spec.min || id > spec.max) return null;
		return historyHref({ ...filter, [axis]: String(id) });
	});
}

// 학기 결산의 요일별·타임별 선곡: 이 학기와 지난 학기의 짝(loadWithPrevious)을 둘 다 0 으로 채운다
// (semesterReport.js 의 eraPair·genrePair 처럼). 지난 학기에만 튼 요일·타임도 그 쪽에 있어 표(mixTable)의
// 행이 된다. previousError·retryingPrevious 는 그대로 두고, 지난 학기가 없으면(null) null, 짝이 없으면 그대로.
/**
 * @template {{ current: any, previous: any } | null | undefined} P
 * @param {P} pair
 * @param {'weekday' | 'slot'} axis
 * @returns {P}
 */
export function schedulePair(pair, axis) {
	if (!pair) return pair;
	return {
		...pair,
		current: scheduleView(pair.current, axis),
		previous: pair.previous ? scheduleView(pair.previous, axis) : null
	};
}

// 타임당 곡: 그 요일·타임에 든 타임 하나에 몇 곡을 틀었는지(소수 한 자리). 타임이 없으면 '—'.
/**
 * @param {number} count
 * @param {number | undefined} sessions
 */
const perSession = (count, sessions) => (sessions > 0 ? (count / sessions).toFixed(1) : '—');

/**
 * 표로 보기·CSV: 요일(타임) · 횟수 · 비율 · 타임 수 · 타임당 곡. 행은 요일·타임 순이므로 첫 열은
 * ordered: 머리줄로 정렬하면 가나다(금 목 수 월…)가 아니라 이 순서(월…일, 1타임…)와 그 역순이다.
 * 비율은 shareTable 처럼 최대 잔여 방식(소수 한 자리, 합계 100%).
 * previous(앞 학기의 같은 보기, scheduleView 로 채운 것)에 선곡이 있으면 비율 뒤에 지난 학기 · 변화를
 * 둔다(semesterReport.js 의 mixTable 처럼: 비율은 학기마다 따로, 변화는 보이는 두 비율의 차이). 행은 두 학기를
 * 합친 요일·타임이고, 지난 학기에만 있는 행은 이 기간에 0곡·0타임이다. 앞 학기가 없거나(null) 선곡이 없으면
 * 지난 학기 두 칸 없이 그대로다.
 * @param {{ labels: string[], values: number[], sessions?: number[] }} view
 * @param {string} nameHeader
 * @param {{ labels: string[], values: number[] } | null} [previous]
 * @returns {import('./statTable.js').Table}
 */
export function scheduleTable({ labels, values, sessions = [] }, nameHeader, previous = null) {
	const shares = sharePercents(values, SHARE_PRECISION);
	const before = previous && shareByLabel(previous);
	/** @type {import('./statTable.js').Column[]} */
	const columns = [
		{ name: nameHeader, ordered: true },
		{ name: '횟수', numeric: true },
		{ name: '비율', numeric: true },
		{ name: '타임 수', numeric: true },
		{ name: '타임당 곡', numeric: true }
	];
	if (!before) {
		return {
			columns,
			rowHeader: 0,
			rows: labels.map((label, i) => [
				label,
				formatCount(values[i]),
				formatShare(shares[i]),
				formatCount(sessions[i]),
				perSession(values[i], sessions[i])
			])
		};
	}
	columns.splice(3, 0, { name: '지난 학기', numeric: true }, { name: '변화', numeric: true });
	const index = new Map(labels.map((label, i) => [label, i]));
	return {
		columns,
		rowHeader: 0,
		rows: mergeLabels(labels, previous.labels).map((label) => {
			const i = index.get(label);
			const [count, share, held] =
				i === undefined ? [0, 0, 0] : [values[i], shares[i], sessions[i]];
			const was = before.get(label) ?? 0;
			return [
				label,
				formatCount(count),
				formatShare(share),
				formatShare(was),
				formatChange(share - was),
				formatCount(held),
				perSession(count, held)
			];
		})
	};
}

// 앞 학기의 이름 → 비율(소수 한 자리, 합계 100). 선곡이 없으면 null(지난 학기 칸을 두지 않는다).
/** @param {{ labels: string[], values: number[] }} view */
function shareByLabel({ labels, values }) {
	if (values.reduce((sum, v) => sum + (v || 0), 0) === 0) return null;
	const shares = sharePercents(values, SHARE_PRECISION);
	return new Map(labels.map((label, i) => [label, shares[i]]));
}
