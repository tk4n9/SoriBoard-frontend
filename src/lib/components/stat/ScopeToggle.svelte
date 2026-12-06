<script>
	import { createEventDispatcher } from 'svelte';

	export let scope = 'all'; // 'all' | 'individual'
	export let label = '통계 범위'; // 묶음 이름(화면 낭독기). 학기 결산은 '학기 결산 범위'

	const dispatch = createEventDispatcher();

	function select(value) {
		if (scope !== value) {
			scope = value;
			dispatch('change', value);
		}
	}
</script>

<div class="toggle" role="group" aria-label={label}>
	<button
		class:active={scope === 'all'}
		aria-pressed={scope === 'all'}
		on:click={() => select('all')}>전체</button
	>
	<button
		class:active={scope === 'individual'}
		aria-pressed={scope === 'individual'}
		on:click={() => select('individual')}>개인</button
	>
</div>

<style>
	.toggle {
		display: inline-flex;
		border: 1px solid var(--primary-primary-600, #c8ad8f);
		border-radius: 6px;
		overflow: hidden;
	}
	.toggle button {
		font-family: var(--medium-font-family, 'Noto Sans KR', sans-serif);
		font-size: var(--medium-font-size, 16px);
		padding: 6px 18px;
		border: none;
		background: var(--secondary-secondary-50, #fffdfc);
		color: var(--primary-primary-800, #6a5134);
		cursor: pointer;
	}
	/* .toggle의 overflow: hidden이 바깥쪽 포커스 링을 자르므로 버튼 안쪽에 그린다 */
	.toggle button:focus-visible {
		outline-offset: -3px;
	}
	.toggle button.active {
		background: var(--action-bg);
		color: var(--action-fg);
	}
	/* 고대비(강제 색) 모드는 배경색을 지워 눌린 단추가 안 보이므로 테마의 강조색으로 칠한다. 글자 뒤 바탕판이
	   강조 글자색을 가리지 않게 강제 색을 끄고, 안쪽 포커스 링은 칠한 바탕 위에 강조 글자색으로 그린다 */
	@media (forced-colors: active) {
		.toggle button.active {
			forced-color-adjust: none;
			background: Highlight;
			color: HighlightText;
			outline-color: HighlightText;
		}
	}
</style>
