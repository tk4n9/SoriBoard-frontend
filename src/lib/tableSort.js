// 통계의 표(DataTable)를 머리줄의 열로 정렬한다. 칸은 화면에 쓰는 문자열(statTable.js)이므로
// 그 글자에서 값을 읽는다: 수('1,268', '41%', '+1.2%p', '1.7배', '3위'), 날짜('2026-03-02',
// 주 이름 '2026-03-02 ~ 03-08'), 글자(이름). 값이 없는 칸('—', '없음', '100위 밖', '첫 선곡')은
// 어느 쪽으로 정렬해도 맨 아래에, 표의 원래 순서대로 둔다. 같은 값도 원래 순서를 지킨다(안정 정렬).
// 행이 이미 그 열의 제 순서인 열(ordered: 요일 월…일, 타임 1타임…)은 글자가 아니라 행의 위치로 정렬한다:
// 처음 누르면 원래 순서(▲, '요일 순'), 두 번째는 거꾸로('요일 역순'). 가나다순(금 목 수 월…)이 되지 않는다.

/** @typedef {'ascending' | 'descending'} SortDirection */
/** @typedef {{ kind: 'number' | 'date' | 'text' | 'none', value: number | string | null }} SortKey */

const NONE = new Set(['', '—', '-', '없음', '첫 선곡']);
const OUTSIDE = /^\d+위 밖$/;
// 부호(유니코드 빼기 − 도), 소수, 단위(%p, %, 배, 위)
const NUMBER = /^([+\-−]?\d+(?:\.\d+)?)\s*(%p|%|배|위)?$/;
const DATE = /^(\d{4}-\d{2}-\d{2})(?!\d)/;

const collator = new Intl.Collator('ko', { numeric: true });

/**
 * 칸의 글자 → 정렬할 값.
 * @param {unknown} cell
 * @returns {SortKey}
 */
export function sortKey(cell) {
	const text = String(cell ?? '').trim();
	if (NONE.has(text) || OUTSIDE.test(text)) return { kind: 'none', value: null };
	const date = DATE.exec(text);
	if (date) return { kind: 'date', value: date[1] };
	const number = NUMBER.exec(text.replace(/^공동\s*/, '').replace(/,/g, ''));
	if (number) return { kind: 'number', value: Number(number[1].replace('−', '-')) };
	return { kind: 'text', value: text };
}

const KIND_ORDER = { number: 0, date: 1, text: 2, none: 3 };

/**
 * @param {SortKey} a
 * @param {SortKey} b
 */
function compareKeys(a, b) {
	if (a.kind !== b.kind) return KIND_ORDER[a.kind] - KIND_ORDER[b.kind];
	if (a.kind === 'number') return /** @type {number} */ (a.value) - /** @type {number} */ (b.value);
	if (a.kind === 'date') return a.value < b.value ? -1 : a.value > b.value ? 1 : 0;
	return collator.compare(String(a.value), String(b.value));
}

/**
 * 열의 값들(값이 없는 칸은 뺀다).
 * @param {import('./statTable.js').Table} table
 * @param {number} index
 */
const columnKeys = (table, index) =>
	table.rows.map((row) => sortKey(row[index])).filter((key) => key.kind !== 'none');

/**
 * 정렬할 값이 있는 열인지: 칸이 모두 '없음'·'—'·'10위 밖'·'첫 선곡'이면 눌러도 그대로이므로 단추를 두지 않는다.
 * @param {import('./statTable.js').Table} table
 * @param {number} index
 */
export function canSortColumn(table, index) {
	return columnKeys(table, index).length > 0;
}

/**
 * 정렬(열의 이름)이 가리키는 열의 위치. 정렬이 없거나 표에 그 이름의 열이 아직 없으면(지난 학기·변화는
 * 지난 학기의 답이 온 뒤에 붙는다) -1: 정렬은 그대로 두고, 표는 원래 순서로 표시 없이 보인다.
 * @param {import('./statTable.js').Table} table
 * @param {{ name: string } | null | undefined} sort
 */
export function sortColumnIndex(table, sort) {
	return sort ? table.columns.findIndex((column) => column.name === sort.name) : -1;
}

