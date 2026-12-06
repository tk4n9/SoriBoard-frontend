import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REDUCED_MOTION_QUERY, withMotion, scrollBehavior } from '../../src/lib/chartMotion.js';

const option = () => ({
	title: { text: '많이 튼 작곡가' },
	series: [{ type: 'bar', data: [3, 2, 1] }]
});

test('REDUCED_MOTION_QUERY is the media query for reduce', () => {
	assert.equal(REDUCED_MOTION_QUERY, '(prefers-reduced-motion: reduce)');
});

test('withMotion returns the same option when motion is not reduced', () => {
	const o = option();
	assert.equal(withMotion(o, false), o);
});

test('withMotion turns animation off in a copy and leaves the input unchanged', () => {
	const o = option();
	const before = structuredClone(o);
	const still = withMotion(o, true);
	assert.notEqual(still, o);
	assert.equal(still.animation, false);
	assert.equal(still.series, o.series); // 얕은 사본: 시리즈(markBar 의 표시)는 그대로
	assert.deepEqual(o, before);
});

test('withMotion overrides an option that turned animation on', () => {
	const o = { ...option(), animation: true };
	assert.equal(withMotion(o, true).animation, false);
	assert.equal(o.animation, true);
});

test('withMotion stops a tooltip given as an object from gliding', () => {
	const o = { ...option(), tooltip: { trigger: 'axis', confine: true } };
	const still = withMotion(o, true);
	assert.deepEqual(still.tooltip, { trigger: 'axis', confine: true, transitionDuration: 0 });
	assert.deepEqual(o.tooltip, { trigger: 'axis', confine: true });
});

test('withMotion stops every tooltip given as an array from gliding', () => {
	const o = { ...option(), tooltip: [{ trigger: 'axis' }, { trigger: 'item' }] };
	const still = withMotion(o, true);
	assert.deepEqual(still.tooltip, [
		{ trigger: 'axis', transitionDuration: 0 },
		{ trigger: 'item', transitionDuration: 0 }
	]);
	assert.deepEqual(o.tooltip, [{ trigger: 'axis' }, { trigger: 'item' }]);
});

test('withMotion adds no tooltip to an option without one', () => {
	const still = withMotion(option(), true);
	assert.equal('tooltip' in still, false);
});

test('scrollBehavior jumps when motion is reduced and glides otherwise', () => {
	assert.equal(scrollBehavior(true), 'auto');
	assert.equal(scrollBehavior(false), 'smooth');
});
