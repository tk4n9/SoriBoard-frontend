// 통계's counts read 1,268 whatever language the browser is set to (#309). A bare toLocaleString()
// follows the browser: a German one writes 1.268, which reads as a decimal. These tests make every bare
// call German, as such a browser would, and check that the helpers still write 1,268.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { groupHeading, spellingSummary } from '../../src/lib/catalogSpelling.js';
import { unknownSummaryParts } from '../../src/lib/composerCatalog.js';
import { composerEmptyText } from '../../src/lib/composerStats.js';
import { partialPrintText } from '../../src/lib/playHistory.js';
import { moreRowsText, reportEmptyText } from '../../src/lib/semesterReport.js';
import { emptyPeriodState } from '../../src/lib/statCards.js';
import { drillSubtitle } from '../../src/lib/statDrill.js';
import { firstsSubtitle } from '../../src/lib/statFirsts.js';
import { clubShareText } from '../../src/lib/statShare.js';

const saved = Number.prototype.toLocaleString;

before(() => {
	Number.prototype.toLocaleString = function (locales, options) {
		return saved.call(this, locales ?? 'de-DE', options);
	};
});

after(() => {
	Number.prototype.toLocaleString = saved;
});

const many = (n) => Array.from({ length: n }, (_, i) => i);

test('the German browser is in place: a bare call writes 1.268, a pinned one 1,268', () => {
	assert.equal((1268).toLocaleString(), '1.268');
	assert.equal((1268).toLocaleString('ko-KR'), '1,268');
});

test('선곡 기록: the club share and the partial print line', () => {
	assert.equal(clubShareText(1, 1268, '곡'), '클럽 1,268곡 중 0.1%');
	assert.match(partialPrintText(50, 1268), /불러온 50곡만 있습니다\(총 1,268곡 중\)/);
});

test('통계: a card subtitle and an empty period', () => {
	assert.equal(
		firstsSubtitle('2025-2학기', { items: many(1268) }, '곡', '곡', { items: many(1500) }),
		'2025-2학기 · 클럽에서 처음 튼 곡 1,268곡 · 지난 학기 1,500곡'
	);
	const empty = emptyPeriodState(
		{ wholePeriod: false, wholeRecord: false, individual: true, includeMentees: false },
		1268,
		2048,
		4096
	);
	assert.match(empty.text, / · 견습으로 2,048곡 · 전체 기간 4,096곡 · 클럽 전체 1,268곡$/);
});

test('통계: a drill-down subtitle', () => {
	assert.match(
		drillSubtitle(
			{ noun: '가상 작곡가' },
			'전체 기간',
			{ total_plays: 1268, items: [] },
			{ total_plays: 1500 }
		),
		/· 총 1,268곡 · 지난 학기 1,500곡/
	);
});

test('학기 결산: the more-rows line and an empty card', () => {
	assert.equal(moreRowsText({ values: many(1268) }, 10, 2000, '작곡가', '명'), '작곡가 1,268명');
	assert.equal(
		moreRowsText({ values: many(2000) }, 10, 2000, '작곡가', '명'),
		'작곡가 2,000명 이상'
	);
	assert.equal(
		reportEmptyText({ upcoming: false, userId: 3 }, 1268, 2048).text,
		'이 학기에 이 지기가 튼 곡이 없습니다 · 견습으로 2,048곡 · 클럽 전체 1,268곡'
	);
});

test('작곡가 page: an empty period', () => {
	const { text } = composerEmptyText({ period: 'semester', userId: 3 }, 1268, 2048, 4096);
	assert.match(text, / · 견습으로 2,048곡 · 전체 기간 4,096곡 · 클럽 전체 1,268곡$/);
});

test('작곡가 정리: the 시대 미상 summary', () => {
	const composers = [
		{ era: '미상', num_time_music: 1268 },
		{ era: '고전', num_time_music: 1268 }
	];
	assert.deepEqual(unknownSummaryParts(composers, true), {
		head: '시대 미상 1명',
		rest: ' (선곡 1,268곡)',
		count: 1
	});
});

test('표기 정리: a group heading and the summary line', () => {
	const group = { key: 'a', count: 1268, rows: [{ name: '가상 작곡가 A' }] };
	assert.equal(groupHeading(group).meta, '표기 1개 · 선곡 1,268회');
	const rows = many(1268).map(() => ({ name: '가상' }));
	assert.equal(spellingSummary([{ key: 'a', count: 1, rows }]), '1묶음 · 표기 1,268개');
});
