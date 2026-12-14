// 작곡가 페이지의 처음 튼 부분이 모두 비었을 때 카드 대신 쓰는 한 줄(#450): 곡과 연주자·지휘자·오케스트라를
// 합쳐 firstsNoneText 로 만든다. 지난 학기 부분은 네 앞 학기 목록이 모두 있을 때만 붙는다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { firstsNoneText } from '../../src/lib/statFirsts.js';

const items = (n) => ({ items: Array.from({ length: n }, (_, i) => ({ id: i })) });
const NAMES = '곡도 연주자·지휘자·오케스트라도';
const parts = (work, player, conductor, orchestra) => [
	{ label: '곡', unit: '곡', previous: work },
	{ label: '연주자', unit: '명', previous: player },
	{ label: '지휘자', unit: '명', previous: conductor },
	{ label: '오케스트라', unit: '곳', previous: orchestra }
];
const BARE = '이 기간에는 처음 튼 곡도 연주자·지휘자·오케스트라도 없습니다';

test("a 작곡가 page with nothing new says so in one line, with the previous 학기's four counts", () => {
	assert.equal(
		firstsNoneText(NAMES, parts(items(1), items(0), items(0), items(0))),
		`${BARE} · 지난 학기 곡 1곡, 연주자 0명, 지휘자 0명, 오케스트라 0곳`
	);
	assert.equal(
		firstsNoneText(NAMES, parts(items(0), items(2), items(1), items(1234))),
		`${BARE} · 지난 학기 곡 0곡, 연주자 2명, 지휘자 1명, 오케스트라 1,234곳`
	);
});

test('the one line leaves the previous 학기 out while any of the four previous lists is missing', () => {
	assert.equal(firstsNoneText(NAMES, parts(null, items(0), items(0), items(0))), BARE);
	assert.equal(firstsNoneText(NAMES, parts(items(1), items(0), items(0), null)), BARE);
	assert.equal(firstsNoneText(NAMES, parts(items(1), undefined, items(0), items(0))), BARE);
	assert.equal(firstsNoneText(NAMES, parts(null, null, null, null)), BARE);
});
