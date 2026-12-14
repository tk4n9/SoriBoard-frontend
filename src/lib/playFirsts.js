// 선곡 기록의 '첫 선곡' 표시(#452): 클럽이 그 곡을 처음 튼 선곡. 통계의 처음 튼 곡과 같은 사실이라(stats/firsts)
// 목록의 지기·신청곡·시대·요일·타임·검색어·음반 필터와 상관없다. 받은 쪽(첫 쪽, '더 보기', '모두 보기'의 쪽)마다
// 그 쪽의 가장 이른 날 ~ 가장 늦은 날을 기간으로만 묻는다: 처음 튼 날이 그 기간에 들고 그 기간에 튼 곡이 모두 온다.

import { isIsoDate } from './statPeriod.js';

/** @typedef {{ id: number, date?: unknown, music_id?: unknown }} FirstsRow */

// 한 쪽의 행 → stats/firsts 쿼리(kind=work, start, end). 다른 파라미터는 보내지 않는다: 지기 필터 등이 클럽의
// 첫 선곡을 가리면 안 된다. 날짜가 YYYY-MM-DD 인 행이 없으면 null(묻지 않는다). 행의 순서(최근 순·오래된 순)와
// 상관없다.
/**
 * @param {FirstsRow[] | null | undefined} rows
 * @returns {URLSearchParams | null}
 */
export function firstsWindowParams(rows) {
	let start = '';
	let end = '';
	for (const row of rows ?? []) {
		const date = row?.date;
		if (typeof date !== 'string' || !isIsoDate(date)) continue;
		if (!start || date < start) start = date;
		if (!end || date > end) end = date;
	}
	if (!start) return null;
	return new URLSearchParams({ kind: 'work', start, end });
}

// 표시할 선곡 id. 곡(music_id)이 known 에 있고 그 선곡의 날짜가 그 곡의 처음 튼 날과 같을 때만. 처음 튼 날은
// 날짜라서, 클럽이 첫날 그 곡을 두 번 틀었으면 두 선곡이 다 표시된다. 같은 곡의 뒤 선곡은 표시하지 않는다.
/**
 * @param {FirstsRow[] | null | undefined} rows
 * @param {Map<number, string>} known 곡 id → 처음 튼 날(YYYY-MM-DD)
 * @returns {Set<number>}
 */
export function firstPlayIds(rows, known) {
	/** @type {Set<number>} */
	const ids = new Set();
	for (const row of rows ?? []) {
		const musicId = row?.music_id;
		if (typeof musicId !== 'number') continue;
		const first = known.get(musicId);
		if (first !== undefined && row.date === first) ids.add(row.id);
	}
	return ids;
}

// 받은 stats/firsts 답(items: { id, first_played })을 known 에 더한 새 Map. id 가 양의 정수가 아니거나 처음 튼 날이
// YYYY-MM-DD 가 아닌 항목, 모양이 다른 답은 건너뛴다. known 은 바꾸지 않는다.
/**
 * @param {Map<number, string>} known
 * @param {unknown} answer
 * @returns {Map<number, string>}
 */
export function mergeFirsts(known, answer) {
	const merged = new Map(known);
	const items = /** @type {{ items?: unknown }} */ (answer ?? {}).items;
	if (!Array.isArray(items)) return merged;
	for (const item of items) {
		const id = item?.id;
		const first = item?.first_played;
		if (!Number.isSafeInteger(id) || id <= 0) continue;
		if (typeof first !== 'string' || !isIsoDate(first)) continue;
		merged.set(id, first);
	}
	return merged;
}
