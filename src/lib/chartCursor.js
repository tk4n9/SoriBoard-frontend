// 손가락 커서는 누르면 무언가 열리는 곳에만. ECharts 는 눌리는 계열(점·막대·선)과 triggerEvent 인 축 이름에
// 늘 손가락을 보인다. opens 는 차트의 dataIndex 순서로 그 점·막대·날짜가 여는 주소(없으면 null, 0곡인 주 등)다.
// 계열의 요소나 축 이름을 가리키는데 그 자리에 여는 것이 없으면(선·면처럼 dataIndex 가 없어도) 참:
// EChart.svelte 가 그때 화살표로 바꾼다. 범례·제목 등 다른 것, opens 가 배열이 아니면 늘 거짓(그대로 둔다).
/**
 * @param {{ componentType?: string, targetType?: string, dataIndex?: number } | null | undefined} params
 * @param {unknown[] | null | undefined} opens
 * @returns {boolean}
 */
export function opensNothing(params, opens) {
	if (!Array.isArray(opens) || !params) return false;
	if (params.componentType !== 'series' && params.targetType !== 'axisLabel') return false;
	const i = params.dataIndex;
	return !(Number.isInteger(i) && i >= 0 && opens[i]);
}
