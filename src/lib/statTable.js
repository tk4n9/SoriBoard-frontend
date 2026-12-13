// 통계 카드의 '표로 보기'용 표. 차트(캔버스)는 키보드·화면 낭독기로 읽을 수 없으므로
// 같은 수치를 표로도 보여 준다. 표 = { columns: [{ name, numeric }], rowHeader, rows: [[셀…]] }.
// rowHeader 는 행의 이름 칸(<th scope="row">)의 위치, 셀은 화면에 그대로 쓰는 문자열이다.

// ordered: 행이 이미 이 열의 제 순서다(요일 월…일, 타임 1타임…). 정렬은 행의 위치로 한다(tableSort.js).
/** @typedef {{ name: string, numeric?: boolean, ordered?: boolean }} Column */
/** @typedef {{ columns: Column[], rowHeader: number, rows: string[][] }} Table */

const DASH = '—';

/** @param {number | null | undefined} v */
export const formatCount = (v) => (v == null ? DASH : v.toLocaleString('ko-KR'));

// 다양성(고른정도) 0~1 은 % 로, 정수로 반올림한다(0.4096 → 41%). 선곡 다양성 칸과 학기 결산,
// 다양성 추이 차트의 축·툴팁과 같은 척도다.
/** @param {number | null | undefined} v */
export const formatEvenness = (v) => (v == null ? DASH : `${Math.round(v * 100)}%`);

// 비율(시대·장르 도넛과 그 표, 학기 결산)은 소수 한 자리로, 0 도 붙여 쓴다(16.0%).
export const SHARE_PRECISION = 1;
/** @param {number} v */
export const formatShare = (v) => `${v.toFixed(SHARE_PRECISION)}%`;

// 다양성 응답의 summary.era·summary.genre → 그 고른정도. 센 선곡이 없으면(선곡이 없거나 모두
// 시대 미상) 백엔드는 0(= 편중)을 돌려주지만, 잴 것이 없으므로 null(화면에서 '—')로 바꾼다.
/** @param {{ values: number[], evenness: number } | null | undefined} group */
export const groupEvenness = (group) =>
	group && group.values.some((v) => v > 0) ? group.evenness : null;

// 같은 횟수는 같은 순위, 다음 순위는 그만큼 건너뛴다(1, 2, 2, 4). values 는 많은 순이다.
/** @param {number[]} values */
export function competitionRanks(values) {
	/** @type {number[]} */
	const ranks = [];
	values.forEach((v, i) => ranks.push(i > 0 && v === values[i - 1] ? ranks[i - 1] : i + 1));
	return ranks;
}

// 도넛이 그리는 비율(%)과 같게: ECharts 의 최대 잔여 방식(소수 precision 자리, 합계 100).
/**
 * @param {number[]} values
 * @param {number} [precision]
 */
export function sharePercents(values, precision = 2) {
	const sum = values.reduce((acc, v) => acc + (v || 0), 0);
	if (sum === 0) return values.map(() => 0);
	const digits = 10 ** precision;
	const quotas = values.map((v) => ((v || 0) / sum) * digits * 100);
	const seats = quotas.map(Math.floor);
	const remainders = quotas.map((q, i) => q - seats[i]);
	let total = seats.reduce((acc, s) => acc + s, 0);
	while (total < digits * 100) {
		let best = 0;
		for (let i = 1; i < remainders.length; i++) if (remainders[i] > remainders[best]) best = i;
		seats[best]++;
		remainders[best] = 0;
		total++;
	}
	return seats.map((s) => s / digits);
}

// 순위 막대(작곡가·독주자·지휘자·오케스트라): 순위, 이름, 횟수.
/**
 * @param {{ labels: string[], values: number[] }} data
 * @param {string} nameHeader
 * @returns {Table}
 */
export function rankTable({ labels, values }, nameHeader) {
	const ranks = competitionRanks(values);
	return {
		columns: [
			{ name: '순위', numeric: true },
			{ name: nameHeader },
			{ name: '횟수', numeric: true }
		],
		rowHeader: 1,
		rows: labels.map((label, i) => [String(ranks[i]), label, formatCount(values[i])])
	};
}

