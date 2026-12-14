<script>
	import { writable } from 'svelte/store';
	import { onMount } from 'svelte';
	import Input from '$lib/components/input.svelte';
	import UserInfo from '$lib/components/userinfo.svelte';
	import checkIcon from '$lib/images/check.svg';
	import Icon from '$lib/components/Icon.svelte';

	const users = writable([]);

	// After a failure the list keeps the members it shows
	async function fetchUsers() {
		try {
			const response = await fetch('/api/user/');
			if (!response.ok) {
				throw new Error(`Failed to fetch users: ${response.status}`);
			}
			const list = await response.json();
			users.set(list);
			// A 사부 chosen for 지기 추가 who left the list (삭제) has no option any more: the select
			// no longer showed them, yet 지기 추가 sent them and failed
			if (new_sabu_id !== '' && !list.some((user) => user.id === new_sabu_id)) new_sabu_id = '';
		} catch (error) {
			console.error('Failed to fetch users', error);
			alert('지기 목록을 불러오지 못했습니다.');
		}
	}

	onMount(() => {
			fetchUsers();
	});

	let new_name = '';
	let new_sabu_id = '';
	let new_major = '';
	let new_year_id = '';
	let new_is_ob = false;
	let new_join_year = '';
	let new_join_semester = '';
	let new_position = '';

	// True from a 지기 추가 until it failed or the list reloaded: a double click or a held Enter
	// would otherwise add the member twice (the backend accepts identical members).
	let creating = false;

	function toggleCheck() {
		new_is_ob = !new_is_ob;
	}

	async function createNewUser(event) {
		event.preventDefault();
		if (creating) return;
		if (new_join_semester != 1 && new_join_semester != 2) {
			alert('Semester must be 1 or 2');
			return;
		}
		const newUser = {
			name: new_name,
			major: new_major,
			year_id: new_year_id,
			is_ob: new_is_ob,
			sabu_id: new_sabu_id || null,
			join_year: new_join_year,
			join_semester: new_join_semester,
			position: new_position
		};
		creating = true;
		let created = false;
		try {
			const response = await fetch('/api/user', {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json'
				},
				body: JSON.stringify(newUser)
			});
			created = response.ok;
		} catch (error) {
			console.error('Failed to send the new Jigi', error);
		}
		if (!created) {
			creating = false;
			console.error('Failed to create Jigi');
			alert('지기 추가에 실패했습니다.');
			return;
		}
		new_name = '';
		new_major = '';
		new_year_id = '';
		new_sabu_id = '';
		new_is_ob = false;
		new_join_year = '';
		new_join_semester = '';
		new_position = '';
		// Not location.reload(): it dropped what was typed in a row in 수정. The list reloads in
		// place, as after 삭제 or 확인
		await fetchUsers();
		creating = false;
	}

	// Members whose 삭제 is in flight, until the list reloads: a second 삭제 on the row would
	// send another DELETE, and its 404 alerted a failure for a member that was deleted
	const deleting = new Set();

	async function deleteUser(id) {
		if (deleting.has(id)) return;
		const isConfirmed = confirm('삭제하시겠습니까?');
		if (isConfirmed) {
			deleting.add(id);
			let deleted = false;
			try {
				const response = await fetch(`/api/user/${id}`, {
					method: 'DELETE'
				});
				deleted = response.ok;
			} catch (error) {
				console.error('Failed to delete', error);
			}
			if (!deleted) {
				alert('지기 삭제에 실패했습니다.');
			}
			// Also after a failure: a member already deleted elsewhere then leaves the list
			await fetchUsers();
			deleting.delete(id);
		}
	}

	/* let edit = false;
	let edit_id = '';
	let edit_name = '';
	let edit_major = '';
	let edit_year_id = '';
	let edit_is_ob = false;
	async function editUser(event) {
		event.preventDefault();
		const editedUser = {
			name: edit_name,
			major: edit_major,
			year_id: edit_year_id,
			is_ob: edit_is_ob,
		};
		const response = await fetch(`/api/user/${edit_id}`, {
			method: 'PUT',
			headers: {
				'Content-Type': 'application/json',
			},
			body: JSON.stringify(editedUser),
		});

		if (response.ok) {
		} else {
			console.error('Failed to edit user');
		}
		edit = false;
		edit_id = '';
		edit_name = '';
		edit_major = '';
		edit_year_id = '';
		edit_is_ob = false;
		location.reload();
	}

	async function openUserEditForm(user) {
		edit = false;
		edit = true;
		edit_id = user.id;
		edit_name = user.name;
		edit_major = user.major;
		edit_year_id = user.year_id;
		edit_is_ob = user.is_ob;
	} */

</script>

<svelte:head>
	<title>지기 관리</title>
	<meta name="description" content="SoriBoard" />
</svelte:head>

