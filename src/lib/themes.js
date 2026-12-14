// Single source of truth for SoriBoard's colorschemes (CSS tokens, ECharts palettes,
// icon colors via CSS variables, and theme metadata).
//
// To switch the default theme across the whole app, change DEFAULT_THEME_ID below.
// To add or edit a theme, edit ONLY this file — hooks.server.js injects the generated CSS
// into <head> on SSR, chartOptions.js reads chart palettes from here, and Icon.svelte tints
// all monochrome icons via CSS variables.
//
// Pure JS module with zero SvelteKit imports so Node unit tests can import it directly.

export const THEME_STORAGE_KEY = 'soriboard-theme';
export const DEFAULT_THEME_ID = 'coty-2026';

/**
 * @typedef {{ name: string, code: string, hex: string }} ThemeSwatch
 * @typedef {{
 *   id: string,
 *   name: string,
 *   year: number,
 *   subtitle: string,
 *   description: string,
 *   swatches: ThemeSwatch[],
 *   tokens: Record<string, string>,
 *   categorical: string[]
 * }} ThemeDefinition
 */

/** @type {ThemeDefinition[]} */
export const THEMES = [
	{
		id: 'coty-2026',
		name: 'Powdered Pastels',
		year: 2026,
		subtitle: 'Pantone 2026 · Cloud Dancer',
		description: '기존 SoriBoard 2026 파스텔 팔레트 (Stretch Limo 잉크 · Micron 테두리)',
		swatches: [
			{ name: 'Cloud Dancer', code: '11-4201 TCX', hex: '#f0eee9' },
			{ name: 'Orchid Tint', code: '13-3802 TCX', hex: '#dbd2db' },
			{ name: 'Ice Melt', code: '13-4306 TCX', hex: '#d3e4f1' },
			{ name: 'Lemon Icing', code: '11-0515 TCX', hex: '#f6ebc8' },
			{ name: 'Almost Aqua', code: '13-6006 TCX', hex: '#cad3c1' },
			{ name: 'Raindrops on Roses', code: '11-1400 TCX', hex: '#ecd8dc' },
			{ name: 'Peach Dust', code: '12-1107 TCX', hex: '#f0d8cc' },
			{ name: 'Nimbus Cloud', code: '13-4108 TCX', hex: '#d5d5d8' },
			{ name: 'Micron', code: '20-0007 TPM', hex: '#656667' },
			{ name: 'Stretch Limo', code: '19-4005 TCX', hex: '#2b2c30' },
			{ name: 'Scarlet Smile', code: '19-1558 TCX', hex: '#9f2436' }
		],
		tokens: {
			'--action-bg': '#dbd2db', // Orchid Tint 13-3802 TCX
			'--action-fg': '#2b2c30', // Stretch Limo 19-4005 TCX
			'--action-hover-bg': '#2b2c30', // Stretch Limo 19-4005 TCX
			'--action-hover-fg': '#f0eee9', // Cloud Dancer 11-4201 TCX
			'--danger-bg': '#ecd8dc', // Raindrops on Roses 11-1400 TCX
			'--danger-fg': '#9f2436', // Scarlet Smile 19-1558 TCX
			'--rest-bg': '#d3e4f1', // Ice Melt 13-4306 TCX
			'--rest-fg': '#2b2c30', // Stretch Limo 19-4005 TCX
			'--insta-bg': '#f6ebc8', // Lemon Icing 11-0515 TCX
			'--insta-fg': '#2b2c30', // Stretch Limo 19-4005 TCX
			'--neutral-bg': '#d5d5d8', // Nimbus Cloud 13-4108 TCX
			'--neutral-fg': '#2b2c30', // Stretch Limo 19-4005 TCX
			'--tool-bg': '#cad3c1', // Almost Aqua 13-6006 TCX
			'--tool-fg': '#2b2c30', // Stretch Limo 19-4005 TCX
			'--control-border': '#656667', // Micron 20-0007 TPM
			'--checked-bg': '#656667', // Micron 20-0007 TPM
			'--checked-fg': '#f0eee9', // Cloud Dancer 11-4201 TCX
			'--button-shadow': '#656667', // Micron 20-0007 TPM — solid button shadow, zero blur
			'--primary-primary-50': '#f0eee9', // Cloud Dancer 11-4201 TCX
			'--primary-primary-100': '#f0eee9', // Cloud Dancer 11-4201 TCX
			'--primary-primary-200': '#f6ebc8', // Lemon Icing 11-0515 TCX
			'--primary-primary-300': '#f0eee9', // Cloud Dancer 11-4201 TCX
			'--primary-primary-400': '#d5d5d8', // Nimbus Cloud 13-4108 TCX
			'--primary-primary-500': '#d5d5d8', // Nimbus Cloud 13-4108 TCX
			'--primary-primary-600': '#dbd2db', // Orchid Tint 13-3802 TCX
			'--primary-primary-700': '#2b2c30', // Stretch Limo 19-4005 TCX
			'--primary-primary-800': '#2b2c30', // Stretch Limo 19-4005 TCX
			'--primary-primary-900': '#2b2c30', // Stretch Limo 19-4005 TCX
			'--primary-primary-950': '#2b2c30', // Stretch Limo 19-4005 TCX
			'--secondary-secondary-50': '#ffffff', // white page
			'--secondary-secondary-100': '#f0eee9', // Cloud Dancer 11-4201 TCX
			'--secondary-secondary-200': '#d3e4f1', // Ice Melt 13-4306 TCX
			'--secondary-secondary-300': '#d3e4f1', // Ice Melt 13-4306 TCX
			'--secondary-secondary-400': '#d3e4f1', // Ice Melt 13-4306 TCX
			'--secondary-secondary-500': '#2b2c30', // Stretch Limo 19-4005 TCX
			'--secondary-secondary-600': '#2b2c30', // Stretch Limo 19-4005 TCX
			'--secondary-secondary-700': '#2b2c30', // Stretch Limo 19-4005 TCX
			'--secondary-secondary-800': '#2b2c30', // Stretch Limo 19-4005 TCX
			'--secondary-secondary-900': '#2b2c30', // Stretch Limo 19-4005 TCX
			'--secondary-secondary-950': '#2b2c30', // Stretch Limo 19-4005 TCX
			'--gray-gray-50': '#f0eee9', // Cloud Dancer 11-4201 TCX
			'--gray-gray-100': '#d5d5d8', // Nimbus Cloud 13-4108 TCX
			'--gray-gray-200': '#d5d5d8', // Nimbus Cloud 13-4108 TCX
			'--gray-gray-300': '#d5d5d8', // Nimbus Cloud 13-4108 TCX
			'--gray-gray-400': '#d5d5d8', // Nimbus Cloud 13-4108 TCX
			'--gray-gray-500': '#656667', // Micron 20-0007 TPM
			'--gray-gray-600': '#656667', // Micron 20-0007 TPM
			'--gray-gray-700': '#656667', // Micron 20-0007 TPM
			'--gray-gray-800': '#2b2c30', // Stretch Limo 19-4005 TCX
			'--gray-gray-900': '#2b2c30', // Stretch Limo 19-4005 TCX
			'--gray-gray-950': '#2b2c30', // Stretch Limo 19-4005 TCX
			'--red-red-500': '#f0d8cc', // Peach Dust 12-1107 TCX
			'--red-red-700': '#9f2436', // Scarlet Smile 19-1558 TCX
			'--blue-blue-600': '#d3e4f1' // Ice Melt 13-4306 TCX
		},
		categorical: [
			'#DBD2DB', // Orchid Tint 13-3802 TCX
			'#D3E4F1', // Ice Melt 13-4306 TCX
			'#F0D8CC', // Peach Dust 12-1107 TCX
			'#CAD3C1', // Almost Aqua 13-6006 TCX
			'#F6EBC8', // Lemon Icing 11-0515 TCX
			'#ECD8DC', // Raindrops on Roses 11-1400 TCX
			'#D5D5D8', // Nimbus Cloud 13-4108 TCX
			'#F0EEE9' // Cloud Dancer 11-4201 TCX
		]
	},
	{
		id: 'coty-2027-space',
		name: 'A Place in Space',
		year: 2027,
		subtitle: 'Pantone 2027 · Aqua Splash (추천 1위)',
		description:
			'차분한 심야 콘서트홀 톤 (Galaxy Blue 잉크 · Moonscape 중립축 · Virtual Pink 경고)',
		swatches: [
			{ name: 'Aqua Splash', code: '14-4812 TCX', hex: '#85ced1' },
			{ name: 'Cosmic Sky', code: '15-3909 TCX', hex: '#aaaac4' },
			{ name: 'Moonlite Mauve', code: '16-2614 TCX', hex: '#d28fb0' },
			{ name: 'Troposphere', code: '17-3926 TCX', hex: '#76849b' },
			{ name: 'Moonscape', code: '17-1708 TCX', hex: '#725f69' },
			{ name: 'Striking Purple', code: '18-3025 TCX', hex: '#944e87' },
			{ name: 'Virtual Pink', code: '18-1856 TCX', hex: '#c6174e' },
			{ name: 'Galaxy Blue', code: '19-4055 TCX', hex: '#2a4b7c' }
		],
		tokens: {
			'--action-bg': '#85ced1', // Aqua Splash 14-4812 TCX (4.90:1 with Galaxy Blue)
			'--action-fg': '#2a4b7c', // Galaxy Blue 19-4055 TCX
			'--action-hover-bg': '#2a4b7c', // Galaxy Blue 19-4055 TCX
			'--action-hover-fg': '#ffffff',
			'--danger-bg': '#f7dfe6', // soft Virtual Pink tint (4.58:1 with Virtual Pink)
			'--danger-fg': '#c6174e', // Virtual Pink 18-1856 TCX
			'--rest-bg': '#d9e1eb', // soft Troposphere tint
			'--rest-fg': '#2a4b7c', // Galaxy Blue 19-4055 TCX
			'--insta-bg': '#f2dde7', // soft Moonlite Mauve tint
			'--insta-fg': '#2a4b7c', // Galaxy Blue 19-4055 TCX
			'--neutral-bg': '#e2dce0', // soft Moonscape tint
			'--neutral-fg': '#2a4b7c', // Galaxy Blue 19-4055 TCX
			'--tool-bg': '#d3d3e4', // soft Cosmic Sky tint (5.85:1 with Galaxy Blue)
			'--tool-fg': '#2a4b7c', // Galaxy Blue 19-4055 TCX
			'--control-border': '#725f69', // Moonscape 17-1708 TCX
			'--checked-bg': '#725f69', // Moonscape 17-1708 TCX
			'--checked-fg': '#ffffff',
			'--button-shadow': '#725f69', // Moonscape 17-1708 TCX
			'--primary-primary-50': '#ececf2', // soft Cosmic Sky surface
			'--primary-primary-100': '#ececf2',
			'--primary-primary-200': '#f2dde7', // soft Moonlite Mauve highlight (<mark>)
			'--primary-primary-300': '#ececf2',
			'--primary-primary-400': '#aaaac4', // Cosmic Sky 15-3909 TCX
			'--primary-primary-500': '#aaaac4',
			'--primary-primary-600': '#85ced1', // Aqua Splash 14-4812 TCX
			'--primary-primary-700': '#2a4b7c', // Galaxy Blue 19-4055 TCX
			'--primary-primary-800': '#2a4b7c',
			'--primary-primary-900': '#2a4b7c',
			'--primary-primary-950': '#2a4b7c',
			'--secondary-secondary-50': '#ffffff',
			'--secondary-secondary-100': '#ececf2', // soft Cosmic Sky panel (5.02:1 with Moonscape)
			'--secondary-secondary-200': '#ddf1f2', // soft Aqua Splash input/card (5.04:1 with Moonscape)
			'--secondary-secondary-300': '#ddf1f2',
			'--secondary-secondary-400': '#85ced1',
			'--secondary-secondary-500': '#2a4b7c',
			'--secondary-secondary-600': '#2a4b7c',
			'--secondary-secondary-700': '#2a4b7c',
			'--secondary-secondary-800': '#2a4b7c',
			'--secondary-secondary-900': '#2a4b7c',
			'--secondary-secondary-950': '#2a4b7c',
			'--gray-gray-50': '#ececf2',
			'--gray-gray-100': '#d9d9e4',
			'--gray-gray-200': '#d9d9e4',
			'--gray-gray-300': '#aaaac4', // Cosmic Sky 15-3909 TCX
			'--gray-gray-400': '#aaaac4',
			'--gray-gray-500': '#725f69', // Moonscape 17-1708 TCX
			'--gray-gray-600': '#725f69',
			'--gray-gray-700': '#725f69',
			'--gray-gray-800': '#2a4b7c', // Galaxy Blue 19-4055 TCX
			'--gray-gray-900': '#2a4b7c',
			'--gray-gray-950': '#2a4b7c',
			'--red-red-500': '#d28fb0', // Moonlite Mauve 16-2614 TCX
			'--red-red-700': '#c6174e', // Virtual Pink 18-1856 TCX
			'--blue-blue-600': '#85ced1' // Aqua Splash 14-4812 TCX
		},
		categorical: [
			'#85CED1', // Aqua Splash 14-4812 TCX
			'#D28FB0', // Moonlite Mauve 16-2614 TCX
			'#AAAAC4', // Cosmic Sky 15-3909 TCX
			'#944E87', // Striking Purple 18-3025 TCX
			'#76849B', // Troposphere 17-3926 TCX
			'#C6174E', // Virtual Pink 18-1856 TCX
			'#725F69', // Moonscape 17-1708 TCX
			'#2A4B7C' // Galaxy Blue 19-4055 TCX
		]
	},
	{
		id: 'coty-2027-birds',
		name: 'Birds of a Feather',
		year: 2027,
		subtitle: 'Pantone 2027 · Aqua Splash (추천 2위)',
		description: '공작 깃털 청록·황동 톤 (Diode Blue 잉크 · Feather Gray 중립 · Gold Flake 포인트)',
		swatches: [
			{ name: 'Aqua Splash', code: '14-4812 TCX', hex: '#85ced1' },
			{ name: 'Feather Gray', code: '15-1305 TCX', hex: '#b8ad9e' },
			{ name: 'Gold Flake', code: '16-0748 TCX', hex: '#bc9312' },
			{ name: 'Willow', code: '16-0632 TCX', hex: '#9b8b50' },
			{ name: 'Celtic Glow', code: '20-0181 TPM', hex: '#00845a' },
			{ name: 'Amphibious', code: '20-0178 TPM', hex: '#40806c' },
			{ name: 'Polished Turquoise', code: '20-0148 TPM', hex: '#0069b1' },
			{ name: 'Diode Blue', code: '20-0147 TPM', hex: '#0045b0' }
		],
		tokens: {
			'--action-bg': '#85ced1', // Aqua Splash 14-4812 TCX (4.74:1 with Diode Blue)
			'--action-fg': '#0045b0', // Diode Blue 20-0147 TPM
			'--action-hover-bg': '#0045b0',
			'--action-hover-fg': '#ffffff',
			'--danger-bg': '#f5ebd0', // soft Gold Flake tint
			'--danger-fg': '#9f2436', // semantic crimson fallback (Birds has no red swatch)
			'--rest-bg': '#e2f3f4', // soft Aqua Splash tint
			'--rest-fg': '#0045b0',
			'--insta-bg': '#f5ebd0', // soft Gold Flake tint
			'--insta-fg': '#0045b0',
			'--neutral-bg': '#e3ded7', // soft Feather Gray tint
			'--neutral-fg': '#0045b0',
			'--tool-bg': '#d5e6df', // soft Amphibious tint
			'--tool-fg': '#0045b0',
			'--control-border': '#40806c', // Amphibious 20-0178 TPM
			'--checked-bg': '#40806c',
			'--checked-fg': '#ffffff',
			'--button-shadow': '#40806c',
			'--primary-primary-50': '#f3f1ee', // soft Feather Gray surface
			'--primary-primary-100': '#f3f1ee',
			'--primary-primary-200': '#f5ebd0', // soft Gold Flake highlight (<mark>)
			'--primary-primary-300': '#f3f1ee',
			'--primary-primary-400': '#b8ad9e', // Feather Gray 15-1305 TCX
			'--primary-primary-500': '#b8ad9e',
			'--primary-primary-600': '#85ced1', // Aqua Splash 14-4812 TCX
			'--primary-primary-700': '#0045b0', // Diode Blue 20-0147 TPM
			'--primary-primary-800': '#0045b0',
			'--primary-primary-900': '#0045b0',
			'--primary-primary-950': '#0045b0',
			'--secondary-secondary-50': '#ffffff',
			'--secondary-secondary-100': '#f3f1ee', // soft Feather Gray panel (5.10:1 with Polished Turquoise)
			'--secondary-secondary-200': '#e2f3f4', // soft Aqua input/card (5.02:1 with Polished Turquoise)
			'--secondary-secondary-300': '#e2f3f4',
			'--secondary-secondary-400': '#85ced1',
			'--secondary-secondary-500': '#0045b0',
			'--secondary-secondary-600': '#0045b0',
			'--secondary-secondary-700': '#0045b0',
			'--secondary-secondary-800': '#0045b0',
			'--secondary-secondary-900': '#0045b0',
			'--secondary-secondary-950': '#0045b0',
			'--gray-gray-50': '#f3f1ee',
			'--gray-gray-100': '#e3ded7',
			'--gray-gray-200': '#e3ded7',
			'--gray-gray-300': '#b8ad9e', // Feather Gray 15-1305 TCX
			'--gray-gray-400': '#b8ad9e',
			'--gray-gray-500': '#0069b1', // Polished Turquoise 20-0148 TPM
			'--gray-gray-600': '#0069b1',
			'--gray-gray-700': '#0069b1',
			'--gray-gray-800': '#0045b0', // Diode Blue 20-0147 TPM
			'--gray-gray-900': '#0045b0',
			'--gray-gray-950': '#0045b0',
			'--red-red-500': '#bc9312', // Gold Flake 16-0748 TCX
			'--red-red-700': '#9f2436',
			'--blue-blue-600': '#85ced1'
		},
		categorical: [
			'#85CED1', // Aqua Splash 14-4812 TCX
			'#BC9312', // Gold Flake 16-0748 TCX
			'#00845A', // Celtic Glow 20-0181 TPM
			'#B8AD9E', // Feather Gray 15-1305 TCX
			'#0069B1', // Polished Turquoise 20-0148 TPM
			'#9B8B50', // Willow 16-0632 TCX
			'#40806C', // Amphibious 20-0178 TPM
			'#0045B0' // Diode Blue 20-0147 TPM
		]
	},
	{
		id: 'coty-2027-pool',
		name: 'Pool Party',
		year: 2027,
		subtitle: 'Pantone 2027 · Aqua Splash (추천 3위)',
		description:
			'선명한 여름 원색 팔레트 (Sparkling Grape 잉크 · Baja Blue 보조 · Racing Red 경고)',
		swatches: [
			{ name: 'Aqua Splash', code: '14-4812 TCX', hex: '#85ced1' },
			{ name: 'Summer Sun', code: '12-0650 TCX', hex: '#efe237' },
			{ name: 'Jasmine Green', code: '15-0545 TCX', hex: '#7ec845' },
			{ name: 'Vibrant Orange', code: '16-1364 TCX', hex: '#ff7420' },
			{ name: 'Fruit Dove', code: '17-1926 TCX', hex: '#ce5b78' },
			{ name: 'Baja Blue', code: '18-3946 TCX', hex: '#5f6db0' },
			{ name: 'Racing Red', code: '19-1763 TCX', hex: '#bd162c' },
			{ name: 'Sparkling Grape', code: '19-3336 TCX', hex: '#763374' }
		],
		tokens: {
			'--action-bg': '#85ced1', // Aqua Splash 14-4812 TCX (4.71:1 with Sparkling Grape)
			'--action-fg': '#763374', // Sparkling Grape 19-3336 TCX
			'--action-hover-bg': '#763374',
			'--action-hover-fg': '#ffffff',
			'--danger-bg': '#f8dfe2', // soft Racing Red tint (5.02:1 with Racing Red)
			'--danger-fg': '#bd162c', // Racing Red 19-1763 TCX
			'--rest-bg': '#eff8f8', // soft Aqua Splash tint
			'--rest-fg': '#763374',
			'--insta-bg': '#fbf8d2', // soft Summer Sun tint
			'--insta-fg': '#763374',
			'--neutral-bg': '#dbe0f2', // soft Baja Blue tint
			'--neutral-fg': '#763374',
			'--tool-bg': '#cbe9b5', // soft Jasmine Green tint
			'--tool-fg': '#763374',
			'--control-border': '#5f6db0', // Baja Blue 18-3946 TCX
			'--checked-bg': '#5f6db0',
			'--checked-fg': '#ffffff',
			'--button-shadow': '#5f6db0',
			'--primary-primary-50': '#eff8f8',
			'--primary-primary-100': '#eff8f8',
			'--primary-primary-200': '#f6ef9c', // soft Summer Sun highlight (<mark>)
			'--primary-primary-300': '#eff8f8',
			'--primary-primary-400': '#b5bce0', // soft Baja Blue border/grid
			'--primary-primary-500': '#b5bce0',
			'--primary-primary-600': '#85ced1', // Aqua Splash 14-4812 TCX
			'--primary-primary-700': '#763374', // Sparkling Grape 19-3336 TCX
			'--primary-primary-800': '#763374',
			'--primary-primary-900': '#763374',
			'--primary-primary-950': '#763374',
			'--secondary-secondary-50': '#ffffff',
			'--secondary-secondary-100': '#eff8f8', // soft Aqua panel (4.52:1 with Baja Blue)
			'--secondary-secondary-200': '#fbf8d2', // soft Summer Sun input/card (4.52:1 with Baja Blue)
			'--secondary-secondary-300': '#fbf8d2',
			'--secondary-secondary-400': '#85ced1',
			'--secondary-secondary-500': '#763374',
			'--secondary-secondary-600': '#763374',
			'--secondary-secondary-700': '#763374',
			'--secondary-secondary-800': '#763374',
			'--secondary-secondary-900': '#763374',
			'--secondary-secondary-950': '#763374',
			'--gray-gray-50': '#eff8f8',
			'--gray-gray-100': '#dbe0f2',
			'--gray-gray-200': '#dbe0f2',
			'--gray-gray-300': '#b5bce0',
			'--gray-gray-400': '#b5bce0',
			'--gray-gray-500': '#5f6db0', // Baja Blue 18-3946 TCX
			'--gray-gray-600': '#5f6db0',
			'--gray-gray-700': '#5f6db0',
			'--gray-gray-800': '#763374', // Sparkling Grape 19-3336 TCX
			'--gray-gray-900': '#763374',
			'--gray-gray-950': '#763374',
			'--red-red-500': '#ff7420', // Vibrant Orange 16-1364 TCX
			'--red-red-700': '#bd162c', // Racing Red 19-1763 TCX
			'--blue-blue-600': '#85ced1'
		},
		categorical: [
			'#85CED1', // Aqua Splash 14-4812 TCX
			'#FF7420', // Vibrant Orange 16-1364 TCX
			'#7EC845', // Jasmine Green 15-0545 TCX
			'#CE5B78', // Fruit Dove 17-1926 TCX
			'#EFE237', // Summer Sun 12-0650 TCX
			'#5F6DB0', // Baja Blue 18-3946 TCX
			'#BD162C', // Racing Red 19-1763 TCX
			'#763374' // Sparkling Grape 19-3336 TCX
		]
	}
];

