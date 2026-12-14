<script>
	import homeIcon from '$lib/images/home.svg';
	import timetableIcon from '$lib/images/timetable.svg';
	import statIcon from '$lib/images/stat.svg';
	import settingIcon from '$lib/images/setting.svg';
	import Icon from '$lib/components/Icon.svelte';

	function navigate(url) {
		window.location.href = url;
	}
</script>

<div class="side-bar">
	<div class="spacer-top"></div>
	<div class="main-buttons">
		<button class="button" on:click={() => navigate('/')}>
			<Icon src={homeIcon} alt="홈" width="34px" />
		</button>
		<button class="button" on:click={() => navigate('/time_manage')}>
			<Icon src={timetableIcon} alt="타임 관리" width="34px" />
		</button>
		<!--
        <button class="button" on:click={() => navigate('/time_manage/1')}>
            <img src={playlistIcon} alt="playlist" class="icon">
        </button>
    -->
		<button class="button" on:click={() => navigate('/stat')}>
			<Icon src={statIcon} alt="통계" width="34px" />
		</button>
	</div>
	<div class="spacer-bottom"></div>
	<div class="divider"></div>
	<button class="button" on:click={() => navigate('/setting')}>
		<Icon src={settingIcon} alt="설정" width="34px" />
	</button>
</div>

<style>
	.side-bar {
		display: flex;
		align-items: flex-start;
		background: var(--secondary-secondary-100, #fef9f3);
		border-style: solid;
		border-color: var(--gray-gray-400, #bcbcbc);
		border-width: 1px;
		flex-direction: column;
		gap: 4px;
		align-items: stretch;
		justify-content: flex-start;
		/* border-box: with the padding and border outside, the bar was 10px taller than the window
		   and every page scrolled by that much */
		box-sizing: border-box;
		height: 100vh; /* Full viewport height */
		min-height: 100vh; /* Ensure minimum full height */
		width: 68px; /* Fixed width for sidebar: 58px inside the padding and border */
		position: relative;
		box-shadow: 4px 4px 5px 0px rgba(0, 0, 0, 0.25);
		overflow: hidden;
		padding: 4px;
		flex-shrink: 0;
	}
	.spacer-top {
		flex: 1; /* Take up half the available space */
		min-height: 50px; /* Minimum spacing */
	}
	.main-buttons {
		display: flex;
		flex-direction: column;
		gap: 10px;
		align-items: center;
		justify-content: center;
	}
	.spacer-bottom {
		flex: 1; /* Take up half the available space */
		min-height: 50px; /* Minimum spacing */
	}
	.button {
		border-radius: 3px;
		padding: 4px;
		display: flex;
		flex-direction: column;
		gap: 10px;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		height: 45px;
		position: relative;
		overflow: visible;
		filter: drop-shadow(4px 4px 0 var(--button-shadow));
		background: var(--action-bg);
		color: var(--action-fg);
		border-radius: 3px;
		cursor: pointer;
		border: none;
	}
	.divider {
		background: var(--gray-gray-300, #d4d4d4);
		align-self: stretch;
		flex-shrink: 0;
		height: 2px;
		position: relative;
		overflow: hidden;
		margin: 4px 0;
	}
</style>