// 순위 응답(labels·values·items)의 앞 n개: 차트는 상위 n개만, 표로 보기·CSV는 응답 전체를 싣는다.
/**
 * @template {{ labels: string[], values: number[], items: unknown[] }} T
 * @param {T | null | undefined} envelope
 * @param {number} n
 * @returns {T | null | undefined}
 */
export function topOf(envelope, n) {
	if (!envelope) return envelope;
	const { labels, values, items } = envelope;
	return {
		...envelope,
		labels: labels.slice(0, n),
		values: values.slice(0, n),
		items: items.slice(0, n)
	};
}

// 순위 표가 백엔드의 상한(cap)까지 찼으면 잘렸을 수 있다. total 은 같은 기간·필터의 요약(stats/summary)이
// 세는 전체 수(KPI 칸의 숫자)다. 그것이 표의 줄 수보다 많지 않으면 표에 모두 있으므로 잘린 것이 아니다.
// total 을 모르면(요약을 불러오는 중, 실패, 그 칸이 없는 응답) 잘렸다고 본다.
const isCount = (v) => typeof v === 'number' && Number.isFinite(v);
/**
 * @param {{ items: unknown[] } | null | undefined} envelope
 * @param {number} cap
 * @param {number | null | undefined} [total]
 */
const rankIsCut = (envelope, cap, total) =>
	!!envelope && envelope.items.length >= cap && !(isCount(total) && total <= envelope.items.length);

// 잘린 순위 표는 카드 아래에 어디까지 실었는지, total 을 알면 몇 중인지도 적는다:
// '표로 보기·CSV는 상위 100위까지 (작곡가 312명 중)'. label 은 [이름, 단위] (예: ['작곡가', '명']).
/**
 * @param {{ items: unknown[] } | null | undefined} envelope
 * @param {number} cap
 * @param {number | null | undefined} [total]
 * @param {[string, string]} [label]
 */
export function rankCapNote(envelope, cap, total, label) {
	if (!rankIsCut(envelope, cap, total)) return '';
	const note = `표로 보기·CSV는 상위 ${cap}위까지`;
	return isCount(total) && label
		? `${note} (${label[0]} ${formatCount(total)}${label[1]} 중)`
		: note;
}

// 같은 판단을 부제목 꼬리로: ' · 상위 100곡 (212곡 중)', total 을 모르면 ' · 상위 100곡', 잘리지 않았으면 ''.
/**
 * @param {{ items: unknown[] } | null | undefined} envelope
 * @param {number} cap
 * @param {number | null | undefined} total
 * @param {string} unit
 */
export function rankCapSubtitle(envelope, cap, total, unit) {
	if (!rankIsCut(envelope, cap, total)) return '';
	return ` · 상위 ${cap}${unit}` + (isCount(total) ? ` (${formatCount(total)}${unit} 중)` : '');
}

// 도넛(시대·장르): 이름, 횟수, 비율.
/**
 * @param {{ labels: string[], values: number[] }} data
 * @param {string} nameHeader
 * @returns {Table}
 */
export function shareTable({ labels, values }, nameHeader) {
	const shares = sharePercents(values, SHARE_PRECISION);
	return {
		columns: [
			{ name: nameHeader },
			{ name: '횟수', numeric: true },
			{ name: '비율', numeric: true }
		],
		rowHeader: 0,
		rows: labels.map((label, i) => [label, formatCount(values[i]), formatShare(shares[i])])
	};
}

// 시대별 분포 카드의 경고: 시대 미상이 20%를 넘으면 그 비율을 알린다. 비율은 같은 카드의 표
// (shareTable)의 '미상' 칸과 같은 수(최대 잔여 방식, 소수 한 자리)로 쓴다. '미상'이 라벨에 없으면
// 백엔드의 unknown_share 를 그대로 쓴다.
/** @param {{ labels: string[], values: number[], unknown_share: number } | null | undefined} eras */
export function unknownEraNote(eras) {
	if (!eras || !(eras.unknown_share > 0.2)) return '';
	const i = eras.labels.indexOf('미상');
	const share = i >= 0 ? sharePercents(eras.values, SHARE_PRECISION)[i] : eras.unknown_share * 100;
	return `시대 미상 비율 ${formatShare(share)} — 일부 작곡가 데이터 미반영`;
}

