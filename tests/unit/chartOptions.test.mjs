import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	timelineOption,
	countBarOption,
	diversityLineOption,
	eraPieOption,
	horizontalBarOption,
	markBar
} from '../../src/lib/chartOptions.js';
import { shareTable, SHARE_PRECISION } from '../../src/lib/statTable.js';
import { formatRatio } from '../../src/lib/statTaste.js';

const labels = ['2025-1학기', '2025-2학기', '2026-1학기', '2026-2학기'];
const series = [
	{ name: '시대 다양성', values: [0.8, 0.7, 0.9, 0.6] },
	{ name: '장르 다양성', values: [0.5, 0.6, 0.6, 0.4] }
];

test('line charts keep their first and last x labels inside the canvas', () => {
	for (const option of [
		timelineOption({ labels, values: [3, 1, 4, 1] }, '학기별 선곡 추이', '전체'),
		diversityLineOption(labels, series, '월별 다양성 추이', '0=편중 · 1=고름')
	]) {
		assert.equal(option.xAxis.boundaryGap, false);
		assert.equal(option.xAxis.axisLabel.alignMinLabel, 'left');
		assert.equal(option.xAxis.axisLabel.alignMaxLabel, 'right');
	}
});

test('a running or cut bucket is drawn on two lines, its mark under its date', () => {
	const marked = ['2026-10-19', '2026-10-26 (진행 중)'];
	for (const option of [
		timelineOption({ labels: marked, values: [3, 1] }, '주별 선곡 추이', '이번 학기'),
		countBarOption({ labels: marked, values: [3, 1] }, '주별 선곡 수', '이번 학기'),
		diversityLineOption(marked, series, '주별 다양성 추이', '0=편중 · 1=고름')
	]) {
		const name = option.xAxis.axisLabel.formatter;
		assert.equal(name('2026-10-26 (진행 중)'), '2026-10-26\n(진행 중)');
		assert.equal(name('2026-2학기 (진행 중)'), '2026-2학기\n(진행 중)');
		assert.equal(name('2026-11 (진행 중)'), '2026-11\n(진행 중)');
		// 기간이 자른 버킷(timelineView)도 같은 자리에
		assert.equal(name('2026-04 (4/15부터)'), '2026-04\n(4/15부터)');
		assert.equal(name('2026-08-31 (8/31까지)'), '2026-08-31\n(8/31까지)');
		assert.equal(name('2026-04-13 (4/15~4/17)'), '2026-04-13\n(4/15~4/17)');
		assert.equal(name('2026-2학기 (10/14까지)'), '2026-2학기\n(10/14까지)');
		for (const plain of ['2026-10-19', '2026-1학기', '2026-09']) assert.equal(name(plain), plain);
		// 카테고리 값(툴팁, 표로 보기, CSV 가 읽는 것)은 한 줄 그대로
		assert.deepEqual(option.xAxis.data, marked);
	}
});

test('time charts always name their newest bucket, and the bar chart keeps every name inside', () => {
	const bar = countBarOption({ labels, values: [3, 1, 4, 1] }, '월별 선곡 수', '전체');
	for (const option of [
		timelineOption({ labels, values: [3, 1, 4, 1] }, '학기별 선곡 추이', '전체'),
		bar,
		diversityLineOption(labels, series, '월별 다양성 추이', '0=편중 · 1=고름')
	]) {
		assert.equal(option.xAxis.axisLabel.showMaxLabel, true);
	}
	// 막대 밑 가운데에 놓이는 첫·마지막 이름이 캔버스 밖으로 나가지 않도록: 어림(containLabel)이 아니라
	// 그려진 축 이름을 모두 재는 outerBounds
	assert.equal(bar.grid.outerBoundsMode, 'same');
	assert.equal(bar.grid.outerBoundsContain, 'axisLabel');
	assert.equal('containLabel' in bar.grid, false);
});

test('line charts always name their first bucket too, leaving out a neighbour it would collide with', () => {
	for (const option of [
		timelineOption({ labels, values: [3, 1, 4, 1] }, '주별 선곡 추이', '2026-03-03 ~ 2026-06-28'),
		diversityLineOption(labels, series, '주별 다양성 추이', '0%=편중 · 100%=고름')
	]) {
		const axisLabel = option.xAxis.axisLabel;
		assert.equal(axisLabel.showMinLabel, true);
		assert.equal(axisLabel.hideOverlap, true);
		// 첫 이름은 첫 점 밑에 왼쪽 정렬, 마지막 이름도 그대로
		assert.equal(axisLabel.alignMinLabel, 'left');
		assert.equal(axisLabel.showMaxLabel, true);
	}
	// 막대 차트는 그대로(이름을 모두 재는 outerBounds 로 이미 첫 버킷을 그린다)
	const bar = countBarOption({ labels, values: [3, 1, 4, 1] }, '주별 선곡 수', '전체');
	assert.equal('showMinLabel' in bar.xAxis.axisLabel, false);
});

test('diversity legend sits below the subtitle, and the plot below the legend', () => {
	const option = diversityLineOption(labels, series, '월별 다양성 추이', '0=편중 · 1=고름');
	// 부제는 위에서 약 45~62px 를 차지한다(범례가 48 이면 그 위에 겹쳤다).
	assert.ok(option.legend.top >= 64, `legend.top ${option.legend.top}`);
	assert.ok(option.grid.top - option.legend.top >= 38, `grid.top ${option.grid.top}`);
});

test('the diversity chart keeps its 0~1 data but reads in %, as the tiles above it', () => {
	const option = diversityLineOption(labels, series, '월별 다양성 추이', '0%=편중 · 100%=고름');
	assert.equal(option.yAxis.min, 0);
	assert.equal(option.yAxis.max, 1);
	const axis = option.yAxis.axisLabel.formatter;
	assert.deepEqual(
		[0, 0.4, 0.6000000000000001, 1].map((v) => axis(v)),
		['0%', '40%', '60%', '100%']
	);
	const tip = option.tooltip.valueFormatter;
	assert.equal(tip(0.4096), '41%');
	assert.equal(tip(0), '0%');
	assert.equal(tip(null), '—');
	assert.equal(tip(undefined), '—');
	assert.equal(tip('-'), '—');
	assert.equal(option.tooltip.trigger, 'axis');
	assert.deepEqual(option.series[0].data, [0.8, 0.7, 0.9, 0.6]);
});

test('a two-line diversity subtitle moves the legend and the plot down by one line', () => {
	const view = '2026-03-02 ~ 2026-06-19 · 가상일+견습 · 시대 미상 · 신청곡 제외';
	const one = diversityLineOption(
		labels,
		series,
		'월별 다양성 추이',
		`${view} · 0%=편중 · 100%=고름`
	);
	assert.equal(one.legend.top, 66);
	assert.equal(one.grid.top, 104);
	const two = diversityLineOption(
		labels,
		series,
		'월별 다양성 추이',
		`${view}\n0%=편중 · 100%=고름`
	);
	assert.equal(two.title.subtext, `${view}\n0%=편중 · 100%=고름`);
	assert.equal(two.legend.top, 78);
	assert.equal(two.grid.top, 116);
});

test('without a subtitle the diversity legend stays right under the title', () => {
	const option = diversityLineOption(labels, series, '월별 다양성 추이', '');
	assert.equal(option.legend.top, 34);
	assert.equal(option.grid.top, 72);
});

