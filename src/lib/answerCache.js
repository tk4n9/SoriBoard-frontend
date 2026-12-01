// 잠깐 동안 받은 응답을 기억한다. 통계에서 방금 본 보기(기간·범위·지기·견습 포함·주별/월별·drill-down)로
// 돌아오면 서버에 다시 묻지 않고 그 응답을 바로 그린다. ttl(기본 2분)이 지나면 다시 묻는다.
// 들고 나는 값은 복사한다(structuredClone): 받은 쪽이 응답을 고쳐도 기억한 응답은 그대로다.
// 실패·취소된 요청은 부르는 쪽이 넣지 않는다. 페이지마다 하나를 만들므로 페이지를 떠나면 사라진다.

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
		}
	};
}
