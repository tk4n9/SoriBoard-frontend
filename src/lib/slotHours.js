// 통계의 타임별 선곡을 한 학기로 볼 때 각 타임의 시각('3타임 · 13:40~15:35'). 타임은 번호이고 학기마다 시작·끝
// 시각, 하루 타임 수(total_time), 쉬는 시간(rest_time, 분)이 다르다(백엔드 Semester). 전체 기간·직접 지정처럼 여러
// 학기에 걸친 기간은 그 학기들의 시각이 모두 같을 때만 그 시각을 쓴다(spanSlotHours). 시각은 학기 설정 페이지
// (timetable.svelte 의 calculateTime)와 똑같이 센다: 타임 길이 = (끝 − 시작 − 쉬는 시간 × (n − 1)) / n 분,
// i번째 타임은 시작 + (i − 1) × (길이 + 쉬는 시간)에 시작해 길이만큼 뒤에 끝난다. 둘 다 밀리초로 반올림한 뒤
// 초를 버리고 HH:MM 으로 적는다. Date·시간대를 쓰지 않는 셈이라 어느 시간대에서도 같다.
// 시각은 학기의 지금 설정이다: 끝난 학기의 시각을 나중에 고쳤으면 새 시각이 보인다(학기 설정 페이지와 같다).

import { formatShare } from './statTable.js';
import { bucketRange } from './statBucket.js';

// 하루의 타임 번호로 믿을 만한 가장 큰 수(statSchedule.js 의 MAX_SLOT 과 같다). 그보다 많으면 시각을 쓰지 않는다.
const MAX_SLOT = 24;
// 'HH:MM' 또는 'HH:MM:SS'(백엔드 TimeField, 소수 초가 붙어도 된다).
const TIME = /^(\d{1,2}):(\d{2})(?::(\d{2})(\.\d+)?)?$/;
const SLOT_LABEL = /^(\d+)타임$/;
const MINUTE = 60000;

/**
 * 'HH:MM[:SS[.fff]]' → 자정부터의 밀리초. 읽을 수 없으면 null.
 * @param {unknown} text
 */
function msOf(text) {
	const m = typeof text === 'string' ? TIME.exec(text.trim()) : null;
	if (!m) return null;
	const [h, min, s] = [m[1], m[2], m[3] ?? '0'].map(Number);
	if (h > 23 || min > 59 || s > 59) return null;
	return ((h * 60 + min) * 60 + s) * 1000 + Math.round(Number(m[4] ?? 0) * 1000);
}