test('pie slice labels fit between the subtitle and the legend of a 340px card', () => {
	const option = eraPieOption(
		{ labels: ['바로크', '고전', '낭만'], values: [3, 1, 6] },
		'시대별 분포',
		'전체 · 총 10곡'
	);
	const [series] = option.series;
	const pct = (s) => Number.parseFloat(s) / 100;
	// 카드 캔버스 340px: 부제는 ~60px 에서 끝나고 범례는 ~320px 에서 시작한다.
	// 맨 위·맨 아래 조각의 이름표는 인출선(ECharts 기본 15px) 끝에 두 줄(~26px)로 놓인다.
	const height = 340;
	const outer = (pct(series.radius[1]) * height) / 2;
	const cy = pct(series.center[1]) * height;
	const reach = outer + 15 + 13;
	assert.ok(cy - reach >= 60, `labels reach up to ${cy - reach}px`);
	assert.ok(cy + reach <= 320, `labels reach down to ${cy + reach}px`);
	assert.equal(option.legend.bottom, 0);
});

test('pie labels and tooltips print the share as the table does (one decimal)', () => {
	const data = { labels: ['바로크', '고전'], values: [3, 1] };
	const option = eraPieOption(data, '시대별 분포', '전체 · 총 4곡');
	const [series] = option.series;
	// ECharts 가 percentPrecision 자리로 나눈 비율(percent)을 넘긴다.
	assert.equal(series.percentPrecision, SHARE_PRECISION);
	const rows = shareTable(data, '시대').rows;
	assert.equal(series.label.formatter({ name: '바로크', percent: 75 }), `바로크\n${rows[0][2]}`);
	assert.equal(
		option.tooltip.formatter({ name: '고전', value: 1, percent: 25 }),
		`고전: 1곡 (${rows[1][2]})`
	);
	assert.equal(series.label.formatter({ name: '고전', percent: 18.8 }), '고전\n18.8%');
});

test('pie tooltips escape the name, as the string template did', () => {
	const option = eraPieOption({ labels: ['<b>&'], values: [1] }, '', '');
	assert.equal(
		option.tooltip.formatter({ name: '<b>&', value: 1, percent: 100 }),
		'&#60;b&#62;&#38;: 1곡 (100.0%)'
	);
});

test('pie slices and their labels show the arrow (they open nothing); bars keep the hand', () => {
	const pie = eraPieOption({ labels: ['바로크', '고전'], values: [3, 1] }, '시대별 분포', '');
	const [slices] = pie.series;
	// zrender 의 기본 커서는 'pointer' 다. 이름표는 따로 그려지는 글자라 silent 여야 한다.
	assert.equal(slices.cursor, 'default');
	assert.equal(slices.label.silent, true);
	// 막대와 막대 이름은 drill-down 을 열므로 손가락 커서 그대로.
	const bar = horizontalBarOption(
		{ labels: ['바흐'], values: [1] },
		'많이 튼 작곡가',
		'2026-1학기 · 전체'
	);
	assert.equal(bar.series[0].cursor, undefined);
	assert.equal(bar.yAxis.triggerEvent, true);
});

test('a clickable 시대 donut shows the hand on its slices and labels; the default keeps the arrow', () => {
	const data = { labels: ['바로크', '고전'], values: [3, 1] };
	const [slices] = eraPieOption(data, '시대별 분포', '', { clickable: true }).series;
	// 통계의 시대 조각과 이름표는 그 시대의 선곡 기록을 연다: zrender 의 기본(pointer) 커서, 누를 수 있는 이름표.
	assert.equal('cursor' in slices, false);
	assert.equal('silent' in slices.label, false);
	assert.equal(slices.label.formatter({ name: '바로크', percent: 75 }), '바로크\n75.0%');
	// 장르 도넛·작곡가 페이지·학기 결산(옵션 없이)은 그대로 화살표다.
	for (const pie of [
		eraPieOption(data, '장르별 분포', ''),
		eraPieOption(data, '장르별 분포', '', {}),
		eraPieOption(data, '장르별 분포', '', { clickable: false })
	]) {
		assert.equal(pie.series[0].cursor, 'default');
		assert.equal(pie.series[0].label.silent, true);
	}
});

test('a count bar that opens nothing keeps the arrow on its bars and names; the default keeps the hand', () => {
	const data = { labels: ['월', '화', '수'], values: [3, 0, 1] };
	// 통계의 요일별·타임별 선곡: 선곡 기록에 요일·타임 필터가 없어 막대도 이름도 열리는 것이 없다.
	const still = countBarOption(data, '요일별 선곡', '전체', { clickable: false });
	assert.equal(still.series[0].cursor, 'default');
	assert.equal(still.xAxis.triggerEvent, false);
	// 선곡 추이·작곡가 페이지(옵션 없이)는 그대로 손가락 커서, 날짜를 눌러도 연다.
	for (const bar of [
		countBarOption(data, '월별 선곡 수', '전체'),
		countBarOption(data, '월별 선곡 수', '전체', { tipNames: null })
	]) {
		assert.equal('cursor' in bar.series[0], false);
		assert.equal(bar.xAxis.triggerEvent, true);
	}
});

test('time charts open a bucket from its date too, as a bar opens from its name', () => {
	// 날짜 이름의 클릭은 그 점·막대와 같은 dataIndex(카테고리 순서)로 itemclick 이 된다.
	for (const option of [
		timelineOption({ labels, values: [3, 1, 4, 1] }, '학기별 선곡 추이', '전체'),
		countBarOption({ labels, values: [3, 1, 4, 1] }, '월별 선곡 수', '전체'),
		diversityLineOption(labels, series, '월별 다양성 추이', '0%=편중 · 100%=고름')
	]) {
		assert.equal(option.xAxis.triggerEvent, true, option.title.text);
		// 값 축의 숫자는 아무것도 열지 않으므로 그대로 둔다.
		assert.equal(option.yAxis.triggerEvent, undefined, option.title.text);
	}
	// 도넛(#96)은 그대로 화살표다.
	const pie = eraPieOption({ labels: ['바로크', '고전'], values: [3, 1] }, '시대별 분포', '');
	assert.equal(pie.series[0].cursor, 'default');
});

// 막대 툴팁의 글자들(태그를 떼고 줄마다). ECharts 축 툴팁은 params 를 배열로 준다.
// ECharts 는 { value, itemStyle } 항목(markBar)의 툴팁에도 그 value 만 넘긴다.
const tooltipLines = (option, dataIndex) => {
	const { data } = option.yAxis;
	const item = option.series[0].data[dataIndex];
	const html = option.tooltip.formatter([
		{ name: data[dataIndex], value: item?.value ?? item, dataIndex, marker: '<i></i>' }
	]);
	return html
		.split(/<[^>]+>/)
		.map((part) => part.trim())
		.filter(Boolean);
};
const bars = { labels: ['브람스 <1>', '바흐', '가상 작곡가'], values: [1234, 5, 3] };

test('bar tooltips stay ECharts’ default without notes', () => {
	const option = horizontalBarOption(bars, '많이 튼 작곡가', '2026-1학기 · 전체');
	assert.equal(option.tooltip.trigger, 'axis');
	assert.equal('formatter' in option.tooltip, false);
});

