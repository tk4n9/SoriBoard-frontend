<script>
	import { getContext, onDestroy, tick } from 'svelte';
	import { page } from '$app/stores';
	import { afterNavigate, goto } from '$app/navigation';
	import ChartCard from '$lib/components/stat/ChartCard.svelte';
	import DataTable from '$lib/components/stat/DataTable.svelte';
	import TableCard from '$lib/components/stat/TableCard.svelte';
	import PeriodSelect from '$lib/components/stat/PeriodSelect.svelte';
	import MemberSelect from '$lib/components/stat/MemberSelect.svelte';
	import { horizontalBarOption, countBarOption, eraPieOption } from '$lib/chartOptions.js';
	import { chartTheme } from '$lib/themeStore.js';
	import {
		placeholderText,
		rankCapNote,
		shareTable,
		topOf,
		oneGenreText,
		PERFORMER_EMPTY
	} from '$lib/statTable.js';
	import { WORKS_LIMIT, barItemIndex, previousCountLinks } from '$lib/statDrill.js';
	import { pageTitle, printViewText } from '$lib/statTitle.js';
	import { memberFileText, downloadName } from '$lib/statFileName.js';
	import { todayStamp } from '$lib/csv.js';
	import { downloadCsvTable, tableCsv } from '$lib/csvTable.js';
	import {
		ALL,
		CURRENT,
		CUSTOM,
		periodRangeText,
		currentSemesterRange,
		semesterLabel
	} from '$lib/statPeriod.js';
	import {
		semesterRangeOf,
		semesterOf,
		semesterIdOf,
		semesterBefore,
		timelineBucketName,
		timelineView,
		padRunning
	} from '$lib/statBucket.js';
	import {
		previousSemester,
		emptyViewChangeText,
		comparesWithPrevious,
		noPreviousPlaysText,
		rankChangeTable,
		firstIdSet,
		firstsTable,
		rankNotes,
		chartTieNote,
		mixTable,
		ongoingText,
		previousSpan,
		previousPeriodParams,
		semesterUpcoming,
		upcomingText
	} from '$lib/semesterReport.js';
	import { catalogHref } from '$lib/composerCatalog.js';
	import { gapNote } from '$lib/bucketGaps.js';
	import { scheduleView, scheduleTable } from '$lib/statSchedule.js';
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
	import {
		DEFAULT_KIND,
		catalogViewHref,
		composerVariants,
		duplicatesSearch,
		splitSpellings,
		splitSpellingNote,
		MUSIC_SPLIT_LEAD,
		firstSpellingSplits,
		firstSpellingNote,
		FIRST_SPELLING_LEAD,
		FIRST_MUSIC_LEAD,
		spellingNameOf,
		sameName,
		variantsLead,
		VARIANTS_SAME_NAME_LEAD
	} from '$lib/catalogSpelling.js';
	import {
		hasPeriodStart,
		firstsSubtitle,
		firstsEmptyText,
		firstsNoneText,
		firstWorksAllNewText,
		byCount,
		firstDayHref,
		workDateLinks
	} from '$lib/statFirsts.js';
	import {
		readTableView,
		writeTableView,
		tableViewHref,
		readFirstsByCount,
		writeFirstsByCount,
		firstsByCountHref,
		cardHref,
		readTableSorts,
		writeTableSorts,
		readToggledCards,
		writeToggledCards,
		readStatRequested,
		writeStatRequested,
		readStatWeekday,
		writeStatWeekday,
		readStatSlot,
		writeStatSlot,
		REQUESTED_LABEL
	} from '$lib/statQuery.js';
	import {
		failedCardNames,
		loadStatusText,
		withPreviousFailure,
		withFailedLines
	} from '$lib/statCards.js';
	import { ANSWERS_KEY, createAnswerCache } from '$lib/answerCache.js';
	import { clubShareText, previousShareText } from '$lib/statShare.js';
	import {
		readComposerId,
		readComposerPeriod,
		writeComposerPeriod,
		readComposerMember,
		writeComposerMember,
		composerPeriodParams,
		composerMemberParams,
		composerPeriodName,
		composerStatHref,
		composerReportHref,
		composerWorkHref,
		composerHistoryHref,
		composerRequestedHref,
		composerRankLinks,
		composerSemesterLinks,
		composerScheduleLinks,
		composerFactsParts,
		composerTimelineBucket,
		composerWorksTable,
		composerWorkName,
		composerWorksCsv,
		composerFirstsTable,
		composerIsWholeRecord,
		composerEmptyText,
		composerWholeDates,
		composerDayHref,
		composerHref,
		composerRankNote,
		composerIsClubNew,
		composerRankLead,
		composerPreviousRankLead,
		RANK_LIMIT
	} from '$lib/composerStats.js';
	import { weekdayText, slotText } from '$lib/playHistory.js';

	// 작곡가 한 명의 기록, 고른 기간·지기만(기본값은 전체 기간·전체 지기). 카드는 따로 불러오고,
	// 실패하면 그 카드에만 오류를 띄운다.
	$: composerId = readComposerId($page.params.id);

	// 기간과 지기는 URL에도 둔다(composerStats.js). 처음 열 때와 다른 작곡가로 옮겨 갈 때 URL에서 읽는다.
	let { period, start: customStart, end: customEnd } = readComposerPeriod($page.url.searchParams);
	let { userId, includeMentees } = readComposerMember($page.url.searchParams);
	// 신청곡만('true')·신청곡 제외('false')로 좁힌 보기(requested, 통계와 같은 키): 카드·클럽 몫·지난 학기·순위가
	// 모두 그것만 센다. '' 이면 신청곡 포함. 전체 기록 줄(loadWhole)과 표기 정리의 묶음은 지기처럼 거르지 않는다.
	let requested = readStatRequested($page.url.searchParams);
	// 요일 하나(weekday=5 는 토요일, 0 = 월 … 6 = 일, 통계와 같은 키)로 좁힌 보기: 신청곡처럼 모든 stats/ 요청이 그
	// 요일만 센다(전체 기록 줄은 빼고). '' 이면 모든 요일.
	let weekday = readStatWeekday($page.url.searchParams);
	const WEEKDAY_IDS = ['0', '1', '2', '3', '4', '5', '6']; // 요일 select 의 차례(월 … 일)
	// 타임 하나(slot=3 은 3타임, 통계와 같은 키)로 좁힌 보기: 요일처럼 모든 stats/ 요청이 그 타임만 센다(전체 기록
	// 줄은 빼고). 요일과 함께 고르면 둘 다 거른다. '' 이면 모든 타임.
	let slot = readStatSlot($page.url.searchParams);
	// 모든 차트 표로 보기(view=table, 통계와 같다): 누르면 모든 차트 카드가 표를 보인다. 카드의 '표로 보기'는 그 카드만 바꾼다.
	let allTables = readTableView($page.url.searchParams);
	// 표의 정렬(많이 튼 곡과 차트 카드의 표로 보기, DataTable)도 URL의 sort 에 둔다(statQuery.js): 곡을 열고
	// 뒤로 와도, 다시 불러오거나 링크로 열어도 같은 정렬이다. 카드 이름은 works·timeline·soloists·conductors·
	// orchestras·genres·weekdays·slots, 처음 튼 연주자·지휘자·오케스트라는 통계와 같은 first_players·
	// first_conductors·first_orchestras. 기간·지기를 바꿔도, 새 표에 그 이름의 열이 아직 없어도 남는다.
	// tableSortsKey 는 URL에 있는 값이다: 바뀔 때만 쓴다(처음 열 때는 쓰지 않는다).
	let tableSorts = readTableSorts($page.url.searchParams);
	let tableSortsKey = sortsKey(tableSorts);
	// 카드의 '표로 보기'로 페이지의 보기와 달리 둔 카드(URL의 toggled). 모든 차트 표로 보기를 누르면 비운다.
	let toggledCards = readToggledCards($page.url.searchParams);
	$: filter = {
		period,
		start: customStart,
		end: customEnd,
		userId,
		includeMentees,
		requested,
		weekday,
		slot
	};
	// 이번 학기 = 가장 최근 학기의 시작일부터 오늘까지(통계와 같다).
	const current = currentSemesterRange();

	// 받은 통계 응답을 2분 동안 기억한다(answerCache.js, 통계와 같다): 방금 본 기간·지기·견습 포함으로 돌아오면
	// 다시 묻지 않고 바로 그린다. 주소마다 composer_id 가 있으므로 다른 작곡가의 응답은 섞이지 않는다.
	// 통계의 레이아웃이 건네는 기억이라(stat/+layout.svelte) 통계·학기 결산에 갔다가 돌아와도 남아 있다.
	const answers = getContext(ANSWERS_KEY) ?? createAnswerCache();
	// 같은 주소의 응답이 기억에 있으면 그것을, 없으면 서버에 묻는다. 실패·취소된 요청은 넣지 않으므로
	// '다시 시도'(retry·retryWhole·retryPrevious)는 늘 서버에 묻는다. endpoint 는 오류 글에만 쓴다.
	async function cachedJson(url, endpoint, signal) {
		const kept = answers.get(url);
		if (kept !== undefined) return kept;
		const res = await fetch(url, { signal });
		if (!res.ok) throw new Error(`${endpoint} ${res.status}`);
		const json = await res.json();
		answers.set(url, json);
		return json;
	}
	// withMember 가 false 면 지기를 빼고 같은 기간 클럽 전체를 묻는다(KPI 칸의 클럽 몫, 통계와 같다).
	// signal 은 그 요청이 속한 보기의 것이다(cardAbort·previousAbort): 보기가 바뀌면 끊긴다.
	// extra 가 기간(start·end 또는 semester_id)을 주면 보기의 기간 대신 그것만 보낸다(앞 학기 요청, 통계와 같다).
	// 그 기간은 보기의 기간 자리에 둔다: 그 기간의 보기와 같은 주소라 기억한 응답(answers)을 함께 쓴다.
	// 신청곡 필터(requested)는 지기 뒤에 늘 붙인다(클럽 몫·견습·지기의 전체 기간·앞 학기 요청도 그것만 센다).
	// extra 의 requested 가 ''면 그 키를 빼고 묻는다(신청곡 포함의 수): '신청곡 포함해 보기'가 열 보기의 요약과
	// 같은 주소라 기억한 응답을 함께 쓴다. 요일(weekday)도 신청곡 뒤에 늘 붙인다. extra 의 weekday 가 ''면 그 키를
	// 빼고 묻는다(모든 요일의 수): '모든 요일에서 보기'가 열 보기의 요약과 같은 주소다. 타임(slot)도 요일 뒤에 늘
	// 붙이고, extra 의 slot 이 ''면 그 키를 뺀다.
	const PERIOD_KEYS = ['start', 'end', 'semester_id'];
	const getJson = async (endpoint, id, extra = {}, withMember = true, signal) => {
		const own = PERIOD_KEYS.filter((key) => key in extra);
		const params = new URLSearchParams({
			composer_id: id,
			...(own.length
				? Object.fromEntries(own.map((key) => [key, extra[key]]))
				: composerPeriodParams({ period, start: customStart, end: customEnd }, current)),
			...(withMember ? composerMemberParams({ userId, includeMentees }) : {}),
			...(requested ? { requested } : {}),
			...(weekday ? { weekday } : {}),
			...(slot ? { slot } : {}),
			...extra
		});
		if (extra.requested === '') params.delete('requested');
		if (extra.weekday === '') params.delete('weekday');
		if (extra.slot === '') params.delete('slot');
		return cachedJson(`/api/stats/${endpoint}?${params}`, endpoint, signal);
	};
	// 선곡 카드의 bucket: 여러 학기면 학기별, 한 학기면 월별. loadCards 가 정하고 '다시 시도'도 그대로 쓴다.
	// (filter 는 $: 라 기간을 바꾼 직후에는 아직 이전 값이다. getJson 처럼 기간 변수를 바로 쓴다.)
	const nextTimelineBucket = () =>
		composerTimelineBucket({ period, start: customStart, end: customEnd }, current);
	let timelineBucket = nextTimelineBucket();
	// 독주자·지휘자·오케스트라 차트의 길이. 이번 기간은 표로 보기·CSV에 모두 싣도록 백엔드의 상한(WORKS_LIMIT,
	// 100)까지 부르고, 앞 학기도 그만큼 불러 표의 지난 학기 칸에 상위 100 안의 순위를 그대로 적는다('23위', 통계와 같다).
	// 많이 튼 곡은 표뿐이므로 이 작곡가의 모든 곡을 부른다(limit=all, 앞 학기도).
	const LIMITS = { soloists: 10, conductors: 10, orchestras: 10 };
	const cardRequests = {
		summary: (id, signal) => getJson('summary', id, {}, true, signal),
		timeline: (id, signal) => getJson('timeline', id, { bucket: timelineBucket }, true, signal),
		works: (id, signal) => getJson('works', id, { limit: 'all' }, true, signal),
		soloists: (id, signal) => getJson('soloists', id, { limit: String(WORKS_LIMIT) }, true, signal),
		conductors: (id, signal) =>
			getJson('conductors', id, { limit: String(WORKS_LIMIT) }, true, signal),
		orchestras: (id, signal) =>
			getJson('orchestras', id, { limit: String(WORKS_LIMIT) }, true, signal),
		genres: (id, signal) => getJson('genres', id, {}, true, signal),
		// 요일별·타임별 선곡(통계와 같다). 요일을 골랐으면 요일별 선곡은, 타임을 골랐으면 타임별 선곡은 묻지 않는다(loadCards).
		weekdays: (id, signal) => getJson('weekdays', id, {}, true, signal),
		slots: (id, signal) => getJson('slots', id, {}, true, signal),
		firstWorks: (id, signal) => getJson('firsts', id, { kind: 'work' }, true, signal),
		// 처음 튼 연주자·지휘자·오케스트라(통계와 같다): 클럽에서 처음 튼 날이 이 기간에 들고, 이 보기에서 이
		// 작곡가의 곡을 함께 튼 대상. 독주자·지휘자·오케스트라 표의 지난 학기 칸('첫 선곡')도 이 답을 읽는다.
		firstPlayers: (id, signal) => getJson('firsts', id, { kind: 'player' }, true, signal),
		firstConductors: (id, signal) => getJson('firsts', id, { kind: 'conductor' }, true, signal),
		firstOrchestras: (id, signal) => getJson('firsts', id, { kind: 'orchestra' }, true, signal)
	};
	const CARD_KEYS = Object.keys(cardRequests);
	const FIRSTS_KEYS = ['firstWorks', 'firstPlayers', 'firstConductors', 'firstOrchestras'];
	// 처음 튼 곡·연주자·지휘자·오케스트라(stats/firsts)는 기간의 시작이 있을 때만 묻는다. 없으면 모두 '처음'이다(statFirsts.js).
	const asksFirsts = (p, s) =>
		hasPeriodStart({ period: p, start: p === CUSTOM ? s : current.start });

	let composer = null; // composers/<id>/: 이름, 출생 연도, 시대
	let notFound = false;
	let composerError = '';
	/** @type {Record<string, any>} */
	let data = {};
	/** @type {Record<string, boolean>} */
	let loading = Object.fromEntries(CARD_KEYS.map((key) => [key, true]));
	/** @type {Record<string, string>} */
	let errors = {};
	$: ({
		summary,
		timeline,
		works,
		soloists,
		conductors,
		orchestras,
		genres,
		weekdays,
		slots,
		firstWorks,
		firstPlayers,
		firstConductors,
		firstOrchestras
	} = data);

	// 백엔드가 적용했다고 돌려준 기간(filters). 기간이 바뀔 때 비운다.
	let appliedFilters = null;

	// 다른 작곡가나 기간으로 옮겨 가면 이전의 늦은 응답은 버린다.
	let generation = 0;
	let cardGeneration = 0;
	// 기간·지기가 바뀌면(cardGeneration 이 오르면) 이전 보기의 요청도 끊는다. 아직 브라우저에서 기다리던
	// 요청은 서버에 가지 않는다. 끊긴 요청의 catch 는 세대가 지난 것이라 아무것도 하지 않는다.
	// '다시 시도'는 세대를 그대로 두므로 지금의 signal 을 쓰고, 아무것도 끊지 않는다.
	let cardAbort = new AbortController();

	// 작곡가도 카드처럼 기억에서 먼저 찾는다: 돌아오면 첫 화면부터 이름·시대·탭 제목이 있다. 200 응답만 넣으므로
	// 404(없는 작곡가)와 실패는 다음에도 서버에 묻고, '다시 시도'도 늘 묻는다. 작곡가 정리에서 저장하면 비워진다.
	async function loadComposer(id, gen) {
		const url = `/api/composers/${id}`;
		const kept = answers.get(url);
		if (kept !== undefined) {
			composer = kept;
			return;
		}
		try {
			const res = await fetch(url);
			if (gen !== generation) return;
			if (res.status === 404) {
				notFound = true;
				stopViewRequests();
				return;
			}
			if (!res.ok) throw new Error(`composers ${res.status}`);
			const result = await res.json();
			answers.set(url, result);
			if (gen === generation) composer = result;
		} catch (e) {
			if (gen !== generation) return;
			console.error('작곡가 로딩 실패', e);
			composerError = '작곡가 정보를 불러오지 못했습니다.';
		}
	}

	// next: 이 세대의 응답(실패면 undefined)이 끝나면 부른다(아래 loadCards 의 시작 전인 학기).
	function loadCard(key, id, gen, next = undefined) {
		cardRequests[key](id, cardAbort.signal)
			.then((result) => {
				if (gen !== cardGeneration) return;
				data[key] = result;
				appliedFilters = result.filters;
				if (
					key === 'summary' &&
					result.total_plays === 0 &&
					(userId || requested || weekday || slot)
				) {
					if (userId && !includeMentees && !upcomingNow()) loadMenteeSummary(id, gen);
					if (!composerIsWholeRecord({ period, start: customStart, end: customEnd }))
						loadMemberWhole(id, gen);
					// 전체 기간·전체 지기면 그 수는 이미 있는 이 작곡가의 전체 기록(wholeSummary)이다.
					if (
						requested &&
						!upcomingNow() &&
						!composerIsWholeRecord({
							period,
							start: customStart,
							end: customEnd,
							userId,
							weekday,
							slot
						})
					)
						loadRequestedWide(id, gen);
					// 요일을 빼면 전체 기록이면(전체 기간·전체 지기·신청곡 포함·모든 타임) 그 수는 wholeSummary 다.
					if (
						weekday &&
						!upcomingNow() &&
						!composerIsWholeRecord({
							period,
							start: customStart,
							end: customEnd,
							userId,
							requested,
							slot
						})
					)
						loadWeekdayWide(id, gen);
					// 타임을 빼면 전체 기록이면(전체 기간·전체 지기·신청곡 포함·모든 요일) 그 수는 wholeSummary 다.
					if (
						slot &&
						!upcomingNow() &&
						!composerIsWholeRecord({
							period,
							start: customStart,
							end: customEnd,
							userId,
							requested,
							weekday
						})
					)
						loadSlotWide(id, gen);
				}
			})
			.catch((e) => {
				if (gen !== cardGeneration) return;
				console.error(`작곡가 통계 로딩 실패 (${key})`, e);
				errors[key] = '불러오지 못했습니다';
			})
			.finally(() => {
				if (gen !== cardGeneration) return;
				loading[key] = false;
				next?.(data[key]);
			});
	}

	// 기본값(전체 기간·전체 지기)이 아니면 처음·마지막 튼 날 칸 아래에 둘 이 작곡가의 전체 기록(기간·지기 없는
	// stats/summary). 카드가 아니다: loadCard 는 머리말의 기간(appliedFilters)을 응답의 filters 로 바꾼다.
	// 기간·지기와 상관없는 답이라 작곡가마다 한 번만 묻는다(wholeFor): 기간·지기를 바꿔도 줄은 그대로 있고,
	// 요청은 끊기지 않는다(wholeAbort 는 다른 작곡가로 옮겨 가거나 페이지를 떠날 때만 끊는다). 실패하면 wholeFor 를
	// 비워 다음 보기나 '다시 시도'가 다시 묻는다. 세대는 작곡가의 것(generation)이다.
	let wholeSummary = null;
	let wholeError = false;
	let wholeFor = null; // wholeSummary 에 든(또는 묻고 있는) 전체 기록의 작곡가 id
	let wholeAbort = new AbortController();
	async function loadWhole(id, gen) {
		try {
			const result = await cachedJson(
				`/api/stats/summary?composer_id=${id}`,
				'summary',
				wholeAbort.signal
			);
			if (gen === generation) wholeSummary = result;
		} catch (e) {
			if (gen !== generation) return;
			console.error('작곡가 통계 로딩 실패 (전체 기록)', e);
			wholeFor = null;
			wholeError = true;
		}
	}
	// 전체 기록 줄이 없는 보기(전체 기간·전체 지기)에서는 그 실패도 알리지 않는다. 다른 보기로 가면 다시 묻는다.
	$: wholeFailed = wholeError && !composerIsWholeRecord(filter);

	// KPI 칸 아래 순위 줄의 많이 튼 작곡가(composer_id 없는 stats/composers, 같은 기간·지기, 모든 작곡가).
	// 카드가 아니다: 실패하면 순위 줄 대신 KPI 칸 아래에 그렇다는 줄과 '다시 시도'를 둔다(rankFailed, 클럽 몫과
	// 같은 모양). 요약의 '다시 시도'도 함께 다시 부른다.
	let rank = null;
	let rankFailed = false;
	const RANK_FAILED = '많이 튼 작곡가 순위를 불러오지 못했습니다.';
	async function loadRank(gen) {
		rankFailed = false;
		try {
			const params = new URLSearchParams({
				...composerPeriodParams({ period, start: customStart, end: customEnd }, current),
				...composerMemberParams({ userId, includeMentees }),
				...(requested ? { requested } : {}),
				...(weekday ? { weekday } : {}),
				...(slot ? { slot } : {}),
				limit: String(RANK_LIMIT)
			});
			const result = await cachedJson(
				`/api/stats/composers?${params}`,
				'composers',
				cardAbort.signal
			);
			if (gen === cardGeneration) rank = result;
		} catch (e) {
			if (gen !== cardGeneration) return;
			console.error('많이 튼 작곡가 순위 로딩 실패', e);
			rankFailed = true;
		}
	}
	// 지기를 고르면 KPI 칸 아래에 같은 기간 클럽 전체가 이 작곡가를 튼 것 중 그 지기의 몫을 쓴다
	// ('클럽 52곡 중 75.0%', 통계와 같다). 지기를 뺀 같은 기간의 요약이다. 카드가 아니다: 실패하면 몫의 줄 대신
	// KPI 칸 아래에 그렇다는 줄과 '다시 시도'를 둔다(clubFailed, 통계와 같은 말). 요약의 '다시 시도'도 함께 다시 부른다.
	let clubSummary = null;
	let clubFailed = false;
	const CLUB_SHARE_FAILED = '클럽 전체 수치를 불러오지 못해 클럽 몫을 쓰지 못했습니다.';
	async function loadClubSummary(id, gen) {
		clubFailed = false;
		try {
			const result = await getJson('summary', id, {}, false, cardAbort.signal);
			if (gen === cardGeneration) clubSummary = result;
		} catch (e) {
			if (gen !== cardGeneration) return;
			console.error('작곡가 통계 로딩 실패 (클럽 요약)', e);
			clubFailed = true;
		}
	}
	// 견습 포함을 끄고 고른 지기가 이 기간에 이 작곡가를 튼 적이 없으면(요약의 총 선곡 0), 같은 지기를 견습 포함으로
	// 한 번 더 센다: 견습으로 들어간 타임에서 튼 곡이 있으면 빈 보기의 말에 '· 견습으로 100곡'과 '견습 포함해 보기'를
	// 단다(composerEmptyText, 학기 결산과 같다). 카드가 아니다: 실패하면 수만 없다(클럽 요약과 같다).
	let menteeSummary = null;
	// 아직 시작하지 않은 학기(머리말의 '시작 전')인가: 부르는 그때의 기간·학기 목록으로 잰다. 목록이 아직
	// 없으면(unsureNow) 모르므로 false 다: loadCards 가 목록이나 요약을 기다렸다가 순위·클럽 몫을 묻는다. 견습·신청곡
	// 포함 수는 요약이 0 일 때 부르므로, 그때도 목록이 없으면(요약이 먼저 왔거나 목록을 못 받았으면) 지금처럼 묻는다.
	const upcomingNow = () => !!upcomingText(semesterRangeOf(period, semesters), current.end);
	const unsureNow = () => ![CURRENT, ALL, CUSTOM].includes(period) && !semesters.length;
	// 학기 목록이 오면 부를 일: 받은 그때, 목록으로 부르는 앞 학기 요청보다 먼저 부른다(카드가 그 뒤에 서지 않게).
	/** @type {Array<() => unknown>} */
	const listWaiters = [];
	const whenList = (fn) => (semesters.length ? fn() : listWaiters.push(fn));
	$: if (semesters.length) for (const fn of listWaiters.splice(0)) fn();
	// 순위 줄·클럽 몫: 아직 시작하지 않은 학기면 쓰지 않으므로(빈 말도 클럽 수를 읽지 않는다) 묻지 않는다.
	function loadExtras(id, gen) {
		if (upcomingNow()) return;
		loadRank(gen);
		if (userId) loadClubSummary(id, gen);
	}
	async function loadMenteeSummary(id, gen) {
		try {
			const result = await getJson(
				'summary',
				id,
				{ include_mentees: 'true' },
				true,
				cardAbort.signal
			);
			if (gen === cardGeneration) menteeSummary = result;
		} catch (e) {
			if (gen === cardGeneration) console.error('작곡가 통계 로딩 실패 (견습 포함 요약)', e);
		}
	}
	// 고른 지기가(또는 신청곡 필터가 있으면 전체 지기가) 이 기간(전체 기간이 아닌)에 이 작곡가를 튼 적이 없으면 같은
	// 지기·견습 포함·신청곡 필터로 기간 없이 한 번 더 센다: '전체 기간에서 보기'가 열 수다. 빈 보기의 말에
	// '· 전체 기간 20곡'을 달고, 0 이면 그 단추를 두지 않는다(composerEmptyText). 전체 지기면 getJson 이 지기 키를
	// 붙이지 않는다. 빈 기간 값은 백엔드가 지정하지 않은 것으로 본다. 카드가 아니다: 실패하면 수만 없다.
	let memberWholeSummary = null;
	async function loadMemberWhole(id, gen) {
		try {
			const result = await getJson(
				'summary',
				id,
				{ semester_id: '', start: '', end: '' },
				true,
				cardAbort.signal
			);
			if (gen === cardGeneration) memberWholeSummary = result;
		} catch (e) {
			if (gen === cardGeneration)
				console.error('작곡가 통계 로딩 실패 (같은 지기·신청곡 필터의 전체 기간 요약)', e);
		}
	}
	// 신청곡만·신청곡 제외로 이 기간에 이 작곡가를 튼 적이 없으면(아직 시작하지 않은 학기가 아닐 때) 같은 기간·지기·
	// 견습 포함으로 신청곡 필터 없이 한 번 더 센다: '신청곡 포함해 보기'가 열 수다. 빈 보기의 말에 '· 신청곡 포함
	// 12곡'을 달고, 0 이면 그 단추를 두지 않는다(composerEmptyText). 그 보기의 요약과 같은 주소라(getJson) 단추를
	// 누르면 기억한 응답을 쓴다. 전체 기간·전체 지기면 묻지 않는다(wholeSummary). 카드가 아니다: 실패하면 수만 없다.
	let requestedWideSummary = null;
	async function loadRequestedWide(id, gen) {
		try {
			const result = await getJson('summary', id, { requested: '' }, true, cardAbort.signal);
			if (gen === cardGeneration) requestedWideSummary = result;
		} catch (e) {
			if (gen === cardGeneration)
				console.error('작곡가 통계 로딩 실패 (같은 기간·지기의 신청곡 포함 요약)', e);
		}
	}
	// 요일 하나로 이 기간에 이 작곡가를 튼 적이 없으면(아직 시작하지 않은 학기가 아닐 때) 같은 기간·지기·견습 포함·
	// 신청곡 필터로 요일 없이 한 번 더 센다: '모든 요일에서 보기'가 열 수다. 빈 보기의 말에 '· 모든 요일 12곡'을 달고,
	// 0 이면 그 단추를 두지 않는다(composerEmptyText). 그 보기의 요약과 같은 주소라(getJson) 단추를 누르면 기억한
	// 응답을 쓴다. 요일을 빼면 전체 기록이면 묻지 않는다(wholeSummary). 카드가 아니다: 실패하면 수만 없다.
	let weekdayWideSummary = null;
	async function loadWeekdayWide(id, gen) {
		try {
			const result = await getJson('summary', id, { weekday: '' }, true, cardAbort.signal);
			if (gen === cardGeneration) weekdayWideSummary = result;
		} catch (e) {
			if (gen === cardGeneration)
				console.error('작곡가 통계 로딩 실패 (같은 기간·지기·신청곡 필터의 모든 요일 요약)', e);
		}
	}
	// 타임 하나로 이 기간에 이 작곡가를 튼 적이 없으면(아직 시작하지 않은 학기가 아닐 때) 같은 기간·지기·견습 포함·
	// 신청곡·요일 필터로 타임 없이 한 번 더 센다: '모든 타임에서 보기'가 열 수다. 빈 보기의 말에 '· 모든 타임 12곡'을
	// 달고, 0 이면 그 단추를 두지 않는다(composerEmptyText). 그 보기의 요약과 같은 주소라(getJson) 단추를 누르면 기억한
	// 응답을 쓴다. 타임을 빼면 전체 기록이면 묻지 않는다(wholeSummary). 카드가 아니다: 실패하면 수만 없다.
	let slotWideSummary = null;
	async function loadSlotWide(id, gen) {
		try {
			const result = await getJson('summary', id, { slot: '' }, true, cardAbort.signal);
			if (gen === cardGeneration) slotWideSummary = result;
		} catch (e) {
			if (gen === cardGeneration)
				console.error(
					'작곡가 통계 로딩 실패 (같은 기간·지기·신청곡·요일 필터의 모든 타임 요약)',
					e
				);
		}
	}
	// 지난 학기에 이 작곡가의 선곡이 없으면(previousEmpty) 바로 위 줄이 이미 말하므로 '(지난 학기에는 틀지 않음)'을
	// 붙이지 않는다.
	// 지난 학기와 견주는 보기(previousSummary)에서 클럽이 이 작곡가를 이 기간에 처음 틀었으면(전체 기록의 처음 튼 날이
	// 기간 시작 이후) 그 자리에 '(첫 선곡)'을 붙인다: 첫머리가 여는 통계의 표에서 그 행이 그렇게 말한다.
	$: rankNote = composerRankNote(
		rank,
		composerId,
		summary?.total_plays,
		previousEmpty ? null : previousRank,
		previousSummary ? composerIsClubNew(wholeSummary, rank) : false
	);
	// 줄의 첫머리(많이 튼 작곡가 3위)는 통계의 그 표로 가는 링크다. 그 표(100행)에 없는 '140위'는 글 그대로 둔다.
	$: rankLead = composerRankLead(rank, composerId);
	$: previousRankLead = composerPreviousRankLead(previousRank, composerId);
	// 첫머리 뒤의 나머지. 그것이 ' (지난 학기 5위)'로 시작하면 괄호 안의 그 글도 링크다(previousStatLink).
	$: rankRest = rankNote.slice(rankLead.length);
	$: previousPart = ` (${previousRankLead})`;
	$: previousLinked =
		Boolean(previousRankLead && previousStatLink) && rankRest.startsWith(previousPart);

	// 카드만 다시 부른다(기간이나 지기가 바뀌면 작곡가 정보는 그대로다).
	function loadCards() {
		const id = readComposerId($page.params.id);
		const gen = ++cardGeneration;
		cardAbort.abort();
		cardAbort = new AbortController();
		data = {};
		errors = {};
		appliedFilters = null;
		rank = null;
		rankFailed = false;
		clubSummary = null;
		clubFailed = false;
		menteeSummary = null;
		memberWholeSummary = null;
		requestedWideSummary = null;
		weekdayWideSummary = null;
		slotWideSummary = null;
		timelineBucket = nextTimelineBucket();
		loading = Object.fromEntries(CARD_KEYS.map((key) => [key, Boolean(id)]));
		loadPreviousSummary();
		if (!id || notFound) return;
		const firsts = asksFirsts(period, customStart);
		if (!firsts) for (const key of FIRSTS_KEYS) loading[key] = false;
		// 요일 하나를 골랐으면 요일별 선곡은 그 요일 100%뿐이라 묻지 않는다(카드는 그 말만 보인다, 통계와 같다).
		// 타임 하나를 골랐으면 타임별 선곡도 그렇다.
		if (weekday) loading.weekdays = false;
		if (slot) loading.slots = false;
		const keys = CARD_KEYS.filter(
			(key) =>
				(!FIRSTS_KEYS.includes(key) || firsts) &&
				(key !== 'weekdays' || !weekday) &&
				(key !== 'slots' || !slot)
		);
		// 아직 시작하지 않은 학기면 요약만 먼저 묻는다: 선곡이 0 이면(빈 보기는 요약만 읽는다) 다른 카드는 묻지
		// 않고, 선곡이 있거나 요약이 실패하면 그때 지금처럼 부른다. 그동안 카드는 불러오는 중이다.
		// 학기 목록이 아직 없으면(링크·새로 고침·뒤로) 목록과 요약 가운데 먼저 오는 쪽을 따른다: 목록이 먼저 와
		// 시작한 학기면 요약을 기다리지 않는다. 순위·클럽 몫도 함께 기다린다(빈 보기도 읽으므로 0 이어도 묻는다).
		if (upcomingNow() || unsureNow()) {
			const rest = keys.filter((key) => key !== 'summary');
			let decided = false;
			const decide = (ask) => {
				if (decided || gen !== cardGeneration) return;
				decided = true;
				if (ask) for (const key of rest) loadCard(key, id, gen);
				else for (const key of rest) loading[key] = false;
				loadExtras(id, gen);
			};
			if (unsureNow()) whenList(() => !upcomingNow() && decide(true));
			loadCard('summary', id, gen, (answer) => decide(answer?.total_plays !== 0));
		} else {
			for (const key of keys) loadCard(key, id, gen);
			loadExtras(id, gen);
		}
		// filter 는 아직 이전 값일 수 있으므로 기간·지기 변수를 바로 쓴다(nextTimelineBucket 과 같다).
		if (
			!composerIsWholeRecord({
				period,
				start: customStart,
				end: customEnd,
				userId,
				requested,
				weekday,
				slot
			}) &&
			wholeFor !== id
		) {
			wholeFor = id;
			wholeError = false;
			loadWhole(id, generation);
		}
	}

	// '다시 시도': 그 카드만 지금 기간으로 다시 부른다. cardGeneration 은 그대로 두어 다른 카드의 요청을
	// 살리고, 그 사이 기간이나 작곡가를 바꾸면 이 요청의 늦은 응답도 버린다.
	// 단추는 사라지므로, 단추에 있던 포커스는 먼저 target(많이 튼 곡은 그 section, 글줄은 h1)으로 옮긴다.
	let heading;
	function retry(key, e, target) {
		if (e && document.activeElement === e.currentTarget) target?.focus();
		loading[key] = true;
		errors[key] = '';
		loadCard(key, composerId, cardGeneration);
		if (key === 'summary' && clubFailed) loadClubSummary(composerId, cardGeneration);
		if (key === 'summary' && rankFailed) loadRank(cardGeneration);
	}
	// 클럽 몫의 '다시 시도': 클럽의 요약만 같은 cardGeneration 으로 다시 부른다(단추는 사라지므로 포커스는 h1 으로).
	function retryClub(e) {
		if (document.activeElement === e.currentTarget) heading?.focus();
		loadClubSummary(composerId, cardGeneration);
	}
	// 순위의 '다시 시도': 순위만 같은 cardGeneration 으로 다시 부른다(retryClub 과 같다).
	function retryRank(e) {
		if (document.activeElement === e.currentTarget) heading?.focus();
		loadRank(cardGeneration);
	}
	function retryWhole(e) {
		if (document.activeElement === e.currentTarget) heading?.focus();
		reloadWhole();
	}
	function reloadWhole() {
		wholeFor = composerId;
		wholeError = false;
		loadWhole(composerId, generation);
	}
	function retryComposer(e) {
		if (document.activeElement === e.currentTarget) heading?.focus();
		reloadComposer();
	}
	function reloadComposer() {
		composerError = '';
		loadComposer(composerId, generation);
	}
	// '모두 다시 시도'(통계와 같다): 실패한 카드를 모두 한 번에, 카드의 '다시 시도'처럼 다시 부른다(불러온 카드는
	// 그대로). 실패한 작곡가 정보·지난 학기 수치·전체 기록·클럽 몫·순위도 제 단추처럼 함께 부른다. 요약이 실패했으면
	// 클럽 몫·순위의 줄이 없고(clubShareFailed, rankLineFailed) 요약의 '다시 시도'가 그 둘을 함께 부르므로 두 번
	// 부르지 않는다. 줄은 누르자마자 사라지므로 포커스를 h1 으로 옮긴다(retryComposer 와 같다).
	function retryAll() {
		heading?.focus();
		if (composerError) reloadComposer();
		if (previousShownFailed) reloadPrevious();
		if (wholeFailed) reloadWhole();
		if (clubShareFailed) loadClubSummary(composerId, cardGeneration);
		if (rankLineFailed) loadRank(cardGeneration);
		for (const key of CARD_KEYS.filter((key) => errors[key])) retry(key);
	}
	// 빈 기간에서 기간만 전체 기간으로 넓힌다. 기간 select 로 고른 것과 같다(단추가 사라지므로 포커스는 h1 으로)
	function widenPeriod(e) {
		if (document.activeElement === e.currentTarget) heading?.focus();
		period = ALL;
		onPeriodChange();
	}
	// 고른 지기가 이 작곡가를 튼 적이 없을 때 지기만 전체 지기로 넓힌다(견습 포함도 끈다). 지기 select 로
	// 전체 지기를 고른 것과 같고 기간은 그대로다(단추가 사라지므로 포커스는 h1 으로).
	function widenMember(e) {
		if (document.activeElement === e.currentTarget) heading?.focus();
		userId = null;
		includeMentees = false;
		applyMember();
	}
	// 빈 보기에서 신청곡 필터만 푼다. 신청곡 select 로 신청곡 포함을 고른 것과 같다(단추가 사라지므로 포커스는 h1 으로).
	function widenRequested(e) {
		if (document.activeElement === e.currentTarget) heading?.focus();
		requested = '';
		applyMember();
	}
	// 빈 보기에서 요일 필터만 푼다. 요일 select 로 모든 요일을 고른 것과 같다(단추가 사라지므로 포커스는 h1 으로).
	// 타임은 그대로다(타임은 widenSlot 이 푼다).
	function widenWeekday(e) {
		if (document.activeElement === e.currentTarget) heading?.focus();
		weekday = '';
		applyMember();
	}
	// 빈 보기에서 타임 필터만 푼다. 타임 select 로 모든 타임을 고른 것과 같다(단추가 사라지므로 포커스는 h1 으로).
	function widenSlot(e) {
		if (document.activeElement === e.currentTarget) heading?.focus();
		slot = '';
		applyMember();
	}
	// 고른 지기가 견습으로만 이 작곡가를 튼 빈 보기에서 견습 포함을 켠다. 지기 옆 '견습 포함'을 누른 것과 같다
	// (단추가 사라지므로 포커스는 h1 으로).
	function widenMentees(e) {
		if (document.activeElement === e.currentTarget) heading?.focus();
		includeMentees = true;
		applyMember();
	}

	// 표기 정리의 묶음(catalog/duplicates/, 전체 기간·전체 지기): 모든 작곡가에 같으므로 종류마다(작곡가,
	// 독주자, 지휘자, 오케스트라) 처음 한 번만 부르고 둔다(다른 작곡가로 옮겨 가거나 기간·지기를 바꿔도 다시
	// 부르지 않는다). 작곡가 묶음은 제목 아래 '표기만 다른 이름' 줄에, 나머지는 많이 튼 독주자·지휘자·오케스트라에
	// 한 묶음의 표기가 둘 이상 들면 그 카드의 줄에 알린다(통계와 같다). 많이 튼 곡은 작품 번호가 같은 곡
	// (kind=music, 한 작곡가 안의 묶음)으로 같다. 못 받은 종류만 줄을 두지 않는다. 묶음은 cachedJson 으로 부르므로
	// 통계 안의 다른 페이지가 방금 받은 종류는 다시 묻지 않는다.
	/** @type {Record<string, any>} */
	let duplicates = {};
	let duplicatesAsked = false;
	async function loadDuplicates(kind) {
		try {
			const groups = await cachedJson(
				`/api/catalog/duplicates${duplicatesSearch(kind)}`,
				'catalog/duplicates'
			);
			// 나란히 부르므로, 받은 뒤의 duplicates 에 더한다(await 앞에서 펼치면 먼저 온 종류를 덮는다).
			duplicates = { ...duplicates, [kind]: groups };
		} catch (e) {
			console.error(`표기만 다른 이름 로딩 실패 (${kind})`, e);
		}
	}
	function loadAllDuplicates() {
		duplicatesAsked = true;
		['composer', 'player', 'conductor', 'orchestra', 'music'].forEach(loadDuplicates);
	}
	$: variants = composerVariants(duplicates.composer, composerId);
	// 다른 행이 이 작곡가와 이름까지 같을 수 있다(이름은 유일하지 않다): 모두 그러면 머리가 '이름이 같은 항목',
	// 섞였으면 그 행에 '(같은 이름)'.
	$: variantsOwnName = spellingNameOf(duplicates.composer, composerId);
	$: variantsHead = variantsLead(variants, variantsOwnName, DEFAULT_KIND);
	$: variantRows = variants.map((row) => ({
		...row,
		same: variantsHead !== VARIANTS_SAME_NAME_LEAD && sameName(row.name, variantsOwnName)
	}));
	$: soloistSplit = splitSpellingNote(splitSpellings(duplicates.player, soloists));
	$: conductorSplit = splitSpellingNote(splitSpellings(duplicates.conductor, conductors));
	$: orchestraSplit = splitSpellingNote(splitSpellings(duplicates.orchestra, orchestras));
	// 곡 이름은 표처럼 작곡가 이름 없이(작곡가를 아직 못 받았으면 응답의 이름 그대로).
	$: worksSplit = splitSpellingNote(
		splitSpellings(
			duplicates.music,
			works && composer
				? {
						...works,
						items: works.items.map((item) => ({ ...item, name: composerWorkName(item, composer) }))
					}
				: works
		),
		2,
		MUSIC_SPLIT_LEAD
	);
	// 카드의 줄: 상위 N위 줄 뒤에 표기 줄을 ' · '로 잇고, 표기 줄이 있으면 그 종류의 표기 정리로 잇는다.
	const withSplit = (capNote, split) => [capNote, split].filter(Boolean).join(' · ');
	const splitLink = (split, kind) =>
		split ? { href: catalogViewHref('', kind), text: '표기 정리' } : null;

	function loadAll() {
		const id = readComposerId($page.params.id);
		const gen = ++generation;
		composer = null;
		notFound = !id;
		composerError = '';
		if (id) loadComposer(id, gen);
		if (id && !duplicatesAsked) loadAllDuplicates();
		// 전체 기록은 작곡가마다 묻는다: 이전 작곡가의 것은 비우고 그 요청은 끊는다.
		wholeAbort.abort();
		wholeAbort = new AbortController();
		wholeSummary = null;
		wholeError = false;
		wholeFor = null;
		loadCards();
	}
	// 처음 열 때와, 같은 페이지에서 다른 작곡가로 옮겨 갈 때: 기간·지기도 URL에서 다시 읽는다.
	// 기간이나 지기를 바꿔 이 페이지가 URL을 고친 goto 는 건너뛴다(onPeriodChange·onMemberChange 가 이미 불러왔다).
	afterNavigate((navigation) => {
		if (navigation.type === 'goto' && navigation.from?.params?.id === navigation.to?.params?.id) {
			return;
		}
		({ period, start: customStart, end: customEnd } = readComposerPeriod($page.url.searchParams));
		({ userId, includeMentees } = readComposerMember($page.url.searchParams));
		requested = readStatRequested($page.url.searchParams);
		weekday = readStatWeekday($page.url.searchParams);
		slot = readStatSlot($page.url.searchParams);
		allTables = readTableView($page.url.searchParams);
		const firsts = readFirstsByCount($page.url.searchParams);
		firstWorksByCount = firstWorksByCountKey = firsts.works;
		firstComposersByCount = firsts.composers;
		tableSorts = readTableSorts($page.url.searchParams);
		tableSortsKey = sortsKey(tableSorts);
		toggledCards = readToggledCards($page.url.searchParams);
		loadAll();
	});

	// 표로 보기도 URL에 둔다. 다시 불러오지 않는다(같은 작곡가의 goto 는 afterNavigate 가 건너뛴다).
	// 모든 카드를 다시 맞추므로(카드의 단추는 페이지 값이 바뀔 때까지만) 카드마다 바꾼 것(toggled)은 비운다.
	function toggleAllTables() {
		allTables = !allTables;
		toggledCards = [];
		goto(viewUrl(), { replaceState: true, keepFocus: true, noScroll: true });
	}
	// 카드의 '표로 보기'(ChartCard 의 tabletoggle, 새 값): 페이지의 보기와 달라졌으면 toggled 에 넣고, 같아졌으면 뺀다.
	/**
	 * @param {string} key
	 * @param {boolean} shown
	 */
	function toggleCard(key, shown) {
		const others = toggledCards.filter((k) => k !== key);
		toggledCards = shown !== allTables ? [...others, key] : others;
		goto(viewUrl(), { replaceState: true, keepFocus: true, noScroll: true });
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
		goto(viewUrl(), { replaceState: true, keepFocus: true, noScroll: true });
	}

	// 지금 보기를 모두 적은 URL(기간·지기·신청곡·요일·타임, 표로 보기, 처음 튼 많이 튼 순, 표의 정렬, 카드의 표로 보기).
	// 모두 적는다: 링크의 학기와 지기가 모두 목록에 없으면 두 select 가 같은 작업 안에서 change 를 보내는데
	// (학기·지기 목록을 기억에서 바로 받을 때), 그때 $page.url 은 앞의 goto 를 아직 반영하지 않았으므로 한쪽만
	// 적으면 뒤의 goto 가 앞의 고침을 되돌린다. 기간을 바꿔 새 표가 정렬을 풀 때도 같다.
	function viewUrl() {
		const url = new URL($page.url);
		writeComposerPeriod(url.searchParams, { period, start: customStart, end: customEnd });
		writeComposerMember(url.searchParams, { userId, includeMentees });
		writeStatRequested(url.searchParams, requested);
		writeStatWeekday(url.searchParams, weekday);
		writeStatSlot(url.searchParams, slot);
		writeTableView(url.searchParams, allTables);
		writeFirstsByCount(url.searchParams, {
			composers: firstComposersByCount,
			works: firstWorksByCount
		});
		writeTableSorts(url.searchParams, tableSorts);
		writeToggledCards(url.searchParams, toggledCards);
		return url;
	}
	// 기간이 바뀌면 URL을 바꾼다. 히스토리를 쌓지 않고, 포커스·스크롤도 그대로 둔다.
	function onPeriodChange() {
		goto(viewUrl(), { replaceState: true, keepFocus: true, noScroll: true });
		loadCards();
	}
	// 지기도 같다(링크의 지기가 목록에 없어 전체 지기로 되돌릴 때도 MemberSelect 가 change 를 보낸다).
	function onMemberChange(e) {
		({ userId, includeMentees } = e.detail);
		applyMember();
	}
	// 신청곡만·신청곡 제외를 고르면 기간·지기처럼 모든 카드를 다시 부른다(통계와 같다).
	function onRequestedChange(e) {
		requested = e.currentTarget.value;
		applyMember();
	}
	// 요일도 같다(통계와 같다). 모든 요일('')이면 URL에서 뺀다.
	function onWeekdayChange(e) {
		weekday = e.currentTarget.value;
		applyMember();
	}
	// 타임도 같다(통계와 같다). 모든 타임('')이면 URL에서 뺀다.
	function onSlotChange(e) {
		slot = e.currentTarget.value;
		applyMember();
	}
	function applyMember() {
		goto(viewUrl(), { replaceState: true, keepFocus: true, noScroll: true });
		loadCards();
	}
	let userName = ''; // 고른 지기의 이름(MemberSelect)

	// PeriodSelect 가 불러온 학기 목록(최신순): 학기별 선곡의 학기를 그 학기(semester_id)로 연다.
	// 못 받으면 날짜로 연다.
	let semesters = [];

	// 기간이 목록의 학기면 총 선곡·타임·신청곡·곡 칸 아래에 바로 앞 학기와 견준 줄을 둔다(통계와 같다).
	// 앞 학기의 요약은 같은 작곡가·지기·견습 포함으로 카드와 함께 부르고, 실패하면 줄이 없다.
	// 많이 튼 독주자·지휘자·오케스트라 표에는 앞 학기 상위 WORKS_LIMIT 목록에서의 순위를 붙인다(통계와 같다).
	// 많이 튼 곡 표에는 앞 학기에 튼 횟수를 붙인다(앞 학기의 모든 곡, limit=all: 없는 곡은 0).
	// 장르별 분포 표에는 앞 학기의 비율과 변화를 붙인다(통계와 같다).
	// 처음 튼 곡·연주자·지휘자·오케스트라의 부제에는 앞 학기에 처음 튼 수를 붙인다(통계와 같다).
	// 실패하면 그 표는 지금과 같다. 앞 학기의 요청이 하나라도 실패하면 KPI 칸 아래에 그 학기를 밝히고,
	// 실패한 요청만 다시 부르게 한다(통계와 같다).
	let previousSummary = null;
	let previousClubSummary = null; // 지기를 고르면: 앞 학기 클럽 전체의 이 작곡가 요약(지난 학기의 몫)
	/** @type {Record<string, any>} 앞 학기의 독주자·지휘자·오케스트라 목록(LIMITS 의 키) */
	let previousRanks = {};
	let previousWorks = null; // 앞 학기의 곡 목록
	let previousGenres = null; // 앞 학기의 장르별 분포
	let previousWeekdays = null; // 앞 학기의 요일별·타임별 선곡(scheduleView 로 채운 것, 통계와 같다)
	let previousSlots = null;
	let previousFirstWorks = null; // 앞 학기에 처음 튼 곡
	let previousFirstPlayers = null; // 앞 학기에 처음 튼 연주자·지휘자·오케스트라
	let previousFirstConductors = null;
	let previousFirstOrchestras = null;
	let previousRank = null; // 앞 학기의 많이 튼 작곡가(순위 줄의 '지난 학기 3위')
	let previousRankFailed = false; // 그 요청이 실패했다(지난 학기 오류 줄에 함께 든다)
	let previousAsked = null; // 마지막으로 부른 앞 학기 id(없으면 null)
	let previousTarget = null; // 마지막으로 부른 앞 학기
	// 진행 중인 학기면 앞 학기의 첫날부터 같은 날수만큼(통계와 같다, previousSpan). 끝난 학기면 null(학기 전체).
	/** @type {{ start: string, end: string } | null} */
	let previousSpanRange = null;
	let previousComposerId = null; // 그때의 작곡가(다시 시도도 같은 작곡가로 부른다)
	let previousGeneration = 0; // 이전 보기의 늦은 응답은 버린다.
	let previousAbort = new AbortController(); // 이전 보기의 요청은 끊는다(cardAbort 와 같다).
	// 페이지를 떠나면 아직 기다리던 통계 요청을 끊는다(다음 페이지의 요청이 그 뒤에 서지 않게). 세대를 먼저
	// 올려 끊긴 요청의 catch 가 기간이 바뀔 때처럼 조용하다.
	// 없는 작곡가(404)도 같다: 그 보기가 시작한 카드·순위·클럽 몫·견습·전체 기록·지난 학기 요청은 보여 줄 데가
	// 없으므로 끊는다. 표기 묶음·학기·지기 목록은 통계의 다른 페이지가 기억에서 다시 쓰므로 그대로 둔다.
	function stopViewRequests() {
		++generation;
		++cardGeneration;
		++previousGeneration;
		cardAbort.abort();
		previousAbort.abort();
		wholeAbort.abort();
	}
	onDestroy(stopViewRequests);
	/** @type {string[]} 실패한 앞 학기 요청(엔드포인트). KPI 칸 아래에 다시 시도와 함께 알린다. */
	let previousFailed = [];
	// 이번 학기는 id 가 아닌 날짜 범위라, 그 시작일의 학기보다 앞선 가장 최근 학기와 견준다(statBucket.js).
	const previousOf = (p, list) => {
		if (p === CURRENT) return semesterBefore(semesterOf(current.start), list);
		const chosen = list.find((s) => String(s.id) === p);
		// 아직 시작하지 않은 학기는 견줄 것이 없다: 앞 학기(진행 중인 학기 전체)를 부르지 않는다(가장 오래된
		// 학기와 같다). current.end 는 처음 연 날이다(머리말의 upcoming 과 같다).
		return chosen && !semesterUpcoming(chosen, current.end) ? previousSemester(chosen, list) : null;
	};
	const previousRequests = {
		summary: { apply: (result) => (previousSummary = result) },
		// 지기를 고를 때만: 지기를 뺀 앞 학기 클럽 전체(withMember: false). 지난 학기의 몫을 잰다.
		clubSummary: {
			endpoint: 'summary',
			withMember: false,
			apply: (result) => (previousClubSummary = result)
		},
		works: {
			apply: (result) => (previousWorks = result),
			extra: { limit: 'all' }
		},
		genres: { apply: (result) => (previousGenres = result) },
		weekdays: { apply: (result) => (previousWeekdays = scheduleView(result, 'weekday')) },
		slots: { apply: (result) => (previousSlots = scheduleView(result, 'slot')) },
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
					extra: { limit: String(WORKS_LIMIT) }
				}
			])
		)
	};
	async function askPrevious(endpoint) {
		const gen = previousGeneration;
		const { signal } = previousAbort;
		// 기록이 endpoint 를 밝히면 그것을 부른다(처음 튼 곡은 firsts). 실패 목록에는 기록의 키를 둔다.
		const {
			apply,
			extra = {},
			endpoint: path = endpoint,
			withMember = true
		} = previousRequests[endpoint];
		try {
			// extra 의 기간(같은 기간이면 start·end, 아니면 semester_id)이 보기의 기간을 대신하고 지기는 그대로다.
			const result = await getJson(
				path,
				previousComposerId,
				{ ...extra, ...previousPeriodParams(previousSpanRange, previousTarget) },
				withMember,
				signal
			);
			if (gen === previousGeneration) apply(result);
		} catch (e) {
			if (gen === previousGeneration) {
				console.error(`작곡가 통계 로딩 실패 (지난 학기 ${endpoint})`, e);
				previousFailed = [...previousFailed, endpoint];
			}
		}
	}
	// 순위 줄의 지난 학기 자리: loadRank 처럼 composer_id 없이 묻는다(getJson 은 늘 composer_id 를 붙이므로
	// previousRequests 에 둘 수 없다). 같은 지기, 기간만 앞 학기. 실패하면 previousRankFailed 로 지난 학기 오류
	// 줄을 함께 쓰고, 그 '다시 시도'가 이것도 다시 부른다(순위 줄이 보일 때만, previousRankMissing). 파라미터는
	// loadRank 의 순서(기간, 지기, limit)로 둔다: 그 학기로 옮겨 가면 순위 줄이 같은 주소라 기억한 응답을 쓴다.
	async function loadPreviousRank(gen) {
		try {
			const params = new URLSearchParams({
				...previousPeriodParams(previousSpanRange, previousTarget),
				...composerMemberParams({ userId, includeMentees }),
				...(requested ? { requested } : {}),
				...(weekday ? { weekday } : {}),
				...(slot ? { slot } : {}),
				limit: String(RANK_LIMIT)
			});
			const result = await cachedJson(
				`/api/stats/composers?${params}`,
				'composers',
				previousAbort.signal
			);
			if (gen === previousGeneration) previousRank = result;
		} catch (e) {
			if (gen !== previousGeneration) return;
			console.error('지난 학기 많이 튼 작곡가 순위 로딩 실패', e);
			previousRankFailed = true;
		}
	}
	async function loadPreviousSummary() {
		const id = readComposerId($page.params.id);
		++previousGeneration;
		previousAbort.abort();
		previousAbort = new AbortController();
		const previous = previousOf(period, semesters);
		previousAsked = previous?.id ?? null;
		previousTarget = previous;
		// current.end 는 처음 연 날이다(머리말의 ongoing 과 같다).
		previousSpanRange = previousSpan(
			period === CURRENT ? current : semesterRangeOf(period, semesters),
			previous,
			current.end
		);
		previousComposerId = id;
		previousFailed = [];
		previousSummary = null;
		previousClubSummary = null;
		previousRanks = {};
		previousWorks = null;
		previousGenres = null;
		previousWeekdays = null;
		previousSlots = null;
		previousFirstWorks = null;
		previousFirstPlayers = null;
		previousFirstConductors = null;
		previousFirstOrchestras = null;
		previousRank = null;
		previousRankFailed = false;
		// 없는 작곡가면 학기 목록이 늦게 와도 앞 학기를 묻지 않는다. 다른 작곡가로 옮겨 가면 loadCards 가 다시 부른다.
		if (!previous || !id || notFound) return;
		await Promise.allSettled([
			...Object.keys(previousRequests)
				.filter((key) => key !== 'clubSummary' || userId)
				.filter((key) => key !== 'weekdays' || !weekday)
				.filter((key) => key !== 'slots' || !slot)
				.map(askPrevious),
			loadPreviousRank(previousGeneration)
		]);
	}
	// 지난 학기 수치의 '다시 시도': 실패한 요청만 같은 previousGeneration 으로 다시 부른다. 새로 올리면 아직
	// 오지 않은 첫 요청의 응답까지 버려진다. 단추는 사라지므로 포커스는 h1 으로 옮긴다(retryComposer 와 같다).
	function retryPrevious(e) {
		if (document.activeElement === e.currentTarget) heading?.focus();
		return reloadPrevious();
	}
	function reloadPrevious() {
		const failed = previousFailed;
		const rankAgain = previousRankFailed;
		previousFailed = [];
		previousRankFailed = false;
		return Promise.allSettled([
			...failed.map(askPrevious),
			...(rankAgain ? [loadPreviousRank(previousGeneration)] : [])
		]);
	}
	// 링크로 연 학기는 학기 목록이 온 뒤에야 앞 학기를 안다. 기간·지기·작곡가가 바뀔 때는 loadCards 가
	// 이미 불렀으므로, 앞 학기가 마지막으로 부른 것과 다를 때만 부른다.
	$: previousId = previousOf(period, semesters)?.id ?? null;
	$: if (previousId !== previousAsked) loadPreviousSummary();
	// 지기를 골랐는데 이 작곡가의 곡을 튼 적이 없는 기간: KPI 칸에 클럽 몫 줄과 '0 · 지난 학기 0'을 쓰지 않는다.
	$: individualEmpty = !!userId && summary?.total_plays === 0;
	// 지난 학기에 이 작곡가의 선곡이 없으면(이 기간에는 있고) 칸마다 '지난 학기 0'과 '(지난 학기 0.0%)'를 쓰지
	// 않고 KPI 칸 아래 한 줄로 알린다(통계와 같다). 불러오는 중·실패·앞 학기 없음(null)에는 지금 그대로다.
	$: previousEmpty = previousSummary?.total_plays === 0 && summary?.total_plays > 0;
	$: noPreviousPlays = previousEmpty
		? noPreviousPlaysText({
				label: previousTarget ? semesterLabel(previousTarget) : '',
				subject: userId ? 'memberComposer' : 'composer',
				partial: !!previousSpanRange,
				// 지난 학기도 같은 요일·타임으로 셌으므로 그것을 말한다('…이 작곡가의 토요일 3타임 선곡이 없습니다.', 통계와 같다).
				era: [weekdayName, slotName].filter(Boolean).join(' '),
				requested
			})
		: '';
	// 칸마다 { diff: '+3', before: '지난 학기 9' }. 앞 학기가 없거나 아직 없으면 null.
	const CHANGE_KEYS = [
		'total_plays',
		'sessions',
		'requested',
		'works',
		'players',
		'conductors',
		'orchestras'
	];
	$: changes = Object.fromEntries(
		CHANGE_KEYS.map((key) => {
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

	// 지기를 고르면 총 선곡·타임·신청곡 칸에 클럽 몫 줄(통계와 같다). 앞 학기가 있으면 끝 괄호에 그 학기의 몫
	// ('(지난 학기 40.0%)'). 불러오는 중이거나 실패했거나 클럽이 튼 것이 없으면 그 부분은 ''이다.
	$: showShares = !!userId && !individualEmpty;
	$: clubShares = showShares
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
	// 클럽의 요약이 실패하면 몫의 줄 대신 KPI 칸 아래에 그렇다고 쓴다. 요약이 실패했으면 그 '다시 시도'가 함께
	// 부르므로 두지 않고, 빈 보기(몫의 줄이 없다)에도 두지 않는다.
	$: clubShareFailed = clubFailed && showShares && !!summary;
	// 순위가 실패하면 순위 줄 대신 그렇다고 쓴다. 빈 보기(순위 줄이 없다)와 요약이 실패했을 때(그 '다시 시도'가
	// 함께 부른다)는 두지 않는다. 지난 학기의 순위는 순위 줄이 보일 때만 지난 학기 오류 줄에 든다(빠진 것이 그
	// 줄의 괄호뿐이므로).
	$: rankLineFailed = rankFailed && summary?.total_plays > 0;
	$: previousRankMissing = previousRankFailed && !!rankNote;
	$: previousShownFailed = previousFailed.length > 0 || previousRankMissing;

	$: title = composer ? composer.name : composerError ? `작곡가 #${composerId}` : '작곡가';
	// 머리말 기간: 백엔드가 돌려준 범위. 아직 없으면 보낼 범위로 짐작한다(학기는 학기 목록의 연도·학기로).
	$: semesterRange = semesterRangeOf(period, semesters);
	// 고른 학기가 아직 진행 중이면 '진행 중 · 2026-11-01까지', 시작 전이면 '시작 전 · 2027-03-01부터'
	// (학기 결산과 같다). current.end 는 처음 연 날이다.
	$: ongoing = ongoingText(semesterRange, current.end);
	$: upcoming = upcomingText(semesterRange, current.end);
	$: periodText = appliedFilters
		? periodRangeText(appliedFilters)
		: period === CURRENT
			? periodRangeText(current)
			: period === ALL
				? '전체 기간'
				: period === CUSTOM
					? periodRangeText({ start: customStart, end: customEnd })
					: periodRangeText(semesterRange);
	// 직접 지정을 고르면 입력란에 지금 보이는 기간을 채운다(전체 기간이면 이번 학기).
	$: shownRange =
		appliedFilters && (appliedFilters.start || appliedFilters.end)
			? { start: appliedFilters.start ?? '', end: appliedFilters.end ?? '' }
			: semesterRange ?? current;
	// 기간의 이름('2025-2학기', '이번 학기'). 학기 목록이 아직 없으면 머리말의 기간.
	$: periodName = composerPeriodName(filter, semesters) || periodText;
	// 고른 지기의 이름(목록을 못 받았으면 '지기 #id'), 견습 포함이면 '+견습'. 전체 지기면 ''.
	$: memberText = memberFileText({ userId, name: userName, includeMentees });
	// 신청곡만·신청곡 제외의 이름(통계와 같은 말). 신청곡 포함이면 ''. 지기 뒤에 둔다.
	$: requestedName = REQUESTED_LABEL[requested] ?? '';
	// 고른 요일의 이름('토요일', 통계와 같은 말). 모든 요일이면 ''. 신청곡 뒤에 둔다.
	$: weekdayName = weekdayText(weekday);
	// 고른 타임의 이름('3타임', 통계와 같은 말). 모든 타임이면 ''. 요일 뒤에 둔다.
	$: slotName = slotText(slot);
	// 탭 제목과 내려받는 파일 이름에 작곡가와, 기본값이 아닌 기간·지기를 넣는다(이름을 못 받았으면 '작곡가 #id').
	// 없는 작곡가면 '찾을 수 없음 · 작곡가'(기간·지기 없이: 고르기도 없다).
	$: tabTitle =
		!composerId || notFound
			? pageTitle('찾을 수 없음', '작곡가')
			: pageTitle(
					composer?.name,
					period === ALL ? '' : periodName,
					memberText,
					requestedName,
					weekdayName,
					slotName,
					'작곡가'
				);
	// 종이에만: 머리말의 날짜 뒤에 학기 이름과 지기(전체 지기면 빼고, 차트 부제와 같다).
	// 화면에서는 기간·지기 고르기가 말한다. 타임은 학기 결산의 머리말처럼 그 시각까지('3타임 · 13:40~15:35');
	// 시각을 모르면(학기마다 다르다) '3타임'.
	$: printView = pageTitle(
		printViewText(filter, semesters, memberText),
		requestedName,
		weekdayName,
		slotTipName(slotName, slotHourList)
	);
	// 머리말의 '바로크 · 1685년생': 시대는 그 시대의 작곡가 정리로 가는 링크(ERAS 밖이면 글자)
	$: facts = composerFactsParts(composer);
	$: fileTag = [
		composer ? composer.name : `작곡가 #${composerId}`,
		period === ALL ? '' : periodText,
		memberText,
		requestedName,
		weekdayName,
		slotName
	];
	$: subtitleFor = (envelope) =>
		envelope
			? [
					periodName,
					memberText,
					requestedName,
					weekdayName,
					slotName,
					`총 ${envelope.total_plays.toLocaleString('ko-KR')}곡`
				]
					.filter(Boolean)
					.join(' · ')
			: '';
	// 제목과 표의 머리글은 응답이 적용한 bucket 을 따른다(늦은 응답이 다른 이름으로 보이지 않게).
	$: shownBucket = timeline?.filters?.bucket ?? timelineBucket;
	$: timelineTitle = `${timelineBucketName(shownBucket)} 선곡`;
	// 진행 중인 기간이면 첫 달(주·학기)부터 오늘이 든 달까지, 빈 달은 0 으로 잇는다(statBucket.js).
	// 막대·표·CSV·링크가 모두 이 답을 읽는다.
	$: shownTimeline = timeline && padRunning(timeline, current.end);
	$: timelineData = shownTimeline && timelineView(shownTimeline, current.end);
	// 선곡이 없어 빠진 달·학기 수(bucketGaps.js), 원래 라벨로 센다.
	$: timelineGapNote = shownTimeline && gapNote(shownBucket, shownTimeline.labels);
	$: timelineOpt =
		timelineData &&
		countBarOption(timelineData, timelineTitle, subtitleFor(timeline), { theme: $chartTheme });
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
	$: genreOpt =
		genres && eraPieOption(genres, '장르별 분포', subtitleFor(genres), { theme: $chartTheme });
	// 표로 보기와 CSV 저장은 같은 표다(순위·이름·횟수, 학기를 고르면 지난 학기).
	// 이 기간에 클럽에서 처음 튼 행은 지난 학기 칸에 '첫 선곡'(처음 튼 연주자·지휘자·오케스트라 카드의 답,
	// 통계와 같다). 그 카드가 불러오는 중이거나 실패했으면 '없음' 그대로이고 표에 오류는 없다.
	$: soloistTable =
		soloists &&
		rankChangeTable(
			soloists,
			previousRanks.soloists,
			'연주자',
			WORKS_LIMIT,
			firstIdSet(firstPlayers)
		);
	$: conductorTable =
		conductors &&
		rankChangeTable(
			conductors,
			previousRanks.conductors,
			'지휘자',
			WORKS_LIMIT,
			firstIdSet(firstConductors)
		);
	$: orchestraTable =
		orchestras &&
		rankChangeTable(
			orchestras,
			previousRanks.orchestras,
			'오케스트라',
			WORKS_LIMIT,
			firstIdSet(firstOrchestras)
		);
	// 장르는 장르·횟수·비율(학기를 고르면 지난 학기·변화까지, 통계와 같다).
	$: genreTable =
		genres &&
		(previousGenres ? mixTable(genres, previousGenres, '장르') : shareTable(genres, '장르'));
	// 이 기간의 선곡이 모두 한 장르이고 지난 학기에 다른 장르도 없으면 100% 한 조각 대신 이 말을 보인다
	// (oneGenreText). 지난 학기를 견주면 그 답이 오거나 실패한 뒤에야 정한다: 말이 보였다가 차트로 바뀌지 않게.
	$: genreOnly =
		previousAsked === null || previousGenres || previousFailed.includes('genres')
			? oneGenreText(genres, previousGenres)
			: '';
	// 요일별·타임별 선곡(통계와 같다): 빈 요일·타임은 0 막대(statSchedule.js). 표는 요일·타임 순이고 타임 수·
	// 타임당 곡을 더한다. 학기를 고르면 지난 학기·변화까지(지난 학기에 선곡이 없으면 worksTable 처럼 두지 않는다).
	// 요일 하나를 골랐으면(?weekday=) 요일별 선곡은 그 요일 100%뿐이라 묻지도 그리지도 않고 이 말을 보인다.
	// 타임별 선곡은 그대로 그 요일의 타임들을 센다.
	$: weekdayOnly = weekdayName
		? `${weekdayName}만 보고 있습니다 · 비율은 모든 요일에서 보입니다`
		: '';
	// 타임 하나를 골랐으면(?slot=) 타임별 선곡도 그렇다(요일별 선곡은 그대로 그 타임의 요일들을 센다).
	$: slotOnly = slotName ? `${slotName}만 보고 있습니다 · 비율은 모든 타임에서 보입니다` : '';
	$: weekdayView = scheduleView(weekdays, 'weekday');
	// 기간이 한 학기(목록에 있는 이번 학기, 고른 학기)면 타임별 선곡은 그 학기의 마지막 타임까지 그리고, 툴팁과
	// 표의 시각 열이 각 타임의 시각을 적는다(slotHours.js, 통계와 같다). 전체 기간·직접 지정·목록에 없는 이번 학기는
	// 그 기간에 걸친 학기들의 시각이 모두 같을 때만 그 시각을 쓰고, 다르면 카드 아래에 그렇다고 적는다(spanSlotHours).
	$: slotSemesterId =
		period === CURRENT ? semesterIdOf(semesterOf(current.start), semesters) : period;
	$: slotSemester = semesters.find((s) => String(s.id) === slotSemesterId);
	// 한 학기가 아닌 기간의 범위: 시각(spanSlotHours)과 타임 select 의 타임 수(spanSlotCount)가 같은 학기들을 본다.
	$: spanRange =
		!slotSemester && [ALL, CUSTOM, CURRENT].includes(period)
			? period === CUSTOM
				? { start: customStart, end: customEnd }
				: period === ALL
					? { start: '', end: '' }
					: current
			: null;
	$: spanHours = spanRange
		? spanSlotHours(semesters, spanRange, current.end)
		: { hours: null, differ: false };
	$: slotHourList = slotHours(slotSemester) ?? spanHours.hours;
	// 타임 select 의 타임들: 한 학기면 그 학기의 타임 수까지, 아니면 기간에 걸친, 시작한 학기들 가운데 가장 많은 타임
	// 수까지(통계와 같은 slotChoices·spanSlotCount; 겹치는 학기가 없으면 학기 목록의 가장 많은 수). 그보다 큰 고른
	// 타임(?slot=9)도 둔다.
	$: slotOptions = slotChoices(
		semesters,
		slotSemester,
		slot,
		spanRange ? spanSlotCount(semesters, spanRange, current.end) : 0
	);
	$: slotView = withSlotHours(scheduleView(slots, 'slot'), slotHourList);
	$: weekdayOpt =
		weekdayView &&
		countBarOption(weekdayView, '요일별 선곡', subtitleFor(weekdayView), { theme: $chartTheme });
	$: slotOpt =
		slotView &&
		countBarOption(slotView, '타임별 선곡', subtitleFor(slotView), {
			tipNames: slotView.tipNames,
			theme: $chartTheme
		});
	$: weekdayTable =
		weekdayView && scheduleTable(weekdayView, '요일', previousEmpty ? null : previousWeekdays);
	// 지난 학기에 없던 타임(지난 학기의 타임 수를 넘는 타임)은 지난 학기·변화 칸이 '—'다(slotHours.js, 통계와 같다).
	$: slotTable =
		slotView &&
		slotHoursTable(
			withoutPreviousSlots(
				scheduleTable(slotView, '타임', previousEmpty ? null : previousSlots),
				previousOf(period, semesters)
			),
			slotView,
			slotHourList
		);
	// 지난 학기에 이 작곡가의 선곡이 없으면(previousEmpty) KPI 칸 아래 줄이 이미 말하므로 0뿐인 지난 학기 칸을 두지 않는다.
	$: worksTable =
		works &&
		works.items.length > 0 &&
		composerWorksTable(works, composer, previousEmpty ? null : previousWorks);
	// 곡 타일의 숫자가 이 카드의 표를 연다(통계의 KPI 숫자와 같다): 카드로 스크롤해 표(없으면 카드)에 포커스를 둔다.
	let worksCard;
	// 연주자·지휘자·오케스트라 타일의 숫자는 많이 튼 독주자·지휘자·오케스트라 카드의 표를 연다(통계와 같다).
	// 카드는 선곡이 있는 보기에만 있으므로 부를 때 ?. 로 부른다.
	let cards = {};
	async function openWorks() {
		await tick();
		worksCard?.scrollIntoView({ block: 'start' });
		(worksCard?.querySelector('.table-scroll') ?? worksCard)?.focus({ preventScroll: true });
	}
	// 많이 튼 곡의 CSV 저장: 차트 카드(ChartCard)처럼, 표가 보일 때만 그 곡들을 받는다.
	$: canExportWorks = Boolean(worksTable) && !loading.works && !errors.works;
	function exportWorksCsv() {
		if (!canExportWorks) return;
		// 표와 같이, previousEmpty 이면 지난 학기 칸 없이 저장한다.
		const csv = composerWorksCsv(works, composer, previousEmpty ? null : previousWorks);
		downloadCsvTable(
			downloadName(['통계', '많이 튼 곡', fileTag, todayStamp()], 'csv'),
			csv.headers,
			csv.rows
		);
	}
	// 링크는 모두 같은 기간·지기를 연다. 곡 이름은 그 곡의 선곡 기록으로 간다.
	$: worksLinks = works ? works.items.map((item) => composerWorkHref(item.id, filter)) : [];
	// 처음·마지막 날 → 그 하루, 그 곡의 선곡 기록(지기 없이: 날짜가 클럽 전체 기준이다).
	// 지난 학기 칸의 횟수(1 이상) → 그 횟수를 센 앞 학기(진행 중이면 같은 기간, previousStatLink 와 같다)의 그 곡 선곡 기록.
	$: previousWorksFilter = previousTarget
		? previousSpanRange
			? { ...filter, period: CUSTOM, ...previousSpanRange }
			: { ...filter, period: String(previousTarget.id), start: '', end: '' }
		: null;
	$: worksDateLinks = works
		? {
				...workDateLinks(works.items),
				...(previousWorksFilter && !previousEmpty
					? previousCountLinks(
							worksTable,
							works.items,
							(item) => composerWorkHref(item.id, previousWorksFilter),
							`${
								previousSpanRange
									? `지난 학기 같은 기간(${periodRangeText(previousSpanRange)})`
									: `지난 학기(${semesterLabel(previousTarget)})`
							}의 이 곡 선곡 기록 보기`
						)
					: {})
			}
		: {};
	// 처음 튼 곡의 '많이 튼 순'(TableCard, 통계와 같다). 기간·지기를 바꿔도 남는다. 표와 링크는 같은 보이는 목록에서 만든다.
	// 통계처럼 URL의 by_count=works 에 둔다. 누를 때만 URL에 쓴다:
	// firstWorksByCountKey 는 URL에 있는 값이고, afterNavigate 가 둘을 함께 URL에서 읽는다.
	let firstWorksByCount = readFirstsByCount($page.url.searchParams).works;
	// 처음 튼 작곡가의 by_count=composers 는 이 페이지가 쓰지 않고, 통계로 돌려주려고 URL과 링크에 잇기만 한다.
	let firstComposersByCount = readFirstsByCount($page.url.searchParams).composers;
	let firstWorksByCountKey = firstWorksByCount;
	// 머리말의 통계 링크(같은 기간·지기, 모든 차트 표로 보기와 처음 튼 많이 튼 순까지). 순위 줄의 링크도 이것에 #composers 를 붙인다.
	$: statLink = statLinkOf(filter, allTables, firstComposersByCount, firstWorksByCount);
	// 머리말의 학기 결산(통계의 reportLink 와 같은 링크). 기간·지기와 '많이 튼 순'을 바로 따른다.
	$: reportLink = composerReportHref(filter, {
		composers: firstComposersByCount,
		works: firstWorksByCount
	});
	// 순위 줄의 '지난 학기 5위'는 같은 지기·표시로 그 앞 학기(previousTarget)의 통계를 연다(#composers 는 마크업에서).
	// 진행 중인 학기면 그 순위를 센 같은 기간(previousSpanRange)을 직접 지정으로 연다(통계의 지난 학기 칸과 같다).
	// previousTarget 은 반응 블록 안(loadPreviousSummary)에서 바뀌어 이 줄을 다시 부르지 않으므로, 늦게 오는
	// previousRank(그 학기의 순위, 순위 줄의 글)와 함께 다시 만든다.
	$: previousStatLink =
		previousRank && previousTarget
			? statLinkOf(
					previousSpanRange
						? { ...filter, period: CUSTOM, ...previousSpanRange }
						: { ...filter, period: String(previousTarget.id), start: '', end: '' },
					allTables,
					firstComposersByCount,
					firstWorksByCount
				)
			: '';
	/**
	 * @param {typeof filter} f
	 * @param {boolean} tables
	 * @param {boolean} composersByCount
	 * @param {boolean} worksByCount
	 */
	function statLinkOf(f, tables, composersByCount, worksByCount) {
		return firstsByCountHref(tableViewHref(composerStatHref(f), tables), {
			composers: composersByCount,
			works: worksByCount
		});
	}
	$: if (firstWorksByCount !== firstWorksByCountKey) {
		firstWorksByCountKey = firstWorksByCount;
		syncFirstWorksByCount();
	}
	function syncFirstWorksByCount() {
		goto(viewUrl(), { replaceState: true, keepFocus: true, noScroll: true });
	}
	$: shownFirstWorks = firstWorksByCount ? byCount(firstWorks) : firstWorks;
	// 처음 튼 곡의 표 아래 줄(통계와 같다): 작품 번호가 같은 곡이 먼저 튼 적이 있을 수 있는 곡, 보이는 순서대로
	// 2곡까지. 이름은 표처럼 이 작곡가를 뺀다: 목록의 곡은 composerFirstsTable 처럼, 다른 곡은 '이 작곡가 - '로
	// 시작하면 그 앞을 뺀다(다른 표기의 작곡가 아래에 든 곡은 '작곡가 - 곡' 그대로). 작곡가를 아직 못 받았으면
	// 받은 이름 그대로.
	$: firstWorkSpelling = firstSpellingNote(
		firstSpellingSplits(
			duplicates.music,
			shownFirstWorks && composer
				? {
						items: shownFirstWorks.items.map((item) => ({
							...item,
							name: composerWorkName({ ...item, composer_id: composer.id }, composer)
						}))
					}
				: shownFirstWorks
		).map((row) =>
			composer && row.variant.name.startsWith(`${composer.name} - `)
				? {
						...row,
						variant: { ...row.variant, name: row.variant.name.slice(`${composer.name} - `.length) }
					}
				: row
		),
		2,
		FIRST_MUSIC_LEAD,
		'곡'
	);
	$: firstWorkLinks = shownFirstWorks
		? shownFirstWorks.items.map((item) => composerWorkHref(item.id, filter))
		: [];
	// 처음 튼 날마다: 그 날 처음 튼 선곡(지기 없이, statFirsts.js 의 firstDayHref). 보이는 순서의 행마다.
	$: firstWorkDayLinks = shownFirstWorks
		? shownFirstWorks.items.map((item) => firstDayHref('work', item.id, item.first_played))
		: [];
	$: firstsAsked = asksFirsts(period, customStart);
	// 처음 튼 카드의 부제 앞머리: 이 보기(기간·지기·신청곡·요일·타임)
	$: firstsLabel = [periodName, memberText, requestedName, weekdayName, slotName]
		.filter(Boolean)
		.join(' · ');
	// 처음 튼 연주자·지휘자·오케스트라(받은 순서 그대로, 통계와 같다): 이름은 이 보기에서 이 작곡가의 곡을 그
	// 대상과 튼 선곡 기록(많이 튼 독주자의 막대와 같다), 처음 튼 날은 그 날 그 대상의 선곡(지기 없이).
	$: firstPlayerLinks = composerRankLinks(composerId, 'soloists', firstPlayers, filter);
	$: firstConductorLinks = composerRankLinks(composerId, 'conductors', firstConductors, filter);
	$: firstOrchestraLinks = composerRankLinks(composerId, 'orchestras', firstOrchestras, filter);
	const firstPerformerDayLinks = (firsts, kind) =>
		firsts ? firsts.items.map((item) => firstDayHref(kind, item.id, item.first_played)) : [];
	$: firstPlayerDayLinks = firstPerformerDayLinks(firstPlayers, 'player');
	$: firstConductorDayLinks = firstPerformerDayLinks(firstConductors, 'conductor');
	$: firstOrchestraDayLinks = firstPerformerDayLinks(firstOrchestras, 'orchestra');
	const firstDayTitle = '이 날 처음 튼 선곡 보기';
	// 표 아래 줄(통계와 같다): 다른 표기가 먼저 튼 적이 있을 수 있는 대상, 보이는 순서대로 3까지.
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
	// 세 카드가 모두 불러왔고(불러오는 중도 실패도 없이) 모두 비었으면 카드 대신 한 줄(statFirsts.js 의
	// firstsNoneText, 통계와 같다). 한 작곡가에서는 흔한 경우다. 지난 학기 부분은 카드마다의 빈 문구와 같은
	// 앞 학기 목록이다(previousEmpty 면 KPI 칸 아래 줄이 이미 말한다).
	$: performerFirstsNone = ['firstPlayers', 'firstConductors', 'firstOrchestras'].every(
		(key) => !loading[key] && !errors[key] && data[key]?.items.length === 0
	);
	$: performerFirstsNoneText = firstsNoneText('연주자·지휘자·오케스트라가', [
		{ label: '연주자', unit: '명', previous: previousEmpty ? null : previousFirstPlayers },
		{ label: '지휘자', unit: '명', previous: previousEmpty ? null : previousFirstConductors },
		{ label: '오케스트라', unit: '곳', previous: previousEmpty ? null : previousFirstOrchestras }
	]);
	// 처음 튼 곡도 불러왔고(불러오는 중도 실패도 없이) 비었으면 카드 대신 한 줄(#447 의 통계와 같다): 그 카드의
	// 빈 문구, 또는 연주자·지휘자·오케스트라도 모두 비었으면 넷을 합친 한 줄(그때 아래 줄은 없다).
	$: firstWorksNone =
		!loading.firstWorks && !errors.firstWorks && data.firstWorks?.items.length === 0;
	$: firstWorksNoneText = performerFirstsNone
		? firstsNoneText('곡도 연주자·지휘자·오케스트라도', [
				{ label: '곡', unit: '곡', previous: previousEmpty ? null : previousFirstWorks },
				{ label: '연주자', unit: '명', previous: previousEmpty ? null : previousFirstPlayers },
				{ label: '지휘자', unit: '명', previous: previousEmpty ? null : previousFirstConductors },
				{
					label: '오케스트라',
					unit: '곳',
					previous: previousEmpty ? null : previousFirstOrchestras
				}
			])
		: firstsEmptyText('처음 튼 곡', '곡', previousEmpty ? null : previousFirstWorks);
	// 처음 튼 곡과 요약이 모두 불러왔고(불러오는 중도 실패도 없이) 이 기간에 튼 곡이 모두 처음 튼 곡이면 카드 대신
	// 한 줄(statFirsts.js 의 firstWorksAllNewText): 처음 튼 곡 표가 위의 많이 튼 곡 표를 되풀이할 뿐이다.
	// 수가 다르거나 없으면 null(카드가 그대로 있다). 연주자·지휘자·오케스트라는 클럽 전체의 처음이라 그대로 둔다.
	$: firstWorksAllNew =
		!loading.firstWorks && !errors.firstWorks && !loading.summary && !errors.summary
			? firstWorksAllNewText(data.firstWorks, summary?.works)
			: null;
	// 독주자·지휘자·오케스트라는 이 작곡가의 곡을 그 사람(악단)과 튼 선곡 기록으로 간다(표의 이름, 차트의 막대).
	$: soloistLinks = composerRankLinks(composerId, 'soloists', soloists, filter);
	$: conductorLinks = composerRankLinks(composerId, 'conductors', conductors, filter);
	$: orchestraLinks = composerRankLinks(composerId, 'orchestras', orchestras, filter);
	// 학기·달마다 그 학기·달에 이 작곡가의 곡을 튼 선곡 기록으로 간다(기간 밖의 날짜는 뺀다).
	$: semesterLinks = composerSemesterLinks(composerId, shownTimeline, semesters, filter);
	// 요일·타임의 막대와 표로 보기의 횟수는 그 요일(?weekday=)·타임(?slot=)에 이 작곡가의 곡을 튼 선곡 기록으로
	// 간다(같은 기간·지기·신청곡, 요일을 골랐으면 그 요일도). 표는 그 행의 순서다. 0곡인 막대·행은 링크가 없다.
	$: weekdayLinks = composerScheduleLinks(composerId, weekdayView, 'weekday', filter);
	$: slotLinks = composerScheduleLinks(composerId, slotView, 'slot', filter);
	$: weekdayRowLinks = weekdayTable
		? composerScheduleLinks(
				composerId,
				weekdayView,
				'weekday',
				filter,
				weekdayTable.rows.map((row) => row[0])
			)
		: [];
	$: slotRowLinks = slotTable
		? composerScheduleLinks(
				composerId,
				slotView,
				'slot',
				filter,
				slotTable.rows.map((row) => row[0])
			)
		: [];
	// 막대의 dataIndex 는 뒤집힌 순서다(horizontalBarOption). 학기별·월별 선곡은 뒤집지 않는다.
	// 독주자·지휘자·오케스트라 차트는 응답의 앞 LIMITS 개만 그리므로, 그만큼의 링크를 넘긴다.
	function openBar(links, e, reversed = true) {
		const i = e.detail.dataIndex;
		const href = links[reversed ? barItemIndex(i, links.length) : i];
		if (href) goto(href);
	}
	// 처음·마지막 날짜는 기간·지기와 상관없이 그 곡의 전체 기록 기준이다(stats/works).
	$: worksSubtitle = works
		? subtitleFor(works) +
			(period === ALL && !userId && !requested && !weekday && !slot
				? ''
				: ' · 처음·마지막은 전체 기록 기준')
		: '';
	$: count = (v) => (v == null ? '—' : v.toLocaleString('ko-KR'));
	// 처음·마지막 튼 날 칸 아래의 '전체 기록 YYYY-MM-DD'(전체 기간·전체 지기면 null).
	$: wholeDates = composerWholeDates(filter, wholeSummary);
	// 머리글의 선곡 기록 링크와 총 선곡 숫자는 같은 목록(이 작곡가, 같은 기간·지기)을 연다.
	$: historyLink = composerHistoryHref(composerId, [], filter);
	// 신청곡 숫자는 그중 신청곡만 연다.
	$: requestedLink = composerRequestedHref(composerId, filter);
	// 처음·마지막 튼 날의 날짜는 그날 이 작곡가의 선곡 기록을 연다(같은 지기). 전체 기록 줄의 날짜는 지기 없이 연다.
	// 날짜가 없으면 '' 이라 링크 없이 글자 그대로다.
	$: firstDayLink = composerDayHref(composerId, summary?.date_start, filter);
	$: lastDayLink = composerDayHref(composerId, summary?.date_end, filter);
	$: wholeFirstLink = composerDayHref(composerId, wholeSummary?.date_start);
	$: wholeLastLink = composerDayHref(composerId, wholeSummary?.date_end);
	// 기간에 이 작곡가의 선곡이 없을 때 카드 대신 보이는 말. 화면 낭독기의 로드 상태도 같은 말을 한다.
	// 지기를 골랐으면 같은 기간 클럽 전체의 수를 붙이고 '전체 지기에서 보기'를 둔다(클럽도 0 이면 두지 않는다).
	// 견습으로 들어간 타임에서 튼 곡이 있으면(menteeSummary) 그 수와 '견습 포함해 보기'를 먼저 둔다.
	// 전체 기간이 아니면 '전체 기간에서 보기'가 열 수(전체는 이 작곡가의 전체 기록 wholeSummary, 개인은 같은 지기의
	// memberWholeSummary)를 그 사이에 넣고, 0 이면 그 단추를 두지 않는다. 아직 시작하지 않은 학기면 '아직 시작하지
	// 않은 학기입니다'라고 하고 지기·견습 단추를 두지 않는다(선곡 기록과 같다).
	// 신청곡 필터가 있으면 전체 지기도 wholeSummary(거르지 않은 전체 기록) 대신 같은 필터로 센 memberWholeSummary 를
	// 쓴다. 그 수를 불러오는 동안이나 실패하면 수 없이 단추만 보인다. 요일을 골랐을 때도 같다(같은 요일로 센 수).
	// 신청곡 필터가 있으면 '신청곡 포함해 보기'가 열 수(전체 기간·전체 지기면 전체 기록 wholeSummary, 아니면 같은
	// 기간·지기·견습의 requestedWideSummary)를 첫 말 바로 뒤에 넣고, 0 이면 그 단추를 두지 않는다.
	// 요일을 골랐으면 '모든 요일에서 보기'가 열 수(요일을 빼면 전체 기록이면 wholeSummary, 아니면 같은 기간·지기·
	// 견습·신청곡 필터의 weekdayWideSummary)를 그보다도 먼저 넣고, 0 이면 그 단추를 두지 않는다.
	// 타임을 골랐으면 그 이름을 요일 뒤에 넣고, 모든 수를 같은 타임으로 센다. '모든 타임에서 보기'가 열 수(타임을 빼면
	// 전체 기록이면 wholeSummary, 아니면 같은 기간·지기·견습·신청곡·요일 필터의 slotWideSummary)를 모든 요일 수 뒤,
	// 신청곡 포함 수 앞에 넣고, 0 이면 그 단추를 두지 않는다.
	$: emptyState = composerEmptyText(
		{
			period,
			start: customStart,
			end: customEnd,
			userId,
			includeMentees,
			upcoming: !!upcoming,
			requested,
			weekday,
			slot
		},
		clubSummary?.total_plays,
		menteeSummary?.total_plays,
		userId || requested || weekday || slot
			? memberWholeSummary?.total_plays
			: wholeSummary?.total_plays,
		composerIsWholeRecord({ period, start: customStart, end: customEnd, userId, weekday, slot })
			? wholeSummary?.total_plays
			: requestedWideSummary?.total_plays,
		composerIsWholeRecord({ period, start: customStart, end: customEnd, userId, requested, slot })
			? wholeSummary?.total_plays
			: weekdayWideSummary?.total_plays,
		composerIsWholeRecord({
			period,
			start: customStart,
			end: customEnd,
			userId,
			requested,
			weekday
		})
			? wholeSummary?.total_plays
			: slotWideSummary?.total_plays
	);
	// 화면 낭독기에 알릴 로드 상태(통계와 같다): 작곡가 정보나 카드를 불러오는 동안과 작곡가를 찾을 수 없을 때는
	// 비우고, 다 끝나면 실패한 카드의 이름(페이지 순서)이나 다 불러왔음을, 선곡이 없는 기간이면 그 말을 한다.
	// 처음 튼 곡을 묻지 않으면 loading·errors 가 없어 이름에 들지 않는다.
	$: cardNames = [
		['summary', '요약'],
		['timeline', timelineTitle],
		['works', '많이 튼 곡'],
		['soloists', '많이 튼 독주자'],
		['conductors', '많이 튼 지휘자'],
		['orchestras', '많이 튼 오케스트라'],
		['genres', '장르별 분포'],
		['weekdays', '요일별 선곡'],
		['slots', '타임별 선곡'],
		['firstWorks', '처음 튼 곡'],
		['firstPlayers', '처음 튼 연주자'],
		['firstConductors', '처음 튼 지휘자'],
		['firstOrchestras', '처음 튼 오케스트라']
	];
	// 실패한 카드의 이름(불러오는 동안은 비어 있다). 둘 이상이면 '모두 다시 시도' 줄을 보인다(하나면 카드의 단추로
	// 족하다, 통계와 같다). 줄은 카드 위 '모든 차트 표로 보기'의 줄에 있어 선곡이 없는 기간에는 보이지 않는다.
	$: failedNames = failedCardNames(loading, errors, cardNames);
	$: retryAllShown = failedNames.length >= 2;
	// 지난 학기 수치가 실패했다는 말은 KPI 칸 아래 줄과 같은 조건으로 붙인다. 작곡가 정보(KPI 칸 위)와
	// 전체 기록(그 아래)이 실패했다는 말도 화면의 줄과 같은 조건으로, 페이지 순서대로 앞뒤에 붙인다.
	// 없는 작곡가(숫자가 아닌 id 포함): 화면의 줄과 같은 말. 번호는 숫자 id 일 때만 붙인다.
	$: missingText = `작곡가를 찾을 수 없습니다${composerId ? ` (#${composerId})` : ''}`;
	$: loadStatus = !composerId || notFound ? missingText : cardsStatus;
	$: cardsStatus = withFailedLines(
		withPreviousFailure(
			(!composer && !composerError) || CARD_KEYS.some((k) => loading[k])
				? ''
				: summary?.total_plays === 0
					? emptyState.text
					: loadStatusText(loading, errors, cardNames, { retryAll: retryAllShown }),
			previousShownFailed ? semesterLabel(previousTarget) : ''
		),
		{
			lead: [composerError && [composerError, '작곡가 정보 다시 시도']],
			tail: [
				clubShareFailed && [CLUB_SHARE_FAILED, '클럽 몫 다시 시도'],
				rankLineFailed && [RANK_FAILED, '순위 다시 시도'],
				wholeFailed && ['전체 기록의 처음·마지막 날을 불러오지 못했습니다.', '전체 기록 다시 시도']
			]
		}
	);
</script>

<svelte:head>
	<title>{tabTitle}</title>
</svelte:head>

<div class="composer-page">
	<p class="sr-only" role="status">{loadStatus}</p>
	<header class="page-header">
		<div class="title-group">
			<h1 tabindex="-1" bind:this={heading}>{title}</h1>
			{#if facts}
				<!-- 시대는 그 시대의 작곡가 정리(?era=바로크)로 간다. 출생 연도는 글자 그대로 -->
				<span class="facts"
					>{#if facts.eraHref}<a
							class="era-link"
							href={facts.eraHref}
							title="작곡가 정리에서 {facts.era} 작곡가 보기">{facts.era}</a
						>{:else}{facts.era}{/if} · {facts.born}</span
				>
			{/if}
			{#if composerId && !notFound}
				<span class="facts">{periodText}</span>
				{#if ongoing}<span class="facts">{ongoing}</span>{/if}
				{#if upcoming}<span class="facts">{upcoming}</span>{/if}
				{#if printView}<span class="facts print-only">{printView}</span>{/if}
			{/if}
			<a class="page-link" href={statLink}>통계</a>
			{#if composerId && !notFound}
				<a class="page-link" href={historyLink}>선곡 기록</a>
				<!-- 학기면 그 학기의, 아니면 가장 최근 학기의 결산(지기를 고르면 그 지기의) -->
				<a class="page-link" href={reportLink}>학기 결산</a>
			{/if}
			<!-- 이름으로 검색한 작곡가 정리: 시대·출생 연도를 고치는 곳 -->
			{#if composer}
				<a
					class="page-link"
					href={catalogHref(composer.name)}
					title="작곡가 정리에서 이 작곡가의 시대·출생 연도 고치기">작곡가 정리</a
				>
			{/if}
		</div>
		{#if composerId && !notFound}
			<div class="controls">
				<PeriodSelect
					bind:period
					bind:start={customStart}
					bind:end={customEnd}
					bind:semesters
					{shownRange}
					on:change={onPeriodChange}
				/>
				<MemberSelect
					bind:userId
					bind:includeMentees
					bind:userName
					emptyLabel="전체 지기"
					on:change={onMemberChange}
				/>
				<select
					class="requested-select"
					aria-label="신청곡"
					value={requested}
					on:change={onRequestedChange}
				>
					<option value="">신청곡 포함</option>
					<option value="true">신청곡만</option>
					<option value="false">신청곡 제외</option>
				</select>
				<select
					class="requested-select"
					aria-label="요일"
					value={weekday}
					on:change={onWeekdayChange}
				>
					<option value="">모든 요일</option>
					{#each WEEKDAY_IDS as value}
						<option {value}>{weekdayText(value)}</option>
					{/each}
				</select>
				<select class="requested-select" aria-label="타임" value={slot} on:change={onSlotChange}>
					<option value="">모든 타임</option>
					{#each slotOptions as value}
						<option {value}>{slotTipName(slotText(value), slotHourList)}</option>
					{/each}
				</select>
			</div>
		{/if}
	</header>

	{#if !composerId || notFound}
		<!-- 작곡가 정리에서 지금의 이름으로 찾아볼 수 있다(검색어 없이 연다) -->
		<div class="empty-hint">
			{missingText} · <a class="page-link" href={catalogHref('')}>작곡가 정리에서 찾기</a>
		</div>
	{:else}
		{#if composerError}
			<p class="kpi-error">
				{composerError}
				<button class="tool-btn" on:click={retryComposer} aria-label="작곡가 정보 다시 시도">
					다시 시도
				</button>
			</p>
		{/if}
		<div class="kpi-row" class:no-requested={requested}>
			<div class="kpi">
				<!-- 총 선곡 숫자는 그 선곡의 선곡 기록을 연다(0 이면 열 목록이 없어 글자 그대로) -->
				<div class="kpi-value">
					{#if summary?.total_plays > 0}
						<a
							class="kpi-link"
							href={historyLink}
							title="선곡 기록에서 보기"
							aria-label="총 선곡 {count(summary.total_plays)} 곡 선곡 기록에서 보기"
							>{count(summary.total_plays)}</a
						>
					{:else}
						{count(summary?.total_plays)}
					{/if}
				</div>
				<div class="kpi-label">총 선곡</div>
				<!-- 지기를 고르면: 같은 기간 클럽 전체에서의 몫, 괄호에 지난 학기의 몫(한 줄로 넘어간다). 지난 학기 줄보다 위 -->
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
			<div class="kpi">
				<div class="kpi-value">{count(summary?.sessions)}</div>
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
			<!-- 신청곡만이면 총 선곡과 같고 신청곡 제외면 늘 0 이라, 신청곡 필터가 있으면 칸을 두지 않는다(그 줄은 여덟 칸) -->
			{#if !requested}
				<div class="kpi">
					<!-- 신청곡 숫자는 그 신청곡의 선곡 기록을 연다. requested 가 없는 예전 백엔드에서는 '—' -->
					<div class="kpi-value">
						{#if summary?.requested > 0}
							<a
								class="kpi-link"
								href={requestedLink}
								title="선곡 기록에서 보기"
								aria-label="신청곡 {count(summary.requested)} 곡 선곡 기록에서 보기"
								>{count(summary.requested)}</a
							>
						{:else}
							{count(summary?.requested)}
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
				<!-- 곡 숫자는 많이 튼 곡 카드의 표를 연다(0 이면 카드가 없어 글자 그대로) -->
				<div class="kpi-value">
					{#if summary?.works > 0}
						<button
							type="button"
							class="kpi-link kpi-open"
							on:click={openWorks}
							title="많이 튼 곡 표 보기"
							aria-label="곡 {count(summary.works)} 곡 — 많이 튼 곡 표 보기"
							>{count(summary.works)}</button
						>
					{:else}
						{count(summary?.works)}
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
			<!-- 연주자·지휘자·오케스트라: 아래 많이 튼 독주자·지휘자·오케스트라 표의 행 수(stats/summary). 숫자는 그 표를 연다
			     (0 이면 표가 비어 글자 그대로, 키가 없는 예전 백엔드에서는 '—') -->
			<div class="kpi">
				<div class="kpi-value">
					{#if summary?.players > 0}
						<button
							type="button"
							class="kpi-link kpi-open"
							on:click={() => cards.soloists?.openTable()}
							title="많이 튼 독주자 표로 보기"
							aria-label="연주자 {count(summary.players)} 명 — 많이 튼 독주자 표로 보기"
							>{count(summary.players)}</button
						>
					{:else}
						{count(summary?.players)}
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
							aria-label="지휘자 {count(summary.conductors)} 명 — 많이 튼 지휘자 표로 보기"
							>{count(summary.conductors)}</button
						>
					{:else}
						{count(summary?.conductors)}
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
							aria-label="오케스트라 {count(summary.orchestras)} 곳 — 많이 튼 오케스트라 표로 보기"
							>{count(summary.orchestras)}</button
						>
					{:else}
						{count(summary?.orchestras)}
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
			<!-- 처음·마지막 튼 날의 날짜는 그날의 선곡 기록을 연다. 전체 기록 줄은 날짜만 링크다(줄은 '전체 기록' 뒤에서 바뀐다) -->
			<div class="kpi">
				<div class="kpi-value small">
					{#if firstDayLink}
						<a
							class="kpi-link"
							href={firstDayLink}
							title="그날의 선곡 기록 보기"
							aria-label="처음 튼 날 {summary.date_start} 선곡 기록에서 보기"
							>{summary.date_start}</a
						>
					{:else}
						{summary?.date_start ?? '—'}
					{/if}
				</div>
				<div class="kpi-label">처음 튼 날</div>
				{#if wholeDates?.start}
					<div class="kpi-change">
						{#if wholeFirstLink}전체 기록 <a
								class="kpi-link"
								href={wholeFirstLink}
								title="그날의 선곡 기록 보기"
								aria-label="전체 기록의 처음 튼 날 {wholeSummary.date_start} 선곡 기록에서 보기"
								>{wholeSummary.date_start}</a
							>{:else}{wholeDates.start}{/if}
					</div>
				{/if}
			</div>
			<div class="kpi">
				<div class="kpi-value small">
					{#if lastDayLink}
						<a
							class="kpi-link"
							href={lastDayLink}
							title="그날의 선곡 기록 보기"
							aria-label="마지막으로 튼 날 {summary.date_end} 선곡 기록에서 보기"
							>{summary.date_end}</a
						>
					{:else}
						{summary?.date_end ?? '—'}
					{/if}
				</div>
				<div class="kpi-label">마지막으로 튼 날</div>
				{#if wholeDates?.end}
					<div class="kpi-change">
						{#if wholeLastLink}전체 기록 <a
								class="kpi-link"
								href={wholeLastLink}
								title="그날의 선곡 기록 보기"
								aria-label="전체 기록의 마지막으로 튼 날 {wholeSummary.date_end} 선곡 기록에서 보기"
								>{wholeSummary.date_end}</a
							>{:else}{wholeDates.end}{/if}
					</div>
				{/if}
			</div>
		</div>
		{#if errors.summary}
			<p class="kpi-error">
				요약을 불러오지 못했습니다.
				<button
					class="tool-btn"
					on:click={(e) => retry('summary', e, heading)}
					aria-label="요약 다시 시도"
				>
					다시 시도
				</button>
			</p>
		{/if}
		{#if clubShareFailed}
			<p class="kpi-error">
				{CLUB_SHARE_FAILED}
				<button class="tool-btn" on:click={retryClub} aria-label="클럽 몫 다시 시도">
					다시 시도
				</button>
			</p>
		{/if}
		{#if rankLineFailed}
			<p class="kpi-error">
				{RANK_FAILED}
				<button class="tool-btn" on:click={retryRank} aria-label="순위 다시 시도">
					다시 시도
				</button>
			</p>
		{/if}
		<!-- 요약의 '다시 시도'는 앞 학기를 다시 부르지 않으므로, 요약이 실패했어도 이 줄은 따로 둔다 -->
		{#if previousShownFailed}
			<p class="kpi-error">
				지난 학기({semesterLabel(previousTarget)})와 견준 수치를 불러오지 못했습니다.
				<button class="tool-btn" on:click={retryPrevious} aria-label="지난 학기 수치 다시 시도">
					다시 시도
				</button>
			</p>
		{/if}
		{#if wholeFailed}
			<p class="kpi-error">
				전체 기록의 처음·마지막 날을 불러오지 못했습니다.
				<button class="tool-btn" on:click={retryWhole} aria-label="전체 기록 다시 시도">
					다시 시도
				</button>
			</p>
		{/if}
		<!-- 진행 중인 학기는 앞 학기도 같은 시점까지만 세므로(previousSpanRange) 그 날짜를 적는다(통계·학기 결산과
		     같은 말). 날짜를 셀 수 없으면 앞 학기 전체와 견주므로 그렇다고 적는다.
		     이번 학기는 늘 오늘까지라 진행 중이다(머리말의 '진행 중' 칸은 학기를 고를 때만 보인다).
		     KPI 칸이 지난 학기와 견줄 때만 쓴다: 지기가 이 보기에도 지난 학기에도 튼 곡이 없으면 빠진다(comparesWithPrevious). -->
		{#if (ongoing || period === CURRENT) && previousTarget && comparesWithPrevious(individualEmpty, previousSummary?.total_plays)}
			<p class="kpi-note">
				{#if previousSpanRange}
					진행 중인 학기입니다. 지난 학기({semesterLabel(previousTarget)})는 같은 시점까지({periodRangeText(
						previousSpanRange
					)}) 셌습니다.
				{:else}
					진행 중인 학기입니다. 지난 학기({semesterLabel(previousTarget)}) 수치는 학기 전체입니다.
				{/if}
			</p>
		{/if}
		<!-- 지난 학기에 이 작곡가의 선곡이 없으면 칸마다 '지난 학기 0' 대신 한 줄로(진행 중 줄 뒤, 함께 읽힌다) -->
		{#if noPreviousPlays}
			<p class="kpi-note">{noPreviousPlays}</p>
		{/if}
		<!-- 많이 튼 작곡가 중 이 작곡가의 순위와 기간 선곡 중 몫(같은 기간·지기, 통계의 많이 튼 작곡가와 같은 셈) -->
		<!-- 괄호 안의 '지난 학기 5위'는 그 앞 학기의 통계에서 많이 튼 작곡가 표를 연다(괄호는 링크 밖) -->
		{#if rankLead && rankNote.startsWith(rankLead)}
			<p class="kpi-note">
				<a
					class="page-link"
					href={cardHref(statLink, 'composers')}
					title="통계의 많이 튼 작곡가 표에서 보기">{rankLead}</a
				>{#if previousLinked}{' ('}<a
						class="page-link"
						href={cardHref(previousStatLink, 'composers')}
						title="통계에서 {previousSpanRange
							? `지난 학기 같은 기간(${periodRangeText(previousSpanRange)})`
							: `지난 학기(${semesterLabel(previousTarget)})`}의 많이 튼 작곡가 표 보기"
						>{previousRankLead}</a
					>){rankRest.slice(previousPart.length)}{:else}{rankRest}{/if}
			</p>
		{:else if rankNote}
			<p class="kpi-note">{rankNote}</p>
		{/if}
		<!-- 표기만 다른 이름(표기 정리의 묶음): 그 선곡은 이 페이지에 들지 않으므로, 기간·지기와 상관없이 알린다.
		     이름은 띄어쓰기가 달라도 보이도록 그대로 두고, 그 작곡가 페이지를 같은 기간·지기로 연다.
		     표기 정리는 이 작곡가 이름으로 찾아 열어, 전체 목록 대신 이 작곡가의 묶음부터 보인다 -->
		{#if variants.length}
			<p class="kpi-note variants-note">
				{variantsHead}: {#each variantRows as row, i (row.id)}{i ? ', ' : ''}‘<a
						class="page-link variant"
						href={firstsByCountHref(tableViewHref(composerHref(row.id, filter), allTables), {
							composers: firstComposersByCount,
							works: firstWorksByCount
						})}>{row.name}</a
					>’{#if row.same}(같은 이름){/if} 선곡 {count(row.count)}회{/each} (전체 기간). 이 페이지의
				수치에는 들지 않습니다. ·
				<a class="page-link" href={catalogViewHref(composer?.name ?? '', DEFAULT_KIND)}>표기 정리</a
				>
			</p>
		{/if}

		{#if summary && summary.total_plays === 0}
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
				<!-- 전체 기간(또는 날짜가 빈 직접 지정)이면 넓힐 기간이 없고, 전체 기간도 0 곡이면 열 것이 없다 -->
				{#if emptyState.widenPeriod}
					<button
						class="tool-btn"
						on:click={widenPeriod}
						title="기간만 전체 기간으로 바꿔 다시 보기">전체 기간에서 보기</button
					>
				{/if}
				{#if emptyState.widenMember}
					<button class="tool-btn" on:click={widenMember} title="지기만 전체 지기로 바꿔 다시 보기"
						>전체 지기에서 보기</button
					>
				{/if}
			</div>
		{:else}
			<!-- 키보드·화면 낭독기로 모든 차트를 한 번에 표로 읽는다(카드마다 '표로 보기'를 누르지 않고, 통계와 같다) -->
			<div class="view-row">
				<!-- 백엔드가 잠시 멈추면 카드가 모두 실패한다: 카드마다 누르지 않고 한 번에 다시 부른다(통계와 같다) -->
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
					on:click={toggleAllTables}
					title="모든 차트의 수치를 표로 보기"
				>
					모든 차트 표로 보기
				</button>
			</div>
			<div class="chart-grid">
				<ChartCard
					showTable={allTables !== toggledCards.includes('timeline')}
					on:tabletoggle={(e) => toggleCard('timeline', e.detail)}
					bind:tableSort={tableSorts.timeline}
					title={timelineTitle}
					note={timelineGapNote}
					option={timelineOpt}
					data={timelineData}
					loading={loading.timeline}
					error={errors.timeline}
					retry={() => retry('timeline')}
					{fileTag}
					links={semesterLinks}
					chartLinks={semesterLinks}
					on:itemclick={(e) => openBar(semesterLinks, e, false)}
					csvHeaders={[shownBucket === 'semester' ? '학기' : '월', '횟수']}
				/>
				<!-- 곡은 처음·마지막 날짜까지 보이도록 차트 없이 표로만 -->
				<section
					class="card works-card"
					tabindex="-1"
					aria-label="많이 튼 곡"
					bind:this={worksCard}
				>
					<h2 class="sr-only">많이 튼 곡</h2>
					<div class="toolbar">
						<button
							class="tool-btn"
							on:click={exportWorksCsv}
							disabled={!canExportWorks}
							title="데이터(CSV)로 저장"
							aria-label="많이 튼 곡 CSV 저장"
						>
							CSV 저장
						</button>
					</div>
					{#if loading.works || errors.works || !worksTable}
						<!-- 표가 없으면 제목도 없으므로, 차트 카드처럼 어느 카드인지 여기서 밝힌다. -->
						<div class="placeholder" class:error={!loading.works && errors.works}>
							{placeholderText('많이 튼 곡', { loading: loading.works, error: errors.works })}
							{#if !loading.works && errors.works}
								<button
									class="tool-btn"
									on:click={(e) => retry('works', e, e.currentTarget.closest('section'))}
									aria-label="많이 튼 곡 다시 시도"
								>
									다시 시도
								</button>
							{/if}
						</div>
					{:else}
						<DataTable
							table={worksTable}
							title="많이 튼 곡"
							subtitle={worksSubtitle}
							links={worksLinks}
							cellLinks={worksDateLinks}
							bind:sort={tableSorts.works}
							fit
						/>
						{#if worksSplit}
							<!-- 곡 표기 정리도 이 작곡가 이름으로 찾는다(작곡가 칸이 맞아 이 작곡가의 곡 묶음만) -->
							<div class="note">
								{worksSplit}&nbsp;·
								<a href={catalogViewHref(composer?.name ?? '', 'music')}>표기 정리</a>
							</div>
						{/if}
					{/if}
				</section>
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
					table={soloistTable}
					csv={soloistTable && tableCsv(soloistTable)}
					links={soloistLinks}
					on:itemclick={(e) => openBar(soloistLinks.slice(0, LIMITS.soloists), e)}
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
					table={conductorTable}
					csv={conductorTable && tableCsv(conductorTable)}
					links={conductorLinks}
					on:itemclick={(e) => openBar(conductorLinks.slice(0, LIMITS.conductors), e)}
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
					table={orchestraTable}
					csv={orchestraTable && tableCsv(orchestraTable)}
					links={orchestraLinks}
					on:itemclick={(e) => openBar(orchestraLinks.slice(0, LIMITS.orchestras), e)}
					csvHeaders={['오케스트라', '횟수']}
				/>
				<!-- 장르는 링크가 없다(통계와 같다) -->
				<ChartCard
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
				<!-- 요일·타임별 선곡: 이 작곡가를 어느 요일, 몇 번째 타임에 트는지(stats/weekdays·slots, 통계와 같다).
				     기간이 한 학기일 때만 툴팁과 표의 시각 열이 그 학기의 시각을 적는다(slotHours.js).
				     두 카드는 제 격자에 든다: 넓은 창에서는 나란히, 1280px 미만에서는 한 줄에 하나 -->
				<div class="chart-grid schedule-grid">
					<ChartCard
						showTable={allTables !== toggledCards.includes('weekdays')}
						on:tabletoggle={(e) => toggleCard('weekdays', e.detail)}
						bind:tableSort={tableSorts.weekdays}
						title="요일별 선곡"
						option={weekdayOnly ? null : weekdayOpt}
						data={weekdayOnly ? null : weekdayView}
						emptyText={weekdayOnly}
						loading={loading.weekdays}
						error={errors.weekdays}
						retry={() => retry('weekdays')}
						{fileTag}
						table={weekdayOnly ? null : weekdayTable}
						chartLinks={weekdayLinks}
						on:itemclick={(e) => openBar(weekdayLinks, e, false)}
						cellLinks={{ 1: { hrefs: weekdayRowLinks, title: '이 요일의 선곡 보기' } }}
						csv={weekdayOnly ? null : weekdayTable && tableCsv(weekdayTable)}
					/>
					<ChartCard
						showTable={allTables !== toggledCards.includes('slots')}
						on:tabletoggle={(e) => toggleCard('slots', e.detail)}
						bind:tableSort={tableSorts.slots}
						title="타임별 선곡"
						option={slotOnly ? null : slotOpt}
						data={slotOnly ? null : slotView}
						emptyText={slotOnly}
						loading={!slotOnly && loading.slots}
						error={errors.slots}
						retry={() => retry('slots')}
						{fileTag}
						table={slotOnly ? null : slotTable}
						chartLinks={slotLinks}
						on:itemclick={(e) => openBar(slotLinks, e, false)}
						cellLinks={{ 1: { hrefs: slotRowLinks, title: '이 타임의 선곡 보기' } }}
						csv={slotOnly ? null : slotTable && tableCsv(slotTable)}
						note={spanHours.differ && !slotOnly && slotView?.labels?.length
							? SLOT_HOURS_DIFFER
							: ''}
					/>
				</div>
				<!-- 처음 튼 곡: 클럽 전체에서 처음 튼 날이 이 기간에 드는 이 작곡가의 곡(stats/firsts, 통계와 같다).
				     기간의 시작이 없으면(전체 기간, 시작을 비운 직접 지정) 모든 곡이 '처음'이므로 카드가 없다.
				     지난 학기에 선곡이 없으면(previousEmpty) KPI 칸 아래 줄이 이미 말하므로 '지난 학기 0곡'을 쓰지 않는다 -->
				{#if firstsAsked}
					<!-- 불러왔는데 비었으면 카드 대신 한 줄(firstWorksNone): 그 카드의 빈 문구, 또는 연주자·지휘자·
					     오케스트라도 모두 비었으면 넷을 합친 한 줄. 이 기간에 튼 곡이 모두 처음 튼 곡이면(요약의 곡 수와
					     같으면) 그렇다는 한 줄(firstWorksAllNew). 불러오는 중이거나 실패했으면 카드(다시 시도)가 남는다 -->
					{#if firstWorksNone}
						<p class="kpi-note firsts-note">{firstWorksNoneText}</p>
					{:else if firstWorksAllNew}
						<p class="kpi-note firsts-note">{firstWorksAllNew}</p>
					{:else}
						<div class="wide">
							<TableCard
								title="처음 튼 곡"
								subtitle={firstsSubtitle(
									firstsLabel,
									firstWorks,
									'곡',
									'곡',
									previousEmpty ? null : previousFirstWorks
								)}
								table={shownFirstWorks?.items.length
									? composerFirstsTable(shownFirstWorks, composer)
									: null}
								links={firstWorkLinks}
								cellLinks={{ 1: { hrefs: firstWorkDayLinks, title: '이 날 처음 튼 선곡 보기' } }}
								sortLabel="많이 튼 순"
								bind:sorted={firstWorksByCount}
								loading={loading.firstWorks}
								error={errors.firstWorks}
								retry={() => retry('firstWorks')}
								{fileTag}
								note={firstWorkSpelling}
								noteLink={splitLink(firstWorkSpelling, 'music')}
								emptyText={firstWorks?.items.length === 0
									? firstsEmptyText('처음 튼 곡', '곡', previousEmpty ? null : previousFirstWorks)
									: ''}
							/>
						</div>
					{/if}
					<!-- 처음 튼 연주자·지휘자·오케스트라(stats/firsts 의 kind=player·conductor·orchestra, 통계와 같다):
					     클럽에서 처음 튼 날이 이 기간에 들고 이 보기에서 이 작곡가의 곡을 함께 튼 대상. 표는 받은 순서
					     (처음 튼 날, 이름 순)로 열리고 머리글로 정렬한다(URL의 sort: first_players·first_conductors·
					     first_orchestras). 셋 다 불러왔고 모두 비었으면 카드 대신 한 줄(performerFirstsNone).
					     세 카드는 제 격자에 든다: 넓은 창에서는 셋이 나란히, 1280px 미만에서는 한 줄에 하나 -->
					{#if performerFirstsNone}
						{#if !firstWorksNone}
							<p class="kpi-note firsts-note">{performerFirstsNoneText}</p>
						{/if}
					{:else}
						<div class="chart-grid firsts-grid">
							<TableCard
								title="처음 튼 연주자"
								subtitle={firstsSubtitle(
									firstsLabel,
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
								subtitle={firstsSubtitle(
									firstsLabel,
									firstConductors,
									'지휘자',
									'명',
									previousEmpty ? null : previousFirstConductors
								)}
								table={firstConductors?.items.length
									? firstsTable(firstConductors, '지휘자')
									: null}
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
								subtitle={firstsSubtitle(
									firstsLabel,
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
				{/if}
			</div>
			<!-- 장르별 분포에는 링크가 없으므로 이름을 들어 말한다 -->
			<p class="drill-hint">
				학기·달, 요일·타임과 독주자·지휘자·오케스트라의 막대나 이름을 누르면 이 작곡가의 그 선곡
				기록을 엽니다.
			</p>
		{/if}
	{/if}
</div>

<style>
	/* 통계 페이지와 같은 여백·머리말·KPI·카드 */
	.composer-page {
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
	/* 이름이 길거나 직접 지정을 열어 한 줄에 다 들어가지 않으면 컨트롤을 다음 줄 오른쪽에 둔다. */
	.page-header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px 16px;
		margin-bottom: 20px;
	}
	/* 이름이 길면 낱말·링크를 쪼개지 않고 통째로 다음 줄로 넘긴다 */
	.title-group {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 12px;
		row-gap: 4px;
	}
	h1 {
		font-family: var(--xlarge-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--xlarge-font-size, 32px);
		font-weight: var(--xlarge-font-weight, 500);
		color: var(--gray-gray-950, #1a1a1a);
		margin: 0;
		word-break: keep-all;
	}
	.facts {
		font-family: var(--small-medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--small-medium-font-size, 13px);
		color: var(--gray-gray-600, #7c7c7c);
		white-space: nowrap;
	}
	/* 인쇄한 머리말의 학기·지기(아래 @media print) */
	.print-only {
		display: none;
	}
	.controls {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		align-items: center;
		gap: 12px 16px;
		margin-left: auto;
	}
	/* 지기 목록을 못 받으면 그 문구는 지기 칸의 오른쪽 끝에서 왼쪽으로 펼쳐진다(MemberSelect).
	   바로 옆 기간 칸의 문구와 겹치지 않도록, 그동안만 지기 칸을 문구만큼 넓힌다. */
	.controls :global(.member-select:has(select[aria-invalid='true'])) {
		min-width: 260px;
		justify-content: flex-end;
	}
	.page-link {
		font-family: var(--small-medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--small-medium-font-size, 13px);
		color: var(--primary-primary-800, #6a5134);
		text-underline-offset: 3px;
		white-space: nowrap;
	}
	/* 머리말 '바로크 · 1685년생'의 시대: .page-link 와 같은 색·밑줄. 종이에서는 .page-link 와 달리
	   숨기지 않고 .facts 의 글자로 싣는다(아래 @media print) */
	.era-link {
		color: var(--primary-primary-800, #6a5134);
		text-underline-offset: 3px;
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
	/* 아홉 칸 가운데 끝의 두 날짜 칸은 조금 넓게: 날짜가 줄 안에서 끊기지 않게(아래 nowrap) */
	.kpi-row {
		display: grid;
		grid-template-columns: repeat(7, 1fr) repeat(2, 1.4fr);
		gap: 12px;
		margin-bottom: 20px;
	}
	/* 신청곡 필터가 있으면 신청곡 칸이 없다 */
	.kpi-row.no-requested {
		grid-template-columns: repeat(6, 1fr) repeat(2, 1.4fr);
	}
	/* 신청곡 select: 통계의 시대·신청곡 select 와 같은 모양 */
	.requested-select {
		font-family: var(--medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--medium-font-size, 16px);
		padding: 6px 10px;
		border: 1px solid var(--control-border);
		border-radius: 6px;
		background: var(--secondary-secondary-50, #fffdfc);
		color: var(--gray-gray-950, #1a1a1a);
	}
	.kpi {
		background: var(--secondary-secondary-100, #fef9f3);
		border: 1px solid var(--gray-gray-300, #d4d4d4);
		border-radius: 8px;
		padding: 14px 10px;
		text-align: center;
	}
	/* 좁은 창(1200px 미만): 칸 사이와 칸 안 좌우 여백을 줄여 아홉 칸에서도 날짜 칸이 제 폭을 갖게(인쇄는 아래
	   @media print 의 여백) */
	@media screen and (max-width: 1199px) {
		.kpi-row {
			gap: 8px;
		}
		.kpi {
			padding: 14px 6px;
		}
	}
	.kpi-value {
		font-family: var(--large-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--large-font-size, 24px);
		font-weight: 700;
		color: var(--primary-primary-800, #6a5134);
	}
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
	/* 날짜는 작은 글씨로, 타일 높이가 숫자 타일과 같도록 줄 높이를 맞춘다 */
	.kpi-value.small {
		font-size: var(--medium-font-size, 16px);
		line-height: var(--large-font-size, 24px);
		padding: 4px 0;
	}
	/* 날짜는 '-'에서 줄을 바꾸지 않는다: '2026-03-11' 은 한 줄, '전체 기록 2025-09-08' 은 '전체 기록' 뒤에서만 바뀐다 */
	.kpi-value.small,
	.kpi-change .kpi-link {
		white-space: nowrap;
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
	/* 좁은 칸에서도 '52곡' 같은 낱말 안에서는 줄을 바꾸지 않는다 */
	.kpi-share {
		word-break: keep-all;
	}
	/* 좁은 창(1200px 미만)과 인쇄의 아홉 칸에서는 클럽 몫 줄의 괄호('(지난 학기 100.0%)')가 제 줄에서 '학기' 뒤로
	   줄을 바꿀 수 있다: 한 줄로 두면 지기 보기의 총 선곡·타임·신청곡 칸이 넓어져 줄이 화면·종이 밖으로 나간다 */
	@media screen and (max-width: 1199px), print {
		.kpi-share span {
			display: inline-block;
			white-space: normal;
		}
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
	/* 표기만 다른 이름: 띄어쓰기가 다른 표기도 그대로 보이도록(표기 정리와 같다) */
	.page-link.variant {
		white-space: pre-wrap;
	}
	/* 카드(ChartCard)의 단추와 같은 모양 */
	.tool-btn {
		font-family: var(--small-medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--small-medium-font-size, 13px);
		color: var(--primary-primary-800, #6a5134);
		background: var(--secondary-secondary-100, #fef9f3);
		border: 1px solid var(--primary-primary-600, #c8ad8f);
		border-radius: 4px;
		padding: 3px 8px;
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
	.kpi-error .tool-btn {
		margin-left: 8px;
	}
	/* 카드의 '표로 보기'가 눌린 모양과 같다. 위의 :hover 규칙보다 세게, 마우스를 올려도 눌린 색을 지킨다 */
	.tool-btn.active,
	.tool-btn.active:hover:not(:disabled) {
		background: var(--action-bg);
		color: var(--action-fg);
	}
	/* 고대비(강제 색) 모드는 배경색을 지워 눌린 단추가 안 보이므로 테마의 강조색으로 칠한다. 글자 뒤 바탕판이
	   강조 글자색을 가리지 않게 강제 색을 끄고, 테두리와 포커스 링은 테마의 색으로 둔다 */
	@media (forced-colors: active) {
		.tool-btn.active,
		.tool-btn.active:hover:not(:disabled) {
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
	/* '모두 다시 시도' 줄: 왼쪽에, KPI 칸 아래 실패 줄(.kpi-error)과 같은 색·글꼴로(통계와 같다) */
	.retry-all {
		margin: 0 auto 0 0;
		font-family: var(--small-medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--small-medium-font-size, 13px);
		color: var(--danger-fg, #9f2436);
	}
	/* 통계의 안내와 같다 */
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
	/* 좁은 창(1200px 미만): 첫 줄의 선곡 추이와 많이 튼 곡은 한 줄씩 다 쓴다. 많이 튼 곡의 곡 칸이 숫자·날짜
	   칸에 밀려 73px 로 줄지 않게(학기 결산처럼). 선곡 추이 ChartCard 는 격자의 첫 자식이어야 한다 */
	@media screen and (max-width: 1199px) {
		.chart-grid > :global(:first-child),
		.chart-grid > .works-card {
			grid-column: 1 / -1;
		}
	}
	/* 처음 튼 곡은 격자의 마지막 줄을 다 쓴다(빈칸이 남지 않게) */
	.wide {
		grid-column: 1 / -1;
		min-width: 0;
	}
	/* 요일·타임별 선곡: 격자의 한 줄을 다 쓰는 제 격자. 좁은 창(1280px 미만)에서는 카드가 한 줄에 하나:
	   한 학기를 보면 타임별 표가 시각까지 8칸이라 반쪽 카드에 다 들어가지 않는다(1024px 에서 표 508px, 칸 410px) */
	.schedule-grid {
		grid-column: 1 / -1;
		min-width: 0;
	}
	@media screen and (max-width: 1279px) {
		.schedule-grid {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	/* 처음 튼 연주자·지휘자·오케스트라: 격자의 한 줄을 다 쓰는 제 격자. 넓은 창에서는 셋이 나란히, 1280px
	   미만에서는 한 줄에 하나(빈칸이 남지 않게). 인쇄는 아래 @media print 의 .chart-grid 처럼 한 줄에 하나 */
	.firsts-grid {
		grid-column: 1 / -1;
		min-width: 0;
		grid-template-columns: repeat(3, minmax(0, 1fr));
	}
	@media screen and (max-width: 1279px) {
		.firsts-grid {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	/* 세 카드가 모두 비었을 때 그 자리의 한 줄: 격자의 한 줄을 다 쓰고, 위 카드와는 격자의 틈만큼 띄운다 */
	.firsts-note {
		grid-column: 1 / -1;
		margin: 0;
	}
	/* ChartCard 와 같은 카드 */
	.card {
		background: var(--secondary-secondary-50, #fffdfc);
		border: 1px solid var(--gray-gray-300, #d4d4d4);
		border-radius: 8px;
		box-shadow: 4px 4px 5px 0px rgba(0, 0, 0, 0.08);
		padding: 12px;
		min-width: 0;
	}
	/* 많이 튼 곡의 CSV 저장은 ChartCard 의 저장 단추처럼 오른쪽 위에 */
	.works-card {
		position: relative;
	}
	.toolbar {
		display: flex;
		justify-content: flex-end;
		gap: 6px;
		position: absolute;
		top: 12px;
		right: 12px;
		z-index: 2;
	}
	.placeholder {
		display: flex;
		flex-direction: column;
		gap: 10px;
		align-items: center;
		justify-content: center;
		height: 340px;
		color: var(--gray-gray-500, #9f9f9f);
		font-family: var(--medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--medium-font-size, 16px);
	}
	.placeholder.error {
		color: var(--danger-fg, #9f2436);
	}
	/* 많이 튼 곡의 줄: ChartCard 의 .note 와 같다 */
	.note {
		margin-top: 4px;
		font-family: var(--small-medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--small-medium-font-size, 13px);
		color: var(--secondary-secondary-800, #95560d);
		text-align: center;
	}
	/* 링크는 쪼개지 않고 통째로 다음 줄로 넘긴다 */
	.note a {
		color: inherit;
		text-underline-offset: 3px;
		white-space: nowrap;
	}

	@page {
		size: A4;
		margin: 12mm;
	}
	@media print {
		/* 통계와 같다: 사이드바·레이아웃의 규칙은 컴포넌트 범위라 !important 로 이겨 A4 폭에 제 크기로 싣는다 */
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
		.composer-page {
			padding: 0 1px 0 0;
		}
		/* 종이에는 고르는 것·누르는 것을 싣지 않는다: 기간·지기 고르기, 머리말 링크, 모든 차트 표로 보기,
		   카드의 단추(표로 보기, PNG·CSV 저장, 다시 시도, 전체 기간에서 보기), 막대를 누르라는 안내.
		   표의 이름은 남는다 */
		.controls,
		.view-row,
		.title-group .page-link,
		.toolbar,
		.drill-hint,
		.composer-page :global(.tool-btn) {
			display: none !important;
		}
		.print-only {
			display: inline !important;
		}
		/* 머리말의 시대 링크는 '바로크 · 1685년생'의 글자로 남긴다 */
		.title-group .era-link {
			color: inherit;
			text-decoration: none;
		}
		/* 통계와 같은 작은 칸: A4 폭의 아홉 칸에서 '마지막으로 튼 날'이 낱말 사이에서만 줄을 바꾸고, 지기 보기
		   (클럽 몫 줄)에서도 날짜 칸이 제 폭을 갖게. 날짜(.kpi-value.small)는 제 크기 그대로 */
		.kpi-row {
			gap: 4px;
		}
		.kpi {
			padding: 10px 3px;
		}
		.kpi-value {
			font-size: 20px;
		}
		.kpi-label {
			font-size: 12px;
			word-break: keep-all;
		}
		/* 좁은 칸의 '전체 기록 2026-03-02'는 날짜의 '-'나 '기록' 안이 아니라 '전체 기록' 뒤에서 줄을 바꾼다 */
		.kpi-change {
			font-size: 11px;
			text-wrap: balance;
			word-break: keep-all;
		}
		/* 지난 학기와 견준 줄의 '지난 학기 345'가 제 줄에도 안 들어가면 '지난 학기' 뒤에서 줄을 바꾼다('지난 학기'는
		   줄 바꿈 없는 빈칸으로 이어져 있다): 한 줄로 두면 줄이 종이 밖으로 나간다. 들어가면 지금처럼 · 뒤에서만 */
		.kpi-change:not(.kpi-share) span:last-child {
			display: inline-block;
			white-space: normal;
		}
		/* 카드는 한 줄에 하나, 쪽 사이에서 자르지 않는다(표가 든 카드는 길면 다음 쪽으로 이어진다) */
		.chart-grid {
			grid-template-columns: minmax(0, 1fr);
		}
		.composer-page :global(.card) {
			box-shadow: none !important;
			break-inside: avoid;
		}
		.composer-page :global(.card:has(.table-view)) {
			break-inside: auto;
		}
		/* 표는 340px 상자 안에서 스크롤하지 않고 모든 행을 싣는다. 쪽을 넘는 표가 카드 밖으로 넘치지 않도록
		   카드와 표 상자는 flex 를 풀고, 머리줄은 붙이지 않는다(새 쪽마다 브라우저가 머리줄을 다시 싣는다).
		   많이 튼 곡은 이 페이지의 카드지만 표 상자는 DataTable 의 것이라 :global 로 잡는다 */
		.composer-page :global(.card:has(.table-view)),
		.composer-page :global(.table-view) {
			display: block !important;
			height: auto !important;
		}
		.composer-page :global(.chart-area:has(.table-view)),
		.composer-page :global(.table-area:has(.table-view)) {
			min-height: 0 !important;
		}
		.composer-page :global(.table-scroll) {
			overflow: visible !important;
		}
		.composer-page :global(.table-scroll thead th) {
			position: static !important;
		}
		/* 인쇄는 차트를 다시 그리지 않으므로, 넓은 창에서 그린 캔버스가 카드보다 넓으면 비율을 지켜 줄인다 */
		.composer-page :global(.echart > div),
		.composer-page :global(.echart canvas) {
			max-width: 100% !important;
		}
		.composer-page :global(.echart canvas) {
			height: auto !important;
		}
	}
</style>