<div class="setting-jigi-screen">
	<div class="header">
		<!-- <div class="buttons">
			<button class="time_edit button" on:click={edit_toggle}> 타임 정보 수정 </button>
			<button class="time_edit button" on:click={display_toggle}> 판서 화면 수정 </button>
		</div>
		<div class="timeinfo">{timeDate}<br />{timeUser}</div>
		<div class="buttons">
			<button class="insta button" on:click={toggle}>
				<img src={instalogo} alt="insta" />
				업로드
			</button>
			{#if time}
				<BreakButton {time} />
			{/if}
		</div> -->
		<div class="settinginfo">지기 설정</div>
	</div>
	<div class="content">
		<div class="userlist hide-scrollbar">
			<!-- keyed: a row in 수정 stays with its 지기 when 삭제 or a save reorders the list -->
			{#each $users as user (user.id)}
				<UserInfo
					id={user.id}
					name={user.name}
					major={user.major}
					year_id={user.year_id}
					is_ob={user.is_ob}
					sabu_id={user.sabu_id}
					sabu_info={user.sabu_info}
					join_year={user.join_year}
					join_semester={user.join_semester}
					position={user.position ?? ''}
					deleteUser={deleteUser}
					refetchUsers={fetchUsers}
				></UserInfo>
			{/each}
		</div>
		<form on:submit={createNewUser} method="POST" class="inputfield">
			<div class="stack">
				<div class="box">
					<label class="label" for="new-user-ob">OB 여부</label>
					<button
						type="button"
						id="new-user-ob"
						class="checkbox"
						aria-pressed={new_is_ob}
						on:click={toggleCheck}
						class:checked={new_is_ob}
					>
						{#if new_is_ob}
							<Icon src={checkIcon} alt="check" width="22px" />
						{/if}
					</button>
				</div>
			</div>
			<Input label="이름" bind:value={new_name}></Input>
			<Input label="전공" bind:value={new_major}></Input>
			<Input label="학번" bind:value={new_year_id}></Input>
			<Input label="입부 년도" bind:value={new_join_year}></Input>
			<Input label="입부 학기" bind:value={new_join_semester}></Input>
			<Input label="직책 (예: 회장(2019), 총무(2018-2))" bind:value={new_position}></Input>
			<label for="sabu-select">사부</label>
			<select id="sabu-select" bind:value={new_sabu_id}>
				<option value="">사부 없음</option>
				{#each $users as user}
					<option value={user.id}>{user.name} {user.major} {user.year_id}</option>
				{/each}
			</select>
			<!--
			{#each $players as player, i}
				<div class="player_stack">
					<Input
						label={'연주자 ' + (i + 1)}
						bind:value={$players[i]}
						width={i != 0 ? '265px' : '300px'}
					></Input>
					{#if i > 0}
						<button type="button" class="minus" on:click={() => deletePlayer(i)}>
							<img src={minusicon} alt="minus" />
						</button>
					{/if}
				</div>
			{/each}
			<button type="button" class="plus" on:click={addPlayer}>
				<img src={plusicon} alt="plus" />
			</button>
			-->
			<input id="submit1" type="submit" value="지기 추가하기" class="submit" />
		</form>
	</div>
</div>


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
	.settinginfo {
		margin-left: 120px;
		color: var(--gray-gray-950, #1a1a1a);
		text-align: center;
		font-family: var(--medium-font-family, 'NotoSansKr-Medium', sans-serif);
		font-size: var(--medium-font-size, 16px);
		font-weight: var(--medium-font-weight, 500);
		position: relative;
	}
	.stack {
		display: flex;
		flex-direction: row;
		gap: 20px;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		position: relative;
	}
	.box {
		margin-top: 14px;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
	}
	.label {
		color: var(--primary-primary-700, #b7946c);
		text-align: center;
		font-family: var(--small-medium-font-family, 'NotoSansKr-Regular', sans-serif);
		font-size: var(--small-medium-font-size, 10px);
		font-weight: var(--small-medium-font-weight, 400);
		position: relative;
	}
	.checkbox {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		padding: 0;
		width: 24px;
		height: 24px;
		border-radius: 4px;
		border: 2px solid var(--control-border);
		cursor: pointer;
		background-color: var(--primary-primary-100);
	}
	.checked {
		background-color: var(--checked-bg);
		color: var(--checked-fg, var(--primary-primary-100));
	}
	.setting-jigi-screen {
		width: 100%;
		display: flex;
		flex-direction: column;
		gap: 0px;
		align-items: center;
		justify-content: flex-start;
		position: relative;
		overflow: hidden;
	}
	.header {
		padding: 16px;
		width: 100%;
		display: flex;
		align-items: center;
		justify-content: space-evenly;
		flex-direction: row;
		background-color: var(--secondary-secondary-100);
		border-style: solid;
		border-color: var(--gray-gray-400, #bcbcbc);
		border-width: 1px;
		box-shadow: 4px 4px 5px 0px rgba(0, 0, 0, 0.25);
	}
	.content {
		display: flex;
		flex-direction: row;
		gap: 30px;
		width: 100%;
		align-items: flex-start;
		justify-content: space-around;
		position: relative;
		overflow: hidden;
		padding: 40px;
	}
	@media only screen and (max-width: 1200px) {
		.content {
			display: flex;
			flex-direction: column;
			gap: 30px;
			width: 100%;
			align-items: center;
			justify-content: space-around;
			position: relative;
			overflow: hidden;
			padding: 40px;
		}
	}
	.userlist {
		display: flex;
		flex-direction: column;
		gap: 10px;
		align-items: center;
		justify-content: center;
	}
	.inputfield {
		display: flex;
		flex-direction: column;
		gap: 0px;
		align-items: center;
		justify-content: center;
		position: relative;
		overflow: hidden;
	}
	.submit {
		background-color: transparent; /* shows the page or modal colour underneath (both exact) */
		color: var(--gray-gray-950, #1a1a1a);
		text-align: center;
		font-family: var(--medium-font-family,);
		font-size: var(--medium-font-size, 13px);
		font-weight: var(--medium-font-weight, 500);
		border: 1px solid var(--primary-primary-700);
		border-radius: 6px;
		border-width: 2px;
		padding: 6px 20px 6px 20px;
		cursor: pointer;
	}
	.hide-scrollbar {
		-ms-overflow-style: none; /* Internet Explorer 10+ */
		scrollbar-width: none; /* Firefox */
	}

	.hide-scrollbar::-webkit-scrollbar {
		display: none; /* Safari and Chrome */
	}
</style>
