import { test } from 'node:test';
import assert from 'node:assert/strict';
import { opensNothing } from '../../src/lib/chartCursor.js';

// 0곡인 둘째 주는 링크가 없다(bucketHistoryLinks).
const opens = ['/stat/history?start=2026-09-01', null, '/stat/history?start=2026-09-15'];
const item = (dataIndex) => ({ componentType: 'series', componentSubType: 'line', dataIndex });
const label = (dataIndex) => ({ componentType: 'xAxis', targetType: 'axisLabel', dataIndex });

test('a 0곡 point, bar or date opens nothing', () => {
	assert.equal(opensNothing(item(1), opens), true);
	assert.equal(opensNothing({ ...item(1), componentSubType: 'bar' }, opens), true);
	assert.equal(opensNothing(label(1), opens), true);
});

test('the line or area between the points opens nothing', () => {
	assert.equal(opensNothing({ componentType: 'series', componentSubType: 'line' }, opens), true);
	assert.equal(opensNothing({ ...item(undefined) }, opens), true);
});

test('a point, bar or date past the links opens nothing', () => {
	assert.equal(opensNothing(item(3), opens), true);
	assert.equal(opensNothing(label(-1), opens), true);
});

test('a linked point, bar or date keeps the hand', () => {
	assert.equal(opensNothing(item(0), opens), false);
	assert.equal(opensNothing(item(2), opens), false);
	assert.equal(opensNothing(label(0), opens), false);
	assert.equal(opensNothing(label(2), opens), false);
});

test('the legend, the title and other parts are left alone', () => {
	assert.equal(opensNothing({ componentType: 'legend' }, opens), false);
	assert.equal(opensNothing({ componentType: 'title' }, opens), false);
	assert.equal(opensNothing({ componentType: 'xAxis', targetType: 'axisName' }, opens), false);
	assert.equal(opensNothing(null, opens), false);
});

test('a chart without links keeps the cursor ECharts gives it', () => {
	assert.equal(opensNothing(item(1), null), false);
	assert.equal(opensNothing(label(1), undefined), false);
	assert.equal(opensNothing({ componentType: 'series' }, null), false);
});
