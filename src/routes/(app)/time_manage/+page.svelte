<script>
	import TimeCalendar from '$lib/components/timecalendar.svelte';
	import { fly } from 'svelte/transition';
	import { writable } from 'svelte/store';
	import plusicon from '$lib/images/plus.svg';
	import minusicon from '$lib/images/minus.svg';
	import Icon from '$lib/components/Icon.svelte';
	import { closeOnKey } from '$lib/closeKey.js';
	import { dialogFocus } from '$lib/dialogFocus.js';
	import { clickOutside } from '$lib/clickOutside.js';

	let semester_exists = false;

	async function getSemesterId(year, month) {
		const response = await fetch(`/api/semester/year/${year}`);
		if (!response.ok) {
			throw new Error(`Failed to fetch semester list: ${response.status}`);
		}
		const data = await response.json();
		let semester_id;
		if (month <= 7) {
			semester_id = data[0];
		} else {
			semester_id = data[1];
		}
		return semester_id;
	}

	async function fetchSemester(id) {
		const response = await fetch(`/api/semester/${id}`);
		if (!response.ok) {
			throw new Error(`Failed to fetch semester: ${response.status}`);
		}
		const data = await response.json();
		return data;
	}

	async function fetchTimetable(semester_id) {
		const response = await fetch(`/api/timetable/${semester_id}`);
		if (!response.ok) {
			throw new Error(`Failed to fetch timetable: ${response.status}`);
		}
		const data = await response.json();
		return data;
	}

	async function fetchTimetableUnit(timetableunit_id) {
		const response = await fetch(`/api/timetableunit/${timetableunit_id}`);
		if (!response.ok) {
			throw new Error(`Failed to fetch timetableunit: ${response.status}`);
		}
		const data = await response.json();
		return data;
	}

	async function fetchJigis(y, m, d, t) {
		let day = new Date(y, m - 1, d);

		// console.log(`y: ${y}, m: ${m}, d: ${d}, t: ${t}`);

		const semester_id = await getSemesterId(y, m);
		// console.log(`semester_id: ${semester_id}`);

		// null: no semester for this date
		if (!semester_id) {
			return null;
		}

		const semester_data = await fetchSemester(semester_id);
		// console.log(`semester_data: ${JSON.stringify(semester_data)}`);

		const timetable_data = await fetchTimetable(semester_data.timetable_id);
		// console.log(`timetable_data: ${JSON.stringify(timetable_data)}`);

		const timetable = timetable_data.table;
		// console.log(`timetable: ${JSON.stringify(timetable)}`);

		const timetableunit_id = timetable[day.getDay()][t];
		// console.log(`timetableunit_id: ${timetableunit_id}`);

		// the calendar shows 타임 1 to 5; a semester with fewer has no cell for the rest
		if (timetableunit_id == null) {
			return {};
		}

		const timetableunit_data = await fetchTimetableUnit(timetableunit_id);
		// console.log(`timetableunit_data: ${JSON.stringify(timetableunit_data)}`);

		return timetableunit_data;
	}

	function toggle() {
		visible = !visible;
	}

	// The clicked day as YYYY-MM-DD. Not through toISOString(): that is UTC, and gave the
	// day after in a browser at UTC or west of it.
	function formatDate(year, month, day) {
		const pad = (n) => String(n).padStart(2, '0');
		return `${year}-${pad(month)}-${pad(day)}`;
	}

	let visible = false;
	let num = writable('');
	let date = writable('');
	let mento_time = writable('');
	let mentee_time = writable('');
	let mento_id = [];
	let mentee_id = [];

	function addMentoRow() {
		mento_id = [...mento_id, ''];
	}
	function removeMentoRow(index) {
		mento_id = mento_id.filter((_, i) => i !== index);
	}

	function addMenteeRow() {
		mentee_id = [...mentee_id, ''];
	}
	function removeMenteeRow(index) {
		mentee_id = mentee_id.filter((_, i) => i !== index);
	}

	// Load all users for selection
	const allUsers = writable([]);
	// False when the list did not load: the modal then keeps the list of an earlier load
	async function fetchUsers() {
		try {
			const res = await fetch('/api/user/');
			if (!res.ok) {
				throw new Error(`Failed to fetch users: ${res.status}`);
			}
			const data = await res.json();
			allUsers.set(data);
			return true;
		} catch (e) {
			console.error('Failed to fetch users', e);
			return false;
		}
	}

	// Counts the clicks on a 타임 not created yet. Only the last click's load opens 타임 생성 or
	// alerts: a double click used to load twice and toggle the modal open and shut again.
	let createRequest = 0;

	async function create(event) {
		const request = ++createRequest;
		const { year, month, day, time } = event.detail;
		let timeUnitData;
		try {
			timeUnitData = await fetchJigis(year, month, day, time);
		} catch (error) {
			if (request !== createRequest) return;
			// The 타임 생성 modal is not opened for a 타임 whose semester or timetable did not load
			console.error('Failed to load the timetable', error);
			alert('시간표 정보를 불러오지 못했습니다.');
			return;
		}
		if (request !== createRequest) return;
		semester_exists = timeUnitData !== null;
		if (semester_exists === false) {
			alert('해당 학기가 존재하지 않습니다.');
			return;
		}
		if (!timeUnitData.jigi_info || timeUnitData.jigi_info.length === 0) {
			alert('해당 타임의 시간표 정보가 존재하지 않습니다.');
			return;
		}
		let now = new Date(new Date().getTime() + 1000 * 60 * 60 * 9);
		mento_time.set(now.toISOString().substring(11, 16));
		mentee_time.set(now.toISOString().substring(11, 16));
		date.set(formatDate(year, month, day));
		num.set(time);
		// Prefill from timetable unit
		mento_id = (timeUnitData.users || []).map(String);
		mentee_id = (timeUnitData.mentees || []).map(String);

		// Ensure user list is loaded before showing modal
		const usersLoaded = await fetchUsers();
		if (request !== createRequest) return;
		if (!usersLoaded) {
			alert('지기 목록을 불러오지 못했습니다.');
		}
		visible = true;
	}

	function navigate(url) {
		window.location.href = url;
	}

	// True from a 타임 생성 until it failed or the page navigates: a double click or a held Enter
	// would otherwise send it twice, and the refused second one alerts a failure.
	let creating = false;

	async function handleSubmit(event) {
		event.preventDefault();
		if (creating) return;
		// a row added with + and left at 선택 is '': skip it, or the backend refuses the whole session
		const formData = {
			date: $date,
			time: $num,
			users: mento_id.filter(Boolean).map(Number),
			mentees: mentee_id.filter(Boolean).map(Number),
			arrival_time: $mento_time,
			mentee_arrival_time: $mentee_time
		};

		if (semester_exists === false) {
			alert('현재 학기가 존재하지 않습니다.');
			return;
		}

		creating = true;
		try {
			const response = await fetch('/api/time', {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json'
				},
				body: JSON.stringify(formData)
			});
			if (response.ok) {
				const data = await response.json();
				navigate('/time_manage/' + data.id);
				return;
			}
		} catch (error) {
			console.error('Failed to send the new TimeInfo', error);
		}
		creating = false;
		console.error('Failed to create TimeInfo');
		alert('타임 생성에 실패했습니다.');
	}
