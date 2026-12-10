// 통계 개인 범위의 '취향' 카드: 이 지기가 클럽보다 눈에 띄게 많이 튼 작곡가.
// 같은 기간의 stats/composers 응답 두 개(많이 튼 작곡가 카드가 부르는 지기의 것과, 지기를 뺀 클럽 전체의 것)를
// 견준다. 지기의 것은 백엔드의 상한(WORKS_LIMIT, 100)까지, 클럽의 것은 모두(limit=all) 부른다.
// 배율 = (지기의 선곡 / 지기의 전체 선곡) ÷ (클럽의 선곡 / 클럽의 전체 선곡).
import { formatCount, formatShare, competitionRanks } from './statTable.js';
import { WORKS_LIMIT, drillItemIndex } from './statDrill.js';

// 지기가 적어도 이만큼 틀어야 하고(우연한 한두 곡은 빼고), 배율이 이 이상이어야 한다.
export const TASTE_MIN_PLAYS = 3;
export const TASTE_MIN_RATIO = 1.5;
// 카드에 보이는 작곡가 수(지휘자·오케스트라 카드와 같다).
export const TASTE_LIMIT = 10;
// 선곡은 있는데 해당하는 작곡가가 없을 때 빈 카드가 '데이터가 없습니다' 대신 보이는 까닭.
export const TASTE_EMPTY = `${TASTE_MIN_PLAYS}번 이상 튼 작곡가 가운데 클럽보다 ${TASTE_MIN_RATIO}배 이상 자주 튼 작곡가가 없습니다`;

/** @typedef {{ id: number, name: string, count: number }} Item */
/** @typedef {{ filters?: any, total_plays: number, items: Item[] }} Envelope */
/**
 * @typedef {{ id: number, name: string, count: number, clubCount: number,
 *   share: number, clubShare: number, ratio: number }} TasteItem
 */
/**
 * @typedef {{ filters?: any, total_plays: number, labels: string[], values: number[],
 *   items: TasteItem[], skipped: number }} TasteView
 */

// 배율은 소수 한 자리로(막대와 그 이름표, 표의 '배율').
/** @param {number} ratio */
const roundRatio = (ratio) => Math.round(ratio * 10) / 10;
/** @param {number} ratio */
export const formatRatio = (ratio) => `${roundRatio(ratio).toFixed(1)}배`;

// 지기의 응답과 클럽의 응답 → 취향 카드의 봉투. 배율이 높은 순, 같으면 지기가 많이 튼 순, 이름 순.
// 클럽의 목록은 모두(limit=all)라 지기가 같은 보기에서 튼 작곡가를 다 담는다. 그래도 목록에 없는 작곡가(어긋난
// 데이터)는 견줄 수 없으므로 빼고 skipped 로 센다.
/**
 * @param {Envelope} mine
 * @param {Envelope} club
 * @param {{ minPlays?: number, minRatio?: number, limit?: number }} [options]
 * @returns {TasteView}
 */
export function tasteComposers(
	mine,
	club,
	{ minPlays = TASTE_MIN_PLAYS, minRatio = TASTE_MIN_RATIO, limit = TASTE_LIMIT } = {}
) {
	const total = mine.total_plays;
	const clubTotal = club.total_plays;
	const clubCounts = new Map(club.items.map((item) => [item.id, item.count]));
	/** @type {TasteItem[]} */
	const found = [];
	let skipped = 0;
	if (total > 0 && clubTotal > 0) {
		for (const { id, name, count } of mine.items) {
			if (count < minPlays) continue;
			const clubCount = clubCounts.get(id);
			if (!clubCount) {
				skipped++;
				continue;
			}
			const share = count / total;
			const clubShare = clubCount / clubTotal;
			// 정수끼리 곱한 뒤 한 번만 나눈다: 비중끼리 나누면 딱 1.5배가 1.4999…가 되기도 한다.
			const ratio = (count * clubTotal) / (total * clubCount);
			if (ratio >= minRatio) found.push({ id, name, count, clubCount, share, clubShare, ratio });
		}
	}
	found.sort(
		(a, b) =>
			b.ratio - a.ratio ||
			b.count - a.count ||
			(a.name < b.name ? -1 : a.name > b.name ? 1 : 0) ||
			a.id - b.id
	);
	const items = found.slice(0, limit);
	return {
		filters: mine.filters,
		total_plays: total,
		labels: items.map((item) => item.name),
		values: items.map((item) => roundRatio(item.ratio)),
		items,
		skipped
	};
}

// 취향의 작곡가마다 지난 학기의 배율: 같은 계산(지기의 비중 ÷ 클럽의 비중, 정수끼리 먼저)을 앞 학기의
// 응답 둘(지기의 작곡가, 지기를 뺀 클럽의 작곡가, 둘 다 limit 까지)로 한다. 이번 학기의 3번 하한은 두지 않는다.
// 칸은 '1.2배', 지기가 그 학기에 틀지 않았으면(목록이 limit 보다 짧아 잘리지 않았는데 없으면) '없음',
// 견줄 수 없으면 '—': 잘린 목록(지기 또는 클럽)에 없거나, 클럽이 그 학기에 튼 곡이 없을 때.
// ratio 는 CSV 의 수(없음·— 은 null).
// 앞 학기의 응답 하나라도 없으면(앞 학기가 없거나, 불러오는 중이거나 실패), 또는 지기가 그 학기에 튼 곡이
// 없으면(KPI 아래의 말이 이미 그렇다고 한다, rankChangeTable 처럼) null: 카드는 지난 학기 없이 그대로다.
/** @typedef {{ cell: string, ratio: number | null }} TastePrevious */
/**
 * @param {TasteView | null | undefined} view
 * @param {Envelope | null | undefined} previousMine
 * @param {Envelope | null | undefined} previousClub
 * @param {number} [limit]
 * @returns {TastePrevious[] | null}
 */