test('bar tooltips add each bar’s note under its name and count, 1위 on the top bar', () => {
	const notes = ['지난 학기 3위', '', '지난 학기 첫 선곡'];
	const option = horizontalBarOption(bars, '많이 튼 작곡가', '2026-1학기 · 전체', notes);
	assert.equal(option.tooltip.trigger, 'axis');
	// 막대는 뒤집혀 있다: 마지막 dataIndex 가 맨 위의 1위.
	assert.deepEqual(tooltipLines(option, 2), ['브람스 &#60;1&#62;', '1,234', '지난 학기 3위']);
	assert.deepEqual(tooltipLines(option, 1), ['바흐', '5']);
	assert.deepEqual(tooltipLines(option, 0), ['가상 작곡가', '3', '지난 학기 첫 선곡']);
	const html = option.tooltip.formatter([
		{ name: '브람스 <1>', value: 1234, dataIndex: 2, marker: '<i class="m"></i>' }
	]);
	assert.ok(html.includes('<i class="m"></i>'), html);
	assert.ok(!html.includes('<1>'), html);
});

test('많이 튼 bars stay as thin as a 7-name card’s (22 px inside the outline), however few names', () => {
	const few = horizontalBarOption(bars, '많이 튼 오케스트라', '2026-1학기 · 전체');
	// ECharts 의 막대 폭은 1px 윤곽선까지 잰다: 25px 이면 안쪽 색은 22px.
	assert.equal(few.series[0].barMaxWidth, 25);
	// 굵기를 고정하지 않는다: 이름이 많은 카드는 지금처럼 더 가늘게 그려진다.
	assert.equal(few.series[0].barWidth, undefined);
});

test('선곡 수 columns stay at most 58 px wide, however few buckets', () => {
	// 한 학기만 튼 작곡가의 학기별 선곡은 막대 하나다: 카드만큼 넓지 않게 묶는다.
	const one = countBarOption({ labels: ['2026-2학기'], values: [12] }, '학기별 선곡', '전체 기간');
	assert.equal(one.series[0].barMaxWidth, 58);
	// 굵기를 고정하지 않는다: 칸이 많은 차트(한 학기 월별, 주별)는 지금처럼 더 가늘게 그려진다.
	assert.equal(one.series[0].barWidth, undefined);
	const count = countBarOption({ labels, values: [3, 1, 4, 1] }, '월별 선곡 수', '전체');
	assert.equal(count.series[0].barMaxWidth, 58);
	// 가로 많이 튼 막대의 묶음은 그대로.
	assert.equal(horizontalBarOption(bars, '많이 튼 작곡가', '전체').series[0].barMaxWidth, 25);
});

test('bar names are cut at 160 px, or at the nameWidth given (많이 튼 곡: 220)', () => {
	const plain = horizontalBarOption(bars, '많이 튼 작곡가', '2026-1학기 · 전체');
	assert.equal(plain.yAxis.axisLabel.width, 160);
	assert.equal(plain.yAxis.axisLabel.overflow, 'truncate');
	const wide = horizontalBarOption(bars, '많이 튼 곡', '2026-1학기 · 전체', null, 220);
	assert.equal(wide.yAxis.axisLabel.width, 220);
	assert.equal(wide.yAxis.axisLabel.overflow, 'truncate');
	assert.equal('formatter' in wide.tooltip, false);
	const notes = ['지난 학기 3위', '', '지난 학기 첫 선곡'];
	const noted = horizontalBarOption(bars, '많이 튼 곡', '2026-1학기 · 전체', notes, 220);
	assert.equal(noted.yAxis.axisLabel.width, 220);
	assert.equal(noted.yAxis.axisLabel.overflow, 'truncate');
	assert.deepEqual(tooltipLines(noted, 2), ['브람스 &#60;1&#62;', '1,234', '지난 학기 3위']);
	assert.deepEqual(tooltipLines(noted, 1), ['바흐', '5']);
});

test('a two-line bar subtitle (취향) keeps its line break and moves the bars one line lower', () => {
	assert.equal(horizontalBarOption(bars, '많이 튼 작곡가', '').grid.top, 56);
	assert.equal(horizontalBarOption(bars, '많이 튼 작곡가', '2026-1학기 · 전체').grid.top, 70);
	const sub = '2026-03-01 ~ 2026-04-15 · 가상사+견습\n클럽보다 1.5배 이상 자주 튼 작곡가(3번 이상)';
	const taste = horizontalBarOption(bars, '취향', sub);
	assert.equal(taste.grid.top, 82);
	assert.equal(taste.title.subtext, sub);
});

test('markBar leaves the option as it is for no bar or a bar out of range', () => {
	const option = horizontalBarOption(bars, '많이 튼 작곡가', '2026-1학기 · 전체');
	for (const index of [-1, 3, 99, 1.5, undefined, null])
		assert.equal(markBar(option, index), option);
});

// structuredClone 처럼 깊이 복사하되, 복사할 수 없는 함수(막대 값 formatter)는 그대로 둔다.
const cloneOption = (v) =>
	typeof v !== 'object' || v === null
		? v
		: Array.isArray(v)
			? v.map(cloneOption)
			: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, cloneOption(x)]));

test('markBar fills only the open name’s bar Micron, keeping its value and the series’ look', () => {
	const option = horizontalBarOption(bars, '많이 튼 작곡가', '2026-1학기 · 전체');
	const before = cloneOption(option);
	// 막대는 뒤집혀 있다: dataIndex 2 가 맨 위의 1위(1234).
	const marked = markBar(option, 2);
	assert.notEqual(marked, option);
	assert.deepEqual(option, before, 'the input option is not changed');
	const [series] = marked.series;
	assert.deepEqual(series.data, [3, 5, { value: 1234, itemStyle: { color: '#656667' } }]);
	assert.deepEqual(series.itemStyle, before.series[0].itemStyle);
	assert.deepEqual(series.label, before.series[0].label);
	assert.equal(series.barMaxWidth, before.series[0].barMaxWidth);
	assert.deepEqual(series.emphasis, before.series[0].emphasis);
	assert.deepEqual(marked.yAxis, before.yAxis);
	assert.deepEqual(marked.title, before.title);
	assert.deepEqual(markBar(option, 0).series[0].data, [
		{ value: 3, itemStyle: { color: '#656667' } },
		5,
		1234
	]);
});

test('a marked bar’s tooltip still reads its name, count and note', () => {
	const notes = ['지난 학기 3위', '', '지난 학기 첫 선곡'];
	const marked = markBar(
		horizontalBarOption(bars, '많이 튼 작곡가', '2026-1학기 · 전체', notes),
		2
	);
	assert.deepEqual(tooltipLines(marked, 2), ['브람스 &#60;1&#62;', '1,234', '지난 학기 3위']);
	assert.deepEqual(tooltipLines(marked, 0), ['가상 작곡가', '3', '지난 학기 첫 선곡']);
});

test('bar ends write a count of 1,000 or more as the tables do (1,268), and smaller ones as they are', () => {
	const option = horizontalBarOption({ labels: ['A', 'B'], values: [1268, 336] }, 't', 's');
	const { formatter } = option.series[0].label;
	assert.equal(formatter({ value: 1268 }), '1,268');
	assert.equal(formatter({ value: 336 }), '336');
	assert.equal(formatter({ value: 12345 }), '12,345');
	// format 이 없으면 소수도 그대로(ECharts 의 기본 표시와 같다). 취향은 format 으로 1.7배를 쓴다(아래).
	assert.equal(formatter({ value: 2.5 }), '2.5');
	assert.equal(formatter({ value: 3 }), '3');
	// 축은 ECharts 기본 눈금 그대로.
	assert.equal('formatter' in option.xAxis.axisLabel, false);
});

