// ECharts option 빌더 모음. 각 함수는 백엔드 봉투({labels, values, items, ...})와
// 제목/부제를 받아 option 객체를 돌려준다. PNG 내보내기가 독립적으로 보이도록
// 제목/부제를 option.title 에 그대로 박아 넣는다.
//
// 캔버스는 CSS 변수를 못 읽으므로 색상은 themes.js 단일 정의에서 가져온다.
// ECharts 가 기본값으로 칠하는 색(축, 격자, 툴팁, 호버 강조)도 모두 테마 팔레트로 지정한다.

import { SHARE_PRECISION, formatCount, formatEvenness, formatShare } from './statTable.js';
import { getChartTheme } from './themes.js';

const FONT = "'Noto Sans KR', sans-serif";
// 이름이 적은 카드도 가로 막대가 카드 높이만큼 두꺼워지지 않게, 이름 7개 카드의 굵기로 묶는다
// (윤곽선까지 25px, 안쪽 색 22px).
const BAR_MAX = 25;
// 칸이 적은 세로 선곡 수 막대가 카드만큼 넓어지지 않게 묶는다. 1280px 에서 한 학기(6개월) 월별 막대는 윤곽선까지
// 56~57px(안쪽 색 54px)이라, 조금 넉넉한 58px 이면 그 차트는 그대로다.
const COLUMN_MAX = 58;

// 호버 시 ECharts 가 색을 10% 어둡게 바꾸는 강조 효과를 끈다(파생 색 방지).
const NO_EMPHASIS = { disabled: true };

/** @param {string | ReturnType<typeof getChartTheme> | null | undefined} [theme] */
function resolvePalette(theme) {
	const p = !theme || typeof theme === 'string' ? getChartTheme(theme) : theme;
	return {
		...p,
		tooltipBox: {
			backgroundColor: p.panel,
			borderColor: p.subtext,
			shadowBlur: 0,
			shadowOffsetX: 0,
			shadowOffsetY: 0,
			shadowColor: 'transparent',
			textStyle: { fontFamily: FONT, color: p.text }
		},
		bandPointer: { type: 'shadow', z: 1, shadowStyle: { color: p.panel, opacity: 1 } },
		linePointer: { type: 'line', lineStyle: { color: p.subtext } },
		axisLine: { lineStyle: { color: p.subtext } },
		splitLine: { lineStyle: { color: p.grid } },
		lineStyles: [
			{ color: p.text, width: 2, type: 'solid' },
			{ color: p.subtext, width: 2, type: 'dashed' },
			{ color: p.text, width: 2, type: 'dotted' },
			{ color: p.subtext, width: 2, type: 'solid' }
		],
		baseTextStyle: { fontFamily: FONT, color: p.text },
		runningPoint: { color: p.page },
		runningBar: { color: p.page, borderType: 'dashed' },
		runningMarker:
			'<span style="display:inline-block;margin-right:4px;border-radius:10px;width:10px;height:10px;' +
			`background-color:${p.page};border:1px solid ${p.outline};box-sizing:border-box;"></span>`
	};
}

function titleBlock(title, subtitle, p) {
	return {
		text: title || '',
		subtext: subtitle || '',
		left: 'center',
		textStyle: { fontFamily: FONT, color: p.text, fontSize: 18, fontWeight: 700 },
		subtextStyle: { fontFamily: FONT, color: p.subtext, fontSize: 12 }
	};
}

// 라인 차트(boundaryGap: false)의 첫·마지막 x 이름표는 양 끝 점 가운데에 놓여 절반이 캔버스 밖으로
// 잘린다('2026-2학기', '2026-10-19'). 끝 이름표만 안쪽으로 붙여 정렬한다.
const EDGE_LABELS_INSIDE = { alignMinLabel: 'left', alignMaxLabel: 'right' };

// 시간 축은 마지막(가장 최근) 버킷 이름을 늘 그린다. ECharts 는 첫 이름부터 n 개마다 그려서 간격이 맞을
// 때만 마지막 이름이 보이고, 진행 중인 버킷의 '(진행 중)' 이 숨는다. 겹치면 그 앞 이름이 빠진다.
const LAST_NAME_SHOWN = { showMaxLabel: true };