export function tastePrevious(view, previousMine, previousClub, limit = WORKS_LIMIT) {
	if (!view || !previousMine || !previousClub || previousMine.total_plays === 0) return null;
	const total = previousMine.total_plays;
	const clubTotal = previousClub.total_plays;
	const mine = new Map(previousMine.items.map((item) => [item.id, item.count]));
	const club = new Map(previousClub.items.map((item) => [item.id, item.count]));
	const complete = previousMine.items.length < limit;
	return view.items.map(({ id }) => {
		const count = mine.get(id);
		const clubCount = club.get(id);
		if (!(total > 0) || !(clubTotal > 0)) return { cell: '—', ratio: null };
		if (!count) return { cell: complete ? '없음' : '—', ratio: null };
		if (!clubCount) return { cell: '—', ratio: null };
		const ratio = (count * clubTotal) / (total * clubCount);
		return { cell: formatRatio(ratio), ratio };
	});
}

// '표로 보기': 순위(보이는 배율이 같으면 같은 순위), 작곡가, 지기의 횟수와 비중, 클럽의 비중, 배율.
// previous(tastePrevious)가 있으면 맨 뒤에 '지난 학기' 열('1.2배', '없음', '—'), 많이 튼 표들처럼.
/**
 * @param {TasteView} view
 * @param {TastePrevious[] | null} [previous]
 * @returns {import('./statTable.js').Table}
 */
export function tasteTable({ items, values }, previous = null) {
	const ranks = competitionRanks(values);
	return {
		columns: [
			{ name: '순위', numeric: true },
			{ name: '작곡가' },
			{ name: '횟수', numeric: true },
			{ name: '지기 비중', numeric: true },
			{ name: '클럽 비중', numeric: true },
			{ name: '배율', numeric: true },
			...(previous ? [{ name: '지난 학기', numeric: true }] : [])
		],
		rowHeader: 1,
		rows: items.map((item, i) => [
			String(ranks[i]),
			item.name,
			formatCount(item.count),
			formatShare(item.share * 100),
			formatShare(item.clubShare * 100),
			formatRatio(item.ratio),
			...(previous ? [previous[i]?.cell ?? '—'] : [])
		])
	};
}

// 막대 툴팁의 한 줄(1위부터): 배율이 무엇을 견준 것인지. '지기 30.0% · 클럽 10.0% (45번)'.
// previous 가 있으면 ' · 지난 학기 1.2배'·' · 지난 학기 없음'을 붙인다('—'이면 붙이지 않는다, rankNotes 처럼).
/**
 * @param {TasteView} view
 * @param {TastePrevious[] | null} [previous]
 * @returns {string[]}
 */
export function tasteBarNotes({ items }, previous = null) {
	return items.map((item, i) => {
		const note = `지기 ${formatShare(item.share * 100)} · 클럽 ${formatShare(item.clubShare * 100)} (${formatCount(item.count)}번)`;
		const cell = previous?.[i]?.cell;
		return cell && cell !== '—' ? `${note} · 지난 학기 ${cell}` : note;
	});
}

// CSV: 표와 같은 열(순위 빼고), 수치는 그대로(비중은 %, 소수 한 자리).
// previous 가 있으면 '지난학기배율': 수(1.2), 없음·— 은 빈 칸.
/**
 * @param {TasteView} view
 * @param {TastePrevious[] | null} [previous]
 * @returns {{ headers: string[], rows: unknown[][] }}
 */
export function tasteCsv({ items }, previous = null) {
	const percent = (/** @type {number} */ v) => Math.round(v * 1000) / 10;
	const before = (/** @type {number} */ i) => {
		const ratio = previous?.[i]?.ratio;
		return ratio == null ? '' : roundRatio(ratio);
	};
	return {
		headers: [
			'작곡가',
			'횟수',
			'지기비중(%)',
			'클럽비중(%)',
			'배율',
			...(previous ? ['지난학기배율'] : [])
		],
		rows: items.map((item, i) => [
			item.name,
			item.count,
			percent(item.share),
			percent(item.clubShare),
			roundRatio(item.ratio),
			...(previous ? [before(i)] : [])
		])
	};
}

// 취향 막대·행의 위치(items 의 i) → 같은 작곡가의 많이 튼 작곡가 응답(composers) 속 위치. drill-down 패널은
// 많이 튼 작곡가의 것으로 연다(같은 응답이므로 취향의 작곡가는 다 있다). 취향 순위와 그 순위는 다르다.
// 범위 밖이거나 그 id 가 없으면 -1.
/**
 * @param {TasteView | null | undefined} view
 * @param {{ items?: { id: number | null }[] } | null | undefined} composers
 * @param {number} index
 * @returns {number}
 */
export function tasteDrillIndex(view, composers, index) {
	const item = Number.isInteger(index) && index >= 0 ? view?.items?.[index] : undefined;
	return item ? drillItemIndex(composers, item.id) : -1;
}

// 카드 아래 줄: 클럽 목록에 없어 견주지 못한 작곡가 수(빈 카드의 까닭은 TASTE_EMPTY 가 말한다).
/**
 * @param {TasteView | null | undefined} view
 * @returns {string}
 */
export function tasteNote(view) {
	if (!view || !(view.skipped > 0)) return '';
	return `클럽 목록에 없는 작곡가 ${view.skipped}명은 견주지 않았습니다`;
}
