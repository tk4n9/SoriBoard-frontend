<script context="module">
	let nextId = 0;
</script>

<script>
	import { createEventDispatcher } from 'svelte';
	import { tableRegionLabel } from '$lib/statTable.js';
	import { keepFocusBelowHeader } from '$lib/stickyFocus.js';
	import {
		canSortColumn,
		firstDirection,
		nextSort,
		sortColumnIndex,
		sortedOrder,
		sortLabel
	} from '$lib/tableSort.js';

	// 차트 카드의 '표로 보기': 차트와 같은 제목·부제와 수치를 표로 보인다(statTable.js 의 표).
	/** @type {import('$lib/statTable.js').Table} */
	export let table;
	export let title = '';
	export let subtitle = '';
	// 주면 행의 이름 칸이 단추가 되고, 누르면 그 행의 위치로 rowselect 를 알린다(drill-down).
	export let rowLabel = '';
	// 주면 행의 이름 칸이 그 주소로 가는 링크가 된다(행마다, 없는 행은 글자 그대로).
	/** @type {(string | null)[]} */
	export let links = [];
	// 주면 그 링크의 title(툴팁)이 된다.
	export let linkTitle = '';
	// 주면 이름이 아닌 칸도 링크가 된다: 열의 위치 → { hrefs: 행마다 주소(없는 행은 글자 그대로), title }.
	// reload 면 페이지를 새로 불러온다(같은 페이지의 다른 보기, 통계는 URL을 처음에만 읽는다).
	// titles(행마다 title, 없는 행은 title)를 주면 행마다 다른 툴팁이다.
	/** @type {Record<number, { hrefs: (string | null)[], title: string, titles?: (string | null)[], reload?: boolean }>} */
	export let cellLinks = {};
	// 이름 단추(rowLabel)가 있는 표에서 고른 행(열린 drill-down 패널의 대상): 배경·굵은 이름, aria-current.
	export let selectedRow = -1;
	// 짧은 표는 행만큼만 높아지고, 340px 를 넘으면 지금처럼 스크롤한다(처음 튼 작곡가·곡의 TableCard).
	export let fit = false;
	// 머리줄의 열 이름이 단추가 되어 누르면 그 열로 정렬한다(tableSort.js). 처음 튼 작곡가·곡처럼 카드에
	// 제 정렬 단추가 있는 표는 false. 정렬할 값이 없는 열(칸이 모두 '없음'·'—'·'첫 선곡')은 단추 없이 글자만.
	export let sortable = true;

	const dispatch = createEventDispatcher();

	const titleId = `stat-table-${++nextId}`;
	// 부제(기간·지기·총 몇 곡)는 표의 설명으로 읽힌다(차트의 이름이 부제까지 읽는 것처럼).
	const subtitleId = titleId + '-sub';

	// 정렬은 열의 이름으로 둔다: 표가 바뀌어도(기간·지기) 같은 이름의 열이 있으면 그대로 정렬한다.
	// 불러오는 동안 표가 사라졌다 다시 생기므로, 감싼 카드나 페이지가 bind:sort 로 들고 URL 의 sort 에 싣는다.
	// 그 열이 없거나(지난 학기·변화는 지난 학기의 답이 온 뒤에 붙고, 전체 기간에는 없다) 값이 없어도 정렬은
	// 그대로 둔다: 표는 원래 순서이고 표시가 없다가, 그 열이 값과 함께 생기면 다시 정렬한다.
	// 행은 원래 위치(r)로 그린다: 링크·drill-down·고른 행이 그 행을 따라간다.
	/** @type {{ name: string, direction: import('$lib/tableSort.js').SortDirection } | null} */
	export let sort = null;
	let sortStatus = '';
	$: sortIndex = sortColumnIndex(table, sort);
	// 정렬이 숨으면(열이 없어지면) 지난 알림을 지운다. 새로 알리지는 않는다.
	$: if (sort && sortIndex < 0) sortStatus = '';
	$: order =
		sortable && sort && sortIndex >= 0
			? sortedOrder(table, sortIndex, sort.direction)
			: table.rows.map((_, r) => r);
	$: sortableColumns = sortable ? table.columns.map((_, i) => canSortColumn(table, i)) : [];

	// 이 열의 단추를 누르면 될 정렬(tableSort.js 의 nextSort). 반응문이 표·정렬이 바뀔 때 다시 부르도록 인자로 받는다.
	/**
	 * @param {import('$lib/statTable.js').Table} t
	 * @param {typeof sort} current
	 * @param {number} currentIndex
	 * @param {number} index
	 */
	const nextOf = (t, current, currentIndex, index) =>
		nextSort(
			current && currentIndex >= 0 ? { index: currentIndex, direction: current.direction } : null,
			index,
			firstDirection(t, index)
		);
	// 단추의 툴팁: 누르면 어떻게 되는지('마지막 최근 순으로 정렬', '원래 순서로 되돌리기').
	$: sortTitles = sortable
		? table.columns.map((_, i) => {
				const next = nextOf(table, sort, sortIndex, i);
				return next ? `${sortLabel(table, i, next.direction)}으로 정렬` : '원래 순서로 되돌리기';
			})
		: [];

	/** @param {number} index */
	function onSort(index) {
		const next = nextOf(table, sort, sortIndex, index);
		sort = next && { name: table.columns[index].name, direction: next.direction };
		sortStatus = next
			? `${sortLabel(table, index, next.direction)}으로 정렬했습니다`
			: '원래 순서로 되돌렸습니다';
	}