// 라인 차트는 첫(가장 이른) 버킷 이름도 늘 그린다. 선이 시작하는 날짜와 기간이 자른 첫 주의 '(3/3부터)' 가
// 숨지 않도록. ECharts 는 첫 이름을 가운데 정렬로 어림해 다음 이름과 겹친다며 빼는데, 이제는 겹치는 이웃 이름이 빠진다.
const FIRST_NAME_SHOWN = { showMinLabel: true, hideOverlap: true };

// 시간 축 x 이름표 끝의 표시('2026-10-26 (진행 중)', '2026-08-31 (8/31까지)', statBucket.js 의 timelineView)는
// 날짜 밑 둘째 줄에 둔다. 한 줄로 길어지면 ECharts 가 축 이름을 솎아 내 표시하려던 바로 그 이름이 숨는다.
// 그리는 이름만 바뀌고 카테고리 값(툴팁, 표로 보기, CSV)은 그대로다. 시간 축에만 쓴다(순위 막대의
// '(피아노)' 같은 이름에는 쓰지 않는다).
/** @param {string | number} value */
const twoLineName = (value) => String(value).replace(/ (\([^()]*\))$/, '\n$1');

// 툴팁은 HTML 로 그려지므로 이름을 이스케이프한다(ECharts 의 문자열 템플릿이 하던 일).
/** @param {string} s */
const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// 막대 툴팁: ECharts 기본 축 툴팁(이름, 표식과 굵은 값)과 같은 모양에, 그 막대의 note 가 있으면
// 한 줄 더(Micron). notes 는 막대 순서(뒤집힌 순서)이고, 축 툴팁은 params 를 배열로 준다.
// format 을 주면 굵은 값을 그것으로 쓴다(취향의 1.7배).
function barTooltip(notes, p, format = (v) => Number(v).toLocaleString('en-US')) {
	const row = (html) =>
		`<div style="margin:10px 0 0;line-height:1">${html}<div style="clear:both"></div></div>`;
	return (params) => {
		const item = Array.isArray(params) ? params[0] : params;
		const note = notes[item.dataIndex];
		const value = escapeHtml(format(item.value));
		return (
			`<div style="line-height:1">${escapeHtml(item.name)}</div>` +
			row(
				`${item.marker}<span style="float:right;margin-left:10px;font-weight:900">${value}</span>`
			) +
			(note
				? row(`<span style="font-size:12px;color:${p.subtext}">${escapeHtml(note)}</span>`)
				: '')
		);
	};
}

// 선곡 수 툴팁의 굵은 값: 막대·표와 같은 1,268 에 단위(150곡).
const countTip = (v) => (Number.isFinite(v) ? `${formatCount(v)}곡` : formatCount(null));

// 시간 차트(추이, 선곡 수, 다양성 추이)의 축 툴팁. 값은 format 으로 쓴다(ECharts 의 valueFormatter).
// tipNames(labels 와 같은 순서, statBucket.js 의 bucketTipName)를 주면 이름을 그것으로 바꾼다
// ('2026-06-01 ~ 06-07'). 모양은 ECharts 기본 축 툴팁 그대로: 이름, 계열마다 표식, 계열 이름(이름 있는
// 계열만, 다양성 추이), 오른쪽의 굵은 값. 주지 않으면 ECharts 기본 툴팁(이름은 축의 이름)이다.
// running(runningIndex)이 있으면 그 줄의 표식은 차트의 빈 점처럼 흰 안쪽에 윤곽선이다(ECharts 의 표식은
// 칠한 색을 따라 Cloud Dancer 상자 위의 흰 점, 거의 안 보인다). 그때는 tipNames 가 없어도 이 formatter 를
// 쓰고, 이름은 기본 툴팁처럼 축의 이름이다. drill-down 이 그 막대를 Micron 으로 칠해도(markBar) 툴팁은
// 버킷의 상태(진행 중)를 보이므로 흰 안쪽 그대로다.
function timeTooltip(format, tipNames, p, named = false, running = -1) {
	if (!tipNames && running < 0) return { valueFormatter: format };
	const row = (html) =>
		`<div style="margin:10px 0 0;line-height:1">${html}<div style="clear:both"></div></div>`;
	const formatter = (params) => {
		const list = Array.isArray(params) ? params : [params];
		const name = tipNames?.[list[0].dataIndex] ?? list[0].name;
		const rows = list.map((item) =>
			row(
				(item.dataIndex === running ? p.runningMarker : item.marker) +
					(named ? `<span style="margin-left:2px">${escapeHtml(item.seriesName)}</span>` : '') +
					`<span style="float:right;margin-left:${named ? 20 : 10}px;font-weight:900">` +
					`${escapeHtml(format(item.value))}</span>`
			)
		);
		return `<div style="line-height:1">${escapeHtml(name)}</div>${rows.join('')}`;
	};
	return { valueFormatter: format, formatter };
}

