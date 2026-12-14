<script>
	import { getContext, onDestroy, onMount, tick } from 'svelte';
	import { page } from '$app/stores';
	import { afterNavigate, goto } from '$app/navigation';
	import PeriodSelect from '$lib/components/stat/PeriodSelect.svelte';
	import MemberSelect from '$lib/components/stat/MemberSelect.svelte';
	import PlayTable from '$lib/components/stat/PlayTable.svelte';
	import { ALL, CURRENT, CUSTOM, currentSemesterRange } from '$lib/statPeriod.js';
	import { composerHref } from '$lib/composerStats.js';
	import { downloadCsvTable } from '$lib/csvTable.js';
	import { todayStamp } from '$lib/csv.js';
	import { downloadName, memberFileText } from '$lib/statFileName.js';
	import { pageTitle, periodTitle, printViewText } from '$lib/statTitle.js';
	import { semesterRangeOf, semesterOf, semesterIdOf } from '$lib/statBucket.js';
	import {
		slotHours,
		slotTipName,
		slotChoices,
		spanSlotHours,
		spanSlotCount
	} from '$lib/slotHours.js';
	import { ongoingText, upcomingText, reportHref } from '$lib/semesterReport.js';
	import {
		REQUESTED_LABEL,
		statQueryHref,
		writeStatEra,
		writeStatRequested,
		writeStatWeekday,
		writeStatSlot
	} from '$lib/statQuery.js';
	import { clubShareText } from '$lib/statShare.js';
	import { keepFocusBelowHeader } from '$lib/stickyFocus.js';
	import { ANSWERS_KEY, createAnswerCache } from '$lib/answerCache.js';
	import {
		PAGE_SIZE,
		EXPORT_PAGE_SIZE,
		SHOW_ALL_LIMIT,
		PLAY_CSV_HEADERS,
		readHistoryQuery,
		historyHref,
		statHref,
		playsParams,
		clubPlaysParams,
		menteePlaysParams,
		wholePeriodPlaysParams,
		eraWidePlaysParams,
		scheduleWidePlaysParams,
		scheduleWideLabel,
		requestedWidePlaysParams,
		cdSearchPlaysParams,
		readCd,
		appendPage,
		fetchAllPlays,
		playCsvRow,
		targetLookup,
		targetName,
		targetText,
		historyFileTags,
		eraText,
		weekdayText,
		slotText,
		historyPeriod,
		partialPrintText,
		emptyListText,
		ORDER_OLDEST
	} from '$lib/playHistory.js';
	import {
		SPELLING_KINDS,
		catalogViewHref,
		duplicatesSearch,
		spellingKindOf,
		spellingVariants,
		spellingNameOf,
		sameName,
		variantsLead,
		VARIANTS_SAME_NAME_LEAD,
		searchVariants,
		searchCatalogName,
		variantHistoryHref
	} from '$lib/catalogSpelling.js';
	import { ERAS } from '$lib/composerCatalog.js';
	import { firstsWindowParams, firstPlayIds, mergeFirsts } from '$lib/playFirsts.js';

	// 검색어·기간·지기·신청곡·시대·순서와 통계 drill-down 의 id 필터, 음반 번호, 요일·타임은 URL에 둔다(링크로 같은 목록을 연다).
	// 페이지가 시작될 때 읽고, 이 페이지 안의 링크(곡·지기·음반·표기만 다른 이름)와 뒤로·앞으로 때 다시 읽는다(afterNavigate).
	const initial = readHistoryQuery($page.url.searchParams);
	let period = initial.period; // 'current' | 'all' | 'custom' | 학기 id
	let customStart = initial.start;
	let customEnd = initial.end;
	let q = initial.q; // 적용된 검색어
	let query = q; // 검색란의 값. 검색을 누르면 q 로 옮긴다.
	let userId = initial.userId;
	let includeMentees = initial.includeMentees;
	let requested = initial.requested; // '' | 'true' | 'false'
	let era = initial.era ?? ''; // '' (모든 시대) | ERAS 중 하나
	let order = initial.order ?? ''; // '' (최근 순) | 'oldest' (오래된 순)
	let targets = initial.targets; // 작곡가·연주자·지휘자·오케스트라·곡의 id 필터, 없으면 []
	let cd = initial.cd ?? ''; // 음반 번호 필터(표의 음반 링크), 없으면 ''
	let weekday = initial.weekday ?? ''; // 요일 필터('0' = 월 … '6' = 일, 통계의 요일별 선곡 링크), 없으면 ''
	const WEEKDAY_IDS = ['0', '1', '2', '3', '4', '5', '6']; // 요일 select 의 차례(월 … 일)
	let slot = initial.slot ?? ''; // 타임 필터(타임 번호, 통계의 타임별 선곡 링크), 없으면 ''
	// 필터마다(param) 보일 문구. 이름을 찾으면 바꾼다.
	let targetLabels = Object.fromEntries(targets.map((t) => [t.param, targetText(t, null)]));
	/** @type {Record<string, string | null>} */
	let targetNames = {}; // 필터마다 찾은 이름(CSV 파일 이름에 쓴다)
	let searchInput;
	const current = currentSemesterRange();

	const filter = () => ({
		period,
		start: customStart,
		end: customEnd,
		q,
		userId,
		includeMentees,
		requested,
		era,
		order,
		targets,
		cd,
		weekday,
		slot
	});

	/** @type {import('$lib/playHistory.js').Play[]} */
	let rows = [];
	let count = null; // 조건에 맞는 선곡 수(plays/ 의 count)
	// 지기를 골랐을 때 같은 조건에서 클럽 전체가 튼 선곡 수. 보이는 목록(shownList)의 것만 두어, 새 수가 옛 클럽
	// 수와 짝지어지지 않는다. 없으면(전체 지기·불러오는 중·실패) null.
	/** @type {number | null} */
	let clubCount = null;
	// 보이는 목록의 클럽 수 요청이 실패했다(통계·작곡가 페이지·학기 결산의 클럽 몫 줄과 같다). 개수 줄이 몫 대신
	// 그렇다고 말하고 '다시 시도'를 둔다. 새 목록이 비우고, 끊긴 요청·옛 목록의 실패는 적지 않는다.
	let clubFailed = false;
	let clubRetrying = false;
	// 보이는 목록을 부른 클럽 수 쿼리(전체 지기면 null). '다시 시도'는 이것을 다시 묻는다: 검색란에 쳤지만 아직
	// 찾지 않은 글자는 들지 않는다.
	/** @type {URLSearchParams | null} */
	let shownClubQuery = null;
	// 지기를 골랐고 견습 포함이 꺼진 빈 목록에서, 같은 조건으로 견습 포함을 켰을 때의 선곡 수. 보이는 목록의 것만
	// 둔다. 없으면(목록에 행이 있다·전체 지기·견습 포함·불러오는 중·실패) null.
	/** @type {number | null} */
	let menteeCount = null;
	// 전체 기간이 아닌 빈 목록에서, 같은 조건으로 기간만 전체 기간으로 바꿨을 때의 선곡 수. 보이는 목록의 것만
	// 둔다. 없으면(목록에 행이 있다·전체 기간·불러오는 중·실패) null.
	/** @type {number | null} */
	let wholeCount = null;
	// 시대를 고른 빈 목록에서 같은 조건으로 시대만 모든 시대로 바꿨을 때의 선곡 수, 신청곡 필터가 있는 빈 목록에서
	// 신청곡 필터만 풀었을 때의 선곡 수. 보이는 목록의 것만 둔다. 없으면(목록에 행이 있다·그 필터가 없다·시작하지
	// 않은 학기·불러오는 중·실패) null.
	/** @type {number | null} */
	let eraWideCount = null;
	/** @type {number | null} */
	let requestedWideCount = null;
	// 요일이나 타임을 고른 빈 목록에서 같은 조건으로 요일·타임 필터만 풀었을 때의 선곡 수. 보이는 목록의 것만 둔다.
	// 없으면(목록에 행이 있다·요일도 타임도 없다·시작하지 않은 학기·불러오는 중·실패) null.
	/** @type {number | null} */
	let scheduleWideCount = null;
	// 검색어가 있는 빈 목록에서 같은 조건으로 그 검색어를 음반 번호(cd_id)로 읽었을 때의 선곡 수. 보이는 목록의 것만
	// 둔다. 없으면(목록에 행이 있다·검색어가 없다·음반 필터가 있다·시작하지 않은 학기·불러오는 중·실패) null.
	/** @type {number | null} */
	let cdSearchCount = null;
	let shownList = 0; // 보이는 목록을 부른 load 의 requestId
	// 보이는 목록의 곡 중 클럽이 처음 튼 날을 아는 것(곡 id → 처음 튼 날, playFirsts.js). 받은 쪽마다 그 쪽의
	// 기간으로 묻고 합친다. 새 목록이 비우고, 실패하면 그 쪽의 행은 표시 없이 둔다(목록은 표시 없이도 온전하다).
	/** @type {Map<number, string>} */
	let firstsKnown = new Map();
	$: firstIds = firstPlayIds(rows, firstsKnown);
	let offset = 0; // 지금까지 받은 행 수(다음 쪽의 offset)
	let loading = false;
	// 새 목록(검색·필터 변경, '다시 시도')을 부르는 중. 보이던 행은 답이 올 때까지 흐리게 남긴다(작곡가 정리와 같다).
	let replacing = false;
	let shownQ = ''; // 보이는 목록이 답한 검색어(개수 줄은 새 목록이 올 때까지 이것으로 쓴다)
	let error = '';
	/** @type {HTMLElement | null} */
	let listScroll = null;
	// 가장 최근 요청의 응답만 반영한다. 필터를 바꾸면 진행 중인 '더 보기'의 응답도 버린다.
	// 응답을 반영했으면(성공이든 실패든) true 를 돌려준다. limit 은 한 번에 받을 선곡 수.
	let requestId = 0;
	// 버리는 요청은 끊기도 한다(학기 결산과 같다): 새 load 는 이전 목록 요청을, 새 목록은 이전 클럽 수 요청도
	// 끊는다. 끊기 전에 requestId 가 오르므로 끊긴 목록의 catch·finally 는 아무것도 하지 않는다.
	let listAbort = new AbortController();
	let clubAbort = new AbortController();

	// 받은 목록·클럽 수·빈 목록의 두 수·id 필터의 이름을 2분 동안 기억한다(answerCache.js, 통계와 같다): 방금
	// 본 목록(신청곡만 → 신청곡 포함, 작곡가 페이지에서 뒤로)으로 돌아오면 다시 묻지 않고 바로 그린다. 주소에
	// offset·limit 이 있으므로 '더 보기'·'모두 보기'의 쪽은 따로 기억한다. 통계의 레이아웃이 건네는 기억이라
	// (stat/+layout.svelte) 통계의 다른 페이지에 갔다가 돌아와도 남아 있다. CSV 저장은 늘 서버에 묻는다.
	const answers = getContext(ANSWERS_KEY) ?? createAnswerCache();
	// 같은 주소의 응답이 기억에 있으면 그것을, 없으면 서버에 묻는다. 실패(!res.ok 는 던진다)·취소된 요청은 넣지
	// 않으므로 '다시 시도'는 늘 서버에 묻는다. 기억한 응답은 같은 작업 안에서 오므로 아래의 requestId·signal·
	// shownList 확인은 그대로 맞다.
	/**
	 * @param {string} url
	 * @param {AbortSignal} [signal]
	 */
	async function cachedJson(url, signal) {
		const kept = answers.get(url);
		if (kept !== undefined) return kept;
		const res = await fetch(url, { signal });
		if (!res.ok) throw new Error(`${url} ${res.status}`);
		const json = await res.json();
		answers.set(url, json);
		return json;
	}

	async function load(more = false, limit = PAGE_SIZE) {
		const id = ++requestId;
		listAbort.abort();
		listAbort = new AbortController();
		const { signal } = listAbort;
		const wanted = filter();
		loading = true;
		replacing = !more;
		// 새 목록은 진행 중인 '모두 보기'도 멈춘다(그 쪽 요청은 위에서 끊기고, 반복은 false 를 받고 끝난다).
		if (!more) restLoading = false;
		error = '';
		// 지기를 골랐으면 같은 조건의 클럽 수도 함께 묻는다(새 목록만). 목록은 이 답을 기다리지 않고, 실패하면 몫을
		// 쓰지 않는다. 목록보다 먼저 오면 목록과 함께, 늦게 오면 그 목록이 아직 보일 때만 쓴다.
		// '더 보기'·'모두 보기'는 이 요청을 끊지 않는다(보이는 목록의 몫이다). 끊긴 요청은 아무것도 바꾸지
		// 않는다: 흐리게 남은 옛 목록의 몫 줄을 지우지 않는다.
		// 실패도 같다(clubFailed): 목록보다 먼저 오면 목록과 함께, 늦게 오면 그 목록이 아직 보일 때만 적는다.
		// 새 목록은 옛 목록의 실패 줄과 그 '다시 시도'를 곧바로 지운다(다시 부르던 것은 위에서 끊긴다).
		if (!more) {
			clubAbort.abort();
			clubAbort = new AbortController();
			clubFailed = false;
			clubRetrying = false;
		}
		const clubSignal = clubAbort.signal;
		// 아직 시작하지 않은 학기면 빈 목록의 말이 클럽 수를 쓰지 않으므로 묻지 않는다(지기를 고르지 않은 때와
		// 같다). 이때의 기간·학기 목록으로 잰다: 목록이 아직 없으면 모르므로 지금처럼 묻는다.
		const upcomingNow = !!upcomingText(semesterRangeOf(period, semesters), current.end);
		const clubQuery = more || upcomingNow ? null : clubPlaysParams(wanted, current);
		/** @type {number | null | undefined} undefined: 아직 답이 없다 */
		let club = clubQuery ? undefined : null;
		let clubError = false;
		if (clubQuery) {
			cachedJson(`/api/plays?${clubQuery}`, clubSignal)
				.then((result) => (typeof result?.count === 'number' ? result.count : null))
				.catch(() => {
					clubError = true;
					return null;
				})
				.then((answer) => {
					if (clubSignal.aborted) return;
					club = answer;
					if (shownList === id) {
						clubCount = answer;
						clubFailed = clubError;
					}
				});
		}
		try {
			const result = await cachedJson(
				`/api/plays?${playsParams(wanted, current, more ? offset : 0, limit)}`,
				signal
			);
			if (id !== requestId) return false;
			if (more) {
				rows = appendPage(rows, result.results);
				offset += result.results.length;
			} else {
				rows = result.results;
				offset = result.results.length;
				shownQ = wanted.q;
				shownList = id;
				clubCount = club ?? null;
				clubFailed = clubError;
				shownClubQuery = clubQuery;
				menteeCount = null;
				wholeCount = null;
				eraWideCount = null;
				scheduleWideCount = null;
				requestedWideCount = null;
				cdSearchCount = null;
				firstsKnown = new Map();
				// 새 목록은 맨 위부터 보인다(상자가 남아 있으면 스크롤을 되돌린다).
				if (listScroll) listScroll.scrollTop = 0;
			}
			count = result.count;
			loadFirsts(result.results, clubSignal, shownList);
			if (!more && result.count === 0) {
				if (!upcoming) {
					loadCount(menteePlaysParams(wanted, current), clubSignal, id, (n) => (menteeCount = n));
					loadCount(
						requestedWidePlaysParams(wanted, current),
						clubSignal,
						id,
						(n) => (requestedWideCount = n)
					);
					loadCount(eraWidePlaysParams(wanted, current), clubSignal, id, (n) => (eraWideCount = n));
					loadCount(
						scheduleWidePlaysParams(wanted, current),
						clubSignal,
						id,
						(n) => (scheduleWideCount = n)
					);
					loadCount(
						cdSearchPlaysParams(wanted, current),
						clubSignal,
						id,
						(n) => (cdSearchCount = n)
					);
				}
				loadCount(wholePeriodPlaysParams(wanted, current), clubSignal, id, (n) => (wholeCount = n));
			}
		} catch (e) {
			if (id !== requestId) return false;
			console.error('선곡 기록 로딩 실패', e);
			error = '불러오지 못했습니다';
			// 새 목록이 실패하면 남겨 둔 행을 비운다: 남기면 '더 보기'의 실패 줄과, 옛 offset 으로 부르는
			// 그 '다시 시도'가 보인다.
			if (!more) {
				rows = [];
				count = null;
				offset = 0;
				shownList = 0;
				clubCount = null;
				clubFailed = false;
				shownClubQuery = null;
				menteeCount = null;
				wholeCount = null;
				eraWideCount = null;
				scheduleWideCount = null;
				requestedWideCount = null;
				cdSearchCount = null;
			}
		} finally {
			if (id === requestId) {
				loading = false;
				replacing = false;
			}
		}
		return true;
	}

	// 빈 목록이면 같은 조건에서 견습 포함을 켠 선곡 수(지기를 골랐고 견습 포함이 꺼짐), 기간만 전체 기간으로
	// 바꾼 선곡 수(전체 기간이 아님), 신청곡 필터만 푼 수(신청곡 필터가 있음), 시대만 모든 시대로 바꾼 수(시대를
	// 고름), 요일·타임 필터만 푼 수(요일이나 타임을 고름)를 묻는다. 클럽 수와 같은 신호(clubSignal)를 써서 다음 새 목록이 끊고, 그
	// 목록(id)이 아직 보일 때만 set 으로 쓴다. 실패하면 null 로 둔다. query 가 null 이면 묻지 않는다.
	/**
	 * @param {URLSearchParams | null} query
	 * @param {AbortSignal} signal
	 * @param {number} id
	 * @param {(count: number | null) => void} set
	 */
	function loadCount(query, signal, id, set) {
		if (!query) return;
		cachedJson(`/api/plays?${query}`, signal)
			.then((result) => (typeof result?.count === 'number' ? result.count : null))
			.catch(() => null)
			.then((answer) => {
				if (!signal.aborted && shownList === id) set(answer);
			});
	}

	// 방금 받은 쪽(rows)의 '첫 선곡'을 묻는다(stats/firsts, 그 쪽의 기간만, playFirsts.js). 목록마다의 신호
	// (clubSignal)를 쓴다: 다음 쪽의 load 가 끊는 listAbort 를 쓰면 '모두 보기'의 앞 쪽 답이 버려진다. 답은 그
	// 쪽이 속한 목록(list, 그때의 shownList)이 아직 보일 때만 합친다. 실패는 아무 말 없이 넘긴다.
	/**
	 * @param {import('$lib/playHistory.js').Play[]} rows
	 * @param {AbortSignal} signal
	 * @param {number} list
	 */
	function loadFirsts(rows, signal, list) {
		const query = firstsWindowParams(rows);
		if (!query) return;
		cachedJson(`/api/stats/firsts?${query}`, signal)
			.then((answer) => {
				if (!signal.aborted && shownList === list) firstsKnown = mergeFirsts(firstsKnown, answer);
			})
			.catch(() => {});
	}

	// '더 보기'는 불러오는 동안 포커스를 지키도록 disabled 대신 aria-disabled 로 끄고(그동안 누르면 아무것도
	// 하지 않는다), 다 받으면 사라지거나 '다시 시도'로 바뀌어 포커스를 잃는다.
	// 그래서 새로 온 첫 행의 타임 링크로(실패하면 '다시 시도'로) 포커스를 옮긴다. 그 사이 다른 곳을
	// 골랐거나 필터를 바꿨으면 그대로 둔다.
	let listCard;
	let moreBar;
	async function loadMore() {
		if (loading || restLoading) return;
		const first = rows.length;
		if (!(await load(true))) return;
		await focusLoaded(first);
	}
	/** @param {number} first 새로 온 첫 행의 자리 */
	async function focusLoaded(first) {
		await tick();
		const active = document.activeElement;
		if (active && active !== document.body && !moreBar?.contains(active)) return;
		const row = error ? null : listCard?.querySelectorAll('tbody tr')[first];
		(row?.querySelector('a') ?? moreBar?.querySelector('button'))?.focus();
	}

	// '모두 보기': 남은 선곡을 CSV 저장과 같은 크기(EXPORT_PAGE_SIZE)의 쪽으로 끝까지 불러온다. 인쇄와
	// 브라우저 찾기가 목록 전체를 보게 한다. 필터를 바꾸면(load 가 false) 멈추고, 한 쪽이 실패하면 받은
	// 행을 남긴 채 '더 보기'의 '다시 시도'를 둔다. 도는 동안 단추는 둘 다 aria-disabled 로 비활성(쪽 사이에
	// loading 이 잠깐 false 가 되어도 그렇다).
	let restLoading = false;
	let restRun = 0;
	async function loadRest() {
		if (loading || restLoading) return;
		const run = ++restRun;
		const first = rows.length;
		restLoading = true;
		let done = false;
		try {
			while (count !== null && offset < count && !error) {
				if (!(await load(true, EXPORT_PAGE_SIZE))) return;
			}
			done = true;
		} finally {
			if (run === restRun) restLoading = false;
		}
		if (done) await focusLoaded(first);
	}

	// 목록의 '다시 시도'도 누르면 '불러오는 중...'으로 바뀌어 사라지므로, 먼저 목록 카드로 포커스를 옮긴다.
	// 또 실패했는데 포커스가 아직 카드에 있으면 새 '다시 시도'로 되돌린다.
	async function retryList(e) {
		const hadFocus = document.activeElement === e.currentTarget;
		if (hadFocus) listCard?.focus();
		if (!(await load())) return;
		if (!hadFocus || !error) return;
		await tick();
		if (document.activeElement === listCard)
			listCard.querySelector('.placeholder.error button')?.focus();
	}

	// 클럽 몫의 '다시 시도': 보이는 목록의 클럽 수만 그 목록의 쿼리로 다시 묻는다(늘 서버에, 실패는 기억하지 않는다).
	// 새 목록이 끊도록 지금의 clubAbort 신호를 쓰고, 답은 그 목록이 아직 보일 때만 적는다. 묻는 동안 단추는
	// 포커스를 지킨 채 aria-disabled 로 비활성이다(누르면 아무것도 하지 않는다). 또 실패하면 단추에 있던 포커스를 단추로 되돌리고(목록의 '다시 시도'와 같다), 몫이 오면 단추가
	// 사라지므로 목록 카드로 옮긴다.
	/** @type {HTMLButtonElement | null} */
	let clubRetryButton = null;
	async function retryClub(e) {
		if (clubRetrying) return;
		const hadFocus = document.activeElement === e.currentTarget;
		const id = shownList;
		const query = shownClubQuery;
		const signal = clubAbort.signal;
		if (!query) return;
		clubRetrying = true;
		/** @type {number | null} */
		let answer = null;
		let failed = false;
		try {
			const result = await cachedJson(`/api/plays?${query}`, signal);
			answer = typeof result?.count === 'number' ? result.count : null;
		} catch (err) {
			if (!signal.aborted) console.error('선곡 기록 로딩 실패 (클럽 수)', err);
			failed = true;
		}
		if (signal.aborted || shownList !== id) return;
		clubRetrying = false;
		clubCount = answer;
		clubFailed = failed;
		if (!hadFocus) return;
		await tick();
		const active = document.activeElement;
		if (active && active !== document.body && active !== clubRetryButton) return;
		(failed ? clubRetryButton : listCard)?.focus();
	}

	// 필터가 바뀌면 URL을 바꾸고(히스토리를 쌓지 않고, 포커스·스크롤도 그대로) 처음부터 다시 부른다.
	function apply() {
		goto(historyHref(filter()), { replaceState: true, keepFocus: true, noScroll: true });
		exportError = '';
		load();
	}

	// id 필터의 이름은 URL에 없으므로 그 대상의 순위에서 id 로 찾는다(실패하면 '작곡가 #id').
	/** @param {import('$lib/playHistory.js').HistoryTarget} wanted */
	async function loadTargetName(wanted) {
		const lookup = targetLookup(wanted);
		if (!lookup) return;
		try {
			const name = targetName(
				await cachedJson(`/api/stats/${lookup.endpoint}?${lookup.params}`),
				wanted
			);
			if (targets.includes(wanted)) {
				targetLabels = { ...targetLabels, [wanted.param]: targetText(wanted, name) };
				targetNames = { ...targetNames, [wanted.param]: name };
			}
		} catch (e) {
			console.error('선곡 기록 대상 이름 로딩 실패', e);
		}
	}

	// 표기 정리의 묶음(catalog/duplicates/, 전체 기간·전체 지기): id 필터와 검색이 쓰는 종류마다 이 페이지에서
	// 한 번만 부른다(부르는 중에도 다시 부르지 않는다). 못 받으면 그 종류의 줄을 두지 않는다. cachedJson 으로
	// 부르므로 통계 안의 다른 페이지가 방금 받은 종류는 다시 묻지 않는다.
	/** @type {Record<string, any>} */
	let duplicates = {};
	const askedKinds = new Set();
	/** @param {string} kind */
	async function loadDuplicates(kind) {
		if (askedKinds.has(kind)) return;
		askedKinds.add(kind);
		try {
			const result = await cachedJson(`/api/catalog/duplicates${duplicatesSearch(kind)}`);
			duplicates = { ...duplicates, [kind]: result };
		} catch (e) {
			console.error('표기만 다른 이름 로딩 실패', e);
		}
	}
	// id 필터마다 그 대상의 다른 표기와, 지금 조건에서 그 id 만 바꾼 링크(없으면 줄을 두지 않는다).
	// 조건을 바꾸면 링크도 따라 바뀌도록 filter() 대신 값을 하나하나 적는다. 표(PlayTable)의 링크도 이것을 쓴다.
	$: variantView = {
		period,
		start: customStart,
		end: customEnd,
		q,
		userId,
		includeMentees,
		requested,
		era,
		order,
		targets,
		cd,
		weekday,
		slot
	};
	$: variantLines = targets
		.map((target) => {
			const kind = spellingKindOf(target.param);
			const rows = kind ? spellingVariants(duplicates[kind], target.id) : [];
			const ownName = spellingNameOf(duplicates[kind], target.id);
			// 다른 행이 이름까지 같을 수 있다(이름은 유일하지 않다): 모두 그러면 머리가 '이름이 같은 항목',
			// 아니면 그 행에 '(같은 이름)'
			const lead = variantsLead(rows, ownName, kind);
			return {
				target,
				kind,
				lead,
				rows: rows.map((row) => ({
					...row,
					same: lead !== VARIANTS_SAME_NAME_LEAD && sameName(row.name, ownName),
					plays: (row.count ?? 0).toLocaleString('ko-KR'),
					href: variantHistoryHref(variantView, target, row.id)
				})),
				// 표기 정리를 그 이름(묶음에 적힌 그대로)으로 찾아 연다: 그 묶음이 맨 앞에, 이름에 표시가 된다
				catalog: catalogViewHref(ownName, kind)
			};
		})
		.filter((line) => line.rows.length);

	// 검색어와 표기만 다른 이름: 보이는 목록이 답한 검색어(shownQ)가 글자 그대로 들지 않지만, 검색이 loose=true 로
	// 함께 찾은 표기(searchVariants). 이름 종류(곡은 작품 번호로 묶으므로 뺀다)마다 한 줄, 다섯 개까지. 첫 검색에
	// 네 종류를 부른다. 그 표기로 다시 찾아도 이 목록과 같으므로 이름은 링크하지 않는다(표기 정리 링크만 둔다).
	const SEARCH_KINDS = SPELLING_KINDS.filter((spec) => spec.kind !== 'music');
	const SEARCH_LINE_MAX = 5;
	$: if (shownQ) SEARCH_KINDS.forEach((spec) => loadDuplicates(spec.kind));
	$: searchLines =
		shownQ && count !== null
			? SEARCH_KINDS.map((spec) => {
					const rows = searchVariants(duplicates[spec.kind], shownQ);
					return {
						kind: spec.kind,
						label: spec.label,
						rows: rows.slice(0, SEARCH_LINE_MAX).map((row) => ({
							...row,
							plays: (row.count ?? 0).toLocaleString('ko-KR')
						})),
						more: Math.max(rows.length - SEARCH_LINE_MAX, 0),
						catalog: catalogViewHref(searchCatalogName(duplicates[spec.kind], shownQ), spec.kind)
					};
				}).filter((line) => line.rows.length)
			: [];

	// 지금 조건의 목록과, id 필터의 이름·표기만 다른 이름을 부른다(처음 열 때와 afterNavigate).
	function loadView() {
		load();
		targets.forEach(loadTargetName);
		new Set(targets.map((t) => spellingKindOf(t.param)).filter(Boolean)).forEach(loadDuplicates);
	}
	onMount(loadView);
	// 이 페이지 안의 링크(곡·지기·표기만 다른 이름)와 뒤로·앞으로: 페이지를 새로 불러오지 않고 URL의 조건을 다시
	// 읽어 그 목록을 부른다(작곡가 페이지와 같다). 학기·지기 목록과 통계의 응답 기억은 그대로 남는다. 처음 열 때
	// (from 이 없거나 다른 경로)는 onMount 가, 조건을 바꿔 apply() 가 URL을 고친 goto 는 apply() 가 이미 불렀다.
	afterNavigate((navigation) => {
		if (navigation.type !== 'link' && navigation.type !== 'popstate') return;
		if (navigation.from?.url.pathname !== navigation.to?.url.pathname) return;
		const next = readHistoryQuery($page.url.searchParams);
		period = next.period;
		customStart = next.start;
		customEnd = next.end;
		q = query = next.q;
		userId = next.userId;
		includeMentees = next.includeMentees;
		requested = next.requested;
		era = next.era ?? '';
		order = next.order ?? '';
		targets = next.targets;
		cd = next.cd ?? '';
		weekday = next.weekday ?? '';
		slot = next.slot ?? '';
		targetLabels = Object.fromEntries(targets.map((t) => [t.param, targetText(t, null)]));
		targetNames = {};
		exportError = '';
		loadView();
	});
	// 선곡 기록을 떠나면(작곡가·통계·학기 결산 링크) 아직 기다리던 목록·클럽 수 요청을 끊어 다음 화면의 요청이
	// 먼저 가게 한다. requestId 를 올려 두므로 끊긴 요청의 catch 는 아무것도 적지 않고, '모두 보기'도 멈춘다.
	// CSV 저장도 멈춘다: 떠난 뒤에 파일이 내려받아지지 않는다.
	onDestroy(() => {
		++requestId;
		++restRun;
		listAbort.abort();
		clubAbort.abort();
		exportAbort.abort();
	});

	function onSearch() {
		q = query.trim();
		query = q;
		apply();
	}
	// 검색란을 ✕(또는 Escape)로 비우면 곧바로 전체를 보인다. Enter 도 search 이벤트를 보내지만
	// (브라우저에 따라 submit 앞이나 뒤에) 그때는 submit 이 검색하므로 넘어간다.
	let enterKey = false;
	const onSearchKeydown = (e) => (enterKey = e.key === 'Enter' && !e.isComposing);
	function onSearchEvent(e) {
		const byEnter = enterKey;
		enterKey = false;
		if (byEnter || e.currentTarget.value !== '' || !q) return;
		query = '';
		onSearch();
	}
	const onPeriodChange = (e) => {
		period = e.detail;
		apply();
	};
	// 빈 목록에서 기간만 전체 기간으로 넓힌다. 기간 select 로 고른 것과 같다(버튼이 사라지므로 포커스는 목록 카드로).
	function widenPeriod(e) {
		if (document.activeElement === e.currentTarget) listCard?.focus();
		period = ALL;
		apply();
	}
	// 빈 목록에서 지기만 전체 지기로 넓힌다(견습 포함도 끈다). 지기 select 로 전체 지기를 고른 것과 같다.
	function widenMember(e) {
		if (document.activeElement === e.currentTarget) listCard?.focus();
		userId = null;
		includeMentees = false;
		apply();
	}
	// 빈 목록에서 견습 포함만 켠다. 지기 옆 견습 포함 상자를 누른 것과 같다(버튼이 사라지므로 포커스는 목록 카드로).
	function widenMentees(e) {
		if (document.activeElement === e.currentTarget) listCard?.focus();
		includeMentees = true;
		apply();
	}
	// 빈 목록에서 신청곡 필터만 푼다. 신청곡 select 로 신청곡 포함을 고른 것과 같다.
	function widenRequested(e) {
		if (document.activeElement === e.currentTarget) listCard?.focus();
		requested = '';
		apply();
	}
	// 빈 목록에서 시대 필터만 푼다. 시대 select 로 모든 시대를 고른 것과 같다(URL 에서 era 가 빠진다).
	function widenEra(e) {
		if (document.activeElement === e.currentTarget) listCard?.focus();
		era = '';
		apply();
	}
	// 빈 목록에서 요일·타임 필터만 푼다. 요일 select 로 모든 요일을, 타임 select 로 모든 타임을 고른 것과 같다(URL
	// 에서 weekday·slot 이 빠진다; 버튼이 사라지므로 포커스는 목록 카드로).
	function widenSchedule(e) {
		if (document.activeElement === e.currentTarget) listCard?.focus();
		weekday = '';
		slot = '';
		apply();
	}
	// 빈 목록의 검색어를 음반 번호로 찾는다: 검색어를 지우고 음반 필터를 건다(표의 음반 링크와 같다). 보이는 목록이
	// 답한 검색어(shownQ)를 쓴다: 새 검색을 부르는 중에 눌러도 말에 보인 음반 번호로 찾는다.
	function searchCd(e) {
		if (document.activeElement === e.currentTarget) listCard?.focus();
		cd = readCd(shownQ);
		q = '';
		query = '';
		apply();
	}
	function onMemberChange(e) {
		userId = e.detail.userId;
		includeMentees = e.detail.includeMentees;
		apply();
	}
	function onRequestedChange(e) {
		requested = e.target.value;
		apply();
	}
	function onEraChange(e) {
		era = e.target.value;
		apply();
	}
	function onWeekdayChange(e) {
		weekday = e.target.value;
		apply();
	}
	function onSlotChange(e) {
		slot = e.target.value;
		apply();
	}
	// 순서를 바꾸면 같은 조건의 목록을 처음부터 다시 부른다(곁의 수는 순서와 상관이 없어 기억한 것을 쓴다).
	function onOrderChange(e) {
		order = e.target.value;
		apply();
	}
	// CSV 저장: 누른 때의 조건에 맞는 선곡을 모두(불러온 행만이 아니라) 받아 한 파일로 내려받는다.
	let exporting = false;
	let exported = 0; // 받은 선곡 수
	let exportTotal = 0;
	let exportError = '';
	let userName = ''; // 고른 지기의 이름(MemberSelect)
	let users = []; // MemberSelect 가 받은 지기 목록(표의 지기 이름 링크가 이름을 id 로 잇는다)
	let exportButton;
	// 페이지를 떠날 때(onDestroy)만 끊는다. 그 뒤에는 새 저장을 시작할 페이지가 없으므로 하나로 넉넉하다.
	const exportAbort = new AbortController();

	async function exportCsv() {
		if (exporting) return;
		const wanted = filter();
		// 저장하는 동안 단추는 포커스를 지키도록 aria-disabled 로 끈다. 그 사이 필터를 바꾸면(replacing) 진짜
		// disabled 가 되어 포커스를 잃으므로, 단추에 있었으면 끝난 뒤 돌려준다.
		const hadFocus = document.activeElement === exportButton;
		// 파일 이름에 누른 때의 기간·지기와 그 밖의 조건(id 필터, 시대, 신청곡, 검색어)을 넣는다(statFileName.js).
		const filename = downloadName(
			[
				'선곡기록',
				periodText,
				memberFileText({ userId, name: userName, includeMentees }),
				historyFileTags(wanted, targetNames),
				todayStamp()
			],
			'csv'
		);
		exporting = true;
		exported = 0;
		exportTotal = count ?? 0;
		exportError = '';
		const { signal } = exportAbort;
		try {
			const plays = await fetchAllPlays(
				async (from) => {
					const res = await fetch(
						`/api/plays?${playsParams(wanted, current, from, EXPORT_PAGE_SIZE)}`,
						{ signal }
					);
					if (!res.ok) throw new Error(`plays ${res.status}`);
					return res.json();
				},
				(done, total) => {
					exported = done;
					exportTotal = total;
				}
			);
			// 첫 선곡 열(#456): 받은 선곡의 가장 이른 날 ~ 가장 늦은 날에 처음 튼 곡을 한 번 더 묻는다(playFirsts.js).
			// 페이지의 firstsKnown 은 불러온 쪽만 알아 쓰지 않는다. 실패하면 저장도 실패한다: 빈 칸은 '첫 선곡이
			// 아니다'로 읽히므로 빈 열로 내려받지 않는다. 날짜가 있는 선곡이 없으면 묻지 않고 열을 비운다.
			let known = new Map();
			const firstsQuery = firstsWindowParams(plays);
			if (firstsQuery) {
				const res = await fetch(`/api/stats/firsts?${firstsQuery}`, { signal });
				if (!res.ok) throw new Error(`firsts ${res.status}`);
				known = mergeFirsts(known, await res.json());
			}
			const csvFirstIds = firstPlayIds(plays, known);
			// 마지막 쪽을 받은 뒤 떠났어도 내려받지 않는다.
			if (signal.aborted) return;
			downloadCsvTable(
				filename,
				PLAY_CSV_HEADERS,
				plays.map((play) => playCsvRow(play, csvFirstIds.has(play.id)))
			);
		} catch (e) {
			if (signal.aborted) return; // 페이지를 떠나 끊었다: 알릴 곳이 없다.
			console.error('선곡 기록 CSV 저장 실패', e);
			exportError = 'CSV를 만들지 못했습니다.';
		} finally {
			exporting = false;
		}
		// 그 사이 다른 곳을 골랐으면 그대로 둔다.
		await tick();
		const active = document.activeElement;
		if (hadFocus && (!active || active === document.body)) exportButton?.focus();
	}

	// 해제하면 단추가 사라지므로 포커스를 검색란으로 옮긴다.
	/** @param {import('$lib/playHistory.js').HistoryTarget} target */
	async function clearTarget(target) {
		targets = targets.filter((t) => t !== target);
		apply();
		await tick();
		searchInput.focus();
	}

	// 음반 필터를 해제한다. clearTarget 과 같이 포커스를 검색란으로 옮긴다.
	async function clearCd() {
		cd = '';
		apply();
		await tick();
		searchInput.focus();
	}

	// 머리말의 기간과, 직접 지정을 고르면 입력란에 채울 범위(지금 보이는 기간, 전체 기간이면 이번 학기).
	// 학기의 날짜는 학기 목록(PeriodSelect)의 연도·학기로 정한다(백엔드의 semester_id 와 같은 규칙).
	let semesters = [];
	$: ({ text: periodText, shown: shownRange } = historyPeriod(
		{ period, start: customStart, end: customEnd },
		current,
		semesters
	));
	// 고른 학기가 진행 중이면 '진행 중 · 2026-11-07까지', 시작 전이면 '시작 전 · 2027-03-01부터'
	// (통계와 같다; current.end 는 페이지를 연 날). 이번 학기·전체 기간·직접 지정은 ''.
	$: semesterRange = semesterRangeOf(period, semesters);
	$: ongoing = ongoingText(semesterRange, current.end);
	$: upcoming = upcomingText(semesterRange, current.end);
	// 타임 select 의 타임들: 기간이 한 학기(목록에 있는 이번 학기, 고른 학기)면 그 학기의 타임 수까지, 아니면 기간에
	// 걸친, 시작한 학기들 가운데 가장 큰 타임 수까지(통계와 같은 slotChoices·spanSlotCount; 겹치는 학기가 없으면 학기
	// 목록의 가장 큰 수). 그보다 큰 고른 타임(?slot=9)도 둔다. 한 학기면 각 타임에
	// 그 학기의 시각을 붙인다('3타임 · 13:40~15:35', 통계의 타임별 선곡 툴팁과 같다). 전체 기간·직접 지정·목록에 없는
	// 이번 학기는 그 기간에 걸친 학기들의 시각이 모두 같을 때만 붙인다(spanSlotHours, 통계와 같다). 그 밖에는
	// '3타임'. 탭 제목·CSV 이름은 '3타임' 그대로.
	$: slotSemesterId =
		period === CURRENT ? semesterIdOf(semesterOf(current.start), semesters) : period;
	$: slotSemester = semesters.find((s) => String(s.id) === slotSemesterId);
	// 한 학기가 아닌 기간의 범위: 시각(spanSlotHours)과 타임 수(spanSlotCount)가 같은 학기들을 본다.
	$: spanRange =
		!slotSemester && [ALL, CUSTOM, CURRENT].includes(period)
			? period === CUSTOM
				? { start: customStart, end: customEnd }
				: period === ALL
					? { start: '', end: '' }
					: current
			: null;
	$: spanHours = spanRange ? spanSlotHours(semesters, spanRange, current.end) : null;
	$: slotHourList = slotHours(slotSemester) ?? spanHours?.hours ?? null;
	$: slotOptions = slotChoices(
		semesters,
		slotSemester,
		slot,
		spanRange ? spanSlotCount(semesters, spanRange, current.end) : 0
	);
	$: statLink = statHref({
		period,
		start: customStart,
		end: customEnd,
		q,
		userId,
		includeMentees,
		requested,
		era,
		weekday,
		slot
	});
	/** @param {string} period @param {string} requested @param {string} weekday @param {string} slot */
	const reportUrl = (period, era, requested, weekday, slot) => {
		const url = new URL(reportHref(period), 'http://localhost');
		writeStatEra(url.searchParams, era);
		writeStatRequested(url.searchParams, requested);
		writeStatWeekday(url.searchParams, weekday);
		writeStatSlot(url.searchParams, slot);
		return url;
	};
	// '학기 결산' 링크(통계의 것과 같다): 기간이 학기면 그 학기의, 아니면 가장 최근의 시작한 학기의 결산.
	// 지기를 골랐으면 그 지기(와 견습 포함)의 개인 결산. 시대와 신청곡만·신청곡 제외, 요일·타임도 잇는다(결산에도
	// 그 select 가 있다). 검색어·id 필터·음반은 결산에 없으므로 잇지 않는다.
	$: reportLink = statQueryHref(
		reportUrl(period, era, requested, weekday, slot),
		userId
			? { scope: 'individual', userId, includeMentees }
			: { scope: 'all', userId: null, includeMentees: false }
	);
	// 작곡가로 좁힌 목록은 그 작곡가 페이지를 링크한다(행의 작곡가 링크와 같은 기간·지기·신청곡·요일·타임).
	$: composerTarget = targets.find((t) => t.param === 'composer_id');
	$: composerLink =
		composerTarget &&
		composerHref(composerTarget.id, {
			period,
			start: customStart,
			end: customEnd,
			userId,
			includeMentees,
			requested,
			weekday,
			slot
		});
	$: hasMore = count !== null && offset < count;
	$: shareText = clubShareText(count, clubCount, '곡');
	// 행이 있는 목록에서만 몫 대신 실패를 말한다: 빈 목록의 말은 클럽 수 없이 쓰고(통계의 빈 화면과 같다),
	// 목록 자체가 실패하면 count 가 null 이라 목록의 '다시 시도'만 남는다.
	$: clubShareFailed = clubFailed && count !== null && count > 0;
	// 빈 목록의 말과 '견습 포함해 찾기'·'전체 기간에서 찾기'·'전체 지기에서 찾기'·'신청곡 포함해 찾기'·
	// '모든 시대에서 찾기'(시대를 골랐고 시작하지 않은 학기가 아니면 보이고, 모든 시대에도 없으면 감춘다),
	// '모든 요일에서 찾기'(요일이나 타임을 고르면 같은 규칙; '모든 타임'·'모든 요일·타임'은 건 필터를 따른다).
	// 검색어를 음반 번호로 읽은 선곡이 있으면 그 수와 '음반 번호로 찾기'를 맨 앞에 둔다.
	// clubCount·menteeCount·wholeCount·eraWideCount·requestedWideCount·cdSearchCount·scheduleWideCount 는 보이는
	// 목록의 것이라 늦게 와도 그 목록과 맞는다. 요일도 타임도 없으면 scheduleWide 를 넘기지 않는다(오늘과 같다).
	// 지기의 말은 고른 요일·타임·시대를 통계의 차례로 이름한다(narrowed): '이 지기의 2타임 낭만 선곡이 없습니다'.
	$: scheduleLabel = scheduleWideLabel({ weekday, slot });
	$: emptyList = emptyListText(
		{
			period,
			userId,
			upcoming,
			requested,
			includeMentees,
			era,
			narrowed: [weekdayText(weekday), slotText(slot), eraText(era)].filter(Boolean).join(' ')
		},
		clubCount,
		menteeCount,
		wholeCount,
		eraWideCount,
		requestedWideCount,
		{ cd: readCd(shownQ), count: cdSearchCount },
		scheduleLabel ? { label: scheduleLabel, count: scheduleWideCount } : undefined
	);
	// 인쇄본에만: 불러온 행만 실린다는 말('n / N'과 더 보기·모두 보기가 보일 때와 같은 조건).
	$: printNote = hasMore ? partialPrintText(rows.length, count) : '';
	// 탭 제목: id 필터(이름을 찾기 전에는 '작곡가 #12'), 음반('음반 DG-4471'), 요일·타임('월요일 · 3타임'),
	// 시대(모든 시대는 빼고), 신청곡(신청곡 포함은 빼고),
	// 지기, 기간(이번 학기는 빼고). 통계의 제목·CSV 파일 이름과 같은 말이다. 검색어는 넣지 않는다:
	// '가상 작곡가 D · 시대 미상 · 신청곡만 · 전체 기간 · 선곡 기록'.
	$: tabTitle = pageTitle(
		...targets.map((t) => targetNames[t.param] || targetText(t, null)),
		cd ? `음반 ${cd}` : '',
		weekdayText(weekday),
		slotText(slot),
		eraText(era),
		REQUESTED_LABEL[requested] ?? '',
		memberFileText({ userId, name: userName, includeMentees }),
		periodTitle({ period, start: customStart, end: customEnd }, semesters),
		'선곡 기록'
	);
	// 종이에만: 머리말의 날짜 뒤에 학기 이름과 지기, 시대·신청곡·요일·타임(시각까지), 순서. 통계의 printView 와
	// 같은 차례다. 화면에서는 툴바의 고르기가 말한다. 지기를 고르지 않았으면 지기는 넣지 않는다(탭 제목과 같다).
	// '2026-1학기 · 가상일+견습 · 낭만 · 2타임 · 11:35~13:30 · 오래된 순'
	$: printView = pageTitle(
		printViewText(
			{ period, start: customStart, end: customEnd },
			semesters,
			memberFileText({ userId, name: userName, includeMentees })
		),
		eraText(era),
		REQUESTED_LABEL[requested] ?? '',
		weekdayText(weekday),
		slotTipName(slotText(slot), slotHourList),
		order === ORDER_OLDEST ? '오래된 순' : ''
	);