// 시대 하나를 골랐을 때(?era=바로크) 시대별 분포 카드가 보이는 말: 한 시대만 세므로 비율은 늘 100%다.
// eraName 은 화면의 이름(시대 미상은 '시대 미상'), 모든 시대('')면 ''. 통계와 학기 결산이 같이 쓴다.
/** @param {string} eraName */
export const eraOnlyText = (eraName) =>
	eraName ? `${eraName}만 보고 있습니다 · 비율은 모든 시대에서 보입니다` : '';
// 요일 하나를 골랐을 때(?weekday=5) 요일별 선곡 카드가 보이는 말(통계의 요일 카드와 같은 말). weekdayName 은
// 화면의 이름('토요일'), 모든 요일('')이면 ''.
/** @param {string} weekdayName */
export const weekdayOnlyText = (weekdayName) =>
	weekdayName ? `${weekdayName}만 보고 있습니다 · 비율은 모든 요일에서 보입니다` : '';
// 기간의 선곡이 모두 한 장르면 장르별 분포는 늘 그 장르 100% 한 조각이라, 통계·학기 결산·작곡가 페이지의 장르
// 카드가 이 말을 보인다. genres 는 장르 봉투(stats/genres 나 다양성 응답의 summary.genre, 백엔드는 센 장르만
// 준다), previous 는 지난 학기의 것(없거나 비었으면 견줄 것이 없다). 지난 학기에 다른 장르가 있었으면 표로 보기의
// 변화가 뜻이 있으므로 ''(차트 그대로)다. where 는 기간의 이름: 학기 결산은 '이 학기에'.
/**
 * @param {{ labels: string[], values: number[], total_plays?: number } | null | undefined} genres
 * @param {{ labels: string[] } | null | undefined} [previous]
 * @param {string} [where]
 */
export function oneGenreText(genres, previous, where = '이 기간에') {
	if (genres?.labels?.length !== 1) return '';
	return allOneText(
		genres.labels[0],
		genres.values?.[0] ?? genres.total_plays,
		previous?.labels ?? [],
		where
	);
}
// 장르·시대 카드가 같이 쓰는 말: 기간의 count 곡이 모두 label 이고 지난 학기(previousLabels)에 다른 것이 없을 때.
// name 은 화면의 이름(시대 미상은 '시대 미상').
/**
 * @param {string} label
 * @param {number | undefined} count
 * @param {string[]} previousLabels
 * @param {string} where
 * @param {string} [name]
 */
function allOneText(label, count, previousLabels, where, name = label) {
	if (previousLabels.some((other) => other !== label)) return '';
	if (!(count > 0)) return '';
	return `${allOneStem(count, name, `${where} 튼`)}입니다`;
}
// allOneText 의 앞부분('이 기간에 튼 31곡이 모두 협주곡', '… 튼 1곡은 협주곡'). 다양성 추이의 말(diversityTrendPlan)도 쓴다.
/**
 * @param {number} count
 * @param {string} name
 * @param {string} lead
 */
const allOneStem = (count, name, lead) =>
	count === 1 ? `${lead} 1곡은 ${name}` : `${lead} ${formatCount(count)}곡이 모두 ${name}`;
// 시대를 고르지 않았는데(?era= 없음) 기간의 선곡이 모두 한 시대면 시대별 분포도 그 시대 100% 한 조각이라, 통계와
// 학기 결산의 시대 카드가 이 말을 보인다(oneGenreText 와 같은 말). eras·previous 는 시대 봉투(eraDistribution:
// 시대 미상은 맨 뒤의 '미상')이고, 0곡인 시대는 세지 않는다. 모든 선곡이 시대 미상이면 '시대 미상'이라 쓴다.
/**
 * @param {{ labels: string[], values: number[] } | null | undefined} eras
 * @param {{ labels: string[], values: number[] } | null | undefined} [previous]
 * @param {string} [where]
 */