// 가로 막대 (top-N): composers / works / conductors / orchestras 공용.
// notes(1위부터, 막대마다 한 줄 또는 '')를 주면 툴팁에 덧붙인다(지난 학기 순위). 없으면 기본 툴팁.
// 이름은 nameWidth px(기본 160)에서 잘린다. 곡 이름(`작곡가 - 곡`)은 더 넓어야 한다.
// 값이 횟수가 아니면(취향의 배율) format(값 → 글자)이 막대 끝의 값과 툴팁의 굵은 값을, axisFormat 이
// 값 축의 눈금을 쓴다(1.7배, 0.3배). 없으면 지금처럼 횟수(1,268)이고 툴팁·축은 ECharts 기본이다.
// counts(기본: format 이 없으면 true)면 값 축이 한 곡 단위로 나뉜다(0 · 1 · 2, 0.5곡 눈금 없음). 큰 수는 그대로.
// 배율 축(취향)은 0.3배처럼 나뉘어야 하니 false 다. 횟수에 format 을 주는 호출은 counts: true 를 넘긴다.
export function horizontalBarOption(
	{ labels, values },
	title,
	subtitle,
	notes = null,
	nameWidth = 160,
	{ format = null, axisFormat = null, counts = !format, theme = null } = {}
) {
	const p = resolvePalette(theme);
	// ECharts category 축은 아래에서 위로 그려지므로 역순으로 넣어 1위가 맨 위로.
	const cats = [...labels].reverse();
	const vals = [...values].reverse();
	const tipNotes = notes ? [...notes].reverse() : [];
	const formatter =
		notes || format
			? { formatter: format ? barTooltip(tipNotes, p, format) : barTooltip(tipNotes, p) }
			: {};
	const axisFormatter = axisFormat ? { formatter: axisFormat } : {};
	// 부제가 '\n' 으로 여러 줄이면(취향) 둘째 줄부터 한 줄마다 막대를 12px(부제의 줄 높이) 아래로 내린다.
	const top = subtitle ? 70 + 12 * (subtitle.split('\n').length - 1) : 56;
	return {
		title: titleBlock(title, subtitle, p),
		textStyle: p.baseTextStyle,
		grid: { left: 8, right: 48, top, bottom: 16, containLabel: true },
		tooltip: { trigger: 'axis', axisPointer: p.bandPointer, ...p.tooltipBox, ...formatter },
		xAxis: {
			type: 'value',
			...(counts ? { minInterval: 1 } : {}),
			axisLabel: { fontFamily: FONT, color: p.subtext, ...axisFormatter },
			splitLine: p.splitLine
		},
		yAxis: {
			type: 'category',
			data: cats,
			triggerEvent: true, // 이름을 눌러도 그 막대를 누른 것으로(drill-down)
			axisLine: p.axisLine,
			axisLabel: {
				fontFamily: FONT,
				color: p.text,
				fontSize: 12,
				width: nameWidth,
				overflow: 'truncate'
			}
		},
		series: [
			{
				type: 'bar',
				data: vals,
				barMaxWidth: BAR_MAX,
				itemStyle: {
					color: p.accent,
					borderColor: p.outline,
					borderWidth: 1,
					borderRadius: [0, 4, 4, 0]
				},
				emphasis: NO_EMPHASIS,
				// 막대 끝의 수도 표·축처럼 천 단위 쉼표(1,268), format 이 있으면 그것(1.7배).
				// markBar 의 { value, itemStyle } 도 p.value 는 수다.
				label: {
					show: true,
					position: 'right',
					fontFamily: FONT,
					color: p.subtext,
					formatter: (item) => (format ?? formatCount)(item.value)
				}
			}
		]
	};
}