// 취향(stat/+page.svelte)이 주는 것과 같은 단위.
const ratioUnits = { format: formatRatio, axisFormat: (v) => `${v}배` };
const tasteBars = { labels: ['가상 작곡가 B', '가상 작곡가 C'], values: [1.7, 1.5] };

test('취향 bars, their tooltip and their axis write the ratio as its table does (1.7배)', () => {
	const notes = ['지기 19.7% · 클럽 11.6% (143번)', '지기 9.0% · 클럽 6.0% (12번)'];
	const option = horizontalBarOption(tasteBars, '취향', 's', notes, undefined, ratioUnits);
	assert.equal(option.series[0].label.formatter({ value: 1.7 }), '1.7배');
	assert.equal(option.series[0].label.formatter({ value: 2 }), '2.0배');
	// 막대는 뒤집혀 있다: dataIndex 1 이 맨 위의 1위.
	assert.deepEqual(tooltipLines(option, 1), [
		'가상 작곡가 B',
		'1.7배',
		'지기 19.7% · 클럽 11.6% (143번)'
	]);
	assert.deepEqual(tooltipLines(option, 0), [
		'가상 작곡가 C',
		'1.5배',
		'지기 9.0% · 클럽 6.0% (12번)'
	]);
	const axis = option.xAxis.axisLabel.formatter;
	assert.equal(axis(0), '0배');
	assert.equal(axis(0.3), '0.3배');
	assert.equal(axis(1.8), '1.8배');
	// 이름 칸은 기본 160px 그대로.
	assert.equal(option.yAxis.axisLabel.width, 160);
});

test('a ratio bar without notes still gets its 배 tooltip, and a marked one keeps it', () => {
	const option = horizontalBarOption(tasteBars, '취향', 's', null, undefined, ratioUnits);
	assert.deepEqual(tooltipLines(option, 1), ['가상 작곡가 B', '1.7배']);
	// markBar 는 얕은 사본이라 함수(formatter)가 그대로 남는다.
	const marked = markBar(option, 1);
	assert.deepEqual(marked.series[0].data[1], { value: 1.7, itemStyle: { color: '#656667' } });
	assert.equal(
		marked.series[0].label.formatter({ value: marked.series[0].data[1].value }),
		'1.7배'
	);
	assert.deepEqual(tooltipLines(marked, 1), ['가상 작곡가 B', '1.7배']);
	assert.equal(marked.xAxis.axisLabel.formatter(1.5), '1.5배');
});

test('a marked bar writes its count with the separator too', () => {
	const option = horizontalBarOption({ labels: ['A', 'B'], values: [1268, 336] }, 't', 's');
	const [series] = markBar(option, 1).series;
	// 막대는 뒤집혀 있다: dataIndex 1 이 맨 위의 A(1268). ECharts 는 { value, itemStyle } 의 value 를 넘긴다.
	assert.deepEqual(series.data[1], { value: 1268, itemStyle: { color: '#656667' } });
	assert.equal(series.label.formatter({ value: series.data[1].value }), '1,268');
	assert.equal(series.label.formatter({ value: series.data[0] }), '336');
});

test('pie tooltips write the count as the table does (1,268곡), still escaping the name', () => {
	const option = eraPieOption({ labels: ['바로크'], values: [1268] }, 't', 's');
	const tip = option.tooltip.formatter({ name: '바로크', value: 1268, percent: 43.9 });
	assert.equal(tip, '바로크: 1,268곡 (43.9%)');
	assert.equal(
		option.tooltip.formatter({ name: '<b>', value: 1268, percent: 43.9 }),
		'&#60;b&#62;: 1,268곡 (43.9%)'
	);
	assert.equal(
		option.tooltip.formatter({ name: '고전', value: 336, percent: 11.6 }),
		'고전: 336곡 (11.6%)'
	);
});

// 시간 차트 툴팁의 글자들(태그를 떼고 줄마다). params 는 계열마다 하나, 같은 dataIndex.
const timeTipLines = (option, dataIndex, labels) =>
	option.tooltip
		.formatter(
			option.series.map((s, i) => ({
				name: labels[dataIndex],
				value: s.data[dataIndex],
				dataIndex,
				seriesName: s.name ?? `series\u0000${i}`,
				marker: '<i></i>'
			}))
		)
		.split(/<[^>]+>/)
		.map((part) => part.trim())
		.filter(Boolean);
const weeks = ['2026-05-25', '2026-06-01', '2026-08-31 (8/31까지)'];
const weekNames = ['2026-05-25 ~ 05-31', '<2026-06-01 ~ 06-07>', '2026-08-31 ~ 09-06 (8/31까지)'];

test('time chart tooltips name a week’s days when given, and write the count as 1,234곡', () => {
	for (const option of [
		timelineOption({ labels: weeks, values: [3, 1234, 20] }, '주별 선곡 추이', '', {
			tipNames: weekNames
		}),
		countBarOption({ labels: weeks, values: [3, 1234, 20] }, '주별 선곡 수', '', {
			tipNames: weekNames
		})
	]) {
		assert.deepEqual(timeTipLines(option, 1, weeks), ['&#60;2026-06-01 ~ 06-07&#62;', '1,234곡']);
		assert.deepEqual(timeTipLines(option, 2, weeks), ['2026-08-31 ~ 09-06 (8/31까지)', '20곡']);
		// 축 이름과 표로 보기·CSV 가 읽는 카테고리는 그대로
		assert.deepEqual(option.xAxis.data, weeks);
	}
	const diversity = diversityLineOption(weeks, series, '주별 다양성 추이', '', {
		tipNames: weekNames
	});
	assert.deepEqual(timeTipLines(diversity, 0, weeks), [
		'2026-05-25 ~ 05-31',
		'시대 다양성',
		'80%',
		'장르 다양성',
		'50%'
	]);
	assert.deepEqual(diversity.xAxis.data, weeks);
});

test('without tipNames time chart tooltips stay ECharts’ default, the count still 1,234곡', () => {
	for (const option of [
		timelineOption({ labels, values: [3, 1, 4, 1] }, '학기별 선곡 추이', '전체'),
		countBarOption({ labels, values: [3, 1, 4, 1] }, '월별 선곡 수', '전체')
	]) {
		assert.equal('formatter' in option.tooltip, false);
		const tip = option.tooltip.valueFormatter;
		assert.equal(tip(1234), '1,234곡');
		assert.equal(tip(0), '0곡');
		assert.equal(tip(null), '—');
	}
	const diversity = diversityLineOption(labels, series, '월별 다양성 추이', '');
	assert.equal('formatter' in diversity.tooltip, false);
	assert.equal(diversity.tooltip.valueFormatter(0.66), '66%');
});

test('a line chart with one point writes its value beside a larger dot, as the tooltip does', () => {
	const [line] = timelineOption(
		{ labels: ['2026-03-02 (3/7까지)'], values: [1268] },
		'주별 선곡 추이',
		'이번 학기'
	).series;
	assert.equal(line.label.show, true);
	assert.equal(line.label.formatter({ value: 1268 }), '1,268곡');
	assert.ok(line.symbolSize > 6);
	// 선·면·점 모양은 여러 점일 때와 같다
	const [many] = timelineOption(
		{ labels, values: [3, 1, 4, 1] },
		'학기별 선곡 추이',
		'전체'
	).series;
	for (const key of ['smooth', 'lineStyle', 'itemStyle', 'areaStyle']) {
		assert.deepEqual(line[key], many[key]);
	}

	const [era, genre] = diversityLineOption(
		['2026-03'],
		[
			{ name: '시대 다양성', values: [0.74] },
			{ name: '장르 다양성', values: [0.55] }
		],
		'월별 다양성 추이',
		''
	).series;
	assert.equal(era.label.show, true);
	assert.equal(genre.label.show, true);
	assert.equal(era.label.formatter({ value: 0.74 }), '74%');
	assert.equal(genre.label.formatter({ value: 0.55 }), '55%');
	assert.notEqual(era.label.position, genre.label.position);
	assert.ok(era.symbolSize > 9 && genre.symbolSize > 9);
	assert.equal(era.connectNulls, true);
});