/** @type {Record<string, ThemeDefinition>} */
export const THEME_BY_ID = Object.fromEntries(THEMES.map((theme) => [theme.id, theme]));
export const THEME_IDS = THEMES.map((theme) => theme.id);

/** @param {unknown} id */
export function isThemeId(id) {
	return typeof id === 'string' && Object.prototype.hasOwnProperty.call(THEME_BY_ID, id);
}

/** @param {unknown} [id] */
export function getTheme(id) {
	return isThemeId(id) ? THEME_BY_ID[/** @type {string} */ (id)] : THEME_BY_ID[DEFAULT_THEME_ID];
}

/**
 * ECharts canvas palette derived directly from the theme's tokens and categorical swatches.
 * Uppercase hex preserves exact compatibility with existing ECharts options and unit tests.
 * @param {unknown} [id]
 */
export function getChartTheme(id) {
	const theme = getTheme(id);
	const t = theme.tokens;
	const upper = (hex) => hex.toUpperCase();
	const text = upper(t['--gray-gray-950']);
	return {
		id: theme.id,
		accent: upper(t['--action-bg']),
		text,
		subtext: upper(t['--gray-gray-600']),
		grid: upper(t['--gray-gray-300']),
		panel: upper(t['--secondary-secondary-100']),
		outline: text,
		page: upper(t['--secondary-secondary-50']),
		categorical: [...theme.categorical]
	};
}

