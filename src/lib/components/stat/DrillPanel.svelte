<script>
	import { onMount, createEventDispatcher } from 'svelte';
	import DataTable from './DataTable.svelte';
	import {
		DRILL_EMPTY_TEXT,
		drillStatusText,
		drillSubtitle,
		drillWorksTable,
		previousCountLinks
	} from '$lib/statDrill.js';
	import { workDateLinks } from '$lib/statFirsts.js';
	import { closeOnEscape } from '$lib/escapeKey.js';
	import { downloadCsvTable, tableCsv } from '$lib/csvTable.js';
	import { todayStamp } from '$lib/csv.js';
	import { downloadName } from '$lib/statFileName.js';
	import { REDUCED_MOTION_QUERY, scrollBehavior } from '$lib/chartMotion.js';

	// 순위 카드의 막대·행에서 연 패널: 그 대상의 곡(stats/works, 같은 기간·범위).
	/** @type {import('$lib/statDrill.js').DrillTarget} */
	export let target;
	export let works = null; // stats/works 응답
	export let previous = null; // 앞 학기의 같은 대상·범위의 stats/works 응답. 주면 표에 지난 학기 칸이, 부제에 그 학기의 총 곡 수가 붙는다.
	export let loading = false;
	export let error = '';
	export let scopeLabel = '';
	export let historyLink = ''; // 같은 기간·범위·대상의 선곡 기록
	export let composerLink = ''; // 작곡가면 그 작곡가 페이지
	// 주면 곡 이름이 그 곡의 선곡 기록으로 가는 링크가 된다(stats/works 의 항목 → 주소 또는 null).
	/** @type {((item: { id: number | null }) => string | null) | null} */
	export let workLink = null;
	// 주면 지난 학기 칸의 횟수(1 이상)가 그 학기의 그 곡 선곡 기록으로 가는 링크가 된다(항목 → 주소 또는 null).
	/** @type {((item: { id: number | null }) => string | null) | null} */
	export let previousWorkLink = null;
	export let previousWorkTitle = ''; // 그 링크의 툴팁
	/** @type {(() => void) | null} */
	export let retry = null; // 주면 불러오지 못한 패널에 '다시 시도' 단추가 보인다.
	export let previousError = ''; // 불러오지 못한 앞 학기의 이름. 주면 표 아래에 알린다.
	/** @type {(() => void) | null} */
	export let retryPrevious = null; // 주면 그 알림에 앞 학기만 다시 부르는 '다시 시도' 단추가 보인다.
	/** @type {string | string[]} */
	export let fileTag = ''; // 내려받는 파일 이름에서 제목 뒤에 붙는 보기(기간, 지기 등, statFileName.js)
	export let note = ''; // 표 아래의 알림(예: 작품 번호가 같은 곡을 따로 센다, drillSplitNote)
	export let noteLink = null; // { href, text }: 알림 뒤에 붙는 링크(예: 표기 정리), ChartCard 와 같다
	// 곡이 없을 때의 말과 그 뒤의 넓히는 단추(통계의 빈 보기와 같은 말·단추, statCards.js 의 emptyPeriodState).
	// 단추를 누르면 widen 이벤트('weekday' | 'slot' | 'era' | 'requested' | 'mentees' | 'period' | 'scope')로 페이지의 보기를 바꾼다.
	export let emptyText = DRILL_EMPTY_TEXT;
	export let widen = {
		weekday: false,
		slot: false,
		era: false,
		requested: false,
		mentees: false,
		period: false,
		scope: false
	};

	const dispatch = createEventDispatcher();
	let panel;
	// 표의 정렬(DataTable): 다시 불러와 표가 잠시 사라져도 남는다. 페이지가 bind:tableSort 로 받아
	// URL에 둘 수 있다(통계의 sort 의 drill).
	/** @type {{ name: string, direction: import('$lib/tableSort.js').SortDirection } | null} */
	export let tableSort = null;
	let actionsWidth = 0; // 오른쪽 위 단추 줄의 너비(보이는 단추에 따라 바뀐다)

	// 열리면(대상마다 새로 만든다) 패널로 포커스를 옮긴다.
	onMount(() => {
		panel.focus({ preventScroll: true });
	});
	// 그리드 아래라 화면 밖일 수 있으므로 패널이 보일 만큼만 부드럽게(기기가 움직임 줄이기를 바라면 바로)
	// 스크롤한다. 페이지가 URL을 바꾼 뒤(goto 가 끝난 뒤)에 부른다: SvelteKit 의 noScroll 은 goto 가 끝날 때
	// 예전 스크롤 위치로 되돌려(scrollTo) 그 전에 시작한 부드러운 스크롤을 멈춘다.
	export function reveal() {
		panel?.scrollIntoView({
			block: 'nearest',
			behavior: scrollBehavior(matchMedia(REDUCED_MOTION_QUERY).matches)
		});
	}

	// 누르면 단추가 사라지므로, 포커스가 본문으로 떨어지지 않도록 먼저 패널로 옮긴다.
	function onRetry() {
		panel.focus();
		retry();
	}
	function onRetryPrevious() {
		panel.focus();
		retryPrevious();
	}
	// 넓히면 패널이 같은 대상으로 다시 불러오며 단추가 사라지므로, 이것도 먼저 패널로 포커스를 옮긴다.
	/** @param {'weekday' | 'era' | 'requested' | 'mentees' | 'period' | 'scope'} kind */
	function onWiden(kind) {
		panel.focus();
		dispatch('widen', kind);
	}

	// 보이는 표 그대로(순위·곡·횟수·처음·마지막, 지난 학기) 저장한다. 파일 이름은 카드의 CSV 저장과 같은 꼴.
	function saveCsv() {
		if (!table) return;
		const { headers, rows } = tableCsv(table);
		downloadCsvTable(downloadName(['통계', title, fileTag, todayStamp()], 'csv'), headers, rows);
	}

	$: title = `${target.name}의 곡`;
	$: items = works ? works.items : [];
	$: subtitle = drillSubtitle(target, scopeLabel, works, previous);
	$: table = items.length > 0 && drillWorksTable(works, target, previous);
	$: links = workLink ? items.map(workLink) : [];
	// 처음·마지막 날 → 그 하루, 그 곡의 선곡 기록(지기 없이: 날짜가 클럽 전체 기준이다).
	$: dateLinks = workDateLinks(items);
	// 지난 학기 칸의 횟수 → 그 학기의 그 곡 선곡 기록(previousWorkLink 를 주었을 때만).
	$: cellLinks = {
		...dateLinks,
		...previousCountLinks(table, items, previousWorkLink, previousWorkTitle)
	};
	// 화면 낭독기에 알리는 로드 상태. 줄은 처음부터(불러오는 중이라 빈 채로) 있어야 뒤의 문장이 읽힌다.
	$: statusText = drillStatusText(target.name, {
		loading,
		error,
		works,
		previousError,
		empty: emptyText
	});
