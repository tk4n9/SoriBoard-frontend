// 통계의 처음 튼 섹션: 기록의 첫 학기라 목록마다 요약의 수와 같으면 카드 대신 쓰는 한 줄(#455).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { firstsAllNewText } from '../../src/lib/statFirsts.js';

const items = (n) => ({ items: Array.from({ length: n }, (_, i) => ({ id: i })) });
const composerParts = (works = 1, worksTotal = 1) => [
	{ label: '작곡가', unit: '명', firsts: items(1), total: 1 },
	{ label: '곡', unit: '곡', firsts: items(works), total: worksTotal }
];
const performerParts = () => [
	{ label: '연주자', unit: '명', firsts: items(3), total: 3 },
	{ label: '지휘자', unit: '명', firsts: items(2), total: 2 },
	{ label: '오케스트라', unit: '곳', firsts: items(3), total: 3 }
];

test('every list as long as its summary count says once that all are new', () => {
	assert.equal(
		firstsAllNewText(composerParts()),
		'기록의 첫 학기라 이 학기에 튼 작곡가 1명·곡 1곡이 모두 처음 튼 것입니다'
	);
	assert.equal(
		firstsAllNewText(performerParts()),
		'기록의 첫 학기라 이 학기에 튼 연주자 3명·지휘자 2명·오케스트라 3곳이 모두 처음 튼 것입니다'
	);
});

test('one count that differs keeps the cards', () => {
	assert.equal(firstsAllNewText(composerParts(1, 2)), null);
	const parts = performerParts();
	parts[1] = { ...parts[1], firsts: items(1) };
	assert.equal(firstsAllNewText(parts), null);
});

test('a list or a summary count not loaded keeps the cards', () => {
	for (const missing of [null, undefined]) {
		const parts = performerParts();
		parts[2] = { ...parts[2], firsts: missing };
		assert.equal(firstsAllNewText(parts), null);
		const totals = composerParts();
		totals[0] = { ...totals[0], total: missing };
		assert.equal(firstsAllNewText(totals), null);
	}
	const noTotal = composerParts();
	delete noTotal[1].total;
	assert.equal(firstsAllNewText(noTotal), null);
	assert.equal(firstsAllNewText([]), null);
});

test('a total of 0 leaves the empty line or the cards in charge', () => {
	assert.equal(firstsAllNewText(composerParts(0, 0)), null);
	assert.equal(
		firstsAllNewText([
			{ label: '작곡가', unit: '명', firsts: items(0), total: 0 },
			{ label: '곡', unit: '곡', firsts: items(0), total: 0 }
		]),
		null
	);
});

test('counts use ko-KR thousands separators', () => {
	assert.equal(
		firstsAllNewText([
			{ label: '작곡가', unit: '명', firsts: items(1012), total: 1012 },
			{ label: '곡', unit: '곡', firsts: items(1234), total: 1234 }
		]),
		'기록의 첫 학기라 이 학기에 튼 작곡가 1,012명·곡 1,234곡이 모두 처음 튼 것입니다'
	);
});