// 막대 하나(dataIndex)를 subtext 색으로 칠한 사본: 통계에서 drill-down 패널이 보이는 대상의 막대. 범위 밖이면 그대로.
// 항목의 itemStyle 은 계열의 것에 덧씌워지므로 윤곽선·모서리·값 표시는 다른 막대와 같다.
export function markBar(option, dataIndex, theme = null) {
	const series = option?.series?.[0];
	if (!Array.isArray(series?.data) || !Number.isInteger(dataIndex)) return option;
	if (dataIndex < 0 || dataIndex >= series.data.length) return option;
	const p = resolvePalette(theme);
	const data = [...series.data];
	// 이미 항목이면(진행 중인 막대의 점선 윤곽) 그 위에 색만 덧씌운다.
	const item = data[dataIndex];
	data[dataIndex] =
		item !== null && typeof item === 'object'
			? { ...item, itemStyle: { ...item.itemStyle, color: p.subtext } }
			: { value: item, itemStyle: { color: p.subtext } };
	return { ...option, series: [{ ...series, data }, ...option.series.slice(1)] };
}

// 값 있는 점이 하나뿐인 계열(학기 첫 주·첫 달)은 선도 면도 없이 작은 점만 남는다. 그때만 값을 점 옆에
// 툴팁과 같은 글로 쓰고 점을 키운다. 점은 그리드 가운데라 옆(right/left)은 잘리지 않는다(위는 값이 축의
// 끝 눈금이면 부제에 닿는다). 둘 이상이면 {} 라 차트는 그대로다.
function lonePoint(values, position, format, p) {
	if ((values ?? []).filter((v) => Number.isFinite(v)).length !== 1) return {};
	return {
		symbolSize: 11,
		label: {
			show: true,
			position,
			formatter: (item) => format(item.value),
			fontFamily: FONT,
			color: p.text
		}
	};
}

// 오늘이 든 마지막 버킷(statBucket.js 의 timelineView 가 ' (진행 중)' 을 붙인 이름)의 자리, 없으면 -1.
// 아직 덜 센 값이라 끝난 버킷과 달리 그린다(빈 점·점선). 진행 중인 버킷은 늘 마지막이다.
/** @param {unknown[]} labels @param {unknown[]} values */
function runningIndex(labels, values) {
	const i = (labels?.length ?? 0) - 1;
	return i >= 0 && / \(진행 중\)$/.test(String(labels[i])) && Number.isFinite(values?.[i]) ? i : -1;
}

export function timelineOption(
	{ labels, values },
	title,
	subtitle,
	{ tipNames = null, theme = null } = {}
) {
	const p = resolvePalette(theme);
	const running = runningIndex(labels, values);
	const lineStyle = { color: p.text, width: 2 };
	const area = { areaStyle: { color: p.accent, opacity: 1 } };
	const line = {
		type: 'line',
		data: values,
		smooth: true,
		symbol: 'circle',
		symbolSize: 6,
		lineStyle,
		itemStyle: { color: p.accent, borderColor: p.outline, borderWidth: 1 },
		emphasis: NO_EMPHASIS,
		...lonePoint(values, 'right', countTip, p)
	};
	// triggerEvent: 점 사이의 선·면도 이벤트를 내어(dataIndex 없음) EChart 의 opens 가 손가락 대신 화살표를 보인다.
	let series = [{ ...line, ...area, triggerEvent: true }];
	if (running >= 0) {
		const points = values.map((v, i) =>
			i === running ? { value: v, itemStyle: p.runningPoint } : v
		);
		if (running === 0) {
			// 첫 버킷부터 진행 중(학기 첫 주): 선도 면도 없으니 빈 점만, 값 이름표(lonePoint)는 그대로.
			series = [{ ...line, ...area, data: points }];
		} else {
			const only = (keep) => values.map((v, i) => (keep(i) ? v : null));
			const overlay = {
				symbol: 'none',
				silent: true,
				tooltip: { show: false },
				emphasis: NO_EMPHASIS
			};
			series = [
				// 감춘 선은 굵기도 0: 보이지 않는 선 위에 손가락 커서가 뜨지 않게(가리킬 수 없다).
				{ ...line, data: points, lineStyle: { ...lineStyle, width: 0, opacity: 0 }, z: 3 },
				{ ...line, ...area, ...overlay, data: only((i) => i !== running) },
				{
					...overlay,
					type: 'line',
					data: only((i) => i === running || i === running - 1),
					lineStyle: { ...lineStyle, type: 'dashed' }
				}
			];
		}
	}
	return {
		title: titleBlock(title, subtitle, p),
		textStyle: p.baseTextStyle,
		grid: { left: 8, right: 24, top: subtitle ? 70 : 56, bottom: 24, containLabel: true },
		tooltip: {
			trigger: 'axis',
			axisPointer: p.linePointer,
			...p.tooltipBox,
			...timeTooltip(countTip, tipNames, p, false, running)
		},
		xAxis: {
			type: 'category',
			data: labels,
			boundaryGap: false,
			triggerEvent: true, // 날짜를 눌러도 그 점·막대를 누른 것으로(그 기간의 선곡 기록)
			axisLine: p.axisLine,
			axisLabel: {
				fontFamily: FONT,
				color: p.text,
				...EDGE_LABELS_INSIDE,
				...LAST_NAME_SHOWN,
				...FIRST_NAME_SHOWN,
				formatter: twoLineName
			}
		},
		yAxis: {
			type: 'value',
			minInterval: 1, // 한 곡 단위 눈금(0 · 1 · 2), countBarOption 처럼
			axisLabel: { fontFamily: FONT, color: p.subtext },
			splitLine: p.splitLine
		},
		series
	};
}

