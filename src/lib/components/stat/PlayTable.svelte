<script>
	import {
		sessionText,
		workText,
		workParts,
		performerEntries,
		recordingParts,
		recordingHref,
		jigiEntries,
		jigiHistoryHref,
		playWorkHref
	} from '$lib/playHistory.js';
	import { composerHref } from '$lib/composerStats.js';
	import MarkedText from './MarkedText.svelte';

	// 선곡 기록의 결과 표. 음반 칸은 음반 번호 아래에 음원 종류를 작게 둔다. 날짜·타임은 그 타임 화면으로, 작곡가는 그 작곡가 페이지로,
	// 곡 제목은 그 곡의 선곡 기록으로, 연주자·오케스트라·지휘자 이름은 그 대상만 고른 선곡 기록으로('피아노: '·'지휘: '
	// 같은 앞말은 글자로 둔다), 지기 이름은 그 지기만 고른 선곡 기록으로, 음반 번호는 그 음반으로 튼 선곡 기록으로
	// 가는 링크다(음원 종류는 글자로 둔다).
	/** @type {import('$lib/playHistory.js').Play[]} */
	export let rows = [];
	export let label = '선곡 기록';
	// 작곡가 링크가 열 기간·지기·신청곡·요일·타임({ period, start, end, userId, includeMentees, requested, weekday,
	// slot }, composerHref 와 같다). 없으면 전체 기간·전체 지기·신청곡 포함·모든 요일·모든 타임.
	/** @type {import('$lib/composerStats.js').ComposerPeriod | undefined} */
	export let composerPeriod = undefined;
	// 목록의 조건(기간·검색어·지기·신청곡·id 필터·음반), 곡 제목·연주자·음반과 지기 이름 링크에 쓴다. 곡 제목·연주자·
	// 음반 링크는 기간·지기만 두고 검색어·신청곡·시대·다른 id 필터·음반을 뺀다. 없으면 전체 기간·전체 지기, 필터 없음.
	/** @type {import('$lib/playHistory.js').HistoryFilter} */
	export let listView = {
		period: 'all',
		start: '',
		end: '',
		q: '',
		userId: null,
		includeMentees: false,
		requested: '',
		targets: []
	};
	// 지기 목록(MemberSelect 가 받은 /api/user/). 이름을 그 지기의 id 로 잇는다. 비었으면 이름은 글자로만 둔다.
	/** @type {{ id: number | string, name: string }[]} */
	export let users = [];
	// 보이는 행이 답한 검색어. 있으면 백엔드가 찾는 칸(작곡가·곡 제목·세부 제목·연주)에서 그 말을 표시한다.
	export let q = '';
	// 클럽이 그 곡을 처음 튼 선곡의 id(playFirsts.js). 곡 제목 뒤에 '첫 선곡'을 작게 둔다. 목록의 필터와 상관없는
	// 클럽 전체의 사실이다(통계의 처음 튼 곡과 같다).
	/** @type {Set<number>} */
	export let firstIds = new Set();
</script>

