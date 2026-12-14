<script>
	export let src;
	export let alt = '';
	export let width = '24px';
	export let height = width;
</script>

<span
	class="theme-icon"
	style:width
	style:height
	style:--icon-url={`url("${src}")`}
	role={alt ? 'img' : undefined}
	aria-label={alt || undefined}
	aria-hidden={alt ? undefined : 'true'}
></span>

<style>
	.theme-icon {
		display: inline-block;
		flex-shrink: 0;
		background-color: currentColor;
		-webkit-mask-image: var(--icon-url);
		mask-image: var(--icon-url);
		-webkit-mask-repeat: no-repeat;
		mask-repeat: no-repeat;
		-webkit-mask-position: center;
		mask-position: center;
		-webkit-mask-size: contain;
		mask-size: contain;
		print-color-adjust: exact;
		-webkit-print-color-adjust: exact;
	}
	@media (forced-colors: active) {
		.theme-icon {
			forced-color-adjust: none;
			background-color: ButtonText;
		}
	}
</style>