/**
 * @param {ThemeDefinition} theme
 * @param {string} selector
 */
export function themeCss(theme, selector) {
	const decls = Object.entries(theme.tokens)
		.map(([name, value]) => `${name}:${value};`)
		.join('');
	return `${selector}{${decls}}`;
}

/**
 * Generates CSS rules for all themes so <head> defines :root (default) and every
 * :root[data-theme="<id>"] selector from this single file.
 */
export function buildAllThemesCss() {
	const defaultTheme = getTheme(DEFAULT_THEME_ID);
	const blocks = [themeCss(defaultTheme, `:root,:root[data-theme="${defaultTheme.id}"]`)];
	for (const theme of THEMES) {
		if (theme.id === defaultTheme.id) continue;
		blocks.push(themeCss(theme, `:root[data-theme="${theme.id}"]`));
	}
	return blocks.join('');
}

/**
 * Tiny synchronous <head> boot script to apply any saved theme before first paint (zero FOUC).
 */
export function buildThemeInitScript() {
	const idsJson = JSON.stringify(THEME_IDS);
	const keyJson = JSON.stringify(THEME_STORAGE_KEY);
	const defJson = JSON.stringify(DEFAULT_THEME_ID);
	return `(function(){try{var v=${idsJson};var k=${keyJson};var d=${defJson};var s=localStorage.getItem(k);document.documentElement.dataset.theme=v.indexOf(s)>=0?s:d;}catch(e){document.documentElement.dataset.theme=${defJson};}})();`;
}