test('under one 시대 the lone 장르 series keeps its own dashed line, point colour and label side', () => {
	const style = ({ lineStyle, itemStyle, label }) => ({
		lineStyle,
		color: itemStyle.color,
		side: label?.position
	});
	// 한 달뿐이라 점마다 이름표가 붙는다: 이름표 쪽도 모양 자리를 따른다.
	const [, genre] = diversityLineOption(
		['2026-03'],
		[
			{ name: '시대 다양성', values: [0.74], slot: 0 },
			{ name: '장르 다양성', values: [0.55], slot: 1 }
		],
		'월별 다양성 추이',
		''
	).series;
	const [alone] = diversityLineOption(
		['2026-03'],
		[{ name: '장르 다양성', values: [0], slot: 1 }],
		'월별 다양성 추이',
		''
	).series;
	assert.deepEqual(style(alone), style(genre));
	assert.equal(alone.lineStyle.type, 'dashed');
	assert.equal(alone.label.position, 'left');
});

test('series without a slot keep their order-based styles', () => {
	const [era, genre] = diversityLineOption(labels, series, '월별 다양성 추이', '').series;
	assert.deepEqual(era.lineStyle, { color: '#2B2C30', width: 2, type: 'solid' });
	assert.deepEqual(genre.lineStyle, { color: '#656667', width: 2, type: 'dashed' });
	assert.equal(era.itemStyle.color, '#DBD2DB');
	assert.equal(genre.itemStyle.color, '#D3E4F1');
	// 순서와 같은 slot 은 slot 이 없는 것과 같다(통계가 두 계열 모두 그릴 때).
	const slotted = series.map((s, i) => ({ ...s, slot: i }));
	const plain = diversityLineOption(
		['2026-03'],
		series.map((s) => ({ ...s, values: [0.5] })),
		'',
		''
	);
	const same = diversityLineOption(
		['2026-03'],
		slotted.map((s) => ({ ...s, values: [0.5] })),
		'',
		''
	);
	for (const [a, b] of plain.series.map((s, i) => [s, same.series[i]])) {
		assert.deepEqual(
			{ lineStyle: b.lineStyle, itemStyle: b.itemStyle, position: b.label.position },
			{ lineStyle: a.lineStyle, itemStyle: a.itemStyle, position: a.label.position }
		);
	}
	// 시대 없이 혼자인 계열(slot 없음)은 오늘처럼 첫 자리의 모양
	const [lone] = diversityLineOption(labels, [series[1]], '월별 다양성 추이', '').series;
	assert.deepEqual(lone.lineStyle, era.lineStyle);
});

test('a series with one value among nulls gets its label; two or more points get none', () => {
	const lone = diversityLineOption(
		['2026-03', '2026-04', '2026-05'],
		[{ name: '시대 다양성', values: [null, 0.6, null] }],
		'월별 다양성 추이',
		''
	).series[0];
	assert.equal(lone.label.show, true);
	assert.equal(lone.label.formatter({ value: 0.6 }), '60%');

	const two = diversityLineOption(
		['2026-03', '2026-04'],
		[{ name: '시대 다양성', values: [0.8, 0.7] }],
		'월별 다양성 추이',
		''
	).series[0];
	assert.equal(two.label?.show ?? false, false);
	assert.equal(two.symbolSize, 9);

	const [line] = timelineOption(
		{ labels, values: [3, 1, 4, 1] },
		'학기별 선곡 추이',
		'전체'
	).series;
	assert.equal(line.label?.show ?? false, false);
	assert.equal(line.symbolSize, 6);
	for (const s of diversityLineOption(labels, series, '월별 다양성 추이', '').series) {
		assert.equal(s.label?.show ?? false, false);
		assert.equal(s.symbolSize, 9);
	}
	// 값이 없는 계열(모두 null)에도 이름표는 없다
	const empty = diversityLineOption(['2026-03'], [{ name: '장르 다양성', values: [null] }], '', '');
	assert.equal(empty.series[0].label?.show ?? false, false);
});

test('많이 튼 bars and 선곡 추이 count in whole plays (0 · 1 · 2), as 선곡 수 does', () => {
	const few = { labels: ['A', 'B', 'C'], values: [2, 1, 1] };
	assert.equal(horizontalBarOption(few, '많이 튼 곡', 's', null, 220).xAxis.minInterval, 1);
	assert.equal(horizontalBarOption(few, '많이 튼 지휘자', 's', ['', '', '']).xAxis.minInterval, 1);
	const line = timelineOption({ labels, values: [2, 0, 1, 3] }, '주별 선곡 추이', 's');
	assert.equal(line.yAxis.minInterval, 1);
	assert.equal(
		countBarOption({ labels, values: [2, 1, 0, 1] }, '선곡 수', 's').yAxis.minInterval,
		1
	);
});

test('the 취향 ratio axis keeps its fractional ticks (0.3배), unless its caller says it counts', () => {
	const taste = horizontalBarOption(tasteBars, '취향', 's', null, undefined, ratioUnits);
	assert.equal('minInterval' in taste.xAxis, false);
	const counted = horizontalBarOption(tasteBars, 't', 's', null, undefined, {
		...ratioUnits,
		counts: true
	});
	assert.equal(counted.xAxis.minInterval, 1);
});

// #385: 오늘이 든 마지막 버킷(' (진행 중)')은 덜 센 값이라, 끝난 버킷과 달리 빈 점·점선으로 그린다.
const runningWeeks = ['2026-11-23', '2026-11-30', '2026-12-07 (진행 중)'];
const runningNames = ['2026-11-23 ~ 11-29', '2026-11-30 ~ 12-06', '2026-12-07 ~ 12-13 (진행 중)'];
// ECharts 의 축 툴팁은 tooltip.show 가 false 인 계열을 빼고, 남은 계열마다 한 줄을 쓴다.
const tipSeries = (option) => option.series.filter((s) => s.tooltip?.show !== false);
const itemValue = (item) => (item !== null && typeof item === 'object' ? item.value : item);

