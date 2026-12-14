<script>
	import Icon from '$lib/components/Icon.svelte';
	import EChart from '$lib/components/stat/EChart.svelte';
	import { eraPieOption, horizontalBarOption } from '$lib/chartOptions.js';
	import { DEFAULT_THEME_ID, THEMES } from '$lib/themes.js';
	import { activeTheme, chartTheme, resetTheme, setTheme, themeId } from '$lib/themeStore.js';
	import xIcon from '$lib/images/x.svg';
	import editIcon from '$lib/images/edit.svg';
	import showIcon from '$lib/images/show.svg';
	import instaIcon from '$lib/images/insta.svg';
	import sleepIcon from '$lib/images/sleep.svg';
	import checkIcon from '$lib/images/check.svg';

	const SAMPLE_BARS = {
		labels: ['J. S. Bach', 'G. Mahler', 'W. A. Mozart', 'L. v. Beethoven'],
		values: [129, 104, 81, 64]
	};

	const SAMPLE_ERAS = {
		labels: ['낭만', '고전', '바로크', '근현대', '기타'],
		values: [32, 22, 18, 14, 14]
	};

	let markedBar = -1;
	let sampleChecked = true;
	let sampleInput = 'Symphony No. 2 in C minor';

	$: isDefault = $themeId === DEFAULT_THEME_ID;
	$: barOpt = horizontalBarOption(
		SAMPLE_BARS,
		'많이 튼 작곡가',
		'미리보기 · 막대 클릭 시 강조',
		null,
		110,
		{
			theme: $chartTheme
		}
	);
	$: pieBase = eraPieOption(SAMPLE_ERAS, '시대별 분포', '미리보기', { theme: $chartTheme });
	$: pieOpt = {
		...pieBase,
		series: [{ ...pieBase.series[0], radius: ['32%', '50%'] }]
	};

	function toggleBarMark(event) {
		const idx = event.detail?.dataIndex ?? -1;
		markedBar = markedBar === idx ? -1 : idx;
	}
</script>

<svelte:head>
	<title>테마 설정 — SoriBoard</title>
	<meta name="description" content="SoriBoard 테마 설정" />
</svelte:head>

