// 작곡가 페이지의 처음 튼 곡: 이 기간에 튼 곡이 모두 처음 튼 곡이면 카드 대신 쓰는 한 줄(#458).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { firstWorksAllNewText } from '../../src/lib/statFirsts.js';

const items = (n) => ({ items: Array.from({ length: n }, (_, i) => ({ id: i })) });

test('a list as long as the summary count says once that every 곡 is new', () => {
	assert.equal(
		firstWorksAllNewText(items(3), 3),
		'이 기간에 튼 곡 3곡이 모두 클럽에서 처음 튼 곡입니다'
	);
	assert.equal(
		firstWorksAllNewText(items(1), 1),
		'이 기간에 튼 곡 1곡이 모두 클럽에서 처음 튼 곡입니다'
	);
});

test('the count is written with thousands separators', () => {
	assert.equal(
		firstWorksAllNewText(items(1200), 1200),
		'이 기간에 튼 곡 1,200곡이 모두 클럽에서 처음 튼 곡입니다'
	);
});

test('a count that differs keeps the card', () => {
	assert.equal(firstWorksAllNewText(items(2), 3), null);
	assert.equal(firstWorksAllNewText(items(3), 2), null);
});

test('no 곡 played keeps today’s empty line, not this one', () => {
	assert.equal(firstWorksAllNewText(items(0), 0), null);
	assert.equal(firstWorksAllNewText(items(1), -1), null);
});

test('a list or a summary count not loaded keeps the card', () => {
	assert.equal(firstWorksAllNewText(null, 3), null);
	assert.equal(firstWorksAllNewText(undefined, 3), null);
	assert.equal(firstWorksAllNewText({}, 3), null);
	assert.equal(firstWorksAllNewText(items(3), null), null);
	assert.equal(firstWorksAllNewText(items(3), undefined), null);
	assert.equal(firstWorksAllNewText(items(3), '3'), null);
	assert.equal(firstWorksAllNewText(items(3), NaN), null);
});