test('a running last week is a hollow point at the end of a dashed segment, its area left unfilled', () => {
	const option = timelineOption(
		{ labels: runningWeeks, values: [16, 15, 4] },
		'주별 선곡 추이',
		's'
	);
	const [points, filled, dashed] = option.series;
	assert.equal(option.series.length, 3);
	// 점: 모든 버킷의 값(클릭·축 이름의 툴팁이 읽는 dataIndex), 진행 중인 점만 흰 안쪽에 윤곽선 그대로
	assert.deepEqual(points.data, [16, 15, { value: 4, itemStyle: { color: '#FFFFFF' } }]);
	assert.deepEqual(points.itemStyle, { color: '#DBD2DB', borderColor: '#2B2C30', borderWidth: 1 });
	assert.equal(points.symbol, 'circle');
	assert.equal(points.symbolSize, 6);
	assert.equal(points.lineStyle.opacity, 0);
	assert.equal('areaStyle' in points, false);
	assert.ok(points.z > 2, 'the points are drawn over both lines');
	// 끝난 버킷의 선과 면은 진행 중인 자리에서 끊긴다: 면은 마지막으로 끝난 버킷까지만
	assert.deepEqual(filled.data, [16, 15, null]);
	assert.deepEqual(filled.lineStyle, { color: '#2B2C30', width: 2 });
	assert.deepEqual(filled.areaStyle, { color: '#DBD2DB', opacity: 1 });
	assert.equal(filled.smooth, true);
	// 앞 점에서 진행 중인 점까지 같은 색·굵기의 점선, 그 밑은 칠하지 않는다
	assert.deepEqual(dashed.data, [null, 15, 4]);
	assert.deepEqual(dashed.lineStyle, { color: '#2B2C30', width: 2, type: 'dashed' });
	assert.equal('areaStyle' in dashed, false);
	for (const s of [filled, dashed]) {
		assert.equal(s.type, 'line');
		assert.equal(s.symbol, 'none');
		assert.equal(s.silent, true);
		assert.deepEqual(s.emphasis, { disabled: true });
	}
	// 축 이름·표로 보기·CSV 가 읽는 카테고리는 그대로
	assert.deepEqual(option.xAxis.data, runningWeeks);
});

test('a running week’s tooltip still reads one row per bucket, with its own count', () => {
	for (const tipNames of [null, runningNames]) {
		const option = timelineOption(
			{ labels: runningWeeks, values: [16, 15, 4] },
			'주별 선곡 추이',
			's',
			{
				tipNames
			}
		);
		const shown = tipSeries(option);
		// 툴팁에 남는 계열은 점(seriesIndex 0) 하나: 축 이름의 showTip 도 그 계열로 띄운다
		assert.equal(shown.length, 1);
		assert.equal(shown[0], option.series[0]);
		assert.deepEqual(shown[0].data.map(itemValue), [16, 15, 4]);
		assert.equal(option.tooltip.valueFormatter(4), '4곡');
		// #390: 진행 중인 버킷이 있으면 tipNames 가 없어도 formatter 가 있다(이름은 축의 이름)
		const lines = (dataIndex) =>
			option.tooltip
				.formatter(
					shown.map((s) => ({
						name: runningWeeks[dataIndex],
						value: itemValue(s.data[dataIndex]),
						dataIndex,
						seriesName: 'series\u00000',
						marker: '<i></i>'
					}))
				)
				.split(/<[^>]+>/)
				.map((part) => part.trim())
				.filter(Boolean);
		const names = tipNames ?? runningWeeks;
		assert.deepEqual(lines(1), [names[1], '15곡']);
		assert.deepEqual(lines(2), [names[2], '4곡']);
	}
});

// #390: 진행 중인 버킷의 툴팁 표식은 차트의 빈 점처럼 흰 안쪽에 윤곽선, 다른 줄은 ECharts 표식 그대로.
const RINGED =
	/^<span style="[^"]*width:10px;height:10px;background-color:#FFFFFF;border:1px solid #2B2C30;[^"]*"><\/span>$/;
const tipRow = (option, names, values, dataIndex) =>
	option.tooltip.formatter([
		{
			name: names[dataIndex],
			value: values[dataIndex],
			dataIndex,
			seriesName: 'series\u00000',
			marker: '<i class="echarts"></i>'
		}
	]);
const markerOf = (html) => html.match(/<span[^>]*border-radius:10px[^>]*><\/span>/)?.[0];

test('a running week’s tooltip row has a ringed white dot, the other rows ECharts’ own marker', () => {
	const values = [16, 15, 4];
	for (const tipNames of [null, runningNames]) {
		const option = timelineOption({ labels: runningWeeks, values }, '주별 선곡 추이', 's', {
			tipNames
		});
		const running = tipRow(option, runningWeeks, values, 2);
		assert.match(markerOf(running), RINGED);
		assert.ok(!running.includes('<i class="echarts"></i>'), running);
		const earlier = tipRow(option, runningWeeks, values, 1);
		assert.ok(earlier.includes('<i class="echarts"></i>'), earlier);
		assert.equal(markerOf(earlier), undefined);
		// 표식 말고는 다른 줄과 같은 HTML(툴팁의 크기 그대로)
		const names = tipNames ?? runningWeeks;
		const shape = (html, i) =>
			html
				.replace(markerOf(html) ?? '<i class="echarts"></i>', 'MARK')
				.replace(names[i], 'NAME')
				.replace(`${values[i]}곡`, 'N');
		assert.equal(shape(running, 2), shape(earlier, 1));
	}
});

test('a 작곡가 page’s running month (no tipNames) gets a formatter named like ECharts’ default', () => {
	const months = ['2026-10', '2026-11', '2026-12 (진행 중)'];
	const values = [9, 14, 4];
	const option = countBarOption({ labels: months, values }, '월별 선곡', 's');
	assert.equal(typeof option.tooltip.formatter, 'function');
	assert.equal(option.tooltip.valueFormatter(4), '4곡');
	const running = tipRow(option, months, values, 2);
	assert.match(markerOf(running), RINGED);
	const text = (html) =>
		html
			.split(/<[^>]+>/)
			.map((part) => part.trim())
			.filter(Boolean);
	assert.deepEqual(text(running), ['2026-12 (진행 중)', '4곡']);
	const earlier = tipRow(option, months, values, 1);
	assert.ok(earlier.includes('<i class="echarts"></i>'), earlier);
	assert.deepEqual(text(earlier), ['2026-11', '14곡']);
	// 축의 이름도 HTML 로 읽히지 않게 쓴다
	const odd = countBarOption({ labels: ['<b>&', '2026-12 (진행 중)'], values: [1, 2] }, 't', 's');
	const oddRow = tipRow(odd, ['<b>&', '2026-12 (진행 중)'], [1, 2], 0);
	assert.ok(oddRow.startsWith('<div style="line-height:1">&#60;b&#62;&#38;</div>'), oddRow);
});

test('without a running bucket the time charts’ tooltips are as before', () => {
	const months = ['2026-10', '2026-11', '2026-12'];
	for (const build of [timelineOption, countBarOption]) {
		const option = build({ labels: months, values: [9, 14, 4] }, 't', 's');
		assert.equal('formatter' in option.tooltip, false);
		const named = build({ labels: months, values: [9, 14, 4] }, 't', 's', { tipNames: months });
		const row = tipRow(named, months, [9, 14, 4], 2);
		assert.ok(row.includes('<i class="echarts"></i>'), row);
		assert.equal(markerOf(row), undefined);
	}
});

test('a chart with no running bucket is drawn as before, cut buckets included', () => {
	const plain = ['2026-11-23', '2026-11-30', '2026-12-07'];
	for (const cut of [
		['2026-04 (4/15부터)', '2026-05', '2026-06'],
		['2026-08-17', '2026-08-24', '2026-08-31 (8/31까지)'],
		plain
	]) {
		for (const build of [timelineOption, countBarOption]) {
			const option = build({ labels: cut, values: [16, 15, 4] }, 't', 's');
			const before = build({ labels: plain, values: [16, 15, 4] }, 't', 's');
			assert.deepEqual({ ...option, xAxis: { ...option.xAxis, data: plain } }, before);
			assert.equal(option.series.length, 1);
			assert.deepEqual(option.series[0].data, [16, 15, 4]);
			const json = JSON.stringify(option);
			assert.ok(!json.includes('dashed') && !json.includes('#FFFFFF'), json);
		}
	}
	// 진행 중인 버킷이 마지막이 아니면(없는 일이지만) 지금 그대로
	const early = timelineOption(
		{ labels: ['2026-12-07 (진행 중)', '2026-12-14'], values: [4, 0] },
		't',
		's'
	);
	assert.equal(early.series.length, 1);
	assert.deepEqual(early.series[0].data, [4, 0]);
});

