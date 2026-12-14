import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	DEFAULT_THEME_ID,
	THEMES,
	THEME_IDS,
	THEME_STORAGE_KEY,
	buildAllThemesCss,
	buildThemeInitScript,
	getChartTheme,
	getTheme,
	isThemeId,
	themeCss
} from '../../src/lib/themes.js';
import {
	countBarOption,
	diversityLineOption,
	eraPieOption,
	horizontalBarOption,
	markBar,
	timelineOption
} from '../../src/lib/chartOptions.js';

const REQUIRED_TOKENS = [
	'--action-bg',
	'--action-fg',
	'--action-hover-bg',
	'--action-hover-fg',
	'--danger-bg',
	'--danger-fg',
	'--rest-bg',
	'--rest-fg',
	'--insta-bg',
	'--insta-fg',
	'--neutral-bg',
	'--neutral-fg',
	'--tool-bg',
	'--tool-fg',
	'--control-border',
	'--checked-bg',
	'--checked-fg',
	'--button-shadow',
	'--primary-primary-50',
	'--primary-primary-100',
	'--primary-primary-200',
	'--primary-primary-300',
	'--primary-primary-400',
	'--primary-primary-500',
	'--primary-primary-600',
	'--primary-primary-700',
	'--primary-primary-800',
	'--primary-primary-900',
	'--primary-primary-950',
	'--secondary-secondary-50',
	'--secondary-secondary-100',
	'--secondary-secondary-200',
	'--secondary-secondary-300',
	'--secondary-secondary-400',
	'--secondary-secondary-500',
	'--secondary-secondary-600',
	'--secondary-secondary-700',
	'--secondary-secondary-800',
	'--secondary-secondary-900',
	'--secondary-secondary-950',
	'--gray-gray-50',
	'--gray-gray-100',
	'--gray-gray-200',
	'--gray-gray-300',
	'--gray-gray-400',
	'--gray-gray-500',
	'--gray-gray-600',
	'--gray-gray-700',
	'--gray-gray-800',
	'--gray-gray-900',
	'--gray-gray-950',
	'--red-red-500',
	'--red-red-700',
	'--blue-blue-600'
];

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

test('every theme defines all required CSS tokens and 8 valid categorical swatches', () => {
	assert.ok(THEMES.length >= 2);
	assert.ok(isThemeId(DEFAULT_THEME_ID));
	assert.equal(new Set(THEME_IDS).size, THEMES.length);

	for (const theme of THEMES) {
		for (const token of REQUIRED_TOKENS) {
			assert.match(
				theme.tokens[token] ?? '',
				HEX_RE,
				`${theme.id} missing/invalid hex for ${token}`
			);
		}
		assert.equal(theme.categorical.length, 8, `${theme.id} must define 8 categorical colors`);
		for (const hex of theme.categorical) {
			assert.match(hex, HEX_RE, `${theme.id} invalid categorical hex ${hex}`);
		}
		assert.ok(theme.swatches.length >= 8, `${theme.id} should include Pantone swatch metadata`);
	}
});

test('getTheme and isThemeId validate IDs and fall back safely to DEFAULT_THEME_ID', () => {
	assert.equal(isThemeId('coty-2026'), true);
	assert.equal(isThemeId('coty-2027-space'), true);
	assert.equal(isThemeId('unknown'), false);
	assert.equal(isThemeId(null), false);
	assert.equal(getTheme('unknown').id, DEFAULT_THEME_ID);
	assert.equal(getTheme().id, DEFAULT_THEME_ID);
	assert.equal(getTheme('coty-2027-space').id, 'coty-2027-space');
});

test('buildAllThemesCss emits :root default and every [data-theme] selector from one file', () => {
	const css = buildAllThemesCss();
	const def = getTheme(DEFAULT_THEME_ID);
	assert.ok(css.startsWith(`:root,:root[data-theme="${def.id}"]{`));
	for (const theme of THEMES) {
		assert.ok(css.includes(`[data-theme="${theme.id}"]`));
		assert.ok(css.includes(theme.tokens['--action-bg']));
		assert.ok(css.includes(theme.tokens['--gray-gray-950']));
	}
	assert.equal(themeCss(def, ':root').includes(`--action-bg:${def.tokens['--action-bg']};`), true);
});

test('buildThemeInitScript references storage key, default id, and every valid theme id', () => {
	const script = buildThemeInitScript();
	assert.ok(script.includes(THEME_STORAGE_KEY));
	assert.ok(script.includes(DEFAULT_THEME_ID));
	for (const id of THEME_IDS) {
		assert.ok(script.includes(JSON.stringify(id)));
	}
});

test('chartOptions builders recolor every visual channel when passed an alternate theme', () => {
	const space = getChartTheme('coty-2027-space');
	assert.equal(space.accent, '#85CED1');
	assert.equal(space.text, '#2A4B7C');
	assert.equal(space.subtext, '#725F69');

	const bar = horizontalBarOption(
		{ labels: ['바흐', '모차르트'], values: [12, 8] },
		'작곡가',
		'부제',
		null,
		160,
		{
			theme: space
		}
	);
	assert.equal(bar.title.textStyle.color, '#2A4B7C');
	assert.equal(bar.title.subtextStyle.color, '#725F69');
	assert.equal(bar.series[0].itemStyle.color, '#85CED1');
	assert.equal(bar.series[0].itemStyle.borderColor, '#2A4B7C');
	assert.equal(bar.tooltip.backgroundColor, '#ECECF2');
	assert.equal(bar.tooltip.borderColor, '#725F69');

	const marked = markBar(bar, 0, space);
	assert.equal(marked.series[0].data[0].itemStyle.color, '#725F69');

	const line = timelineOption(
		{ labels: ['2026-10-19', '2026-10-26 (진행 중)'], values: [5, 2] },
		'추이',
		'이번 학기',
		{ theme: space }
	);
	assert.equal(line.series[0].itemStyle.color, '#85CED1');
	assert.equal(line.series[1].lineStyle.color, '#2A4B7C');
	assert.equal(line.series[1].areaStyle.color, '#85CED1');

	const counts = countBarOption({ labels: ['월', '화'], values: [3, 4] }, '요일', '', {
		theme: 'coty-2027-space'
	});
	assert.equal(counts.series[0].itemStyle.color, '#85CED1');
	assert.equal(counts.xAxis.axisLabel.color, '#2A4B7C');

	const div = diversityLineOption(
		['2026-10', '2026-11'],
		[
			{ name: '시대 다양성', values: [0.6, 0.7] },
			{ name: '장르 다양성', values: [0.5, 0.5] }
		],
		'다양성',
		'부제',
		{ theme: space }
	);
	assert.deepEqual(div.color, space.categorical);
	assert.equal(div.series[0].lineStyle.color, '#2A4B7C');
	assert.equal(div.series[1].lineStyle.color, '#725F69');
	assert.equal(div.series[0].itemStyle.color, '#85CED1');

	const pie = eraPieOption({ labels: ['바로크', '낭만'], values: [10, 20] }, '시대', '', {
		theme: space
	});
	assert.deepEqual(pie.color, space.categorical);
	assert.equal(pie.series[0].itemStyle.borderColor, '#2A4B7C');
	assert.equal(pie.series[0].labelLine.lineStyle.color, '#725F69');
});