</script>

<!-- 포커스가 패널 안에 있으면 Escape 도 닫기와 같다. -->
<section
	class="drill-panel"
	aria-label={title}
	tabindex="-1"
	bind:this={panel}
	use:closeOnEscape={() => dispatch('close')}
	style:--actions-width={`${actionsWidth}px`}
>
	<p class="sr-only" role="status">{statusText}</p>
	<div class="actions" bind:offsetWidth={actionsWidth}>
		{#if composerLink}
			<a class="history-link" href={composerLink}>작곡가 페이지</a>
		{/if}
		{#if historyLink && works && works.total_plays > 0}
			<a class="history-link" href={historyLink}>
				{works.total_plays.toLocaleString('ko-KR')}곡 모두 보기
			</a>
		{/if}
		{#if !loading && !error && table}
			<button
				class="tool-btn"
				on:click={saveCsv}
				title="데이터(CSV)로 저장"
				aria-label={`${title} CSV 저장`}
			>
				CSV 저장
			</button>
		{/if}
		<button
			class="tool-btn"
			on:click={() => dispatch('close')}
			aria-label={`${title} 닫기`}
			aria-keyshortcuts="Escape"
		>
			닫기
		</button>
	</div>
	{#if !loading && !error && table}
		<!-- 표는 행만큼만 높다(DataTable 의 fit). 곡이 적은 이름의 패널이 빈 틀이 되지 않는다. -->
		<DataTable {table} {title} {subtitle} {links} {cellLinks} bind:sort={tableSort} fit />
		{#if note}
			<p class="note">
				{note}{#if noteLink}&nbsp;· <a href={noteLink.href}>{noteLink.text}</a>{/if}
			</p>
		{/if}
		{#if previousError}
			<p class="previous-error">
				지난 학기({previousError}) 횟수를 불러오지 못했습니다.
				{#if retryPrevious}
					<button
						class="tool-btn"
						on:click={onRetryPrevious}
						aria-label={`${title} 지난 학기 다시 시도`}
					>
						다시 시도
					</button>
				{/if}
			</p>
		{/if}
	{:else}
		<div class="panel-title">{title}</div>
		<div class="panel-subtitle">{subtitle}</div>
		{#if loading}
			<div class="placeholder">불러오는 중...</div>
		{:else if error}
			<div class="placeholder error">
				{error}
				{#if retry}
					<button class="tool-btn" on:click={onRetry} aria-label={`${title} 다시 시도`}>
						다시 시도
					</button>
				{/if}
			</div>
		{:else}
			<!-- 버튼 차례는 통계의 빈 보기와 같다: 모든 요일, 모든 타임, 모든 시대, 신청곡 포함, 견습 포함, 전체 기간, 전체 통계 -->
			<div class="placeholder empty">
				<span>{emptyText}</span>
				{#if widen.weekday}
					<button
						class="tool-btn"
						on:click={() => onWiden('weekday')}
						title="요일 필터만 풀어 다시 보기">모든 요일에서 보기</button
					>
				{/if}
				{#if widen.slot}
					<button
						class="tool-btn"
						on:click={() => onWiden('slot')}
						title="타임 필터만 풀어 다시 보기">모든 타임에서 보기</button
					>
				{/if}
				{#if widen.era}
					<button
						class="tool-btn"
						on:click={() => onWiden('era')}
						title="시대 필터만 풀어 다시 보기">모든 시대에서 보기</button
					>
				{/if}
				{#if widen.requested}
					<button
						class="tool-btn"
						on:click={() => onWiden('requested')}
						title="신청곡 필터만 풀어 다시 보기">신청곡 포함해 보기</button
					>
				{/if}
				{#if widen.mentees}
					<button
						class="tool-btn"
						on:click={() => onWiden('mentees')}
						title="견습 포함을 켜고 다시 보기">견습 포함해 보기</button
					>
				{/if}
				{#if widen.period}
					<button
						class="tool-btn"
						on:click={() => onWiden('period')}
						title="기간만 전체 기간으로 바꿔 다시 보기">전체 기간에서 보기</button
					>
				{/if}
				{#if widen.scope}
					<button
						class="tool-btn"
						on:click={() => onWiden('scope')}
						title="범위만 전체로 바꿔 다시 보기">전체 통계 보기</button
					>
				{/if}
			</div>
		{/if}
	{/if}
</section>

<style>
	/* ChartCard 의 카드·버튼과 같은 모양 */
	.drill-panel {
		margin-top: 16px;
		background: var(--secondary-secondary-50, #fffdfc);
		border: 1px solid var(--gray-gray-300, #d4d4d4);
		border-radius: 8px;
		box-shadow: 4px 4px 5px 0px rgba(0, 0, 0, 0.08);
		padding: 12px;
		position: relative;
	}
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
	.tool-btn:hover {
		background: var(--secondary-secondary-200, #fdf1e4);
	}
	.actions {
		position: absolute;
		top: 12px;
		right: 12px;
		z-index: 2;
		display: flex;
		align-items: center;
		gap: 12px;
	}
	/* 통계 머리말의 '선곡 기록' 링크와 같은 모양 */
	.history-link {
		font-family: var(--small-medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--small-medium-font-size, 13px);
		color: var(--primary-primary-800, #6a5134);
		text-underline-offset: 3px;
	}
	/* DataTable 의 제목·부제와 같은 글꼴·색 */
	.panel-title {
		margin-top: 2px;
		text-align: center;
		font-family: var(--medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: 18px;
		font-weight: 700;
		color: var(--gray-gray-950, #1a1a1a);
	}
	/* 오른쪽 위의 단추와 겹치지 않도록, 가운데를 지킨 채 양쪽을 단추 줄 너비만큼 비운다(긴 이름은 줄을 바꾼다). */
	.drill-panel :global(.table-title),
	.panel-title {
		padding: 0 calc(var(--actions-width, 0px) + 12px);
	}
	.panel-subtitle {
		margin-top: 4px;
		text-align: center;
		font-family: var(--small-medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: 12px;
		color: var(--gray-gray-600, #7c7c7c);
	}
	.placeholder {
		display: flex;
		align-items: center;
		justify-content: center;
		height: 160px;
		color: var(--gray-gray-500, #9f9f9f);
		font-family: var(--medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--medium-font-size, 16px);
	}
	.placeholder.error {
		gap: 10px;
		color: var(--danger-fg, #9f2436);
	}
	/* 말과 단추(오류의 다시 시도와 같은 간격). 좁은 패널에서는 줄을 바꾼다.
	   빈 패널은 그 한 줄만큼만 높다(곡이 있는 패널보다 크지 않게). 불러오는 중·오류는 표가 올 자리라 160px 그대로. */
	.placeholder.empty {
		flex-wrap: wrap;
		gap: 10px;
		height: auto;
		padding: 20px 12px;
		text-align: center;
	}
	/* ChartCard 의 .note 와 같은 글꼴·색 */
	.note {
		margin: 4px 0 0;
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
	/* 통계 KPI 칸 아래의 알림(.kpi-error)과 같은 글꼴·색 */
	.previous-error {
		margin: 8px 0 0;
		text-align: center;
		font-family: var(--small-medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--small-medium-font-size, 13px);
		color: var(--danger-fg, #9f2436);
	}
	.previous-error .tool-btn {
		margin-left: 8px;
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
