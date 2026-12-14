<script>
	import * as echarts from 'echarts/core';
	import { BarChart, LineChart, PieChart } from 'echarts/charts';
	import {
		GridComponent,
		LegendComponent,
		TitleComponent,
		TooltipComponent
	} from 'echarts/components';
	import { LegacyGridContainLabel } from 'echarts/features';
	import { CanvasRenderer } from 'echarts/renderers';

	// 통계의 차트가 쓰는 부분만 싣는다(echarts 전체의 절반 크기). 새 차트 종류·컴포넌트(markLine, dataZoom 등)를
	// 쓰면 여기에 더해야 한다: 빠진 부분은 경고 없이 그려지지 않는다. grid.containLabel 은 LegacyGridContainLabel 이 맡는다.
	echarts.use([
		BarChart,
		LineChart,
		PieChart,
		GridComponent,
		LegendComponent,
		TitleComponent,
		TooltipComponent,
		LegacyGridContainLabel,
		CanvasRenderer
	]);
	import { onMount, onDestroy, createEventDispatcher } from 'svelte';
	import { axisLabelTipAction } from '$lib/axisLabelTip.js';
	import { opensNothing } from '$lib/chartCursor.js';
	import { markBar } from '$lib/chartOptions.js';
	import { REDUCED_MOTION_QUERY, withMotion } from '$lib/chartMotion.js';
	import { chartTheme } from '$lib/themeStore.js';

	export let option = null;
	// 주면 화면 낭독기가 차트를 이 이름의 그림으로 읽는다(캔버스에 그린 제목은 읽지 못한다).
	export let label = '';
	// 주면 그 막대(dataIndex)를 화면에서만 칠한다(열린 drill-down 패널의 대상). PNG 는 칠하지 않는다.
	export let marked = -1;
	// 주면(dataIndex 순서의 주소, 없는 자리는 null) 여는 것이 없는 점·막대·날짜와 선에는 손가락 대신 화살표를 보인다.
	/** @type {unknown[] | null} */
	export let opens = null;

	let el;
	let chart;
	let resizeObserver;
	// 기기가 움직임 줄이기를 바라면 애니메이션 없이 그린다. 설정이 바뀌면 그에 따라 다시 그린다.
	let motionQuery;
	let reduceMotion = false;
	let lastThemeId = null;
	const onMotionChange = () => (reduceMotion = motionQuery.matches);

	const dispatch = createEventDispatcher();

	onMount(() => {
		motionQuery = matchMedia(REDUCED_MOTION_QUERY);
		reduceMotion = motionQuery.matches;
		motionQuery.addEventListener('change', onMotionChange);
		chart = echarts.init(el, null, { renderer: 'canvas' });
		lastThemeId = $chartTheme.id;
		if (option) chart.setOption(withMotion(markBar(option, marked, $chartTheme), reduceMotion));
		// 막대·조각(축 이름은 triggerEvent 일 때)을 누르면 알린다. dataIndex 는 option 의 데이터 순서다.
		chart.on('click', (params) => dispatch('itemclick', { dataIndex: params.dataIndex }));
		// 여는 것이 없는 곳(0곡인 주, 점 사이의 선)을 가리키면 화살표로(chartCursor.js). zrender 가 요소의 손가락을
		// 놓은 뒤에 이 이벤트들을 내므로 덮어쓴다. mousemove 만으로는 점(심볼) 위에 손가락이 남는다.
		for (const kind of ['mousemove', 'mouseover']) {
			chart.on(kind, (params) => {
				if (opensNothing(params, opens)) chart.getZr().setCursorStyle('default');
			});
		}
		// 축 이름·날짜를 가리키면 그 막대·점의 툴팁(잘린 이름의 전체)을 띄우고, 벗어나면 닫는다.
		for (const kind of ['mouseover', 'mouseout']) {
			chart.on(kind, (params) => {
				const action = axisLabelTipAction(kind, params);
				if (action) chart.dispatchAction(action);
			});
		}
		resizeObserver = new ResizeObserver(() => chart && chart.resize());
		resizeObserver.observe(el);
	});

	onDestroy(() => {
		if (motionQuery) motionQuery.removeEventListener('change', onMotionChange);
		if (resizeObserver) resizeObserver.disconnect();
		if (chart) chart.dispose();
	});

	// option 이나 테마가 바뀌면 다시 그린다. notMerge 로 잔상 제거.
	// 테마만 바뀐 경우에는 1초 진입 애니메이션을 다시 재생하지 않고 즉시 색만 교체한다.
	$: if (chart && option) {
		const themeSwitched = lastThemeId !== null && lastThemeId !== $chartTheme.id;
		lastThemeId = $chartTheme.id;
		chart.setOption(
			withMotion(markBar(option, marked, $chartTheme), reduceMotion || themeSwitched),
			{ notMerge: true }
		);
	}

	// 부모에서 bind:this 로 호출하는 메서드들.
	// 발표/인쇄용 PNG. 화면 카드 크기가 작아 그대로 내보내면 해상도가 낮으므로,
	// 화면과 무관하게 일정한 큰 크기(1200×750)의 오프스크린 차트를 따로 그려
	// 고해상도(pixelRatio 2 → 2400×1500)로 내보낸다.
	export function getPng() {
		if (!chart || !option) return null;
		const EXPORT_W = 1200;
		const EXPORT_H = 750;
		const holder = document.createElement('div');
		holder.style.cssText = `position:absolute;left:-9999px;top:0;width:${EXPORT_W}px;height:${EXPORT_H}px;`;
		document.body.appendChild(holder);
		const exportChart = echarts.init(holder, null, {
			renderer: 'canvas',
			width: EXPORT_W,
			height: EXPORT_H
		});
		try {
			// 애니메이션 없이 그린다: 바로 저장하므로 켜 두면 막대·조각·선이 첫 프레임(빈 상태)으로 찍힌다.
			exportChart.setOption({ ...option, animation: false });
			return exportChart.getDataURL({
				type: 'png',
				pixelRatio: 2,
				backgroundColor: $chartTheme.page
			});
		} finally {
			exportChart.dispose();
			document.body.removeChild(holder);
		}
	}
	export function resize() {
		if (chart) chart.resize();
	}
</script>

<div
	class="echart"
	bind:this={el}
	role={label ? 'img' : undefined}
	aria-label={label || undefined}
></div>

<style>
	.echart {
		width: 100%;
		height: 100%;
		min-height: 320px;
	}
	/* 고대비(강제 색) 모드는 카드 배경을 테마 색(흔히 검정)으로 바꾸지만 캔버스 안의 진한 글자색은 못 바꾼다:
	   차트 칸만 원래 패널 색(ChartCard 의 .card 배경)을 지켜 제목·축·수치가 보이게 한다.
	   forced-color-adjust 는 상속되어 ECharts 툴팁(차트 칸 안의 HTML)도 제 색(PANEL·TEXT)을 지킨다. */
	@media (forced-colors: active) {
		.echart {
			forced-color-adjust: none;
			background: var(--secondary-secondary-50, #fffdfc);
		}
	}
</style>