// 세로 막대 (주/월별 선곡 수 등 시계열 카운트). tipNames: 툴팁의 이름(timeTooltip).
// 마지막 버킷이 진행 중이면 그 막대만 흰 안쪽에 점선 윤곽이다(timelineOption 처럼, 덜 센 값이라).
// clickable 이 거짓이면(통계의 요일별·타임별 선곡: 열리는 것이 없다) 막대와 축 이름에 손가락 커서를 쓰지 않는다.
export function countBarOption(
	{ labels, values },
	title,
	subtitle,
	{ tipNames = null, clickable = true, theme = null } = {}
) {
	const p = resolvePalette(theme);
	const running = runningIndex(labels, values);
	const data =
		running < 0
			? values
			: values.map((v, i) => (i === running ? { value: v, itemStyle: p.runningBar } : v));
	return {
		title: titleBlock(title, subtitle, p),
		textStyle: p.baseTextStyle,
		// 축 이름은 막대 밑 가운데에 놓인다. containLabel 은 견본 이름으로 크기를 어림해, 막대가 가는 긴 주별
		// 차트에서 첫 이름('2024-03-04')과 늘 그리는 마지막 이름이 캔버스 밖으로 잘렸다. outerBounds 는 그려진
		// 이름을 모두 재서 그만큼만 그리드를 줄인다.
		grid: {
			left: 8,
			right: 16,
			top: subtitle ? 70 : 56,
			bottom: 24,
			outerBoundsMode: 'same',
			outerBoundsContain: 'axisLabel'
		},
		tooltip: {
			trigger: 'axis',
			axisPointer: p.bandPointer,
			...p.tooltipBox,
			...timeTooltip(countTip, tipNames, p, false, running)
		},
		xAxis: {
			type: 'category',
			data: labels,
			triggerEvent: clickable, // 날짜를 눌러도 그 점·막대를 누른 것으로(그 기간의 선곡 기록)
			axisLine: p.axisLine,
			axisLabel: {
				fontFamily: FONT,
				color: p.text,
				hideOverlap: true,
				...LAST_NAME_SHOWN,
				formatter: twoLineName
			}
		},
		yAxis: {
			type: 'value',
			minInterval: 1,
			axisLabel: { fontFamily: FONT, color: p.subtext },
			splitLine: p.splitLine
		},
		series: [
			{
				type: 'bar',
				data,
				barMaxWidth: COLUMN_MAX,
				...(clickable ? {} : { cursor: 'default' }),
				itemStyle: {
					color: p.accent,
					borderColor: p.outline,
					borderWidth: 1,
					borderRadius: [4, 4, 0, 0]
				},
				emphasis: NO_EMPHASIS
			}
		]
	};
}

