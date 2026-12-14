import { derived, writable } from 'svelte/store';
import {
	DEFAULT_THEME_ID,
	THEME_STORAGE_KEY,
	getChartTheme,
	getTheme,
	isThemeId
} from './themes.js';

function readInitialThemeId() {
	if (typeof document !== 'undefined') {
		const attr = document.documentElement.dataset.theme;
		if (isThemeId(attr)) return attr;
	}
	if (typeof localStorage !== 'undefined') {
		try {
			const saved = localStorage.getItem(THEME_STORAGE_KEY);
			if (isThemeId(saved)) return saved;
		} catch {
			// ignore storage access failures in private browsing / restricted environments
		}
	}
	return DEFAULT_THEME_ID;
}

const currentThemeId = writable(readInitialThemeId());

function applyDomTheme(id) {
	if (typeof document !== 'undefined') {
		document.documentElement.dataset.theme = id;
	}
}

if (typeof window !== 'undefined') {
	window.addEventListener('storage', (event) => {
		if (event.key !== THEME_STORAGE_KEY) return;
		const next = isThemeId(event.newValue) ? event.newValue : DEFAULT_THEME_ID;
		applyDomTheme(next);
		currentThemeId.set(next);
	});
}

export const themeId = { subscribe: currentThemeId.subscribe };
export const activeTheme = derived(currentThemeId, ($id) => getTheme($id));
export const chartTheme = derived(currentThemeId, ($id) => getChartTheme($id));

/** @param {string} id */
export function setTheme(id) {
	const next = isThemeId(id) ? id : DEFAULT_THEME_ID;
	applyDomTheme(next);
	if (typeof localStorage !== 'undefined') {
		try {
			localStorage.setItem(THEME_STORAGE_KEY, next);
		} catch {
			// ignore storage write failures
		}
	}
	currentThemeId.set(next);
}

export function resetTheme() {
	applyDomTheme(DEFAULT_THEME_ID);
	if (typeof localStorage !== 'undefined') {
		try {
			localStorage.removeItem(THEME_STORAGE_KEY);
		} catch {
			// ignore storage removal failures
		}
	}
	currentThemeId.set(DEFAULT_THEME_ID);
}
