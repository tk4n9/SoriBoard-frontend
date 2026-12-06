// 통계의 스크롤 상자(표로 보기, 선곡 기록, 작곡가 정리, 표기 정리)는 머리줄(thead th)이 상자 위에 붙어 있다.
// Shift+Tab 으로 위로 가면 브라우저는 포커스 받은 링크를 상자 위끝까지만 스크롤해서 머리줄 밑에 가린다
// (scroll-padding-top·scroll-margin-top 은 키보드 포커스에 듣지 않는다). 그래서 가린 만큼 상자를 더 내린다.

/**
 * 포커스 받은 것이 머리줄 밑에서 보이려면 상자를 위로 얼마나 더 스크롤해야 하는지(px). 가리지 않으면 0.
 * gap 은 머리줄과 포커스 테두리(밖으로 3px) 사이의 틈이다.
 * @param {number} headerBottom 머리줄 칸(thead th)의 아래끝
 * @param {number} targetTop 포커스 받은 것의 위끝
 * @param {number} [gap]
 */
export function headerOverlap(headerBottom, targetTop, gap = 4) {
	const overlap = headerBottom - targetTop + gap;
	return Number.isFinite(overlap) && overlap > 0 ? overlap : 0;
}

// use:keepFocusBelowHeader: 키보드로 포커스 받은 링크·단추가 머리줄 밑에 가리면 상자를 그만큼 내린다.
// 마우스로 누른 것(:focus-visible 이 아닌 것)과 상자 자체에는 손대지 않는다.
/** @param {HTMLElement} node */
export function keepFocusBelowHeader(node) {
	/** @param {FocusEvent} event */
	const onFocusIn = (event) => {
		const target = event.target;
		if (!(target instanceof Element) || target === node) return;
		// 머리줄 안(정렬 단추)은 붙어 있어 가리지 않는다. 재면 머리줄 높이만큼 괜히 내린다.
		if (target.closest('thead')) return;
		if (!target.matches(':focus-visible')) return;
		if (!node.querySelector('thead th')) return;
		// 브라우저가 포커스 이벤트 뒤에 그것을 상자 안으로 스크롤하므로, 다음 프레임에 잰다.
		requestAnimationFrame(() => {
			if (document.activeElement !== target) return;
			// 붙어 있는 것은 thead 가 아니라 th 다(thead 의 상자는 함께 스크롤되어 사라진다).
			const head = node.querySelector('thead th');
			if (!head) return;
			const shift = headerOverlap(
				head.getBoundingClientRect().bottom,
				target.getBoundingClientRect().top
			);
			if (shift > 0) node.scrollTop -= shift;
		});
	};
	node.addEventListener('focusin', onFocusIn);
	return {
		destroy() {
			node.removeEventListener('focusin', onFocusIn);
		}
	};
}