// 다양성 추이 라인 (0~1 고른정도 여러 계열, 축과 툴팁은 칸처럼 % 로). tipNames: 툴팁의 이름(timeTooltip).
// 마지막 버킷이 진행 중이면(timelineOption 처럼) 계열마다 그 점은 빈 점, 앞 점에서 그 점까지는 점선이다
// (장르는 이미 파선, 시대는 실선이라 점선은 둘과 다르다). 덜 센 버킷은 곡이 적어 고른정도가 낮게 나와,
// 실선이면 다양성이 줄어든 것으로 읽힌다. 계열마다 셋으로 나눈다(timelineOption 과 같은 까닭):
//  계열 자신: 모든 값과 점(툴팁·클릭·범례가 읽는다), 선은 감춘다(opacity 0).
//  덮개 1: 끝난 버킷의 선(계열의 실선·파선), 진행 중인 자리는 null.
//  덮개 2: 점선, 그 앞의 값 있는 점과 진행 중인 점만.
// 덮개는 계열과 같은 이름이라 범례 한 칸이 셋을 함께 숨기고, 툴팁에서 빠지며 눌리지 않는다. 범례는 이름마다
// 첫 계열(계열 자신)의 모양을 쓰니, 감춘 선을 범례에서는 보이게 한다(legend.lineStyle.opacity).
// 진행 중인 버킷이 없으면 지금 그대로다.
export function diversityLineOption(
	labels,
	series,
	title,
	subtitle,
	{ tipNames = null, theme = null } = {}
) {
	const p = resolvePalette(theme);
	const evenness = (v) => formatEvenness(Number.isFinite(v) ? v : null);
	// 계열의 모양 자리: s.slot 이 있으면 그것, 없으면 순서. 시대 하나만 보면 장르만 남아도 장르의 모양을 지킨다.
	const slot = (s, i) => (Number.isInteger(s.slot) ? s.slot : i);
	// 파스텔 선은 흰 배경에서 1.3~1.5:1 로 보이지 않으므로, 선은 진한 스와치(실선·점선)로 긋고
	// 파스텔은 점과 범례에 둔다(점마다 윤곽선).
	const lines = series.map((s, i) => ({
		name: s.name,
		type: 'line',
		triggerEvent: 'line', // 점 사이의 선도 이벤트를 내어 EChart 의 opens 가 화살표를 보인다(timelineOption 처럼)
		data: s.values,
		smooth: true,
		symbol: 'circle',
		symbolSize: 9,
		connectNulls: true,
		lineStyle: p.lineStyles[slot(s, i) % p.lineStyles.length],
		itemStyle: {
			color: p.categorical[slot(s, i) % p.categorical.length],
			borderColor: p.outline,
			borderWidth: 1
		},
		emphasis: NO_EMPHASIS,
		// 두 계열의 값이 같아도(둘 다 0%) 겹치지 않게 시대는 오른쪽, 장르는 왼쪽에 쓴다.
		...lonePoint(s.values, slot(s, i) % 2 ? 'left' : 'right', evenness, p)
	}));
	const overlays = [];
	let tipRunning = -1;
	series.forEach((s, i) => {
		const running = runningIndex(labels, s.values);
		if (running < 0) return;
		tipRunning = running;
		const line = lines[i];
		const values = s.values;
		const data = values.map((v, j) =>
			j === running ? { value: v, itemStyle: p.runningPoint } : v
		);
		// 그 앞의 값 있는 점(빈 버킷은 connectNulls 로 건너뛴다). 없으면(첫 버킷부터 진행 중) 빈 점만.
		let before = running - 1;
		while (before >= 0 && !Number.isFinite(values[before])) before--;
		if (before < 0) {
			lines[i] = { ...line, data };
			return;
		}
		lines[i] = { ...line, data, lineStyle: { ...line.lineStyle, opacity: 0 }, z: 3 };
		const overlay = {
			name: s.name,
			type: 'line',
			smooth: true,
			symbol: 'none',
			connectNulls: true,
			silent: true,
			tooltip: { show: false },
			emphasis: NO_EMPHASIS
		};
		overlays.push(
			{
				...overlay,
				data: values.map((v, j) => (j === running ? null : v)),
				lineStyle: line.lineStyle
			},
			{
				...overlay,
				data: values.map((v, j) => (j === running || j === before ? v : null)),
				lineStyle: { ...line.lineStyle, type: 'dotted' }
			}
		);
	});
	// 부제가 '\n' 으로 두 줄이면(보기 · 척도) 둘째 줄부터 한 줄마다 범례와 그래프를 12px 내린다(horizontalBarOption 과 같다).
	const extra = subtitle ? 12 * (subtitle.split('\n').length - 1) : 0;
	return {
		title: titleBlock(title, subtitle, p),
		textStyle: p.baseTextStyle,
		color: p.categorical,
		// 범례는 부제(위에서 약 45~62px) 밑에 둔다. 48 이면 부제 위에 겹친다.
		grid: { left: 8, right: 16, top: subtitle ? 104 + extra : 72, bottom: 24, containLabel: true },
		tooltip: {
			trigger: 'axis',
			axisPointer: p.linePointer,
			...p.tooltipBox,
			...timeTooltip(evenness, tipNames, p, true, tipRunning)
		},
		legend: {
			top: subtitle ? 66 + extra : 34,
			inactiveColor: p.grid,
			inactiveBorderColor: p.grid,
			itemStyle: { borderColor: p.outline, borderWidth: 1 },
			...(overlays.length ? { lineStyle: { opacity: 1 } } : {}),
			textStyle: { fontFamily: FONT, color: p.text }
		},
		xAxis: {
			type: 'category',
			data: labels,
			boundaryGap: false,
			triggerEvent: true, // 날짜를 눌러도 그 점·막대를 누른 것으로(그 기간의 선곡 기록)
			axisLine: p.axisLine,
			axisLabel: {
				fontFamily: FONT,
				color: p.text,
				hideOverlap: true,
				...EDGE_LABELS_INSIDE,
				...LAST_NAME_SHOWN,
				...FIRST_NAME_SHOWN,
				formatter: twoLineName
			}
		},
		yAxis: {
			type: 'value',
			min: 0,
			max: 1,
			axisLabel: { fontFamily: FONT, color: p.subtext, formatter: formatEvenness },
			splitLine: p.splitLine
		},
		series: [...lines, ...overlays]
	};
}

