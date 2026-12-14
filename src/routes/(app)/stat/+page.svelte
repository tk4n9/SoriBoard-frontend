<script>
	import { getContext, onDestroy, onMount, tick } from 'svelte';
	import { page } from '$app/stores';
	import { afterNavigate, goto } from '$app/navigation';
	import ChartCard from '$lib/components/stat/ChartCard.svelte';
	import ScopeToggle from '$lib/components/stat/ScopeToggle.svelte';
	import MemberSelect from '$lib/components/stat/MemberSelect.svelte';
	import PeriodSelect from '$lib/components/stat/PeriodSelect.svelte';
	import DrillPanel from '$lib/components/stat/DrillPanel.svelte';
	import TableCard from '$lib/components/stat/TableCard.svelte';
	import {
		horizontalBarOption,
		timelineOption,
		eraPieOption,
		countBarOption,
		diversityLineOption
	} from '$lib/chartOptions.js';
	import { chartTheme } from '$lib/themeStore.js';
	import {
		readStatQuery,
		statQueryHref,
		readTableView,
		writeTableView,
		tableViewHref,
		readFirstsByCount,
		writeFirstsByCount,
		firstsByCountHref,
		readLinkedCard,
		cardHref,
		readTableSorts,
		writeTableSorts,
		readToggledCards,
		writeToggledCards,
		readStatEra,
		writeStatEra,
		readStatRequested,
		writeStatRequested,
		readStatWeekday,
		writeStatWeekday,
		readStatSlot,
		writeStatSlot,
		REQUESTED_LABEL
	} from '$lib/statQuery.js';
	import { createLatestRequests } from '$lib/latestRequest.js';
	import { scheduleView, scheduleTable, scheduleHistoryLinks } from '$lib/statSchedule.js';
	import {
		slotHours,
		slotTipName,
		withSlotHours,
		slotHoursTable,
		slotChoices,
		withoutPreviousSlots,
		spanSlotHours,
		spanSlotCount,
		SLOT_HOURS_DIFFER
	} from '$lib/slotHours.js';
	import { ANSWERS_KEY, createAnswerCache, keptJson } from '$lib/answerCache.js';
	import {
		requestGroups,
		retryKeys,
		previousRetryRequests,
		eraDistribution,
		genreDistribution,
		diversityTiles,
		failedCardNames,
		loadStatusText,
		withPreviousFailure,
		withFailedLines,
		emptyPeriodState,
		withEmptyPeriod
	} from '$lib/statCards.js';
	import {
		chooseTimelineBucket,
		timelineBucketName,
		timelineView,
		padRunning,
		readDiversityBucket,
		writeDiversityBucket,
		semesterRangeOf,
		semesterOf,
		semesterIdOf,
		semesterBefore,
		bucketRange,
		bucketTipName,
		sameSpanBefore
	} from '$lib/statBucket.js';
	import {
		shareTable,
		seriesTable,
		formatEvenness,
		groupEvenness,
		unknownEraNote,
		eraOnlyText,
		oneGenreText,
		oneEraText,
		oneKnownEraText,
		diversityTrendPlan,
		topOf,
		rankCapNote,
		PERFORMER_EMPTY
	} from '$lib/statTable.js';
	import { tableCsv } from '$lib/csvTable.js';
	import {
		barItemIndex,
		drillTarget,
		drillParams,
		readDrillQuery,
		writeDrillQuery,
		drillItemIndex,
		drillMark,
		DRILL_CARDS,
		WORKS_LIMIT
	} from '$lib/statDrill.js';
	import {
		CURRENT,
		ALL,
		CUSTOM,
		readStatPeriod,
		readStatRange,
		knownPeriod,
		writeStatPeriod,
		periodRangeText,
		currentSemesterRange,
		semesterLabel
	} from '$lib/statPeriod.js';
	import {
		historyHref,
		drillWorkTargets,
		bucketHistoryLinks,
		eraHistoryLinks,
		weekdayText,
		slotText
	} from '$lib/playHistory.js';
	import { gapNote } from '$lib/bucketGaps.js';
	import { composerHref } from '$lib/composerStats.js';
	import {
		reportHref,
		previousSemester,
		emptyViewChangeText,
		comparesWithPrevious,
		noPreviousPlaysText,
		evennessChangeText,
		mixTable,
		rankChangeTable,
		previousRankHrefs,
		rankedWithin,
		rankNotes,
		chartTieNote,
		firstIdSet,
		firstsTable,
		ongoingText,
		upcomingText,
		semesterUpcoming
	} from '$lib/semesterReport.js';
	import {
		hasPeriodStart,
		firstsSubtitle,
		firstsEmptyText,
		firstsNoneText,
		firstsAllNewText,
		byCount,
		firstDayHref
	} from '$lib/statFirsts.js';
	import { memberFileText } from '$lib/statFileName.js';
	import { pageTitle, periodTitle, printViewText } from '$lib/statTitle.js';
	import { clubShareText, previousShareText } from '$lib/statShare.js';
	import {
		splitSpellings,
		splitSpellingNote,
		duplicatesSearch,
		catalogViewHref,
		DEFAULT_KIND,
		MUSIC_SPLIT_LEAD,
		drillSplitNote,
		firstSpellingSplits,
		firstSpellingNote,
		FIRST_SPELLING_LEAD,
		FIRST_MUSIC_LEAD
	} from '$lib/catalogSpelling.js';
	import {
		catalogEraHref,
		eraCatalogLinks,
		eraLabel,
		ERAS,
		UNKNOWN_ERA
	} from '$lib/composerCatalog.js';
	import {
		tasteComposers,
		tasteTable,
		tasteCsv,
		tasteNote,
		tasteBarNotes,
		tasteDrillIndex,
		tastePrevious,
		formatRatio,
		TASTE_EMPTY,
		TASTE_LIMIT,
		TASTE_MIN_PLAYS,
		TASTE_MIN_RATIO
	} from '$lib/statTaste.js';

	// 시대 미상 경고의 '작곡가 정리' 링크: 시대 미상 작곡가만 골라 연다(머리의 링크는 모든 시대).
	const unknownEraHref = catalogEraHref('/stat/composers', UNKNOWN_ERA);

	// 범위·지기·견습 포함·기간·시대·신청곡·주별/월별·열린 drill-down 패널은 URL에도 둔다(링크로 같은 보기를 연다). 페이지가 시작될 때 읽고,
	// 같은 페이지의 링크(지난 학기 칸)와 뒤로·앞으로 때 다시 읽는다(아래 afterNavigate).
	const initial = readStatQuery($page.url.searchParams);
	let scope = initial.scope;
	let userId = initial.userId;
	let includeMentees = initial.includeMentees;
	// 시대 하나(era=바로크)로 좁힌 보기: 모든 카드와 KPI 칸이 그 시대만 센다. '' 이면 모든 시대(statQuery.js).
	let era = readStatEra($page.url.searchParams);
	// 신청곡만('true')·신청곡 제외('false')로 좁힌 보기(requested): 시대와 같이 모든 카드가 그것만 센다. '' 이면 신청곡 포함.
	let requested = readStatRequested($page.url.searchParams);
	// 요일 하나(weekday=5 는 토요일, 0 = 월 … 6 = 일)로 좁힌 보기: 시대·신청곡과 같이 모든 카드가 그 요일만 센다. '' 이면 모든 요일.
	let weekday = readStatWeekday($page.url.searchParams);
	const WEEKDAY_IDS = ['0', '1', '2', '3', '4', '5', '6']; // 요일 select 의 차례(월 … 일)
	// 타임 하나(slot=3 은 3타임)로 좁힌 보기: 요일과 같이 모든 카드가 그 타임만 센다. '' 이면 모든 타임.
	let slot = readStatSlot($page.url.searchParams);
	// 모든 차트 표로 보기(view=table): 누르면 모든 차트 카드가 표를 보인다. 카드의 '표로 보기'는 그 카드만 바꾼다.
	let allTables = readTableView($page.url.searchParams);
	// 표의 정렬(차트 카드의 표로 보기와 drill-down 패널, DataTable)도 URL의 sort 에 둔다(statQuery.js, 작곡가 페이지와 같다):
	// 행의 링크로 나갔다가 뒤로 와도, 다시 불러오거나 링크로 열어도 같은 정렬이다. 카드 이름은 composers·soloists·
	// conductors·orchestras·eras·genres·timeline·works·taste·counts(선곡 수)·diversity(다양성 추이), 표 카드는
	// first_players·first_conductors·first_orchestras(처음 튼 연주자·지휘자·오케스트라), 패널은 drill.
	// 패널의 정렬은 그 대상의 것이다: 다른 막대·행을 열거나 닫으면 풀고, URL의 패널을 다시 열 때(뒤로·링크)만 남긴다.
	// tableSortsKey 는 URL에 있는 값이다: 바뀔 때만 쓴다(처음 열 때는 쓰지 않는다).
	let tableSorts = readTableSorts($page.url.searchParams);
	let tableSortsKey = sortsKey(tableSorts);
	// 카드의 '표로 보기'로 페이지의 보기와 달리 둔 카드(URL의 toggled). 모든 차트 표로 보기를 누르면 비운다.
	let toggledCards = readToggledCards($page.url.searchParams);
	let period = readStatPeriod($page.url.searchParams); // 'current' | 'all' | 'custom' | 학기 id
	// 직접 지정 범위(YYYY-MM-DD, 빈 값 = 그쪽이 열림).
	let { start: customStart, end: customEnd } =
		period === CUSTOM ? readStatRange($page.url.searchParams) : { start: '', end: '' };
	// PeriodSelect 가 불러온 학기 목록: 학기 버킷의 링크를 그 학기(semester_id)로 연다.
	let semesters = [];

	// 보기가 바뀌면 URL을 바꾼다. 히스토리를 쌓지 않고, 포커스·스크롤도 그대로 둔다.
	// goto 의 프로미스를 돌려준다(끝난 뒤에 스크롤해야 하는 drill-down 패널이 기다린다).
	function syncUrl() {
		const url = new URL($page.url);
		writeStatPeriod(url.searchParams, period, { start: customStart, end: customEnd });
		writeDiversityBucket(url.searchParams, diversityBucket);
		writeDrillQuery(url.searchParams, drill ?? linkedDrill);
		writeTableView(url.searchParams, allTables);
		writeFirstsByCount(url.searchParams, firstsByCount);
		writeTableSorts(url.searchParams, tableSorts);
		writeToggledCards(url.searchParams, toggledCards);
		writeStatEra(url.searchParams, era);
		writeStatRequested(url.searchParams, requested);
		writeStatWeekday(url.searchParams, weekday);
		writeStatSlot(url.searchParams, slot);
		return goto(statQueryHref(url, { scope, userId, includeMentees }), {
			replaceState: true,
			keepFocus: true,
			noScroll: true
		});
	}
	// 카드의 '표로 보기'(ChartCard 의 tabletoggle, 새 값): 페이지의 보기와 달라졌으면 toggled 에 넣고, 같아졌으면 뺀다.
	/**
	 * @param {string} key
	 * @param {boolean} shown
	 */
	function toggleCard(key, shown) {
		const others = toggledCards.filter((k) => k !== key);
		toggledCards = shown !== allTables ? [...others, key] : others;
		syncUrl();
	}
	/** @param {Record<string, { name: string, direction: 'ascending' | 'descending' } | null>} sorts */
	function sortsKey(sorts) {
		const params = new URLSearchParams();
		writeTableSorts(params, sorts);
		return params.get('sort') ?? '';
	}
	// 표의 정렬이 바뀌면(머리줄 단추) URL에 쓴다. 새 표에 그 열이 없어도 DataTable 은 정렬을 그대로 둔다.
	$: if (sortsKey(tableSorts) !== tableSortsKey) {
		tableSortsKey = sortsKey(tableSorts);
		syncUrl();
	}
	// drill-down 패널의 정렬을 푼다(다른 대상을 열거나 닫을 때). 키도 맞춰 두어 위 $: 가 한 번 더 쓰지 않는다.
	function clearDrillSort() {
		if (!tableSorts.drill) return;
		tableSorts = { ...tableSorts, drill: null };
		tableSortsKey = sortsKey(tableSorts);
	}

	// 기본 기간 = 가장 최근 학기의 시작일부터 오늘까지(선곡 기록과 같은 규칙, statPeriod.js).
	let { start: startDate, end: endDate } = currentSemesterRange();

	let diversityBucket = readDiversityBucket($page.url.searchParams); // 'week' | 'month'
	// 기간별 선곡 추이의 단위: 한 학기를 넘으면 학기별, 아니면 토글이 보이지 않는 쪽(statBucket.js).
	const nextTimelineBucket = () =>
		chooseTimelineBucket(
			period === CUSTOM
				? { period, start: customStart, end: customEnd }
				: { period, start: startDate, end: endDate },
			diversityBucket,
			endDate
		);
	let timelineBucket = nextTimelineBucket();
	// 백엔드가 적용했다고 돌려준 기간(filters). 기간이 바뀔 때만 비운다.
	let appliedFilters = null;

	// 현재 필터를 쿼리스트링으로. withMember 가 false 면 개인 범위여도 지기를 빼고 클럽 전체를 묻는다.
	// 고른 시대(era)·신청곡(requested)·요일(weekday)·타임(slot)은 모든 요청에 넣는다(클럽 전체·앞 학기·drill-down·전체
	// 기간 요청도 그것만 센다).
	// extra 가 기간(start·end 또는 semester_id)을 주면 보기의 기간 대신 그것만 보낸다(앞 학기 요청).
	// extra 의 빈 era·requested·weekday·slot 은 그 필터를 뺀다(빈 보기의 '· 모든 시대 41곡'·'· 신청곡 포함 7곡'·'· 모든 요일
	// 41곡'): 주소가
	// 그 단추가 여는 보기의 것과 같아 답을 함께 쓴다.
	const PERIOD_KEYS = ['start', 'end', 'semester_id'];
	function buildQuery(extra = {}, withMember = true) {
		const params = new URLSearchParams();
		if (period === CURRENT) {
			if (startDate) params.set('start', startDate);
			if (endDate) params.set('end', endDate);
		} else if (period === CUSTOM) {
			if (customStart) params.set('start', customStart);
			if (customEnd) params.set('end', customEnd);
		} else if (period !== ALL) {
			params.set('semester_id', period);
		}
		if (PERIOD_KEYS.some((key) => key in extra)) PERIOD_KEYS.forEach((key) => params.delete(key));
		if (withMember && scope === 'individual' && userId) {
			params.set('user_id', userId);
			if (includeMentees) params.set('include_mentees', 'true');
		}
		if (era) params.set('era', era);
		if (requested) params.set('requested', requested);
		if (weekday) params.set('weekday', weekday);
		if (slot) params.set('slot', slot);
		for (const [k, v] of Object.entries(extra))
			if (v === '' && ['era', 'requested', 'weekday', 'slot'].includes(k)) params.delete(k);
			else params.set(k, v);
		const s = params.toString();
		return s ? `?${s}` : '';
	}

	// signal: 그 요청이 더는 어느 카드의 최신도 아니면 취소된다(latestRequest.js). 취소되면 fetch 가 실패하지만,
	// 그때는 isLatest 가 거짓이라 아무것도 알리지 않는다.
	// 방금(answers 의 ttl, 2분 안에) 받은 같은 주소의 응답이 있으면 묻지 않고 그것을 돌려준다(answerCache.js).
	// 실패·취소된 요청은 넣지 않으므로 '다시 시도'는 늘 서버에 묻는다.
	async function getJson(endpoint, extra, withMember = true, signal = undefined) {
		const url = `/api/stats/${endpoint}${buildQuery(extra, withMember)}`;
		const kept = answers.get(url);
		if (kept !== undefined) return kept;
		const res = await fetch(url, { signal });
		if (!res.ok) throw new Error(`${endpoint} 실패`);
		const json = await res.json();
		answers.set(url, json);
		return json;
	}

	// 순위 카드의 차트 길이. 이번 기간은 표로 보기·CSV에 모두 싣도록 백엔드의 상한(WORKS_LIMIT, 100)까지
	// 부르고, 앞 학기는 모두(limit=all) 불러 표의 지난 학기 칸에 참 순위를 적는다('23위', '140위').
	const LIMITS = { composers: 12, soloists: 12, conductors: 10, orchestras: 10, works: 10 };
	// 카드는 따로 불러오고, 실패하면 그 카드에만 오류를 띄운다. 요청 하나가 여러 카드를 그릴 수 있다:
	// 시대·장르별 분포와 선곡 다양성의 칸은 따로 부르지 않고 다양성 응답으로 그린다(statCards.js).
	const cardRequests = {
		summary: (signal) => getJson('summary', {}, true, signal),
		composers: (signal) => getJson('composers', { limit: WORKS_LIMIT }, true, signal),
		soloists: (signal) => getJson('soloists', { limit: WORKS_LIMIT }, true, signal),
		conductors: (signal) => getJson('conductors', { limit: WORKS_LIMIT }, true, signal),
		orchestras: (signal) => getJson('orchestras', { limit: WORKS_LIMIT }, true, signal),
		timeline: (signal) => getJson('timeline', { bucket: timelineBucket }, true, signal),
		diversity: (signal) => getJson('diversity', { bucket: diversityBucket }, true, signal),
		works: (signal) => getJson('works', { limit: WORKS_LIMIT }, true, signal),
		// 요일별·타임별 선곡: 선곡이 있는 요일·타임만 온다(빈 칸은 statSchedule.js 가 0 으로 채운다).
		// 요일 하나를 골랐으면(?weekday=) 요일별 선곡은 그리지 않고 말만 보이므로(weekdayOnly) 부르지 않는다.
		weekdays: (signal) => (weekday ? null : getJson('weekdays', {}, true, signal)),
		// 타임 하나를 골랐으면(?slot=) 타임별 선곡도 그리지 않고 말만 보이므로(slotOnly) 부르지 않는다.
		slots: (signal) => (slot ? null : getJson('slots', {}, true, signal)),
		// 개인 범위만: 지기를 뺀 같은 기간 클럽 전체의 작곡가 모두(limit=all). 취향 카드가 지기의 작곡가(위
		// composers)와 견준다: 상위 100에서 자르면 클럽이 드물게 튼 작곡가(지기의 취향)를 견주지 못한다.
		clubComposers: (signal) =>
			scope === 'individual' ? getJson('composers', { limit: 'all' }, false, signal) : null,
		// 시작이 없는 기간이면 firsts 는 지금까지 튼 모든 것을 주므로 부르지 않는다(null, statFirsts.js).
		firstComposers: (signal) =>
			hasFirsts() ? getJson('firsts', { kind: 'composer' }, true, signal) : null,
		firstWorks: (signal) =>
			hasFirsts() ? getJson('firsts', { kind: 'work' }, true, signal) : null,
		// 처음 튼 연주자·지휘자·오케스트라: 그 카드의 표, 그리고 많이 튼 독주자·지휘자·오케스트라의 '첫 선곡'.
		firstPlayers: (signal) =>
			hasFirsts() ? getJson('firsts', { kind: 'player' }, true, signal) : null,
		firstConductors: (signal) =>
			hasFirsts() ? getJson('firsts', { kind: 'conductor' }, true, signal) : null,
		firstOrchestras: (signal) =>
			hasFirsts() ? getJson('firsts', { kind: 'orchestra' }, true, signal) : null
	};
	const hasFirsts = () =>
		hasPeriodStart({ period, start: period === CUSTOM ? customStart : startDate });
	// 다른 카드의 응답에서 꺼내 그리는 카드.
	const pickCard = { eras: eraDistribution, genres: genreDistribution, diversityTiles };
	const CARD_KEYS = [...Object.keys(cardRequests), ...Object.keys(pickCard)];

	/** @type {Record<string, any>} */
	let data = {};
	/** @type {Record<string, boolean>} */
	let loading = Object.fromEntries(CARD_KEYS.map((key) => [key, true]));
	/** @type {Record<string, string>} */
	let errors = {};
	$: ({
		summary,
		composers,
		soloists,
		conductors,
		orchestras,
		timeline,
		eras,
		genres,
		diversity,
		works
	} = data);
	// 선곡 다양성의 칸: 다양성 응답의 summary. 주별/월별만 바꾸면 다시 부르지 않고 그대로 둔다.
	$: tiles = data.diversityTiles;
	// 요약을 받았는데 선곡이 0이면 카드 대신 한 줄로 알린다(작곡가 페이지·학기 결산과 같다).
	// 불러오는 중(null)·실패에는 카드 그대로다. 카드는 숨은 동안에도 지금처럼 부른다.
	$: empty = summary?.total_plays === 0;
	// 고른 지기가 튼 곡이 없는 개인 보기: KPI 칸에 클럽 몫 줄과 '0 · 지난 학기 0'을 쓰지 않는다(전체는 그대로).
	$: individualEmpty = empty && scope === 'individual' && !!userId;
	// 개인이면 같은 기간 클럽의 총 선곡(clubSummary)을 붙이고 넓히는 단추를 보인다(statCards.js).
	// 견습 포함이 꺼져 있으면 그 지기가 견습으로 든 타임까지 센 선곡(menteeSummary)도 붙인다.
	// 기간이 전체 기록이 아니면 기간 없이 같은 보기의 총 선곡(wholeSummary)도 붙인다.
	$: wholeRecord = period === ALL || (period === CUSTOM && !customStart && !customEnd);
	// 아직 시작하지 않은 학기(머리말의 '시작 전', upcoming)면 전체·개인 모두 그렇다고만 한다.
	// 요일을 골랐으면 말이 그 요일을 말하고 '모든 요일에서 보기'를 가장 먼저 보인다(weekdayName).
	// 타임을 골랐으면 말이 그 타임을 말하고 '모든 타임에서 보기'를 그다음에 보인다(slotName).
	// 시대를 골랐으면 말이 그 시대를 말하고 '모든 시대에서 보기'를 그다음에 보인다(eraName, 시대 미상은 '시대 미상').
	// 신청곡만이면 '신청곡이 없습니다', 신청곡 필터가 있으면 '신청곡 포함해 보기'를 그다음에 보인다.
	$: emptyState = emptyPeriodState(
		{
			wholePeriod: period === ALL,
			wholeRecord,
			individual: scope === 'individual',
			includeMentees,
			upcoming: !!upcoming,
			era: eraName,
			requested,
			weekday: weekdayName,
			slot: slotName
		},
		clubSummary?.total_plays,
		menteeSummary?.total_plays,
		wholeSummary?.total_plays,
		eraWideSummary?.total_plays,
		requestedWideSummary?.total_plays,
		weekdayWideSummary?.total_plays,
		slotWideSummary?.total_plays
	);
	// 칸의 고른정도: 잴 것이 없으면(불러오는 중·실패·센 선곡 없음) null 이고 칸은 '—'다.
	$: eraEvenness = groupEvenness(tiles?.era);
	$: genreEvenness = groupEvenness(tiles?.genre);

	// 카드마다 자기를 덮는 가장 최근 요청의 응답만 반영한다. 늦게 도착한 이전 요청의 응답은 버린다.
	const requests = createLatestRequests();
	// 받은 응답을 2분 동안 기억한다: 방금 본 보기로 돌아오면 다시 묻지 않고 바로 그린다. 기억은 통계의
	// 레이아웃이 건네므로(stat/+layout.svelte) 작곡가 페이지·학기 결산에 갔다가 돌아와도 남아 있다.
	const answers = getContext(ANSWERS_KEY) ?? createAnswerCache();
	// 페이지를 떠나면 아직 기다리던 요청을 끊는다: 다음 페이지의 요청이 브라우저의 대기열에서 그 뒤에 서지 않게.
	onDestroy(() => requests.abortAll());

	async function load(keys) {
		// 개인 범위인데 지기 미선택이면 로드 보류.
		if (scope === 'individual' && !userId) return;
		// 링크·새로 고침·뒤로로 처음 열면 학기 목록이 아직 없어 그 학기가 시작 전인지 모른다(unsureNow).
		const unsure = keys.includes('summary') && unsureNow();
		if (keys.includes('summary')) {
			loadPreviousSummary();
			loadClubSummary(unsure);
			// 견습 포함·전체 기간·모든 요일·모든 타임·모든 시대·신청곡 포함 선곡은 새 요약이 0 일 때만 부른다: 그 전에는
			// 이전 보기의 수가 남지 않게 비운다.
			requests.begin([
				'menteeSummary',
				'wholeSummary',
				'weekdayWideSummary',
				'slotWideSummary',
				'eraWideSummary',
				'requestedWideSummary'
			]);
			menteeSummary = null;
			wholeSummary = null;
			weekdayWideSummary = null;
			slotWideSummary = null;
			eraWideSummary = null;
			requestedWideSummary = null;
		}
		const id = requests.begin(keys);
		for (const key of keys) {
			// 불러오는 동안(그리고 실패한 뒤) 이전 필터의 수치가 새 필터의 이름으로 남아 보이지 않도록 비운다.
			data[key] = null;
			loading[key] = true;
			errors[key] = '';
		}
		// 아직 시작하지 않은 학기면 요약만 먼저 묻는다: 선곡이 0 이면(빈 보기는 요약만 읽는다) 다른 카드와
		// 열린 패널(loadDrill 의 hold)은 묻지 않고, 선곡이 있거나 요약이 실패하면 그때 지금처럼 부른다.
		// 그동안 카드와 패널은 불러오는 중이다. 학기 목록이 아직 없으면 목록과 요약 가운데 먼저 오는 쪽을
		// 기다린다: 목록이 먼저 와 시작한 학기면 요약을 기다리지 않고 바로 묻는다(클럽 몫도 같다).
		const later =
			keys.includes('summary') && (unsure || upcomingNow())
				? keys.filter((key) => key !== 'summary')
				: [];
		const drillId = later.length ? heldDrill : null;
		if (later.length) heldDrill = null;
		const asked = Promise.allSettled(
			requestGroups(keys.filter((key) => !later.includes(key))).map(async ([request, cards]) => {
				// 주별/월별로 다양성만 다시 부르면 시대·장르 카드는 덮이지 않으므로, 진행 중인 전체 로드의
				// 다양성 응답이 그 카드들을 채운다(summary 는 버킷과 무관하다).
				const latest = () => cards.filter((key) => requests.isLatest(key, id));
				// 이 요청이 그리는 카드가 모두 더 새 요청으로 넘어가면 취소된다(await 앞에서 받는다).
				const signal = requests.signal(id, cards);
				try {
					const result = await cardRequests[request](signal);
					// 부르지 않은 카드(null)는 비운 채로 둔다.
					if (result == null) return;
					for (const key of latest()) {
						data[key] = pickCard[key] ? pickCard[key](result) : result;
						// 모든 통계 응답이 적용된 기간(filters)을 돌려준다.
						appliedFilters = result.filters;
						openLinkedDrill(key);
						if (key === 'summary' && data.summary?.total_plays === 0) {
							loadMenteeSummary();
							loadWholeSummary();
							loadWeekdayWideSummary();
							loadSlotWideSummary();
							loadEraWideSummary();
							loadRequestedWideSummary();
						}
					}
				} catch (e) {
					const failed = latest();
					if (failed.length) console.error(`통계 로딩 실패 (${request})`, e);
					for (const key of failed) errors[key] = '불러오지 못했습니다';
				} finally {
					for (const key of latest()) loading[key] = false;
				}
			})
		);
		// 미룬 카드·패널·클럽 몫을 이 보기의 것만 놓는다. none(요약이 0)이면 카드·패널은 묻지 않는다. 클럽 몫은
		// 빈 줄도 읽으므로 그때 부른다(시작 전인지는 loadClubSummary 가 그때의 목록으로 잰다).
		let released = false;
		const release = async (none) => {
			released = true;
			if (unsure && requests.isLatest('summary', id)) loadClubSummary();
			if (drillId != null && requests.isLatest('drill', drillId)) {
				if (none) drillLoading = false;
				else loadDrill();
			}
			const waiting = later.filter((key) => requests.isLatest(key, id));
			if (none) for (const key of waiting) loading[key] = false;
			else if (waiting.length) await load(waiting);
		};
		if (unsure && later.length) whenList(() => !released && !upcomingNow() && release(false));
		await asked;
		if (!released && (later.length || unsure))
			await release(requests.isLatest('summary', id) && data.summary?.total_plays === 0);
	}
	// 취향 카드는 지기의 작곡가(많이 튼 작곡가와 같은 요청)와 클럽의 작곡가로 그린다: 실패한 쪽만 다시 부른다.
	function retryTaste() {
		for (const key of ['composers', 'clubComposers']) if (errors[key]) retry(key);
	}
	// '다시 시도': 그 카드의 요청이 그리는 카드 가운데 실패한 것만 한 번에 다시 부른다(statCards.js).
	// loadAll 과 달리 drill-down 패널과 기간별 선곡 추이의 단위는 그대로 둔다.
	// 그 카드의 앞 학기 요청도 실패했으면 retryPrevious 처럼 같은 토큰으로 함께 다시 부른다
	// (요약을 다시 부르면 load 가 앞 학기를 모두 다시 부른다).
	function retry(key) {
		const keys = retryKeys(key, errors);
		if (!keys.includes('summary')) {
			const again = previousRetryRequests(keys, previousFailed);
			previousFailed = previousFailed.filter((name) => !again.includes(name));
			again.forEach(askPrevious);
		}
		return load(keys);
	}
	// KPI 줄의 '다시 시도'는 누르면 줄째 사라지므로, 포커스를 다시 불러오는 칸들로 옮긴다.
	function retryRow(key, row) {
		row?.focus();
		retry(key);
	}
	let summaryRow;
	// 많이 튼 작곡가·곡·지휘자·오케스트라 카드: 위 KPI 숫자가 그 카드의 표를 연다(openTable).
	// 시대별·장르별 분포 카드: 선곡 다양성의 시대·장르 다양성 %가 그 카드의 표를 연다.
	let cards = {};
	let tilesRow;
	const loadAll = () => {
		timelineBucket = nextTimelineBucket();
		loadDrill(upcomingNow() || unsureNow());
		return load(CARD_KEYS);
	};

	// 기간이 목록의 학기면 KPI 칸 아래에 바로 앞 학기와 견준 줄을 둔다(학기 결산과 같다).
	// 앞 학기의 요약은 같은 범위·지기·견습 포함으로 요약과 함께 부르고, 실패하면 줄만 없다.
	// 앞 학기의 요청이 하나라도 실패하면 KPI 칸 아래에 그 학기를 밝히고, 실패한 요청만 다시 부르게 한다.
	// 시대·장르의 표도 앞 학기의 비율과 견준다(학기 결산의 mixTable). 실패하면 그 표만 지금과 같다.
	// 선곡 다양성의 칸도 앞 학기의 다양성 응답과 견준다(summary 는 버킷과 무관하므로 월별로 부른다).
	// 많이 튼 표에는 앞 학기의 모든 행(limit=all)에서의 순위를 붙인다(학기 결산의 rankChangeTable): 동점은 같은
	// 순위이고, 목록에 없으면 '없음'이다.
	// 처음 튼 작곡가·곡·연주자·지휘자·오케스트라의 부제에는 앞 학기에 처음 튼 수를 붙인다(같은 firsts 를 kind 별로
	// 부른다). 많이 튼 독주자·지휘자·오케스트라의 지난 학기 칸의 '첫 선곡'은 이 보기의 처음 튼 카드가 읽는다.
	// 진행 중인 학기면 앞 학기도 첫날부터 같은 날수만큼만 센다(previousSpan): 모든 앞 학기 요청과 drill-down,
	// 지난 학기 칸의 링크가 같은 기간을 쓴다.
	let previousSummary = null;
	let previousEras = null;
	let previousGenres = null;
	let previousWeekdays = null; // 요일별·타임별 선곡 표의 지난 학기 칸(scheduleView 로 채운 앞 학기)
	let previousSlots = null;
	let previousTiles = null;
	let previousFirstComposers = null;
	let previousFirstWorks = null;
	let previousFirstPlayers = null;
	let previousFirstConductors = null;
	let previousFirstOrchestras = null;
	let previousClubSummary = null; // 개인 범위에서 앞 학기 클럽 전체의 요약(지난 학기의 몫)
	let previousClubComposers = null; // 개인 범위에서 앞 학기 클럽 전체의 작곡가(취향의 지난 학기 배율)
	/** @type {Record<string, any>} 순위 카드별 앞 학기의 목록(LIMITS 의 키) */
	let previousRanks = {};
	let previousAsked = null; // 마지막으로 부른 앞 학기 id(없으면 null)
	let previousTarget = null; // 마지막으로 부른 앞 학기
	let previousSpan = null; // 마지막으로 부른 앞 학기의 같은 기간({ start, end }, 학기 전체면 null)
	let previousToken = 0; // 이전 보기의 늦은 응답은 버린다.
	/** @type {string[]} 실패한 앞 학기 요청(엔드포인트). KPI 칸 아래에 다시 시도와 함께 알린다. */
	let previousFailed = [];
	// 이번 학기는 id 가 아닌 날짜 범위라, 그 시작일의 학기보다 앞선 가장 최근 학기와 견준다(statBucket.js).
	const previousOf = (p, list) => {
		if (p === CURRENT) return semesterBefore(semesterOf(startDate), list);
		const chosen = list.find((s) => String(s.id) === p);
		// 아직 시작하지 않은 학기는 견줄 것이 없다(학기 결산과 같다): 지난 학기를 부르지도 보이지도 않는다.
		return chosen && !semesterUpcoming(chosen, endDate) ? previousSemester(chosen, list) : null;
	};
	// 진행 중인 학기(이번 학기, 또는 오늘이 든 학기)와 견줄 앞 학기의 같은 기간(statBucket.js). 끝난 학기를
	// 고르면 null 이고 앞 학기 전체와 견준다. endDate 는 처음 연 날이다(머리말의 '진행 중'과 같다).
	const previousSpanOf = (p, list) => {
		const previous = previousOf(p, list);
		if (!previous) return null;
		const range = bucketRange('semester', `${previous.year}-${previous.semester_num}`);
		if (p === CURRENT) return sameSpanBefore(range, startDate, endDate);
		const own = semesterRangeOf(p, list);
		return ongoingText(own, endDate) ? sameSpanBefore(range, own.start, endDate) : null;
	};
	// 앞 학기 요청의 기간: 같은 기간이 있으면 그 날짜, 없으면 앞 학기 전체(buildQuery 는 보기의 기간을 뺀다).
	const previousPeriod = (span, previous) =>
		span ? { start: span.start, end: span.end } : { semester_id: String(previous.id) };
	// 앞 학기의 시대·장르도 지금 학기의 카드처럼 다양성 응답에서 꺼낸다(요청 하나, stats/eras·genres 와 같은 수).
	// 월별 버킷이면 쓰지 않는 timeline 이 작다.
	const previousRequests = {
		summary: { apply: (result) => (previousSummary = result) },
		// 개인 범위에서만: 지기를 뺀 앞 학기 클럽 전체(withMember: false). 지난 학기의 몫을 잰다.
		clubSummary: {
			endpoint: 'summary',
			withMember: false,
			apply: (result) => (previousClubSummary = result)
		},
		// 개인 범위에서만: 지기를 뺀 앞 학기 클럽 전체의 작곡가. 취향의 지난 학기 배율을 지기의 것(composers)과 견준다.
		clubComposers: {
			endpoint: 'composers',
			withMember: false,
			extra: { limit: 'all' },
			apply: (result) => (previousClubComposers = result)
		},
		diversity: {
			extra: { bucket: 'month' },
			apply: (result) => {
				previousTiles = diversityTiles(result);
				previousEras = eraDistribution(result);
				previousGenres = genreDistribution(result);
			}
		},
		weekdays: { apply: (result) => (previousWeekdays = scheduleView(result, 'weekday')) },
		slots: { apply: (result) => (previousSlots = scheduleView(result, 'slot')) },
		firstComposers: {
			endpoint: 'firsts',
			extra: { kind: 'composer' },
			apply: (result) => (previousFirstComposers = result)
		},
		firstWorks: {
			endpoint: 'firsts',
			extra: { kind: 'work' },
			apply: (result) => (previousFirstWorks = result)
		},
		firstPlayers: {
			endpoint: 'firsts',
			extra: { kind: 'player' },
			apply: (result) => (previousFirstPlayers = result)
		},
		firstConductors: {
			endpoint: 'firsts',
			extra: { kind: 'conductor' },
			apply: (result) => (previousFirstConductors = result)
		},
		firstOrchestras: {
			endpoint: 'firsts',
			extra: { kind: 'orchestra' },
			apply: (result) => (previousFirstOrchestras = result)
		},
		...Object.fromEntries(
			Object.keys(LIMITS).map((key) => [
				key,
				{
					apply: (result) => (previousRanks = { ...previousRanks, [key]: result }),
					extra: { limit: 'all' }
				}
			])
		)
	};
	async function askPrevious(endpoint) {
		const id = previousToken;
		// 기록이 endpoint 를 밝히면 그것을 부른다(키가 같은 엔드포인트를 둘이 나눠 쓸 때).
		const {
			apply,
			extra = {},
			endpoint: path = endpoint,
			withMember = true
		} = previousRequests[endpoint];
		try {
			// 보기의 기간 대신 앞 학기의 기간(같은 기간 또는 학기 전체)만 보내고, 지기는 그대로다.
			const result = await getJson(
				path,
				{ ...extra, ...previousPeriod(previousSpan, previousTarget) },
				withMember,
				requests.signal(id, ['previousSummary'])
			);
			if (requests.isLatest('previousSummary', id)) apply(result);
		} catch (e) {
			if (requests.isLatest('previousSummary', id)) {
				console.error(`통계 로딩 실패 (지난 학기 ${endpoint})`, e);
				previousFailed = [...previousFailed, endpoint];
			}
		}
	}
	async function loadPreviousSummary() {
		previousToken = requests.begin(['previousSummary']);
		const previous = previousOf(period, semesters);
		previousAsked = previous?.id ?? null;
		previousTarget = previous;
		previousSpan = previousSpanOf(period, semesters);
		previousFailed = [];
		previousSummary = null;
		previousEras = null;
		previousGenres = null;
		previousWeekdays = null;
		previousSlots = null;
		previousTiles = null;
		previousFirstComposers = null;
		previousFirstWorks = null;
		previousFirstPlayers = null;
		previousFirstConductors = null;
		previousFirstOrchestras = null;
		previousClubSummary = null;
		previousClubComposers = null;
		previousRanks = {};
		if (!previous || (scope === 'individual' && !userId)) return;
		const individual = scope === 'individual' && userId;
		await Promise.allSettled(
			Object.keys(previousRequests)
				.filter((key) => !['clubSummary', 'clubComposers'].includes(key) || individual)
				// 요일 하나를 골랐으면 요일별 선곡의 지난 학기 칸도 쓰지 않으므로 묻지 않는다(cardRequests 와 같다).
				.filter((key) => key !== 'weekdays' || !weekday)
				.filter((key) => key !== 'slots' || !slot)
				.map(askPrevious)
		);
	}
	// 개인 범위에서 지기를 고르면 KPI 칸 아래에 같은 기간 클럽 전체에서의 몫을 쓴다('클럽 342곡 중 12.3%').
	// 클럽의 요약은 지기를 뺀 같은 기간으로 요약과 함께 부르고, 실패하면 줄 대신 KPI 칸 아래에 그렇다고 쓴다.
	let clubSummary = null;
	let clubFailed = false;
	// 아직 시작하지 않은 학기(머리말의 '시작 전')면 빈 줄은 클럽·견습 수를 쓰지 않으므로 묻지 않는다.
	// 부르는 그때의 기간·학기 목록으로 잰다. 목록이 아직 없으면(unsureNow) 모르므로, load 가 목록과 요약 가운데
	// 먼저 오는 쪽을 기다렸다가 부른다(hold 면 비우기만 한다). 견습·모든 시대·신청곡 포함 수는 요약이 0 일 때
	// 부르므로, 그때도 목록이 없으면(요약이 먼저 왔거나 목록을 못 받았으면) 지금처럼 묻는다.
	const upcomingNow = () => !!upcomingText(semesterRangeOf(period, semesters), endDate);
	const unsureNow = () => ![CURRENT, ALL, CUSTOM].includes(period) && !semesters.length;
	// 학기 목록이 오면 부를 일: 받은 그때, 목록으로 부르는 앞 학기 요청보다 먼저 부른다(카드가 그 뒤에 서지 않게).
	/** @type {Array<() => unknown>} */
	const listWaiters = [];
	const whenList = (fn) => (semesters.length ? fn() : listWaiters.push(fn));
	$: if (semesters.length) for (const fn of listWaiters.splice(0)) fn();
	async function loadClubSummary(hold = false) {
		const id = requests.begin(['clubSummary']);
		clubSummary = null;
		clubFailed = false;
		if (hold || scope !== 'individual' || !userId || upcomingNow()) return;
		try {
			const result = await getJson('summary', {}, false, requests.signal(id, ['clubSummary']));
			if (requests.isLatest('clubSummary', id)) clubSummary = result;
		} catch (e) {
			if (requests.isLatest('clubSummary', id)) {
				console.error('통계 로딩 실패 (클럽 요약)', e);
				clubFailed = true;
			}
		}
	}
	// 클럽 몫이 실패했다는 줄: 칸에 수치가 있을 때만(요약이 실패했으면 그 '다시 시도'가 클럽 요약도 다시
	// 부르므로 줄은 하나만 둔다, 빈 보기는 몫을 쓰지 않으므로 없다). 화면 낭독기의 상태 끝에도 같은 말을 붙인다.
	const CLUB_SHARE_FAILED = '클럽 전체 수치를 불러오지 못해 클럽 몫을 쓰지 못했습니다.';
	$: clubShareFailed =
		clubFailed &&
		scope === 'individual' &&
		!!userId &&
		!!summary &&
		!individualEmpty &&
		!errors.summary;
	// 클럽 몫의 '다시 시도': 클럽 요약만 다시 부른다. 줄은 누르자마자 사라지므로 포커스를 KPI 칸으로 옮긴다.
	function retryClubShare() {
		summaryRow?.focus();
		return loadClubSummary();
	}
	// 개인에서 견습 포함이 꺼진 채 고른 지기가 튼 곡이 없으면, 같은 기간 그 지기의 견습 포함 요약을 부른다
	// (빈 줄의 '· 견습으로 591곡'과 '견습 포함해 보기', statCards.js). 실패하면 그 말과 단추만 없다.
	let menteeSummary = null;
	async function loadMenteeSummary() {
		const id = requests.begin(['menteeSummary']);
		menteeSummary = null;
		if (scope !== 'individual' || !userId || includeMentees || upcomingNow()) return;
		try {
			const result = await getJson(
				'summary',
				{ include_mentees: 'true' },
				true,
				requests.signal(id, ['menteeSummary'])
			);
			if (requests.isLatest('menteeSummary', id)) menteeSummary = result;
		} catch (e) {
			if (requests.isLatest('menteeSummary', id))
				console.error('통계 로딩 실패 (견습 포함 요약)', e);
		}
	}
	// 보기가 비었고 기간이 전체 기록이 아니면, 기간 없이 같은 보기(범위·지기·견습 포함)의 요약을 부른다
	// (빈 줄의 '· 전체 기간 230곡', 0 이면 '전체 기간에서 보기'를 숨긴다, statCards.js). 빈 start 는 기간을
	// 모두 빼고(buildQuery) 백엔드는 빈 start 를 없는 것으로 읽는다. 실패하면 오늘의 말과 단추 그대로다.
	let wholeSummary = null;
	async function loadWholeSummary() {
		const id = requests.begin(['wholeSummary']);
		wholeSummary = null;
		if (wholeRecord || (scope === 'individual' && !userId)) return;
		try {
			const result = await getJson(
				'summary',
				{ start: '' },
				true,
				requests.signal(id, ['wholeSummary'])
			);
			if (requests.isLatest('wholeSummary', id)) wholeSummary = result;
		} catch (e) {
			if (requests.isLatest('wholeSummary', id))
				console.error('통계 로딩 실패 (전체 기간 요약)', e);
		}
	}
	// 보기가 비었고 요일·타임·시대·신청곡 필터가 있으면, 그 필터만 뺀 같은 보기의 요약을 부른다(빈 줄의 '· 모든 요일 41곡'·
	// '· 모든 타임 41곡'·'· 모든 시대 41곡'·'· 신청곡 포함 7곡', 0 이면 그 단추를 숨긴다, statCards.js). 아직 시작하지 않은 학기면 단추가
	// 없으므로 묻지 않는다. 실패하면 오늘의 말과 단추 그대로다.
	let weekdayWideSummary = null;
	let slotWideSummary = null;
	let eraWideSummary = null;
	let requestedWideSummary = null;
	async function loadWideSummary(key, filter, set) {
		const id = requests.begin([key]);
		set(null);
		if (!filter || (scope === 'individual' && !userId) || upcomingNow()) return;
		try {
			const result = await getJson('summary', { [filter]: '' }, true, requests.signal(id, [key]));
			if (requests.isLatest(key, id)) set(result);
		} catch (e) {
			if (requests.isLatest(key, id)) console.error(`통계 로딩 실패 (${key})`, e);
		}
	}
	const loadWeekdayWideSummary = () =>
		loadWideSummary('weekdayWideSummary', weekday && 'weekday', (v) => (weekdayWideSummary = v));
	const loadSlotWideSummary = () =>
		loadWideSummary('slotWideSummary', slot && 'slot', (v) => (slotWideSummary = v));
	const loadEraWideSummary = () =>
		loadWideSummary('eraWideSummary', era && 'era', (v) => (eraWideSummary = v));
	const loadRequestedWideSummary = () =>
		loadWideSummary(
			'requestedWideSummary',
			requested && 'requested',
			(v) => (requestedWideSummary = v)
		);
	// 앞 학기가 있으면 같은 줄 끝 괄호에 그 학기의 몫을 붙인다('(지난 학기 9.8%)'). 불러오는 중이거나
	// 실패했거나 앞 학기에 클럽이 튼 것이 없으면 previous 는 ''이고 괄호를 쓰지 않는다.
	$: clubShares =
		scope === 'individual' && userId && !individualEmpty
			? Object.fromEntries(
					[
						['total_plays', '곡'],
						['sessions', '타임'],
						['requested', '곡']
					].map(([key, unit]) => [
						key,
						{
							text: clubShareText(summary?.[key], clubSummary?.[key], unit),
							previous: previousEmpty
								? ''
								: previousShareText(previousSummary?.[key], previousClubSummary?.[key])
						}
					])
				)
			: {};
	// 지난 학기 수치의 '다시 시도': 실패한 요청만 같은 토큰으로 다시 부른다. 새 토큰(begin)을 쓰면 아직
	// 오지 않은 첫 요청의 응답까지 버려진다. 줄은 누르자마자 사라지므로 포커스를 KPI 칸으로 옮긴다.
	function retryPrevious() {
		summaryRow?.focus();
		const failed = previousFailed;
		previousFailed = [];
		return Promise.allSettled(failed.map(askPrevious));
	}
	// '모두 다시 시도': 실패한 카드를 모두 한 번에, 카드의 '다시 시도'처럼 다시 부른다(불러온 카드는 그대로).
	// 요약이 실패했으면 load 가 지난 학기와 클럽 요약을 모두 다시 부르므로 따로 부르지 않는다(retry 와 같다).
	// 아니면 실패한 지난 학기 요청(실패하지 않은 카드의 것도)과 클럽 몫을 함께 다시 부른다. drill-down 패널은
	// 연 패널의 것이라 넣지 않는다. 줄은 누르자마자 사라지므로 포커스를 KPI 칸으로 옮긴다.
	function retryAll() {
		summaryRow?.focus();
		const keys = CARD_KEYS.filter((key) => errors[key]);
		if (!keys.includes('summary')) {
			if (previousFailed.length) retryPrevious();
			if (clubShareFailed) retryClubShare();
		}
		return load(keys);
	}
	// 링크로 연 학기는 학기 목록이 온 뒤에야 앞 학기를 안다. 기간·범위가 바뀔 때는 load 가 이미
	// 불렀으므로, 앞 학기가 마지막으로 부른 것과 다를 때만 부른다.
	$: previousId = previousOf(period, semesters)?.id ?? null;
	$: if (previousId !== previousAsked) loadPreviousSummary();
	// 지난 학기의 요약에 선곡이 없으면(보기에는 있고) 칸마다 '지난 학기 0'과 '(지난 학기 0.0%)'를 쓰지 않고
	// KPI 칸 아래 한 줄로 알린다. 불러오는 중·실패·앞 학기 없음(null)에는 지금 그대로다.
	$: previousEmpty = previousSummary?.total_plays === 0 && summary?.total_plays > 0;
	$: noPreviousPlays = previousEmpty
		? noPreviousPlaysText({
				label: previousTarget ? semesterLabel(previousTarget) : '',
				subject: scope !== 'individual' ? 'club' : userId ? 'member' : null,
				partial: !!previousSpan,
				// 지난 학기도 같은 요일·타임으로 셌으므로 시대 앞에 그것을 말한다('…에는 토요일 3타임 바로크 선곡이 없습니다.').
				era: [weekdayName, slotName, eraName].filter(Boolean).join(' '),
				requested
			})
		: '';
	// 칸마다 { diff: '+32', before: '지난 학기 280' }. 앞 학기가 없거나 아직 없으면 null.
	$: changes = Object.fromEntries(
		[
			'total_plays',
			'sessions',
			'requested',
			'composers',
			'works',
			'players',
			'conductors',
			'orchestras'
		].map((key) => {
			const text = emptyViewChangeText(
				summary?.[key],
				previousSummary?.[key],
				individualEmpty || previousEmpty
			);
			// '지난 학기'는 줄 바꿈 없는 빈칸으로 잇는다: 좁은 칸·인쇄에서는 수 앞에서만 줄을 바꾼다(CSS)
			const [diff, before] = text.replace('지난 학기', '지난\u00a0학기').split(' · ');
			return [key, text ? { diff, before } : null];
		})
	);
	// 선곡 다양성의 칸도 같은 모양. 다양성은 보이는 정수 %끼리의 차이(%p)다.
	$: tileChanges = Object.fromEntries(
		Object.entries({
			era: evennessChangeText(groupEvenness(tiles?.era), groupEvenness(previousTiles?.era)),
			genre: evennessChangeText(groupEvenness(tiles?.genre), groupEvenness(previousTiles?.genre))
		}).map(([key, text]) => {
			const [diff, before] = text.split(' · ');
			return [key, text ? { diff, before } : null];
		})
	);

	// drill-down: 순위 카드의 막대나 표의 행 → 그 대상의 모든 곡(같은 기간·범위, limit=all, statDrill.js).
	// 기간·범위가 바뀌면 같은 대상(id)으로 다시 불러온다.
	/** @type {import('$lib/statDrill.js').DrillTarget | null} */
	let drill = null;
	let drillPanel; // 열린 DrillPanel(bind:this)
	let drillWorks = null;
	let drillLoading = false;
	let drillError = '';
	/** @type {HTMLElement | null} */
	let drillOpener = null; // 패널을 연 표의 단추. 닫으면 포커스를 돌려준다.
	// URL로 연 패널(drill·drill_id): 그 카드가 처음 불러와지면 id 로 항목을 찾아 연다.
	// 그 기간·범위의 항목에 없으면 이름을 알 수 없으므로 열지 않고 URL에서도 지운다.
	let linkedDrill = readDrillQuery($page.url.searchParams);
	// 기간이 앞 학기가 있는 학기면 같은 대상·범위의 앞 학기 곡도 불러 패널의 표에 지난 학기 칸을 붙인다.
	// 실패하면 패널의 표 아래에 알리고, 그 '다시 시도'는 앞 학기만 다시 부른다.
	let previousDrillWorks = null;
	let previousDrillFailed = false;
	let previousDrillFor = null; // 마지막으로 부른 앞 학기 id(없으면 null)
	// 패널의 곡이 없으면 통계의 빈 보기처럼 까닭과 넓히는 단추를 보인다(statCards.js 의 emptyPeriodState).
	// 그 대상의 클럽 전체(개인만)·전체 기간(기간이 전체 기록이 아니면)·견습 포함(개인에서 꺼져 있으면)·
	// 모든 요일·모든 타임·모든 시대(그 필터를 골랐으면)·신청곡 포함(신청곡만·신청곡 제외면) 선곡 수를 그때만 부른다.
	// 불러오는 중이거나 실패하면 null 이고, 그 수 없이 emptyPeriodState 의 규칙대로 보인다.
	/** @type {number | null} */
	let drillEmptyClub = null;
	/** @type {number | null} */
	let drillEmptyWhole = null;
	/** @type {number | null} */
	let drillEmptyMentee = null;
	/** @type {number | null} */
	let drillEmptyEra = null;
	/** @type {number | null} */
	let drillEmptyRequested = null;
	/** @type {number | null} */
	let drillEmptyWeekday = null;
	/** @type {number | null} */
	let drillEmptySlot = null;
	const DRILL_EMPTY_KEYS = [
		'drillEmptyClub',
		'drillEmptyWhole',
		'drillEmptyMentee',
		'drillEmptyEra',
		'drillEmptyRequested',
		'drillEmptyWeekday',
		'drillEmptySlot'
	];

	async function loadPreviousDrill() {
		const id = requests.begin(['previousDrill']);
		const previous = previousOf(period, semesters);
		previousDrillFor = previous?.id ?? null;
		previousDrillWorks = null;
		previousDrillFailed = false;
		if (!drill || !previous || (scope === 'individual' && !userId)) return;
		try {
			// 요약과 같은 앞 학기의 기간(같은 기간 또는 학기 전체)만 보내고, 지기는 그대로다.
			const result = await getJson(
				'works',
				{ ...drillParams(drill), ...previousPeriod(previousSpanOf(period, semesters), previous) },
				true,
				requests.signal(id, ['previousDrill'])
			);
			if (requests.isLatest('previousDrill', id)) previousDrillWorks = result;
		} catch (e) {
			if (requests.isLatest('previousDrill', id)) {
				console.error('통계 로딩 실패 (지난 학기 drill works)', e);
				previousDrillFailed = true;
			}
		}
	}
	// 링크로 연 학기는 학기 목록이 온 뒤에야 앞 학기를 안다(요약의 previousId 와 같다).
	$: if (drill && previousId !== previousDrillFor) loadPreviousDrill();

	// hold: 아직 시작하지 않은 학기(또는 목록이 아직 없는 학기)면 패널을 불러오는 중으로 비우기만 하고, 묻는 것은
	// 요약이나 학기 목록을 받은 load 에 맡긴다.
	let heldDrill = null;
	async function loadDrill(hold = false) {
		if (!drill || (scope === 'individual' && !userId)) return;
		loadPreviousDrill();
		const id = requests.begin(['drill', ...DRILL_EMPTY_KEYS]);
		drillWorks = null;
		drillEmptyClub = drillEmptyWhole = drillEmptyMentee = null;
		drillEmptyEra = drillEmptyRequested = drillEmptyWeekday = drillEmptySlot = null;
		drillLoading = true;
		drillError = '';
		if (hold) {
			heldDrill = id;
			return;
		}
		try {
			const result = await getJson(
				'works',
				drillParams(drill),
				true,
				requests.signal(id, ['drill'])
			);
			if (requests.isLatest('drill', id)) {
				drillWorks = result;
				if (result.items.length === 0) loadDrillEmpty(drill, id);
			}
		} catch (e) {
			if (requests.isLatest('drill', id)) {
				console.error('통계 로딩 실패 (works)', e);
				drillError = '불러오지 못했습니다';
			}
		} finally {
			if (requests.isLatest('drill', id)) drillLoading = false;
		}
	}
	// 곡이 없는 패널의 수: 같은 대상의 요약(stats/summary, buildQuery 가 기간·지기를 works 요청과 같게 넣는다)을 클럽 전체(지기 없이)·전체 기간(빈 start 는
	// 기간을 모두 뺀다, buildQuery)·견습 포함·모든 시대(빈 era 는 시대만 뺀다)·신청곡 포함(빈 requested 는 신청곡 필터만 뺀다)·
	// 모든 요일(빈 weekday 는 요일만 뺀다)·모든 타임(빈 slot 은 타임만 뺀다)로.
	// 새 loadDrill 이 시작되면 버린다(같은 id).
	function loadDrillEmpty(target, id) {
		const individual = scope === 'individual';
		const counts = [
			individual && ['drillEmptyClub', {}, false],
			!wholeRecord && ['drillEmptyWhole', { start: '' }, true],
			individual && !includeMentees && ['drillEmptyMentee', { include_mentees: 'true' }, true],
			era && ['drillEmptyEra', { era: '' }, true],
			(requested === 'true' || requested === 'false') && [
				'drillEmptyRequested',
				{ requested: '' },
				true
			],
			weekday && ['drillEmptyWeekday', { weekday: '' }, true],
			slot && ['drillEmptySlot', { slot: '' }, true]
		];
		for (const count of counts) if (count) loadDrillEmptyCount(target, id, ...count);
	}
	const setDrillEmpty = {
		drillEmptyClub: (n) => (drillEmptyClub = n),
		drillEmptyWhole: (n) => (drillEmptyWhole = n),
		drillEmptyMentee: (n) => (drillEmptyMentee = n),
		drillEmptyEra: (n) => (drillEmptyEra = n),
		drillEmptyRequested: (n) => (drillEmptyRequested = n),
		drillEmptyWeekday: (n) => (drillEmptyWeekday = n),
		drillEmptySlot: (n) => (drillEmptySlot = n)
	};
	async function loadDrillEmptyCount(target, id, key, extra, withMember) {
		try {
			const result = await getJson(
				'summary',
				{ [target.param]: String(target.id), ...extra },
				withMember,
				requests.signal(id, [key])
			);
			if (requests.isLatest(key, id)) setDrillEmpty[key](result.total_plays);
		} catch (e) {
			if (requests.isLatest(key, id)) console.error(`통계 로딩 실패 (drill ${key})`, e);
		}
	}
	// 요일·타임·시대·신청곡 필터도 통계의 빈 보기처럼 말에 넣고 '모든 요일에서 보기'·'모든 타임에서 보기'·'모든 시대에서
	// 보기'·'신청곡 포함해 보기'를 보인다. 그 필터만 뺀 수가 오면 '· 모든 요일 12곡'·'· 모든 타임 12곡'·'· 모든 시대 12곡'·
	// '· 신청곡 포함 7곡'을 쓰고, 0 이면 그 단추를 숨긴다.
	$: drillEmpty = emptyPeriodState(
		{
			wholePeriod: period === ALL,
			wholeRecord,
			individual: scope === 'individual',
			includeMentees,
			era: eraName,
			requested,
			weekday: weekdayName,
			slot: slotName
		},
		drillEmptyClub,
		drillEmptyMentee,
		drillEmptyWhole,
		drillEmptyEra,
		drillEmptyRequested,
		drillEmptyWeekday,
		drillEmptySlot
	);
	// 패널의 넓히는 단추: 통계의 빈 보기의 단추(widenWeekday·widenSlot·widenEra·widenRequested·widenMentees·widenPeriod·widenScope)와
	// 같은 보기로 바꾼다. 패널은 같은 대상으로 다시 불러온다(drill 은 그대로). 포커스는 패널이 먼저 자기로 옮긴다.
	function onDrillWiden(e) {
		if (e.detail === 'weekday') onWeekdayChange({ currentTarget: { value: '' } });
		else if (e.detail === 'slot') onSlotChange({ currentTarget: { value: '' } });
		else if (e.detail === 'era') onEraChange({ currentTarget: { value: '' } });
		else if (e.detail === 'requested') onRequestedChange({ currentTarget: { value: '' } });
		else if (e.detail === 'mentees') onMemberChange({ detail: { userId, includeMentees: true } });
		else if (e.detail === 'period') onPeriodChange({ detail: ALL });
		else if (e.detail === 'scope') onScopeChange({ detail: 'all' });
	}
	// keepSort: URL의 패널을 다시 열 때(openLinkedDrill) 그 정렬(sort 의 drill)을 남긴다. 다른 때는 새 대상이라 푼다.
	function openDrill(card, index, keepSort = false) {
		const target = drillTarget(card, data[card], index);
		if (!target) return;
		const active = document.activeElement;
		drillOpener = active instanceof HTMLElement && active.closest('.card') ? active : null;
		linkedDrill = null; // 링크의 패널이 아직 열리지 않았으면, 지금 고른 것이 이긴다.
		if (!keepSort) clearDrillSort();
		drill = target;
		const synced = syncUrl();
		loadDrill();
		// URL을 바꾼 뒤에 패널을 화면에 보인다: goto(noScroll)가 끝나며 예전 스크롤 위치로 되돌리므로,
		// 먼저 시작한 부드러운 스크롤은 취소된다. 실패해도 보인다. 그 사이 다른 대상을 열면 그 패널이다.
		const reveal = () => drillPanel?.reveal();
		synced.then(reveal, reveal);
	}
	function openLinkedDrill(card) {
		if (linkedDrill?.card !== card) return;
		const index = drillItemIndex(data[card], linkedDrill.id);
		linkedDrill = null;
		if (index >= 0) openDrill(card, index, true);
		else {
			clearDrillSort();
			syncUrl();
		}
	}
	// 열린 패널의 대상은 그 카드의 막대(앞 LIMITS 안이면)와 표로 보기의 행에 표시한다. 기간·범위가 바뀌면
	// 새 응답에서 같은 id 를 다시 찾고, 없으면 표시하지 않는다(statDrill.js 의 drillMark).
	$: marks = Object.fromEntries(
		['composers', 'soloists', 'conductors', 'orchestras'].map((card) => [
			card,
			drillMark(drill, card, data[card], LIMITS[card])
		])
	);
	// 막대는 1위가 맨 위에 오도록 뒤집혀 그려진다. 차트는 응답의 앞 LIMITS[card]개만 그린다.
	const openBar = (card, e) =>
		openDrill(
			card,
			barItemIndex(e.detail.dataIndex, Math.min(data[card]?.labels?.length ?? 0, LIMITS[card]))
		);
	async function closeDrill() {
		requests.begin(['drill', 'previousDrill', ...DRILL_EMPTY_KEYS]); // 진행 중인 응답은 버린다.
		drill = null;
		drillWorks = null;
		drillEmptyClub = drillEmptyWhole = drillEmptyMentee = null;
		drillEmptyEra = drillEmptyRequested = drillEmptyWeekday = drillEmptySlot = null;
		previousDrillWorks = null;
		previousDrillFailed = false;
		clearDrillSort();
		syncUrl();
		await tick();
		if (drillOpener?.isConnected) drillOpener.focus();
		drillOpener = null;
	}

	// URL의 카드 해시(#works, 학기 결산의 '통계에서 모두 보기'): 처음 불러온 모든 카드가 끝나면 한 번 그 카드의
	// 표를 연다(openTable). 위 카드들과 KPI 칸 아래의 지난 학기 줄이 다 그려진 뒤라야 스크롤한 자리가 밀리지
	// 않는다. 해시는 브라우저에만 있다.
	/** @type {string | null} */
	let linkedCard = null;

	// 처음 열 때와, 같은 페이지의 링크(지난 학기 칸)·뒤로·앞으로: 보기를 URL에서 다시 읽고 모두 다시 부른다.
	// 방금 본 보기의 응답은 answers 가 묻지 않고 준다. 열린 패널은 닫고, URL의 패널(drill)만 다시 연다.
	// 보기를 바꿔 이 페이지가 URL을 고친 goto(syncUrl)는 건너뛴다(바꾼 곳이 이미 불렀다).
	afterNavigate((navigation) => {
		if (navigation.type === 'goto' && navigation.from?.url.pathname === navigation.to?.url.pathname)
			return;
		const params = $page.url.searchParams;
		({ scope, userId, includeMentees } = readStatQuery(params));
		era = readStatEra(params);
		requested = readStatRequested(params);
		weekday = readStatWeekday(params);
		slot = readStatSlot(params);
		allTables = readTableView(params);
		period = readStatPeriod(params);
		({ start: customStart, end: customEnd } =
			period === CUSTOM ? readStatRange(params) : { start: '', end: '' });
		diversityBucket = readDiversityBucket(params);
		firstsByCount = readFirstsByCount(params);
		firstsByCountKey = `${firstsByCount.composers}${firstsByCount.works}`;
		tableSorts = readTableSorts(params);
		tableSortsKey = sortsKey(tableSorts);
		toggledCards = readToggledCards(params);
		linkedCard = readLinkedCard($page.url.hash);
		appliedFilters = null;
		requests.begin(['drill', 'previousDrill', ...DRILL_EMPTY_KEYS]);
		drill = drillWorks = previousDrillWorks = null;
		drillEmptyClub = drillEmptyWhole = drillEmptyMentee = null;
		drillEmptyEra = drillEmptyRequested = drillEmptyWeekday = drillEmptySlot = null;
		previousDrillFailed = drillLoading = false;
		drillOpener = null;
		linkedDrill = readDrillQuery(params);
		// 목록에 없는 학기면 이번 학기로(PeriodSelect 가 처음 목록을 받을 때와 같다). 처음에는 목록이 아직 없다.
		const known = knownPeriod(period, semesters.length ? semesters : null);
		if (known !== period) {
			period = known;
			syncUrl();
		}
		loadAll();
	});
	$: previousSettled =
		previousId == null || previousSummary != null || previousFailed.includes('summary');
	$: if (linkedCard && previousSettled && CARD_KEYS.every((key) => !loading[key])) openLinkedCard();
	function openLinkedCard() {
		const key = linkedCard;
		linkedCard = null;
		cards[key]?.openTable();
	}

	// 표기 정리의 묶음(catalog/duplicates/, 전체 기간): 기간·지기와 상관없으므로 처음 한 번만 부르고,
	// 많이 튼 작곡가·독주자·지휘자·오케스트라에 한 묶음의 표기가 둘 이상 들면(많이 튼 곡은 작곡가와 작품 번호가
	// 같은 곡이 둘 이상 들면) 그 카드의 줄에 알린다.
	// 종류마다 따로 부르고, 못 받은 종류만 줄을 두지 않는다. 묶음은 answers 로 부르므로 통계 안의 다른 페이지가
	// 방금 받은 종류는 다시 묻지 않는다.
	/** @type {Record<string, any>} */
	let duplicates = {};
	async function loadDuplicates(kind) {
		try {
			const groups = await keptJson(answers, `/api/catalog/duplicates${duplicatesSearch(kind)}`);
			// 나란히 부르므로, 받은 뒤의 duplicates 에 더한다(await 앞에서 펼치면 먼저 온 종류를 덮는다).
			duplicates = { ...duplicates, [kind]: groups };
		} catch (e) {
			console.error(`표기만 다른 이름 로딩 실패 (${kind})`, e);
		}
	}
	onMount(() => ['composer', 'player', 'conductor', 'orchestra', 'music'].forEach(loadDuplicates));
	$: composerSplit = splitSpellingNote(splitSpellings(duplicates.composer, composers));
	$: soloistSplit = splitSpellingNote(splitSpellings(duplicates.player, soloists));
	$: conductorSplit = splitSpellingNote(splitSpellings(duplicates.conductor, conductors));
	$: orchestraSplit = splitSpellingNote(splitSpellings(duplicates.orchestra, orchestras));
	// 곡 이름(작곡가 - 곡)은 길어서 2묶음까지.
	$: worksSplit = splitSpellingNote(splitSpellings(duplicates.music, works), 2, MUSIC_SPLIT_LEAD);
	// 열린 패널의 곡 중 작품 번호가 같은 곡(패널이 보이는 이름으로).
	$: drillSplit = drill ? drillSplitNote(duplicates.music, drillWorks, drill) : '';
	// 카드의 줄: 상위 N위 줄 뒤에 표기 줄을 ' · '로 잇고, 표기 줄이 있으면 그 종류의 표기 정리로 잇는다.
	const withSplit = (capNote, split) => [capNote, split].filter(Boolean).join(' · ');
	const splitLink = (split, kind) =>
		split ? { href: catalogViewHref('', kind), text: '표기 정리' } : null;
	// 처음 튼 작곡가·곡: 다른 표기(곡은 작품 번호가 같은 곡)가 먼저 튼 적이 있을 수 있는 행. 보이는 순서대로
	// 작곡가는 3명, 곡은 이름이 길어 2곡까지.
	$: firstComposerSpelling = firstSpellingNote(
		firstSpellingSplits(duplicates.composer, shownFirstComposers),
		3,
		FIRST_SPELLING_LEAD,
		'명'
	);
	$: firstWorkSpelling = firstSpellingNote(
		firstSpellingSplits(duplicates.music, shownFirstWorks),
		2,
		FIRST_MUSIC_LEAD,
		'곡'
	);
	// 처음 튼 연주자·지휘자·오케스트라도 작곡가처럼 3까지('카라얀'과 'Karajan').
	$: firstPlayerSpelling = firstSpellingNote(
		firstSpellingSplits(duplicates.player, firstPlayers),
		3,
		FIRST_SPELLING_LEAD,
		'명'
	);
	$: firstConductorSpelling = firstSpellingNote(
		firstSpellingSplits(duplicates.conductor, firstConductors),
		3,
		FIRST_SPELLING_LEAD,
		'명'
	);
	$: firstOrchestraSpelling = firstSpellingNote(
		firstSpellingSplits(duplicates.orchestra, firstOrchestras),
		3,
		FIRST_SPELLING_LEAD,
		'곳'
	);

	function onScopeChange(e) {
		scope = e.detail;
		syncUrl();
		loadAll();
	}
	function onMemberChange(e) {
		userId = e.detail.userId;
		includeMentees = e.detail.includeMentees;
		syncUrl();
		loadAll();
	}
	function onPeriodChange(e) {
		period = e.detail;
		appliedFilters = null;
		syncUrl();
		loadAll();
	}
	// 시대를 고르면 기간을 바꿀 때처럼 모든 카드를 그 시대로 다시 부른다.
	function onEraChange(e) {
		era = e.currentTarget.value;
		syncUrl();
		loadAll();
	}
	// 빈 보기에서 시대 필터만 푼다. 시대 select 로 모든 시대를 고른 것과 같다(URL 에서 era 가 빠진다.
	// 단추가 사라지므로 포커스는 KPI 칸으로).
	function widenEra(e) {
		if (document.activeElement === e.currentTarget) summaryRow?.focus();
		era = '';
		syncUrl();
		loadAll();
	}
	// 신청곡만·신청곡 제외를 고르면 시대처럼 모든 카드를 다시 부른다.
	function onRequestedChange(e) {
		requested = e.currentTarget.value;
		syncUrl();
		loadAll();
	}
	// 요일을 고르면 시대·신청곡처럼 모든 카드를 다시 부른다.
	function onWeekdayChange(e) {
		weekday = e.currentTarget.value;
		syncUrl();
		loadAll();
	}
	// 타임을 고르면 요일처럼 모든 카드를 다시 부른다.
	function onSlotChange(e) {
		slot = e.currentTarget.value;
		syncUrl();
		loadAll();
	}
	// 빈 보기에서 요일 필터만 푼다. 요일 select 로 모든 요일을 고른 것과 같다(URL 에서 weekday 가 빠진다.
	// 단추가 사라지므로 포커스는 KPI 칸으로).
	function widenWeekday(e) {
		if (document.activeElement === e.currentTarget) summaryRow?.focus();
		weekday = '';
		syncUrl();
		loadAll();
	}
	// 빈 보기에서 타임 필터만 푼다. 타임 select 로 모든 타임을 고른 것과 같다(URL 에서 slot 이 빠진다.
	// 단추가 사라지므로 포커스는 KPI 칸으로).
	function widenSlot(e) {
		if (document.activeElement === e.currentTarget) summaryRow?.focus();
		slot = '';
		syncUrl();
		loadAll();
	}
	// 빈 보기에서 신청곡 필터만 푼다(신청곡 select 로 신청곡 포함을 고른 것과 같다. 포커스는 KPI 칸으로).
	function widenRequested(e) {
		if (document.activeElement === e.currentTarget) summaryRow?.focus();
		requested = '';
		syncUrl();
		loadAll();
	}
	// 빈 기간에서 기간만 전체 기간으로 넓힌다. 기간 select 로 고른 것과 같다(단추가 사라지므로 포커스는 KPI 칸으로)
	function widenPeriod(e) {
		if (document.activeElement === e.currentTarget) summaryRow?.focus();
		onPeriodChange({ detail: ALL });
	}
	// 개인에서 고른 지기가 튼 곡이 없을 때 범위만 전체로 넓힌다. 전체/개인 토글의 전체와 같고 기간은 그대로다
	// (단추가 사라지므로 포커스는 KPI 칸으로).
	function widenScope(e) {
		if (document.activeElement === e.currentTarget) summaryRow?.focus();
		onScopeChange({ detail: 'all' });
	}
	// 개인에서 고른 지기가 견습으로만 튼 기간이면 견습 포함을 켠다. 견습 포함 칸을 누른 것과 같다
	// (MemberSelect 의 칸도 따라 켜진다. 단추가 사라지므로 포커스는 KPI 칸으로).
	function widenMentees(e) {
		if (document.activeElement === e.currentTarget) summaryRow?.focus();
		onMemberChange({ detail: { userId, includeMentees: true } });
	}
	function setDiversityBucket(b) {
		if (diversityBucket === b) return;
		diversityBucket = b;
		syncUrl();
		// 한 학기 이하면 기간별 선곡 추이도 반대 단위로 바뀌므로 함께 다시 부른다.
		const next = nextTimelineBucket();
		if (next === timelineBucket) load(['diversity']);
		else {
			timelineBucket = next;
			load(['diversity', 'timeline']);
		}
	}

	// 머리말 기간: 백엔드가 돌려준 범위. 아직 없으면 보낼 범위로 짐작한다(학기는 학기 목록의 연도·학기로).
	$: semesterRange = semesterRangeOf(period, semesters);
	// 고른 학기가 아직 진행 중이면 '진행 중 · 2026-11-01까지', 시작 전이면 '시작 전 · 2027-03-01부터'
	// (학기 결산과 같다). endDate 는 처음 연 날이다.
	$: ongoing = ongoingText(semesterRange, endDate);
	$: upcoming = upcomingText(semesterRange, endDate);
	$: periodText = appliedFilters
		? periodRangeText(appliedFilters)
		: period === CURRENT
			? periodRangeText({ start: startDate, end: endDate })
			: period === ALL
				? '전체 기간'
				: period === CUSTOM
					? periodRangeText({ start: customStart, end: customEnd })
					: periodRangeText(semesterRange);
	// 직접 지정을 고르면 입력란에 지금 보이는 기간을 채운다(전체 기간이면 이번 학기).
	$: shownRange =
		appliedFilters && (appliedFilters.start || appliedFilters.end)
			? { start: appliedFilters.start ?? '', end: appliedFilters.end ?? '' }
			: semesterRange ?? { start: startDate, end: endDate };
	// 내려받는 파일 이름에 넣을 보기: 머리말의 기간과, 개인이면 지기(statFileName.js).
	let userName = '';
	$: memberText =
		scope === 'individual' ? memberFileText({ userId, name: userName, includeMentees }) : '';
	// 고른 시대의 이름(시대 미상은 '시대 미상'). 모든 시대면 ''라 파일 이름·제목·부제에 넣지 않는다.
	$: eraName = era ? eraLabel(era) : '';
	// 신청곡만·신청곡 제외의 이름(선곡 기록의 파일 이름과 같은 말). 신청곡 포함이면 ''.
	$: requestedName = REQUESTED_LABEL[requested] ?? '';
	// 고른 요일의 이름(선곡 기록의 제목·파일 이름과 같은 말, '토요일'). 모든 요일이면 ''.
	$: weekdayName = weekdayText(weekday);
	// 고른 타임의 이름(선곡 기록과 같은 말, '3타임'). 모든 타임이면 ''.
	$: slotName = slotText(slot);
	$: fileTag = [periodText, memberText, eraName, requestedName, weekdayName, slotName];
	// 탭 제목에도 보기를 넣는다(기본값인 이번 학기·전체·모든 시대·신청곡 포함·모든 요일·모든 타임은 빼고):
	// '바로크 · 신청곡만 · 토요일 · 3타임 · 2025-2학기 · 통계'.
	$: tabTitle = pageTitle(
		memberText,
		eraName,
		requestedName,
		weekdayName,
		slotName,
		periodTitle({ period, start: customStart, end: customEnd }, semesters),
		'통계'
	);
	// 차트 부제: 기간(기간 선택의 이름, 학기 목록 전에는 머리말의 날짜) · 지기(개인) 또는 전체 · 전체 선곡 수.
	// PNG로 저장한 차트, 표로 보기, 화면 낭독기의 차트 이름이 모두 이 보기를 말한다.
	$: periodName =
		(period === CURRENT
			? '이번 학기'
			: periodTitle({ period, start: customStart, end: customEnd }, semesters)) || periodText;
	$: viewLabel = pageTitle(
		periodName,
		scope === 'individual' ? memberText : '전체',
		eraName,
		requestedName,
		weekdayName,
		slotName
	);
	// 종이에만: 머리말의 날짜 뒤에 학기 이름과 지기(전체면 '전체'), 시대. 화면에서는 기간·지기·시대 고르기가 말한다.
	// 타임은 학기 결산의 머리말처럼 그 시각까지('3타임 · 13:40~15:35'); 시각을 모르면(학기마다 다르다) '3타임'.
	$: printView = pageTitle(
		printViewText(
			{ period, start: customStart, end: customEnd },
			semesters,
			scope === 'individual' ? memberText : '전체'
		),
		eraName,
		requestedName,
		weekdayName,
		slotTipName(slotName, slotHourList)
	);
	$: subtitleFor = (envelope) =>
		envelope ? `${viewLabel} · 총 ${envelope.total_plays.toLocaleString('ko-KR')}곡` : '';

	// 순위 차트는 상위 LIMITS 개만 그린다(표로 보기·CSV는 응답 전체).
	$: composerOpt =
		composers &&
		horizontalBarOption(
			topOf(composers, LIMITS.composers),
			'많이 튼 작곡가',
			subtitleFor(composers),
			rankNotes(composerTable)?.slice(0, LIMITS.composers),
			undefined,
			{ theme: $chartTheme }
		);
	$: soloistOpt =
		soloists &&
		horizontalBarOption(
			topOf(soloists, LIMITS.soloists),
			'많이 튼 독주자',
			subtitleFor(soloists),
			rankNotes(soloistTable)?.slice(0, LIMITS.soloists),
			undefined,
			{ theme: $chartTheme }
		);
	$: conductorOpt =
		conductors &&
		horizontalBarOption(
			topOf(conductors, LIMITS.conductors),
			'많이 튼 지휘자',
			subtitleFor(conductors),
			rankNotes(conductorTable)?.slice(0, LIMITS.conductors),
			undefined,
			{ theme: $chartTheme }
		);
	$: orchestraOpt =
		orchestras &&
		horizontalBarOption(
			topOf(orchestras, LIMITS.orchestras),
			'많이 튼 오케스트라',
			subtitleFor(orchestras),
			rankNotes(orchestraTable)?.slice(0, LIMITS.orchestras),
			undefined,
			{ theme: $chartTheme }
		);
	// 같은 작곡가의 곡이 같은 이름으로 잘리지 않게 이름 칸을 220px로 넓힌다.
	$: worksOpt =
		works &&
		horizontalBarOption(
			topOf(works, LIMITS.works),
			'많이 튼 곡',
			subtitleFor(works),
			rankNotes(worksTable)?.slice(0, LIMITS.works),
			220,
			{ theme: $chartTheme }
		);
	// 취향: 지기의 작곡가 가운데 같은 기간 클럽보다 비중이 큰 작곡가와 그 배율(statTaste.js, 개인 범위만).
	$: taste = composers && data.clubComposers ? tasteComposers(composers, data.clubComposers) : null;
	// 앞 학기가 있으면 같은 작곡가의 지난 학기 배율(표의 '지난 학기' 열, 툴팁, CSV). 둘 중 하나라도 없으면 null.
	// 앞 학기의 목록은 모두 받으므로(limit=all) 잘리지 않는다(Infinity): 지기가 틀지 않은 작곡가는 '없음'.
	$: tastePrev =
		scope === 'individual'
			? tastePrevious(taste, previousRanks.composers, previousClubComposers, Infinity)
			: null;
	$: tasteOpt =
		taste &&
		horizontalBarOption(
			taste,
			'취향',
			`${viewLabel}\n클럽보다 ${TASTE_MIN_RATIO}배 이상 자주 튼 작곡가(${TASTE_MIN_PLAYS}번 이상)`,
			tasteBarNotes(taste, tastePrev),
			undefined,
			// 막대·툴팁·축도 표처럼 배율로 쓴다(1.7배, 눈금 0.3배).
			{ format: formatRatio, axisFormat: (v) => `${v}배`, theme: $chartTheme }
		);
	// 취향의 막대·행은 그 작곡가의 많이 튼 작곡가 패널을 연다(drill=composers). 열린 패널의 작곡가는 여기에도 표시한다.
	$: tasteMark = drillMark(drill, 'composers', taste, TASTE_LIMIT);
	const openTaste = (index) => openDrill('composers', tasteDrillIndex(taste, composers, index));
	$: timelineTitle = `${timelineBucketName(timelineBucket)} 선곡 추이`;
	// 화면 낭독기에 알리는 로드 상태(statCards.js)가 읽는 카드 이름, 페이지 순서. 선곡 다양성은 그 절의 제목이다.
	$: cardNames = [
		['summary', '요약'],
		['composers', '많이 튼 작곡가'],
		['soloists', '많이 튼 독주자'],
		['conductors', '많이 튼 지휘자'],
		['orchestras', '많이 튼 오케스트라'],
		['eras', '시대별 분포'],
		['genres', '장르별 분포'],
		['timeline', timelineTitle],
		['works', '많이 튼 곡'],
		// 취향은 개인 범위에만 있고, 지기의 작곡가(많이 튼 작곡가와 같은 요청)와 클럽의 작곡가로 그린다.
		...(scope === 'individual'
			? [
					['clubComposers', '취향'],
					['composers', '취향']
				]
			: []),
		// 요일 하나를 골랐으면 요일별 선곡은 부르지 않고 말만 보이므로 불러오는 중·실패에 이름을 대지 않는다.
		...(weekdayOnly ? [] : [['weekdays', '요일별 선곡']]),
		...(slotOnly ? [] : [['slots', '타임별 선곡']]),
		['diversityTiles', '선곡 다양성'],
		['diversity', '선곡 다양성'],
		['firstComposers', '처음 튼 작곡가'],
		['firstWorks', '처음 튼 곡'],
		['firstPlayers', '처음 튼 연주자'],
		['firstConductors', '처음 튼 지휘자'],
		['firstOrchestras', '처음 튼 오케스트라']
	];
	// 실패한 카드의 이름(불러오는 동안은 비어 있다). 둘 이상이면 '모두 다시 시도' 줄을 보인다(하나면 카드의 단추로 족하다).
	// 지기 미선택이면 비어 있다(아래 loadStatus 와 같다).
	$: failedNames =
		scope === 'individual' && !userId ? [] : failedCardNames(loading, errors, cardNames);
	$: retryAllShown = failedNames.length >= 2;
	// 개인 범위인데 지기 미선택이면 카드를 부르지 않으므로(load) 알릴 것도 없다.
	// 선곡이 없는 기간이면 다 불러온 뒤 카드 대신 보이는 말을 한다(학기 결산과 같다).
	// 지난 학기 수치·클럽 몫이 실패했다는 말은 KPI 칸 아래 줄과 같은 조건으로 붙인다.
	$: loadStatus = withFailedLines(
		withPreviousFailure(
			scope === 'individual' && !userId
				? ''
				: withEmptyPeriod(
						loadStatusText(loading, errors, cardNames, { retryAll: retryAllShown }),
						empty && emptyState.text
					),
			previousFailed.length && !errors.summary ? semesterLabel(previousTarget) : ''
		),
		{ tail: [clubShareFailed && [CLUB_SHARE_FAILED, '클럽 몫 다시 시도']] }
	);
	// 진행 중인 기간이면 첫 버킷부터 오늘이 든 버킷까지, 빈 주·월·학기는 0 으로 잇는다(statBucket.js).
	// 차트·표·CSV·툴팁·링크가 모두 이 답을 읽어야 서로 어긋나지 않는다.
	$: shownTimeline = timeline && padRunning(timeline, endDate);
	$: timelineData = shownTimeline && timelineView(shownTimeline, endDate);
	// 주별이면 툴팁은 그 주의 날짜를 적는다('2026-06-01 ~ 06-07', statBucket.js 의 bucketTipName).
	// 월·학기별은 축의 이름 그대로라 주지 않는다(ECharts 기본 툴팁).
	const weekTipNames = (bucket, labels) =>
		bucket === 'week' ? labels.map((label) => bucketTipName(bucket, label)) : null;
	$: timelineTipNames =
		timelineData &&
		weekTipNames(shownTimeline.filters?.bucket ?? timelineBucket, timelineData.labels);
	$: timelineOpt =
		timelineData &&
		timelineOption(timelineData, timelineTitle, viewLabel, {
			tipNames: timelineTipNames,
			theme: $chartTheme
		});
	// 표로 보기와 CSV 도 툴팁처럼 주의 날짜를 적는다. 차트는 option 으로 그리고, 링크는 답의 라벨로 만든다.
	$: timelineCardData = timelineTipNames
		? { ...timelineData, labels: timelineTipNames }
		: timelineData;
	// 선곡이 없어 빠진 주·월·학기 수(bucketGaps.js). '(진행 중)'이 붙기 전의 원래 라벨로 센다.
	$: timelineGapNote =
		shownTimeline && gapNote(shownTimeline.filters?.bucket ?? timelineBucket, shownTimeline.labels);
	// 시대의 조각(과 이름표)은 그 시대의 선곡 기록을 열므로 손가락 커서다(장르 도넛은 그대로 화살표).
	$: eraOpt =
		eras &&
		eraPieOption(eras, '시대별 분포', subtitleFor(eras), { clickable: true, theme: $chartTheme });
	$: eraNote = unknownEraNote(eras);
	// 시대 하나를 골랐으면(?era=) 시대별 분포는 그 시대 100%뿐이라 그리지 않고 이 말을 보인다(시대 다양성 칸도 '—').
	$: eraOnly = eraOnlyText(eraName);
	// 요일 하나를 골랐으면(?weekday=) 요일별 선곡도 그 요일 100%와 다른 요일 0 뿐이라 그리지 않고 이 말을 보인다.
	// 타임별 선곡은 그대로 그 요일의 타임들을 센다.
	$: weekdayOnly = weekdayName
		? `${weekdayName}만 보고 있습니다 · 비율은 모든 요일에서 보입니다`
		: '';
	// 타임 하나를 골랐으면(?slot=) 타임별 선곡도 그렇다. 요일별 선곡은 그대로 그 타임의 요일들을 센다.
	$: slotOnly = slotName ? `${slotName}만 보고 있습니다 · 비율은 모든 타임에서 보입니다` : '';
	$: genreOpt =
		genres && eraPieOption(genres, '장르별 분포', subtitleFor(genres), { theme: $chartTheme });
	// 표로 보기와 CSV 저장은 같은 표다(앞 학기가 있으면 지난 학기·변화 열까지, 학기 결산과 같다).
	$: eraTable =
		eras && (previousEras ? mixTable(eras, previousEras, '시대') : shareTable(eras, '시대'));
	// 표로 보기의 시대 이름은 작곡가 정리의 그 시대로 간다(지난 학기에만 있는 행도).
	$: eraLinks = eraTable ? eraCatalogLinks(eraTable.rows.map((row) => row[0])) : [];
	// 시대의 조각과 표로 보기의 횟수: 같은 기간·지기에서 그 시대의 선곡 기록(?era=). 조각은 eras 의 순서,
	// 표는 그 행의 순서(지난 학기에만 있는 시대가 끼면 다르다). 0곡인 행은 링크가 없다.
	$: eraSliceLinks = eraHistoryLinks(historyFilter, eras);
	$: eraRowLinks = eraTable
		? eraHistoryLinks(
				historyFilter,
				eras,
				eraTable.rows.map((row) => row[0])
			)
		: [];
	$: genreTable =
		genres &&
		(previousGenres ? mixTable(genres, previousGenres, '장르') : shareTable(genres, '장르'));
	// 이 기간의 선곡이 모두 한 장르이고 지난 학기에 다른 장르도 없으면 100% 한 조각 대신 이 말을 보인다
	// (oneGenreText, 작곡가 페이지와 같다). 지난 학기의 장르는 다양성 요청(previousRequests.diversity)에서 오므로,
	// 그 답이 오거나 실패한 뒤에야 정한다: 말이 보였다가 차트로 바뀌지 않게.
	$: genreOnly =
		previousAsked === null || previousGenres || previousFailed.includes('diversity')
			? oneGenreText(genres, previousGenres)
			: '';
	// 시대도 그렇다: 시대를 고르지 않았는데(eraOnly 가 아닌데) 이 기간의 선곡이 모두 한 시대이고 지난 학기에 다른 시대도
	// 없으면 도넛·표·CSV 대신 이 말을 보인다(oneEraText). 시대 미상 경고(eraNote)는 그대로 둔다. 지난 학기의 시대도
	// 다양성 요청에서 오므로 genreOnly 처럼 그 답이 오거나 실패한 뒤에야 정한다.
	$: eraOneText =
		!eraName && (previousAsked === null || previousEras || previousFailed.includes('diversity'))
			? oneEraText(eras, previousEras)
			: '';
	$: eraLine = eraOnly || eraOneText;
	// 시대를 아는 선곡이 모두 한 시대이고 나머지가 시대 미상이면 시대 카드는 두 조각이지만 시대 다양성은 늘 0%라,
	// 시대 다양성 칸이 표를 여는 버튼은 그대로 두고 그 까닭을 함께 말한다(oneKnownEraText, 다양성 추이의 말과 같다).
	$: eraKnownText = eraName ? '' : oneKnownEraText(eras);
	$: eraTileOpen = `${eraKnownText ? `${eraKnownText}입니다 · ` : ''}시대별 분포 표로 보기`;
	// 요일별·타임별 선곡: 빈 요일·타임은 0 막대(statSchedule.js). 표는 요일·타임 순이고 타임 수·타임당 곡을 더한다.
	$: weekdayView = scheduleView(data.weekdays, 'weekday');
	// 기간이 한 학기(목록에 있는 이번 학기, 고른 학기)면 타임별 선곡은 그 학기의 마지막 타임까지 그리고, 툴팁과
	// 표의 시각 열이 각 타임의 시각을 적는다(slotHours.js). 전체 기간·직접 지정·목록에 없는 이번 학기는 그 기간에
	// 걸친 학기들의 시각이 모두 같을 때만 그 시각을 쓰고, 다르면 카드 아래에 그렇다고 적는다(spanSlotHours).
	// 시각을 읽을 수 없는 학기는 그대로다.
	$: slotSemesterId = period === CURRENT ? semesterIdOf(semesterOf(startDate), semesters) : period;
	$: slotSemester = semesters.find((s) => String(s.id) === slotSemesterId);
	// 한 학기가 아닌 기간의 범위: 타임 시각(spanSlotHours)과 타임 select 의 타임 수(spanSlotCount)가 같은 학기들을 본다.
	$: spanRange =
		!slotSemester && [ALL, CUSTOM, CURRENT].includes(period)
			? period === CUSTOM
				? { start: customStart, end: customEnd }
				: period === ALL
					? { start: '', end: '' }
					: { start: startDate, end: endDate }
			: null;
	// 타임 select 의 타임들: 한 학기면 그 학기의 타임 수까지, 아니면 기간에 걸친, 시작한 학기들 가운데 가장 많은 타임
	// 수까지(spanSlotCount; 아직 시작하지 않은 학기의 5·6타임은 없다. 겹치는 학기가 없으면 학기 목록의 가장 많은 수).
	$: slotOptions = slotChoices(
		semesters,
		slotSemester,
		slot,
		spanRange ? spanSlotCount(semesters, spanRange, endDate) : 0
	);
	$: spanHours = spanRange
		? spanSlotHours(semesters, spanRange, endDate)
		: { hours: null, differ: false };
	$: slotHourList = slotHours(slotSemester) ?? spanHours.hours;
	$: slotView = withSlotHours(scheduleView(data.slots, 'slot'), slotHourList);
	$: weekdayOpt =
		weekdayView &&
		countBarOption(weekdayView, '요일별 선곡', subtitleFor(weekdayView), { theme: $chartTheme });
	$: slotOpt =
		slotView &&
		countBarOption(slotView, '타임별 선곡', subtitleFor(slotView), {
			tipNames: slotView.tipNames,
			theme: $chartTheme
		});
	$: weekdayTable = weekdayView && scheduleTable(weekdayView, '요일', previousWeekdays);
	// 지난 학기에 없던 타임(지난 학기의 타임 수를 넘는 타임)은 지난 학기·변화 칸이 '—'다(slotHours.js).
	$: slotTable =
		slotView &&
		slotHoursTable(
			withoutPreviousSlots(
				scheduleTable(slotView, '타임', previousSlots),
				previousOf(period, semesters)
			),
			slotView,
			slotHourList
		);
	// 막대·축 이름과 표로 보기의 횟수: 같은 기간·지기·시대·신청곡에서 그 요일(?weekday=)·타임(?slot=)의 선곡 기록.
	// 표는 그 행의 순서(지난 학기에만 있는 행이 끼면 다르다)를 따른다. 0곡인 막대·행은 링크가 없다.
	$: weekdayLinks = scheduleHistoryLinks(historyFilter, weekdayView, 'weekday');
	$: slotLinks = scheduleHistoryLinks(historyFilter, slotView, 'slot');
	$: weekdayRowLinks = weekdayTable
		? scheduleHistoryLinks(
				historyFilter,
				weekdayView,
				'weekday',
				weekdayTable.rows.map((row) => row[0])
			)
		: [];
	$: slotRowLinks = slotTable
		? scheduleHistoryLinks(
				historyFilter,
				slotView,
				'slot',
				slotTable.rows.map((row) => row[0])
			)
		: [];
	// 많이 튼 표도 같다: 순위·이름·횟수(앞 학기가 있으면 지난 학기 열까지). 앞 학기의 목록은 모두 받으므로
	// limit 은 Infinity: 목록에 없는 행은 '100위 밖'이 아니라 '없음'이다.
	// 작곡가·곡·독주자·지휘자·오케스트라는 처음 튼 목록이 오면 이 기간에 처음 튼 행을 '첫 선곡'으로 적는다
	// (독주자·지휘자·오케스트라의 목록은 처음 튼 연주자·지휘자·오케스트라 카드의 것).
	$: composerTable =
		composers &&
		rankChangeTable(
			composers,
			previousRanks.composers,
			'작곡가',
			Infinity,
			firstIdSet(firstComposers)
		);
	$: soloistTable =
		soloists &&
		rankChangeTable(soloists, previousRanks.soloists, '연주자', Infinity, firstIdSet(firstPlayers));
	$: conductorTable =
		conductors &&
		rankChangeTable(
			conductors,
			previousRanks.conductors,
			'지휘자',
			Infinity,
			firstIdSet(firstConductors)
		);
	$: orchestraTable =
		orchestras &&
		rankChangeTable(
			orchestras,
			previousRanks.orchestras,
			'오케스트라',
			Infinity,
			firstIdSet(firstOrchestras)
		);
	$: worksTable =
		works && rankChangeTable(works, previousRanks.works, '곡', Infinity, firstIdSet(firstWorks));
	// url 에 시대·신청곡과 요일·타임을 적어 돌려준다(기본값이면 지운다, syncUrl 과 같다).
	const withStatFilters = (url, era, requested, weekday = '', slot = '') => {
		writeStatEra(url.searchParams, era);
		writeStatRequested(url.searchParams, requested);
		writeStatWeekday(url.searchParams, weekday);
		writeStatSlot(url.searchParams, slot);
		return url;
	};
	// 많이 튼 표의 지난 학기 칸('23위')은 그 순위를 센 앞 학기(previousTarget)를 같은 보기(범위·지기·견습,
	// 처음 튼 '많이 튼 순')와 모든 차트 표로 보기로 연다. 같은 기간(previousSpan)으로 셌으면 그 날짜의 직접 지정으로
	// 연다. previousTarget 은 $: 가 부르는 loadPreviousSummary 가 바꾸므로, 순위(previousRanks)가 올 때 다시 만든다.
	// 순위는 보기의 시대·신청곡·요일·타임으로 셌으므로(buildQuery) 링크도 그것을 싣는다: 연 표에서 그 행이 칸이 말한 순위에 있다.
	$: previousLink =
		previousRanks && previousTarget && !(scope === 'individual' && !userId)
			? {
					href: statQueryHref(
						withStatFilters(
							new URL(
								firstsByCountHref(
									tableViewHref(
										previousSpan
											? `/stat?start=${previousSpan.start}&end=${previousSpan.end}`
											: `/stat?semester_id=${previousTarget.id}`,
										true
									),
									firstsByCount
								),
								'http://localhost'
							),
							era,
							requested,
							weekday,
							slot
						),
						{ scope, userId, includeMentees }
					),
					label: previousSpan
						? `지난 학기 같은 기간(${periodRangeText(previousSpan)})`
						: `지난 학기(${semesterLabel(previousTarget)})`
				}
			: null;
	// 순위인 칸만 같은 카드의 표(#composers)로 가는 링크다(없음·첫 선곡은 글자). 같은 페이지 안에서 연다(afterNavigate).
	// 지난 학기의 표는 WORKS_LIMIT 행까지 실으므로, 그 안에 든 행(previousShown)의 순위만 링크다('140위'는 글자).
	$: previousShown = {
		composers: rankedWithin(composers, previousRanks.composers, WORKS_LIMIT),
		soloists: rankedWithin(soloists, previousRanks.soloists, WORKS_LIMIT),
		conductors: rankedWithin(conductors, previousRanks.conductors, WORKS_LIMIT),
		orchestras: rankedWithin(orchestras, previousRanks.orchestras, WORKS_LIMIT),
		works: rankedWithin(works, previousRanks.works, WORKS_LIMIT)
	};
	// 그 밖의 순위('140위')는 그 순위를 센 앞 학기(같은 기간이면 그 날짜의 직접 지정)에서 그 대상(list 의 id)의
	// 선곡 기록이다: 머리말의 '선곡 기록'과 같은 지기·견습·시대·신청곡이라 '총 N곡'이 그 순위의 횟수다.
	$: previousHistory =
		previousLink && previousTarget
			? {
					...historyFilter,
					period: previousSpan ? CUSTOM : String(previousTarget.id),
					start: previousSpan?.start ?? '',
					end: previousSpan?.end ?? ''
				}
			: null;
	const isItemId = (id) => typeof id === 'number' && Number.isSafeInteger(id) && id > 0;
	$: previousCellLinks = (table, key, title, link, shown, list) => {
		if (!table || !link) return {};
		const { param, noun } = DRILL_CARDS[key] ?? { param: 'music_id', noun: '곡' };
		const outside = (list?.items ?? []).map(({ id }) =>
			previousHistory && isItemId(id)
				? historyHref({ ...previousHistory, targets: [{ param, id: String(id) }] })
				: null
		);
		const hrefs = previousRankHrefs(table, cardHref(link.href, key), shown[key], outside);
		const historyTitle = `${link.label}의 이 ${noun} 선곡 기록 보기`;
		return {
			[table.columns.length - 1]: {
				hrefs,
				title: `${link.label}의 ${title} 표 보기`,
				titles: hrefs.map((href, i) => (href && href === outside[i] ? historyTitle : null))
			}
		};
	};

	// 다양성: 버킷 라벨, 선곡 수 막대, 다양성(고른정도) 추이.
	$: bucketLabel = diversityBucket === 'week' ? '주별' : '월별';
	// 선곡 추이처럼 오늘이 든 주·월에 ' (진행 중)'(statBucket.js); 막대·점의 링크는 원래 라벨로 만든다.
	$: diversityLabels =
		diversity &&
		timelineView({ filters: diversity.filters, labels: diversity.timeline.labels }, endDate).labels;
	$: countData = diversity && {
		labels: diversityLabels,
		values: diversity.timeline.plays
	};
	$: diversityTipNames =
		diversity && weekTipNames(diversity.filters?.bucket ?? diversityBucket, diversityLabels);
	$: countOpt =
		countData &&
		countBarOption(countData, `${bucketLabel} 선곡 수`, viewLabel, {
			tipNames: diversityTipNames,
			theme: $chartTheme
		});
	$: countCardData = diversityTipNames ? { ...countData, labels: diversityTipNames } : countData;
	// 선곡 수와 다양성 추이는 같은 답이라 빠진 주·월도 같다: 두 카드에 같은 줄을 붙인다.
	$: diversityGapNote =
		diversity && gapNote(diversity.filters?.bucket ?? diversityBucket, diversity.timeline.labels);
	// 그릴 계열: 시대 하나만 보면 시대 계열이 없고(#374), 기간의 선곡이 모두 한 장르(시대)면 늘 0%인 그 계열도
	// 빼고 카드 아래에 까닭을 적는다. 남는 계열이 없으면 차트 대신 말만(diversityTrendPlan). 시대·장르는 다양성
	// 응답에서 오므로(pickCard) 차트와 같이 정해진다.
	$: diversityPlan = diversityTrendPlan({ eraName, eras, genres });
	$: diversitySeries = diversity
		? [
				...(diversityPlan.era
					? [{ name: '시대 다양성', values: diversity.timeline.era_evenness, slot: 0 }]
					: []),
				// 시대 계열이 없으면 장르가 첫 계열이 되지만, 모양은 늘 장르의 것(점선)으로.
				...(diversityPlan.genre
					? [{ name: '장르 다양성', values: diversity.timeline.genre_evenness, slot: 1 }]
					: [])
			]
		: [];
	// 부제는 다른 차트처럼 보기(기간 · 지기)를 먼저 말한다. 척도의 긴 풀이는 카드 위의 kpi-note 가 보인다.
	// 척도는 둘째 줄에: 한 줄이면 1024px 의 두 칸 차트에서 긴 보기(직접 지정 · 견습 · 시대 · 신청곡)가 양 끝이 잘린다.
	$: diversityOpt =
		diversity &&
		diversitySeries.length > 0 &&
		diversityLineOption(
			diversityLabels,
			diversitySeries,
			`${bucketLabel} 다양성 추이`,
			`${viewLabel}\n0%=편중 · 100%=고름`,
			{ tipNames: diversityTipNames, theme: $chartTheme }
		);
	// 다양성 추이: 차트의 data(PNG·CSV 저장의 빈 데이터 판단용)는 첫 계열의 것, 남는 계열이 없으면 null.
	$: diversityCsvData = diversity &&
		diversitySeries.length > 0 && {
			labels: diversityLabels,
			values: diversitySeries[0].values
		};
	// 표로 보기: 다양성 추이는 그리는 계열을 모두 싣는다(그 밖의 시계열 카드는 data 로 만든다).
	// CSV 는 이 표를 화면 그대로(41%) 저장한다.
	$: diversityTable =
		diversity &&
		diversitySeries.length > 0 &&
		seriesTable(
			diversityTipNames ?? diversityLabels,
			'기간',
			diversitySeries.map(({ name, values }) => ({ name, values, format: formatEvenness }))
		);
	// 카드 아래 줄: 빠진 주·월(diversityGapNote)에 이어 늘 0%라 뺀 계열의 까닭. 차트가 없으면 빠진 주·월도 말하지 않는다.
	$: diversityNote = diversityPlan.empty
		? ''
		: [diversityGapNote, diversityPlan.note].filter(Boolean).join(' · ');
	$: pct = (v) => (v == null ? '—' : `${Math.round(v * 100)}%`);
	// 머리말의 '선곡 기록' 링크: 같은 기간과(개인 범위면) 같은 지기, 같은 시대·신청곡·요일·타임의 선곡 목록.
	// 요일·타임별 막대의 링크(scheduleHistoryLinks)는 그 위에 자기 요일·타임을 쓴다.
	$: historyFilter = {
		period,
		era,
		start: customStart,
		end: customEnd,
		q: '',
		userId: scope === 'individual' ? userId : null,
		includeMentees,
		requested,
		weekday,
		slot
	};
	$: historyLink = historyHref(historyFilter);
	// 머리말의 '학기 결산' 링크: 기간이 학기면 그 학기의, 아니면 가장 최근 학기의 결산(by_count 를 이어 간다).
	// 개인에서 지기를 골랐으면 그 지기(와 견습 포함)의 결산. 지기 없는 개인 결산은 안내뿐이므로 클럽 결산을 연다.
	// 시대와 신청곡만·신청곡 제외, 요일·타임도 잇는다(결산에도 그 select 가 있다).
	$: reportLink = statQueryHref(
		withStatFilters(
			new URL(firstsByCountHref(reportHref(period), firstsByCount), 'http://localhost'),
			era,
			requested,
			weekday,
			slot
		),
		scope === 'individual' && userId
			? { scope, userId, includeMentees }
			: { scope: 'all', userId: null, includeMentees: false }
	);
	// 신청곡 칸의 숫자: 같은 목록에서 신청곡만.
	$: requestedLink = historyHref({ ...historyFilter, requested: 'true' });
	// 처음·마지막 튼 날 칸의 날짜: 그 하루(직접 지정)의 선곡 기록. 지기는 그대로 둔다(그 지기 기준으로 구한 날짜다).
	$: dayLink = (/** @type {string} */ date) =>
		historyHref({ ...historyFilter, period: CUSTOM, start: date, end: date });
	// 하루에만 튼 보기(두 날짜가 같다): 그 칸은 날짜 하나, 링크 하나, 이름 '튼 날'.
	$: oneDay = Boolean(summary?.date_start) && summary.date_start === summary.date_end;
	// drill-down 패널의 'N곡 모두 보기': stats/works 에 보낸 것과 같은 기간·지기·id 필터.
	$: drillHistoryLink =
		drill &&
		historyHref({ ...historyFilter, targets: [{ param: drill.param, id: String(drill.id) }] });
	// 패널의 곡 하나: 같은 기간·지기에서 그 대상이 그 곡을 튼 선곡.
	$: drillWorkLink = (item) =>
		drill && item.id != null
			? historyHref({ ...historyFilter, targets: drillWorkTargets(drill, item.id) })
			: null;
	// 패널의 지난 학기 칸(횟수): 그 횟수를 센 앞 학기(같은 기간이면 그 날짜, previousHistory)에서 그 대상이 그 곡을 튼 선곡.
	$: drillPreviousWorkLink = previousHistory
		? (item) =>
				drill && item.id != null
					? historyHref({ ...previousHistory, targets: drillWorkTargets(drill, item.id) })
					: null
		: null;
	// 많이 튼 곡의 곡 하나: 같은 기간·지기에서 그 곡을 튼 선곡(표의 이름, 차트의 막대·이름).
	$: worksLinks = works
		? works.items.map((item) =>
				historyHref({ ...historyFilter, targets: [{ param: 'music_id', id: String(item.id) }] })
			)
		: [];
	// 막대는 1위가 맨 위에 오도록 뒤집혀 그려진다. 차트는 앞 LIMITS.works 곡만, 링크는 표의 모든 행.
	function openWork(e) {
		const length = Math.min(worksLinks.length, LIMITS.works);
		const href = worksLinks[barItemIndex(e.detail.dataIndex, length)];
		if (href) goto(href);
	}
	// 처음 튼 작곡가·곡: 이름은 같은 기간·지기의 작곡가 페이지와, 그 곡의 선곡 기록을 연다.
	$: firstsAsked = hasPeriodStart({ period, start: period === CUSTOM ? customStart : startDate });
	$: firstComposers = data.firstComposers;
	$: firstWorks = data.firstWorks;
	// 카드마다 '많이 튼 순'(TableCard). 기간·지기를 바꿔도 남는다. 표와 링크는 같은 보이는 목록에서 만든다.
	// URL의 by_count 에서 읽고, 누르면 URL에 쓴다(처음 그릴 때는 URL과 같으므로 쓰지 않는다).
	let firstsByCount = readFirstsByCount($page.url.searchParams);
	let firstsByCountKey = `${firstsByCount.composers}${firstsByCount.works}`;
	$: {
		const key = `${firstsByCount.composers}${firstsByCount.works}`;
		if (key !== firstsByCountKey) {
			firstsByCountKey = key;
			syncUrl();
		}
	}
	$: shownFirstComposers = firstsByCount.composers ? byCount(firstComposers) : firstComposers;
	$: shownFirstWorks = firstsByCount.works ? byCount(firstWorks) : firstWorks;
	$: firstComposerLinks = shownFirstComposers
		? shownFirstComposers.items.map((item) =>
				firstsByCountHref(
					tableViewHref(
						composerHref(item.id, {
							period,
							start: customStart,
							end: customEnd,
							userId: scope === 'individual' ? userId : null,
							includeMentees,
							requested,
							weekday,
							slot
						}),
						allTables
					),
					firstsByCount
				)
			)
		: [];
	$: firstWorkLinks = shownFirstWorks
		? shownFirstWorks.items.map((item) =>
				historyHref({ ...historyFilter, targets: [{ param: 'music_id', id: String(item.id) }] })
			)
		: [];
	// 처음 튼 날마다: 그 날 처음 튼 선곡(지기 없이, statFirsts.js 의 firstDayHref). 보이는 순서의 행마다.
	$: firstComposerDayLinks = shownFirstComposers
		? shownFirstComposers.items.map((item) => firstDayHref('composer', item.id, item.first_played))
		: [];
	$: firstWorkDayLinks = shownFirstWorks
		? shownFirstWorks.items.map((item) => firstDayHref('work', item.id, item.first_played))
		: [];
	// 처음 튼 연주자·지휘자·오케스트라(받은 순서 그대로): 이름은 이 보기의 그 대상의 선곡 기록(drill-down 과 같은
	// 파라미터), 처음 튼 날은 그 날 그 대상의 선곡(지기 없이).
	$: firstPlayers = data.firstPlayers;
	$: firstConductors = data.firstConductors;
	$: firstOrchestras = data.firstOrchestras;
	const firstPerformerLinks = (filter, firsts, card) =>
		firsts
			? firsts.items.map((item) =>
					historyHref({
						...filter,
						targets: [{ param: DRILL_CARDS[card].param, id: String(item.id) }]
					})
				)
			: [];
	const firstPerformerDayLinks = (firsts, kind) =>
		firsts ? firsts.items.map((item) => firstDayHref(kind, item.id, item.first_played)) : [];
	$: firstPlayerLinks = firstPerformerLinks(historyFilter, firstPlayers, 'soloists');
	$: firstConductorLinks = firstPerformerLinks(historyFilter, firstConductors, 'conductors');
	$: firstOrchestraLinks = firstPerformerLinks(historyFilter, firstOrchestras, 'orchestras');
	$: firstPlayerDayLinks = firstPerformerDayLinks(firstPlayers, 'player');
	$: firstConductorDayLinks = firstPerformerDayLinks(firstConductors, 'conductor');
	$: firstOrchestraDayLinks = firstPerformerDayLinks(firstOrchestras, 'orchestra');
	// 한 섹션의 카드가 모두 불러왔고(불러오는 중도 실패도 없이) 모두 비었으면 카드 대신 섹션 제목 아래 한 줄
	// (statFirsts.js 의 firstsNoneText). 하나라도 행이 있거나 불러오는 중이거나 실패했으면 카드가 그대로 있다.
	const firstsNone = (keys, data, loading, errors) =>
		keys.every((key) => !loading[key] && !errors[key] && data[key]?.items.length === 0);
	$: composerFirstsNone = firstsNone(['firstComposers', 'firstWorks'], data, loading, errors);
	$: performerFirstsNone = firstsNone(
		['firstPlayers', 'firstConductors', 'firstOrchestras'],
		data,
		loading,
		errors
	);
	// 지난 학기 부분은 카드마다의 빈 문구와 같은 앞 학기 목록(previousEmpty 면 KPI 칸 아래 줄이 이미 말한다)
	$: composerFirstsNoneText = firstsNoneText('작곡가도 곡도', [
		{ label: '작곡가', unit: '명', previous: previousEmpty ? null : previousFirstComposers },
		{ label: '곡', unit: '곡', previous: previousEmpty ? null : previousFirstWorks }
	]);
	$: performerFirstsNoneText = firstsNoneText('연주자·지휘자·오케스트라가', [
		{ label: '연주자', unit: '명', previous: previousEmpty ? null : previousFirstPlayers },
		{ label: '지휘자', unit: '명', previous: previousEmpty ? null : previousFirstConductors },
		{ label: '오케스트라', unit: '곳', previous: previousEmpty ? null : previousFirstOrchestras }
	]);
	// 기록의 첫 학기(앞 학기가 없는 학기·이번 학기, 시작 전 학기는 빼고)에는 튼 것이 모두 '처음'이라 표가 순위
	// 카드를 되풀이할 뿐이다. 섹션마다 목록의 수가 요약의 수와 모두 같으면 카드 대신 한 줄(statFirsts.js 의
	// firstsAllNewText). 학기 목록을 받기 전에는 앞 학기를 모르므로, 불러오는 중·실패면 카드 그대로다.
	const isFirstSemester = (p, list) => {
		if (p === ALL || p === CUSTOM || !list.length) return false;
		const chosen = p === CURRENT ? null : list.find((s) => String(s.id) === p);
		if (p !== CURRENT && (!chosen || semesterUpcoming(chosen, endDate))) return false;
		return !previousOf(p, list);
	};
	$: firstSemester = firstsAsked && isFirstSemester(period, semesters);
	// 목록 → [이름, 단위, 요약(stats/summary)의 같은 수]
	const FIRSTS_TOTALS = {
		firstComposers: ['작곡가', '명', 'composers'],
		firstWorks: ['곡', '곡', 'works'],
		firstPlayers: ['연주자', '명', 'players'],
		firstConductors: ['지휘자', '명', 'conductors'],
		firstOrchestras: ['오케스트라', '곳', 'orchestras']
	};
	const firstsAllNew = (keys, data, loading, errors) =>
		firstsAllNewText(
			keys.map((key) => {
				const [label, unit, total] = FIRSTS_TOTALS[key];
				const summaryReady = !loading.summary && !errors.summary;
				return {
					label,
					unit,
					firsts: loading[key] || errors[key] ? null : data[key],
					total: summaryReady ? data.summary?.[total] : null
				};
			})
		);
	$: composerFirstsAllNew = firstSemester
		? firstsAllNew(['firstComposers', 'firstWorks'], data, loading, errors)
		: null;
	$: performerFirstsAllNew = firstSemester
		? firstsAllNew(['firstPlayers', 'firstConductors', 'firstOrchestras'], data, loading, errors)
		: null;
	const firstDayTitle = '이 날 처음 튼 선곡 보기';
	// 시계열 카드의 주·월·학기마다: 같은 지기의 그 기간 선곡 기록(표의 기간, 차트의 막대·점). 0곡이면 링크가 없다.
	$: timelineLinks = bucketHistoryLinks(historyFilter, shownTimeline, semesters);
	$: diversityLinks = bucketHistoryLinks(
		historyFilter,
		diversity && {
			filters: diversity.filters,
			labels: diversity.timeline.labels,
			values: diversity.timeline.plays
		}
	);
	function openBucket(links, e) {
		const href = links[e.detail.dataIndex];
		if (href) goto(href);
	}