</script>

<svelte:head>
	<title>타임 관리</title>
	<meta name="description" content="SoriBoard" />
</svelte:head>

<TimeCalendar on:createTime={create} />
{#if visible}
	<div class="modal">
		<div
			class="modal-content"
			role="dialog"
			aria-labelledby="create-time-title"
			tabindex="-1"
			use:dialogFocus={toggle}
			use:clickOutside
			on:outclick={toggle}
			in:fly={{ y: '-20vh', duration: 400 }}
		>
			<span
				role="button"
				tabindex="0"
				class="xbutton"
				title="close"
				aria-label="닫기"
				on:click={toggle}
				on:keydown={closeOnKey(toggle)}>&times;</span
			>
			<div class="title" id="create-time-title">타임 생성</div>
			<br />
			<form on:submit={handleSubmit} method="POST" class="form">
				<div class="stack">
					<label
						><input
							name="date"
							type="date"
							aria-label="날짜"
							required
							bind:value={$date}
							style="width:120px"
							readonly
						/></label
					>
					<label
						><input
							name="number"
							type="number"
							min="1"
							max="5"
							bind:value={$num}
							required
							style="width:40px"
							readonly
						/> 타임</label
					>
				</div>
				<br />
				<div class="stack">
					<div class="col">
						<label for="mento-row-0">지기</label>
						{#each mento_id as jid, i}
							<div class="row">
								<select id={`mento-row-${i}`} bind:value={jid} aria-label={`지기 ${i + 1}`}>
									<option value="" disabled>선택</option>
									{#each $allUsers as u}
										<option value={String(u.id)}>{u.name} {u.major} {u.year_id}</option>
									{/each}
								</select>
								{#if i > 0}
									<button type="button" class="minus" on:click={() => removeMentoRow(i)}>
										<Icon src={minusicon} alt={`지기 ${i + 1} 삭제`} width="16px" />
									</button>
								{/if}
							</div>
						{/each}
						<button type="button" class="plus" on:click={addMentoRow}>
							<Icon src={plusicon} alt="지기 추가" width="16px" />
						</button>
					</div>
					<label
						>출근 시간 <input
							name="time"
							type="time"
							required
							bind:value={$mento_time}
							aria-label="지기 출근 시간"
							style="width:8em"
						/></label
					>
				</div>
				<div class="stack">
					<div class="col">
						<label for="mentee-row-0">제자</label>
						{#each mentee_id as mid, i}
							<div class="row">
								<select id={`mentee-row-${i}`} bind:value={mid} aria-label={`제자 ${i + 1}`}>
									<option value="" disabled>선택</option>
									{#each $allUsers as u}
										<option value={String(u.id)}>{u.name} {u.major} {u.year_id}</option>
									{/each}
								</select>
								<!-- Also the first row: a 타임 may have no 제자, e.g. when the 시간표's 제자 is away -->
								<button type="button" class="minus" on:click={() => removeMenteeRow(i)}>
									<Icon src={minusicon} alt={`제자 ${i + 1} 삭제`} width="16px" />
								</button>
							</div>
						{/each}
						<button type="button" class="plus" on:click={addMenteeRow}>
							<Icon src={plusicon} alt="제자 추가" width="16px" />
						</button>
					</div>
					<label style="visibility: {mentee_id.length ? 'visible' : 'hidden'};"
						>출근 시간 <input
							name="time"
							type="time"
							bind:value={$mentee_time}
							aria-label="제자 출근 시간"
							style="width:8em"
						/></label
					>
				</div>
				<br />
				<label>
					<input type="submit" value="타임 시작하기" class="submit" />
				</label>
			</form>
		</div>
	</div>
{/if}

<style>
	input {
		background-color: var(--secondary-secondary-200);
		color: var(--gray-gray-950);
		font-family: var(--medium-font-family, 'NotoSansKr-Medium', sans-serif);
		font-size: var(--medium-font-size, 16px);
		font-weight: var(--medium-font-weight, 500);
	}
	label {
		font-family: var(--large-font-family, 'NotoSansKr-Medium', sans-serif);
		font-size: var(--large-font-size, 16px);
		font-weight: var(--large-font-weight, 500);
	}
	.modal {
		z-index: 3;
		display: block;
		padding-top: 10vh;
		position: fixed;
		left: 0;
		top: 0;
		width: 100%;
		height: 100%;
		overflow: auto;
		backdrop-filter: blur(15px);
		margin-left: 58px;
	}
	.modal-content {
		margin: auto;
		background-color: var(--primary-primary-100);
		position: relative;
		padding-top: 30px;
		padding-bottom: 50px;
		outline: 0;
		width: 44vw;
		border-radius: 2%;
		border-color: var(--gray-gray-400);
		border-style: solid;
	}
	.form {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 12px;
	}
	.stack {
		display: flex;
		flex-direction: row;
		align-items: center;
		justify-content: center;
		gap: 10px;
	}
	.title {
		font-family: var(--xlarge-font-family, 'NotoSansKr-Medium', sans-serif);
		font-size: var(--xlarge-font-size, 16px);
		font-weight: var(--xlarge-font-weight, 500);
		text-align: center;
	}

	.xbutton {
		position: absolute;
		right: 0;
		top: 0;
		display: inline-block;
		text-decoration: none;
		text-align: center;
		cursor: pointer;
		padding: 8px 16px;
		font-weight: bold;
		font-size: 1.4em;
		border-radius: 10%;
	}

	.xbutton:hover {
		color: var(--gray-gray-50) !important;
		background-color: var(--red-red-700) !important;
	}

	.submit {
		width: 100%;
		height: 100%;
		font-family: var(--large-font-family, 'NotoSansKr-Medium', sans-serif);
		font-size: var(--large-font-size, 16px);
		font-weight: var(--large-font-weight, 500);
	}
	.col {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.row {
		display: flex;
		flex-direction: row;
		gap: 6px;
		align-items: center;
	}
	.plus,
	.minus {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 32px;
		height: 32px;
		border: none;
		background: var(--primary-primary-100);
		color: var(--gray-gray-950);
		cursor: pointer;
	}
</style>
