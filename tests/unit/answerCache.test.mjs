import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ANSWERS_KEY, createAnswerCache, keptJson } from '../../src/lib/answerCache.js';

// A clock the tests move by hand.
function clock(start = 1000) {
	let time = start;
	return {
		now: () => time,
		advance: (ms) => {
			time += ms;
		}
	};
}

const URL_A = '/api/stats/summary?semester_id=4';
const URL_B = '/api/stats/summary?semester_id=4&user_id=3';

test('a key never set gives undefined', () => {
	const answers = createAnswerCache();
	assert.equal(answers.get(URL_A), undefined);
});

test('a key set a moment ago gives an equal answer', () => {
	const time = clock();
	const answers = createAnswerCache({ now: time.now });
	answers.set(URL_A, { total_plays: 1268, filters: { semester_id: 4 } });
	time.advance(5000);
	assert.deepEqual(answers.get(URL_A), { total_plays: 1268, filters: { semester_id: 4 } });
});

test('an answer is kept for exactly ttl ms and gone 1 ms later', () => {
	const time = clock();
	const answers = createAnswerCache({ ttl: 120000, now: time.now });
	answers.set(URL_A, { total_plays: 3 });
	time.advance(120000);
	assert.deepEqual(answers.get(URL_A), { total_plays: 3 });
	time.advance(1);
	assert.equal(answers.get(URL_A), undefined);
});

test('the default ttl is 2 minutes', () => {
	const time = clock();
	const answers = createAnswerCache({ now: time.now });
	answers.set(URL_A, { total_plays: 3 });
	time.advance(120000);
	assert.deepEqual(answers.get(URL_A), { total_plays: 3 });
	time.advance(1);
	assert.equal(answers.get(URL_A), undefined);
});

test('an expired answer stays gone even if the clock went back', () => {
	const time = clock();
	const answers = createAnswerCache({ ttl: 100, now: time.now });
	answers.set(URL_A, 1);
	time.advance(101);
	assert.equal(answers.get(URL_A), undefined);
	time.advance(-101);
	assert.equal(answers.get(URL_A), undefined);
});

test('changing a returned answer does not change a later get', () => {
	const answers = createAnswerCache();
	answers.set(URL_A, {
		results: [
			{ name: 'B', count: 1 },
			{ name: 'A', count: 2 }
		]
	});
	const first = answers.get(URL_A);
	first.results.sort((a, b) => b.count - a.count);
	first.results.push({ name: 'C', count: 9 });
	assert.deepEqual(answers.get(URL_A), {
		results: [
			{ name: 'B', count: 1 },
			{ name: 'A', count: 2 }
		]
	});
});

test('changing the object passed to set does not change a later get', () => {
	const answers = createAnswerCache();
	const answer = { total_plays: 5, filters: { semester_id: 4 } };
	answers.set(URL_A, answer);
	answer.total_plays = 0;
	answer.filters.semester_id = 1;
	assert.deepEqual(answers.get(URL_A), { total_plays: 5, filters: { semester_id: 4 } });
});

test('each key keeps its own answer', () => {
	const answers = createAnswerCache();
	answers.set(URL_A, { total_plays: 5 });
	answers.set(URL_B, { total_plays: 2 });
	assert.deepEqual(answers.get(URL_A), { total_plays: 5 });
	assert.deepEqual(answers.get(URL_B), { total_plays: 2 });
});

test('past max keys the oldest is dropped and the newest kept', () => {
	const answers = createAnswerCache({ max: 2 });
	answers.set('a', 1);
	answers.set('b', 2);
	answers.set('c', 3);
	assert.equal(answers.get('a'), undefined);
	assert.equal(answers.get('b'), 2);
	assert.equal(answers.get('c'), 3);
});

test('setting a key again makes it the newest for max', () => {
	const answers = createAnswerCache({ max: 2 });
	answers.set('a', 1);
	answers.set('b', 2);
	answers.set('a', 10);
	answers.set('c', 3);
	assert.equal(answers.get('b'), undefined);
	assert.equal(answers.get('a'), 10);
	assert.equal(answers.get('c'), 3);
});