export function oneEraText(eras, previous, where = '이 기간에') {
	const played = (envelope) => (envelope?.labels ?? []).filter((_, i) => envelope.values?.[i] > 0);
	const labels = played(eras);
	if (labels.length !== 1) return '';
	const era = labels[0];
	const count = eras.values[eras.labels.indexOf(era)];
	return allOneText(era, count, played(previous), where, era === '미상' ? '시대 미상' : era);
}
// 시대를 아는 선곡이 모두 한 시대이고 시대 미상도 있으면 시대 카드는 그 시대와 미상 두 조각이지만, 시대 다양성은
// 미상을 빼고 재므로 늘 0%다. 그 까닭의 앞부분('시대를 아는 31곡이 모두 낭만', '시대를 아는 1곡은 낭만')이고,
// 아니면 ''다(시대 미상이 없으면 oneEraText 의 일, 모두 시대 미상이면 oneEraText 가 '시대 미상'이라 쓴다).
// eras 는 시대 봉투(oneEraText 와 같다). 다양성 추이의 말(diversityTrendPlan)과 통계의 시대 다양성 칸이 같이 쓴다.
/** @param {{ labels: string[], values: number[] } | null | undefined} eras */
export function oneKnownEraText(eras) {
	const known = oneKnownEra(eras);
	return known ? allOneStem(known.count, known.name, '시대를 아는') : '';
}
/** @param {{ labels: string[], values: number[] } | null | undefined} eras */
function oneKnownEra(eras) {
	const labels = eras?.labels ?? [];
	const known = labels.filter((label, i) => label !== '미상' && eras.values?.[i] > 0);
	if (known.length !== 1 || !(eras.values?.[labels.indexOf('미상')] > 0)) return null;
	return { name: known[0], count: eras.values[labels.indexOf(known[0])] };
}

// 통계의 다양성 추이: 기간의 선곡이 모두 한 장르면 장르 다양성은 어느 주·월이든 0%(백엔드의 고른정도는 한 갈래뿐이면
// 0)라 0% 축에 깔린 선만 남는다. 그 계열은 차트·표로 보기·CSV 에서 빼고 카드 아래에 까닭(note)을 적는다. 시대를
// 고르지 않았는데(eraName 이 '') 모두 한 시대(또는 모두 시대 미상: 시대 다양성은 미상을 빼고 재므로 역시 0%)여도
// 그렇다(oneEraText 와 같은 조건, 지난 학기는 보지 않는다: 이 차트에는 지난 학기와 견주는 것이 없다). 시대를 아는
// 선곡이 모두 한 시대이고 나머지가 시대 미상이어도 시대 다양성은 늘 0%라 그 계열을 뺀다(oneKnownEraText). 시대 하나를
// 고르면(eraName) 시대 계열은 원래 없다(#374). 남는 계열이 없으면 차트 대신 이 말(empty)을 보인다. eras·genres 가
// 아직 없으면(불러오는 중) 두 계열을 모두 둔다. era·genre 는 그 계열을 그릴지다.
/**
 * @param {{ eraName?: string, eras?: { labels: string[], values: number[] } | null,
 *   genres?: { labels: string[], values: number[], total_plays?: number } | null }} view
 * @returns {{ era: boolean, genre: boolean, note: string, empty: string }}
 */