</script>

<svelte:head>
	<title>{tabTitle}</title>
</svelte:head>

<div class="stat-page">
	<!-- 화면 낭독기에만: 카드를 다 불러왔는지, 어느 카드가 실패했는지(불러오는 동안은 비어 있다) -->
	<p class="sr-only" role="status">{loadStatus}</p>
	<header class="page-header">
		<div class="title-group">
			<h1>통계</h1>
			<span class="period">{periodText}</span>
			{#if ongoing}<span class="period">{ongoing}</span>{/if}
			{#if upcoming}<span class="period">{upcoming}</span>{/if}
			{#if printView}<span class="period print-only">{printView}</span>{/if}
			<a class="history-link" href={historyLink}>선곡 기록</a>
			<a class="history-link" href="/stat/composers">작곡가 정리</a>
			<!-- 기간이 학기면 그 학기의, 아니면 가장 최근 학기의 결산(개인이면 그 지기의) -->
			<a class="history-link" href={reportLink}>학기 결산</a>
		</div>
		<div class="controls">
			<PeriodSelect
				bind:period
				bind:start={customStart}
				bind:end={customEnd}
				bind:semesters
				{shownRange}
				on:change={onPeriodChange}
			/>
			<select class="era-select" aria-label="시대" value={era} on:change={onEraChange}>
				<option value="">모든 시대</option>
				{#each ERAS as value}
					<option {value}>{eraLabel(value)}</option>
				{/each}
			</select>
			<select
				class="era-select"
				aria-label="신청곡"
				value={requested}
				on:change={onRequestedChange}
			>
				<option value="">신청곡 포함</option>
				<option value="true">신청곡만</option>
				<option value="false">신청곡 제외</option>
			</select>
			<select class="era-select" aria-label="요일" value={weekday} on:change={onWeekdayChange}>
				<option value="">모든 요일</option>
				{#each WEEKDAY_IDS as value}
					<option {value}>{weekdayText(value)}</option>
				{/each}
			</select>
			<select class="era-select" aria-label="타임" value={slot} on:change={onSlotChange}>
				<option value="">모든 타임</option>
				{#each slotOptions as value}
					<option {value}>{slotTipName(slotText(value), slotHourList)}</option>
				{/each}
			</select>
			<ScopeToggle bind:scope on:change={onScopeChange} />
			{#if scope === 'individual'}
				<MemberSelect bind:userId bind:includeMentees bind:userName on:change={onMemberChange} />
			{/if}
		</div>
	</header>

	{#if scope === 'individual' && !userId}
		<div class="empty-hint">지기를 선택하면 개인 통계를 볼 수 있습니다.</div>
	{:else}
		<!-- KPI 카드 -->
		<div
			class="kpi-row"
			class:narrowed={!!requested}
			class:individual={scope === 'individual'}
			bind:this={summaryRow}
			tabindex="-1"
		>
			<!-- 선곡을 세는 두 칸의 숫자는 그 선곡의 선곡 기록을 연다(0 이면 열 목록이 없어 글자 그대로) -->
			<div class="kpi">
				<div class="kpi-value">
					{#if summary?.total_plays > 0}
						<a
							class="kpi-link"
							href={historyLink}
							title="선곡 기록에서 보기"
							aria-label="총 선곡 {summary.total_plays.toLocaleString(
								'ko-KR'
							)} 곡 선곡 기록에서 보기">{summary.total_plays.toLocaleString('ko-KR')}</a
						>
					{:else}
						{summary ? summary.total_plays.toLocaleString('ko-KR') : '—'}
					{/if}
				</div>
				<div class="kpi-label">총 선곡</div>
				<!-- 개인 범위: 같은 기간 클럽 전체에서의 몫, 괄호에 지난 학기의 몫(한 줄로 넘어간다). 지난 학기 줄보다 위 -->
				{#if clubShares.total_plays?.text}
					<div class="kpi-change kpi-share">
						{clubShares.total_plays.text}
						{#if clubShares.total_plays.previous}
							<span>({clubShares.total_plays.previous})</span>
						{/if}
					</div>
				{/if}
				<!-- 학기를 고르면 앞 학기와 견준 줄. 좁은 칸에서는 · 뒤에서만 줄을 바꾼다 -->
				{#if changes.total_plays}
					<div class="kpi-change">
						<span>{changes.total_plays.diff} ·</span>
						<span>{changes.total_plays.before}</span>
					</div>
				{/if}
			</div>
			<!-- sessions·requested 가 없는 예전 백엔드에서는 '—' -->
			<div class="kpi">
				<div class="kpi-value">
					{summary && summary.sessions != null ? summary.sessions.toLocaleString('ko-KR') : '—'}
				</div>
				<div class="kpi-label">타임</div>
				{#if clubShares.sessions?.text}
					<div class="kpi-change kpi-share">
						{clubShares.sessions.text}
						{#if clubShares.sessions.previous}
							<span>({clubShares.sessions.previous})</span>
						{/if}
					</div>
				{/if}
				{#if changes.sessions}
					<div class="kpi-change">
						<span>{changes.sessions.diff} ·</span>
						<span>{changes.sessions.before}</span>
					</div>
				{/if}
			</div>
			<!-- 신청곡만·신청곡 제외로 좁히면 이 칸은 총 선곡을 되풀이하거나 0 이라 싣지 않는다(나머지 아홉 칸이 줄을 채운다) -->
			{#if !requested}
				<div class="kpi">
					<div class="kpi-value">
						{#if summary?.requested > 0}
							<a
								class="kpi-link"
								href={requestedLink}
								title="선곡 기록에서 보기"
								aria-label="신청곡 {summary.requested.toLocaleString(
									'ko-KR'
								)} 곡 선곡 기록에서 보기">{summary.requested.toLocaleString('ko-KR')}</a
							>
						{:else}
							{summary && summary.requested != null
								? summary.requested.toLocaleString('ko-KR')
								: '—'}
						{/if}
					</div>
					<div class="kpi-label">신청곡</div>
					{#if clubShares.requested?.text}
						<div class="kpi-change kpi-share">
							{clubShares.requested.text}
							{#if clubShares.requested.previous}
								<span>({clubShares.requested.previous})</span>
							{/if}
						</div>
					{/if}
					{#if changes.requested}
						<div class="kpi-change">
							<span>{changes.requested.diff} ·</span>
							<span>{changes.requested.before}</span>
						</div>
					{/if}
				</div>
			{/if}
			<div class="kpi">
				<div class="kpi-value">
					{#if summary?.composers > 0}
						<button
							type="button"
							class="kpi-link kpi-open"
							on:click={() => cards.composers?.openTable()}
							title="많이 튼 작곡가 표로 보기"
							aria-label="작곡가 {summary.composers.toLocaleString(
								'ko-KR'
							)} 명 — 많이 튼 작곡가 표로 보기">{summary.composers.toLocaleString('ko-KR')}</button
						>
					{:else}
						{summary ? summary.composers.toLocaleString('ko-KR') : '—'}
					{/if}
				</div>
				<div class="kpi-label">작곡가</div>
				{#if changes.composers}
					<div class="kpi-change">
						<span>{changes.composers.diff} ·</span>
						<span>{changes.composers.before}</span>
					</div>
				{/if}
			</div>
			<div class="kpi">
				<div class="kpi-value">
					{#if summary?.works > 0}
						<button
							type="button"
							class="kpi-link kpi-open"
							on:click={() => cards.works?.openTable()}
							title="많이 튼 곡 표로 보기"
							aria-label="곡 {summary.works.toLocaleString('ko-KR')} 곡 — 많이 튼 곡 표로 보기"
							>{summary.works.toLocaleString('ko-KR')}</button
						>
					{:else}
						{summary ? summary.works.toLocaleString('ko-KR') : '—'}
					{/if}
				</div>
				<div class="kpi-label">곡</div>
				{#if changes.works}
					<div class="kpi-change">
						<span>{changes.works.diff} ·</span>
						<span>{changes.works.before}</span>
					</div>
				{/if}
			</div>
			<!-- 연주자: 많이 튼 독주자 표의 행 수와 같다(stats/summary 의 players). players 가 없는 예전 백엔드에서는 '—' -->
			<div class="kpi">
				<div class="kpi-value">
					{#if summary?.players > 0}
						<button
							type="button"
							class="kpi-link kpi-open"
							on:click={() => cards.soloists?.openTable()}
							title="많이 튼 독주자 표로 보기"
							aria-label="연주자 {summary.players.toLocaleString(
								'ko-KR'
							)} 명 — 많이 튼 독주자 표로 보기">{summary.players.toLocaleString('ko-KR')}</button
						>
					{:else}
						{summary && summary.players != null ? summary.players.toLocaleString('ko-KR') : '—'}
					{/if}
				</div>
				<div class="kpi-label">연주자</div>
				{#if changes.players}
					<div class="kpi-change">
						<span>{changes.players.diff} ·</span>
						<span>{changes.players.before}</span>
					</div>
				{/if}
			</div>
			<div class="kpi">
				<div class="kpi-value">
					{#if summary?.conductors > 0}
						<button
							type="button"
							class="kpi-link kpi-open"
							on:click={() => cards.conductors?.openTable()}
							title="많이 튼 지휘자 표로 보기"
							aria-label="지휘자 {summary.conductors.toLocaleString(
								'ko-KR'
							)} 명 — 많이 튼 지휘자 표로 보기">{summary.conductors.toLocaleString('ko-KR')}</button
						>
					{:else}
						{summary ? summary.conductors.toLocaleString('ko-KR') : '—'}
					{/if}
				</div>
				<div class="kpi-label">지휘자</div>
				{#if changes.conductors}
					<div class="kpi-change">
						<span>{changes.conductors.diff} ·</span>
						<span>{changes.conductors.before}</span>
					</div>
				{/if}
			</div>
			<div class="kpi">
				<div class="kpi-value">
					{#if summary?.orchestras > 0}
						<button
							type="button"
							class="kpi-link kpi-open"
							on:click={() => cards.orchestras?.openTable()}
							title="많이 튼 오케스트라 표로 보기"
							aria-label="오케스트라 {summary.orchestras.toLocaleString(
								'ko-KR'
							)} 곳 — 많이 튼 오케스트라 표로 보기"
							>{summary.orchestras.toLocaleString('ko-KR')}</button
						>
					{:else}
						{summary ? summary.orchestras.toLocaleString('ko-KR') : '—'}
					{/if}
				</div>
				<div class="kpi-label">오케스트라</div>
				{#if changes.orchestras}
					<div class="kpi-change">
						<span>{changes.orchestras.diff} ·</span>
						<span>{changes.orchestras.before}</span>
					</div>
				{/if}
			</div>
			<div class="kpi span2">
				<div class="kpi-value small">
					<!-- 좁은 칸에서는 '~' 뒤에서만 줄을 바꾼다. 두 날짜는 저마다 그날의 선곡 기록을 연다 -->
					{#if oneDay}
						<span class="date"
							><a
								class="kpi-link"
								href={dayLink(summary.date_start)}
								title="그날의 선곡 기록 보기"
								aria-label="튼 날 {summary.date_start} 선곡 기록에서 보기">{summary.date_start}</a
							></span
						>
					{:else if summary && summary.date_start}
						<span class="date"
							><a
								class="kpi-link"
								href={dayLink(summary.date_start)}
								title="그날의 선곡 기록 보기"
								aria-label="처음 튼 날 {summary.date_start} 선곡 기록에서 보기"
								>{summary.date_start}</a
							></span
						>
						~
						<span class="date"
							><a
								class="kpi-link"
								href={dayLink(summary.date_end)}
								title="그날의 선곡 기록 보기"
								aria-label="마지막으로 튼 날 {summary.date_end} 선곡 기록에서 보기"
								>{summary.date_end}</a
							></span
						>
					{:else}
						—
					{/if}
				</div>
				<div class="kpi-label">
					{#if oneDay}
						<span class="phrase">튼 날</span>
					{:else}
						<span class="phrase">처음 튼 날 ~</span> <span class="phrase">마지막으로 튼 날</span>
					{/if}
				</div>
			</div>
		</div>
		{#if errors.summary}
			<p class="kpi-error">
				요약을 불러오지 못했습니다.
				<button
					class="tool-btn"
					on:click={() => retryRow('summary', summaryRow)}
					aria-label="요약 다시 시도"
				>
					다시 시도
				</button>
			</p>
		{/if}
		{#if clubShareFailed}
			<p class="kpi-error">
				{CLUB_SHARE_FAILED}
				<button class="tool-btn" on:click={retryClubShare} aria-label="클럽 몫 다시 시도">
					다시 시도
				</button>
			</p>
		{/if}
		<!-- 요약이 실패했으면 그 '다시 시도'가 앞 학기도 다시 부르므로 줄은 하나만 둔다 -->
		{#if previousFailed.length && !errors.summary}
			<p class="kpi-error">
				지난 학기({semesterLabel(previousTarget)})와 견준 수치를 불러오지 못했습니다.
				<button class="tool-btn" on:click={retryPrevious} aria-label="지난 학기 수치 다시 시도">
					다시 시도
				</button>
			</p>
		{/if}
		<!-- 진행 중인 학기는 앞 학기도 같은 시점까지만 세므로(previousSpan) 그 날짜를 적는다. 날짜를 셀 수 없으면
		     앞 학기 전체와 견주므로 그렇다고 적는다(학기 결산과 같은 말).
		     이번 학기는 늘 오늘까지라 진행 중이다(머리말의 '진행 중' 칸은 학기를 고를 때만 보인다).
		     KPI 칸이 지난 학기와 견줄 때만 쓴다: 지기가 이 보기에도 지난 학기에도 튼 곡이 없으면 빠진다(comparesWithPrevious). -->
		{#if (ongoing || period === CURRENT) && previousTarget && comparesWithPrevious(individualEmpty, previousSummary?.total_plays)}
			<p class="kpi-note">
				{#if previousSpan}
					진행 중인 학기입니다. 지난 학기({semesterLabel(previousTarget)})는 같은 시점까지({periodRangeText(
						previousSpan
					)}) 셌습니다.
				{:else}
					진행 중인 학기입니다. 지난 학기({semesterLabel(previousTarget)}) 수치는 학기 전체입니다.
				{/if}
			</p>
		{/if}
		<!-- 지난 학기에 선곡이 없으면 칸마다 '지난 학기 0' 대신 한 줄로(진행 중 줄 뒤, 함께 읽힌다) -->
		{#if noPreviousPlays}
			<p class="kpi-note">{noPreviousPlays}</p>
		{/if}

		<!-- 고른 기간에 선곡이 없으면 빈 카드들 대신 한 줄(작곡가 페이지·학기 결산과 같다). 열린 패널과 카드의
		     해시는 숨은 동안 열리지 않는다(패널은 URL에 남아 선곡이 있는 기간에 다시 열린다) -->
		{#if empty}
			<div class="empty-hint">
				{emptyState.text}
				{#if emptyState.widenWeekday}
					<button class="tool-btn" on:click={widenWeekday} title="요일 필터만 풀어 다시 보기"
						>모든 요일에서 보기</button
					>
				{/if}
				{#if emptyState.widenSlot}
					<button class="tool-btn" on:click={widenSlot} title="타임 필터만 풀어 다시 보기"
						>모든 타임에서 보기</button
					>
				{/if}
				{#if emptyState.widenEra}
					<button class="tool-btn" on:click={widenEra} title="시대 필터만 풀어 다시 보기"
						>모든 시대에서 보기</button
					>
				{/if}
				{#if emptyState.widenRequested}
					<button class="tool-btn" on:click={widenRequested} title="신청곡 필터만 풀어 다시 보기"
						>신청곡 포함해 보기</button
					>
				{/if}
				{#if emptyState.widenMentees}
					<button class="tool-btn" on:click={widenMentees} title="견습 포함을 켜고 다시 보기"
						>견습 포함해 보기</button
					>
				{/if}
				{#if emptyState.widenPeriod}
					<button
						class="tool-btn"
						on:click={widenPeriod}
						title="기간만 전체 기간으로 바꿔 다시 보기">전체 기간에서 보기</button
					>
				{/if}
				{#if emptyState.widenScope}
					<button class="tool-btn" on:click={widenScope} title="범위만 전체로 바꿔 다시 보기"
						>전체 통계 보기</button
					>
				{/if}
			</div>
		{:else}
			<!-- 키보드·화면 낭독기로 모든 차트를 한 번에 표로 읽는다(카드마다 '표로 보기'를 누르지 않고) -->
			<div class="view-row">
				<!-- 백엔드가 잠시 멈추면 카드가 모두 실패한다: 카드마다 누르지 않고 한 번에 다시 부른다 -->
				{#if retryAllShown}
					<p class="retry-all">
						카드 {failedNames.length.toLocaleString('ko-KR')}개를 불러오지 못했습니다.
						<button class="tool-btn" on:click={retryAll}>모두 다시 시도</button>
					</p>
				{/if}
				<button
					class="tool-btn"
					class:active={allTables}
					aria-pressed={allTables}
					on:click={() => {
						allTables = !allTables;
						toggledCards = [];
						syncUrl();
					}}
					title="모든 차트의 수치를 표로 보기"
				>
					모든 차트 표로 보기
				</button>
			</div>

			<!-- 차트 그리드 -->
			<div class="chart-grid">
				<ChartCard
					bind:this={cards.composers}
					showTable={allTables !== toggledCards.includes('composers')}
					on:tabletoggle={(e) => toggleCard('composers', e.detail)}
					bind:tableSort={tableSorts.composers}
					title="많이 튼 작곡가"
					note={withSplit(
						rankCapNote(composers, WORKS_LIMIT, summary?.composers, ['작곡가', '명']),
						composerSplit
					)}
					noteLink={splitLink(composerSplit, DEFAULT_KIND)}
					chartNote={chartTieNote(
						composers,
						LIMITS.composers,
						WORKS_LIMIT,
						'작곡가가',
						'명',
						summary?.composers
					)}
					option={composerOpt}
					data={composers}
					loading={loading.composers}
					error={errors.composers}
					retry={() => retry('composers')}
					{fileTag}
					rowLabel="곡 보기"
					markedBar={marks.composers.bar}
					markedRow={marks.composers.row}
					on:itemclick={(e) => openBar('composers', e)}
					on:rowselect={(e) => openDrill('composers', e.detail)}
					table={composerTable}
					cellLinks={previousCellLinks(
						composerTable,
						'composers',
						'많이 튼 작곡가',
						previousLink,
						previousShown,
						composers
					)}
					csv={composerTable && tableCsv(composerTable)}
					csvHeaders={['작곡가', '횟수']}
				/>
				<ChartCard
					bind:this={cards.soloists}
					showTable={allTables !== toggledCards.includes('soloists')}
					on:tabletoggle={(e) => toggleCard('soloists', e.detail)}
					bind:tableSort={tableSorts.soloists}
					title="많이 튼 독주자"
					emptyText={PERFORMER_EMPTY.soloists}
					note={withSplit(
						rankCapNote(soloists, WORKS_LIMIT, summary?.players, ['연주자', '명']),
						soloistSplit
					)}
					noteLink={splitLink(soloistSplit, 'player')}
					chartNote={chartTieNote(
						soloists,
						LIMITS.soloists,
						WORKS_LIMIT,
						'독주자가',
						'명',
						summary?.players
					)}
					option={soloistOpt}
					data={soloists}
					loading={loading.soloists}
					error={errors.soloists}
					retry={() => retry('soloists')}
					{fileTag}
					rowLabel="곡 보기"
					markedBar={marks.soloists.bar}
					markedRow={marks.soloists.row}
					on:itemclick={(e) => openBar('soloists', e)}
					on:rowselect={(e) => openDrill('soloists', e.detail)}
					table={soloistTable}
					cellLinks={previousCellLinks(
						soloistTable,
						'soloists',
						'많이 튼 독주자',
						previousLink,
						previousShown,
						soloists
					)}
					csv={soloistTable && tableCsv(soloistTable)}
					csvHeaders={['연주자', '횟수']}
				/>
				<ChartCard
					bind:this={cards.conductors}
					showTable={allTables !== toggledCards.includes('conductors')}
					on:tabletoggle={(e) => toggleCard('conductors', e.detail)}
					bind:tableSort={tableSorts.conductors}
					title="많이 튼 지휘자"
					emptyText={PERFORMER_EMPTY.conductors}
					note={withSplit(
						rankCapNote(conductors, WORKS_LIMIT, summary?.conductors, ['지휘자', '명']),
						conductorSplit
					)}
					noteLink={splitLink(conductorSplit, 'conductor')}
					chartNote={chartTieNote(
						conductors,
						LIMITS.conductors,
						WORKS_LIMIT,
						'지휘자가',
						'명',
						summary?.conductors
					)}
					option={conductorOpt}
					data={conductors}
					loading={loading.conductors}
					error={errors.conductors}
					retry={() => retry('conductors')}
					{fileTag}
					rowLabel="곡 보기"
					markedBar={marks.conductors.bar}
					markedRow={marks.conductors.row}
					on:itemclick={(e) => openBar('conductors', e)}
					on:rowselect={(e) => openDrill('conductors', e.detail)}
					table={conductorTable}
					cellLinks={previousCellLinks(
						conductorTable,
						'conductors',
						'많이 튼 지휘자',
						previousLink,
						previousShown,
						conductors
					)}
					csv={conductorTable && tableCsv(conductorTable)}
					csvHeaders={['지휘자', '횟수']}
				/>
				<ChartCard
					bind:this={cards.orchestras}
					showTable={allTables !== toggledCards.includes('orchestras')}
					on:tabletoggle={(e) => toggleCard('orchestras', e.detail)}
					bind:tableSort={tableSorts.orchestras}
					title="많이 튼 오케스트라"
					emptyText={PERFORMER_EMPTY.orchestras}
					note={withSplit(
						rankCapNote(orchestras, WORKS_LIMIT, summary?.orchestras, ['오케스트라', '곳']),
						orchestraSplit
					)}
					noteLink={splitLink(orchestraSplit, 'orchestra')}
					chartNote={chartTieNote(
						orchestras,
						LIMITS.orchestras,
						WORKS_LIMIT,
						'오케스트라가',
						'곳',
						summary?.orchestras
					)}
					option={orchestraOpt}
					data={orchestras}
					loading={loading.orchestras}
					error={errors.orchestras}
					retry={() => retry('orchestras')}
					{fileTag}
					rowLabel="곡 보기"
					markedBar={marks.orchestras.bar}
					markedRow={marks.orchestras.row}
					on:itemclick={(e) => openBar('orchestras', e)}
					on:rowselect={(e) => openDrill('orchestras', e.detail)}
					table={orchestraTable}
					cellLinks={previousCellLinks(
						orchestraTable,
						'orchestras',
						'많이 튼 오케스트라',
						previousLink,
						previousShown,
						orchestras
					)}
					csv={orchestraTable && tableCsv(orchestraTable)}
					csvHeaders={['오케스트라', '횟수']}
				/>
				<ChartCard
					bind:this={cards.eras}
					showTable={allTables !== toggledCards.includes('eras')}
					on:tabletoggle={(e) => toggleCard('eras', e.detail)}
					bind:tableSort={tableSorts.eras}
					title="시대별 분포"
					option={eraLine ? null : eraOpt}
					data={eraLine ? null : eras}
					emptyText={eraLine}
					loading={loading.eras}
					error={errors.eras}
					retry={() => retry('eras')}
					{fileTag}
					note={eraOnly ? '' : eraNote}
					noteLink={{ href: unknownEraHref, text: '작곡가 정리' }}
					table={eraLine ? null : eraTable}
					links={eraLinks}
					linkTitle="작곡가 정리에서 이 시대의 작곡가 보기 (모든 기간)"
					on:itemclick={(e) => openBucket(eraSliceLinks, e)}
					cellLinks={{ 1: { hrefs: eraRowLinks, title: '이 시대의 선곡 보기' } }}
					csv={eraLine ? null : eraTable && tableCsv(eraTable)}
					csvHeaders={['시대', '횟수']}
				/>
				<ChartCard
					bind:this={cards.genres}
					showTable={allTables !== toggledCards.includes('genres')}
					on:tabletoggle={(e) => toggleCard('genres', e.detail)}
					bind:tableSort={tableSorts.genres}
					title="장르별 분포"
					option={genreOnly ? null : genreOpt}
					data={genreOnly ? null : genres}
					emptyText={genreOnly}
					loading={loading.genres}
					error={errors.genres}
					retry={() => retry('genres')}
					{fileTag}
					table={genreOnly ? null : genreTable}
					csv={genreOnly ? null : genreTable && tableCsv(genreTable)}
					csvHeaders={['장르', '횟수']}
				/>
				<ChartCard
					showTable={allTables !== toggledCards.includes('timeline')}
					on:tabletoggle={(e) => toggleCard('timeline', e.detail)}
					bind:tableSort={tableSorts.timeline}
					title={timelineTitle}
					note={timelineGapNote}
					option={timelineOpt}
					data={timelineCardData}
					loading={loading.timeline}
					error={errors.timeline}
					retry={() => retry('timeline')}
					{fileTag}
					links={timelineLinks}
					chartLinks={timelineLinks}
					on:itemclick={(e) => openBucket(timelineLinks, e)}
					csvHeaders={['기간', '횟수']}
				/>
				<ChartCard
					bind:this={cards.works}
					showTable={allTables !== toggledCards.includes('works')}
					on:tabletoggle={(e) => toggleCard('works', e.detail)}
					bind:tableSort={tableSorts.works}
					title="많이 튼 곡"
					note={withSplit(
						rankCapNote(works, WORKS_LIMIT, summary?.works, ['곡', '곡']),
						worksSplit
					)}
					noteLink={splitLink(worksSplit, 'music')}
					chartNote={chartTieNote(works, LIMITS.works, WORKS_LIMIT, '곡이', '곡', summary?.works)}
					option={worksOpt}
					data={works}
					loading={loading.works}
					error={errors.works}
					retry={() => retry('works')}
					{fileTag}
					links={worksLinks}
					on:itemclick={openWork}
					table={worksTable}
					cellLinks={previousCellLinks(
						worksTable,
						'works',
						'많이 튼 곡',
						previousLink,
						previousShown,
						works
					)}
					csv={worksTable && tableCsv(worksTable)}
					csvHeaders={['곡', '횟수']}
				/>
				{#if scope === 'individual'}
					<ChartCard
						showTable={allTables !== toggledCards.includes('taste')}
						on:tabletoggle={(e) => toggleCard('taste', e.detail)}
						bind:tableSort={tableSorts.taste}
						title="취향"
						emptyText={TASTE_EMPTY}
						note={tasteNote(taste)}
						option={tasteOpt}
						data={taste}
						loading={loading.composers || loading.clubComposers}
						error={errors.composers || errors.clubComposers}
						retry={retryTaste}
						{fileTag}
						rowLabel="곡 보기"
						markedBar={tasteMark.bar}
						markedRow={tasteMark.row}
						on:itemclick={(e) =>
							openTaste(barItemIndex(e.detail.dataIndex, taste?.labels.length ?? 0))}
						on:rowselect={(e) => openTaste(e.detail)}
						table={taste && tasteTable(taste, tastePrev)}
						csv={taste && tasteCsv(taste, tastePrev)}
					/>
				{/if}
			</div>
			{#if drill}
				{#key drill}
					<!-- 지난 학기에 선곡이 없으면(previousEmpty) KPI 칸 아래 줄이 이미 말하므로 0뿐인 지난 학기 칸·'지난 학기 0곡'을 쓰지 않는다 -->
					<DrillPanel
						bind:this={drillPanel}
						bind:tableSort={tableSorts.drill}
						target={drill}
						works={drillWorks}
						previous={previousEmpty ? null : previousDrillWorks}
						loading={drillLoading}
						error={drillError}
						retry={loadDrill}
						previousError={previousDrillFailed && !previousEmpty
							? semesterLabel(previousOf(period, semesters))
							: ''}
						retryPrevious={loadPreviousDrill}
						scopeLabel={viewLabel}
						{fileTag}
						note={drillSplit}
						noteLink={drillSplit
							? {
									href: catalogViewHref(drill.card === 'composers' ? drill.name : '', 'music'),
									text: '표기 정리'
								}
							: null}
						historyLink={drillHistoryLink}
						workLink={drillWorkLink}
						previousWorkLink={drillPreviousWorkLink}
						previousWorkTitle={previousLink ? `${previousLink.label}의 이 곡 선곡 기록 보기` : ''}
						emptyText={drillEmpty.text.replace(/\.$/, '')}
						widen={{
							weekday: drillEmpty.widenWeekday,
							slot: drillEmpty.widenSlot,
							era: drillEmpty.widenEra,
							requested: drillEmpty.widenRequested,
							mentees: drillEmpty.widenMentees,
							period: drillEmpty.widenPeriod,
							scope: drillEmpty.widenScope
						}}
						on:widen={onDrillWiden}
						composerLink={drill.card === 'composers'
							? firstsByCountHref(
									tableViewHref(
										composerHref(drill.id, {
											period,
											start: customStart,
											end: customEnd,
											userId: scope === 'individual' ? userId : null,
											includeMentees,
											requested,
											weekday,
											slot
										}),
										allTables
									),
									firstsByCount
								)
							: ''}
						on:close={closeDrill}
					/>
				{/key}
			{:else}
				<p class="drill-hint">
					작곡가·독주자·지휘자·오케스트라의 막대나 이름을 누르면 그 곡들을 봅니다. 곡의 막대나 이름,
					추이 차트의 날짜를 누르면 그 선곡 기록을 엽니다. 요일·타임의 막대를 누르면 그 선곡 기록을
					엽니다.
				</p>
			{/if}

			<!-- 요일·타임별 선곡: 어느 요일, 몇 번째 타임에 트는지(stats/weekdays·slots). 타임은 번호이고 학기마다
			     시각이 다르다: 기간이 한 학기일 때만 툴팁과 표의 시각 열이 그 학기의 시각을 적는다(slotHours.js) -->
			<div class="section-head">
				<h2>요일·타임별 선곡</h2>
			</div>
			<div class="chart-grid schedule-grid">
				<ChartCard
					showTable={allTables !== toggledCards.includes('weekdays')}
					on:tabletoggle={(e) => toggleCard('weekdays', e.detail)}
					bind:tableSort={tableSorts.weekdays}
					title="요일별 선곡"
					headingLevel={3}
					option={weekdayOnly ? null : weekdayOpt}
					data={weekdayOnly ? null : weekdayView}
					emptyText={weekdayOnly}
					loading={!weekdayOnly && loading.weekdays}
					error={errors.weekdays}
					retry={() => retry('weekdays')}
					{fileTag}
					table={weekdayOnly ? null : weekdayTable}
					chartLinks={weekdayLinks}
					on:itemclick={(e) => openBucket(weekdayLinks, e)}
					cellLinks={{ 1: { hrefs: weekdayRowLinks, title: '이 요일의 선곡 보기' } }}
					csv={weekdayOnly ? null : weekdayTable && tableCsv(weekdayTable)}
				/>
				<ChartCard
					showTable={allTables !== toggledCards.includes('slots')}
					on:tabletoggle={(e) => toggleCard('slots', e.detail)}
					bind:tableSort={tableSorts.slots}
					title="타임별 선곡"
					headingLevel={3}
					option={slotOnly ? null : slotOpt}
					data={slotOnly ? null : slotView}
					emptyText={slotOnly}
					loading={!slotOnly && loading.slots}
					error={errors.slots}
					retry={() => retry('slots')}
					{fileTag}
					table={slotOnly ? null : slotTable}
					chartLinks={slotLinks}
					on:itemclick={(e) => openBucket(slotLinks, e)}
					cellLinks={{ 1: { hrefs: slotRowLinks, title: '이 타임의 선곡 보기' } }}
					csv={slotOnly ? null : slotTable && tableCsv(slotTable)}
					note={spanHours.differ && !slotOnly && slotView?.labels?.length ? SLOT_HOURS_DIFFER : ''}
				/>
			</div>

			<!-- 다양성 섹션 -->
			<div class="section-head">
				<h2>선곡 다양성</h2>
				<div class="bucket-toggle" role="group" aria-label="다양성 집계 단위">
					<button
						class:active={diversityBucket === 'week'}
						aria-pressed={diversityBucket === 'week'}
						on:click={() => setDiversityBucket('week')}
					>
						주별
					</button>
					<button
						class:active={diversityBucket === 'month'}
						aria-pressed={diversityBucket === 'month'}
						on:click={() => setDiversityBucket('month')}
					>
						월별
					</button>
				</div>
			</div>

			<!-- 고유 곡 수는 위의 곡 칸과 같아(같은 선곡의 서로 다른 곡 수) 두지 않는다(학기 결산과 같다) -->
			<div class="kpi-row diversity-kpi" bind:this={tilesRow} tabindex="-1">
				<div class="kpi">
					<div class="kpi-value">
						{#if eraName}
							<span title="{eraName}만 보고 있어 시대 다양성을 재지 않습니다">—</span>
						{:else if eraOneText}
							<!-- 시대가 하나뿐이면 시대 카드에 표가 없어 열지 않고, 가리키면 카드의 그 말을 보인다 -->
							<span title={eraOneText}>{pct(eraEvenness)}</span>
						{:else if eraEvenness != null}
							<button
								type="button"
								class="kpi-link kpi-open"
								on:click={() => cards.eras?.openTable()}
								title={eraTileOpen}
								aria-label="시대 다양성 {pct(eraEvenness)} — {eraTileOpen}"
								>{pct(eraEvenness)}</button
							>
						{:else}
							{pct(eraEvenness)}
						{/if}
					</div>
					<div class="kpi-label">시대 다양성</div>
					{#if tileChanges.era && !eraName}
						<div class="kpi-change">
							<span>{tileChanges.era.diff} ·</span>
							<span>{tileChanges.era.before}</span>
						</div>
					{/if}
				</div>
				<div class="kpi">
					<div class="kpi-value">
						<!-- 장르가 하나뿐이면 장르 카드에 표가 없어 열지 않고, 가리키면 카드의 그 말을 보인다 -->
						{#if genreOnly}
							<span title={genreOnly}>{pct(genreEvenness)}</span>
						{:else if genreEvenness != null}
							<button
								type="button"
								class="kpi-link kpi-open"
								on:click={() => cards.genres?.openTable()}
								title="장르별 분포 표로 보기"
								aria-label="장르 다양성 {pct(genreEvenness)} — 장르별 분포 표로 보기"
								>{pct(genreEvenness)}</button
							>
						{:else}
							{pct(genreEvenness)}
						{/if}
					</div>
					<div class="kpi-label">장르 다양성</div>
					{#if tileChanges.genre}
						<div class="kpi-change">
							<span>{tileChanges.genre.diff} ·</span>
							<span>{tileChanges.genre.before}</span>
						</div>
					{/if}
				</div>
			</div>
			<!-- 칸의 '—'는 잴 것이 없을 때도 쓰므로, 불러오지 못했으면 따로 알린다 -->
			{#if errors.diversityTiles}
				<p class="kpi-error">
					선곡 다양성을 불러오지 못했습니다.
					<button
						class="tool-btn"
						on:click={() => retryRow('diversityTiles', tilesRow)}
						aria-label="선곡 다양성 다시 시도"
					>
						다시 시도
					</button>
				</p>
			{/if}
			<!-- 칸의 %가 무엇인지(학기 결산의 선곡 다양성 카드와 같은 말) -->
			<p class="kpi-note">0%=편중 · 100%=고름 (가능한 모든 시대·장르를 고르게 틀수록 100%)</p>

			<div class="chart-grid">
				<ChartCard
					showTable={allTables !== toggledCards.includes('counts')}
					on:tabletoggle={(e) => toggleCard('counts', e.detail)}
					bind:tableSort={tableSorts.counts}
					title={`${bucketLabel} 선곡 수`}
					headingLevel={3}
					note={diversityGapNote}
					option={countOpt}
					data={countCardData}
					loading={loading.diversity}
					error={errors.diversity}
					retry={() => retry('diversity')}
					{fileTag}
					links={diversityLinks}
					chartLinks={diversityLinks}
					on:itemclick={(e) => openBucket(diversityLinks, e)}
					csvHeaders={['기간', '선곡 수']}
				/>
				<ChartCard
					showTable={allTables !== toggledCards.includes('diversity')}
					on:tabletoggle={(e) => toggleCard('diversity', e.detail)}
					bind:tableSort={tableSorts.diversity}
					title={`${bucketLabel} 다양성 추이`}
					headingLevel={3}
					note={diversityNote}
					option={diversityOpt || null}
					data={diversityCsvData || null}
					table={diversityTable || null}
					emptyText={diversityPlan.empty}
					loading={loading.diversity}
					error={errors.diversity}
					retry={() => retry('diversity')}
					{fileTag}
					links={diversityLinks}
					chartLinks={diversityLinks}
					on:itemclick={(e) => openBucket(diversityLinks, e)}
					csv={diversityTable ? tableCsv(diversityTable) : null}
				/>
			</div>

			<!-- 처음 튼 작곡가·곡: 클럽 전체에서 처음 튼 날이 이 기간에 드는 것(stats/firsts) -->
			<div class="section-head">
				<h2>처음 튼 작곡가·곡</h2>
			</div>
			<!-- 기간의 시작이 없으면(전체 기간, 시작을 비운 직접 지정) 모든 것이 '처음'이므로 묻지 않고,
			     빈 카드 대신 두 섹션 제목 아래에 한 줄씩 말한다(작곡가 페이지의 처음 튼 곡과 같다) -->
			{#if firstsAsked}
				<!-- 카드가 모두 불러왔고 모두 비었으면 한 줄(composerFirstsNone) -->
				{#if composerFirstsNone}
					<p class="kpi-note firsts-note">{composerFirstsNoneText}</p>
				{:else if composerFirstsAllNew}
					<!-- 기록의 첫 학기라 모두 처음이면 한 줄(composerFirstsAllNew) -->
					<p class="kpi-note firsts-note">{composerFirstsAllNew}</p>
				{:else}
					<div class="chart-grid">
						<!-- 지난 학기에 선곡이 없으면(previousEmpty) KPI 칸 아래 줄이 이미 말하므로 '지난 학기 0명'을 쓰지 않는다 -->
						<TableCard
							title="처음 튼 작곡가"
							headingLevel={3}
							subtitle={firstsSubtitle(
								viewLabel,
								firstComposers,
								'작곡가',
								'명',
								previousEmpty ? null : previousFirstComposers
							)}
							table={shownFirstComposers?.items.length
								? firstsTable(shownFirstComposers, '작곡가')
								: null}
							links={firstComposerLinks}
							cellLinks={{ 1: { hrefs: firstComposerDayLinks, title: firstDayTitle } }}
							sortLabel="많이 튼 순"
							bind:sorted={firstsByCount.composers}
							note={firstComposerSpelling}
							noteLink={splitLink(firstComposerSpelling, DEFAULT_KIND)}
							loading={loading.firstComposers}
							error={errors.firstComposers}
							retry={() => retry('firstComposers')}
							{fileTag}
							emptyText={firstComposers?.items.length === 0
								? firstsEmptyText(
										'처음 튼 작곡가',
										'명',
										previousEmpty ? null : previousFirstComposers
									)
								: ''}
						/>
						<TableCard
							title="처음 튼 곡"
							headingLevel={3}
							subtitle={firstsSubtitle(
								viewLabel,
								firstWorks,
								'곡',
								'곡',
								previousEmpty ? null : previousFirstWorks
							)}
							table={shownFirstWorks?.items.length ? firstsTable(shownFirstWorks, '곡') : null}
							links={firstWorkLinks}
							cellLinks={{ 1: { hrefs: firstWorkDayLinks, title: firstDayTitle } }}
							sortLabel="많이 튼 순"
							bind:sorted={firstsByCount.works}
							note={firstWorkSpelling}
							noteLink={splitLink(firstWorkSpelling, 'music')}
							loading={loading.firstWorks}
							error={errors.firstWorks}
							retry={() => retry('firstWorks')}
							{fileTag}
							emptyText={firstWorks?.items.length === 0
								? firstsEmptyText('처음 튼 곡', '곡', previousEmpty ? null : previousFirstWorks)
								: ''}
						/>
					</div>
				{/if}
			{:else}
				<p class="kpi-note firsts-note">기간의 시작을 정하면 그 뒤에 처음 튼 작곡가·곡을 봅니다</p>
			{/if}

			<!-- 처음 튼 연주자·지휘자·오케스트라: 처음 튼 작곡가·곡과 같다(stats/firsts 의 kind=player·conductor·orchestra).
			     표는 받은 순서(처음 튼 날, 이름 순)로 열리고, '많이 튼 순' 단추 대신 머리글(연주자·처음 튼 날·횟수)로
			     정렬한다. 정렬은 URL의 sort 에 남는다(first_players·first_conductors·first_orchestras) -->
			<div class="section-head">
				<h2>처음 튼 연주자·지휘자·오케스트라</h2>
			</div>
			{#if firstsAsked}
				<!-- 카드가 모두 불러왔고 모두 비었으면 한 줄(performerFirstsNone) -->
				{#if performerFirstsNone}
					<p class="kpi-note firsts-note">{performerFirstsNoneText}</p>
				{:else if performerFirstsAllNew}
					<!-- 기록의 첫 학기라 모두 처음이면 한 줄(performerFirstsAllNew) -->
					<p class="kpi-note firsts-note">{performerFirstsAllNew}</p>
				{:else}
					<div class="chart-grid">
						<TableCard
							title="처음 튼 연주자"
							headingLevel={3}
							subtitle={firstsSubtitle(
								viewLabel,
								firstPlayers,
								'연주자',
								'명',
								previousEmpty ? null : previousFirstPlayers
							)}
							table={firstPlayers?.items.length ? firstsTable(firstPlayers, '연주자') : null}
							links={firstPlayerLinks}
							cellLinks={{ 1: { hrefs: firstPlayerDayLinks, title: firstDayTitle } }}
							note={firstPlayerSpelling}
							noteLink={splitLink(firstPlayerSpelling, 'player')}
							loading={loading.firstPlayers}
							error={errors.firstPlayers}
							retry={() => retry('firstPlayers')}
							{fileTag}
							sortable
							bind:tableSort={tableSorts.first_players}
							emptyText={firstPlayers?.items.length === 0
								? firstsEmptyText(
										'처음 튼 연주자',
										'명',
										previousEmpty ? null : previousFirstPlayers
									)
								: ''}
						/>
						<TableCard
							title="처음 튼 지휘자"
							headingLevel={3}
							subtitle={firstsSubtitle(
								viewLabel,
								firstConductors,
								'지휘자',
								'명',
								previousEmpty ? null : previousFirstConductors
							)}
							table={firstConductors?.items.length ? firstsTable(firstConductors, '지휘자') : null}
							links={firstConductorLinks}
							cellLinks={{ 1: { hrefs: firstConductorDayLinks, title: firstDayTitle } }}
							note={firstConductorSpelling}
							noteLink={splitLink(firstConductorSpelling, 'conductor')}
							loading={loading.firstConductors}
							error={errors.firstConductors}
							retry={() => retry('firstConductors')}
							{fileTag}
							sortable
							bind:tableSort={tableSorts.first_conductors}
							emptyText={firstConductors?.items.length === 0
								? firstsEmptyText(
										'처음 튼 지휘자',
										'명',
										previousEmpty ? null : previousFirstConductors
									)
								: ''}
						/>
						<TableCard
							title="처음 튼 오케스트라"
							headingLevel={3}
							subtitle={firstsSubtitle(
								viewLabel,
								firstOrchestras,
								'오케스트라',
								'곳',
								previousEmpty ? null : previousFirstOrchestras
							)}
							table={firstOrchestras?.items.length
								? firstsTable(firstOrchestras, '오케스트라')
								: null}
							links={firstOrchestraLinks}
							cellLinks={{ 1: { hrefs: firstOrchestraDayLinks, title: firstDayTitle } }}
							note={firstOrchestraSpelling}
							noteLink={splitLink(firstOrchestraSpelling, 'orchestra')}
							loading={loading.firstOrchestras}
							error={errors.firstOrchestras}
							retry={() => retry('firstOrchestras')}
							{fileTag}
							sortable
							bind:tableSort={tableSorts.first_orchestras}
							emptyText={firstOrchestras?.items.length === 0
								? firstsEmptyText(
										'처음 튼 오케스트라',
										'곳',
										previousEmpty ? null : previousFirstOrchestras
									)
								: ''}
						/>
					</div>
				{/if}
			{:else}
				<p class="kpi-note firsts-note">
					기간의 시작을 정하면 그 뒤에 처음 튼 연주자·지휘자·오케스트라를 봅니다
				</p>
			{/if}
		{/if}
	{/if}
</div>

<style>
	.stat-page {
		padding: 24px 32px;
		width: 100%;
		box-sizing: border-box;
	}
	/* 화면 낭독기만 읽는 줄(작곡가 정리와 같다) */
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
		white-space: nowrap;
	}
	/* 직접 지정을 열어 한 줄에 다 들어가지 않으면 컨트롤을 다음 줄 오른쪽에 둔다. */
	.page-header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px 16px;
		margin-bottom: 20px;
	}
	.title-group {
		display: flex;
		align-items: baseline;
		gap: 12px;
	}
	h1 {
		font-family: var(--xlarge-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--xlarge-font-size, 32px);
		font-weight: var(--xlarge-font-weight, 500);
		color: var(--gray-gray-950, #1a1a1a);
		margin: 0;
	}
	.period {
		font-family: var(--small-medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--small-medium-font-size, 13px);
		color: var(--gray-gray-600, #7c7c7c);
	}
	/* 인쇄한 머리말의 학기·지기(아래 @media print). 긴 이름은 낱말 사이에서만 줄을 바꾼다 */
	.print-only {
		display: none;
		word-break: keep-all;
	}
	.history-link {
		font-family: var(--small-medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--small-medium-font-size, 13px);
		color: var(--primary-primary-800, #6a5134);
		text-underline-offset: 3px;
	}
	.controls {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		align-items: center;
		gap: 12px 16px;
		margin-left: auto;
	}
	/* PeriodSelect 의 select 와 같은 모양 */
	.era-select {
		font-family: var(--medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--medium-font-size, 16px);
		padding: 6px 10px;
		border: 1px solid var(--control-border);
		border-radius: 6px;
		background: var(--secondary-secondary-50, #fffdfc);
		color: var(--gray-gray-950, #1a1a1a);
	}
	.empty-hint {
		text-align: center;
		padding: 80px 0;
		color: var(--gray-gray-500, #9f9f9f);
		font-family: var(--medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--medium-font-size, 16px);
	}
	.empty-hint .tool-btn {
		margin-left: 12px;
	}
	.kpi-row {
		display: grid;
		grid-template-columns: repeat(10, 1fr);
		gap: 12px;
		margin-bottom: 20px;
	}
	/* 신청곡 칸이 빠진 첫 줄(신청곡만·신청곡 제외). 다양성 줄은 제 칸 수를 따로 정한다 */
	.kpi-row.narrowed {
		grid-template-columns: repeat(9, 1fr);
	}
	.kpi {
		background: var(--secondary-secondary-100, #fef9f3);
		border: 1px solid var(--gray-gray-300, #d4d4d4);
		border-radius: 8px;
		padding: 14px 10px;
		text-align: center;
	}
	.kpi.span2 {
		grid-column: span 2;
	}
	/* 좁은 화면(1024px 의 개인 보기: 총 선곡·타임의 클럽 몫 줄이 제 칸을 넓힌다)과 A4 인쇄에서도 날짜 칸이 잘리지 않게:
	   날짜 칸을 제 열(2fr)에 두어 그 내용의 폭을 지키고, 칸 사이와 칸 안 좌우 여백을 줄인다(인쇄는 아래 @media print
	   의 여백). 1280px 화면과 다양성 줄은 그대로 */
	@media screen and (max-width: 1180px), print {
		.kpi-row:not(.diversity-kpi) {
			grid-template-columns: repeat(8, 1fr) 2fr;
			gap: 8px;
		}
		.kpi-row.narrowed {
			grid-template-columns: repeat(7, 1fr) 2fr;
		}
		.kpi-row:not(.diversity-kpi) .kpi {
			padding: 14px 6px;
		}
		.kpi.span2 {
			grid-column: auto;
		}
		/* 개인 보기(클럽 몫 줄이 칸을 넓힌다)에서는 '지난 학기 345'가 제 줄에도 안 들어가면 '지난 학기' 뒤에서
		   줄을 바꾼다: 한 줄로 두면 줄이 종이·화면 밖으로 나가 날짜 칸이 잘린다. 들어가면 지금처럼 · 뒤에서만
		   바꾼다(inline-block). '지난 학기'는 줄 바꿈 없는 빈칸으로 이어져 있다. 전체 보기는 한 줄로 들어간다 */
		.kpi-row.individual .kpi-change:not(.kpi-share) span:last-child {
			display: inline-block;
			white-space: normal;
			word-break: keep-all;
		}
	}
	.kpi-value {
		font-family: var(--large-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--large-font-size, 24px);
		font-weight: 700;
		color: var(--primary-primary-800, #6a5134);
	}
	.kpi-value.small {
		font-size: var(--medium-font-size, 16px);
	}
	/* 머리말의 '선곡 기록' 링크처럼 밑줄은 가리키거나 키보드로 고를 때만 */
	.kpi-link {
		color: inherit;
		text-decoration: none;
		text-underline-offset: 3px;
	}
	.kpi-link:hover,
	.kpi-link:focus-visible {
		text-decoration: underline;
	}
	/* 카드의 표를 여는 숫자(단추)도 옆 링크와 같은 모양 */
	.kpi-open {
		font: inherit;
		color: inherit;
		background: none;
		border: 0;
		padding: 0;
		cursor: pointer;
	}
	.kpi-value .date {
		white-space: nowrap;
	}
	/* 이름도 날짜처럼 '~' 뒤에서만 줄을 바꾼다(개인 보기 1024px, 인쇄에서 '날'만 따로 내려가지 않게) */
	.kpi-label .phrase {
		white-space: nowrap;
	}
	/* 좁은 칸(개인 보기, 1024px)에서도 '오케스트라'가 글자 사이에서 줄을 바꾸지 않게 */
	.kpi-label {
		margin-top: 4px;
		font-family: var(--small-medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--small-medium-font-size, 13px);
		color: var(--gray-gray-600, #7c7c7c);
		word-break: keep-all;
	}
	.kpi-change {
		margin-top: 2px;
		font-family: var(--small-medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: 12px;
		color: var(--gray-gray-600, #7c7c7c);
	}
	.kpi-change span {
		white-space: nowrap;
	}
	/* 좁은 칸에서도 '342곡' 같은 낱말 안에서는 줄을 바꾸지 않는다 */
	.kpi-share {
		word-break: keep-all;
	}
	.kpi-error,
	.kpi-note {
		margin: -8px 0 16px;
		text-align: center;
		font-family: var(--small-medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--small-medium-font-size, 13px);
		color: var(--danger-fg, #9f2436);
	}
	.kpi-note {
		color: var(--gray-gray-600, #7c7c7c);
	}
	/* 처음 튼 섹션 제목 아래 한 줄: 제목과 카드 사이(12px)만큼 띄운다(KPI 칸 아래 줄의 -8px 대신) */
	.firsts-note {
		margin-top: 0;
	}
	/* 카드(ChartCard)의 단추와 같은 모양 */
	.tool-btn {
		margin-left: 8px;
		font-family: var(--small-medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--small-medium-font-size, 13px);
		color: var(--primary-primary-800, #6a5134);
		background: var(--secondary-secondary-100, #fef9f3);
		border: 1px solid var(--primary-primary-600, #c8ad8f);
		border-radius: 4px;
		padding: 3px 8px;
		cursor: pointer;
	}
	.tool-btn:hover {
		background: var(--secondary-secondary-200, #fdf1e4);
	}
	/* 카드의 '표로 보기'가 눌린 모양과 같다 */
	.tool-btn.active {
		background: var(--action-bg);
		color: var(--action-fg);
	}
	/* 고대비(강제 색) 모드는 배경색을 지워 눌린 단추가 안 보이므로 테마의 강조색으로 칠한다. 글자 뒤 바탕판이
	   강조 글자색을 가리지 않게 강제 색을 끄고, 테두리와 포커스 링은 테마의 색으로 둔다 */
	@media (forced-colors: active) {
		.tool-btn.active {
			forced-color-adjust: none;
			background: Highlight;
			color: HighlightText;
			border-color: ButtonText;
			outline-color: Highlight;
		}
	}
	.view-row {
		display: flex;
		justify-content: flex-end;
		align-items: center;
		gap: 8px;
		margin: -8px 0 8px;
	}
	/* '모두 다시 시도' 줄: 왼쪽에, KPI 칸 아래 실패 줄(.kpi-error)과 같은 색·글꼴로 */
	.retry-all {
		margin: 0 auto 0 0;
		font-family: var(--small-medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--small-medium-font-size, 13px);
		color: var(--danger-fg, #9f2436);
	}
	.drill-hint {
		margin: 8px 0 0;
		text-align: center;
		font-family: var(--small-medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--small-medium-font-size, 13px);
		color: var(--gray-gray-600, #7c7c7c);
	}
	.chart-grid {
		display: grid;
		/* 캔버스 폭이 칸의 최소 폭이 되지 않게: 창을 줄이면 카드도 줄어든다 */
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 16px;
	}
	/* 좁은 창(1280px 미만): 요일·타임별 선곡은 한 줄에 하나. 한 학기를 보면 타임별 표가 시각까지 8칸이라
	   반쪽 카드에 다 들어가지 않는다(1024px 에서 표 505px, 칸 410px) */
	@media screen and (max-width: 1279px) {
		.schedule-grid {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	.section-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin: 28px 0 12px;
	}
	.section-head h2 {
		font-family: var(--large-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--large-font-size, 24px);
		font-weight: 600;
		color: var(--gray-gray-950, #1a1a1a);
		margin: 0;
	}
	.bucket-toggle {
		display: flex;
		gap: 4px;
	}
	.bucket-toggle button {
		font-family: var(--small-medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--small-medium-font-size, 13px);
		color: var(--primary-primary-800, #6a5134);
		background: var(--secondary-secondary-100, #fef9f3);
		border: 1px solid var(--primary-primary-600, #c8ad8f);
		border-radius: 4px;
		padding: 4px 12px;
		cursor: pointer;
	}
	.bucket-toggle button.active {
		background: var(--action-bg);
		color: var(--action-fg);
	}
	/* 고대비(강제 색) 모드는 배경색을 지워 눌린 단추가 안 보이므로 테마의 강조색으로 칠한다. 글자 뒤 바탕판이
	   강조 글자색을 가리지 않게 강제 색을 끄고, 테두리와 포커스 링은 테마의 색으로 둔다 */
	@media (forced-colors: active) {
		.bucket-toggle button.active {
			forced-color-adjust: none;
			background: Highlight;
			color: HighlightText;
			border-color: ButtonText;
			outline-color: Highlight;
		}
	}
	.diversity-kpi {
		grid-template-columns: repeat(2, 1fr);
	}

	@page {
		size: A4;
		margin: 12mm;
	}
	@media print {
		/* 학기 결산과 같다: 사이드바·레이아웃의 규칙은 컴포넌트 범위라 !important 로 이겨 A4 폭에 제 크기로 싣는다 */
		:global(.side-bar) {
			display: none !important;
		}
		:global(html),
		:global(body),
		:global(.screen),
		:global(.app) {
			min-width: 0 !important;
		}
		/* 오른쪽 1px: 카드의 오른쪽 테두리가 종이 끝에 잘리지 않게 */
		.stat-page {
			padding: 0 1px 0 0;
		}
		/* 종이에는 고르는 것·누르는 것을 싣지 않는다: 기간·범위·지기 고르기, 머리말 링크, 모든 차트 표로 보기,
		   주별/월별, 막대를 누르라는 안내, 카드·패널의 단추(표로 보기, PNG·CSV 저장, 닫기, 다시 시도)와 패널의 링크.
		   표의 이름 단추(.row-btn)는 이름이므로 남는다 */
		.controls,
		.view-row,
		.bucket-toggle,
		.drill-hint,
		.stat-page :global(.tool-btn),
		.stat-page :global(.history-link) {
			display: none !important;
		}
		.print-only {
			display: inline !important;
		}
		/* 학기 결산과 같은 작은 칸: A4 폭의 열 칸에서 '오케스트라'가 글자 사이에서 줄을 바꾸지 않게 */
		.kpi-row {
			gap: 6px;
		}
		.kpi {
			padding: 10px 4px;
		}
		/* 첫 줄은 조금 더 작게: 개인 보기(클럽 몫 줄)에서도 날짜 칸이 제 폭을 갖게 */
		.kpi-row:not(.diversity-kpi) {
			gap: 4px;
		}
		.kpi-row:not(.diversity-kpi) .kpi {
			padding: 10px 3px;
		}
		.kpi-row:not(.diversity-kpi) .kpi-change {
			font-size: 11px;
		}
		.kpi-value {
			font-size: 20px;
		}
		.kpi-label {
			font-size: 12px;
			word-break: keep-all;
		}
		/* 카드는 한 줄에 하나, 쪽 사이에서 자르지 않는다(표가 든 카드는 길면 다음 쪽으로 이어진다) */
		.chart-grid {
			grid-template-columns: minmax(0, 1fr);
		}
		.stat-page :global(.card),
		.stat-page :global(.drill-panel) {
			box-shadow: none !important;
		}
		.stat-page :global(.card) {
			break-inside: avoid;
		}
		.stat-page :global(.card:has(.table-view)) {
			break-inside: auto;
		}
		/* 섹션 제목은 그 아래 첫 카드와 같은 쪽에(학기 결산의 카드 제목, #328 의 표 제목과 같다) */
		.section-head {
			break-after: avoid;
		}
		/* 표로 보기는 340px 상자 안에서 스크롤하지 않고 모든 행을 싣는다. 쪽을 넘는 표가 카드 밖으로 넘치지 않도록
		   카드와 표 상자는 flex 를 풀고, 머리줄은 붙이지 않는다(새 쪽마다 브라우저가 머리줄을 다시 싣는다) */
		.stat-page :global(.card:has(.table-view)),
		.stat-page :global(.table-view) {
			display: block !important;
			height: auto !important;
		}
		.stat-page :global(.chart-area:has(.table-view)),
		.stat-page :global(.table-area:has(.table-view)) {
			min-height: 0 !important;
		}
		.stat-page :global(.table-scroll) {
			overflow: visible !important;
		}
		.stat-page :global(.table-scroll thead th) {
			position: static !important;
		}
		/* 펼친 곡 목록의 제목은 위의 단추 줄만큼 비워 두지만, 종이에는 단추가 없으므로 비우지 않는다 */
		.stat-page :global(.drill-panel .table-title),
		.stat-page :global(.drill-panel .panel-title) {
			padding: 0 !important;
		}
		/* 인쇄는 차트를 다시 그리지 않으므로, 넓은 창에서 그린 캔버스가 카드보다 넓으면 비율을 지켜 줄인다 */
		.stat-page :global(.echart > div),
		.stat-page :global(.echart canvas) {
			max-width: 100% !important;
		}
		.stat-page :global(.echart canvas) {
			height: auto !important;
		}
	}
</style>
