// 통계 카드와 요청의 관계. 대부분의 카드는 자기 요청을 하나씩 갖지만,
// 다른 카드의 응답으로 그리는 카드도 있다(그 카드를 위해 따로 부르지 않는다).

// 카드 → 그 카드를 그리는 응답을 주는 요청.
// 시대별 분포는 다양성 응답의 summary.era 로 그린다(stats/eras 와 같은 수).
// 장르별 분포는 다양성 응답의 summary.genre 로 그린다(stats/genres 와 같은 분류).
// 선곡 다양성의 칸(시대·장르 다양성, 고유 곡 수)도 다양성 응답의 summary 로 그린다.
export const DERIVED_CARDS = {
	eras: 'diversity',
	genres: 'diversity',
	diversityTiles: 'diversity'
};

// 한 번의 로드가 덮는 카드들을 요청별로 묶는다: [[요청, [카드…]], …] (처음 나온 순서).
/**
 * @param {string[]} keys
 * @param {Record<string, string>} [derived]
 * @returns {[string, string[]][]}
 */
export function requestGroups(keys, derived = DERIVED_CARDS) {
	/** @type {Map<string, string[]>} */
	const groups = new Map();
	for (const key of keys) {
		const request = derived[key] ?? key;
		const cards = groups.get(request);
		if (cards) cards.push(key);
		else groups.set(request, [key]);
	}
	return [...groups];
}

// '다시 시도'로 다시 불러올 카드: card 를 그리는 요청이 그리는 카드 가운데 실패한 것(한 번의 요청으로).
// 다양성 요청이 실패했으면 시대·장르별 분포의 단추가 선곡 수·다양성 추이 카드와 선곡 다양성의 칸도 함께 불러온다.
// 불러온 카드는 건드리지 않는다.
/**
 * @param {string} card
 * @param {Record<string, string>} errors
 * @param {Record<string, string>} [derived]
 * @returns {string[]}
 */
export function retryKeys(card, errors, derived = DERIVED_CARDS) {
	const request = derived[card] ?? card;
	const cards = [request, ...Object.keys(derived).filter((key) => derived[key] === request)];
	return cards.filter((key) => errors[key]);
}

// 카드의 '다시 시도'와 함께 다시 부를 앞 학기 요청: keys 를 그리는 요청 가운데 실패한 것(처음 나온 순서, 한 번씩).
// 앞 학기의 요청 이름은 requestGroups 의 요청 이름과 같다(diversity, composers, …, firstWorks).
/**
 * @param {string[]} keys
 * @param {string[]} failed
 * @param {Record<string, string>} [derived]
 * @returns {string[]}
 */
export function previousRetryRequests(keys, failed, derived = DERIVED_CARDS) {
	return requestGroups(keys, derived)
		.map(([request]) => request)
		.filter((request) => failed.includes(request));
}

// 다양성 응답 → 장르별 분포 카드의 봉투({ filters, total_plays, labels, values }).
// summary 는 주별/월별 버킷과 무관하다. summary.genre 에는 총계가 없어 응답의 total_plays 를 쓴다.
/** @param {any} diversity */
export function genreDistribution(diversity) {
	const { labels, values } = diversity.summary.genre;
	return { filters: diversity.filters, total_plays: diversity.total_plays, labels, values };
}

// 다양성 응답 → 시대별 분포 카드의 봉투({ filters, total_plays, labels, values, unknown_share }).
// stats/eras 와 같은 수다: summary.era 는 '미상'을 빼고 주므로, 모든 선곡이 한 시대에 들어가는 만큼
// 총계에서 모자란 수(total_plays − 합)를 stats/eras 처럼 맨 뒤의 '미상'으로 붙인다(0 이면 붙이지 않는다).
/** @param {any} diversity */
export function eraDistribution(diversity) {
	const { labels, values, unknown_share } = diversity.summary.era;
	const unknown = diversity.total_plays - values.reduce((sum, v) => sum + v, 0);
	return {
		filters: diversity.filters,
		total_plays: diversity.total_plays,
		labels: unknown > 0 ? [...labels, '미상'] : [...labels],
		values: unknown > 0 ? [...values, unknown] : [...values],
		unknown_share
	};
}

