<script>
	import { setContext } from 'svelte';
	import { ANSWERS_KEY, createAnswerCache } from '$lib/answerCache.js';

	// 통계(/stat/**) 안을 오가는 동안 페이지들이 함께 쓰는 응답 기억(answerCache.js). 레이아웃은 통계 안의
	// 이동에서는 남고 통계를 떠나면 사라지므로, 기억도 통계를 떠나면 잊는다. 서버에서는 그릴 때마다 새로 만든다.
	setContext(ANSWERS_KEY, createAnswerCache());
</script>

<slot />
