import { buildAllThemesCss, buildThemeInitScript } from '$lib/themes.js';

const THEME_HEAD_INJECT = `<style id="soriboard-themes">${buildAllThemesCss()}</style><script>${buildThemeInitScript()}</script>`;

/** @type {import('@sveltejs/kit').Handle} */
export function handle({ event, resolve }) {
	return resolve(event, {
		transformPageChunk: ({ html }) =>
			event.url.pathname === '/show'
				? html.replace('<!--soriboard-theme-->', '')
				: html.replace('<!--soriboard-theme-->', THEME_HEAD_INJECT)
	});
}