// 다양성 응답 → 선곡 다양성의 칸(시대·장르 다양성, 고유 곡 수)이 읽는 summary.
// summary 는 버킷과 무관하므로 주별/월별만 바꾸면 칸은 그대로 둔다(다시 부르는 카드가 아니다).
/** @param {any} diversity */
export const diversityTiles = (diversity) => diversity.summary;

// 실패한 카드의 이름(페이지 순서, 한 번씩): 카드를 불러오는 동안은 비운다. 이름 하나를 두 카드가 나눠 쓰면 한 번만 센다.
/**
 * @param {Record<string, boolean>} loading
 * @param {Record<string, string>} errors
 * @param {[string, string][]} cards [카드, 이름] (페이지 순서)
 * @returns {string[]}
 */
export function failedCardNames(loading, errors, cards) {
	if (cards.some(([key]) => loading[key])) return [];
	return [...new Set(cards.filter(([key]) => errors[key]).map(([, name]) => name))];
}

// 화면 낭독기에 알릴 로드 상태: 카드를 불러오는 동안은 비우고, 다 끝나면 실패한 카드의 이름(페이지 순서, 한 번씩)이나 다 불러왔음을 말한다.
// retryAll 이면 '모두 다시 시도' 단추가 보이므로 끝 문장에 그 단추도 적는다(통계).
/**
 * @param {Record<string, boolean>} loading
 * @param {Record<string, string>} errors
 * @param {[string, string][]} cards [카드, 이름] (페이지 순서)
 * @param {{ retryAll?: boolean }} [options]
 * @returns {string}
 */
export function loadStatusText(loading, errors, cards, { retryAll = false } = {}) {
	if (cards.some(([key]) => loading[key])) return '';
	const names = failedCardNames(loading, errors, cards);
	if (!names.length) return '모든 카드를 불러왔습니다.';
	const again = retryAll ? '각 카드의 다시 시도나 모두 다시 시도로' : '각 카드의 다시 시도로';
	return `카드 ${names.length.toLocaleString('ko-KR')}개를 불러오지 못했습니다: ${names.join(', ')}. ${again} 다시 부를 수 있습니다.`;
}

// 로드 상태 뒤에 지난 학기 수치가 실패했다는 말(KPI 칸 아래 줄과 같은 말)을 붙인다: 상태가 비었거나(불러오는 중) 지난 학기 이름이 없으면 그대로 둔다.
/**
 * @param {string} status loadStatusText 등의 로드 상태
 * @param {string} label 실패한 지난 학기의 이름(예: '2025-2학기'), 실패하지 않았으면 ''
 * @returns {string}
 */
export function withPreviousFailure(status, label) {
	if (!status || !label) return status;
	return `${status} 지난 학기(${label})와 견준 수치를 불러오지 못했습니다. 지난 학기 수치 다시 시도로 다시 부를 수 있습니다.`;
}

// 고른 기간에 선곡이 없을 때 통계가 카드 대신 보이는 말(작곡가 페이지·학기 결산과 같은 말투). 전체 기간이면 '아직'.
// 개인에서는 그 지기의 선곡만 센 요약이므로 이 지기가 튼 곡이 없다고 한다. 견습 포함은 그 지기가 견습으로 든
// 타임도 세므로 '지기·견습으로'라고 한다(학기 결산의 reportEmptyText 와 같은 말).
// 아직 시작하지 않은 학기(upcoming)면 전체·개인 모두 그렇다고만 한다(선곡 기록의 emptyListText 와 같은 말).
// 시대 하나로 좁힌 보기(era, 그 시대의 이름: '중세', '시대 미상')면 그 시대의 선곡이 없다고 한다:
// '이 기간에는 중세 선곡이 없습니다.', 개인 '이 기간에는 이 지기가 튼 중세 곡이 없습니다.'. '' 이면 위의 말 그대로다.
// 신청곡만(requested 'true')이면 '선곡'·'곡'이 '신청곡'이다(선곡 기록의 emptyListText 와 같다): '이 기간에는 바로크
// 신청곡이 없습니다.', 개인 '이 기간에는 이 지기가 튼 신청곡이 없습니다.'. 신청곡 제외('false')는 말이 그대로다.
// 요일 하나로 좁힌 보기(weekday, 그 요일의 이름: '토요일')면 시대보다 앞에 그 요일을 말한다: '이 기간에는 토요일
// 바로크 선곡이 없습니다.', 개인 '이 기간에는 이 지기가 튼 토요일 곡이 없습니다.'. '' 이면 위의 말 그대로다.
// 타임 하나로 좁힌 보기(slot, 그 타임의 이름: '3타임')면 요일 뒤, 시대 앞에 그 타임을 말한다: '이 기간에는 토요일
// 3타임 바로크 선곡이 없습니다.', 개인 '이 기간에는 이 지기가 튼 3타임 곡이 없습니다.'. '' 이면 위의 말 그대로다.
/**
 * @param {{ wholePeriod: boolean, individual: boolean, includeMentees?: boolean, upcoming?: boolean, era?: string, requested?: string, weekday?: string, slot?: string }} view
 * @returns {string}
 */