/** @param {number} ms 자정부터의 밀리초 → 'HH:MM'(초는 버린다) */
function clock(ms) {
	const minutes = Math.floor(ms / MINUTE);
	const pad = (/** @type {number} */ n) => String(n).padStart(2, '0');
	return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

/**
 * 학기 → 1타임 … total_time타임의 'HH:MM~HH:MM'. 시각을 읽을 수 없으면 null: 학기가 없거나, 시작·끝 시각이
 * 없거나 틀렸거나, 끝이 시작보다 늦지 않거나, 타임 수가 1 ~ 24 의 정수가 아니거나, 쉬는 시간이 0 이상의 수가
 * 아니거나, 쉬는 시간을 빼면 타임 길이가 0 이하일 때.
 * @param {{ start_time?: unknown, end_time?: unknown, total_time?: unknown, rest_time?: unknown } | null | undefined} semester
 * @returns {string[] | null}
 */
export function slotHours(semester) {
	if (!semester) return null;
	const start = msOf(semester.start_time);
	const end = msOf(semester.end_time);
	const count = Number(semester.total_time);
	const rest = Number(semester.rest_time ?? 0);
	if (start === null || end === null || end <= start) return null;
	if (!Number.isInteger(count) || count < 1 || count > MAX_SLOT) return null;
	if (!Number.isFinite(rest) || rest < 0) return null;
	const length = ((end - start) / MINUTE - rest * (count - 1)) / count;
	if (!(length > 0)) return null;
	/** @param {number} minutes 시작부터의 분 */
	const at = (minutes) => clock(start + Math.round(minutes * MINUTE));
	return Array.from({ length: count }, (_, i) => {
		const from = i * (length + rest);
		return `${at(from)}~${at(from + length)}`;
	});
}

/**
 * 표의 행 이름('3타임') → 그 학기의 시각. 학기의 타임 수를 넘는 타임(나중에 타임 수를 줄인 학기)이나 타임이
 * 아닌 이름은 '—'.
 * @param {string} label
 * @param {string[]} hours
 */
function hoursOf(label, hours) {
	const m = SLOT_LABEL.exec(String(label));
	const n = m ? Number(m[1]) : 0;
	return n >= 1 && n <= hours.length ? hours[n - 1] : '—';
}

/**
 * 타임 이름('3타임') → 그 학기의 시각을 붙인 이름('3타임 · 13:40~15:35'). 통계의 타임별 선곡 툴팁과 선곡 기록의
 * 타임 필터가 쓴다. 시각이 없거나(null), 학기의 타임 수를 넘는 타임이거나, 타임이 아닌 이름이면 이름 그대로.
 * @param {string} label
 * @param {string[] | null | undefined} hours slotHours
 */
export function slotTipName(label, hours) {
	const when = hours ? hoursOf(label, hours) : '—';
	return when === '—' ? label : `${label} · ${when}`;
}

/**
 * 타임별 선곡의 보기(scheduleView 의 'slot') → 학기의 마지막 타임까지 0 으로 채운 보기와 툴팁 이름(tipNames:
 * '3타임 · 13:40~15:35', 타임 수를 넘는 타임은 이름 그대로). 채운 타임의 id 는 그 번호다(선곡이 없어 링크는 없다).
 * 시각이 없거나(null), 선곡이 없거나(빈 보기는 그대로 비어 '데이터가 없습니다'), 이름이 1타임 … k타임 의 차례가
 * 아니면(알 수 없는 id) 받은 보기를 그대로 돌려준다.
 * @template {{ labels: string[], values: number[], sessions?: number[], ids?: number[] } | null | undefined} V
 * @param {V} view
 * @param {string[] | null} hours slotHours
 * @returns {V | (V & { tipNames: string[] })}
 */
export function withSlotHours(view, hours) {
	if (!view || !hours || !view.labels?.length) return view;
	if (!view.labels.every((label, i) => label === `${i + 1}타임`)) return view;
	const labels = [...view.labels];
	const values = [...view.values];
	const sessions = [...(view.sessions ?? view.labels.map(() => 0))];
	const ids = [...(view.ids ?? view.labels.map((_, i) => i + 1))];
	for (let n = labels.length + 1; n <= hours.length; n++) {
		labels.push(`${n}타임`);
		values.push(0);
		sessions.push(0);
		ids.push(n);
	}
	const tipNames = labels.map((label) => slotTipName(label, hours));
	return { ...view, labels, values, sessions, ids, tipNames };
}

/**
 * 타임별 선곡의 표(scheduleTable) → 맨 뒤에 시각 열('13:40~15:35', 타임 수를 넘는 타임은 '—')을 더한 표.
 * 다른 열의 자리는 그대로다. 행은 이름(첫 열)으로 맞추므로 지난 학기와 합친 표(지난 학기에만 있는 타임)도 맞다.
 * ordered: 머리줄로 정렬하면 타임 순과 그 역순이다('시각 순'). numeric: 날짜 열처럼 내용만큼의 폭에 오른쪽 맞춤이라
 * 학기 결산에서 남는 폭이 타임 열로 간다(수치 칸들이 요일별 선곡처럼 오른쪽에 붙는다). 시각이 없거나(null) withSlotHours 가 보기를
 * 그대로 두었으면(tipNames 가 없다) 표도 그대로다.
 * @param {import('./statTable.js').Table | null | undefined} table
 * @param {{ tipNames?: string[] } | null | undefined} view withSlotHours 의 보기
 * @param {string[] | null} hours slotHours
 */
export function slotHoursTable(table, view, hours) {
	if (!table || !hours || !view?.tipNames) return table;
	return {
		...table,
		columns: [...table.columns, { name: '시각', numeric: true, ordered: true }],
		rows: table.rows.map((row) => [...row, hoursOf(row[0], hours)])
	};
}

/** @param {unknown} value total_time → 1 ~ MAX_SLOT 의 정수, 아니면 0 */
const slotCount = (value) => {
	const n = Number(value);
	return Number.isInteger(n) && n >= 1 && n <= MAX_SLOT ? n : 0;
};

/**
 * 타임별 선곡의 표(scheduleTable, mixTable, slotHoursTable 을 거쳐도 된다) → 지난 학기에 없던 타임의 행은 지난
 * 학기와 변화 칸이 '—'. 하루 타임 수가 늘어난 학기(지난 학기 4타임, 이 학기 6타임)의 5·6타임이 지난 학기 0.0%,
 * 변화 +21.3%p 로 보이지 않게 한다. 바꾸는 행은 이름이 'N타임'이고 N 이 지난 학기의 타임 수(total_time)보다
 * 크며 지난 학기 칸이 0.0% 인 행뿐이다: 지난 학기가 타임 수를 넘는 타임에 선곡을 남겼으면(비율이 0 이 아니면) 그대로
 * 둔다. 다른 행(지난 학기에 있던 타임의 진짜 0.0% 도), 다른 열과 열의 자리는 그대로다. 지난 학기 칸이 없거나,
 * 지난 학기가 없거나 그 타임 수가 1 ~ 24 의 정수가 아니면, 또는 바꿀 행이 없으면 받은 표를 그대로 돌려준다.
 * @param {import('./statTable.js').Table | null | undefined} table
 * @param {{ total_time?: unknown } | null | undefined} previousSemester 지난 학기(학기 목록의 항목)
 */
export function withoutPreviousSlots(table, previousSemester) {
	const count = slotCount(previousSemester?.total_time);
	if (!table || !count) return table;
	const was = table.columns.findIndex((column) => column.name === '지난 학기');
	const change = table.columns.findIndex((column) => column.name === '변화');
	if (was < 0 || change < 0) return table;
	const empty = formatShare(0);
	const missing = (/** @type {string[]} */ row) => {
		const m = SLOT_LABEL.exec(String(row[0]));
		return Boolean(m) && Number(m[1]) > count && row[was] === empty;
	};
	if (!table.rows.some(missing)) return table;
	return {
		...table,
		rows: table.rows.map((row) =>
			missing(row) ? row.map((cell, i) => (i === was || i === change ? '—' : cell)) : row
		)
	};
}

/**
 * withoutPreviousSlots 를 거친 타임별 선곡의 표 → 지난 학기 칸이 '—'인 까닭을 적는 줄('지난 학기(2026-1학기)는
 * 4타임까지라 5·6타임은 견주지 않습니다'). 학기 결산은 인쇄하는 페이지라 툴팁이 없어 '—'가 빠진 수치로 읽히지 않게
 * 한다. 줄은 다 만든 표에서 읽는다: 이름이 'N타임'이고 N 이 지난 학기의 타임 수보다 크며 지난 학기 칸이 '—'인 행
 * (withoutPreviousSlots 가 바꾼 행)의 번호를 작은 것부터 '·'로 잇는다. 지난 학기가 타임 수를 넘는 타임에 남긴
 * 선곡은 그 비율이 그대로라 줄에 들지 않는다. 그런 행이 없거나, 표나 지난 학기 칸이 없거나, 지난 학기가 없거나 그
 * 타임 수가 1 ~ 24 의 정수가 아니면 ''.
 * @param {import('./statTable.js').Table | null | undefined} table
 * @param {{ total_time?: unknown } | null | undefined} previousSemester 지난 학기(학기 목록의 항목)
 * @param {string} previousLabel 지난 학기의 이름('2026-1학기'), 부제와 같은 것. 비었으면 괄호 없이 '지난 학기는'
 */
export function previousSlotsNote(table, previousSemester, previousLabel) {
	const count = slotCount(previousSemester?.total_time);
	if (!table || !count) return '';
	const was = table.columns.findIndex((column) => column.name === '지난 학기');
	if (was < 0) return '';
	const numbers = table.rows
		.map((row) => {
			const m = SLOT_LABEL.exec(String(row[0]));
			return m && Number(m[1]) > count && row[was] === '—' ? Number(m[1]) : 0;
		})
		.filter((n) => n > 0)
		.sort((a, b) => a - b);
	if (!numbers.length) return '';
	const name = previousLabel ? `지난 학기(${previousLabel})` : '지난 학기';
	return `${name}는 ${count}타임까지라 ${numbers.join('·')}타임은 견주지 않습니다`;
}

/**
 * 통계의 타임 select 가 '모든 타임' 뒤에 보일 타임 번호들('1' … 'N'). 기간이 한 학기(semester, 목록에 있는 그
 * 학기)면 N 은 그 학기의 하루 타임 수(total_time)이고, 아니면(전체 기간, 직접 지정, 목록에 없는 학기, 그 학기의
 * 타임 수가 틀렸을 때) 기간에 걸친, 시작한 학기들 가운데 가장 큰 타임 수(spanCount, spanSlotCount)다: 아직
 * 시작하지 않은 학기의 5·6타임은 보이지 않는다. spanCount 가 0 이면(겹치는 학기가 없다) 목록의 학기들 가운데 가장
 * 큰 타임 수다. 1 ~ 24 의 정수가 아닌 타임 수는 세지 않는다.
 * 고른 타임(slot, '' 이면 모든 타임)이 N 보다 크면 끝에 붙인다: ?slot=9 링크가 빈 select 를 보이지 않는다.
 * 학기 목록이 아직 없거나(빈 목록) 셀 타임 수가 없으면 고른 타임만, 그것도 없으면 [].
 * @param {Array<{ total_time?: unknown }> | null | undefined} semesters
 * @param {{ total_time?: unknown } | null | undefined} semester
 * @param {string} slot
 * @param {number} [spanCount] spanSlotCount 의 값. 0 이면 쓰지 않는다
 * @returns {string[]}
 */
export function slotChoices(semesters, semester, slot, spanCount = 0) {
	const n =
		slotCount(semester?.total_time) ||
		slotCount(spanCount) ||
		Math.max(0, ...(semesters ?? []).map((s) => slotCount(s?.total_time)));
	const choices = Array.from({ length: n }, (_, i) => String(i + 1));
	if (slot && !choices.includes(slot)) choices.push(slot);
	return choices;
}

// 기간에 걸친 학기들의 시각이 서로 달라 타임별 선곡이 시각을 적지 않을 때 카드 아래에 보이는 말(통계, 작곡가 페이지).
export const SLOT_HOURS_DIFFER = '타임 시각은 학기마다 다릅니다 · 한 학기를 고르면 시각을 적습니다';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * 한 학기가 아닌 기간에 걸친 학기들(spanSlotHours, spanSlotCount 가 보는 학기): 날짜(bucketRange 의 학기 버킷)가
 * 기간과 겹치고 이미 시작한(시작일이 오늘보다 뒤가 아닌) 학기. 기간의 끝은 오늘을 넘지 않는다. 기간·오늘이
 * YYYY-MM-DD 가 아니면 []. 연도·학기를 읽을 수 없는 학기는 날짜를 몰라 넣지 않는다.
 * @template {{ year?: unknown, semester_num?: unknown }} T
 * @param {Array<T> | null | undefined} semesters
 * @param {{ start?: string, end?: string }} range
 * @param {string} today
 * @returns {T[]}
 */
function spanSemesters(semesters, range, today) {
	const start = range?.start ?? '';
	const asked = range?.end || today;
	if (!ISO_DATE.test(today) || (start && !ISO_DATE.test(start)) || !ISO_DATE.test(asked)) {
		return [];
	}
	const end = asked < today ? asked : today;
	return (semesters ?? []).filter((semester) => {
		const dates = semester && bucketRange('semester', `${semester.year}-${semester.semester_num}`);
		if (!dates || dates.start > today) return false;
		return !(dates.start > end || (start && dates.end < start));
	});
}

/**
 * 한 학기가 아닌 기간(전체 기간, 직접 지정, 목록에 없는 이번 학기)의 타임 수: spanSlotHours 와 같은 학기들(기간과
 * 겹치고 이미 시작한 학기) 가운데 가장 큰 하루 타임 수(total_time, 1 ~ 24 의 정수). 타임 select 가 이 수까지
 * 보인다(slotChoices): 아직 시작하지 않은 6타임 학기의 5·6타임은 보이지 않는다. 시각을 읽을 수 없는 학기도
 * total_time 이 맞으면 센다. 셀 학기가 없거나 기간·오늘이 YYYY-MM-DD 가 아니면 0(slotChoices 가 목록의 가장 큰
 * 타임 수를 쓴다).
 * @param {Array<{ year?: unknown, semester_num?: unknown, total_time?: unknown }> | null | undefined} semesters
 * @param {{ start?: string, end?: string }} range YYYY-MM-DD. 시작이 비면 첫 학기부터, 끝이 비면 오늘까지
 * @param {string} today YYYY-MM-DD
 * @returns {number}
 */
export function spanSlotCount(semesters, range, today) {
	return Math.max(
		0,
		...spanSemesters(semesters, range, today).map((semester) => slotCount(semester?.total_time))
	);
}

/**
 * 한 학기가 아닌 기간(전체 기간, 직접 지정, 목록에 없는 이번 학기)의 타임 시각. 학기 목록에서 날짜(bucketRange 의
 * 학기 버킷, 백엔드와 같은 규칙)가 기간과 겹치는 학기들을 본다. 기간의 끝은 오늘을 넘지 않고, 아직 시작하지 않은
 * 학기(시작일이 오늘보다 뒤)는 세지 않는다. 그 학기들의 시각(slotHours)이 모두 같으면(타임 수도 같다) 그 시각을
 * 한 학기처럼 쓰고(hours), 다르면 hours 는 null 이고 differ 가 true 다(카드가 SLOT_HOURS_DIFFER 를 보인다).
 * 겹치는 학기가 없거나, 목록이 없거나, 겹치는 학기 하나라도 시각을 읽을 수 없거나, 기간·오늘이 YYYY-MM-DD 가
 * 아니면 { hours: null, differ: false }(오늘의 '3타임' 그대로, 말 없음). 연도·학기를 읽을 수 없는 학기는 날짜를
 * 몰라 세지 않는다. 시각은 각 학기의 지금 설정이다(slotHours 와 같다).
 * @param {Array<{ year?: unknown, semester_num?: unknown, start_time?: unknown, end_time?: unknown, total_time?: unknown, rest_time?: unknown }> | null | undefined} semesters
 * @param {{ start?: string, end?: string }} range YYYY-MM-DD. 시작이 비면 첫 학기부터, 끝이 비면 오늘까지
 * @param {string} today YYYY-MM-DD
 * @returns {{ hours: string[] | null, differ: boolean }}
 */
export function spanSlotHours(semesters, range, today) {
	const none = { hours: null, differ: false };
	/** @type {string[][]} */
	const lists = [];
	for (const semester of spanSemesters(semesters, range, today)) {
		const hours = slotHours(semester);
		if (!hours) return none;
		lists.push(hours);
	}
	if (!lists.length) return none;
	const [first] = lists;
	const same = lists.every(
		(hours) => hours.length === first.length && hours.every((when, i) => when === first[i])
	);
	return same ? { hours: first, differ: false } : { hours: null, differ: true };
}