</script>

<svelte:head>
	<title>{tabTitle}</title>
</svelte:head>

<div class="history-page">
	<header class="page-header">
		<div class="title-group">
			<h1>선곡 기록</h1>
			<span class="period">{periodText}</span>
			{#if ongoing}<span class="period">{ongoing}</span>{/if}
			{#if upcoming}<span class="period">{upcoming}</span>{/if}
			{#if printView}<span class="period print-only">{printView}</span>{/if}
			<a class="stat-link" href={statLink}>통계</a>
			<a class="stat-link" href="/stat/composers">작곡가 정리</a>
			<a class="stat-link" href={reportLink}>학기 결산</a>
			<!-- 작곡가 페이지의 '선곡 기록'이 이 목록을 연다(#38): 거꾸로 가는 링크 -->
			{#if composerLink}
				<a class="stat-link" href={composerLink} title="이 작곡가 페이지 열기">작곡가 페이지</a>
			{/if}
		</div>
	</header>

	<div class="toolbar" class:chipless={!targets.length && !cd}>
		<form class="search" role="search" on:submit|preventDefault={onSearch}>
			<input
				type="search"
				bind:value={query}
				bind:this={searchInput}
				on:keydown={onSearchKeydown}
				on:search={onSearchEvent}
				placeholder="작곡가, 곡, 연주자, 지휘자, 오케스트라"
				aria-label="선곡 검색"
			/>
			<button type="submit">검색</button>
		</form>
		<div class="filters">
			{#each targets as target (target.param)}
				<span class="target">
					{targetLabels[target.param]}
					<button
						class="tool-btn"
						on:click={() => clearTarget(target)}
						aria-label={`${targetLabels[target.param]} 필터 해제`}
					>
						해제
					</button>
				</span>
			{/each}
			{#if cd}
				<span class="target">
					음반: {cd}
					<button class="tool-btn" on:click={clearCd} aria-label={`음반: ${cd} 필터 해제`}>
						해제
					</button>
				</span>
			{/if}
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
				bind:loadedUsers={users}
				emptyLabel="전체 지기"
				on:change={onMemberChange}
			/>
			<select value={requested} on:change={onRequestedChange} aria-label="신청곡">
				<option value="">신청곡 포함</option>
				<option value="true">신청곡만</option>
				<option value="false">신청곡 제외</option>
			</select>
			<select value={era} on:change={onEraChange} aria-label="시대">
				<option value="">모든 시대</option>
				{#each ERAS as value (value)}
					<option {value}>{eraText(value)}</option>
				{/each}
			</select>
			<select value={weekday} on:change={onWeekdayChange} aria-label="요일">
				<option value="">모든 요일</option>
				{#each WEEKDAY_IDS as value (value)}
					<option {value}>{weekdayText(value)}</option>
				{/each}
			</select>
			<select value={slot} on:change={onSlotChange} aria-label="타임">
				<option value="">모든 타임</option>
				{#each slotOptions as value (value)}
					<option {value}>{slotTipName(slotText(value), slotHourList)}</option>
				{/each}
			</select>
			<select value={order} on:change={onOrderChange} aria-label="순서">
				<option value="">최근 순</option>
				<option value={ORDER_OLDEST}>오래된 순</option>
			</select>
		</div>
	</div>

	<!-- 표기만 다른 이름(표기 정리의 묶음): 그 선곡은 이 목록에 들지 않으므로 알리고, 이 목록에서 그 필터의
	     id 만 바꿔 연다. 링크는 페이지를 새로 불러오지 않는다(afterNavigate 가 URL을 다시 읽는다).
	     이름은 띄어쓰기가 달라도 보이도록 그대로 둔다 -->
	{#each variantLines as line (line.target.param)}
		<p class="variants-note">
			{line.lead}: {#each line.rows as row, i (row.id)}{i ? ', ' : ''}‘<a
					class="variant"
					href={row.href}>{row.name}</a
				>’{#if row.same}(같은 이름){/if} 선곡 {row.plays}회{/each}
			(전체 기간). 이 목록에는 들지 않습니다. ·
			<a href={line.catalog}>표기 정리</a>
		</p>
	{/each}
	<!-- 검색어와 표기만 다른 이름: 검색은 띄어쓰기·마침표·줄표·대소문자만 다른 표기도 함께 찾으므로(loose=true)
	     놓친 것이 아니라 함께 찾은 것을 알린다. 그 표기로 다시 찾아도 같은 목록이므로 이름은 글로만 두고,
	     표기를 합칠 수 있도록 표기 정리 링크를 둔다. 수는 전체 기간이다(기간·지기 등으로 이 목록에서는 빠질 수 있다) -->
	{#each searchLines as line (line.kind)}
		<p class="variants-note">
			표기만 다른 {line.label}도 함께 찾았습니다: {#each line.rows as row, i (row.id)}{i
					? ', '
					: ''}‘{row.name}’ 선곡 {row.plays}회{/each}{#if line.more}&nbsp;외
				{line.more.toLocaleString('ko-KR')}개{/if}
			(전체 기간) ·
			<a href={line.catalog}>표기 정리</a>
		</p>
	{/each}

	<div class="result-bar">
		<p class="result-count" aria-live="polite">
			{#if count !== null}
				총 {count.toLocaleString('ko-KR')}곡{#if shownQ}&nbsp;· '{shownQ}' 검색{/if}{#if shareText}&nbsp;·
					<span title="같은 조건에서 클럽 전체가 튼 선곡 중 이 지기의 몫">{shareText}</span
					>{:else if clubShareFailed}&nbsp;·
					<span class="more-error">클럽 몫을 불러오지 못했습니다</span>
					<!-- 인쇄에서도 문장은 남고(몫이 빠졌다는 것), 단추만 숨는다 -->
					<button
						class="tool-btn"
						bind:this={clubRetryButton}
						on:click={retryClub}
						aria-disabled={clubRetrying ? 'true' : undefined}
						aria-label="클럽 몫 다시 시도">다시 시도</button
					>{/if}
			{/if}
			<!-- 목록이 실패하면 화면 낭독기에만 알린다('더 보기'의 실패는 그 '다시 시도'가 말한다). -->
			{#if error && rows.length === 0}<span class="sr-only"
					>선곡 목록을 불러오지 못했습니다. 선곡 목록 다시 시도로 다시 부를 수 있습니다.</span
				>{/if}
		</p>
		<div class="export">
			<span class="more-error" aria-live="polite">{exportError}</span>
			<button
				class="tool-btn"
				bind:this={exportButton}
				on:click={exportCsv}
				disabled={!count || replacing}
				aria-disabled={exporting ? 'true' : undefined}
				title="조건에 맞는 선곡을 모두 CSV로 저장"
			>
				{exporting
					? `CSV 준비 중… ${exported.toLocaleString('ko-KR')} / ${exportTotal.toLocaleString('ko-KR')}`
					: 'CSV 저장'}
			</button>
		</div>
	</div>
	<!-- 인쇄본에만 보인다: 개수 줄의 '총 N곡'을 종이에서 '이 인쇄본에 N곡'으로 읽지 않도록 -->
	{#if printNote}<p class="print-note">{printNote}</p>{/if}

	<section
		class="card"
		aria-label="선곡 목록"
		aria-busy={replacing}
		tabindex="-1"
		bind:this={listCard}
	>
		{#if rows.length > 0}
			<!-- 긴 목록은 이 상자 안에서 스크롤해 머리줄이 남는다. 키보드로도 스크롤하게 포커스를 준다(DataTable 과 같다). -->
			<!-- svelte-ignore a11y-no-noninteractive-tabindex -->
			<div
				class="list-scroll"
				class:stale={replacing}
				role="region"
				aria-label="선곡 목록 표"
				tabindex="0"
				bind:this={listScroll}
				use:keepFocusBelowHeader
			>
				<PlayTable
					{rows}
					composerPeriod={{
						period,
						start: customStart,
						end: customEnd,
						userId,
						includeMentees,
						requested,
						weekday,
						slot
					}}
					listView={variantView}
					{users}
					q={shownQ}
					{firstIds}
				/>
			</div>
		{:else if loading}
			<div class="placeholder">불러오는 중...</div>
		{:else if error}
			<div class="placeholder error">
				{error}
				<button class="tool-btn" on:click={retryList} aria-label="선곡 목록 다시 시도"
					>다시 시도</button
				>
			</div>
		{:else if count === 0}
			<div class="placeholder">
				{emptyList.text}
				{#if emptyList.searchCd}
					<button class="tool-btn" on:click={searchCd} title="검색어를 음반 번호로 찾기"
						>음반 번호로 찾기</button
					>
				{/if}
				{#if emptyList.widenMentees}
					<button class="tool-btn" on:click={widenMentees} title="견습 포함을 켜고 다시 찾기"
						>견습 포함해 찾기</button
					>
				{/if}
				{#if emptyList.widenPeriod}
					<button
						class="tool-btn"
						on:click={widenPeriod}
						title="기간만 전체 기간으로 바꿔 다시 찾기">전체 기간에서 찾기</button
					>
				{/if}
				{#if emptyList.widenMember}
					<button class="tool-btn" on:click={widenMember} title="지기만 전체 지기로 바꿔 다시 찾기"
						>전체 지기에서 찾기</button
					>
				{/if}
				{#if emptyList.widenRequested}
					<button class="tool-btn" on:click={widenRequested} title="신청곡 필터만 풀어 다시 찾기"
						>신청곡 포함해 찾기</button
					>
				{/if}
				{#if emptyList.widenEra}
					<button class="tool-btn" on:click={widenEra} title="시대 필터만 풀어 다시 찾기"
						>모든 시대에서 찾기</button
					>
				{/if}
				{#if emptyList.widenSchedule}
					<button class="tool-btn" on:click={widenSchedule} title="요일·타임 필터만 풀어 다시 찾기"
						>모든 {scheduleLabel}에서 찾기</button
					>
				{/if}
			</div>
		{/if}
	</section>

	{#if rows.length > 0}
		<div class="more" bind:this={moreBar}>
			{#if error}
				<span class="more-error" id="more-error">더 불러오지 못했습니다.</span>
				<button
					class="tool-btn"
					on:click={loadMore}
					aria-label="더 보기 다시 시도"
					aria-describedby="more-error">다시 시도</button
				>
			{:else if hasMore}
				<button
					class="tool-btn"
					on:click={loadMore}
					aria-disabled={loading || restLoading ? 'true' : undefined}
				>
					{loading && !restLoading ? '불러오는 중...' : '더 보기'}
				</button>
				<!-- 한 학기쯤(SHOW_ALL_LIMIT 곡 이하)의 목록만: 수천 곡을 한 페이지에 쌓지 않는다 -->
				{#if count <= SHOW_ALL_LIMIT}
					<button
						class="tool-btn"
						on:click={loadRest}
						aria-disabled={loading || restLoading ? 'true' : undefined}
						title="남은 선곡을 모두 불러오기"
					>
						{restLoading
							? `불러오는 중… ${rows.length.toLocaleString('ko-KR')} / ${count.toLocaleString('ko-KR')}`
							: '모두 보기'}
					</button>
				{/if}
				{#if !restLoading}
					<span class="more-count"
						>{rows.length.toLocaleString('ko-KR')} / {count.toLocaleString('ko-KR')}</span
					>
				{/if}
			{/if}
		</div>
	{/if}
</div>

<style>
	/* 통계 페이지와 같은 여백·머리말·컨트롤 */
	.history-page {
		padding: 24px 32px;
		width: 100%;
		box-sizing: border-box;
	}
	.page-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 16px;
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
	.period,
	.result-count,
	.more-count,
	.variants-note,
	.print-note {
		font-family: var(--small-medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--small-medium-font-size, 13px);
		color: var(--gray-gray-600, #7c7c7c);
	}
	.variants-note {
		margin: 16px 0 -8px;
	}
	/* 화면에서는 '더 보기' 옆의 'n / N'이 말하므로 인쇄에만 보인다(@media print) */
	.print-note {
		display: none;
		margin: -4px 0 8px;
	}
	/* 인쇄한 머리말의 보기(아래 @media print). 긴 이름은 낱말 사이에서만 줄을 바꾼다(통계와 같다) */
	.print-only {
		display: none;
		word-break: keep-all;
	}
	.stat-link,
	.variants-note a {
		font-family: var(--small-medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--small-medium-font-size, 13px);
		color: var(--primary-primary-800, #6a5134);
		text-underline-offset: 3px;
	}
	/* 띄어쓰기가 다른 표기도 그대로 보이도록(표기 정리, 작곡가 페이지와 같다) */
	.variants-note .variant {
		white-space: pre-wrap;
	}
	.toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px 16px;
	}
	.search,
	.filters {
		display: flex;
		align-items: center;
		gap: 10px;
		margin: 0;
	}
	.filters {
		flex-wrap: wrap;
		gap: 10px 16px;
	}
	input,
	select {
		font-family: var(--medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--medium-font-size, 16px);
		padding: 6px 10px;
		border: 1px solid var(--control-border);
		border-radius: 6px;
		background: var(--secondary-secondary-50, #fffdfc);
		color: var(--gray-gray-950, #1a1a1a);
	}
	input[type='search'] {
		width: 300px;
	}
	.search button,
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
	.search button:hover,
	.tool-btn:hover {
		background: var(--secondary-secondary-200, #fdf1e4);
	}
	/* 통계 drill-down 에서 온 id 필터: 입력란과 같은 테두리 */
	.target {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		padding: 4px 6px 4px 10px;
		border: 1px solid var(--control-border);
		border-radius: 6px;
		background: var(--secondary-secondary-50, #fffdfc);
		font-family: var(--medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--small-medium-font-size, 13px);
		color: var(--gray-gray-950, #1a1a1a);
	}
	/* 일하는 동안의 단추(더 보기·모두 보기·CSV 저장·클럽 몫 다시 시도)는 포커스를 지키려 disabled 대신
	   aria-disabled 로 끈다: 같은 모습으로 보인다 */
	.tool-btn:disabled,
	.tool-btn[aria-disabled='true'] {
		cursor: default;
		opacity: 0.6;
	}
	.result-bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		margin: 20px 0 8px;
	}
	.result-count {
		min-height: 1.5em;
		margin: 0;
	}
	.export {
		display: flex;
		align-items: center;
		gap: 12px;
		font-family: var(--small-medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--small-medium-font-size, 13px);
		font-variant-numeric: tabular-nums;
	}
	/* ChartCard 와 같은 카드 */
	.card {
		background: var(--secondary-secondary-50, #fffdfc);
		border: 1px solid var(--gray-gray-300, #d4d4d4);
		border-radius: 8px;
		box-shadow: 4px 4px 5px 0px rgba(0, 0, 0, 0.08);
		padding: 12px;
	}
	/* 레이아웃의 main 은 스크롤하지 않는 스크롤 상자라 sticky 머리줄이 붙지 못하므로, 표에 제 스크롤 상자를 준다 */
	.list-scroll {
		max-height: calc(100vh - 200px);
		overflow: auto;
	}
	/* 새 목록을 부르는 동안 남겨 둔 행(작곡가 정리의 table.stale 과 같다) */
	.list-scroll.stale {
		opacity: 0.6;
	}
	.placeholder {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 12px;
		height: 160px;
		color: var(--gray-gray-500, #9f9f9f);
		font-family: var(--medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--medium-font-size, 16px);
		/* 말과 버튼이 한 줄에 다 들어가지 않으면(좁은 창) 버튼을 다음 줄로 넘긴다. 버튼의 말은 끊지 않는다. */
		flex-wrap: wrap;
		align-content: center;
		padding: 0 16px;
		text-align: center;
	}
	.placeholder .tool-btn {
		white-space: nowrap;
	}
	.placeholder.error,
	.more-error {
		color: var(--danger-fg, #9f2436);
	}
	.more {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 12px;
		margin-top: 16px;
		font-family: var(--small-medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--small-medium-font-size, 13px);
	}
	/* 인쇄에는 불러온 행을 모두 싣는다(한 화면만큼 자르지 않는다) */
	@media print {
		:global(.list-scroll) {
			max-height: none !important;
			overflow: visible !important;
		}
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
		.history-page {
			padding: 0;
		}
		.card {
			box-shadow: none;
		}
		.history-page :global(.print-note) {
			display: block !important;
		}
		/* 검색어는 개수 줄에 남는다. 버튼은 모두 뺀다: .toolbar 의 것(해제, 기간·지기 고르기 안의 적용·다시 시도,
		   나중에 툴바에 더할 버튼도)까지. 고르기(기간·직접 지정의 날짜, 지기·견습 포함, 신청곡, 시대, 요일, 타임,
		   순서)도 뺀다: 머리말의 printView 가 글로 말한다(통계와 같다). 필터 칩(작곡가·음반)은 남고, 칩이 없으면
		   빈 툴바는 자리를 차지하지 않는다 */
		.print-only {
			display: inline !important;
		}
		.toolbar select,
		.toolbar :global(.period-select),
		.toolbar :global(.member-select),
		.toolbar.chipless {
			display: none !important;
		}
		.search,
		.stat-link,
		.export,
		.more .tool-btn,
		.placeholder .tool-btn,
		.result-count .tool-btn,
		.toolbar :global(button) {
			display: none;
		}
		/* 곡 이름은 낱말 사이에서만 줄을 바꾼다(작곡가 페이지와 같다) */
		.list-scroll :global(table) {
			word-break: keep-all;
		}
	}
	/* 통계 페이지의 .sr-only 와 같다: 보이지 않고 화면 낭독기만 읽는다. */
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
		white-space: nowrap;
	}
</style>