export function emptyPeriodText({
	wholePeriod,
	individual,
	includeMentees = false,
	upcoming = false,
	era = '',
	requested = '',
	weekday = '',
	slot = ''
}) {
	if (upcoming) return '아직 시작하지 않은 학기입니다.';
	const when = wholePeriod ? '아직' : '이 기간에는';
	const words = [weekday, slot, era].filter(Boolean).join(' ');
	const what = words ? `${words} ` : '';
	const onlyRequested = requested === 'true';
	if (!individual) return `${when} ${what}${onlyRequested ? '신청곡' : '선곡'}이 없습니다.`;
	return `${when} 이 지기가 ${includeMentees ? '지기·견습으로 ' : ''}튼 ${what}${onlyRequested ? '신청곡' : '곡'}이 없습니다.`;
}

// 선곡이 없는 기간의 말과, 그 옆에 보일 넓히는 단추(작곡가 페이지의 composerEmptyText 와 같다).
// '전체 기간에서 보기'는 기간이 이미 전체 기록(전체 기간, 또는 두 날짜가 빈 직접 지정)이 아니면 보인다.
// '전체 통계 보기'는 개인에서 같은 기간 클럽 수가 0 이 아니면 보인다. 수를 알면 말에 '· 클럽 전체 N곡'을
// 붙이고, 모르면(불러오는 중·실패) 수 없이 보인다. 클럽도 0 이면 오늘의 말 그대로이고 보이지 않는다.
// 개인에서 견습 포함이 꺼져 있고 같은 지기가 견습으로 들어간 타임까지 센 선곡 수(menteeCount)가 0 보다 크면
// '· 견습으로 591곡'을 클럽의 수 앞에 넣고 '견습 포함해 보기'(widenMentees)를 먼저 보인다(학기 결산의
// reportEmptyText 와 같다). 그 수가 0 이거나 모르면(불러오는 중·실패) 위의 말 그대로다.
// 기간 없이 같은 보기(같은 범위·지기·견습 포함)의 총 선곡 수(wholeCount)가 0 이면 '전체 기간에서 보기'는
// 보이지 않고, 0 보다 크면 '· 전체 기간 230곡'을 견습의 수 뒤, 클럽의 수 앞에 넣는다(단추의 차례).
// 모르면(불러오는 중·실패) 위의 말과 단추 그대로이고, 기간이 이미 전체 기록이면 그 수는 쓰지 않는다.
// 아직 시작하지 않은 학기(upcoming)면 아무도 틀 수 없었으므로 '아직 시작하지 않은 학기입니다'에
// '· 전체 기간 N곡'만 위의 규칙대로 붙이고, '전체 통계 보기'·'견습 포함해 보기'는 보이지 않는다.
// 시대 하나로 좁힌 보기(era)면 말이 그 시대를 말하고(emptyPeriodText), '모든 시대에서 보기'(widenEra)를 다른
// 단추보다 먼저 보인다: 그 시대만 없는 것이 가장 흔한 까닭이다. 같은 보기에서 시대만 뺀 총 선곡 수
// (eraWideCount)가 0 이면 보이지 않고, 0 보다 크면 '· 모든 시대 41곡'을 첫 문장 바로 뒤에 넣는다(선곡 기록의
// emptyListText 와 같다). 모르면(불러오는 중·실패) 수 없이 보인다. 아직 시작하지 않은
// 학기면 아무것도 틀 수 없었으므로 보이지 않고 수도 쓰지 않는다. 견습·전체 기간·클럽의 수는 페이지가 같은 시대로 센 것이다.
// 신청곡만·신청곡 제외(requested 'true'·'false')면 '신청곡 포함해 보기'(widenRequested)를 '모든 시대에서 보기'
// 다음에 보인다(선곡 기록의 '신청곡 포함해 찾기'와 같다). 규칙은 widenEra 와 같고, 그 수(requestedWideCount:
// 신청곡 필터만 뺀 수, 시대는 그대로)는 '· 신청곡 포함 7곡'으로 모든 시대의 수 뒤에 넣는다. 다른 수는 같은 신청곡 필터로 센 것이다.
// 요일 하나로 좁힌 보기(weekday, '토요일')면 말이 그 요일을 말하고(emptyPeriodText), '모든 요일에서 보기'
// (widenWeekday)를 '모든 시대에서 보기'보다 먼저 보인다(말의 차례 '토요일 바로크 신청곡'). 규칙은 widenEra 와 같고,
// 그 수(weekdayWideCount: 요일만 뺀 수, 시대·신청곡은 그대로)는 '· 모든 요일 41곡'으로 첫 문장 바로 뒤, 모든 시대의
// 수 앞에 넣는다. 다른 수는 페이지가 같은 요일로 센 것이다.
// 타임 하나로 좁힌 보기(slot, '3타임')면 말이 그 타임을 말하고(emptyPeriodText), '모든 타임에서 보기'(widenSlot)를
// '모든 요일에서 보기' 다음, '모든 시대에서 보기' 앞에 보인다(말의 차례 '토요일 3타임 바로크'). 규칙은 widenWeekday 와
// 같고, 그 수(slotWideCount: 타임만 뺀 수, 요일·시대·신청곡은 그대로)는 '· 모든 타임 41곡'으로 모든 요일의 수 뒤,
// 모든 시대의 수 앞에 넣는다. 다른 수는 페이지가 같은 타임으로 센 것이다.
/**
 * @param {{ wholePeriod: boolean, wholeRecord: boolean, individual: boolean, includeMentees?: boolean, upcoming?: boolean, era?: string, requested?: string, weekday?: string, slot?: string }} view
 * @param {number | null | undefined} clubCount 같은 기간(지기 없이) 클럽의 총 선곡 수
 * @param {number | null | undefined} [menteeCount] 같은 기간 이 지기의 견습 포함 총 선곡 수
 * @param {number | null | undefined} [wholeCount] 기간 없이 같은 보기의 총 선곡 수
 * @param {number | null | undefined} [eraWideCount] 시대만 뺀 같은 보기의 총 선곡 수
 * @param {number | null | undefined} [requestedWideCount] 신청곡 필터만 뺀 같은 보기의 총 선곡 수
 * @param {number | null | undefined} [weekdayWideCount] 요일만 뺀 같은 보기의 총 선곡 수
 * @param {number | null | undefined} [slotWideCount] 타임만 뺀 같은 보기의 총 선곡 수
 * @returns {{ text: string, widenWeekday: boolean, widenSlot: boolean, widenEra: boolean, widenRequested: boolean, widenPeriod: boolean, widenScope: boolean, widenMentees: boolean }}
 */
