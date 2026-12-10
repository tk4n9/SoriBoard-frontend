<script>
	import { getContext, onDestroy, onMount, tick } from 'svelte';
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';
	import EChart from '$lib/components/stat/EChart.svelte';
	import ReportTable from '$lib/components/stat/ReportTable.svelte';
	import ScopeToggle from '$lib/components/stat/ScopeToggle.svelte';
	import MemberSelect from '$lib/components/stat/MemberSelect.svelte';
	import { eraPieOption } from '$lib/chartOptions.js';
	import { chartTheme } from '$lib/themeStore.js';
	import {
		formatCount,
		groupEvenness,
		unknownEraNote,
		eraOnlyText,
		weekdayOnlyText,
		oneGenreText,
		oneEraText,
		oneKnownEraText,
		topOf,
		PERFORMER_EMPTY
	} from '$lib/statTable.js';
	import {
		readStatQuery,
		statQueryHref,
		readStatEra,
		writeStatEra,
		readStatRequested,
		writeStatRequested,
		readStatWeekday,
		writeStatWeekday,
		readStatSlot,
		writeStatSlot,
		REQUESTED_LABEL,
		tableViewHref,
		readFirstsByCount,
		writeFirstsByCount,
		firstsByCountHref,
		cardHref
	} from '$lib/statQuery.js';
	import {
		sortSemesters,
		semesterLabel,
		currentSemesterRange,
		periodRangeText,
		CUSTOM
	} from '$lib/statPeriod.js';
	import { composerHref, composerMemberParams } from '$lib/composerStats.js';
	import {
		historyHref,
		workHistoryHref,
		targetHistoryHref,
		bucketHistoryLinks,
		weekdayText,
		slotText
	} from '$lib/playHistory.js';
	import { DRILL_CARDS, WORKS_LIMIT } from '$lib/statDrill.js';
	import {
		failedCardNames,
		loadStatusText,
		withPreviousFailure,
		withFailedLines
	} from '$lib/statCards.js';
	import { schedulePair, scheduleHistoryLinks } from '$lib/statSchedule.js';
	import {
		slotHours,
		slotTipName,
		withSlotHours,
		slotHoursTable,
		slotChoices,
		withoutPreviousSlots,
		previousSlotsNote
	} from '$lib/slotHours.js';
	import { pageTitle } from '$lib/statTitle.js';
	import { clubShareText, previousShareText } from '$lib/statShare.js';
	import { downloadCsvTable, tableCsv } from '$lib/csvTable.js';
	import { downloadName, memberFileText } from '$lib/statFileName.js';
	import { todayStamp } from '$lib/csv.js';
	import { byCount, firstDayHref } from '$lib/statFirsts.js';
	import { ANSWERS_KEY, createAnswerCache, keptJson } from '$lib/answerCache.js';
	import {
		splitSpellings,
		splitSpellingNote,
		spellingKindOf,
		duplicatesSearch,
		catalogViewHref,
		MUSIC_SPLIT_LEAD,
		firstSpellingSplits,
		firstSpellingNote,
		FIRST_SPELLING_LEAD,
		FIRST_MUSIC_LEAD
	} from '$lib/catalogSpelling.js';
	import {
		reportHref,
		pickSemester,
		previousSemester,
		mixTable,
		mixSubtitle,
		rankChangeTable,
		previousRankHrefs,
		rankedWithin,
		tieNote,
		moreRowsText,
		firstIdSet,
		loadWithPrevious,
		firstsTable,
		reportRangeText,
		reportRange,
		ongoingText,
		previousSpan,
		previousPeriodParams,
		upcomingText,
		semesterOptionLabel,
		semesterUpcoming,
		reportEmptyText,
		emptyViewChangeText,
		comparesWithPrevious,
		noPreviousPlaysText,
		evennessChangeText,
		eraPair,
		genrePair,
		monthlyTable,
		fillMonths
	} from '$lib/semesterReport.js';
	import {
		catalogEraHref,
		ERAS,
		eraCatalogLinks,
		eraLabel,
		UNKNOWN_ERA
	} from '$lib/composerCatalog.js';
	import {
		tasteComposers,
		tasteTable,
		tasteCsv,
		tasteNote,
		tastePrevious,
		TASTE_EMPTY,
		TASTE_MIN_PLAYS,
		TASTE_MIN_RATIO
	} from '$lib/statTaste.js';

	// 시대 미상 경고의 '작곡가 정리' 링크: 시대 미상 작곡가만 골라 연다.
	const unknownEraHref = catalogEraHref('/stat/composers', UNKNOWN_ERA);

	// 한 학기의 결산(클럽 전체, 또는 개인이면 한 지기). 학기는 URL(semester_id)에 두고, 없으면 가장 최근의
	// 시작한 학기다. 카드는 따로 불러오고, 실패하면 그 카드에만 오류를 띄운다.
	const initialId = $page.url.searchParams.get('semester_id');
	// 범위·지기·견습 포함은 통계와 같은 키(scope, user_id, include_mentees, statQuery.js)로 URL에 둔다.
	// 개인에서 지기를 고르지 않았으면 카드 대신 안내 문구를 두고 아무것도 부르지 않는다.
	const initialView = readStatQuery($page.url.searchParams);
	let scope = initialView.scope;
	let userId = initialView.userId;
	let includeMentees = initialView.includeMentees;
	// 신청곡만('true')·신청곡 제외('false')로 좁힌 결산(통계와 같은 키 requested). 이 학기·지난 학기의 모든 카드,
	// 클럽 몫·견습 포함 요약·취향의 클럽 작곡가가 그것만 센다(cachedJson 이 붙인다). '' 이면 신청곡 포함.
	let requested = readStatRequested($page.url.searchParams);
	// 시대 하나로 좁힌 결산(통계와 같은 키 era: 바로크, 시대 미상은 미상). 신청곡 필터처럼 모든 카드가 그 시대만 센다
	// (cachedJson 이 붙인다). '' 이면 모든 시대, ERAS 밖의 값도 모든 시대로 읽는다.
	let era = readStatEra($page.url.searchParams);
	// 요일 하나로 좁힌 결산(통계와 같은 키 weekday: 5 는 토요일, 0 = 월 … 6 = 일). 시대처럼 모든 카드가 그 요일만 센다
	// (cachedJson 이 붙인다). '' 이면 모든 요일, 한 자리 0–6 밖의 값도 모든 요일로 읽는다.
	let weekday = readStatWeekday($page.url.searchParams);
	const WEEKDAY_IDS = ['0', '1', '2', '3', '4', '5', '6']; // 요일 select 의 차례(월 … 일)
	// 타임 하나로 좁힌 결산(통계와 같은 키 slot: 3 은 3타임). 요일처럼 모든 카드가 그 타임만 센다(cachedJson 이
	// 붙인다). 지난 학기도 같은 번호의 타임으로 센다(타임별 선곡 표처럼, 그 학기의 시각은 다를 수 있다).
	// '' 이면 모든 타임, 1–24 의 정수 밖의 값도 모든 타임으로 읽는다.
	let slot = readStatSlot($page.url.searchParams);
	// 고른 지기의 이름(MemberSelect 가 채운다. 목록을 받기 전에는 '').
	let userName = '';
	// 카드의 요청과 링크가 거르는 지기: 개인이면 그 지기(와 견습 포함), 전체면 없음(userId null).
	// $: member 도 이것으로 만든다(요청은 바꾼 그 자리에서 부르므로 $: 를 기다리지 않고 이것을 부른다).
	const memberOf = (scope, userId, includeMentees) =>
		scope === 'individual' && userId
			? { userId, includeMentees }
			: { userId: null, includeMentees: false };

	/** @type {{ id: number, year: number, semester_num: number }[]} */
	let semesters = [];
	let semestersLoaded = false;
	let semestersError = '';
	/** @type {{ id: number, year: number, semester_num: number } | null} */
	let semester = null;
	/** @type {{ id: number, year: number, semester_num: number } | null} */
	let previous = null;
	// 이 학기가 진행 중이면 지난 학기는 첫날부터 같은 날수만큼만 센다(통계와 같다, previousSpan): 그 기간.
	// 끝난 학기면 null 이고 지난 학기 전체와 견준다. previous 와 함께 choose 에서 정한다.
	/** @type {{ start: string, end: string } | null} */
	let span = null;

	// 방금(answers 의 ttl, 2분 안에) 받은 같은 주소의 응답이 있으면 묻지 않고 그것을 돌려준다(통계와 같다,
	// answerCache.js). 이 학기·지난 학기·클럽·견습 포함 요약이 모두 이것으로 부르므로, 2026-1 의 지난 학기 쪽이
	// 2025-2 의 이 학기 쪽을, 전체의 요약이 개인의 클럽 줄을 그린다. 실패·취소된 요청은 넣지 않으므로
	// '다시 시도'는 늘 서버에 묻는다. 통계의 레이아웃이 건네는 기억이라(stat/+layout.svelte) 통계에 갔다가
	// 돌아와도 남아 있다.
	// 시대·신청곡·요일·타임 필터는 여기서 붙인다: 이 페이지의 모든 stats/ 요청이 이것을 거치므로 빠지는 요청이 없다.
	// 열쇠가 주소이므로 거른 응답과 거르지 않은 응답은 섞이지 않는다. filters 를 주면 페이지의 필터 대신 그것을 붙인다
	// (빈 결산의 '모든 시대'·'신청곡 포함' 수, 아래 loadWideSummary). 기본값은 부를 때마다 지금의
	// era·requested·weekday·slot 이다.
	const answers = getContext(ANSWERS_KEY) ?? createAnswerCache();
	const cachedJson = async (
		endpoint,
		params,
		signal,
		filters = { era, requested, weekday, slot }
	) => {
		writeStatEra(params, filters.era);
		writeStatRequested(params, filters.requested);
		writeStatWeekday(params, filters.weekday);
		writeStatSlot(params, filters.slot);
		const url = `/api/stats/${endpoint}?${params}`;
		const kept = answers.get(url);
		if (kept !== undefined) return kept;
		const res = await fetch(url, { signal });
		if (!res.ok) throw new Error(`${endpoint} ${res.status}`);
		const json = await res.json();
		answers.set(url, json);
		return json;
	};
	// 지기 파라미터는 여기서 붙인다: 이 학기·지난 학기·다시 시도가 모두 같은 지기를 부른다.
	// period 는 기간: 이 학기는 { semester_id }, 지난 학기는 previousPeriodParams(같은 기간이면 start·end).
	// signal 은 그 요청이 속한 보기의 것이다(abort): 보기가 바뀌면 끊긴다.
	const thisPeriod = () => ({ semester_id: String(semester.id) });
	const getJson = (endpoint, period, extra = {}, signal) =>
		cachedJson(
			endpoint,
			new URLSearchParams({
				...period,
				...composerMemberParams(memberOf(scope, userId, includeMentees)),
				...extra
			}),
			signal
		);
	// 개인에서 지기를 고르면 총 선곡·타임·신청곡 칸 아래에 같은 학기 클럽 전체에서의 몫을 쓴다(통계와 같다,
	// '클럽 342곡 중 12.3%'). 클럽의 요약은 지기 파라미터 없이 부르고, 실패하면 몫의 줄 대신 KPI 칸 아래에
	// 그렇다는 줄과 '다시 시도'를 둔다(clubFailed, 통계와 같은 말). 요약도 실패했으면 그 '다시 시도'가 함께 다시 부른다.
	// 지난 학기가 있으면 그 학기 클럽의 요약도 따로 불러 같은 줄 끝 괄호에 지난 학기의 몫을 쓴다
	// ('(지난 학기 9.8%)', 통계와 같다). 둘은 따로 불러 하나가 실패해도 다른 하나는 쓴다. 지난 학기 쪽이 실패하면
	// KPI 칸 아래 지난 학기 줄(previousFailed 의 'clubSummary')에 들어 그 줄의 '다시 시도'가 다시 부른다.
	let clubSummary = null;
	let previousClubSummary = null;
	let clubFailed = false;
	let previousClubFailed = false;
	const CLUB_SHARE_FAILED = '클럽 전체 수치를 불러오지 못해 클럽 몫을 쓰지 못했습니다.';
	const askClub = (gen, period, apply, fail) =>
		cachedJson('summary', new URLSearchParams(period), abort.signal)
			.then((result) => {
				if (gen === generation) apply(result);
			})
			.catch((e) => {
				if (gen !== generation) return;
				console.error('학기 결산 로딩 실패 (클럽 요약)', e);
				fail();
			});
	function loadClubSummary(gen) {
		clubFailed = false;
		askClub(
			gen,
			thisPeriod(),
			(result) => (clubSummary = result),
			() => (clubFailed = true)
		);
	}
	function loadPreviousClubSummary(gen) {
		previousClubFailed = false;
		askClub(
			gen,
			previousPeriodParams(span, previous),
			(result) => (previousClubSummary = result),
			() => (previousClubFailed = true)
		);
	}
	// 개인에서 견습 포함을 끄고 본 지기의 결산이 비면(요약의 총 선곡 0, 시작한 학기), 같은 지기를 견습 포함으로
	// 한 번 더 센다: 견습으로만 들어간 학기면 빈 결산의 말에 '· 견습으로 177곡'과 '견습 포함해 보기'를 단다
	// (reportEmptyText). 실패하면 수만 없다(오류 줄은 없다, 클럽의 요약과 같다).
	let menteeSummary = null;
	function loadMenteeSummary(gen) {
		const params = new URLSearchParams({
			semester_id: String(semester.id),
			...composerMemberParams({ userId, includeMentees: true })
		});
		cachedJson('summary', params, abort.signal)
			.then((result) => {
				if (gen === generation) menteeSummary = result;
			})
			.catch((e) => {
				if (gen !== generation) return;
				console.error('학기 결산 로딩 실패 (견습 포함 요약)', e);
			});
	}
	// 시대나 신청곡 필터로 좁힌 결산이 비면(요약의 총 선곡 0, 시작한 학기), 그 필터만 뺀 같은 결산(같은 학기·범위·
	// 지기·견습, 다른 필터는 그대로)의 요약을 한 번 더 부른다: 빈 결산의 말에 '· 모든 시대 41곡'·'· 신청곡 포함 7곡'을
	// 넣고, 0 이면 그 단추를 숨긴다(reportEmptyText). 주소가 그 단추가 열 결산의 요약과 같으므로 단추를 누르면
	// 기억한 응답(answers)으로 그린다. 실패하면 수만 없다(오류 줄은 없다, 견습 포함 요약과 같다).
	let eraWideSummary = null;
	let requestedWideSummary = null;
	function loadWideSummary(gen, filters, apply, what) {
		const params = new URLSearchParams({
			...thisPeriod(),
			...composerMemberParams(memberOf(scope, userId, includeMentees))
		});
		cachedJson('summary', params, abort.signal, filters)
			.then((result) => {
				if (gen === generation) apply(result);
			})
			.catch((e) => {
				if (gen !== generation) return;
				console.error(`학기 결산 로딩 실패 (${what} 요약)`, e);
			});
	}
	// 취향(개인만, 통계와 같다): 지기를 뺀 같은 학기 클럽 전체의 작곡가 모두(limit=all, 지기 파라미터 없이, askClub 처럼).
	// 지기의 작곡가(많이 튼 작곡가의 응답, 상위 100)를 받은 뒤에, 그중 TASTE_MIN_PLAYS 번 이상 튼 작곡가가
	// 있을 때만 부른다: 없으면 클럽과 견줄 행이 없어 카드는 묻지 않고 TASTE_EMPTY 를 쓴다(빈 학기도 그렇다).
	let clubComposers = null;
	let clubComposersError = '';
	const tasteCandidates = (mine) => !!mine?.items.some((item) => item.count >= TASTE_MIN_PLAYS);
	function loadClubComposers(gen) {
		clubComposersError = '';
		const params = new URLSearchParams({ semester_id: String(semester.id), ...allRows });
		cachedJson('composers', params, abort.signal)
			.then((result) => {
				if (gen === generation) clubComposers = result;
			})
			.catch((e) => {
				if (gen !== generation) return;
				console.error('학기 결산 로딩 실패 (클럽 작곡가)', e);
				clubComposersError = '불러오지 못했습니다';
			});
	}
	// 취향의 지난 학기 배율(통계와 같다): 지기를 뺀 지난 학기 클럽 전체의 작곡가 모두(limit=all). 지기의 것은 많이 튼
	// 작곡가의 지난 학기 쪽(data.composers.previous, 같은 학기·같은 limit)이다. 이 학기의 클럽을 부를 때 함께
	// 부르고(지난 학기가 있을 때만), 실패하면 KPI 칸 아래 지난 학기 줄(previousFailed)에 들어 그 줄의 '다시 시도'가
	// 다시 부른다. 받기 전·실패한 동안 취향 표는 지난 학기 열 없이 그대로다(tastePrevious 가 null).
	let previousClubComposers = null;
	let previousClubComposersFailed = false;
	function loadPreviousClubComposers(gen) {
		previousClubComposersFailed = false;
		const params = new URLSearchParams({ ...previousPeriodParams(span, previous), ...allRows });
		cachedJson('composers', params, abort.signal)
			.then((result) => {
				if (gen === generation) previousClubComposers = result;
			})
			.catch((e) => {
				if (gen !== generation) return;
				console.error('학기 결산 지난 학기 로딩 실패 (클럽 작곡가)', e);
				previousClubComposersFailed = true;
			});
	}
	const CLUB_UNITS = { total_plays: '곡', sessions: '타임', requested: '곡' };
	// 요약·상위 10·시대·장르·요일·타임·처음 튼 목록은 지난 학기와 견준다(지난 학기가 없으면 previous 는 null).
	// 지난 학기는 previousExtra 로 부른다(상위 10 은 지난 학기의 목록 모두, 아래 compared).
	// 지난 학기만 실패하면 이 학기만으로 그리고, KPI 칸 아래 줄(previousFailed)이 그렇다고 알린다.
	// 그 줄의 '다시 시도'(retryPrevious)는 실패한 카드의 지난 학기 쪽만 다시 부른다.
	// 보기가 바뀌어 끊긴 지난 학기 요청(signal.aborted)은 실패로 적지 않는다(그 짝은 loadCard 가 버린다).
	// 지난 학기의 기간(span)은 before 와 함께 잡아 둔다: 한 짝이 두 기간을 섞지 않는다.
	const withPrevious = async (signal, endpoint, extra = {}, previousExtra = extra) => {
		const before = previous;
		const beforeSpan = span;
		const pair = await loadWithPrevious(
			() => getJson(endpoint, thisPeriod(), extra, signal),
			before &&
				(() => getJson(endpoint, previousPeriodParams(beforeSpan, before), previousExtra, signal))
		);
		if (pair.previousError && !signal.aborted) {
			console.error(`학기 결산 지난 학기 로딩 실패 (${endpoint})`, pair.previousError);
		}
		return pair;
	};
	// 지난 학기와 견주는 카드의 요청: [엔드포인트, 덧붙일 인자, 지난 학기에 덧붙일 인자(없으면 같은 것)].
	// 상위 10 은 이 학기의 상위 100(WORKS_LIMIT, 통계와 같은 길이)과 지난 학기의 목록 모두(limit=all, 통계와 같다)를
	// 부른다. 표는 이 학기의 앞 10 행만 싣고, 그 뒤에 10 번째와 같은 횟수가 있으면 표 아래에 적는다(tieNote).
	// 지난 학기 칸은 그래서 참 순위를 적는다(rankChangeTable): 동점은 같은 순위('61위'), 목록에 없으면 '없음'.
	// 시대·장르별 분포는 따로 부르지 않고 다양성 응답의 summary.era·genre 로 그린다(통계처럼).
	const TOP = 10;
	const top100 = { limit: String(WORKS_LIMIT) };
	const allRows = { limit: 'all' };
	/** @type {Record<string, [string, Record<string, string>?, Record<string, string>?]>} */
	const compared = {
		summary: ['summary'],
		composers: ['composers', top100, allRows],
		soloists: ['soloists', top100, allRows],
		works: ['works', top100, allRows],
		conductors: ['conductors', top100, allRows],
		orchestras: ['orchestras', top100, allRows],
		// 선곡 다양성·시대·장르별 분포는 summary 를, 월별 선곡은 달마다 센 timeline 을 쓴다.
		diversity: ['diversity', { bucket: 'month' }],
		// 요일별·타임별 선곡(stats/weekdays·slots): 시대·장르처럼 지난 학기와 견준 표.
		weekdays: ['weekdays'],
		slots: ['slots'],
		firstComposers: ['firsts', { kind: 'composer' }],
		firstWorks: ['firsts', { kind: 'work' }],
		// 처음 튼 연주자·지휘자·오케스트라: 제 카드와 독주자·지휘자·오케스트라 상위 10 의 '첫 선곡'이 쓴다.
		firstPlayers: ['firsts', { kind: 'player' }],
		firstConductors: ['firsts', { kind: 'conductor' }],
		firstOrchestras: ['firsts', { kind: 'orchestra' }]
	};
	const cardRequests = Object.fromEntries(
		Object.keys(compared).map((key) => [key, (signal) => withPrevious(signal, ...compared[key])])
	);
	const CARD_KEYS = Object.keys(cardRequests);

	/** @type {Record<string, any>} */
	let data = {};
	/** @type {Record<string, boolean>} */
	let loading = Object.fromEntries(CARD_KEYS.map((key) => [key, true]));
	/** @type {Record<string, string>} */
	let errors = {};
	$: eras = eraPair(data.diversity);
	$: genres = genrePair(data.diversity);
	// 백엔드는 선곡이 있는 요일·타임만 준다: 이 학기와 지난 학기를 따로 0 으로 채운다(통계의 카드와 같은 칸).
	$: weekdays = schedulePair(data.weekdays, 'weekday');
	// 타임별 선곡은 이 학기의 마지막 타임(total_time)까지 이 학기 쪽만 0 으로 채우고, 표의 시각 열이 이 학기의
	// 각 타임의 시각을 적는다(slotHours.js, 통계와 같다). 시각을 읽을 수 없는 학기는 그대로다.
	$: slotHourList = slotHours(semester);
	$: slotPair = schedulePair(data.slots, 'slot');
	$: slots = slotPair && { ...slotPair, current: withSlotHours(slotPair.current, slotHourList) };
	// 처음 튼 작곡가·곡: 이 학기의 목록과, 부제에 개수만 쓰는 지난 학기의 목록.
	$: firstComposers = data.firstComposers?.current;
	$: firstWorks = data.firstWorks?.current;
	$: previousFirstComposers = data.firstComposers?.previous;
	$: previousFirstWorks = data.firstWorks?.previous;
	// 처음 튼 연주자·지휘자·오케스트라도 같다(stats/firsts 의 kind=player·conductor·orchestra).
	$: firstPlayers = data.firstPlayers?.current;
	$: firstConductors = data.firstConductors?.current;
	$: firstOrchestras = data.firstOrchestras?.current;
	$: previousFirstPlayers = data.firstPlayers?.previous;
	$: previousFirstConductors = data.firstConductors?.previous;
	$: previousFirstOrchestras = data.firstOrchestras?.previous;
	// 상위 10 은 이 학기의 목록 앞 10 행을 그리고, 지난 학기의 목록 모두와 견준 칸을 붙인다(rankChangeTable 의
	// limit 은 Infinity: 목록에 없는 행은 '100위 밖'이 아니라 '없음'이다). 표와 이름 링크는 같은 10 행이다.
	// 작곡가·곡·독주자·지휘자·오케스트라는 처음 튼 목록이 오면 이 학기에 처음 튼 행을 '첫 선곡'으로 적는다.
	$: composers = topOf(data.composers?.current, TOP);
	$: soloists = topOf(data.soloists?.current, TOP);
	$: works = topOf(data.works?.current, TOP);
	$: conductors = topOf(data.conductors?.current, TOP);
	$: orchestras = topOf(data.orchestras?.current, TOP);
	// 취향: 지기의 작곡가 상위 100 전체(composers 는 앞 10 행뿐)를 클럽의 것과 견준다(통계와 같은 행).
	// 클럽과 견줄 작곡가가 없으면 클럽을 부르지 않으므로 빈 클럽과 견준다(행 없이 TASTE_EMPTY).
	const NO_CLUB = { total_plays: 0, items: [] };
	$: tasteMine = data.composers?.current;
	$: tasteLoading =
		!!loading.composers || (tasteCandidates(tasteMine) && !clubComposers && !clubComposersError);
	$: tasteError = errors.composers || clubComposersError;
	$: taste =
		tasteMine && !tasteLoading && !tasteError
			? tasteComposers(tasteMine, clubComposers ?? NO_CLUB)
			: null;
	// 10 행이 동점을 잘랐을 때 표 아래의 말과 링크: 통계의 그 학기를 모든 차트 표로 보기로(표가 응답 전체를 싣는다).
	// total 은 이 보기의 요약(summary)이 센 목록 전체의 수('곡 212'): 1회 동점이 목록 끝(WORKS_LIMIT)까지
	// 이어지면 '… 90곡 이상' 대신 '… 202곡'. 요약이 없거나 그 수가 없으면(players 없는 백엔드) 그대로.
	const cutNote = (envelope, noun, unit, total) =>
		tieNote(envelope, TOP, WORKS_LIMIT, noun, unit, total);
	// 동점이 없어도 목록이 10 행보다 길면 표 아래에 같은 링크를 둔다: '통계에서 모두 보기 (작곡가 30명)'.
	// 목록이 WORKS_LIMIT 행까지 찼으면 요약의 수로 '(곡 212곡)', 그 수가 없으면 '(곡 100곡 이상)'.
	const restNote = (envelope, noun, unit, total) =>
		moreRowsText(envelope, TOP, WORKS_LIMIT, noun, unit, total);
	$: fullListHref = semester
		? statViewHref(
				firstsByCountHref(tableViewHref(`/stat?semester_id=${semester.id}`, true), statFirsts),
				view,
				era,
				requested,
				weekday,
				slot
			)
		: '';
	// 상위 10 표의 지난 학기 칸('23위')은 지난 학기(previous, 그 칸을 셈한 기간)의 같은 목록을 연다.
	// 진행 중인 학기면 그 칸을 센 같은 기간(span)을 직접 지정으로 연다(통계의 지난 학기 칸과 같다).
	$: previousListHref = previous
		? statViewHref(
				firstsByCountHref(
					tableViewHref(
						span ? `/stat?start=${span.start}&end=${span.end}` : `/stat?semester_id=${previous.id}`,
						true
					),
					statFirsts
				),
				view,
				era,
				requested,
				weekday,
				slot
			)
		: '';
	// KPI 칸은 이 학기의 요약, 그 아래 줄은 지난 학기의 요약과 견준다(없거나 실패하면 줄을 뺀다).
	$: summary = data.summary?.current;
	$: previousSummary = data.summary?.previous;
	// 개인(지기를 골랐을 때)의 KPI 칸 아래 몫의 줄. 두 요약 중 하나라도 없으면(불러오는 중·실패) ''.
	// previous 는 괄호 안의 지난 학기 몫: 지난 학기가 없거나, 불러오는 중·실패했거나, 그 학기에 클럽이 튼
	// 것이 없으면 ''이고 괄호를 쓰지 않는다.
	$: clubShares =
		scope === 'individual' && userId && !individualEmpty
			? Object.fromEntries(
					Object.entries(CLUB_UNITS).map(([key, unit]) => [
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
	// 선곡 다양성의 칸: 이 학기와 지난 학기의 다양성 응답의 summary(통계의 칸과 같은 값).
	$: diversity = data.diversity?.current?.summary;
	$: previousDiversity = data.diversity?.previous?.summary;
	// 월별 선곡: 이 학기의 다양성 응답의 timeline. 선곡이 없는 달은 0 으로 채운다(fillMonths: 첫·마지막 선곡
	// 사이, 진행 중인 학기는 학기의 첫 달부터 오늘이 든 달까지).
	$: monthly = fillMonths(data.diversity?.current, today);

	// 다른 학기·범위·지기로 바꾸면 이전 보기의 늦은 응답은 버린다.
	let generation = 0;
	// 다른 보기로 바꾸면(generation 이 오르면) 이전 보기의 요청도 끊는다. 아직 브라우저에서 기다리던 요청은
	// 서버에 가지 않는다. 끊긴 요청의 catch 는 세대가 지난 것이라 아무것도 하지 않는다.
	// '다시 시도'는 세대를 그대로 두므로 지금의 signal 을 쓰고, 아무것도 끊지 않는다.
	let abort = new AbortController();

	// next: 이 세대의 응답(실패면 undefined)이 끝나면 부른다(아래 loadAll 의 시작 전인 학기).
	function loadCard(key, gen, next = undefined) {
		cardRequests[key](abort.signal)
			.then((result) => {
				if (gen !== generation) return;
				data[key] = result;
				if (key === 'summary' && menteeSummary === null && soloEmpty(result.current))
					loadMenteeSummary(gen);
				if (key === 'summary' && begunEmpty(result.current)) {
					if (era && eraWideSummary === null)
						loadWideSummary(
							gen,
							{ era: '', requested, weekday, slot },
							(r) => (eraWideSummary = r),
							'모든 시대'
						);
					if (requested && requestedWideSummary === null)
						loadWideSummary(
							gen,
							{ era, requested: '', weekday, slot },
							(r) => (requestedWideSummary = r),
							'신청곡 포함'
						);
				}
				if (key === 'composers' && scope === 'individual' && tasteCandidates(result.current)) {
					loadClubComposers(gen);
					if (previous) loadPreviousClubComposers(gen);
				}
			})
			.catch((e) => {
				if (gen !== generation) return;
				console.error(`학기 결산 로딩 실패 (${key})`, e);
				errors[key] = '불러오지 못했습니다';
			})
			.finally(() => {
				if (gen !== generation) return;
				loading[key] = false;
				next?.(data[key]);
			});
	}

	// 시작한 학기의 요약이 0 곡이다(빈 결산, 위 loadWideSummary 를 부를 때).
	const begunEmpty = (current) =>
		current?.total_plays === 0 && !upcomingText(reportRange(current, semester), today);
	// 견습 포함을 끈 개인 보기에서 시작한 학기의 요약이 0 곡이다(위 loadMenteeSummary 를 부를 때).
	const soloEmpty = (current) =>
		scope === 'individual' && !!userId && !includeMentees && begunEmpty(current);

	function loadAll() {
		const gen = ++generation;
		abort.abort();
		abort = new AbortController();
		// 요일 하나를 골랐으면(?weekday=) 요일별 선곡은 표 없이 한 줄(weekdayOnlyCard)이라 stats/weekdays 를 이 학기도
		// 지난 학기도 묻지 않는다: 카드는 불러오는 중·오류·다시 시도 없이 처음부터 그 줄이다(부제는 요약으로 쓴다).
		// 타임 하나를 골랐으면(?slot=) 타임별 선곡과 stats/slots 도 그렇다(slotOnlyCard).
		const keys = CARD_KEYS.filter(
			(key) => !(weekday && key === 'weekdays') && !(slot && key === 'slots')
		);
		data = {};
		errors = {};
		loading = Object.fromEntries(CARD_KEYS.map((key) => [key, keys.includes(key)]));
		clubSummary = null;
		previousClubSummary = null;
		clubFailed = false;
		previousClubFailed = false;
		menteeSummary = null;
		eraWideSummary = null;
		requestedWideSummary = null;
		clubComposers = null;
		clubComposersError = '';
		previousClubComposers = null;
		previousClubComposersFailed = false;
		// 개인에서 지기를 고르지 않았으면 부르지 않는다(카드 대신 안내 문구).
		if (scope === 'individual' && !userId) return;
		// 아직 시작하지 않은 학기면 요약만 먼저 묻는다: 선곡이 0 이면(빈 결산은 요약만 읽는다) 다른 카드는 묻지
		// 않고, 선곡이 있거나 요약이 실패하면 그때 지금처럼 부른다. 그동안 카드는 불러오는 중이다.
		if (semesterUpcoming(semester, today)) {
			const rest = keys.filter((key) => key !== 'summary');
			loadCard('summary', gen, (answer) => {
				if (answer?.current?.total_plays === 0) for (const key of rest) loading[key] = false;
				else for (const key of rest) loadCard(key, gen);
			});
		} else for (const key of keys) loadCard(key, gen);
		if (scope === 'individual') {
			// 시작 전인 학기의 빈 말은 클럽 수를 쓰지 않으므로 묻지 않는다(지난 학기와 같은 시험).
			if (!semesterUpcoming(semester, today)) loadClubSummary(gen);
			if (previous) loadPreviousClubSummary(gen);
		}
	}

	// 범위·지기·견습 포함을 바꾸면 URL 을 고치고(통계처럼) 이 학기를 다시 부른다(generation 이 늘어
	// 이전 지기의 늦은 응답은 버린다).
	function onScopeChange(e) {
		scope = e.detail;
		onViewChange();
	}
	function onMemberChange(e) {
		userId = e.detail.userId;
		includeMentees = e.detail.includeMentees;
		onViewChange();
	}
	// 신청곡만·신청곡 제외나 시대·요일·타임을 고르면 범위·지기처럼 URL 을 고치고 모든 카드를 다시 부른다(통계와 같다).
	function onRequestedChange(e) {
		requested = e.currentTarget.value;
		onViewChange();
	}
	function onEraChange(e) {
		era = e.currentTarget.value;
		onViewChange();
	}
	function onWeekdayChange(e) {
		weekday = e.currentTarget.value;
		onViewChange();
	}
	function onSlotChange(e) {
		slot = e.currentTarget.value;
		onViewChange();
	}
	function onViewChange() {
		const url = new URL($page.url);
		writeStatEra(url.searchParams, era);
		writeStatRequested(url.searchParams, requested);
		writeStatWeekday(url.searchParams, weekday);
		writeStatSlot(url.searchParams, slot);
		goto(statQueryHref(url, { scope, userId, includeMentees }), {
			replaceState: true,
			keepFocus: true,
			noScroll: true
		});
		if (semester) loadAll();
	}

	// '다시 시도': 그 카드만 다시 부른다. generation 은 그대로 두어 다른 카드의 요청을 살리고,
	// 그 사이 학기를 바꾸면(loadAll) 이 요청의 늦은 응답도 버린다.
	// 단추는 사라지므로, 단추에 있던 포커스는 먼저 target(카드의 section, 요약은 KPI 줄)으로 옮긴다.
	let kpiRow;
	function retry(key, e, target) {
		if (document.activeElement === e.currentTarget) target?.focus();
		reloadCard(key);
	}
	function reloadCard(key) {
		loading[key] = true;
		errors[key] = '';
		loadCard(key, generation);
		if (key === 'summary' && clubFailed) loadClubSummary(generation);
		if (key === 'summary' && previousClubFailed) loadPreviousClubSummary(generation);
	}
	// 클럽 몫의 '다시 시도': 이 학기 클럽의 요약만 같은 generation 으로 다시 부른다(단추는 사라지므로 포커스는 KPI 줄로).
	function retryClub(e) {
		if (document.activeElement === e.currentTarget) kpiRow?.focus();
		loadClubSummary(generation);
	}

	// 지난 학기 쪽만 실패한 카드(학기를 바꾸면 data 와 함께 비워진다). 다시 부르는 동안은 줄에서 뺀다.
	// 취향의 지난 학기 클럽 작곡가(compared 밖)가 실패했으면 'clubComposers'도 든다. 지난 학기 클럽의 요약(몫의
	// 괄호)이 실패했으면 'clubSummary'도 들되, 몫의 줄이 보일 때만이다: 요약이 실패했으면(그 '다시 시도'가 함께
	// 부른다) 또는 빈 결산이면(몫의 줄이 없다) 넣지 않는다.
	$: previousFailed = [
		...Object.keys(compared).filter(
			(key) => data[key]?.previousError && !data[key].retryingPrevious
		),
		...(previousClubComposersFailed ? ['clubComposers'] : []),
		...(previousClubFailed && summary && !individualEmpty ? ['clubSummary'] : [])
	];
	// 이 학기 클럽의 요약이 실패한 줄도 같은 조건으로 둔다(요약을 받았고 빈 결산이 아닐 때).
	$: clubShareFailed = clubFailed && !!summary && !individualEmpty;
	// 지난 학기 수치의 '다시 시도': 실패한 카드의 지난 학기만 다시 부르고, 이 학기의 표는 그대로 둔다.
	// 그 사이 학기를 바꾸거나 카드의 '다시 시도'가 새 짝(current)을 받았으면 늦은 응답은 버린다.
	// 부르는 동안 previousError 는 두어, 분포 카드의 부제가 '지난 학기 없음'으로 바뀌지 않게 한다.
	function retryPrevious() {
		kpiRow?.focus();
		if (previousClubComposersFailed) loadPreviousClubComposers(generation);
		if (previousFailed.includes('clubSummary')) loadPreviousClubSummary(generation);
		for (const key of previousFailed.filter((key) => key in compared)) {
			const gen = generation;
			const before = previous;
			const beforeSpan = span;
			const { current } = data[key];
			const [endpoint, extra, previousExtra = extra] = compared[key];
			const still = () => gen === generation && data[key]?.current === current;
			data[key] = { ...data[key], retryingPrevious: true };
			getJson(endpoint, previousPeriodParams(beforeSpan, before), previousExtra, abort.signal)
				.then((result) => {
					if (still()) data[key] = { current, previous: result, previousError: null };
				})
				.catch((e) => {
					if (!still()) return;
					console.error(`학기 결산 지난 학기 로딩 실패 (${endpoint})`, e);
					data[key] = { current, previous: null, previousError: e };
				});
		}
	}

	// '모두 다시 시도'(통계와 같다): 실패한 카드를 모두 한 번에, 카드의 '다시 시도'처럼 다시 부른다(불러온 카드는
	// 그대로). 실패한 지난 학기 수치·클럽 몫과 취향의 클럽 작곡가도 제 단추처럼 함께 부른다. 요약이 실패했으면 그
	// 둘의 줄이 없고(previousFailed 의 'clubSummary', clubShareFailed) 요약의 '다시 시도'가 클럽 요약을 함께
	// 부르므로 두 번 부르지 않는다. 줄은 누르자마자 사라지므로 포커스를 KPI 줄로 옮긴다(retryPrevious 와 같다).
	function retryAll() {
		kpiRow?.focus();
		if (previousFailed.length) retryPrevious();
		if (clubShareFailed) loadClubSummary(generation);
		if (clubComposersError && !errors.composers) loadClubComposers(generation);
		for (const key of CARD_KEYS.filter((key) => errors[key])) reloadCard(key);
	}

	function choose(next) {
		semester = next;
		// 시작 전인 학기는 견줄 것이 없다: 지난 학기를 부르지 않고 KPI 아래 비교 줄도 두지 않는다.
		// today 는 아래에서 정한다(choose 는 onMount 뒤에만 불린다).
		previous = semesterUpcoming(next, today) ? null : previousSemester(next, semesters);
		// 진행 중이면 지난 학기의 같은 기간. 요약이 오기 전에 부르므로 학기 목록의 날짜(reportRange)로 센다.
		span = previous ? previousSpan(reportRange(null, next), previous, today) : null;
		loadAll();
	}

	// 학기 목록은 통계의 기간 select(PeriodSelect)와 같은 열쇠로 answers 에 둔다: 통계에서 왔으면 묻지 않는다.
	async function loadSemesters() {
		try {
			semesters = sortSemesters(await keptJson(answers, '/api/semester'));
		} catch (e) {
			console.error('학기 목록을 불러오지 못했습니다.', e);
			semestersError = '학기 목록을 불러오지 못했습니다.';
		}
		semestersLoaded = true;
		// today 는 아래에서 정한다(onMount 에서 부르므로 이미 있다).
		const picked = pickSemester(initialId, semesters, today);
		if (!picked) return;
		// 링크의 학기가 목록에 없으면 가장 최근의 시작한 학기를 보이고, URL 에서 그 id 를 뺀다.
		if (initialId != null && String(picked.id) !== initialId) {
			goto(reportUrl(null), { replaceState: true, keepFocus: true, noScroll: true });
		}
		choose(picked);
	}

	onMount(loadSemesters);
	// 결산을 떠나면(통계·작곡가 링크) 아직 기다리던 요청을 끊어 다음 화면의 요청이 먼저 가게 한다.
	// 세대를 올려 두므로 끊긴 요청의 catch 는 아무것도 적지 않는다.
	onDestroy(() => {
		++generation;
		abort.abort();
	});

	// 학기 목록의 '다시 시도': 다시 부르는 동안 포커스는 안내 문구(semestersHint)에 두고,
	// 학기를 고르면 학기 select 로 옮긴다(불러오기 전에는 select 가 꺼져 있어 포커스를 받지 못한다).
	let semestersHint;
	let semesterSelect;
	let semestersRetrying = false;
	async function retrySemesters(e) {
		const hadFocus = document.activeElement === e.currentTarget;
		if (hadFocus) semestersHint?.focus();
		semestersError = '';
		semestersLoaded = false;
		semestersRetrying = true;
		await loadSemesters();
		semestersRetrying = false;
		if (!hadFocus || !semester) return;
		await tick();
		semesterSelect?.focus();
	}

	// 학기를 보이고 URL 의 semester_id 를 바꾼다(학기 select 와 '… 결산 보기' 단추).
	function show(next) {
		goto(reportUrl(next.id), { replaceState: true, keepFocus: true, noScroll: true });
		choose(next);
	}

	function onSelect(e) {
		const next = semesters.find((s) => String(s.id) === e.currentTarget.value);
		if (!next || next === semester) return;
		show(next);
	}

	$: label = semester ? semesterLabel(semester) : '';
	$: previousLabel = previous ? semesterLabel(previous) : '';
	// 요약을 받기 전(또는 받지 못하면)에는 학기 목록의 연도·학기로 짐작한 날짜(semesterReport.js).
	$: rangeText = reportRangeText(summary, semester);
	// 오늘(브라우저의 날짜, 이번 학기와 같은 규칙)이 학기 안이면 아직 끝나지 않은 학기다: 머리말에
	// '진행 중 · 오늘까지'를, KPI 아래에 지난 학기를 어디까지 셌는지 적는 문장을 둔다. 페이지를 열 때 한 번 정한다.
	// 오늘이 학기의 시작일 전이면 머리말에 '시작 전 · 시작일부터'를 둔다.
	const today = currentSemesterRange().end;
	$: ongoing = ongoingText(reportRange(summary, semester), today);
	$: upcoming = upcomingText(reportRange(summary, semester), today);
	const total = (envelope) =>
		envelope ? `총 ${envelope.total_plays.toLocaleString('ko-KR')}곡` : '';
	const count = (v) => (v == null ? '—' : formatCount(v));
	$: empty = summary && summary.total_plays === 0;
	// 고른 지기가 튼 곡이 없는 개인 결산: KPI 칸에 클럽 몫 줄과 '0 · 지난 학기 0'을 쓰지 않는다(전체는 그대로).
	$: individualEmpty = !!empty && scope === 'individual' && !!userId;
	// 지난 학기의 요약에 선곡이 없으면(이 학기에는 있고) 칸마다 '지난 학기 0'과 '(지난 학기 0.0%)'를 쓰지 않고
	// KPI 칸 아래 한 줄로 알린다(통계와 같다). 불러오는 중·실패·지난 학기 없음(null)에는 지금 그대로다.
	$: previousEmpty = previousSummary?.total_plays === 0 && summary?.total_plays > 0;
	$: noPreviousPlays = previousEmpty
		? noPreviousPlaysText({
				label: previousLabel,
				subject: scope !== 'individual' ? 'club' : userId ? 'member' : null,
				partial: !!span,
				era: [weekdayName, slotName, eraName].filter(Boolean).join(' '),
				requested
			})
		: '';
	// 시작 전인 학기의 빈 결산에 두는 '2026-2학기 결산 보기': 가장 최근의 시작한 학기(목록의 학기가
	// 모두 시작 전이면 단추가 없다). 단추는 사라지므로 포커스는 먼저 학기 select 로 옮긴다.
	const startedOf = (list) => {
		const s = pickSemester(null, list, today);
		return s && !semesterUpcoming(s, today) ? s : null;
	};
	$: started = semester && semesterUpcoming(semester, today) ? startedOf(semesters) : null;
	function showStarted() {
		semesterSelect?.focus();
		show(started);
	}
	// 개인 보기의 빈 결산에 두는 '전체 결산 보기': 머리말의 '전체'와 같이 바꾼다. 단추는 사라지므로
	// 포커스는 먼저 KPI 줄로 옮긴다.
	function showAll() {
		kpiRow?.focus();
		scope = 'all';
		onViewChange();
	}
	// 견습으로만 들어간 지기의 빈 결산에 두는 '견습 포함해 보기': 지기 옆 '견습 포함'을 누른 것과 같다.
	function showWithMentees() {
		kpiRow?.focus();
		includeMentees = true;
		onViewChange();
	}
	// 신청곡 필터로 빈 결산에 두는 '신청곡 포함해 보기': 신청곡 select 로 신청곡 포함을 고른 것과 같다.
	function showWithRequested() {
		kpiRow?.focus();
		requested = '';
		onViewChange();
	}
	// 시대 필터로 빈 결산에 두는 '모든 시대에서 보기': 시대 select 로 모든 시대를 고른 것과 같다(시대만 푼다).
	function showAllEras() {
		kpiRow?.focus();
		era = '';
		onViewChange();
	}

	// 순위 표(상위 10). 작곡가 이름은 이 학기를 고른 작곡가 페이지로, 독주자·지휘자·오케스트라·곡
	// 이름은 이 학기에 그 대상·곡을 튼 선곡 기록으로 간다. 작곡가 페이지에는 처음 튼 작곡가·곡의
	// '많이 튼 순'(composers, works)을 잇는다. $: 블록이 누름에 따라 다시 만들도록 값을 인자로 받는다.
	// member: 개인 보기의 지기({ userId, includeMentees }). 링크도 그 지기를 고른 채로 연다.
	const linksOf = (envelope, semesterId, composersByCount, worksByCount, member) =>
		envelope && semesterId
			? envelope.items.map((item) =>
					firstsByCountHref(
						composerHref(item.id, { period: semesterId, start: '', end: '', ...member }),
						{ composers: composersByCount, works: worksByCount }
					)
				)
			: [];
	const workLinksOf = (envelope, semesterId, member) =>
		envelope && semesterId
			? envelope.items.map((item) => workHistoryHref(item.id, semesterId, member))
			: [];
	// card: 'soloists' | 'conductors' | 'orchestras' (선곡 기록의 id 필터는 DRILL_CARDS 의 것).
	const performerLinksOf = (card, envelope, semesterId, member) =>
		envelope && semesterId
			? envelope.items.map((item) =>
					targetHistoryHref(DRILL_CARDS[card].param, item.id, semesterId, member)
				)
			: [];
	$: semesterId = semester ? String(semester.id) : '';
	// 보기(범위·지기·견습 포함)와, 카드의 링크가 거르는 지기(요청과 같다).
	$: view = { scope, userId, includeMentees };
	$: member = memberOf(scope, userId, includeMentees);
	// 순위 표의 이름 링크(작곡가 페이지·선곡 기록)는 지기와 신청곡·요일 필터를 함께 잇는다. 시대는 선곡 기록
	// (곡·연주자)만 잇는다: 작곡가 페이지에는 시대 필터가 없다(composerHref 는 era 를 쓰지 않는다). 타임은 작곡가
	// 페이지와 선곡 기록 둘 다 잇는다(composerHref 와 targetHistoryHref 가 slot 을 쓴다).
	$: linkMember = { ...member, requested, era, weekday, slot };
	// 통계로 가는 링크(머리의 통계, 통계에서 모두 보기, 지난 학기 칸)는 개인 보기의 지기와 시대·신청곡·요일·타임
	// 필터를 잇는다.
	const statViewHref = (href, state, era, requested, weekday, slot) => {
		const url = new URL(href, 'http://localhost');
		writeStatEra(url.searchParams, era);
		writeStatRequested(url.searchParams, requested);
		writeStatWeekday(url.searchParams, weekday);
		writeStatSlot(url.searchParams, slot);
		return statQueryHref(url, state);
	};
	// 개인 보기의 지기: 머리말(인쇄에도 남는다), 탭 제목, CSV 이름에 둔다. 전체면 ''.
	$: memberText =
		scope === 'individual' ? memberFileText({ userId, name: userName, includeMentees }) : '';
	// 머리말의 '선곡 기록' 링크와 총 선곡 칸의 숫자: 이 학기의(개인이면 그 지기의) 선곡 목록(통계와 같은 링크).
	// 신청곡 칸의 숫자는 같은 목록에서 신청곡만. 학기가 없으면(목록을 불러오는 중·실패) 링크도 없다.
	// 시대·신청곡·요일·타임 필터로 좁힌 결산이면 목록도 그렇게 연다(월별·시대·요일·타임의 링크도 이것을 쓴다. 시대
	// 카드의 행은 제 시대, 요일·타임 표의 행은 제 요일·타임).
	$: historyFilter = semester && {
		period: String(semester.id),
		start: '',
		end: '',
		q: '',
		userId: member.userId,
		includeMentees: member.includeMentees,
		requested,
		era,
		weekday,
		slot
	};
	$: kpiLinks = historyFilter
		? {
				total_plays: historyHref(historyFilter),
				requested: historyHref({ ...historyFilter, requested: 'true' })
			}
		: {};
	// 작곡가·곡·연주자·지휘자·오케스트라의 숫자(통계의 KPI 칸처럼)와 시대·장르 다양성은 아래의 그 카드로 간다:
	// 카드(제목으로 이름이 붙은 section)를 위로 올리고 포커스를 둔다. [카드 제목, 단위]
	const KPI_CARDS = {
		composers: ['많이 튼 작곡가', '명'],
		works: ['많이 튼 곡', '곡'],
		players: ['많이 튼 독주자', '명'],
		conductors: ['많이 튼 지휘자', '명'],
		orchestras: ['많이 튼 오케스트라', '곳']
	};
	// 칸의 이름이 카드의 이름과 다른 것: 연주자 칸(요약의 players)은 많이 튼 독주자 카드로 간다
	const KPI_CARD_KEYS = { players: 'soloists' };
	/** @type {Record<string, HTMLElement>} */
	let cardEls = {};
	function openCard(key) {
		const el = cardEls[KPI_CARD_KEYS[key] ?? key];
		el?.scrollIntoView({ block: 'start' });
		el?.focus({ preventScroll: true });
	}
	// 표기 정리의 묶음(catalog/duplicates/, 전체 기간): 학기와 상관없으므로 처음 한 번만 부르고(통계처럼),
	// 많이 튼 작곡가·독주자·지휘자·오케스트라의 응답(상위 100 전체, 표의 10 행만이 아니다)에 한 묶음의
	// 표기가 둘 이상 들면 그 카드의 표 아래에 알린다. 많이 튼 곡은 작품 번호가 같은 곡(kind=music)으로 같다.
	// 종류마다 따로 부르고, 못 받은 종류만 줄을 두지 않는다. answers 로 부르므로 통계 안의 다른 페이지가 방금
	// 받은 종류는 다시 묻지 않는다.
	/** @type {Record<string, string>} 카드 → catalog/duplicates/ 의 kind */
	const SPLIT_KINDS = Object.fromEntries(
		Object.keys(DRILL_CARDS).map((card) => [card, spellingKindOf(DRILL_CARDS[card].param)])
	);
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
	onMount(() => [...Object.values(SPLIT_KINDS), 'music'].forEach(loadDuplicates));
	// 학기를 바꾸면 다시 부르지 않고 이 학기의 응답으로 줄만 다시 센다.
	$: splits = Object.fromEntries(
		Object.entries(SPLIT_KINDS).map(([card, kind]) => [
			card,
			splitSpellingNote(splitSpellings(duplicates[kind], data[card]?.current))
		])
	);
	$: worksSplit = splitSpellingNote(
		splitSpellings(duplicates.music, data.works?.current),
		2,
		MUSIC_SPLIT_LEAD
	);
	$: topCards = [
		{
			key: 'composers',
			title: '많이 튼 작곡가',
			table: composers?.labels.length
				? rankChangeTable(
						composers,
						data.composers.previous,
						'작곡가',
						Infinity,
						firstIdSet(firstComposers)
					)
				: null,
			links: linksOf(
				composers,
				semesterId,
				firstsByCount.firstComposers,
				firstsByCount.firstWorks,
				linkMember
			),
			note: cutNote(data.composers?.current, '작곡가가', '명', summary?.composers),
			more: restNote(data.composers?.current, '작곡가', '명', summary?.composers),
			split: splits.composers,
			splitKind: SPLIT_KINDS.composers
		},
		{
			key: 'soloists',
			title: '많이 튼 독주자',
			table: soloists?.labels.length
				? rankChangeTable(
						soloists,
						data.soloists.previous,
						'연주자',
						Infinity,
						firstIdSet(firstPlayers)
					)
				: null,
			links: performerLinksOf('soloists', soloists, semesterId, linkMember),
			note: cutNote(data.soloists?.current, '독주자가', '명', summary?.players),
			more: restNote(data.soloists?.current, '독주자', '명', summary?.players),
			split: splits.soloists,
			splitKind: SPLIT_KINDS.soloists,
			empty: PERFORMER_EMPTY.soloists
		},
		{
			key: 'works',
			title: '많이 튼 곡',
			table: works?.labels.length
				? rankChangeTable(works, data.works.previous, '곡', Infinity, firstIdSet(firstWorks))
				: null,
			links: workLinksOf(works, semesterId, linkMember),
			note: cutNote(data.works?.current, '곡이', '곡', summary?.works),
			more: restNote(data.works?.current, '곡', '곡', summary?.works),
			split: worksSplit,
			splitKind: 'music',
			wide: true
		},
		{
			key: 'conductors',
			title: '많이 튼 지휘자',
			table: conductors?.labels.length
				? rankChangeTable(
						conductors,
						data.conductors.previous,
						'지휘자',
						Infinity,
						firstIdSet(firstConductors)
					)
				: null,
			links: performerLinksOf('conductors', conductors, semesterId, linkMember),
			note: cutNote(data.conductors?.current, '지휘자가', '명', summary?.conductors),
			more: restNote(data.conductors?.current, '지휘자', '명', summary?.conductors),
			split: splits.conductors,
			splitKind: SPLIT_KINDS.conductors,
			empty: PERFORMER_EMPTY.conductors
		},
		{
			key: 'orchestras',
			title: '많이 튼 오케스트라',
			table: orchestras?.labels.length
				? rankChangeTable(
						orchestras,
						data.orchestras.previous,
						'오케스트라',
						Infinity,
						firstIdSet(firstOrchestras)
					)
				: null,
			links: performerLinksOf('orchestras', orchestras, semesterId, linkMember),
			note: cutNote(data.orchestras?.current, '오케스트라가', '곳', summary?.orchestras),
			more: restNote(data.orchestras?.current, '오케스트라', '곳', summary?.orchestras),
			split: splits.orchestras,
			splitKind: SPLIT_KINDS.orchestras,
			empty: PERFORMER_EMPTY.orchestras
		}
	].map((card) => ({
		...card,
		cellLinks: previousCellLinks(
			card,
			previousListHref,
			previousListName,
			previousShown,
			{ composers, soloists, works, conductors, orchestras }[card.key],
			previousHistory
		)
	}));
	// 지난 학기 칸 링크의 제목에 쓰는 이름: 같은 기간이면 '지난 학기 같은 기간(2026-03-01 ~ 2026-05-09)'.
	$: previousListName = span
		? `지난 학기 같은 기간(${periodRangeText(span)})`
		: `지난 학기(${previousLabel})`;
	// 상위 10 표의 지난 학기 칸: 순위('23위')인 칸만 통계의 지난 학기, 같은 카드의 표로 가는 링크(없음·첫 선곡은 글자).
	// 통계의 지난 학기 표는 WORKS_LIMIT 행까지 실으므로, 그 안에 든 행(previousShown)의 순위만 그 표로 간다.
	$: previousShown = {
		composers: rankedWithin(composers, data.composers?.previous, WORKS_LIMIT),
		soloists: rankedWithin(soloists, data.soloists?.previous, WORKS_LIMIT),
		works: rankedWithin(works, data.works?.previous, WORKS_LIMIT),
		conductors: rankedWithin(conductors, data.conductors?.previous, WORKS_LIMIT),
		orchestras: rankedWithin(orchestras, data.orchestras?.previous, WORKS_LIMIT)
	};
	// 그 밖의 순위('140위')는 그 순위를 센 지난 학기(같은 기간이면 그 날짜의 직접 지정)에서 그 대상의 선곡 기록이다
	// (통계와 같다): 머리말의 '선곡 기록'과 같은 지기·견습·시대·신청곡이라 '총 N곡'이 그 순위의 횟수다.
	$: previousHistory =
		previous && historyFilter
			? {
					...historyFilter,
					period: span ? CUSTOM : String(previous.id),
					start: span?.start ?? '',
					end: span?.end ?? ''
				}
			: null;
	const isItemId = (id) => typeof id === 'number' && Number.isSafeInteger(id) && id > 0;
	// list 는 표를 만든 목록(topOf, 행과 같은 순서), history 는 previousHistory: 인자로 받아야 topCards 가 다시 돈다.
	const previousCellLinks = (card, listHref, listName, shown, list, history) => {
		if (!card.table || !listHref) return {};
		const { param, noun } = DRILL_CARDS[card.key] ?? { param: 'music_id', noun: '곡' };
		const outside = (list?.items ?? []).map(({ id }) =>
			history && isItemId(id)
				? historyHref({ ...history, targets: [{ param, id: String(id) }] })
				: null
		);
		const hrefs = previousRankHrefs(
			card.table,
			cardHref(listHref, card.key),
			shown[card.key],
			outside
		);
		const historyTitle = `${listName}의 이 ${noun} 선곡 기록 보기`;
		return {
			[card.table.columns.length - 1]: {
				hrefs,
				title: `통계에서 ${listName}의 ${card.title} 표 보기`,
				titles: hrefs.map((href, i) => (href && href === outside[i] ? historyTitle : null))
			}
		};
	};

	// 취향 카드(개인만, 많이 튼 오케스트라와 시대별 분포 사이): 표·링크는 많이 튼 작곡가와 같이 이 학기와 지기의
	// 작곡가 페이지로 간다. 부제는 학기와 규칙(statTaste.js 의 기준).
	// 지난 학기가 있으면 표·CSV 끝에 그 학기의 배율('1.2배'·'없음'·'—', 통계와 같다). 지기의 지난 학기 작곡가나
	// 클럽의 것이 없으면(지난 학기가 없거나, 불러오는 중·실패) null 이고 표는 여섯 열 그대로다.
	// 지난 학기의 두 목록은 모두 받으므로(limit=all) 잘리지 않는다(Infinity): 지기가 틀지 않은 작곡가는 '없음'.
	$: tastePrev = tastePrevious(taste, data.composers?.previous, previousClubComposers, Infinity);
	$: tasteCard = {
		key: 'taste',
		title: '취향',
		subtitle: `${label} · 클럽보다 ${TASTE_MIN_RATIO}배 이상 자주 튼 작곡가(${TASTE_MIN_PLAYS}번 이상)`,
		table: taste?.items.length ? tasteTable(taste, tastePrev) : null,
		csv: taste?.items.length ? tasteCsv(taste, tastePrev) : null,
		links: linksOf(
			taste,
			semesterId,
			firstsByCount.firstComposers,
			firstsByCount.firstWorks,
			linkMember
		),
		note: tasteNote(taste)
	};
	// 취향의 '다시 시도': 실패한 쪽만 다시 부른다. 지기의 작곡가가 실패했으면 그것을(받으면 클럽도 부른다),
	// 아니면 클럽의 작곡가만. 단추는 사라지므로 포커스는 먼저 카드로 옮긴다.
	function retryTaste(e) {
		const section = e.currentTarget.closest('section');
		if (errors.composers) return retry('composers', e, section);
		if (document.activeElement === e.currentTarget) section?.focus();
		loadClubComposers(generation);
	}

	// 시대·장르: 작은 도넛(크기 고정, 인쇄에서도 같은 크기)과 지난 학기와 견준 표.
	// 수치는 옆의 표에 있으므로 도넛은 이름표 없이 범례만 둔다.
	const pieOption = (envelope, theme) => {
		const option = eraPieOption(envelope, '', '', { theme });
		const [series] = option.series;
		return {
			...option,
			animation: false,
			series: [
				{
					...series,
					center: ['50%', '40%'],
					radius: ['36%', '62%'],
					label: { show: false },
					labelLine: { show: false }
				}
			]
		};
	};
	// 학기 이름은 인자로 받는다: $: 는 함수 안에서 읽는 변수를 따라가지 않는다.
	// source: 카드를 그리는 요청(불러오는 중·오류·다시 시도는 그 요청의 것). 시대·장르는 다양성 응답으로 그린다.
	// chart: 표 옆의 도넛(시대·장르). 요일·타임은 표만 둔다(차례가 있는 칸이라 도넛으로 읽지 않는다).
	const mixCard = (
		key,
		source,
		title,
		pair,
		nameHeader,
		now,
		before,
		hidePrevious,
		chart = true
	) => ({
		key,
		source,
		title,
		pair,
		chart,
		table: pair?.current.labels.length ? mixTable(pair.current, pair.previous, nameHeader) : null,
		subtitle: mixSubtitle(pair, now, before, hidePrevious),
		// 통계의 시대별 분포 카드와 같은 경고: 이번 학기의 시대 미상이 20%를 넘으면 그 비율(표의 '미상' 칸과 같은 수)
		note: key === 'eras' ? unknownEraNote(pair?.current) : '',
		links: [],
		linkTitle: '',
		cellLinks: {}
	});
	// 통계처럼 시대 표의 이름은 작곡가 정리의 그 시대로 간다(지난 학기에만 있는 행도). ERAS 밖의 이름은 글자 그대로.
	// 횟수는 총 선곡 칸처럼 이 학기(개인이면 그 지기·견습 포함)의 선곡 기록에서 그 시대만(?era=)으로 간다.
	// 행은 지난 학기의 이름도 합친 표의 것: 이 학기에 0곡(지난 학기에만 있는 행)이거나 ERAS 밖이면 글자 그대로.
	// filter 는 historyFilter: 학기 목록을 불러오는 중(null)이면 링크가 없다.
	const withEraLinks = (card, filter) => {
		const counts = new Map(
			card.pair?.current.labels.map((label, i) => [label, card.pair.current.values[i]])
		);
		return {
			...card,
			links: card.table ? eraCatalogLinks(card.table.rows.map((row) => row[0])) : [],
			linkTitle: '작곡가 정리에서 이 시대의 작곡가 보기 (모든 기간)',
			cellLinks:
				card.table && filter
					? {
							1: {
								hrefs: card.table.rows.map(([label]) =>
									counts.get(label) > 0 && ERAS.includes(label)
										? historyHref({ ...filter, era: label })
										: null
								),
								title: '이 시대의 선곡 보기'
							}
						}
					: {}
		};
	};
	// 요일·타임 표의 횟수도 이 학기(개인이면 그 지기·견습 포함, 시대·신청곡도)의 선곡 기록에서 그 요일(?weekday=)·
	// 타임(?slot=)만으로 간다(통계의 표와 같은 scheduleHistoryLinks). 이 학기에 0곡인 행(채운 0, 지난 학기에만
	// 있는 행)은 글자 그대로. filter 는 historyFilter: 학기 목록을 불러오는 중(null)이면 링크가 없다.
	const withScheduleLinks = (card, filter, axis, title) =>
		card.table && filter
			? {
					...card,
					cellLinks: {
						1: {
							hrefs: scheduleHistoryLinks(
								filter,
								card.pair.current,
								axis,
								card.table.rows.map(([label]) => label)
							),
							title
						}
					}
				}
			: card;
	// 타임별 선곡의 표 끝에 시각 열(지난 학기에만 있는, 이 학기의 타임 수를 넘는 타임은 '—'). 다른 열의 자리는
	// 그대로라 횟수 링크(cellLinks[1])도 그대로다. 시각이 없으면 표도 그대로다. 지난 학기(before)에 없던 타임(그
	// 학기의 타임 수를 넘는 타임)은 지난 학기·변화 칸이 '—'다(slotHours.js, 통계와 같다). 인쇄한 결산에는 툴팁이
	// 없으므로 그 까닭을 표 아래 줄(slotNote)로 적는다. card.note 는 시대 미상의 '작곡가 정리' 링크와 함께 그려져 쓰지 않는다.
	const withSlotHoursTable = (card, hours, before, beforeLabel) => {
		const table = withoutPreviousSlots(
			slotHoursTable(card.table, card.pair?.current, hours),
			before
		);
		return { ...card, table, slotNote: previousSlotsNote(table, before, beforeLabel) };
	};
	// 시대 하나를 골랐으면(?era=) 시대별 분포는 그 시대 100%뿐이라 표와 도넛 대신 그 까닭을 보인다(부제는 그대로).
	// 시대를 고르지 않았어도 이 학기의 선곡이 모두 한 시대이고 지난 학기에 다른 시대도 없으면(oneEraText) 장르처럼
	// 도넛과 표 대신 그 말(text)을 보인다. 시대 미상 경고(card.note)와 그 작곡가 정리 링크는 그대로 둔다.
	const eraOnlyCard = (card, name, text) =>
		name
			? { ...card, table: null, note: '', empty: eraOnlyText(name) }
			: text
				? { ...card, table: null, empty: text }
				: card;
	// 이 학기의 선곡이 모두 한 장르이고 지난 학기에 다른 장르도 없으면(oneGenreText) 장르별 분포도 그 장르 100%뿐이라
	// 도넛과 표 대신 그 말을 보인다(부제는 그대로, 통계·작곡가 페이지와 같다). 이 학기와 지난 학기는 함께 오므로
	// (loadWithPrevious) 말이 보였다가 차트로 바뀌지 않는다.
	const genreOnlyCard = (card, text) =>
		text ? { ...card, table: null, note: '', empty: text } : card;
	// 그 말은 카드와 선곡 다양성 칸이 함께 쓴다(칸은 열 것이 없어 글자로 두고, 가리키면 그 말을 보인다).
	$: eraLine = eraName ? '' : oneEraText(eras?.current, eras?.previous, '이 학기에');
	// 시대를 아는 선곡이 모두 한 시대이고 시대 미상도 있으면 시대 다양성은 늘 0%다(미상을 빼고 잰다). 카드는 그 시대와
	// 미상 두 조각이라 칸은 버튼 그대로 두고, 가리키면 그 까닭을 말한다(통계의 시대 다양성 칸과 같다, 이 학기만 본다).
	$: eraKnown = eraName ? '' : oneKnownEraText(eras?.current);
	$: genreLine = oneGenreText(genres?.current, genres?.previous, '이 학기에');
	// 요일 하나를 골랐으면(?weekday=) 요일별 선곡도 그 요일 100%뿐이라 표 대신 그 까닭을 보인다(통계와 같은 말).
	// 타임별 선곡은 그대로 그 요일의 선곡을 타임별로 보인다. 그때 stats/weekdays 는 묻지 않으므로(loadAll) 부제는
	// 요약의 짝으로 쓴다(subtitle): 요약도 그 요일로 거르므로(cachedJson) '총 N곡'은 stats/weekdays 의 합과 같다.
	const weekdayOnlyCard = (card, name, subtitle) =>
		name ? { ...card, table: null, note: '', empty: weekdayOnlyText(name), subtitle } : card;
	// 타임 하나를 골랐으면(?slot=) 타임별 선곡도 그렇다(통계와 같은 말). 요일별 선곡은 그대로 그 타임의 요일들을 센다.
	const slotOnlyCard = (card, name, subtitle) =>
		name
			? {
					...card,
					table: null,
					note: '',
					slotNote: '',
					empty: `${name}만 보고 있습니다 · 비율은 모든 타임에서 보입니다`,
					subtitle
				}
			: card;
	// 지난 학기에 선곡이 없으면(previousEmpty) KPI 칸 아래 줄이 이미 말하므로 부제에 '지난 학기 총 0곡'을 쓰지 않는다.
	$: mixCards = [
		withEraLinks(
			mixCard(
				'eras',
				'diversity',
				'시대별 분포',
				eras,
				'시대',
				label,
				previousLabel,
				previousEmpty
			),
			historyFilter
		),
		mixCard(
			'genres',
			'diversity',
			'장르별 분포',
			genres,
			'장르',
			label,
			previousLabel,
			previousEmpty
		),
		withScheduleLinks(
			mixCard(
				'weekdays',
				'weekdays',
				'요일별 선곡',
				weekdays,
				'요일',
				label,
				previousLabel,
				previousEmpty,
				false
			),
			historyFilter,
			'weekday',
			'이 요일의 선곡 보기'
		),
		withScheduleLinks(
			withSlotHoursTable(
				mixCard(
					'slots',
					'slots',
					'타임별 선곡',
					slots,
					'타임',
					label,
					previousLabel,
					previousEmpty,
					false
				),
				slotHourList,
				previous,
				previousLabel
			),
			historyFilter,
			'slot',
			'이 타임의 선곡 보기'
		)
	].map((card) =>
		card.key === 'eras'
			? eraOnlyCard(card, eraName, eraLine)
			: card.key === 'genres'
				? genreOnlyCard(card, genreLine)
				: card.key === 'weekdays'
					? weekdayOnlyCard(
							card,
							weekdayName,
							mixSubtitle(data.summary, label, previousLabel, previousEmpty)
						)
					: card.key === 'slots'
						? slotOnlyCard(
								card,
								slotName,
								mixSubtitle(data.summary, label, previousLabel, previousEmpty)
							)
						: card
	);

	// 선곡 다양성: 통계의 시대·장르 다양성 칸과 같은 정수 %와 지난 학기와 견준 줄(%p).
	const pct = (v) => (v == null ? '—' : `${Math.round(v * 100)}%`);
	// key: 숫자가 여는 분포 카드(mixCards). [칸 이름, 카드 제목]
	const TILE_NAMES = {
		eras: ['시대 다양성', '시대별 분포'],
		genres: ['장르 다양성', '장르별 분포']
	};
	// only: 시대 하나만 보고 있으면 그 이름(시대 다양성은 늘 0%라 재지 않고 '—', 통계와 같다).
	// line: 카드가 한 시대·한 장르의 말(eraLine·genreLine)만 보이면 그 말. 그때 칸은 열 것이 없어 버튼이 아닌
	// 글자로 두고(plain), 가리키면 그 말을 보인다(통계와 같다). 숫자와 지난 학기 줄은 그대로다.
	// reason: 버튼인 칸이 0% 인 까닭(eraKnown). 버튼의 title·aria-label(open)이 '… 보기' 앞에 그 말을 붙인다.
	const diversityTile = (key, now, before, only = '', line = '', reason = '') => ({
		key,
		name: TILE_NAMES[key][0],
		open: `${reason ? `${reason}입니다 · ` : ''}${TILE_NAMES[key][1]} 보기`,
		value: only ? '—' : pct(groupEvenness(now)),
		change: only ? '' : evennessChangeText(groupEvenness(now), groupEvenness(before)),
		why: only ? `${only}만 보고 있어 ${TILE_NAMES[key][0]}을 재지 않습니다` : line,
		plain: !!(only || line)
	});
	$: diversityTiles = [
		diversityTile('eras', diversity?.era, previousDiversity?.era, eraName, eraLine, eraKnown),
		diversityTile('genres', diversity?.genre, previousDiversity?.genre, '', genreLine)
	];

	// 처음 튼 작곡가·곡·연주자·지휘자·오케스트라: 클럽 전체에서 처음 튼 날이 이 학기인 것. 부제는 그 개수와,
	// 지난 학기의 같은 목록(before)을 받았으면 그 개수(통계의 부제처럼 '… 18곡 · 지난 학기 12곡').
	// 작곡가·곡 카드는 '많이 튼 순'(통계와 같다): 눌리면(sorted) 표와 링크를 횟수가 많은 것부터의 같은 목록에서
	// 만들고, 부제 끝에 ' · 많이 튼 순' 을 붙인다. CSV 저장은 card.table 을 읽으므로 보이는 순서 그대로다.
	// 연주자·지휘자·오케스트라는 통계처럼 그 단추가 없다: 받은 순서(처음 튼 날, 이름 순) 그대로다.
	// stats/firsts 의 kind 마다: 이름 링크, 표기 정리의 종류(곡은 작품 번호가 같은 곡, kind=music)와 표 아래 줄의
	// 행 수·머리말(곡은 이름이 길어 2곡까지), 많이 튼 순 단추. 연주자·지휘자·오케스트라의 이름은 상위 10 처럼
	// 이 학기에 그 대상을 튼 선곡 기록으로 간다(card: DRILL_CARDS 의 카드).
	const firstsKind = (card) => ({
		links: (shown, semesterId, member) => performerLinksOf(card, shown, semesterId, member),
		spellingKind: SPLIT_KINDS[card],
		spellingMax: 3,
		spellingLead: FIRST_SPELLING_LEAD,
		sortable: false
	});
	const FIRSTS_KINDS = {
		composer: {
			links: (shown, semesterId, member) =>
				linksOf(shown, semesterId, firstsByCount.firstComposers, firstsByCount.firstWorks, member),
			spellingKind: 'composer',
			spellingMax: 3,
			spellingLead: FIRST_SPELLING_LEAD,
			sortable: true
		},
		work: {
			links: workLinksOf,
			spellingKind: 'music',
			spellingMax: 2,
			spellingLead: FIRST_MUSIC_LEAD,
			sortable: true
		},
		player: firstsKind('soloists'),
		conductor: firstsKind('conductors'),
		orchestra: firstsKind('orchestras')
	};
	const firstsCard = (
		key,
		kind,
		title,
		firsts,
		before,
		nameHeader,
		unit,
		semesterId,
		sorted,
		member
	) => {
		const spec = FIRSTS_KINDS[kind];
		const shown = sorted ? byCount(firsts) : firsts;
		return {
			key,
			title,
			unit,
			sortable: spec.sortable,
			sorted,
			shown,
			spellingKind: spec.spellingKind,
			spellingMax: spec.spellingMax,
			spellingLead: spec.spellingLead,
			table: shown?.items.length ? firstsTable(shown, nameHeader) : null,
			links: spec.links(shown, semesterId, member),
			// 처음 튼 날마다: 그 날 처음 튼 선곡(지기 없이, statFirsts.js 의 firstDayHref). 보이는 순서의 행마다.
			cellLinks: {
				1: {
					hrefs: shown
						? shown.items.map((item) => firstDayHref(kind, item.id, item.first_played))
						: [],
					title: '이 날 처음 튼 선곡 보기'
				}
			},
			subtitle:
				`클럽에서 이 학기에 처음 튼 ${nameHeader}` +
				(firsts ? ` · ${firsts.items.length.toLocaleString('ko-KR')}${unit}` : '') +
				(firsts && before
					? ` · 지난 학기 ${before.items.length.toLocaleString('ko-KR')}${unit}`
					: '') +
				(sorted ? ' · 많이 튼 순' : '')
		};
	};
	// 통계처럼 URL 의 by_count(composers, works)에 둔다. 학기를 바꿔도 남는다(reportUrl).
	// $: firstsCards 가 이 객체를 읽으므로 누르면 다시 만든다.
	const urlFirsts = readFirstsByCount($page.url.searchParams);
	let firstsByCount = { firstComposers: urlFirsts.composers, firstWorks: urlFirsts.works };
	// 통계로 가는 링크(머리의 통계, 동점 메모의 전체 목록)는 둘 다 잇는다.
	$: statFirsts = { composers: firstsByCount.firstComposers, works: firstsByCount.firstWorks };
	/** @param {URLSearchParams} params */
	const writeFirsts = (params) =>
		writeFirstsByCount(params, {
			composers: firstsByCount.firstComposers,
			works: firstsByCount.firstWorks
		});
	// 학기의 URL(reportHref 는 semester_id 만 쓴다)에 by_count, 시대·신청곡·요일·타임 필터와 보기(범위·지기·견습 포함)를
	// 잇는다.
	function reportUrl(id) {
		const url = new URL(reportHref(id), $page.url);
		writeFirsts(url.searchParams);
		writeStatEra(url.searchParams, era);
		writeStatRequested(url.searchParams, requested);
		writeStatWeekday(url.searchParams, weekday);
		writeStatSlot(url.searchParams, slot);
		return statQueryHref(url, { scope, userId, includeMentees });
	}
	// 누르면 지금 URL 의 by_count 만 고친다.
	function toggleFirstsByCount(key) {
		firstsByCount[key] = !firstsByCount[key];
		const url = new URL($page.url);
		writeFirsts(url.searchParams);
		goto(url, { replaceState: true, keepFocus: true, noScroll: true });
	}
	// 지난 학기에 선곡이 없으면(previousEmpty) KPI 칸 아래 줄이 이미 말하므로 부제에 '지난 학기 0곡'을 쓰지 않는다.
	$: firstsCards = [
		firstsCard(
			'firstComposers',
			'composer',
			'처음 튼 작곡가',
			firstComposers,
			previousEmpty ? null : previousFirstComposers,
			'작곡가',
			'명',
			semesterId,
			firstsByCount.firstComposers,
			linkMember
		),
		firstsCard(
			'firstWorks',
			'work',
			'처음 튼 곡',
			firstWorks,
			previousEmpty ? null : previousFirstWorks,
			'곡',
			'곡',
			semesterId,
			firstsByCount.firstWorks,
			linkMember
		),
		firstsCard(
			'firstPlayers',
			'player',
			'처음 튼 연주자',
			firstPlayers,
			previousEmpty ? null : previousFirstPlayers,
			'연주자',
			'명',
			semesterId,
			false,
			linkMember
		),
		firstsCard(
			'firstConductors',
			'conductor',
			'처음 튼 지휘자',
			firstConductors,
			previousEmpty ? null : previousFirstConductors,
			'지휘자',
			'명',
			semesterId,
			false,
			linkMember
		),
		firstsCard(
			'firstOrchestras',
			'orchestra',
			'처음 튼 오케스트라',
			firstOrchestras,
			previousEmpty ? null : previousFirstOrchestras,
			'오케스트라',
			'곳',
			semesterId,
			false,
			linkMember
		)
	];
	// 처음 튼 목록의 표 아래 줄(통계와 같다): 다른 표기(곡은 작품 번호가 같은 곡)가 먼저 튼 적이 있을 수
	// 있는 행을 보이는 순서대로, 곡은 이름이 길어 2곡까지, 다른 것은 3까지. 표기 정리를 못 받았으면 ''.
	$: firstsSpelling = Object.fromEntries(
		firstsCards.map((card) => [
			card.key,
			firstSpellingNote(
				firstSpellingSplits(duplicates[card.spellingKind], card.shown),
				card.spellingMax,
				card.spellingLead,
				card.unit
			)
		])
	);

	// 월별 선곡: 달마다 선곡 수와 곡 수. 진행 중인 달은 통계의 차트처럼 '(진행 중)' 을 붙이고,
	// 달 이름은 통계의 월별 막대처럼 그 달의 선곡 기록을 연다(링크는 '(진행 중)' 없는 라벨로 만든다).
	// 선곡이 없는 달(fillMonths 가 채운 0)은 열어 볼 선곡이 없으므로 링크가 없다.
	// 부제의 총 선곡은 표와 같은 응답의 것이다(요약 요청이 늦거나 실패해도 행의 합과 맞다).
	$: monthlyCard = {
		key: 'monthly',
		title: '월별 선곡',
		table: monthlyTable(monthly, today),
		links:
			monthly && historyFilter
				? bucketHistoryLinks(historyFilter, {
						filters: monthly.filters,
						labels: monthly.timeline.labels,
						values: monthly.timeline.plays
					})
				: [],
		subtitle: total(monthly)
	};

	// 'CSV 저장': 카드의 표를 보이는 그대로(횟수만 쉼표 없이) 내려받는다. 파일 이름은 통계처럼
	// 학기결산_2025-2학기_많이 튼 작곡가_20261030.csv, 개인이면 학기 뒤에 지기(학기결산_2025-2학기_가상이_…).
	function saveCsv(card) {
		if (!card.table) return;
		// 취향은 통계처럼 수치 그대로(tasteCsv), 다른 카드는 보이는 표 그대로.
		const { headers, rows } = card.csv ?? tableCsv(card.table);
		downloadCsvTable(
			downloadName(
				[
					'학기결산',
					label,
					memberText,
					eraName,
					requestedName,
					weekdayName,
					slotName,
					card.title,
					todayStamp()
				],
				'csv'
			),
			headers,
			rows
		);
	}

	const KPIS = [
		['total_plays', '총 선곡'],
		['sessions', '타임'],
		['requested', '신청곡'],
		['composers', '작곡가'],
		['works', '곡'],
		['players', '연주자'],
		['conductors', '지휘자'],
		['orchestras', '오케스트라']
	];
	// 신청곡만·신청곡 제외로 좁힌 결산에는 신청곡 칸이 없다: 총 선곡과 같거나 0 일 뿐이다(통계와 같다).
	$: kpis = requested ? KPIS.filter(([key]) => key !== 'requested') : KPIS;
	// 신청곡 필터의 이름('신청곡만'): 머리말(인쇄에도 남는다), 탭 제목, CSV 이름에 둔다. 신청곡 포함이면 ''.
	$: requestedName = REQUESTED_LABEL[requested] ?? '';
	// 고른 시대의 이름(시대 미상은 '시대 미상'): 머리말, 탭 제목, CSV 이름, 빈 결산의 말에 둔다. 모든 시대면 ''.
	$: eraName = era ? eraLabel(era) : '';
	// 고른 요일의 이름('토요일'): 머리말(인쇄에도 남는다), 탭 제목, CSV 이름, 빈 결산의 말에 둔다. 모든 요일이면 ''.
	$: weekdayName = weekdayText(weekday);
	// 고른 타임의 이름('3타임'): 요일과 같이 머리말, 탭 제목, CSV 이름, 빈 결산의 말에 둔다. 모든 타임이면 ''.
	$: slotName = slotText(slot);
	// 타임 select 의 타임들: 이 학기의 타임 수(total_time)까지(통계와 같은 slotChoices). 그보다 큰 고른 타임도 둔다.
	$: slotOptions = slotChoices(semesters, semester, slot);
	// 탭 제목: '바로크 · 토요일 · 3타임 · 2025-2학기 · 학기 결산'.
	$: tabTitle = pageTitle(
		memberText,
		eraName,
		requestedName,
		weekdayName,
		slotName,
		label,
		'학기 결산'
	);

	// 선곡이 없는 학기에 카드 대신 보이는 말. 화면 낭독기의 로드 상태도 같은 말을 한다.
	// 개인에서는 그 지기의 선곡만 센 요약이므로, 학기가 아니라 이 지기가 튼 곡이 없다고 한다(통계와 같은 말).
	// 같은 학기 클럽의 선곡 수(clubSummary)를 알면 덧붙이고, 클럽도 0 이면 '전체 결산 보기'를 숨긴다.
	// 견습으로 들어간 타임에서 튼 곡이 있으면(menteeSummary) 그 수와 '견습 포함해 보기'를 먼저 둔다.
	// 신청곡 필터로 좁힌 결산이면 그렇다고 말하고 '신청곡 포함해 보기'를 먼저 둔다(수는 같은 필터로 센 것이다).
	// 시대로 좁힌 결산이면 그 시대를 말하고 '모든 시대에서 보기'를 그보다도 먼저 둔다(통계와 같은 차례).
	// 두 단추가 열 결산의 수(eraWideSummary·requestedWideSummary)를 알면 그 차례로 말에 넣고, 0 이면 단추를 숨긴다.
	$: emptyState = reportEmptyText(
		{
			upcoming: !!upcoming,
			userId: scope === 'individual' ? userId : null,
			includeMentees,
			requested,
			era: eraName,
			weekday: weekdayName,
			slot: slotName
		},
		clubSummary?.total_plays,
		menteeSummary?.total_plays,
		eraWideSummary?.total_plays,
		requestedWideSummary?.total_plays
	);
	$: emptyText = emptyState.text;
	// 로드 상태에 이름을 대는 카드(페이지 순서). 한 요청이 여러 카드를 그린다: 다양성 응답은
	// 시대·장르별 분포·선곡 다양성·월별 선곡이 함께 쓰고, 넷 다 제 오류와 다시 시도를 띄운다.
	// 취향은 개인 보기에만 있다.
	$: cardNames = [
		['summary', '요약'],
		['composers', '많이 튼 작곡가'],
		['soloists', '많이 튼 독주자'],
		['works', '많이 튼 곡'],
		['conductors', '많이 튼 지휘자'],
		['orchestras', '많이 튼 오케스트라'],
		...(scope === 'individual' ? [['taste', '취향']] : []),
		['diversity', '시대별 분포'],
		['diversity', '장르별 분포'],
		['weekdays', '요일별 선곡'],
		['slots', '타임별 선곡'],
		['diversity', '선곡 다양성'],
		['diversity', '월별 선곡'],
		['firstComposers', '처음 튼 작곡가'],
		['firstWorks', '처음 튼 곡'],
		['firstPlayers', '처음 튼 연주자'],
		['firstConductors', '처음 튼 지휘자'],
		['firstOrchestras', '처음 튼 오케스트라']
	];
	// 실패한 카드의 이름(불러오는 동안은 비어 있다, 로드 상태와 같은 카드). 둘 이상이면 '모두 다시 시도' 줄을
	// 보인다(하나면 카드의 단추로 족하다, 통계와 같다). 선곡이 없는 학기면 카드가 없으므로 두지 않는다.
	$: failedNames = failedCardNames(
		{ ...loading, taste: tasteLoading },
		{ ...errors, taste: tasteError },
		cardNames
	);
	$: retryAllShown = !empty && failedNames.length >= 2;
	// 화면 낭독기에 알릴 로드 상태(통계와 같다): 학기 목록이 실패하면 그 말을, 학기를 고르기 전과
	// 카드를 불러오는 동안은 비우고, 다 끝나면 실패한 카드의 이름이나 다 불러왔음을, 선곡이 없는
	// 학기면 빈 결산의 말을 한다. 지난 학기 수치가 실패했다는 말은 KPI 칸 아래 줄과 같은 조건으로 붙인다.
	$: loadStatus = withFailedLines(
		withPreviousFailure(
			semestersError
				? semestersError
				: !semester || CARD_KEYS.some((k) => loading[k])
					? ''
					: empty
						? emptyText
						: loadStatusText(
								{ ...loading, taste: tasteLoading },
								{ ...errors, taste: tasteError },
								cardNames,
								{ retryAll: retryAllShown }
							),
			previousFailed.length ? previousLabel : ''
		),
		{ tail: [clubShareFailed && [CLUB_SHARE_FAILED, '클럽 몫 다시 시도']] }
	);
</script>

<svelte:head>
	<title>{tabTitle}</title>
</svelte:head>

<div class="report-page">
	<p class="sr-only" role="status">{loadStatus}</p>
	<header class="page-header">
		<div class="title-group">
			<h1>학기 결산</h1>
			{#if semester}
				<span class="semester">{label}</span>
				{#if memberText}<span class="semester">{memberText}</span>{/if}
				{#if eraName}<span class="semester">{eraName}</span>{/if}
				{#if requestedName}<span class="semester">{requestedName}</span>{/if}
				{#if weekdayName}<span class="semester">{weekdayName}</span>{/if}
				{#if slotName}<span class="semester">{slotTipName(slotName, slotHourList)}</span>{/if}
				<span class="range">{rangeText}</span>
				{#if ongoing}<span class="range">{ongoing}</span>{/if}
				{#if upcoming}<span class="range">{upcoming}</span>{/if}
			{/if}
		</div>
		<div class="controls">
			{#if semester}
				<a
					class="page-link"
					href={statViewHref(
						firstsByCountHref(`/stat?semester_id=${semester.id}`, statFirsts),
						view,
						era,
						requested,
						weekday,
						slot
					)}>통계</a
				>
				<a class="page-link" href={kpiLinks.total_plays}>선곡 기록</a>
				<a class="page-link" href="/stat/composers">작곡가 정리</a>
			{:else}
				<a class="page-link" href="/stat">통계</a>
				<a class="page-link" href="/stat/composers">작곡가 정리</a>
			{/if}
			<select
				aria-label="학기"
				bind:this={semesterSelect}
				value={semester ? String(semester.id) : ''}
				on:change={onSelect}
				disabled={!semester}
			>
				{#each semesters as s}
					<option value={String(s.id)}>{semesterOptionLabel(s, today)}</option>
				{/each}
			</select>
			<ScopeToggle bind:scope label="학기 결산 범위" on:change={onScopeChange} />
			{#if scope === 'individual'}
				<MemberSelect bind:userId bind:includeMentees bind:userName on:change={onMemberChange} />
			{/if}
			<!-- 학기 select 와 같은 모양(아래 select 규칙). 통계의 시대·신청곡·요일·타임 select 와 같은 말 -->
			<select aria-label="시대" value={era} on:change={onEraChange}>
				<option value="">모든 시대</option>
				{#each ERAS as value}
					<option {value}>{eraLabel(value)}</option>
				{/each}
			</select>
			<select aria-label="신청곡" value={requested} on:change={onRequestedChange}>
				<option value="">신청곡 포함</option>
				<option value="true">신청곡만</option>
				<option value="false">신청곡 제외</option>
			</select>
			<select aria-label="요일" value={weekday} on:change={onWeekdayChange}>
				<option value="">모든 요일</option>
				{#each WEEKDAY_IDS as value}
					<option {value}>{weekdayText(value)}</option>
				{/each}
			</select>
			<select aria-label="타임" value={slot} on:change={onSlotChange}>
				<option value="">모든 타임</option>
				{#each slotOptions as value}
					<option {value}>{slotTipName(slotText(value), slotHourList)}</option>
				{/each}
			</select>
			<button class="print-btn" on:click={() => window.print()} disabled={!semester}> 인쇄 </button>
		</div>
	</header>

	{#if semestersError || semestersRetrying}
		<div class="empty-hint" class:error={semestersError} tabindex="-1" bind:this={semestersHint}>
			{#if semestersError}
				{semestersError}
				<button class="tool-btn" on:click={retrySemesters} aria-label="학기 목록 다시 시도">
					다시 시도
				</button>
			{:else}
				불러오는 중...
			{/if}
		</div>
	{:else if semestersLoaded && !semester}
		<div class="empty-hint">학기가 없습니다.</div>
	{:else if semester && scope === 'individual' && !userId}
		<div class="empty-hint">지기를 선택하면 개인 결산을 볼 수 있습니다.</div>
	{:else if semester}
		<div class="kpi-row" class:no-requested={requested} tabindex="-1" bind:this={kpiRow}>
			<!-- 총 선곡·신청곡의 숫자는 그 선곡의 선곡 기록을 연다(0 이나 '—' 이면 글자 그대로) -->
			<!-- 작곡가·곡·연주자·지휘자·오케스트라의 숫자는 아래의 많이 튼 … 카드로 간다(연주자는 독주자 카드, 타임은 세는 카드가 없다) -->
			{#each kpis as [key, name]}
				{@const change = emptyViewChangeText(
					summary?.[key],
					previousSummary?.[key],
					individualEmpty || previousEmpty
				)}
				<div class="kpi">
					<div class="kpi-value">
						{#if kpiLinks[key] && summary?.[key] > 0}
							<a
								class="kpi-link"
								href={kpiLinks[key]}
								title="선곡 기록에서 보기"
								aria-label="{name} {count(summary[key])} 곡 선곡 기록에서 보기"
								>{count(summary[key])}</a
							>
						{:else if KPI_CARDS[key] && summary?.[key] > 0}
							{@const [title, unit] = KPI_CARDS[key]}
							<button
								type="button"
								class="kpi-link kpi-open"
								on:click={() => openCard(key)}
								title="{title} 보기"
								aria-label="{name} {count(summary[key])} {unit} — {title} 보기"
								>{count(summary[key])}</button
							>
						{:else}
							{count(summary?.[key])}
						{/if}
					</div>
					<div class="kpi-label">{name}</div>
					<!-- 개인: 같은 학기 클럽 전체에서의 몫(통계와 같다). 지난 학기 줄보다 위 -->
					{#if clubShares[key]?.text}
						<!-- 괄호 안 지난 학기의 몫은 span 이라 좁은 칸(인쇄)에서 통째로 다음 줄에 간다 -->
						<div class="kpi-change kpi-share">
							{clubShares[key].text}
							{#if clubShares[key].previous}
								<span>({clubShares[key].previous})</span>
							{/if}
						</div>
					{/if}
					{#if change}
						{@const [diff, before] = change.split(' · ')}
						<!-- 좁은 칸(인쇄)에서는 · 뒤에서만 줄을 바꾼다 -->
						<div class="kpi-change">
							<span>{diff} ·</span>
							<span>{before}</span>
						</div>
					{/if}
				</div>
			{/each}
		</div>
		{#if errors.summary}
			<p class="kpi-error">
				요약을 불러오지 못했습니다.
				<button
					class="tool-btn"
					on:click={(e) => retry('summary', e, kpiRow)}
					aria-label="요약 다시 시도"
				>
					다시 시도
				</button>
			</p>
		{/if}
		<!-- 인쇄에서도 문장은 남고(몫이 빠졌다는 것), 단추만 숨는다 -->
		{#if clubShareFailed}
			<p class="kpi-error">
				{CLUB_SHARE_FAILED}
				<button class="tool-btn" on:click={retryClub} aria-label="클럽 몫 다시 시도">
					다시 시도
				</button>
			</p>
		{/if}
		<!-- 인쇄에서도 문장은 남고(비교가 빠졌다는 것), 단추만 숨는다 -->
		{#if previousFailed.length && previousLabel}
			<p class="kpi-error">
				지난 학기({previousLabel})와 견준 수치를 불러오지 못했습니다.
				<button class="tool-btn" on:click={retryPrevious} aria-label="지난 학기 수치 다시 시도">
					다시 시도
				</button>
			</p>
		{/if}
		<!-- 백엔드가 잠시 멈추면 카드가 모두 실패한다: 카드마다 누르지 않고 한 번에 다시 부른다(통계와 같다, 인쇄에는 없다) -->
		{#if retryAllShown}
			<p class="retry-all">
				카드 {failedNames.length.toLocaleString('ko-KR')}개를 불러오지 못했습니다.
				<button class="tool-btn" on:click={retryAll}>모두 다시 시도</button>
			</p>
		{/if}
		<!-- 진행 중인 학기는 지난 학기도 같은 시점까지만 세므로(span) 그 날짜를 적는다(통계와 같은 말, 인쇄에도
		     남는다). 날짜를 셀 수 없으면 지난 학기 전체와 견주므로 그렇다고 적는다. KPI 칸이 지난 학기와 견줄 때만
		     쓴다: 지기가 이 학기에도 지난 학기에도 튼 곡이 없으면 빠진다(comparesWithPrevious, 빈 전체 결산에는 남는다) -->
		{#if ongoing && previousLabel && comparesWithPrevious(individualEmpty, previousSummary?.total_plays)}
			<p class="kpi-note">
				{#if span}
					진행 중인 학기입니다. 지난 학기({previousLabel})는 같은 시점까지({periodRangeText(span)})
					셌습니다.
				{:else}
					진행 중인 학기입니다. 지난 학기({previousLabel}) 수치는 학기 전체입니다.
				{/if}
			</p>
		{/if}
		<!-- 지난 학기에 선곡이 없으면 칸마다 '지난 학기 0' 대신 한 줄로(진행 중 줄 뒤, 인쇄에도 남는다) -->
		{#if noPreviousPlays}
			<p class="kpi-note">{noPreviousPlays}</p>
		{/if}

		{#if empty}
			<!-- 인쇄에서는 문장만 남고 단추는 숨는다(.tool-btn) -->
			<div class="empty-hint">
				{emptyText}
				{#if upcoming && started}
					<button class="tool-btn" on:click={showStarted}>
						{semesterLabel(started)} 결산 보기
					</button>
				{:else}
					{#if emptyState.widenEra}
						<button class="tool-btn" on:click={showAllEras}>모든 시대에서 보기</button>
					{/if}
					{#if emptyState.widenRequested}
						<button class="tool-btn" on:click={showWithRequested}>신청곡 포함해 보기</button>
					{/if}
					{#if emptyState.widenMentees}
						<button class="tool-btn" on:click={showWithMentees}>견습 포함해 보기</button>
					{/if}
					{#if emptyState.widenMember}
						<button class="tool-btn" on:click={showAll}>전체 결산 보기</button>
					{/if}
				{/if}
			</div>
		{:else}
			<div class="grid">
				{#each topCards as card}
					<section
						class="card"
						class:wide={card.wide}
						tabindex="-1"
						aria-labelledby={`report-${card.key}`}
						bind:this={cardEls[card.key]}
					>
						<button
							class="tool-btn csv-btn"
							on:click={() => saveCsv(card)}
							disabled={!!(loading[card.key] || errors[card.key] || !card.table)}
							title="표를 CSV로 저장"
							aria-label={`${card.title} CSV 저장`}
						>
							CSV 저장
						</button>
						<h2 id={`report-${card.key}`}>{card.title}</h2>
						<p class="subtitle" id={`report-${card.key}-sub`}>
							{['상위 10', total(data[card.key]?.current)].filter(Boolean).join(' · ')}
						</p>
						{#if loading[card.key]}
							<div class="placeholder">불러오는 중...</div>
						{:else if errors[card.key]}
							<div class="placeholder error">
								{card.title} — {errors[card.key]}
								<button
									class="tool-btn"
									on:click={(e) => retry(card.key, e, e.currentTarget.closest('section'))}
									aria-label={`${card.title} 다시 시도`}
								>
									다시 시도
								</button>
							</div>
						{:else if !card.table}
							<div class="placeholder empty">{card.empty ?? '데이터가 없습니다'}</div>
						{:else}
							<ReportTable
								table={card.table}
								links={card.links}
								cellLinks={card.cellLinks}
								labelledby={`report-${card.key}`}
								describedby={`report-${card.key}-sub`}
							/>
							{#if card.more && !card.note}
								<p class="more-note">
									<a href={cardHref(fullListHref, card.key)}>통계에서 모두 보기 ({card.more})</a>
								</p>
							{/if}
							{#if card.note}
								<p class="mix-note">
									{card.note}<span class="note-link"
										>&nbsp;· <a href={cardHref(fullListHref, card.key)}>통계에서 모두 보기</a></span
									>
								</p>
							{/if}
							{#if card.split}
								<p class="mix-note">
									{card.split}<span class="note-link"
										>&nbsp;· <a href={catalogViewHref('', card.splitKind)}>표기 정리</a></span
									>
								</p>
							{/if}
						{/if}
					</section>
				{/each}

				{#if scope === 'individual'}
					<section class="card wide" tabindex="-1" aria-labelledby="report-taste">
						<button
							class="tool-btn csv-btn"
							on:click={() => saveCsv(tasteCard)}
							disabled={!!(tasteLoading || tasteError || !tasteCard.table)}
							title="표를 CSV로 저장"
							aria-label="취향 CSV 저장"
						>
							CSV 저장
						</button>
						<h2 id="report-taste">취향</h2>
						<p class="subtitle" id="report-taste-sub">{tasteCard.subtitle}</p>
						{#if tasteLoading}
							<div class="placeholder">불러오는 중...</div>
						{:else if tasteError}
							<div class="placeholder error">
								취향 — {tasteError}
								<button class="tool-btn" on:click={retryTaste} aria-label="취향 다시 시도">
									다시 시도
								</button>
							</div>
						{:else}
							{#if !tasteCard.table}
								<div class="placeholder empty">{TASTE_EMPTY}</div>
							{:else}
								<ReportTable
									table={tasteCard.table}
									links={tasteCard.links}
									labelledby="report-taste"
									describedby="report-taste-sub"
								/>
							{/if}
							{#if tasteCard.note}
								<p class="mix-note">{tasteCard.note}</p>
							{/if}
						{/if}
					</section>
				{/if}

				{#each mixCards as card}
					<section
						class="card wide"
						tabindex="-1"
						aria-labelledby={`report-${card.key}`}
						bind:this={cardEls[card.key]}
					>
						<button
							class="tool-btn csv-btn"
							on:click={() => saveCsv(card)}
							disabled={!!(loading[card.source] || errors[card.source] || !card.table)}
							title="표를 CSV로 저장"
							aria-label={`${card.title} CSV 저장`}
						>
							CSV 저장
						</button>
						<h2 id={`report-${card.key}`}>{card.title}</h2>
						<p class="subtitle" id={`report-${card.key}-sub`}>{card.subtitle}</p>
						{#if loading[card.source]}
							<div class="placeholder">불러오는 중...</div>
						{:else if errors[card.source]}
							<div class="placeholder error">
								{card.title} — {errors[card.source]}
								<button
									class="tool-btn"
									on:click={(e) => retry(card.source, e, e.currentTarget.closest('section'))}
									aria-label={`${card.title} 다시 시도`}
								>
									다시 시도
								</button>
							</div>
						{:else if !card.table}
							<div class="placeholder empty">{card.empty ?? '데이터가 없습니다'}</div>
							<!-- 한 시대의 말(oneEraText) 아래에도 시대 미상 경고를 둔다(다른 빈 카드는 note 가 없다) -->
							{#if card.note}
								<p class="mix-note">
									{card.note}<span class="note-link"
										>&nbsp;· <a href={unknownEraHref}>작곡가 정리</a></span
									>
								</p>
							{/if}
						{:else}
							<div class="mix">
								{#if card.chart}
									<!-- 같은 수치가 옆의 표에 있다 -->
									<div class="pie" aria-hidden="true">
										<EChart option={pieOption(card.pair.current, $chartTheme)} />
									</div>
								{/if}
								<div class="mix-table">
									<ReportTable
										table={card.table}
										links={card.links}
										linkTitle={card.linkTitle}
										cellLinks={card.cellLinks}
										labelledby={`report-${card.key}`}
										describedby={`report-${card.key}-sub`}
									/>
								</div>
							</div>
							{#if card.note}
								<p class="mix-note">
									{card.note}<span class="note-link"
										>&nbsp;· <a href={unknownEraHref}>작곡가 정리</a></span
									>
								</p>
							{/if}
							{#if card.slotNote}
								<p class="mix-note">{card.slotNote}</p>
							{/if}
						{/if}
					</section>
				{/each}

				<!-- 위의 두 분포를 한 숫자로: 통계의 선곡 다양성 칸(고유 곡 수는 위의 곡 칸과 같아 뺀다) -->
				<section class="card wide" tabindex="-1" aria-labelledby="report-diversity">
					<h2 id="report-diversity">선곡 다양성</h2>
					<p class="subtitle">0%=편중 · 100%=고름 (가능한 모든 시대·장르를 고르게 틀수록 100%)</p>
					{#if loading.diversity}
						<div class="placeholder">불러오는 중...</div>
					{:else if errors.diversity}
						<div class="placeholder error">
							선곡 다양성 — {errors.diversity}
							<button
								class="tool-btn"
								on:click={(e) => retry('diversity', e, e.currentTarget.closest('section'))}
								aria-label="선곡 다양성 다시 시도"
							>
								다시 시도
							</button>
						</div>
					{:else}
						<div class="kpi-row diversity-row">
							{#each diversityTiles as tile}
								<div class="kpi">
									<!-- 다양성 % 는 위의 시대별·장르별 분포 카드로 간다('—' 이거나 카드가 그 말뿐이면 글자 그대로) -->
									<div class="kpi-value">
										{#if tile.value !== '—' && !tile.plain}
											<button
												type="button"
												class="kpi-link kpi-open"
												on:click={() => openCard(tile.key)}
												title={tile.open}
												aria-label="{tile.name} {tile.value} — {tile.open}">{tile.value}</button
											>
										{:else if tile.why}
											<span title={tile.why}>{tile.value}</span>
										{:else}
											{tile.value}
										{/if}
									</div>
									<div class="kpi-label">{tile.name}</div>
									{#if tile.change}
										{@const [diff, before] = tile.change.split(' · ')}
										<div class="kpi-change">
											<span>{diff} ·</span>
											<span>{before}</span>
										</div>
									{/if}
								</div>
							{/each}
						</div>
					{/if}
				</section>

				<!-- 백엔드는 선곡이 없는 달을 빼고 보낸다: fillMonths 가 그 달을 0 으로 채운다 -->
				<section class="card wide" tabindex="-1" aria-labelledby="report-monthly">
					<button
						class="tool-btn csv-btn"
						on:click={() => saveCsv(monthlyCard)}
						disabled={!!(loading.diversity || errors.diversity || !monthlyCard.table)}
						title="표를 CSV로 저장"
						aria-label="월별 선곡 CSV 저장"
					>
						CSV 저장
					</button>
					<h2 id="report-monthly">월별 선곡</h2>
					<p class="subtitle" id="report-monthly-sub">{monthlyCard.subtitle}</p>
					{#if loading.diversity}
						<div class="placeholder">불러오는 중...</div>
					{:else if errors.diversity}
						<div class="placeholder error">
							월별 선곡 — {errors.diversity}
							<button
								class="tool-btn"
								on:click={(e) => retry('diversity', e, e.currentTarget.closest('section'))}
								aria-label="월별 선곡 다시 시도"
							>
								다시 시도
							</button>
						</div>
					{:else if !monthlyCard.table}
						<div class="placeholder empty">데이터가 없습니다</div>
					{:else}
						<ReportTable
							table={monthlyCard.table}
							links={monthlyCard.links}
							labelledby="report-monthly"
							describedby="report-monthly-sub"
						/>
					{/if}
				</section>

				{#each firstsCards as card}
					<section class="card wide breakable" tabindex="-1" aria-labelledby={`report-${card.key}`}>
						<!-- 작곡가·곡의 표가 보일 때만(불러오는 중·실패·빈 카드에는 없다). 인쇄에서는 숨고 부제가 순서를 밝힌다 -->
						{#if card.sortable && !loading[card.key] && !errors[card.key] && card.table}
							<button
								class="tool-btn sort-btn"
								class:active={card.sorted}
								aria-pressed={card.sorted}
								on:click={() => toggleFirstsByCount(card.key)}
								title="많이 튼 순으로 보기"
								aria-label={`${card.title} 많이 튼 순`}
							>
								많이 튼 순
							</button>
						{/if}
						<button
							class="tool-btn csv-btn"
							on:click={() => saveCsv(card)}
							disabled={!!(loading[card.key] || errors[card.key] || !card.table)}
							title="표를 CSV로 저장"
							aria-label={`${card.title} CSV 저장`}
						>
							CSV 저장
						</button>
						<h2 id={`report-${card.key}`}>{card.title}</h2>
						<p class="subtitle" id={`report-${card.key}-sub`}>{card.subtitle}</p>
						{#if loading[card.key]}
							<div class="placeholder">불러오는 중...</div>
						{:else if errors[card.key]}
							<div class="placeholder error">
								{card.title} — {errors[card.key]}
								<button
									class="tool-btn"
									on:click={(e) => retry(card.key, e, e.currentTarget.closest('section'))}
									aria-label={`${card.title} 다시 시도`}
								>
									다시 시도
								</button>
							</div>
						{:else if !card.table}
							<div class="placeholder empty">없습니다</div>
						{:else}
							<ReportTable
								table={card.table}
								links={card.links}
								cellLinks={card.cellLinks}
								labelledby={`report-${card.key}`}
								describedby={`report-${card.key}-sub`}
							/>
							{#if firstsSpelling[card.key]}
								<p class="mix-note">
									{firstsSpelling[card.key]}<span class="note-link"
										>&nbsp;· <a href={catalogViewHref('', card.spellingKind)}>표기 정리</a></span
									>
								</p>
							{/if}
						{/if}
					</section>
				{/each}
			</div>
		{/if}
	{/if}
</div>

<style>
	/* 통계 페이지와 같은 여백·머리말·KPI·카드 */
	.report-page {
		padding: 24px 32px;
		width: 100%;
		box-sizing: border-box;
	}
	/* 화면 낭독기만 읽는 줄(통계와 같다) */
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
		white-space: nowrap;
	}
	/* 개인 보기의 지기 목록까지 한 줄에 다 들어가지 않으면 컨트롤을 다음 줄 오른쪽에 둔다(통계와 같다). */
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
	.semester {
		font-family: var(--medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--medium-font-size, 16px);
		font-weight: 700;
		color: var(--primary-primary-800, #6a5134);
	}
	.range {
		font-family: var(--small-medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--small-medium-font-size, 13px);
		color: var(--gray-gray-600, #7c7c7c);
	}
	.controls {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		align-items: center;
		gap: 12px 16px;
		margin-left: auto;
	}
	.page-link {
		font-family: var(--small-medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--small-medium-font-size, 13px);
		color: var(--primary-primary-800, #6a5134);
		text-underline-offset: 3px;
	}
	/* 통계의 기간 select(PeriodSelect)·전체/개인 단추(ScopeToggle)와 같은 모양 */
	select {
		font-family: var(--medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--medium-font-size, 16px);
		padding: 6px 10px;
		border: 1px solid var(--control-border);
		border-radius: 6px;
		background: var(--secondary-secondary-50, #fffdfc);
		color: var(--gray-gray-950, #1a1a1a);
	}
	.print-btn {
		font-family: var(--medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--medium-font-size, 16px);
		padding: 6px 18px;
		border: 1px solid var(--primary-primary-600, #c8ad8f);
		border-radius: 6px;
		background: var(--secondary-secondary-50, #fffdfc);
		color: var(--primary-primary-800, #6a5134);
		cursor: pointer;
	}
	.print-btn:disabled {
		color: var(--gray-gray-500);
		border-color: var(--gray-gray-400);
		cursor: default;
	}
	.empty-hint {
		text-align: center;
		padding: 80px 0;
		color: var(--gray-gray-500, #9f9f9f);
		font-family: var(--medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--medium-font-size, 16px);
	}
	.empty-hint.error,
	.placeholder.error,
	.kpi-error,
	.retry-all {
		color: var(--danger-fg, #9f2436);
	}
	/* 다른 통계 페이지(SpellingVariants.svelte)의 단추와 같은 모양 */
	.tool-btn {
		font-family: var(--small-medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--small-medium-font-size, 13px);
		color: var(--primary-primary-800, #6a5134);
		background: var(--secondary-secondary-100, #fef9f3);
		border: 1px solid var(--primary-primary-600, #c8ad8f);
		border-radius: 4px;
		padding: 4px 12px;
		cursor: pointer;
	}
	.tool-btn:hover:not(:disabled) {
		background: var(--secondary-secondary-200, #fdf1e4);
	}
	.tool-btn:disabled {
		color: var(--gray-gray-500);
		border-color: var(--gray-gray-400);
		background: var(--secondary-secondary-50);
		cursor: default;
	}
	.empty-hint .tool-btn,
	.kpi-error .tool-btn,
	.retry-all .tool-btn {
		margin-left: 8px;
	}
	.kpi-row {
		display: grid;
		grid-template-columns: repeat(8, 1fr);
		gap: 12px;
		margin-bottom: 20px;
	}
	/* 신청곡 필터가 있으면 신청곡 칸이 없다 */
	.kpi-row.no-requested {
		grid-template-columns: repeat(7, 1fr);
	}
	.kpi {
		background: var(--secondary-secondary-100, #fef9f3);
		border: 1px solid var(--gray-gray-300, #d4d4d4);
		border-radius: 8px;
		padding: 14px 10px;
		text-align: center;
	}
	.kpi-value {
		font-family: var(--large-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--large-font-size, 24px);
		font-weight: 700;
		color: var(--primary-primary-800, #6a5134);
	}
	/* 통계의 KPI 칸처럼 밑줄은 가리키거나 키보드로 고를 때만 */
	.kpi-link {
		color: inherit;
		text-decoration: none;
		text-underline-offset: 3px;
	}
	.kpi-link:hover,
	.kpi-link:focus-visible {
		text-decoration: underline;
	}
	/* 카드로 가는 숫자(단추)도 옆 링크와 같은 모양(통계의 .kpi-open) */
	.kpi-open {
		font: inherit;
		color: inherit;
		background: none;
		border: 0;
		padding: 0;
		cursor: pointer;
	}
	.kpi-label {
		margin-top: 4px;
		font-family: var(--small-medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--small-medium-font-size, 13px);
		color: var(--gray-gray-600, #7c7c7c);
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
	/* 좁은 칸(인쇄)에서도 '342곡' 같은 낱말 안에서는 줄을 바꾸지 않는다 */
	.kpi-share {
		word-break: keep-all;
	}
	.diversity-row {
		grid-template-columns: repeat(2, 1fr);
		margin-bottom: 0;
	}
	.kpi-error,
	.retry-all,
	.kpi-note {
		margin: -8px 0 16px;
		text-align: center;
		font-family: var(--small-medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--small-medium-font-size, 13px);
	}
	.kpi-note {
		color: var(--gray-gray-600, #7c7c7c);
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 16px;
	}
	/* ChartCard 와 같은 카드 */
	.card {
		background: var(--secondary-secondary-50, #fffdfc);
		border: 1px solid var(--gray-gray-300, #d4d4d4);
		border-radius: 8px;
		box-shadow: 4px 4px 5px 0px rgba(0, 0, 0, 0.08);
		padding: 12px;
		min-width: 0;
		position: relative;
	}
	.card.wide {
		grid-column: span 2;
	}
	/* ChartCard 의 저장 단추와 같은 자리·크기(카드 오른쪽 위) */
	.csv-btn {
		position: absolute;
		top: 12px;
		right: 12px;
		padding: 3px 8px;
	}
	/* 처음 튼 카드의 '많이 튼 순': TableCard 의 .view-toggle 과 같은 자리(왼쪽 위)·모양. 눌린 상태는
	   포인터가 올라가 있어도 유지한다 */
	.sort-btn {
		position: absolute;
		top: 12px;
		left: 12px;
		padding: 3px 8px;
	}
	.sort-btn.active,
	.sort-btn.active:hover:not(:disabled) {
		background: var(--action-bg);
		color: var(--action-fg);
	}
	/* 고대비(강제 색) 모드는 배경색을 지워 눌린 단추가 안 보이므로 테마의 강조색으로 칠한다. 글자 뒤 바탕판이
	   강조 글자색을 가리지 않게 강제 색을 끄고, 테두리와 포커스 링은 테마의 색으로 둔다 */
	@media (forced-colors: active) {
		.sort-btn.active,
		.sort-btn.active:hover:not(:disabled) {
			forced-color-adjust: none;
			background: Highlight;
			color: HighlightText;
			border-color: ButtonText;
			outline-color: Highlight;
		}
	}
	/* 차트 제목·부제(chartOptions.js 의 titleBlock)와 같은 글꼴·색 */
	h2 {
		margin: 2px 0 0;
		text-align: center;
		font-family: var(--medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: 18px;
		font-weight: 700;
		color: var(--gray-gray-950, #1a1a1a);
	}
	.subtitle {
		margin: 4px 0 12px;
		text-align: center;
		font-family: var(--small-medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: 12px;
		color: var(--gray-gray-600, #7c7c7c);
	}
	.placeholder {
		display: flex;
		flex-direction: column;
		gap: 10px;
		align-items: center;
		justify-content: center;
		height: 120px;
		color: var(--gray-gray-500, #9f9f9f);
		font-family: var(--medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--medium-font-size, 16px);
	}
	/* 비어 있는 카드는 제목 아래 한 줄로: 120px 빈 상자가 화면과 인쇄에서 자리를 차지하지 않게 */
	.placeholder.empty {
		height: auto;
		padding: 12px 0;
	}
	.mix {
		display: flex;
		align-items: flex-start;
		gap: 16px;
	}
	/* 화면과 인쇄에서 같은 크기: 인쇄할 때 캔버스를 다시 그릴 필요가 없다 */
	.pie {
		flex: none;
		width: 240px;
		height: 240px;
	}
	.pie :global(.echart) {
		min-height: 0;
	}
	.mix-table {
		flex: 1;
		min-width: 0;
	}
	/* 통계 ChartCard 의 .note 와 같은 모양 */
	.mix-note {
		margin: 4px 0 0;
		font-family: var(--small-medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--small-medium-font-size, 13px);
		color: var(--secondary-secondary-800, #95560d);
		text-align: center;
		/* 한글 낱말 안에서는 줄을 바꾸지 않는다(띄어쓰기에서만). 한 낱말이 줄보다 길면 그때만 쪼갠다 */
		word-break: keep-all;
		overflow-wrap: break-word;
	}
	/* 링크는 쪼개지 않고 통째로 다음 줄로 넘긴다 */
	.mix-note a {
		color: inherit;
		text-underline-offset: 3px;
		white-space: nowrap;
	}
	/* 표 아래의 길잡이 링크: .mix-note 의 자리와 글꼴, 경고색이 아닌 흐린 색 */
	.more-note {
		margin: 4px 0 0;
		font-family: var(--small-medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--small-medium-font-size, 13px);
		color: var(--gray-gray-600, #7c7c7c);
		text-align: center;
	}
	/* 링크는 쪼개지 않고 통째로 다음 줄로 넘긴다 */
	.more-note a {
		color: inherit;
		text-underline-offset: 3px;
		white-space: nowrap;
	}

	@page {
		size: A4;
		margin: 12mm;
	}
	@media print {
		/* 사이드바·레이아웃의 규칙은 컴포넌트 범위(.side-bar.svelte-…)라 !important 로 이긴다 */
		:global(.side-bar) {
			display: none !important;
		}
		:global(html),
		:global(body),
		:global(.screen),
		:global(.app) {
			min-width: 0 !important;
		}
		.report-page {
			padding: 0;
		}
		.controls,
		.retry-all,
		.tool-btn,
		.note-link,
		.more-note {
			display: none;
		}
		.card {
			box-shadow: none;
			break-inside: avoid;
		}
		.card.breakable {
			break-inside: auto;
		}
		/* 나뉘는 카드도 제목과 부제는 그 아래의 표·'없습니다'와 같은 쪽에(통계의 #328 과 같다) */
		.card.breakable > h2,
		.card.breakable > .subtitle {
			break-after: avoid;
		}
		.kpi-row {
			gap: 6px;
		}
		.kpi {
			padding: 10px 4px;
		}
		.kpi-value {
			font-size: 20px;
		}
	}
</style>
