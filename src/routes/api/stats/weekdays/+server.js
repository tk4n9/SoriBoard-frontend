import { json } from '@sveltejs/kit';
import { backendServer } from '$lib/globals';

// 통계의 '요일별 선곡'(/time_manage/stats/weekdays/)으로 쿼리스트링을 그대로 전달하는 프록시.
export async function GET({ url, fetch }) {
	try {
		const response = await fetch(`${backendServer}/time_manage/stats/weekdays/${url.search}`);
		if (!response.ok) {
			return json({ message: 'Weekday stats lookup failed' }, { status: response.status });
		}
		return json(await response.json(), { headers: { 'Cache-Control': 'no-store' } });
	} catch {
		return json({ message: 'Weekday stats unavailable' }, { status: 502 });
	}
}