export function emptyPeriodState(
	{
		wholePeriod,
		wholeRecord,
		individual,
		includeMentees,
		upcoming = false,
		era = '',
		requested = '',
		weekday = '',
		slot = ''
	},
	clubCount,
	menteeCount,
	wholeCount,
	eraWideCount,
	requestedWideCount,
	weekdayWideCount,
	slotWideCount
) {
	const plain = emptyPeriodText({
		wholePeriod,
		individual,
		includeMentees,
		upcoming,
		era,
		requested,
		weekday,
		slot
	});
	const widenWeekday = !!weekday && !upcoming && weekdayWideCount !== 0;
	const widenSlot = !!slot && !upcoming && slotWideCount !== 0;
	const widenEra = !!era && !upcoming && eraWideCount !== 0;
	const widenRequested =
		(requested === 'true' || requested === 'false') && !upcoming && requestedWideCount !== 0;
	const widenPeriod = !wholeRecord && wholeCount !== 0;
	const widenScope = !upcoming && individual && clubCount !== 0;
	const widenMentees =
		!upcoming &&
		individual &&
		!includeMentees &&
		typeof menteeCount === 'number' &&
		menteeCount > 0;
	const wider =
		(widenWeekday && typeof weekdayWideCount === 'number' && weekdayWideCount > 0
			? ` · 모든 요일 ${weekdayWideCount.toLocaleString('ko-KR')}곡`
			: '') +
		(widenSlot && typeof slotWideCount === 'number' && slotWideCount > 0
			? ` · 모든 타임 ${slotWideCount.toLocaleString('ko-KR')}곡`
			: '') +
		(widenEra && typeof eraWideCount === 'number' && eraWideCount > 0
			? ` · 모든 시대 ${eraWideCount.toLocaleString('ko-KR')}곡`
			: '') +
		(widenRequested && typeof requestedWideCount === 'number' && requestedWideCount > 0
			? ` · 신청곡 포함 ${requestedWideCount.toLocaleString('ko-KR')}곡`
			: '');
	const lead = wider ? `${plain.replace(/\.$/, '')}${wider}` : plain;
	const withMentees = widenMentees
		? `${lead.replace(/\.$/, '')} · 견습으로 ${menteeCount.toLocaleString('ko-KR')}곡.`
		: lead;
	const text =
		widenPeriod && typeof wholeCount === 'number' && wholeCount > 0
			? `${withMentees.replace(/\.$/, '')} · 전체 기간 ${wholeCount.toLocaleString('ko-KR')}곡`
			: withMentees;
	if (widenScope && typeof clubCount === 'number')
		return {
			text: `${text.replace(/\.$/, '')} · 클럽 전체 ${clubCount.toLocaleString('ko-KR')}곡`,
			widenWeekday,
			widenSlot,
			widenEra,
			widenRequested,
			widenPeriod,
			widenScope,
			widenMentees
		};
	return {
		text,
		widenWeekday,
		widenSlot,
		widenEra,
		widenRequested,
		widenPeriod,
		widenScope,
		widenMentees
	};
}