test('a lone running week (the 학기’s first) is a hollow point that keeps its value label', () => {
	const option = timelineOption(
		{ labels: ['2026-12-07 (진행 중)'], values: [4] },
		'주별 선곡 추이',
		's'
	);
	assert.equal(option.series.length, 1);
	const [series] = option.series;
	assert.deepEqual(series.data, [{ value: 4, itemStyle: { color: '#FFFFFF' } }]);
	assert.equal(series.symbolSize, 11);
	assert.equal(series.label.show, true);
	assert.equal(series.label.formatter({ value: 4 }), '4곡');
	assert.equal(series.itemStyle.borderColor, '#2B2C30');
});

test('a running last month’s bar is white with a dashed outline, the others as before', () => {
	const months = ['2026-09', '2026-10', '2026-11', '2026-12 (진행 중)'];
	const option = countBarOption({ labels: months, values: [60, 60, 61, 19] }, '월별 선곡 수', 's');
	const [series] = option.series;
	assert.equal(option.series.length, 1);
	assert.deepEqual(series.data, [
		60,
		60,
		61,
		{ value: 19, itemStyle: { color: '#FFFFFF', borderType: 'dashed' } }
	]);
	// 굵기·윤곽선·모서리는 계열의 것 그대로
	assert.deepEqual(series.itemStyle, {
		color: '#DBD2DB',
		borderColor: '#2B2C30',
		borderWidth: 1,
		borderRadius: [4, 4, 0, 0]
	});
	assert.equal(series.barMaxWidth, 58);
	assert.deepEqual(option.xAxis.data, months);
	// 진행 중인 막대도 drill-down 의 Micron 으로 칠해지고, 점선 윤곽과 수인 값은 그대로
	const marked = markBar(option, 3);
	assert.deepEqual(marked.series[0].data[3], {
		value: 19,
		itemStyle: { color: '#656667', borderType: 'dashed' }
	});
	assert.deepEqual(markBar(option, 1).series[0].data.slice(0, 2), [
		60,
		{ value: 60, itemStyle: { color: '#656667' } }
	]);
	assert.deepEqual(option.series[0].data[3].itemStyle, { color: '#FFFFFF', borderType: 'dashed' });
});

// #423: 다양성 추이도 진행 중인 마지막 버킷은 빈 점, 앞 점에서 그 점까지는 점선이다(덜 센 달의 낮은
// 고른정도가 다양성이 줄어든 것으로 읽히지 않게). 계열마다 점(자신)·끝난 선·점선 덮개로 나뉜다.
const runningMonths = ['2026-10', '2026-11', '2026-12 (진행 중)'];
const runningDiversity = [
	{ name: '시대 다양성', values: [0.66, 0.31, 0], slot: 0 },
	{ name: '장르 다양성', values: [0.5, 0.6, 0.2], slot: 1 }
];

test('다양성 추이’s running month is a hollow point at the end of a dotted segment, per series', () => {
	const option = diversityLineOption(runningMonths, runningDiversity, '월별 다양성 추이', 's');
	assert.equal(option.series.length, 6);
	const [era, genre, ...overlays] = option.series;
	// 점: 계열 자신, 모든 값, 진행 중인 점만 흰 안쪽(윤곽선·크기는 계열의 것), 선은 감추고 덮개 위에
	for (const [s, { name, values }, color] of [
		[era, runningDiversity[0], '#DBD2DB'],
		[genre, runningDiversity[1], '#D3E4F1']
	]) {
		assert.equal(s.name, name);
		assert.deepEqual(s.data, [
			values[0],
			values[1],
			{ value: values[2], itemStyle: { color: '#FFFFFF' } }
		]);
		assert.deepEqual(s.itemStyle, { color, borderColor: '#2B2C30', borderWidth: 1 });
		assert.equal(s.symbol, 'circle');
		assert.equal(s.symbolSize, 9);
		assert.equal(s.lineStyle.opacity, 0);
		assert.ok(s.z > 2, 'the points are drawn over the lines');
		assert.equal(s.tooltip, undefined);
		assert.equal(s.silent, undefined);
	}
	// 덮개: 끝난 버킷의 선(계열의 실선·파선)과 마지막 두 점만의 점선, 같은 이름·색·굵기, 툴팁 없이 눌리지 않는다
	const byName = (name) => overlays.filter((s) => s.name === name);
	const [eraDone, eraDotted] = byName('시대 다양성');
	const [genreDone, genreDotted] = byName('장르 다양성');
	assert.equal(overlays.length, 4);
	assert.deepEqual(eraDone.data, [0.66, 0.31, null]);
	assert.deepEqual(eraDone.lineStyle, { color: '#2B2C30', width: 2, type: 'solid' });
	assert.deepEqual(eraDotted.data, [null, 0.31, 0]);
	assert.deepEqual(eraDotted.lineStyle, { color: '#2B2C30', width: 2, type: 'dotted' });
	assert.deepEqual(genreDone.data, [0.5, 0.6, null]);
	assert.deepEqual(genreDone.lineStyle, { color: '#656667', width: 2, type: 'dashed' });
	assert.deepEqual(genreDotted.data, [null, 0.6, 0.2]);
	assert.deepEqual(genreDotted.lineStyle, { color: '#656667', width: 2, type: 'dotted' });
	for (const s of overlays) {
		assert.equal(s.type, 'line');
		assert.equal(s.smooth, true);
		assert.equal(s.symbol, 'none');
		assert.equal(s.silent, true);
		assert.deepEqual(s.tooltip, { show: false });
		assert.deepEqual(s.emphasis, { disabled: true });
		assert.equal('areaStyle' in s, false);
		assert.equal(s.label, undefined);
	}
	// 범례는 이름마다 한 칸(같은 이름의 덮개는 함께 숨는다), 툴팁에는 계열마다 한 줄, 시대가 첫 계열
	assert.deepEqual([...new Set(option.series.map((s) => s.name))], ['시대 다양성', '장르 다양성']);
	assert.deepEqual(
		tipSeries(option).map((s) => s.name),
		['시대 다양성', '장르 다양성']
	);
	assert.equal(option.series[0], era);
	// 범례의 선 견본은 감춘 선을 따르지 않고 보인다(색·굵기·종류는 계열의 것)
	assert.deepEqual(option.legend.lineStyle, { opacity: 1 });
	// 축 이름·표로 보기·CSV 가 읽는 카테고리는 그대로
	assert.deepEqual(option.xAxis.data, runningMonths);
});