test('setting a key again refreshes its time', () => {
	const time = clock();
	const answers = createAnswerCache({ ttl: 1000, now: time.now });
	answers.set(URL_A, { total_plays: 1 });
	time.advance(800);
	answers.set(URL_A, { total_plays: 2 });
	time.advance(800);
	assert.deepEqual(answers.get(URL_A), { total_plays: 2 });
	time.advance(201);
	assert.equal(answers.get(URL_A), undefined);
});

test('clear forgets every answer', () => {
	const answers = createAnswerCache();
	answers.set(URL_A, { total_plays: 1 });
	answers.set(URL_B, { total_plays: 2 });
	answers.set('/api/stats/composers?composer_id=15', { results: [] });
	answers.clear();
	assert.equal(answers.get(URL_A), undefined);
	assert.equal(answers.get(URL_B), undefined);
	assert.equal(answers.get('/api/stats/composers?composer_id=15'), undefined);
});

test('an answer set after clear is kept, and max still counts from empty', () => {
	const answers = createAnswerCache({ max: 2 });
	answers.set('a', 1);
	answers.set('b', 2);
	answers.clear();
	answers.set('c', 3);
	answers.set(URL_A, { total_plays: 4 });
	assert.equal(answers.get('c'), 3);
	assert.deepEqual(answers.get(URL_A), { total_plays: 4 });
	assert.equal(answers.get('a'), undefined);
});

test('ANSWERS_KEY is a non-empty string', () => {
	assert.equal(typeof ANSWERS_KEY, 'string');
	assert.ok(ANSWERS_KEY.length > 0);
});

// A fetch stand-in that answers from a list of [status, body] and counts its calls.
function server(...answers) {
	const asked = [];
	return {
		asked,
		fetch: async (url) => {
			asked.push(url);
			const [status, body] = answers[Math.min(asked.length, answers.length) - 1];
			return { ok: status >= 200 && status < 300, status, json: async () => structuredClone(body) };
		}
	};
}
const SEMESTERS = [{ id: 1, year: 2025, semester_num: 2 }];

test('keptJson asks the server once, then answers from the cache without asking', async () => {
	const answers = createAnswerCache();
	const host = server([200, SEMESTERS]);
	assert.deepEqual(await keptJson(answers, '/api/semester', host.fetch), SEMESTERS);
	assert.deepEqual(await keptJson(answers, '/api/semester', host.fetch), SEMESTERS);
	assert.deepEqual(host.asked, ['/api/semester']);
});

test('keptJson keys by URL: another URL asks again', async () => {
	const answers = createAnswerCache();
	const host = server([200, []]);
	await keptJson(answers, '/api/catalog/duplicates?kind=composer', host.fetch);
	await keptJson(answers, '/api/catalog/duplicates?kind=music', host.fetch);
	assert.equal(host.asked.length, 2);
});

test('keptJson throws on a failed answer and does not keep it: the next call asks again', async () => {
	const answers = createAnswerCache();
	const host = server([502, null], [200, SEMESTERS]);
	await assert.rejects(keptJson(answers, '/api/semester', host.fetch), /502/);
	assert.equal(answers.get('/api/semester'), undefined);
	assert.deepEqual(await keptJson(answers, '/api/semester', host.fetch), SEMESTERS);
	assert.equal(host.asked.length, 2);
});

test('keptJson gives a copy: changing it leaves the kept answer as it was', async () => {
	const answers = createAnswerCache();
	const host = server([200, SEMESTERS]);
	const first = await keptJson(answers, '/api/semester', host.fetch);
	first.push({ id: 9 });
	assert.deepEqual(await keptJson(answers, '/api/semester', host.fetch), SEMESTERS);
});

test('keptJson asks again once the answer is older than the ttl', async () => {
	const time = clock();
	const answers = createAnswerCache({ now: time.now });
	const host = server([200, SEMESTERS]);
	await keptJson(answers, '/api/semester', host.fetch);
	time.advance(120001);
	await keptJson(answers, '/api/semester', host.fetch);
	assert.equal(host.asked.length, 2);
});

test('keptJson with no cache (outside 통계) always asks', async () => {
	const host = server([200, SEMESTERS]);
	assert.deepEqual(await keptJson(undefined, '/api/user/', host.fetch), SEMESTERS);
	assert.deepEqual(await keptJson(null, '/api/user/', host.fetch), SEMESTERS);
	assert.equal(host.asked.length, 2);
});