// 시대 분포 도넛 (eras) — 장르 분포도 같은 형태라 공용으로 쓴다.
// clickable: 조각이 무언가를 연다(통계의 시대 도넛 → 그 시대의 선곡 기록).
export function eraPieOption(
	{ labels, values },
	title,
	subtitle,
	{ clickable = false, theme = null } = {}
) {
	const p = resolvePalette(theme);
	const data = labels.map((name, i) => ({ name, value: values[i] }));
	return {
		title: titleBlock(title, subtitle, p),
		textStyle: p.baseTextStyle,
		color: p.categorical,
		tooltip: {
			trigger: 'item',
			formatter: (item) =>
				`${escapeHtml(item.name)}: ${formatCount(item.value)}곡 (${formatShare(item.percent)})`,
			...p.tooltipBox
		},
		legend: {
			bottom: 0,
			inactiveColor: p.grid,
			inactiveBorderColor: p.grid,
			itemStyle: { borderColor: p.outline, borderWidth: 1 },
			textStyle: { fontFamily: FONT, color: p.text }
		},
		series: [
			{
				type: 'pie',
				// 340px 카드에서 부제(~60px)와 범례(~320px) 사이에 조각 이름표(인출선 15px + 두 줄
				// 글자)까지 들어가는 크기. 68% 일 때 아래쪽 조각의 이름표가 범례에 겹쳤다.
				radius: ['36%', '58%'],
				center: ['50%', '56%'],
				avoidLabelOverlap: true,
				// 비율은 '표로 보기'·학기 결산과 같이 소수 한 자리(statTable.js).
				percentPrecision: SHARE_PRECISION,
				itemStyle: { borderColor: p.outline, borderWidth: 1 },
				emphasis: NO_EMPHASIS,
				// 조각을 눌러도 열리는 것이 없으면(장르, 작곡가 페이지, 학기 결산) 손가락 커서를 쓰지 않는다
				// (조각·이름표). clickable 이면(통계의 시대 → ?era= 선곡 기록) 둘 다 빼서, 조각과 이름표 모두
				// 손가락 커서로 누를 수 있다.
				...(clickable ? {} : { cursor: 'default' }),
				label: {
					...(clickable ? {} : { silent: true }),
					fontFamily: FONT,
					color: p.text,
					formatter: (item) => `${item.name}\n${formatShare(item.percent)}`
				},
				labelLine: { lineStyle: { color: p.subtext } },
				data
			}
		]
	};
}