<div class="theme-screen">
	<header class="header">
		<div class="header-left">
			<h1 class="header-title">테마 설정</h1>
			<span class="header-sub">
				현재 적용: {$activeTheme.year} · {$activeTheme.name}
			</span>
		</div>
		<div class="header-right">
			<span class="persist-hint">이 브라우저에 자동 저장됨</span>
			<button type="button" class="btn-flat" on:click={resetTheme} disabled={isDefault}>
				기본값 복원 (2026)
			</button>
		</div>
	</header>

	<div class="split">
		<section class="left" aria-label="팔레트 목록">
			<div class="sec-label">팔레트 선택 (즉시 반영)</div>
			<div class="theme-list" role="radiogroup" aria-label="테마 팔레트">
				{#each THEMES as theme (theme.id)}
					{@const selected = $themeId === theme.id}
					<button
						type="button"
						class="theme-card"
						class:selected
						role="radio"
						aria-checked={selected}
						on:click={() => setTheme(theme.id)}
					>
						<div class="card-row">
							<span class="card-name">{theme.year} · {theme.name}</span>
							<span class="badges">
								{#if theme.id === DEFAULT_THEME_ID}
									<span class="badge badge-default">기본값</span>
								{/if}
								{#if selected}
									<span class="badge badge-active">적용 중</span>
								{/if}
							</span>
						</div>
						<div class="card-sub">{theme.subtitle}</div>
						<div class="card-desc">{theme.description}</div>
						<div class="dots" aria-hidden="true">
							{#each theme.categorical.slice(0, 6) as hex}
								<span class="dot" style="background-color: {hex}"></span>
							{/each}
						</div>
					</button>
				{/each}
			</div>

			<p class="help-note">
				선택한 테마는 이 브라우저에 저장되어 창을 닫았다 다시 열어도 유지됩니다. 코드 기본값(2026)은
				바뀌지 않으며, 판서 화면(/show)은 흑백을 유지합니다.
			</p>

			<div class="left-foot">
				<a class="btn-action" href="/stat">통계에서 보기</a>
				<a class="btn-flat" href="/time_manage">타임 관리로</a>
			</div>
		</section>

		<section class="right" aria-label="실시간 미리보기">
			<div class="sec-label">실시간 UI · 차트 미리보기 — {$activeTheme.name}</div>

			<div class="kpi-row">
				<div class="kpi">
					<div class="kpi-v">1,268</div>
					<div class="kpi-l">총 선곡</div>
				</div>
				<div class="kpi">
					<div class="kpi-v">184</div>
					<div class="kpi-l">작곡가</div>
				</div>
				<div class="kpi">
					<div class="kpi-v">78%</div>
					<div class="kpi-l">시대 다양성</div>
				</div>
				<div class="kpi">
					<div class="kpi-v">42</div>
					<div class="kpi-l">신청곡</div>
				</div>
			</div>

			<div class="music-row">
				<button type="button" class="m-btn m-del">
					<Icon src={xIcon} width="16px" />
					<span>삭제</span>
				</button>
				<div class="m-meta">
					<strong><mark>Mahler</mark></strong> · Symphony No. 2 in C minor — Berlin Phil / Abbado
				</div>
				<div class="m-actions">
					<button type="button" class="m-btn m-tool">
						<Icon src={editIcon} width="16px" />
						<span>수정</span>
					</button>
					<button type="button" class="m-btn m-tool">
						<Icon src={showIcon} width="16px" />
						<span>판서</span>
					</button>
					<button type="button" class="m-btn m-insta">
						<Icon src={instaIcon} width="16px" />
						<span>업로드</span>
					</button>
					<button type="button" class="m-btn m-rest">
						<Icon src={sleepIcon} width="16px" />
						<span>기기 휴식</span>
					</button>
				</div>
			</div>

			<div class="charts-grid">
				<div class="chart-box">
					<EChart
						option={barOpt}
						marked={markedBar}
						label="미리보기 작곡가 막대 차트"
						on:itemclick={toggleBarMark}
					/>
				</div>
				<div class="chart-box">
					<EChart option={pieOpt} label="미리보기 시대별 도넛 차트" />
				</div>
			</div>

			<div class="form-sample">
				<label class="sample-field">
					<span>입력 칸</span>
					<input type="text" bind:value={sampleInput} aria-label="미리보기 입력 칸" />
				</label>
				<button
					type="button"
					class="sample-check"
					class:checked={sampleChecked}
					aria-pressed={sampleChecked}
					aria-label="체크박스 미리보기"
					on:click={() => (sampleChecked = !sampleChecked)}
				>
					{#if sampleChecked}
						<Icon src={checkIcon} width="18px" />
					{/if}
				</button>
				<span class="sample-check-label">신청곡 체크</span>
				<span class="err-line">오류 문구: 목록을 불러오지 못했습니다.</span>
			</div>

			<div class="chips" aria-label="팔레트 스와치 목록">
				{#each $activeTheme.swatches as swatch (swatch.code + swatch.name)}
					<div class="chip">
						<span class="chip-color" style="background-color: {swatch.hex}"></span>
						<div class="chip-meta">
							<div class="chip-name">{swatch.name}</div>
							<div class="chip-code">{swatch.code} · {swatch.hex.toUpperCase()}</div>
						</div>
					</div>
				{/each}
			</div>
		</section>
	</div>
</div>

<style>
	.theme-screen {
		width: 100%;
		min-height: 100vh;
		display: flex;
		flex-direction: column;
		background-color: var(--secondary-secondary-50);
		color: var(--gray-gray-950);
		font-family: var(--medium-font-family);
	}
	.header {
		padding: 16px 28px;
		background-color: var(--secondary-secondary-100);
		border-bottom: 1px solid var(--gray-gray-400);
		box-shadow: 0 3px 5px rgba(0, 0, 0, 0.14);
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		flex-wrap: wrap;
	}
	.header-left {
		display: flex;
		align-items: baseline;
		gap: 12px;
		flex-wrap: wrap;
	}
	.header-title {
		margin: 0;
		font-size: var(--large-font-size, 24px);
		font-weight: 700;
		color: var(--gray-gray-950);
	}
	.header-sub {
		font-size: var(--small-medium-font-size, 13px);
		color: var(--gray-gray-600);
		font-weight: 500;
	}
	.header-right {
		display: flex;
		align-items: center;
		gap: 12px;
	}
	.persist-hint {
		font-size: var(--small-medium-font-size, 13px);
		color: var(--gray-gray-600);
	}
	.btn-flat,
	.btn-action {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		text-decoration: none;
		border-radius: 4px;
		padding: 7px 14px;
		font-family: var(--small-medium-font-family);
		font-size: var(--small-medium-font-size, 13px);
		font-weight: 600;
		cursor: pointer;
		box-shadow: 3px 3px 0 0 var(--button-shadow);
	}
	.btn-flat {
		border: 1px solid var(--control-border);
		background-color: var(--secondary-secondary-50);
		color: var(--gray-gray-950);
	}
	.btn-flat:hover:not(:disabled) {
		background-color: var(--secondary-secondary-200);
	}
	.btn-flat:disabled {
		background-color: var(--secondary-secondary-100);
		color: var(--gray-gray-500);
		border-color: var(--gray-gray-400);
		box-shadow: none;
		cursor: default;
	}
	.btn-action {
		border: none;
		background-color: var(--action-bg);
		color: var(--action-fg);
		font-weight: 700;
	}
	.btn-action:hover {
		background-color: var(--action-hover-bg);
		color: var(--action-hover-fg);
	}
	.split {
		display: grid;
		grid-template-columns: 350px minmax(0, 1fr);
		gap: 24px;
		padding: 24px 28px;
		flex: 1;
		box-sizing: border-box;
	}
	@media (max-width: 1120px) {
		.split {
			grid-template-columns: 1fr;
		}
	}
	.left {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.sec-label {
		font-size: 12px;
		font-weight: 700;
		color: var(--gray-gray-600);
		letter-spacing: 0.03em;
	}
	.theme-list {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.theme-card {
		width: 100%;
		text-align: left;
		padding: 14px 16px;
		border-radius: 8px;
		background-color: var(--secondary-secondary-50);
		border: 1px solid var(--gray-gray-400);
		color: var(--gray-gray-950);
		display: flex;
		flex-direction: column;
		gap: 6px;
		cursor: pointer;
		font-family: inherit;
	}
	.theme-card:hover {
		border-color: var(--control-border);
	}
	.theme-card.selected {
		background-color: var(--secondary-secondary-100);
		border: 2px solid var(--gray-gray-950);
		box-shadow: 4px 4px 0 0 var(--button-shadow);
	}
	.card-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}
	.card-name {
		font-size: 15px;
		font-weight: 700;
		color: var(--gray-gray-950);
	}
	.badges {
		display: inline-flex;
		gap: 4px;
		flex-shrink: 0;
	}
	.badge {
		display: inline-block;
		padding: 2px 8px;
		border-radius: 999px;
		font-size: 11px;
		font-weight: 700;
	}
	.badge-active {
		background-color: var(--action-hover-bg);
		color: var(--action-hover-fg);
	}
	.badge-default {
		background-color: var(--neutral-bg);
		color: var(--neutral-fg);
	}
	.card-sub {
		font-size: 12px;
		font-weight: 600;
		color: var(--gray-gray-600);
	}
	.card-desc {
		font-size: 12px;
		color: var(--gray-gray-950);
		line-height: 1.4;
		word-break: keep-all;
	}
	.dots {
		display: flex;
		gap: 5px;
		margin-top: 2px;
	}
	.dot {
		width: 22px;
		height: 14px;
		border-radius: 3px;
		border: 1px solid var(--gray-gray-950);
	}
	.help-note {
		margin: 4px 0 0;
		font-size: 12px;
		line-height: 1.5;
		color: var(--gray-gray-600);
		word-break: keep-all;
	}
	.left-foot {
		margin-top: auto;
		padding-top: 12px;
		border-top: 1px solid var(--gray-gray-300);
		display: flex;
		gap: 10px;
	}
	.left-foot a {
		flex: 1;
	}
	.right {
		background-color: var(--secondary-secondary-100);
		border: 1px solid var(--gray-gray-300);
		border-radius: 10px;
		padding: 18px 20px;
		display: flex;
		flex-direction: column;
		gap: 14px;
		min-width: 0;
	}
	.kpi-row {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 10px;
	}
	.kpi {
		background-color: var(--secondary-secondary-50);
		border: 1px solid var(--gray-gray-300);
		border-radius: 6px;
		padding: 10px 8px;
		text-align: center;
	}
	.kpi-v {
		font-size: 20px;
		font-weight: 700;
		color: var(--primary-primary-800);
	}
	.kpi-l {
		font-size: 12px;
		color: var(--gray-gray-600);
		margin-top: 2px;
	}
	.music-row {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 10px 12px;
		background-color: var(--primary-primary-300);
		border: 1px solid var(--primary-primary-800);
		border-radius: 4px;
		box-shadow: 2px 2px 4px 0 rgba(0, 0, 0, 0.16);
		flex-wrap: wrap;
	}
	.m-meta {
		flex: 1;
		min-width: 200px;
		font-size: 13px;
		color: var(--gray-gray-950);
	}
	.m-meta mark {
		background-color: var(--primary-primary-200);
		color: inherit;
		padding: 0 2px;
	}
	.m-actions {
		display: flex;
		align-items: center;
		gap: 6px;
		flex-wrap: wrap;
	}
	.m-btn {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 5px 9px;
		border-radius: 4px;
		font-family: var(--small-medium-font-family);
		font-size: 12px;
		font-weight: 600;
		box-shadow: 2px 2px 0 0 var(--button-shadow);
		border: 1px solid var(--primary-primary-500);
		cursor: default;
	}
	.m-del {
		background-color: var(--danger-bg);
		color: var(--danger-fg);
	}
	.m-tool {
		background-color: var(--tool-bg);
		color: var(--tool-fg, var(--gray-gray-950));
	}
	.m-insta {
		background-color: var(--insta-bg);
		color: var(--insta-fg);
		border: none;
	}
	.m-rest {
		background-color: var(--rest-bg);
		color: var(--rest-fg);
		border: none;
	}
	.charts-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 14px;
	}
	.chart-box {
		background-color: var(--secondary-secondary-50);
		border: 1px solid var(--gray-gray-300);
		border-radius: 8px;
		padding: 8px;
		min-width: 0;
	}
	.form-sample {
		display: flex;
		align-items: center;
		gap: 12px;
		flex-wrap: wrap;
		padding: 10px 14px;
		background-color: var(--secondary-secondary-50);
		border: 1px solid var(--gray-gray-300);
		border-radius: 6px;
	}
	.sample-field {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		font-size: 13px;
		color: var(--gray-gray-950);
	}
	.sample-field input {
		background-color: var(--secondary-secondary-200);
		color: var(--gray-gray-950);
		border: 1px solid var(--control-border);
		border-radius: 4px;
		padding: 4px 8px;
		font-size: 13px;
		width: 210px;
	}
	.sample-check {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		padding: 0;
		width: 22px;
		height: 22px;
		border-radius: 4px;
		border: 2px solid var(--control-border);
		background-color: var(--primary-primary-100);
		cursor: pointer;
	}
	.sample-check.checked {
		background-color: var(--checked-bg);
		color: var(--checked-fg, var(--primary-primary-100));
	}
	.sample-check-label {
		font-size: 13px;
		color: var(--gray-gray-950);
	}
	.err-line {
		margin-left: auto;
		font-size: 13px;
		font-weight: 600;
		color: var(--danger-fg);
	}
	.chips {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(175px, 1fr));
		gap: 8px;
	}
	.chip {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 6px 8px;
		background-color: var(--secondary-secondary-50);
		border: 1px solid var(--gray-gray-300);
		border-radius: 5px;
	}
	.chip-color {
		width: 24px;
		height: 24px;
		border-radius: 4px;
		border: 1px solid var(--gray-gray-950);
		flex-shrink: 0;
	}
	.chip-meta {
		min-width: 0;
	}
	.chip-name {
		font-size: 12px;
		font-weight: 700;
		color: var(--gray-gray-950);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.chip-code {
		font-size: 10px;
		color: var(--gray-gray-600);
	}
	@media (forced-colors: active) {
		.theme-card.selected,
		.badge-active {
			forced-color-adjust: none;
			border-color: Highlight;
		}
	}
</style>