/**
 * 순위 열: '순위', 또는 칸이 '3위'처럼 순위인 열(지난 학기). 1위가 먼저다.
 * @param {import('./statTable.js').Table} table
 * @param {number} index
 */
function isRankColumn(table, index) {
	if (table.columns[index]?.name === '순위') return true;
	return table.rows.some(
		(row) => /위$/.test(String(row[index] ?? '').trim()) && sortKey(row[index]).kind === 'number'
	);
}

/**
 * 처음 누르면 어느 쪽으로 정렬하는지: 이름·라벨 열(수치 열이 아닌 것, 주·월 이름도)과 순위는 오름차순
 * (가나다, 1위부터; ordered 열은 표의 순서대로), 횟수·비율·배율과 날짜는 내림차순(많은 것, 최근 것부터).
 * @param {import('./statTable.js').Table} table
 * @param {number} index
 * @returns {SortDirection}
 */
export function firstDirection(table, index) {
	if (table.columns[index]?.ordered) return 'ascending';
	if (!table.columns[index]?.numeric) return 'ascending';
	if (isRankColumn(table, index)) return 'ascending';
	const kind = columnKeys(table, index)[0]?.kind;
	return kind === 'text' ? 'ascending' : 'descending';
}

/**
 * 정렬한 행의 순서: 원래 행의 위치들. 값이 없는 칸은 맨 아래에 원래 순서대로, 같은 값은 원래 순서대로.
 * @param {import('./statTable.js').Table} table
 * @param {number} index
 * @param {SortDirection} direction
 * @returns {number[]}
 */
export function sortedOrder(table, index, direction) {
	if (table.columns[index]?.ordered) {
		const own = table.rows.map((_, r) => r);
		return direction === 'descending' ? own.reverse() : own;
	}
	const sign = direction === 'descending' ? -1 : 1;
	const keyed = table.rows.map((row, r) => ({ r, key: sortKey(row[index]) }));
	const valued = keyed.filter(({ key }) => key.kind !== 'none');
	const empty = keyed.filter(({ key }) => key.kind === 'none');
	valued.sort((a, b) => sign * compareKeys(a.key, b.key) || a.r - b.r);
	return [...valued, ...empty].map(({ r }) => r);
}

/**
 * 머리줄 단추를 누른 다음의 정렬: 다른 열이면 그 열의 처음 방향, 같은 열을 두 번째로 누르면 반대로,
 * 세 번째로 누르면 정렬을 푼다(null, 표의 원래 순서).
 * @param {{ index: number, direction: SortDirection } | null} current
 * @param {number} index
 * @param {SortDirection} first
 * @returns {{ index: number, direction: SortDirection } | null}
 */
export function nextSort(current, index, first) {
	if (!current || current.index !== index) return { index, direction: first };
	if (current.direction === first)
		return { index, direction: first === 'ascending' ? 'descending' : 'ascending' };
	return null;
}

/**
 * 정렬을 말로: '마지막 오래된 순', '횟수 많은 순', '작곡가 가나다순', '순위 높은 순', '요일 순'(ordered).
 * @param {import('./statTable.js').Table} table
 * @param {number} index
 * @param {SortDirection} direction
 */
export function sortLabel(table, index, direction) {
	const name = table.columns[index]?.name ?? '';
	const up = direction === 'ascending';
	const kind = columnKeys(table, index)[0]?.kind;
	const numeric = !!table.columns[index]?.numeric;
	let words;
	if (table.columns[index]?.ordered) words = up ? '순' : '역순';
	else if (kind === 'date') words = up ? '오래된 순' : '최근 순';
	else if (numeric && isRankColumn(table, index)) words = up ? '높은 순' : '낮은 순';
	else if (numeric && kind === 'number') {
		const ratio = table.rows.some((row) => /(%p?|배)$/.test(String(row[index] ?? '').trim()));
		words = ratio ? (up ? '낮은 순' : '높은 순') : up ? '적은 순' : '많은 순';
	} else words = up ? '가나다순' : '가나다 역순';
	return `${name} ${words}`;
}
