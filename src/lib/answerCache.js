// 잠깐 동안 받은 응답을 기억한다. 통계에서 방금 본 보기(기간·범위·지기·견습 포함·주별/월별·drill-down)로
// 돌아오면 서버에 다시 묻지 않고 그 응답을 바로 그린다. ttl(기본 2분)이 지나면 다시 묻는다.
// 들고 나는 값은 복사한다(structuredClone): 받은 쪽이 응답을 고쳐도 기억한 응답은 그대로다.
// 실패·취소된 요청은 부르는 쪽이 넣지 않는다. 통계(/stat/**)를 한 번 찾을 때마다 하나를 만든다
// (stat/+layout.svelte 가 ANSWERS_KEY 로 건넨다): 통계·작곡가 페이지·학기 결산이 함께 쓰므로 통계 안의 다른
// 페이지에 갔다가 돌아와도 바로 그린다. 통계를 떠나면(타임 관리·설정) 사라지고, 작곡가 정리에서 저장하면 비운다.

// 통계의 레이아웃이 이 기억을 페이지들에 건네는 context 의 열쇠.
export const ANSWERS_KEY = 'stat-answers';

/**
 * @param {{ ttl?: number, max?: number, now?: () => number }} [options]
 */
export function createAnswerCache({ ttl = 120000, max = 200, now = () => Date.now() } = {}) {
	// Map 은 넣은 순서를 지킨다: 맨 앞이 가장 오래전에 넣은 응답이다.
	/** @type {Map<string, { at: number, value: any }>} */
	const entries = new Map();
	return {
		// 없거나 ttl 보다 오래된 응답이면 undefined 다.
		/** @param {string} key */
		get(key) {
			const entry = entries.get(key);
			if (!entry) return undefined;
			if (now() - entry.at > ttl) {
				entries.delete(key);
				return undefined;
			}
			return structuredClone(entry.value);
		},
		// 같은 열쇠를 다시 넣으면 그때부터 다시 센다. max 를 넘으면 가장 오래전에 넣은 것을 버린다.
		/**
		 * @param {string} key
		 * @param {any} value
		 */
		set(key, value) {
			entries.delete(key);
			entries.set(key, { at: now(), value: structuredClone(value) });
			while (entries.size > max) entries.delete(entries.keys().next().value);
		},
		// 기억한 응답을 모두 버린다: 다음 get 은 모두 undefined 다.
		clear() {
			entries.clear();
		}
	};
}

// 기억(answers)에 같은 주소의 응답이 있으면 묻지 않고 그것을, 없으면 서버에 묻고 받은 응답을 넣는다. 열쇠는
// 주소다. 실패한 응답(!res.ok 는 던진다)은 넣지 않으므로 '다시 시도'는 늘 서버에 묻는다. 통계 밖(answers 가
// 없을 때)에서는 늘 묻는다. 통계의 학기·지기 목록과 표기 정리의 묶음이 이것으로 불러, 통계 안의 다른 페이지에
// 갔다가 돌아오면(또는 다음 페이지로 가면) 받은 목록을 바로 쓴다.
/**
 * @param {{ get: (key: string) => any, set: (key: string, value: any) => void } | null | undefined} answers
 * @param {string} url
 * @param {(url: string) => Promise<{ ok: boolean, status: number, json: () => Promise<any> }>} [fetchFn]
 */
export async function keptJson(answers, url, fetchFn = (u) => fetch(u)) {
	const kept = answers?.get(url);
	if (kept !== undefined) return kept;
	const res = await fetchFn(url);
	if (!res.ok) throw new Error(`${url} ${res.status}`);
	const json = await res.json();
	answers?.set(url, json);
	return json;
}