export function diversityTrendPlan({ eraName = '', eras, genres } = {}) {
	if (!genres || (!eraName && !eras)) return { era: !eraName, genre: true, note: '', empty: '' };
	const genreCount = genres.values?.[0] ?? genres.total_plays;
	const oneGenre = genres.labels?.length === 1 && genreCount > 0 ? genres.labels[0] : '';
	const eraLabels = (eras?.labels ?? []).filter((_, i) => eras.values?.[i] > 0);
	const oneEra =
		!eraName && eraLabels.length === 1
			? eraLabels[0] === '미상'
				? '시대 미상'
				: eraLabels[0]
			: '';
	const eraCount = oneEra ? eras.values[eras.labels.indexOf(eraLabels[0])] : 0;
	const known = eraName ? null : oneKnownEra(eras);
	const era = !eraName && !oneEra && !known;
	const genre = !oneGenre;
	const flat = '다양성 추이는 늘 0%입니다';
	if (oneGenre && eraName)
		return {
			era,
			genre,
			note: '',
			empty: `${allOneStem(genreCount, oneGenre, `${eraName}만 보고 있고 그`)}${ira(oneGenre)} ${flat}`
		};
	if (oneGenre && oneEra)
		return {
			era,
			genre,
			note: '',
			empty: `${allOneStem(genreCount, `${oneEra} ${oneGenre}`, '이 기간에 튼')}${ira(oneGenre)} ${flat}`
		};
	if (oneGenre && known)
		return {
			era,
			genre,
			note: '',
			empty: `${allOneStem(genreCount, oneGenre, '이 기간에 튼')}${igo(oneGenre)} ${allOneStem(known.count, known.name, '시대를 아는')}${ira(known.name)} ${flat}`
		};
	const [lead, name, count, line] = oneGenre
		? ['이 기간에 튼', oneGenre, genreCount, '장르']
		: oneEra
			? ['이 기간에 튼', oneEra, eraCount, '시대']
			: known
				? ['이 기간에 시대를 아는', known.name, known.count, '시대']
				: [];
	return {
		era,
		genre,
		note: name
			? `${allOneStem(count, name, lead)}${ira(name)} ${line} 다양성(늘 0%)은 긋지 않습니다`
			: '',
		empty: ''
	};
}
// '협주곡이라', '바로크라': 받침이 있으면 '이라', 없으면 '라'(한글이 아니면 '이라'). igo 도 그렇다('협주곡이고', '소나타고').
/** @param {string} word */
function ira(word) {
	return noBatchim(word) ? '라' : '이라';
}
/** @param {string} word */
function igo(word) {
	return noBatchim(word) ? '고' : '이고';
}
/** @param {string} word */
function noBatchim(word) {
	const code = word.charCodeAt(word.length - 1) - 0xac00;
	return code >= 0 && code < 11172 && code % 28 === 0;
}

// 시계열(선곡 추이·선곡 수·다양성 추이): 기간과 계열마다 한 칸.
/**
 * @param {string[]} labels
 * @param {string} labelHeader
 * @param {{ name: string, values: (number | null)[], format?: (v: any) => string }[]} series
 * @returns {Table}
 */
export function seriesTable(labels, labelHeader, series) {
	return {
		columns: [{ name: labelHeader }, ...series.map((s) => ({ name: s.name, numeric: true }))],
		rowHeader: 0,
		rows: labels.map((label, i) => [
			label,
			...series.map((s) => (s.format ?? formatCount)(s.values[i]))
		])
	};
}

// 차트(캔버스)의 접근 가능한 이름: 제목·부제는 캔버스에만 그려지므로 화면 낭독기에 따로 알리고,
// 수치는 '표로 보기'에 있다고 안내한다.
/**
 * @param {string} title
 * @param {string} [subtitle]
 */
export function chartLabel(title, subtitle = '') {
	const name = `${title.trim()} 차트`.trim();
	const sub = subtitle.trim();
	return `${sub ? `${name} — ${sub}` : name}. 수치는 '표로 보기'에서 볼 수 있습니다.`;
}

// '표로 보기' 스크롤 영역의 이름(`<제목> 표`): 같은 제목을 단 카드·패널 영역과 이름이 겹치지 않게 한다.
/** @param {string} title */
export function tableRegionLabel(title) {
	return `${title.trim()} 표`.trim();
}

// 차트를 그리지 못할 때 카드에 보일 문구. 차트 제목은 캔버스에만 그려지므로, 남아 있는 문구(실패,
// 빈 데이터)에는 어느 카드인지 제목을 붙인다. 불러오는 중은 잠깐이라 그대로 둔다.
// empty 를 주면 빈 카드에 '데이터가 없습니다' 대신 왜 비었는지를 보인다(예: PERFORMER_EMPTY).
/**
 * @param {string} title
 * @param {{ loading?: boolean, error?: string, empty?: string }} [state]
 */
export function placeholderText(title, { loading = false, error = '', empty = '' } = {}) {
	if (loading) return '불러오는 중...';
	const message = error || empty || '데이터가 없습니다';
	const name = title.trim();
	return name ? `${name} — ${message}` : message;
}

// 연주자 카드가 빈 까닭: 통계 API 는 그 연주자가 적히지 않은 선곡을 세지 않는다(피아노·실내악·성악 등).
export const PERFORMER_EMPTY = {
	soloists: '독주자가 적힌 선곡이 없습니다',
	conductors: '지휘자가 적힌 선곡이 없습니다',
	orchestras: '오케스트라가 적힌 선곡이 없습니다'
};