</script>

<div class="table-view" class:fit>
	<div class="table-title" id={titleId}>{title}</div>
	{#if subtitle}
		<div class="table-subtitle" id={subtitleId}>{subtitle}</div>
	{/if}
	<!-- 카드 높이 안에서 스크롤하므로 키보드로도 스크롤하게 포커스를 주고, 감싼 카드와 구별되게 '<제목> 표'라 부른다. -->
	<!-- svelte-ignore a11y-no-noninteractive-tabindex -->
	<div
		class="table-scroll"
		role="region"
		aria-label={tableRegionLabel(title)}
		tabindex="0"
		use:keepFocusBelowHeader
	>
		<table aria-labelledby={titleId} aria-describedby={subtitle ? subtitleId : undefined}>
			<thead>
				<tr>
					{#each table.columns as column, i}
						{#if sortableColumns[i]}
							<th
								scope="col"
								class:numeric={column.numeric}
								aria-sort={i === sortIndex ? sort?.direction : undefined}
							>
								<button class="sort-btn" title={sortTitles[i]} on:click={() => onSort(i)}
									>{column.name}{#if i === sortIndex}<span class="sort-mark" aria-hidden="true"
											>{sort?.direction === 'ascending' ? '▲' : '▼'}</span
										>{/if}</button
								>
							</th>
						{:else}
							<th scope="col" class:numeric={column.numeric}>{column.name}</th>
						{/if}
					{/each}
				</tr>
			</thead>
			<tbody>
				{#each order as r (r)}
					{@const row = table.rows[r]}
					<tr class:selected={rowLabel && r === selectedRow}>
						{#each row as cell, i}
							{#if i === table.rowHeader && rowLabel}
								<th scope="row" class:numeric={table.columns[i].numeric}>
									<button
										class="row-btn"
										aria-label={`${cell} ${rowLabel}`}
										aria-current={r === selectedRow ? 'true' : undefined}
										title={rowLabel}
										on:click={() => dispatch('rowselect', r)}>{cell}</button
									>
								</th>
							{:else if i === table.rowHeader && links[r]}
								<th scope="row" class:numeric={table.columns[i].numeric}>
									<a class="row-link" href={links[r]} title={linkTitle || undefined}>{cell}</a>
								</th>
							{:else if i === table.rowHeader}
								<th scope="row" class:numeric={table.columns[i].numeric}>{cell}</th>
							{:else if cellLinks[i]?.hrefs[r]}
								<td class:numeric={table.columns[i].numeric}>
									<a
										class="row-link"
										href={cellLinks[i].hrefs[r]}
										title={cellLinks[i].titles?.[r] ?? cellLinks[i].title}
										data-sveltekit-reload={cellLinks[i].reload || undefined}>{cell}</a
									>
								</td>
							{:else}
								<td class:numeric={table.columns[i].numeric}>{cell}</td>
							{/if}
						{/each}
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
	{#if sortable}
		<div class="sr-only" role="status">{sortStatus}</div>
	{/if}
</div>

<style>
	.table-view {
		display: flex;
		flex-direction: column;
		height: 340px;
	}
	.table-view.fit {
		height: auto;
		max-height: 340px;
	}
	.table-view.fit .table-scroll {
		flex: 0 1 auto;
	}
	/* 종이에는 모든 행을 싣는다: 페이지의 인쇄 규칙이 height 를 풀듯 max-height 도 푼다 */
	@media print {
		.table-view.fit {
			max-height: none;
		}
		/* 표가 다음 쪽으로 넘어가면 브라우저가 머리줄을 다시 싣는데, Chrome 은 그 줄의 단추를
		   그리지 않아 열 이름(과 ▲/▼)이 빈 띠가 된다: 종이에서는 단추 상자를 없애고 글자만 싣는다 */
		.sort-btn {
			display: contents;
		}
		/* 표가 든 카드는 쪽 사이에서 잘릴 수 있으므로, 제목·부제만 쪽 끝에 남고 표가 다음 쪽에서 제목 없이
		   시작하지 않게 제목·부제를 머리줄과, 머리줄을 첫 행과 같은 쪽에 둔다 */
		.table-title,
		.table-subtitle,
		thead {
			break-after: avoid;
		}
	}
	/* 차트 제목·부제(chartOptions.js 의 titleBlock)와 같은 글꼴·색 */
	.table-title {
		margin-top: 2px;
		text-align: center;
		font-family: var(--medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: 18px;
		font-weight: 700;
		color: var(--gray-gray-950, #1a1a1a);
	}
	.table-subtitle {
		margin-top: 4px;
		text-align: center;
		font-family: var(--small-medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: 12px;
		color: var(--gray-gray-600, #7c7c7c);
	}
	.table-scroll {
		flex: 1;
		min-height: 0;
		overflow: auto;
		margin-top: 12px;
		border: 1px solid var(--gray-gray-300, #d4d4d4);
		border-radius: 4px;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-family: var(--small-medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--small-medium-font-size, 13px);
		color: var(--gray-gray-950, #1a1a1a);
	}
	th,
	td {
		padding: 5px 10px;
		text-align: left;
		border-bottom: 1px solid var(--gray-gray-300, #d4d4d4);
		/* 한글 낱말 안에서는 줄을 바꾸지 않는다(띄어쓰기에서만). 한 낱말이 칸보다 길면 그때만 쪼갠다 */
		word-break: keep-all;
		overflow-wrap: break-word;
	}
	tbody th {
		font-weight: 400;
	}
	thead th {
		position: sticky;
		top: 0;
		background: var(--secondary-secondary-100, #fef9f3);
		color: var(--gray-gray-600, #7c7c7c);
		font-weight: 500;
	}
	tbody tr:last-child > * {
		border-bottom: none;
	}
	/* 이름 단추는 글자처럼 보이고, 누를 수 있다는 것은 밑줄로 알린다 */
	.row-btn {
		padding: 0;
		border: none;
		background: none;
		font: inherit;
		color: inherit;
		text-align: left;
		text-decoration: underline;
		text-decoration-color: var(--gray-gray-500, #656667);
		text-underline-offset: 3px;
		cursor: pointer;
	}
	.row-btn:hover {
		text-decoration-thickness: 2px;
	}
	/* 머리줄의 정렬 단추는 머리줄 글자 그대로 보인다(이름 단추처럼). 정렬한 열만 ▲/▼ 가 붙는다 */
	.sort-btn {
		padding: 0;
		border: none;
		background: none;
		font: inherit;
		color: inherit;
		text-align: inherit;
		cursor: pointer;
	}
	.sort-btn:hover {
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.sort-mark {
		margin-left: 2px;
		font-size: 0.75em;
	}
	/* 고른 행은 눌린 단추(ChartCard 의 표로 보기)와 같은 배경에 굵은 이름 */
	tr.selected {
		background: var(--action-bg);
	}
	tr.selected .row-btn {
		font-weight: 700;
	}
	/* 다른 페이지로 가는 이름(선곡 기록 등)은 PlayTable 의 링크와 같게 */
	.row-link {
		color: inherit;
		text-decoration-color: var(--gray-gray-500, #656667);
		text-underline-offset: 3px;
	}
	.row-link:hover {
		text-decoration-thickness: 2px;
	}
	/* ChartCard 의 .sr-only 와 같다: 보이지 않고 화면 낭독기만 읽는다(정렬했다는 알림). */
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
		white-space: nowrap;
	}
	/* 수치 칸은 내용만큼, 남는 폭은 이름 칸에 */
	.numeric {
		width: 1%;
		text-align: right;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
</style>