test('다양성 추이’s running row in the tooltip has the ringed white dot, the others ECharts’ own', () => {
	const tipNames = ['2026-10', '2026-11', '2026-12 (12/12까지)'];
	for (const names of [null, tipNames]) {
		const option = diversityLineOption(runningMonths, runningDiversity, '월별 다양성 추이', 's', {
			tipNames: names
		});
		const rows = (dataIndex) =>
			option.tooltip.formatter(
				tipSeries(option).map((s) => ({
					name: runningMonths[dataIndex],
					value: itemValue(s.data[dataIndex]),
					dataIndex,
					seriesName: s.name,
					marker: '<i class="echarts"></i>'
				}))
			);
		const running = rows(2);
		const marks = running.match(/<span[^>]*border-radius:10px[^>]*><\/span>/g);
		assert.equal(marks.length, 2);
		for (const mark of marks) assert.match(mark, RINGED);
		assert.ok(!running.includes('<i class="echarts"></i>'), running);
		const text = running
			.split(/<[^>]+>/)
			.map((part) => part.trim())
			.filter(Boolean);
		assert.deepEqual(text, [
			(names ?? runningMonths)[2],
			'시대 다양성',
			'0%',
			'장르 다양성',
			'20%'
		]);
		const earlier = rows(1);
		assert.equal(earlier.split('<i class="echarts"></i>').length, 3);
		assert.equal(markerOf(earlier), undefined);
	}
});

test('다양성 추이 with no running bucket is drawn as before, key for key', () => {
	const plain = ['2026-10', '2026-11', '2026-12'];
	for (const cut of [
		plain,
		['2026-10 (10/15부터)', '2026-11', '2026-12'],
		['2026-10', '2026-11', '2026-12 (12/12까지)']
	]) {
		for (const names of [null, plain]) {
			const option = diversityLineOption(cut, runningDiversity, 't', 's', { tipNames: names });
			const before = diversityLineOption(plain, runningDiversity, 't', 's', { tipNames: names });
			const { tooltip, ...rest } = option;
			const { tooltip: beforeTip, ...beforeRest } = before;
			assert.deepEqual({ ...rest, xAxis: { ...rest.xAxis, data: plain } }, beforeRest);
			assert.equal('formatter' in tooltip, 'formatter' in beforeTip);
			assert.equal(option.series.length, 2);
			assert.equal('lineStyle' in option.legend, false);
			const json = JSON.stringify(option);
			assert.ok(!json.includes('dotted') && !json.includes('#FFFFFF'), json);
		}
	}
	// 마지막 값이 없으면(그 달 고른정도 없음) 그 계열은 그대로다
	const empty = diversityLineOption(
		runningMonths,
		[{ name: '장르 다양성', values: [0.5, 0.6, null], slot: 1 }],
		't',
		's'
	);
	assert.equal(empty.series.length, 1);
	assert.deepEqual(empty.series[0].data, [0.5, 0.6, null]);
});

test('a lone running 다양성 month (the 학기’s first) is a hollow point with its label, no overlay', () => {
	const option = diversityLineOption(
		['2026-12 (진행 중)'],
		[
			{ name: '시대 다양성', values: [0.74], slot: 0 },
			{ name: '장르 다양성', values: [0.55], slot: 1 }
		],
		'월별 다양성 추이',
		's'
	);
	assert.equal(option.series.length, 2);
	const [era, genre] = option.series;
	assert.deepEqual(era.data, [{ value: 0.74, itemStyle: { color: '#FFFFFF' } }]);
	assert.deepEqual(genre.data, [{ value: 0.55, itemStyle: { color: '#FFFFFF' } }]);
	for (const s of [era, genre]) {
		assert.equal(s.label.show, true);
		assert.ok(s.symbolSize > 9);
		assert.equal(s.lineStyle.opacity, undefined);
		assert.equal(s.itemStyle.borderColor, '#2B2C30');
	}
	assert.equal(era.label.formatter({ value: 0.74 }), '74%');
	assert.equal('lineStyle' in option.legend, false);
	assert.equal(typeof option.tooltip.formatter, 'function');
	// 앞 버킷이 모두 비어도(값 없는 달 뒤의 첫 값) 이어 그을 점이 없으니 빈 점만
	const [late] = diversityLineOption(
		runningMonths,
		[{ name: '장르 다양성', values: [null, null, 0.4], slot: 1 }],
		't',
		's'
	).series;
	assert.deepEqual(late.data, [null, null, { value: 0.4, itemStyle: { color: '#FFFFFF' } }]);
	assert.equal(late.label.show, true);
});

test('under one 시대 the lone 장르 series stays dashed where finished and is dotted to its running point', () => {
	const option = diversityLineOption(
		runningMonths,
		[{ name: '장르 다양성', values: [0.5, 0.6, 0.2], slot: 1 }],
		'월별 다양성 추이',
		's'
	);
	assert.equal(option.series.length, 3);
	const [genre, done, dotted] = option.series;
	assert.equal(genre.itemStyle.color, '#D3E4F1');
	assert.deepEqual(done.lineStyle, { color: '#656667', width: 2, type: 'dashed' });
	assert.deepEqual(done.data, [0.5, 0.6, null]);
	assert.deepEqual(dotted.lineStyle, { color: '#656667', width: 2, type: 'dotted' });
	assert.deepEqual(dotted.data, [null, 0.6, 0.2]);
	assert.ok(option.series.every((s) => s.name === '장르 다양성'));
	// 빈 달을 건너뛴 점선: 값 있는 마지막 점에서 진행 중인 점까지(계열은 connectNulls)
	const gap = diversityLineOption(
		['2026-09', ...runningMonths],
		[{ name: '장르 다양성', values: [0.5, 0.6, null, 0.2], slot: 1 }],
		't',
		's'
	).series;
	assert.deepEqual(gap[1].data, [0.5, 0.6, null, null]);
	assert.deepEqual(gap[2].data, [null, 0.6, null, 0.2]);
	assert.equal(gap[2].connectNulls, true);
});

// #446: 선과 면도 이벤트를 내어(dataIndex 없음) EChart 의 opens 가 그 위의 손가락 커서를 화살표로 바꾼다.
test('a 선곡 추이 line without a running bucket sends events from its stroke and area', () => {
	const option = timelineOption({ labels, values: [3, 0, 4, 1] }, '학기별 선곡 추이', '전체');
	assert.equal(option.series.length, 1);
	assert.equal(option.series[0].triggerEvent, true);
	assert.equal(option.xAxis.triggerEvent, true);
});

test('a running 선곡 추이 hides its points series’ stroke from the mouse as well as the eye', () => {
	const [points, filled, dashed] = timelineOption(
		{ labels: runningWeeks, values: [16, 0, 4] },
		'주별 선곡 추이',
		's'
	).series;
	assert.equal(points.lineStyle.width, 0);
	assert.equal(points.lineStyle.opacity, 0);
	// 보이는 선은 그대로(굵기 2), 눌리지 않는다
	assert.equal(filled.lineStyle.width, 2);
	assert.equal(dashed.lineStyle.width, 2);
	assert.equal(filled.silent, true);
	assert.equal(dashed.silent, true);
});

test('every 다양성 추이 line sends events from its stroke, running or not', () => {
	const finished = diversityLineOption(labels, series, '월별 다양성 추이', 's');
	assert.equal(finished.series.length, 2);
	assert.ok(finished.series.every((s) => s.triggerEvent === 'line'));
	const running = diversityLineOption(
		runningMonths,
		[
			{ name: '시대 다양성', values: [0.8, 0.7, 0.3] },
			{ name: '장르 다양성', values: [0.5, 0.6, 0.2] }
		],
		'월별 다양성 추이',
		's'
	);
	const lines = running.series.filter((s) => !s.silent);
	assert.equal(lines.length, 2);
	assert.ok(lines.every((s) => s.triggerEvent === 'line'));
});