<table aria-label={label}>
	<thead>
		<tr>
			<th scope="col">날짜·타임</th>
			<th scope="col">곡</th>
			<th scope="col">연주</th>
			<th scope="col" class="narrow">음반</th>
			<th scope="col">지기</th>
			<th scope="col" class="narrow">신청곡</th>
		</tr>
	</thead>
	<tbody>
		{#each rows as play (play.id)}
			{@const work = workParts(play)}
			{@const recording = recordingParts(play)}
			{@const workLink = playWorkHref(play, listView)}
			{@const recordingLink = recordingHref(play, listView)}
			<tr>
				<th scope="row" class="session">
					<a href={`/time_manage/${play.time_id}`} title="이 타임 열기">{sessionText(play)}</a>
				</th>
				<td>
					{#if work.composer || work.title}
						<!-- 곡 제목 링크는 선곡 기록 자신으로 간다. 그 페이지가 URL을 다시 읽으므로(afterNavigate) 새로 불러오지 않는다 -->
						<div>
							{#if work.composerId}<a
									class="composer"
									href={composerHref(work.composerId, composerPeriod)}
									title="이 작곡가 페이지 열기"><MarkedText text={work.composer} {q} loose /></a
								>{:else}<MarkedText
									text={work.composer}
									{q}
									loose
								/>{/if}{#if work.composer && work.title}{' - '}{/if}{#if workLink}<a
									class="work"
									href={workLink}
									title="이 곡의 선곡 기록 보기"><MarkedText text={work.title} {q} loose /></a
								>{:else}<MarkedText
									text={work.title}
									{q}
									loose
								/>{/if}{#if firstIds.has(play.id)}{' '}<span
									class="first"
									title="클럽이 이 곡을 처음 튼 날">첫 선곡</span
								>{/if}
						</div>
					{:else}
						<div class="missing">{workText(play)}</div>
					{/if}
					{#if play.music_semi_title}
						<div class="semi"><MarkedText text={play.music_semi_title} {q} /></div>
					{/if}
				</td>
				<td>
					<!-- 연주자 링크도 선곡 기록 자신으로 간다(새로 불러오지 않는다). 낱말 사이에만 줄을 바꾸도록 공백을 더하지 않는다 -->
					{#each performerEntries(play, listView) as performer, i}{#if i}{' · '}{/if}{#if performer.lead}<MarkedText
								text={performer.lead}
								{q}
							/>{/if}{#if performer.href}<a
								class="performer"
								href={performer.href}
								title={`이 ${performer.noun}의 선곡 기록 보기`}
								><MarkedText text={performer.name} {q} loose /></a
							>{:else}<MarkedText text={performer.name} {q} loose />{/if}{/each}
				</td>
				<td>
					<!-- 음반 링크도 선곡 기록 자신으로 간다(새로 불러오지 않는다) -->
					{#if recording.number}<div class="recording">
							{#if recordingLink}<a
									class="recording"
									href={recordingLink}
									title="이 음반으로 튼 선곡 보기">{recording.number}</a
								>{:else}{recording.number}{/if}
						</div>{/if}
					{#if recording.source}<div class="semi recording">{recording.source}</div>{/if}
				</td>
				<td>
					<!-- 지기 이름 링크도 선곡 기록 자신으로 간다(새로 불러오지 않는다) -->
					{#each jigiEntries(play) as jigi, i}{@const jigiLink = jigiHistoryHref(
							jigi.name,
							jigi.mentee,
							users,
							listView,
							jigi.id
						)}{#if i}{', '}{/if}{#if jigiLink}<a
								class="jigi"
								href={jigiLink}
								title={jigi.mentee ? '이 지기의 선곡만 보기 (견습 포함)' : '이 지기의 선곡만 보기'}
								>{jigi.text}</a
							>{:else}<span class="jigi">{jigi.text}</span>{/if}{/each}
				</td>
				<td class="narrow">{play.is_requested ? '신청곡' : ''}</td>
			</tr>
		{/each}
	</tbody>
</table>

<style>
	/* DataTable(표로 보기)과 같은 글꼴·선·머리줄 */
	table {
		width: 100%;
		border-collapse: collapse;
		font-family: var(--small-medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--small-medium-font-size, 13px);
		color: var(--gray-gray-950, #1a1a1a);
	}
	th,
	td {
		padding: 6px 10px;
		text-align: left;
		vertical-align: top;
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
	.session {
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}
	.session a,
	.composer,
	.work,
	.performer,
	a.recording,
	a.jigi {
		color: inherit;
		text-decoration-color: var(--gray-gray-500, #656667);
		text-underline-offset: 3px;
	}
	.session a:hover,
	.composer:hover,
	.work:hover,
	.performer:hover,
	a.recording:hover,
	a.jigi:hover {
		text-decoration-thickness: 2px;
	}
	.semi {
		margin-top: 2px;
		font-size: 12px;
		color: var(--gray-gray-600, #7c7c7c);
	}
	/* '첫 선곡': 세부 제목(.semi)과 같은 작은 회색 글자. 새 색을 쓰지 않아 강제 색·인쇄에서도 글자로 남는다 */
	.first {
		font-size: 12px;
		color: var(--gray-gray-600, #7c7c7c);
		white-space: nowrap;
	}
	.missing {
		color: var(--gray-gray-500, #9f9f9f);
	}
	/* 음반 번호·음원 종류(각 20자 이내)는 한 줄로 */
	.recording {
		white-space: nowrap;
	}
	/* 이름은 글자 사이에서 끊지 않고, 여러 지기면 이름 사이에서만 줄을 바꾼다 */
	.jigi {
		white-space: nowrap;
	}
	.narrow {
		width: 1%;
		white-space: nowrap;
	}
	td.narrow {
		color: var(--primary-primary-800, #6a5134);
	}
</style>
