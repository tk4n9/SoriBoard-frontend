import { test } from 'node:test';
import assert from 'node:assert/strict';
import { headerOverlap } from '../../src/lib/stickyFocus.js';

test('a link under the header row scrolls down by the overlap and the gap', () => {
	assert.equal(headerOverlap(130, 110), 24);
	assert.equal(headerOverlap(130, 110, 0), 20);
	assert.equal(headerOverlap(130.5, 101.25), 33.25);
});

test('a link right at the header bottom moves by just the gap', () => {
	assert.equal(headerOverlap(130, 130), 4);
	assert.equal(headerOverlap(130, 130, 6), 6);
});

test('a link clear of the header row does not move', () => {
	assert.equal(headerOverlap(130, 134), 0);
	assert.equal(headerOverlap(130, 200), 0);
	assert.equal(headerOverlap(130, 500, 4), 0);
});

test('a missing or broken measure does not move anything', () => {
	assert.equal(headerOverlap(NaN, 100), 0);
	assert.equal(headerOverlap(130, NaN), 0);
	assert.equal(headerOverlap(Infinity, 100), 0);
	assert.equal(headerOverlap(130, -Infinity), 0);
	assert.equal(headerOverlap(undefined, 100), 0);
	assert.equal(headerOverlap(130, 100, NaN), 0);
});