// 선곡이 없는 기간이면 로드 상태 대신 카드 대신 보이는 말을 한다(카드는 보이지 않으므로 그 실패도 말하지 않는다).
// 상태가 비었으면(불러오는 중) 그대로 둔다. 지난 학기의 말(withPreviousFailure)은 그 뒤에 붙인다.
/**
 * @param {string} status loadStatusText 의 로드 상태
 * @param {string | false | null | undefined} emptyText 선곡이 없는 기간의 말, 선곡이 있으면 거짓 값
 * @returns {string}
 */
export function withEmptyPeriod(status, emptyText) {
	return status && emptyText ? emptyText : status;
}

// 로드 상태 앞(lead)·뒤(tail)에 화면에만 보이던 실패 줄을 그 줄과 단추의 말로 붙인다: 상태가 비었으면(불러오는 중) 그대로 둔다.
/**
 * @param {string} status loadStatusText 등의 로드 상태
 * @param {{ lead?: any[], tail?: any[] }} lines 실패한 줄마다 [줄의 말, 단추 이름], 실패하지 않았으면 거짓 값(건너뛴다)
 * @returns {string}
 */
export function withFailedLines(status, { lead = [], tail = [] } = {}) {
	if (!status) return status;
	/** @param {any[]} items */
	const sentences = (items) =>
		items.filter(Boolean).map(([text, button]) => `${text} ${button}로 다시 부를 수 있습니다.`);
	return [...sentences(lead), status, ...sentences(tail)].join(' ');
}
