// 기기가 움직임 줄이기(prefers-reduced-motion: reduce)를 바라면 통계의 차트를 자라나는 막대·쓸려 오는
// 조각·그려지는 선 없이 마지막 모습으로 바로 그리고, 툴팁도 점 사이를 미끄러지지 않게 한다(WCAG 2.3.3).

export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/** @param {any} tooltip */
const stillTooltip = (tooltip) => ({ ...tooltip, transitionDuration: 0 });

// 줄이지 않으면 option 그대로, 줄이면 애니메이션을 끈 얕은 사본(markBar 의 표시·notMerge 다시 그리기는 그대로).
// 받은 option 은 바꾸지 않는다.
/**
 * @template {Record<string, any>} T
 * @param {T} option
 * @param {boolean} reduce
 * @returns {T}
 */
export function withMotion(option, reduce) {
	if (!reduce) return option;
	/** @type {Record<string, any>} */
	const still = { ...option, animation: false };
	if (Array.isArray(option.tooltip)) still.tooltip = option.tooltip.map(stillTooltip);
	else if (option.tooltip) still.tooltip = stillTooltip(option.tooltip);
	return /** @type {T} */ (still);
}

// scrollIntoView 의 behavior: 줄이면 바로 건너뛰고, 아니면 부드럽게 스크롤한다.
/**
 * @param {boolean} reduce
 * @returns {ScrollBehavior}
 */
export function scrollBehavior(reduce) {
	return reduce ? 'auto' : 'smooth';
}
