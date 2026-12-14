import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	PAGE_SIZE,
	EXPORT_PAGE_SIZE,
	PLAY_CSV_HEADERS,
	readHistoryQuery,
	historyHref,
	workHistoryHref,
	targetHistoryHref,
	statHref,
	playsParams,
	clubPlaysParams,
	menteePlaysParams,
	wholePeriodPlaysParams,
	eraWidePlaysParams,
	scheduleWidePlaysParams,
	scheduleWideLabel,
	requestedWidePlaysParams,
	cdSearchPlaysParams,
	appendPage,
	targetLookup,
	targetName,
	targetText,
	historyFileTags,
	eraText,
	drillWorkTargets,
	sessionText,
	weekdayOfDate,
	workText,
	workParts,
	playWorkHref,
	performersText,
	performerEntries,
	recordingParts,
	recordingHref,
	jigiNames,
	jigiEntries,
	jigiHistoryHref,
	jigiText,
	fetchAllPlays,
	playCsvRow,
	historyPeriod,
	bucketHistoryLinks,
	eraHistoryLinks,
	SHOW_ALL_LIMIT,
	partialPrintText,
	emptyListText,
	weekdayText,
	slotText,
	ORDER_OLDEST
} from '../../src/lib/playHistory.js';

const read = (search) => readHistoryQuery(new URLSearchParams(search));
const DEFAULT = {
	period: 'current',
	start: '',
	end: '',
	q: '',
	userId: null,
	includeMentees: false,
	requested: '',
	targets: []
};
const CURRENT_RANGE = { start: '2026-09-01', end: '2026-10-27' };
const params = (filter, offset) =>
	Object.fromEntries(playsParams({ ...DEFAULT, ...filter }, CURRENT_RANGE, offset));

test('no parameters read as the defaults, and the defaults write nothing', () => {
	assert.deepEqual(read(''), DEFAULT);
	assert.equal(historyHref(DEFAULT), '/stat/history');
});

test('a linked filter is read back', () => {
	assert.deepEqual(
		read(
			'semester_id=3&q=%EB%B8%8C%EB%9E%8C%EC%8A%A4&user_id=12&include_mentees=true&requested=false'
		),
		{
			...DEFAULT,
			period: '3',
			q: '브람스',
			userId: '12',
			includeMentees: true,
			requested: 'false'
		}
	);
	assert.deepEqual(read('start=2025-03-01&end=2025-06-30'), {
		...DEFAULT,
		period: 'custom',
		start: '2025-03-01',
		end: '2025-06-30'
	});
	assert.equal(read('period=all').period, 'all');
});

test('invalid values are ignored', () => {
	assert.deepEqual(read('user_id=0&requested=yes&semester_id=x&start=2025-02-30'), DEFAULT);
	assert.equal(read('user_id=12abc').userId, null);
	assert.equal(read('user_id=99999999999999999999').userId, null);
	assert.equal(read('q=%20%20').q, '');
	// 견습 포함은 지기가 있을 때만
	assert.equal(read('include_mentees=true').includeMentees, false);
	assert.equal(read('user_id=3&include_mentees=1').includeMentees, false);
});

test('what is written reads back the same', () => {
	const filters = [
		{ ...DEFAULT, period: '4', q: '첼로 소나타', requested: 'true' },
		{ ...DEFAULT, period: 'all', userId: '2', includeMentees: true },
		{ ...DEFAULT, period: 'custom', start: '2025-03-01', end: '' },
		{ ...DEFAULT, q: 'a&b=c #1' }
	];
	for (const filter of filters) {
		const href = historyHref(filter);
		assert.ok(href.startsWith('/stat/history?'), href);
		assert.deepEqual(read(new URL(href, 'http://x').search), filter);
	}
});

test('a 시대 is read only when it is one of the six', () => {
	assert.equal(read('era=%EB%B0%94%EB%A1%9C%ED%81%AC').era, '바로크');
	assert.equal(read('era=미상').era, '미상');
	for (const era of ['중세', '고전', '낭만', '근현대']) assert.equal(read(`era=${era}`).era, era);
	// 틀린 값은 모든 시대로 읽는다: 백엔드는 그런 era 에 400 을 준다.
	for (const bad of ['era=baroque', 'era=20세기', 'era=%20바로크', 'era=바로크%20', 'era=', ''])
		assert.equal(read(bad).era, undefined, bad);
	assert.deepEqual(read('era=baroque&semester_id=4'), { ...DEFAULT, period: '4' });
});

test('historyHref writes the 시대 only when one is chosen, and reads it back', () => {
	assert.equal(historyHref({ ...DEFAULT, era: '' }), '/stat/history');
	assert.equal(historyHref({ ...DEFAULT, era: undefined }), '/stat/history');
	const filter = {
		...DEFAULT,
		period: '4',
		userId: '2',
		requested: 'true',
		era: '미상',
		targets: [{ param: 'player_id', id: '5' }]
	};
	const href = historyHref(filter);
	assert.equal(new URL(href, 'http://x').searchParams.get('era'), '미상');
	assert.deepEqual(read(new URL(href, 'http://x').search), filter);
	assert.equal(
		historyHref({ ...DEFAULT, period: 'all', era: '바로크' }),
		`/stat/history?period=all&era=${encodeURIComponent('바로크')}`
	);
});

test('the 시대 is sent to plays/ and kept by every count beside the list', () => {
	const filter = { ...DEFAULT, period: '3', userId: '7', era: '바로크' };
	assert.equal(params(filter).era, '바로크');
	assert.equal(params(filter, 50).era, '바로크');
	assert.equal('era' in params({ ...filter, era: '' }), false);
	assert.equal('era' in params({ ...filter, era: undefined }), false);
	assert.equal(Object.fromEntries(clubPlaysParams(filter, CURRENT_RANGE)).era, '바로크');
	assert.equal(Object.fromEntries(menteePlaysParams(filter, CURRENT_RANGE)).era, '바로크');
	assert.equal(Object.fromEntries(wholePeriodPlaysParams(filter, CURRENT_RANGE)).era, '바로크');
	assert.deepEqual(Object.fromEntries(wholePeriodPlaysParams(filter, CURRENT_RANGE)), {
		user_id: '7',
		era: '바로크',
		limit: '1'
	});
});

test('each 시대 of 시대별 분포 links to its plays in the same period and 지기', () => {
	const filter = { ...DEFAULT, period: '12', userId: '2', includeMentees: true };
	const eras = { labels: ['바로크', '고전', '미상'], values: [142, 30, 9] };
	const links = eraHistoryLinks(filter, eras);
	assert.equal(links.length, 3);
	assert.equal(
		links[0],
		`/stat/history?semester_id=12&user_id=2&include_mentees=true&era=${encodeURIComponent('바로크')}`
	);
	// 링크는 선곡 기록이 읽는 그대로다: 같은 기간·지기에 그 시대 하나.
	eras.labels.forEach((era, i) =>
		assert.deepEqual(read(new URL(links[i], 'http://x').search), { ...filter, era })
	);
	assert.deepEqual(eraHistoryLinks({ ...DEFAULT, period: 'all' }, eras), [
		`/stat/history?period=all&era=${encodeURIComponent('바로크')}`,
		`/stat/history?period=all&era=${encodeURIComponent('고전')}`,
		`/stat/history?period=all&era=${encodeURIComponent('미상')}`
	]);
});

test('the 표로 보기 links follow the rows, and a 시대 not played in the period has none', () => {
	const eras = { labels: ['고전', '바로크'], values: [5, 0] };
	// 표의 행(mixTable): 지난 학기에만 있는 낭만이 끼어 차트와 순서가 다르다.
	const links = eraHistoryLinks({ ...DEFAULT, period: '4' }, eras, ['낭만', '고전', '바로크']);
	assert.deepEqual(links, [
		null,
		`/stat/history?semester_id=4&era=${encodeURIComponent('고전')}`,
		null
	]);
	// 선곡 기록이 모든 시대로 읽을 라벨은 링크하지 않는다(총 N곡이 달라진다).
	assert.deepEqual(eraHistoryLinks(DEFAULT, { labels: ['기타'], values: [3] }), [null]);
	assert.deepEqual(eraHistoryLinks(DEFAULT, null), []);
	assert.deepEqual(eraHistoryLinks(DEFAULT, undefined, ['바로크']), []);
});

test('a target link opens without a 시대', () => {
	assert.equal(
		targetHistoryHref('composer_id', 4, 'all'),
		'/stat/history?period=all&composer_id=4'
	);
	assert.equal(read(new URL(workHistoryHref(20), 'http://x').search).era, undefined);
});

test('오래된 순 is read only from order=oldest; anything else reads as 최근 순', () => {
	assert.equal(ORDER_OLDEST, 'oldest');
	assert.equal(read('order=oldest').order, 'oldest');
	assert.deepEqual(read('order=oldest&music_id=12'), {
		...DEFAULT,
		order: 'oldest',
		targets: [{ param: 'music_id', id: '12' }]
	});
	// 틀린 값은 최근 순으로 읽는다: 백엔드는 그런 order 에 400 을 준다.
	for (const other of [
		'',
		'order=',
		'order=newest',
		'order=asc',
		'order=OLDEST',
		'order=%20oldest'
	])
		assert.equal(read(other).order ?? '', '', other);
	assert.deepEqual(read('order=asc&semester_id=3'), { ...DEFAULT, period: '3' });
});

test('historyHref writes order=oldest only for 오래된 순, and reads it back', () => {
	assert.equal(historyHref({ ...DEFAULT, order: '' }), '/stat/history');
	assert.equal(historyHref({ ...DEFAULT, order: undefined }), '/stat/history');
	assert.equal(historyHref({ ...DEFAULT, order: 'newest' }), '/stat/history');
	assert.equal(historyHref({ ...DEFAULT, order: 'oldest' }), '/stat/history?order=oldest');
	const filter = {
		...DEFAULT,
		period: '3',
		q: '브람스',
		userId: '2',
		includeMentees: true,
		requested: 'false',
		era: '낭만',
		order: 'oldest',
		targets: [{ param: 'music_id', id: '12' }]
	};
	const href = historyHref(filter);
	assert.equal(new URL(href, 'http://x').searchParams.get('order'), 'oldest');
	assert.deepEqual(read(new URL(href, 'http://x').search), filter);
	assert.equal(
		historyHref({ ...DEFAULT, period: '3', order: 'oldest', targets: filter.targets }),
		'/stat/history?semester_id=3&music_id=12&order=oldest'
	);
});

test('plays/ gets order=oldest on every page, and no order for 최근 순', () => {
	const filter = {
		...DEFAULT,
		period: '3',
		order: 'oldest',
		targets: [{ param: 'music_id', id: '12' }]
	};
	assert.deepEqual(params(filter), {
		semester_id: '3',
		music_id: '12',
		order: 'oldest',
		limit: '50'
	});
	assert.equal(params(filter, 50).order, 'oldest');
	assert.equal(params(filter, 50).offset, '50');
	const page = Object.fromEntries(playsParams(filter, CURRENT_RANGE, 100, EXPORT_PAGE_SIZE));
	assert.deepEqual([page.order, page.offset, page.limit], ['oldest', '100', '100']);
	for (const order of ['', undefined, 'newest', 'asc'])
		assert.equal('order' in params({ ...filter, order }), false, String(order));
});

test('the counts beside the list never send order: the count is the same either way', () => {
	const filter = { ...DEFAULT, period: '3', userId: '7', era: '바로크', order: 'oldest' };
	const club = clubPlaysParams(filter, CURRENT_RANGE);
	const mentee = menteePlaysParams(filter, CURRENT_RANGE);
	const whole = wholePeriodPlaysParams(filter, CURRENT_RANGE);
	for (const query of [club, mentee, whole]) assert.equal(query.has('order'), false, String(query));
	// 최근 순의 것과 글자까지 같다: 순서만 바꾸면 기억한 수(answerCache)를 그대로 쓴다.
	const newest = { ...filter, order: '' };
	assert.equal(String(club), String(clubPlaysParams(newest, CURRENT_RANGE)));
	assert.equal(String(mentee), String(menteePlaysParams(newest, CURRENT_RANGE)));
	assert.equal(String(whole), String(wholePeriodPlaysParams(newest, CURRENT_RANGE)));
	// 목록 자체는 순서를 보낸다.
	assert.equal(playsParams(filter, CURRENT_RANGE).get('order'), 'oldest');
});

test('the links inside 선곡 기록 keep 오래된 순; the links to other pages do not', () => {
	const view = {
		...DEFAULT,
		period: 'all',
		q: '협주곡',
		order: 'oldest',
		targets: [{ param: 'composer_id', id: '4' }]
	};
	const play = {
		music_id: 20,
		music_title: '협주곡',
		player_names: ['피아노: 가상 피아니스트'],
		player_ids: [41],
		conductor_name: '가상 지휘자',
		conductor_id: 9
	};
	assert.equal(playWorkHref(play, view), '/stat/history?period=all&music_id=20&order=oldest');
	assert.deepEqual(
		performerEntries(play, view).map((entry) => entry.href),
		[
			'/stat/history?period=all&player_id=41&order=oldest',
			'/stat/history?period=all&conductor_id=9&order=oldest'
		]
	);
	const users = [{ id: 3, name: '가상일' }];
	const jigi = jigiHistoryHref('가상일', false, users, view);
	assert.equal(read(new URL(jigi, 'http://x').search).order, 'oldest');
	assert.equal(read(new URL(jigi, 'http://x').search).userId, '3');
	// 최근 순이면 어느 링크에도 order 가 없다.
	const newest = { ...view, order: '' };
	assert.equal(playWorkHref(play, newest), '/stat/history?period=all&music_id=20');
	assert.equal(jigiHistoryHref('가상일', false, users, newest).includes('order'), false);
	// 통계로 가는 링크와 다른 페이지의 선곡 기록 링크는 순서를 잇지 않는다.
	assert.equal(statHref(view), '/stat?period=all');
	assert.equal(read(new URL(workHistoryHref(20), 'http://x').search).order, undefined);
});

test('eraText names 미상 as 시대 미상 and the others by their name', () => {
	assert.equal(eraText('미상'), '시대 미상');
	assert.equal(eraText('바로크'), '바로크');
	assert.equal(eraText('근현대'), '근현대');
});

test('the written URL trims the search and drops mentees without a 지기', () => {
	assert.equal(
		historyHref({ ...DEFAULT, q: '  브람스 ', includeMentees: true }),
		'/stat/history?q=%EB%B8%8C%EB%9E%8C%EC%8A%A4'
	);
});

test('the 통계 link keeps the period, the 지기, the 시대 and 신청곡, not the search', () => {
	assert.equal(statHref(DEFAULT), '/stat');
	assert.equal(
		statHref({
			...DEFAULT,
			period: '3',
			q: 'x',
			requested: 'true',
			userId: '7',
			includeMentees: true
		}),
		'/stat?semester_id=3&scope=individual&user_id=7&include_mentees=true&requested=true'
	);
	assert.equal(statHref({ ...DEFAULT, period: 'all' }), '/stat?period=all');
});

test("the 통계 link keeps the list's 시대 and 신청곡, and drops a wrong one", () => {
	const statParams = (filter) => {
		const href = statHref({ ...DEFAULT, ...filter });
		return Object.fromEntries(new URL(href, 'http://x').searchParams);
	};
	assert.deepEqual(statParams({ era: '바로크' }), { era: '바로크' });
	assert.equal(statHref({ ...DEFAULT, era: '바로크' }), '/stat?era=%EB%B0%94%EB%A1%9C%ED%81%AC');
	assert.deepEqual(statParams({ era: '미상' }), { era: '미상' });
	assert.deepEqual(statParams({ requested: 'false' }), { requested: 'false' });
	// 시대·신청곡은 기간과 지기 뒤에 온다.
	assert.equal(
		statHref({ ...DEFAULT, period: 'all', userId: '7', era: '고전', requested: 'false' }),
		'/stat?period=all&scope=individual&user_id=7&era=%EA%B3%A0%EC%A0%84&requested=false'
	);
	// 모든 시대('')와 신청곡 포함('')은 URL에 남기지 않고, 틀린 값은 통계에 넘기지 않는다.
	assert.deepEqual(statParams({ era: '', requested: '' }), {});
	assert.deepEqual(statParams({ era: 'nope', requested: 'maybe' }), {});
	assert.deepEqual(statParams({ era: 'nope', requested: 'true' }), { requested: 'true' });
});

test("the 통계 link keeps the list's 요일 and drops a wrong 요일", () => {
	const statParams = (filter) => {
		const href = statHref({ ...DEFAULT, ...filter });
		return Object.fromEntries(new URL(href, 'http://x').searchParams);
	};
	assert.equal(
		statHref({ ...DEFAULT, period: '3', weekday: '5' }),
		'/stat?semester_id=3&weekday=5'
	);
	assert.deepEqual(statParams({ weekday: '0' }), { weekday: '0' });
	// 요일은 시대·신청곡 뒤에 온다.
	assert.equal(
		statHref({ ...DEFAULT, period: 'all', era: '고전', requested: 'true', weekday: '6' }),
		'/stat?period=all&era=%EA%B3%A0%EC%A0%84&requested=true&weekday=6'
	);
	// 모든 요일('')과 틀린 값은 쓰지 않는다.
	for (const weekday of ['', '9', '7', '월', '1.5']) {
		assert.deepEqual(statParams({ weekday }), {}, weekday);
	}
});

test("the 통계 link keeps the list's 타임 (통계's 타임 select) and drops a wrong 타임", () => {
	const statParams = (filter) => {
		const href = statHref({ ...DEFAULT, ...filter });
		return Object.fromEntries(new URL(href, 'http://x').searchParams);
	};
	assert.equal(statHref({ ...DEFAULT, period: '3', slot: '3' }), '/stat?semester_id=3&slot=3');
	assert.deepEqual(statParams({ slot: '24' }), { slot: '24' });
	// 타임은 요일 뒤에 온다.
	assert.equal(
		statHref({ ...DEFAULT, period: 'all', era: '고전', weekday: '5', slot: '3' }),
		'/stat?period=all&era=%EA%B3%A0%EC%A0%84&weekday=5&slot=3'
	);
	// 타임이 없으면 slot 키도 없다. 모든 타임('')과 틀린 값은 쓰지 않는다.
	assert.equal(
		new URL(statHref({ ...DEFAULT, weekday: '5' }), 'http://x').searchParams.has('slot'),
		false
	);
	for (const slot of ['', '0', '03', '25', '1.5', '3타임', undefined]) {
		assert.deepEqual(statParams({ slot }), {}, String(slot));
	}
});

test('plays/ gets the period as dates or a 학기', () => {
	assert.deepEqual(params({}), { ...CURRENT_RANGE, limit: String(PAGE_SIZE) });
	assert.deepEqual(params({ period: 'all' }), { limit: '50' });
	assert.deepEqual(params({ period: '3' }), { semester_id: '3', limit: '50' });
	assert.deepEqual(params({ period: 'custom', start: '', end: '2025-06-30' }), {
		end: '2025-06-30',
		limit: '50'
	});
});

test('plays/ gets the search, the 지기 and 신청곡, and the offset after the first page', () => {
	assert.deepEqual(
		params(
			{ period: 'all', q: ' 첼로 ', userId: '2', includeMentees: true, requested: 'false' },
			100
		),
		{
			q: '첼로',
			loose: 'true',
			user_id: '2',
			include_mentees: 'true',
			requested: 'false',
			limit: '50',
			offset: '100'
		}
	);
	assert.deepEqual(params({ period: 'all', includeMentees: true }, 0), { limit: '50' });
});

test('a search also finds every spelling (loose=true), and only a search', () => {
	assert.deepEqual(params({ period: 'all', q: ' JS Bach ' }), {
		q: 'JS Bach',
		loose: 'true',
		limit: '50'
	});
	assert.equal(params({ period: '3', q: 'J.S. Bach' }, 50).loose, 'true');
	for (const q of ['', '   ']) {
		const p = params({ period: 'all', q, userId: '2' });
		assert.equal('q' in p, false, JSON.stringify(q));
		assert.equal('loose' in p, false, JSON.stringify(q));
	}
});

test('every count beside a searched list keeps loose=true, so they count the same plays', () => {
	const filter = { ...DEFAULT, period: '3', q: ' JS Bach ', userId: '7' };
	for (const query of [
		clubPlaysParams(filter, CURRENT_RANGE),
		menteePlaysParams(filter, CURRENT_RANGE),
		wholePeriodPlaysParams(filter, CURRENT_RANGE)
	]) {
		assert.equal(query.get('q'), 'JS Bach');
		assert.equal(query.get('loose'), 'true');
	}
	const unsearched = { ...filter, q: '' };
	for (const query of [
		clubPlaysParams(unsearched, CURRENT_RANGE),
		menteePlaysParams(unsearched, CURRENT_RANGE),
		wholePeriodPlaysParams(unsearched, CURRENT_RANGE)
	])
		assert.equal(query.has('loose'), false);
});

test('the page URL never holds loose: it is always on', () => {
	const filter = { ...DEFAULT, period: 'all', q: 'JS Bach' };
	const href = historyHref(filter);
	assert.equal(href, '/stat/history?period=all&q=JS+Bach');
	assert.equal(new URL(href, 'http://x').searchParams.has('loose'), false);
	assert.deepEqual(read('period=all&q=JS+Bach&loose=true'), read('period=all&q=JS+Bach'));
	assert.equal('loose' in read('period=all&q=JS+Bach&loose=true'), false);
});

const whole = (filter) => {
	const p = wholePeriodPlaysParams({ ...DEFAULT, ...filter }, CURRENT_RANGE);
	return p && Object.fromEntries(p);
};

test('the 전체 기간 count asks nothing under 전체 기간', () => {
	assert.equal(whole({ period: 'all' }), null);
	assert.equal(whole({ period: 'all', q: '바흐', userId: '2', requested: 'true' }), null);
});

test('the 전체 기간 count asks one row of the same plays, without the 기간', () => {
	const targets = [
		{ param: 'composer_id', id: '4' },
		{ param: 'music_id', id: '20' },
		{ param: 'player_id', id: '12' }
	];
	const rest = { q: ' 첼로 ', userId: '7', includeMentees: true, requested: 'false', targets };
	const expected = {
		q: '첼로',
		loose: 'true',
		user_id: '7',
		include_mentees: 'true',
		requested: 'false',
		composer_id: '4',
		music_id: '20',
		player_id: '12',
		limit: '1'
	};
	for (const period of [
		{ period: '3' },
		{ period: 'current' },
		{ period: 'custom', start: '2025-03-01', end: '2025-06-30' }
	]) {
		const p = whole({ ...period, ...rest });
		assert.deepEqual(p, expected);
		// 전체 기간 목록과 다른 것은 limit 뿐이다(offset 은 없다).
		assert.deepEqual(p, { ...params({ ...rest, period: 'all' }), limit: '1' });
		for (const key of ['semester_id', 'start', 'end', 'offset']) assert.equal(key in p, false);
	}
	assert.deepEqual(whole({}), { limit: '1' });
	assert.deepEqual(whole({ period: '3', userId: '2' }), { user_id: '2', limit: '1' });
});

const club = (filter) => {
	const p = clubPlaysParams({ ...DEFAULT, ...filter }, CURRENT_RANGE);
	return p && Object.fromEntries(p);
};

test('the club count asks nothing under 전체 지기', () => {
	assert.equal(club({}), null);
	assert.equal(club({ period: 'all', q: '바흐', includeMentees: true }), null);
});

test('the club count asks one row of the same plays, without the 지기 or 견습', () => {
	assert.deepEqual(club({ period: 'all', userId: '2', includeMentees: true }), { limit: '1' });
	// 지기의 목록과 다른 것은 user_id·include_mentees 와 limit 뿐이다(offset 은 없다).
	const filter = {
		period: 'all',
		q: ' 첼로 ',
		userId: '2',
		includeMentees: true,
		requested: 'true'
	};
	const mine = params(filter);
	delete mine.user_id;
	delete mine.include_mentees;
	assert.deepEqual(club(filter), { ...mine, limit: '1' });
	assert.deepEqual(club(filter), { q: '첼로', loose: 'true', requested: 'true', limit: '1' });
});

test('the club count keeps the period: 이번 학기, a 학기 and 직접 지정', () => {
	assert.deepEqual(club({ userId: '2' }), { ...CURRENT_RANGE, limit: '1' });
	assert.deepEqual(club({ period: '3', userId: '2' }), { semester_id: '3', limit: '1' });
	assert.deepEqual(
		club({ period: 'custom', start: '2025-03-01', end: '2025-06-30', userId: '2' }),
		{ start: '2025-03-01', end: '2025-06-30', limit: '1' }
	);
});

test('the club count keeps every id filter as the list sends it', () => {
	const targets = [
		{ param: 'composer_id', id: '4' },
		{ param: 'music_id', id: '20' },
		{ param: 'player_id', id: '12' },
		{ param: 'conductor_id', id: '3' },
		{ param: 'orchestra_id', id: '5' }
	];
	const filter = { period: '3', userId: '7', requested: 'false', targets };
	const mine = params(filter);
	delete mine.user_id;
	assert.deepEqual(club(filter), { ...mine, limit: '1' });
	for (const { param, id } of targets) assert.equal(club(filter)[param], id);
	assert.equal(club(filter).semester_id, '3');
	assert.equal(club(filter).requested, 'false');
});

const mentee = (filter) => {
	const p = menteePlaysParams({ ...DEFAULT, ...filter }, CURRENT_RANGE);
	return p && Object.fromEntries(p);
};

test('the 견습 count asks nothing under 전체 지기 or with 견습 포함 on', () => {
	assert.equal(mentee({}), null);
	assert.equal(mentee({ period: 'all', q: '바흐', requested: 'true' }), null);
	assert.equal(mentee({ userId: '2', includeMentees: true }), null);
	assert.equal(mentee({ period: '3', userId: '2', includeMentees: true, q: '바흐' }), null);
});

test('the 견습 count asks one row of the same plays, with 견습 포함', () => {
	const targets = [
		{ param: 'composer_id', id: '4' },
		{ param: 'music_id', id: '20' }
	];
	const filter = { period: '3', q: ' 첼로 ', userId: '7', requested: 'true', targets };
	// 견습 포함을 켠 목록과 다른 것은 limit 뿐이다(offset 은 없다).
	assert.deepEqual(mentee(filter), {
		...params({ ...filter, includeMentees: true }),
		limit: '1'
	});
	assert.deepEqual(mentee(filter), {
		semester_id: '3',
		q: '첼로',
		loose: 'true',
		user_id: '7',
		include_mentees: 'true',
		requested: 'true',
		composer_id: '4',
		music_id: '20',
		limit: '1'
	});
	assert.deepEqual(mentee({ userId: '2' }), {
		...CURRENT_RANGE,
		user_id: '2',
		include_mentees: 'true',
		limit: '1'
	});
	assert.deepEqual(
		mentee({ period: 'custom', start: '2025-03-01', end: '2025-06-30', userId: '2' }),
		{ start: '2025-03-01', end: '2025-06-30', user_id: '2', include_mentees: 'true', limit: '1' }
	);
	assert.deepEqual(mentee({ period: 'all', userId: '2' }), {
		user_id: '2',
		include_mentees: 'true',
		limit: '1'
	});
});

test('an id filter from the drill-down is read, written and sent to plays/', () => {
	const composer = { param: 'composer_id', id: '4' };
	assert.deepEqual(read('composer_id=4').targets, [composer]);
	assert.deepEqual(read('player_id=12').targets, [{ param: 'player_id', id: '12' }]);
	assert.deepEqual(read('conductor_id=3').targets, [{ param: 'conductor_id', id: '3' }]);
	assert.deepEqual(read('orchestra_id=5').targets, [{ param: 'orchestra_id', id: '5' }]);
	// 곡 하나(표기 정리의 곡 행에서).
	const work = { param: 'music_id', id: '20' };
	assert.deepEqual(read('music_id=20').targets, [work]);
	assert.equal(
		historyHref({ ...DEFAULT, period: 'all', targets: [work] }),
		'/stat/history?period=all&music_id=20'
	);
	assert.deepEqual(params({ period: 'all', targets: [work] }), { music_id: '20', limit: '50' });
	// 통계 패널의 링크 그대로: 기간, 지기, id 필터(limit 은 없다).
	const linked = {
		...DEFAULT,
		period: '3',
		userId: '2',
		includeMentees: true,
		targets: [{ param: 'conductor_id', id: '9' }]
	};
	const href = historyHref(linked);
	assert.equal(href, '/stat/history?semester_id=3&user_id=2&include_mentees=true&conductor_id=9');
	assert.deepEqual(read(new URL(href, 'http://x').search), linked);
	assert.deepEqual(params({ period: 'all', targets: [composer] }), {
		composer_id: '4',
		limit: '50'
	});
	assert.deepEqual(params({ period: 'all', q: 'x', targets: [composer] }, 50), {
		q: 'x',
		loose: 'true',
		composer_id: '4',
		limit: '50',
		offset: '50'
	});
	// 통계로 돌아가는 링크에는 남기지 않는다.
	assert.equal(statHref({ ...DEFAULT, targets: [composer] }), '/stat');
});

test('invalid or unknown id filters are ignored', () => {
	for (const search of [
		'composer_id=0',
		'player_id=x',
		'orchestra_id=-1',
		'music_id=0',
		'time_id=3'
	])
		assert.deepEqual(read(search).targets, [], search);
	assert.deepEqual(read('composer_id=abc&player_id=7').targets, [{ param: 'player_id', id: '7' }]);
	assert.equal(
		historyHref({ ...DEFAULT, targets: [{ param: 'time_id', id: '3' }] }),
		'/stat/history'
	);
	assert.equal(historyHref({ ...DEFAULT, targets: [] }), '/stat/history');
	assert.equal(historyHref({ ...DEFAULT, targets: undefined }), '/stat/history');
});

test('several id filters are all kept, in a fixed order, and all sent to plays/', () => {
	const player = { param: 'player_id', id: '12' };
	const work = { param: 'music_id', id: '20' };
	// plays/ 는 id 필터를 모두 맞는 선곡으로 거른다(AND).
	assert.deepEqual(read('music_id=20&player_id=12').targets, [player, work]);
	assert.deepEqual(read('orchestra_id=5&composer_id=4').targets, [
		{ param: 'composer_id', id: '4' },
		{ param: 'orchestra_id', id: '5' }
	]);
	assert.deepEqual(read('music_id=3&conductor_id=x').targets, [{ param: 'music_id', id: '3' }]);
	const filter = { ...DEFAULT, period: 'all', targets: [player, work] };
	const href = historyHref(filter);
	assert.equal(href, '/stat/history?period=all&player_id=12&music_id=20');
	assert.deepEqual(read(new URL(href, 'http://x').search), filter);
	assert.deepEqual(params({ period: 'all', targets: [player, work] }), {
		player_id: '12',
		music_id: '20',
		limit: '50'
	});
	// 알 수 없는 것은 빼고 나머지만 쓴다.
	assert.equal(
		historyHref({ ...DEFAULT, targets: [{ param: 'time_id', id: '3' }, work] }),
		'/stat/history?music_id=20'
	);
});

test('a work in the drill-down panel opens its plays with the panel target, or alone for a 작곡가', () => {
	assert.deepEqual(drillWorkTargets({ param: 'player_id', id: 12 }, 20), [
		{ param: 'player_id', id: '12' },
		{ param: 'music_id', id: '20' }
	]);
	assert.deepEqual(drillWorkTargets({ param: 'conductor_id', id: 9 }, '7'), [
		{ param: 'conductor_id', id: '9' },
		{ param: 'music_id', id: '7' }
	]);
	assert.deepEqual(drillWorkTargets({ param: 'orchestra_id', id: 5 }, 7)[0], {
		param: 'orchestra_id',
		id: '5'
	});
	// 곡의 작곡가는 하나뿐이다.
	assert.deepEqual(drillWorkTargets({ param: 'composer_id', id: 4 }, 20), [
		{ param: 'music_id', id: '20' }
	]);
	const href = historyHref({
		...DEFAULT,
		period: '3',
		userId: '2',
		targets: drillWorkTargets({ param: 'player_id', id: 12 }, 20)
	});
	assert.equal(href, '/stat/history?semester_id=3&user_id=2&player_id=12&music_id=20');
});

test('the target name is looked up by id in its own ranking', () => {
	assert.equal(targetLookup(null), null);
	assert.equal(targetLookup({ param: 'time_id', id: '1' }), null);
	const lookup = targetLookup({ param: 'player_id', id: '12' });
	assert.equal(lookup.endpoint, 'soloists');
	assert.equal(lookup.params.toString(), 'player_id=12&limit=100');
	assert.equal(targetLookup({ param: 'composer_id', id: '4' }).endpoint, 'composers');
	assert.equal(targetLookup({ param: 'conductor_id', id: '4' }).endpoint, 'conductors');
	assert.equal(targetLookup({ param: 'orchestra_id', id: '4' }).endpoint, 'orchestras');
	const workLookup = targetLookup({ param: 'music_id', id: '20' });
	assert.equal(workLookup.endpoint, 'works');
	assert.equal(workLookup.params.toString(), 'music_id=20&limit=100');

	const target = { param: 'player_id', id: '12' };
	// 같은 이름의 다른 사람이 앞에 있어도 id 로 찾는다.
	const envelope = {
		items: [
			{ id: 3, name: '가상 첼리스트 (첼로)', count: 9 },
			{ id: null, name: '(미상)', count: 9 },
			{ id: 12, name: '가상 첼리스트 (첼로)', count: 9 }
		]
	};
	assert.equal(targetName(envelope, target), '가상 첼리스트 (첼로)');
	assert.equal(targetName({ items: [{ id: 3, name: '다른 사람', count: 1 }] }, target), null);
	assert.equal(targetName(null, target), null);
	assert.equal(targetText(target, '가상 첼리스트 (첼로)'), '연주자: 가상 첼리스트 (첼로)');
	assert.equal(targetText({ param: 'composer_id', id: '4' }, null), '작곡가 #4');
	const work = { param: 'music_id', id: '20' };
	const works = { items: [{ id: 20, name: '가상 작곡가 - 가상 서곡 Op. 12', count: 5 }] };
	assert.equal(targetText(work, targetName(works, work)), '곡: 가상 작곡가 - 가상 서곡 Op. 12');
	assert.equal(targetText(work, null), '곡 #20');
});

test('a next page that repeats rows (new plays shifted it) adds each play once', () => {
	const rows = [{ id: 9 }, { id: 8 }, { id: 7 }];
	assert.deepEqual(appendPage(rows, [{ id: 7 }, { id: 6 }, { id: 5 }]), [
		{ id: 9 },
		{ id: 8 },
		{ id: 7 },
		{ id: 6 },
		{ id: 5 }
	]);
	assert.deepEqual(appendPage([], [{ id: 1 }]), [{ id: 1 }]);
	assert.equal(rows.length, 3); // 받은 배열은 그대로
});

test('row texts', () => {
	const play = {
		id: 3,
		time_id: 2,
		date: '2024-03-06',
		time: 2,
		is_requested: true,
		music_title: '첼로 소나타 제1번',
		composer_name: '브람스',
		player_names: ['피아노: 가상 피아니스트', '첼로: 가상 첼리스트'],
		orchestra_name: '가상 오케스트라',
		conductor_name: '가상 지휘자',
		jigi_names: ['가상일', '가상이'],
		mentee_names: ['가상사']
	};
	assert.equal(sessionText(play), '2024-03-06(수) 2타임');
	assert.equal(workText(play), '브람스 - 첼로 소나타 제1번');
	assert.equal(
		performersText(play),
		'피아노: 가상 피아니스트 · 첼로: 가상 첼리스트 · 가상 오케스트라 · 지휘: 가상 지휘자'
	);
	assert.deepEqual(jigiNames(play), ['가상일', '가상이', '가상사(견습)']);
	assert.equal(jigiText(play), '가상일, 가상이, 가상사(견습)');
});

test('a play without music or performers still reads', () => {
	const bare = { id: 1, time_id: 1, date: '2026-10-23', time: 3, is_requested: false };
	assert.equal(workText(bare), '곡 정보 없음');
	assert.equal(performersText(bare), '');
	assert.deepEqual(jigiNames(bare), []);
	assert.equal(jigiText(bare), '');
	assert.equal(workText({ ...bare, music_title: '무제' }), '무제');
	assert.equal(performersText({ ...bare, player_names: [] }), '');
});

test('a play splits into a composer, linked by id, and a title', () => {
	const play = {
		id: 3,
		time_id: 2,
		date: '2024-03-06',
		time: 2,
		is_requested: false,
		composer_id: 7,
		composer_name: '브람스',
		music_title: '첼로 소나타 제1번'
	};
	const joined = (parts) => [parts.composer, parts.title].filter(Boolean).join(' - ');
	assert.deepEqual(workParts(play), {
		composer: '브람스',
		composerId: 7,
		title: '첼로 소나타 제1번'
	});
	assert.equal(joined(workParts(play)), workText(play));

	// No id, or not a usable one: the name stays plain text.
	for (const composer_id of [undefined, null, 0, -1, 1.5, '7', Number.MAX_SAFE_INTEGER + 1]) {
		assert.equal(workParts({ ...play, composer_id }).composerId, null, String(composer_id));
	}
	// An id without a name has nothing to link.
	assert.deepEqual(workParts({ ...play, composer_name: '' }), {
		composer: '',
		composerId: null,
		title: '첼로 소나타 제1번'
	});
	assert.deepEqual(workParts({ ...play, music_title: undefined }), {
		composer: '브람스',
		composerId: 7,
		title: ''
	});
	assert.equal(joined(workParts({ ...play, music_title: undefined })), '브람스');
	const bare = { id: 1, time_id: 1, date: '2026-10-23', time: 3, is_requested: false };
	assert.deepEqual(workParts(bare), { composer: '', composerId: null, title: '' });
});

test('the CSV export asks for the largest page plays/ allows', () => {
	assert.equal(EXPORT_PAGE_SIZE, 100);
	const exported = Object.fromEntries(
		playsParams({ ...DEFAULT, q: '현악' }, CURRENT_RANGE, 200, EXPORT_PAGE_SIZE)
	);
	assert.deepEqual(exported, {
		start: '2026-09-01',
		end: '2026-10-27',
		q: '현악',
		loose: 'true',
		limit: '100',
		offset: '200'
	});
	assert.equal(params({}).limit, String(PAGE_SIZE));
});

// 가짜 plays/: offset 부터 limit 개. shiftAt 번째 요청 앞에 새 선곡 하나가 맨 앞에 들어온다.
function fakePlays(total, { limit = 3, shiftAt = -1, emptyAt = -1 } = {}) {
	let plays = Array.from({ length: total }, (_, i) => ({ id: total - i }));
	const calls = [];
	const fetchPage = async (offset) => {
		calls.push(offset);
		if (calls.length - 1 === shiftAt) plays = [{ id: total + 1 }, ...plays];
		if (calls.length - 1 === emptyAt) return { count: plays.length, results: [] };
		return { count: plays.length, results: plays.slice(offset, offset + limit) };
	};
	return { fetchPage, calls };
}

test('the CSV export pages through every play once', async () => {
	const { fetchPage, calls } = fakePlays(7);
	const progress = [];
	const rows = await fetchAllPlays(fetchPage, (done, count) => progress.push([done, count]));
	assert.deepEqual(
		rows.map((r) => r.id),
		[7, 6, 5, 4, 3, 2, 1]
	);
	assert.deepEqual(calls, [0, 3, 6]);
	assert.deepEqual(progress, [
		[3, 7],
		[6, 7],
		[7, 7]
	]);
});

test('the CSV export keeps a play once when a new play shifts the pages', async () => {
	const { fetchPage, calls } = fakePlays(7, { shiftAt: 1 });
	const rows = await fetchAllPlays(fetchPage);
	// 두 번째 쪽은 3번 선곡부터가 아니라 다시 5번(밀린 자리)부터 온다.
	assert.deepEqual(
		rows.map((r) => r.id),
		[7, 6, 5, 4, 3, 2, 1]
	);
	assert.deepEqual(calls, [0, 3, 6]);
});

test('the CSV export stops at an empty page or with no plays', async () => {
	const early = fakePlays(7, { emptyAt: 1 });
	assert.deepEqual(
		(await fetchAllPlays(early.fetchPage)).map((r) => r.id),
		[7, 6, 5]
	);
	assert.deepEqual(early.calls, [0, 3]);
	const none = fakePlays(0);
	assert.deepEqual(await fetchAllPlays(none.fetchPage), []);
	assert.deepEqual(none.calls, [0]);
});

test('the CSV export fails as a whole when a page fails', async () => {
	let n = 0;
	const fetchPage = async (offset) => {
		if (++n === 2) throw new Error('plays 502');
		return { count: 6, results: [{ id: 6 - offset }, { id: 5 - offset }, { id: 4 - offset }] };
	};
	await assert.rejects(fetchAllPlays(fetchPage), /plays 502/);
});

test('a play is one CSV row, one column per header', () => {
	const play = {
		id: 3,
		time_id: 2,
		date: '2024-03-06',
		time: 2,
		is_requested: true,
		music_title: '첼로 소나타 제1번',
		music_semi_title: '2악장',
		composer_name: '브람스',
		player_names: ['피아노: 가상 피아니스트', '첼로: 가상 첼리스트'],
		orchestra_name: '가상 오케스트라',
		conductor_name: '가상 지휘자',
		jigi_names: ['가상일', '가상이'],
		mentee_names: ['가상사'],
		source: 'CD',
		cd_id: ' 1234 '
	};
	assert.deepEqual(PLAY_CSV_HEADERS, [
		'날짜',
		'타임',
		'작곡가',
		'곡',
		'세부 제목',
		'연주자',
		'오케스트라',
		'지휘자',
		'지기',
		'견습 지기',
		'신청곡',
		'음원 종류',
		'음반 번호',
		'요일',
		'첫 선곡'
	]);
	assert.equal(PLAY_CSV_HEADERS.length, 15);
	assert.deepEqual(playCsvRow(play), [
		'2024-03-06',
		2,
		'브람스',
		'첼로 소나타 제1번',
		'2악장',
		'피아노: 가상 피아니스트, 첼로: 가상 첼리스트',
		'가상 오케스트라',
		'가상 지휘자',
		'가상일, 가상이',
		'가상사',
		'O',
		'CD',
		'1234',
		'수',
		''
	]);
	const bare = { id: 1, time_id: 1, date: '2026-10-23', time: 3, is_requested: false };
	const row = playCsvRow(bare);
	assert.equal(row.length, PLAY_CSV_HEADERS.length);
	assert.deepEqual(
		row.map((cell) => cell ?? ''),
		['2026-10-23', 3, '', '', '', '', '', '', '', '', '', '', '', '금', '']
	);
	const undated = playCsvRow({ ...bare, date: '' });
	assert.equal(undated.length, PLAY_CSV_HEADERS.length);
	assert.equal(undated[0], '');
	assert.equal(undated.at(-2), '');
	assert.equal(undated.at(-1), '');
});

test('playCsvRow marks 첫 선곡 with O only when told true, not with the index map passes', () => {
	const play = { id: 1, time_id: 1, date: '2026-10-23', time: 3, is_requested: true };
	const marked = playCsvRow(play, true);
	assert.equal(marked.length, PLAY_CSV_HEADERS.length);
	assert.equal(marked.at(-1), 'O');
	assert.equal(marked[PLAY_CSV_HEADERS.indexOf('신청곡')], 'O');
	assert.equal(playCsvRow(play).at(-1), '');
	assert.equal(playCsvRow(play, false).at(-1), '');
	for (const first of [3, 1, 'true', 'O', {}]) assert.equal(playCsvRow(play, first).at(-1), '');
	// plays.map(playCsvRow) 이 넘기는 자리 번호(1, 2, …)는 표시가 아니다.
	const rows = [play, { ...play, id: 2 }, { ...play, id: 3 }].map(playCsvRow);
	assert.deepEqual(
		rows.map((row) => row.at(-1)),
		['', '', '']
	);
	for (const row of rows) assert.equal(row.length, PLAY_CSV_HEADERS.length);
});

test('sessionText names the 요일 of the play date, read as a calendar day', () => {
	const play = { id: 1, time_id: 1, date: '2024-03-06', time: 2, is_requested: false };
	assert.equal(sessionText({ ...play, date: '2024-03-04' }), '2024-03-04(월) 2타임');
	assert.equal(sessionText({ ...play, date: '2024-03-10' }), '2024-03-10(일) 2타임');
	assert.equal(sessionText({ ...play, date: '2024-02-29' }), '2024-02-29(목) 2타임');
	assert.equal(sessionText({ ...play, date: '2023-12-31', time: 5 }), '2023-12-31(일) 5타임');
	assert.equal(sessionText({ ...play, date: '2024-03-09' }), '2024-03-09(토) 2타임');
	assert.equal(weekdayOfDate('2024-03-05'), '화');
	assert.equal(weekdayOfDate('2026-10-23'), '금');
});

test('sessionText keeps the bare date when the date has no 요일', () => {
	const play = { id: 1, time_id: 1, date: '2024-03-06', time: 2, is_requested: false };
	assert.equal(sessionText({ ...play, date: '2024-02-30' }), '2024-02-30 2타임');
	assert.equal(sessionText({ ...play, date: '2023-02-29' }), '2023-02-29 2타임');
	assert.equal(sessionText({ ...play, date: '2024/03/06' }), '2024/03/06 2타임');
	assert.equal(sessionText({ ...play, date: '2024-03-06T00:00' }), '2024-03-06T00:00 2타임');
	assert.equal(sessionText({ ...play, date: '' }), ' 2타임');
	const noWeekday = ['2024-02-30', '2024-13-01', '2024/03/06', '0024-03-06', '', null, undefined];
	for (const date of noWeekday) {
		assert.equal(weekdayOfDate(date), '', String(date));
	}
});

test('recordingParts gives the trimmed 음반 번호 and 음원 종류, or empty', () => {
	const play = { id: 1, time_id: 1, date: '2026-10-02', time: 3, is_requested: false };
	assert.deepEqual(recordingParts({ ...play, cd_id: ' 1234 ', source: 'CD' }), {
		number: '1234',
		source: 'CD'
	});
	assert.deepEqual(recordingParts({ ...play, cd_id: null, source: 'LP' }), {
		number: '',
		source: 'LP'
	});
	assert.deepEqual(recordingParts({ ...play, cd_id: 'DG 477 5432', source: '' }), {
		number: 'DG 477 5432',
		source: ''
	});
	assert.deepEqual(recordingParts({ ...play, cd_id: '   ', source: ' \t' }), {
		number: '',
		source: ''
	});
	assert.deepEqual(recordingParts(play), { number: '', source: '' });
});

test('historyPeriod: header text and the range 직접 지정 starts from', () => {
	const current = { start: '2026-09-01', end: '2026-10-27' };
	const at = (period, start = '', end = '') => ({ period, start, end });
	const semesters = [
		{ id: 1, year: 2025, semester_num: 2 },
		{ id: 3, year: 2025, semester_num: 1 }
	];
	for (const list of [undefined, semesters]) {
		assert.deepEqual(historyPeriod(at('current'), current, list), {
			text: '2026-09-01 ~ 2026-10-27',
			shown: current
		});
		assert.deepEqual(historyPeriod(at('all'), current, list), {
			text: '전체 기간',
			shown: current
		});
		assert.deepEqual(historyPeriod(at('custom', '2025-01-01', ''), current, list), {
			text: '2025-01-01 ~',
			shown: { start: '2025-01-01', end: '' }
		});
	}
});

test('historyPeriod takes a 학기’s dates from the 학기 list, by the backend’s rule', () => {
	const current = { start: '2026-09-01', end: '2026-10-27' };
	const at = (period) => ({ period, start: '', end: '' });
	const semesters = [
		{ id: 1, year: 2025, semester_num: 2 },
		{ id: 3, year: 2025, semester_num: 1 },
		{ id: 7, year: 2027, semester_num: 2 }
	];
	// 2학기는 9/1 ~ 다음 해 2월 말일, 1학기는 3/1 ~ 8/31.
	assert.deepEqual(historyPeriod(at('1'), current, semesters), {
		text: '2025-09-01 ~ 2026-02-28',
		shown: { start: '2025-09-01', end: '2026-02-28' }
	});
	assert.deepEqual(historyPeriod(at('3'), current, semesters), {
		text: '2025-03-01 ~ 2025-08-31',
		shown: { start: '2025-03-01', end: '2025-08-31' }
	});
	// 다음 해가 윤년이면 2/29 까지.
	assert.deepEqual(historyPeriod(at('7'), current, semesters), {
		text: '2027-09-01 ~ 2028-02-29',
		shown: { start: '2027-09-01', end: '2028-02-29' }
	});
	// 목록에 없는 학기, 빈 목록, 목록이 없으면(못 받았으면) 문구가 비고 범위는 이번 학기다.
	const blank = { text: '', shown: current };
	assert.deepEqual(historyPeriod(at('99'), current, semesters), blank);
	assert.deepEqual(historyPeriod(at('1'), current, []), blank);
	assert.deepEqual(historyPeriod(at('1'), current, null), blank);
	assert.deepEqual(historyPeriod(at('1'), current), blank);
});

test("playWorkHref opens a play's piece in the list's 기간 and 지기, and nothing else", () => {
	const play = { music_id: 20, music_title: '교향곡 제1번' };
	const view = {
		period: 'all',
		start: '',
		end: '',
		userId: null,
		includeMentees: false,
		targets: []
	};
	const work = { param: 'music_id', id: '20' };
	const cases = [
		[view, '/stat/history?period=all&music_id=20'],
		[
			{ ...view, period: '3', userId: '12', includeMentees: true },
			'/stat/history?semester_id=3&user_id=12&include_mentees=true&music_id=20'
		],
		[
			{ ...view, period: 'custom', start: '2026-03-01', end: '2026-03-31' },
			'/stat/history?start=2026-03-01&end=2026-03-31&music_id=20'
		],
		[{ ...view, period: 'current' }, '/stat/history?music_id=20']
	];
	for (const [v, href] of cases) {
		assert.equal(playWorkHref(play, v), href);
		const { period, start, end, userId, includeMentees } = v;
		assert.deepEqual(read(href.split('?')[1]), {
			...DEFAULT,
			period,
			start,
			end,
			userId,
			includeMentees,
			targets: [work]
		});
	}
	// 검색어·신청곡과 다른 id 필터는 버린다.
	const narrowed = {
		...view,
		q: '브람스',
		requested: 'true',
		targets: [
			{ param: 'composer_id', id: '7' },
			{ param: 'player_id', id: '8' }
		]
	};
	assert.equal(playWorkHref(play, narrowed), '/stat/history?period=all&music_id=20');
	assert.equal(
		playWorkHref(play, { ...view, targets: undefined }),
		'/stat/history?period=all&music_id=20'
	);
	// 곡 id·제목이 없거나 쓸 수 없으면, 또는 목록이 이미 그 곡이면 링크하지 않는다.
	for (const id of [undefined, null, 0, -1, 1.5, '20', Number.MAX_SAFE_INTEGER + 1]) {
		assert.equal(playWorkHref({ ...play, music_id: id }, view), null, String(id));
	}
	assert.equal(playWorkHref({ ...play, music_title: '' }, view), null);
	assert.equal(playWorkHref({ music_id: 20 }, view), null);
	assert.equal(playWorkHref(play, { ...view, targets: [work] }), null);
	assert.equal(
		playWorkHref(play, { ...view, targets: [{ param: 'composer_id', id: '7' }, work] }),
		null
	);
	assert.equal(
		playWorkHref(play, { ...view, targets: [{ param: 'music_id', id: '21' }] }),
		'/stat/history?period=all&music_id=20'
	);
});

const PERFORMED = {
	id: 3,
	time_id: 2,
	date: '2024-03-06',
	time: 2,
	is_requested: false,
	player_names: ['피아노: 가상 피아니스트', '첼로: 가상 첼리스트'],
	player_ids: [41, 40],
	orchestra_name: '가상 오케스트라',
	orchestra_id: 5,
	conductor_name: '가상 지휘자',
	conductor_id: 8
};
const ALL_VIEW = {
	period: 'all',
	start: '',
	end: '',
	userId: null,
	includeMentees: false,
	targets: []
};
const hrefs = (play, view = ALL_VIEW) => performerEntries(play, view).map((entry) => entry.href);

test('performerEntries links each player, in order, and keeps the instrument as plain text', () => {
	const [piano, cello, ...rest] = performerEntries(PERFORMED, ALL_VIEW);
	assert.deepEqual(piano, {
		lead: '피아노: ',
		name: '가상 피아니스트',
		href: '/stat/history?period=all&player_id=41',
		noun: '연주자'
	});
	assert.deepEqual(cello, {
		lead: '첼로: ',
		name: '가상 첼리스트',
		href: '/stat/history?period=all&player_id=40',
		noun: '연주자'
	});
	assert.deepEqual(read(piano.href.split('?')[1]), {
		...DEFAULT,
		period: 'all',
		targets: [{ param: 'player_id', id: '41' }]
	});
	assert.equal(rest.length, 2);
});

test('performerEntries links the orchestra and the conductor, after the players', () => {
	const [, , orchestra, conductor] = performerEntries(PERFORMED, ALL_VIEW);
	assert.deepEqual(orchestra, {
		lead: '',
		name: '가상 오케스트라',
		href: '/stat/history?period=all&orchestra_id=5',
		noun: '오케스트라'
	});
	assert.deepEqual(conductor, {
		lead: '지휘: ',
		name: '가상 지휘자',
		href: '/stat/history?period=all&conductor_id=8',
		noun: '지휘자'
	});
	assert.deepEqual(read(conductor.href.split('?')[1]).targets, [
		{ param: 'conductor_id', id: '8' }
	]);
});

test("performerEntries' links keep the list's 기간 and 지기, and nothing else", () => {
	const cases = [
		[
			{ ...ALL_VIEW, period: '3', userId: '12', includeMentees: true },
			'semester_id=3&user_id=12&include_mentees=true&'
		],
		[
			{ ...ALL_VIEW, period: 'custom', start: '2026-03-01', end: '2026-03-31' },
			'start=2026-03-01&end=2026-03-31&'
		],
		[{ ...ALL_VIEW, period: 'current' }, ''],
		[{ ...ALL_VIEW, userId: '12' }, 'period=all&user_id=12&']
	];
	for (const [view, kept] of cases) {
		assert.deepEqual(hrefs(PERFORMED, view), [
			`/stat/history?${kept}player_id=41`,
			`/stat/history?${kept}player_id=40`,
			`/stat/history?${kept}orchestra_id=5`,
			`/stat/history?${kept}conductor_id=8`
		]);
	}
	// 검색어·신청곡·시대와 다른 id 필터는 버린다.
	const narrowed = {
		...ALL_VIEW,
		q: '가상',
		requested: 'true',
		era: '바로크',
		targets: [
			{ param: 'composer_id', id: '7' },
			{ param: 'music_id', id: '20' }
		]
	};
	assert.deepEqual(hrefs(PERFORMED, narrowed), hrefs(PERFORMED));
	assert.deepEqual(hrefs(PERFORMED, { ...ALL_VIEW, targets: undefined }), hrefs(PERFORMED));
});

test('performerEntries links no name without a usable id, or the list’s own performer', () => {
	const linked = hrefs(PERFORMED);
	// 이전 백엔드의 답: id 가 없다.
	const older = { ...PERFORMED };
	delete older.player_ids;
	delete older.orchestra_id;
	delete older.conductor_id;
	assert.deepEqual(hrefs(older), [null, null, null, null]);
	assert.deepEqual(hrefs({ ...PERFORMED, orchestra_id: null, conductor_id: null }), [
		linked[0],
		linked[1],
		null,
		null
	]);
	// player_ids 가 player_names 와 길이가 다르면 어느 연주자도 짝짓지 않는다.
	for (const ids of [[41], [], [41, 40, 39], null, '41,40']) {
		assert.deepEqual(hrefs({ ...PERFORMED, player_ids: ids }), [null, null, linked[2], linked[3]]);
	}
	for (const id of [0, -1, 1.5, '41', Number.MAX_SAFE_INTEGER + 1, NaN]) {
		assert.deepEqual(
			hrefs({ ...PERFORMED, player_ids: [id, 40], orchestra_id: id, conductor_id: id }),
			[null, linked[1], null, null],
			String(id)
		);
	}
	// 목록이 이미 그 연주자면 그 이름만 링크하지 않는다.
	const own = (param, id) => ({ ...ALL_VIEW, targets: [{ param, id }] });
	assert.deepEqual(hrefs(PERFORMED, own('player_id', '41')), [
		null,
		'/stat/history?period=all&player_id=40',
		'/stat/history?period=all&orchestra_id=5',
		'/stat/history?period=all&conductor_id=8'
	]);
	assert.equal(hrefs(PERFORMED, own('orchestra_id', '5'))[2], null);
	assert.equal(hrefs(PERFORMED, own('conductor_id', '8'))[3], null);
	// 같은 id 라도 다른 종류의 대상이면 링크한다.
	assert.equal(
		hrefs(PERFORMED, own('conductor_id', '41'))[0],
		'/stat/history?period=all&player_id=41'
	);
});

test('performerEntries joined read exactly as performersText', () => {
	const joined = (play) =>
		performerEntries(play, ALL_VIEW)
			.map((entry) => entry.lead + entry.name)
			.join(' · ');
	const bare = { id: 1, time_id: 1, date: '2026-10-23', time: 3, is_requested: false };
	const plays = [
		PERFORMED,
		bare,
		{ ...bare, player_names: [] },
		{ ...bare, conductor_name: '가상 지휘자' },
		{ ...bare, orchestra_name: '가상 오케스트라' },
		{ ...bare, player_names: ['가상 이름만', '', '하프: 가상: 하피스트'], player_ids: [1, 2, 3] },
		{ ...PERFORMED, orchestra_name: '', conductor_name: undefined }
	];
	for (const play of plays) assert.equal(joined(play), performersText(play));
	assert.deepEqual(performerEntries(bare, ALL_VIEW), []);
	assert.equal(
		performersText(PERFORMED),
		'피아노: 가상 피아니스트 · 첼로: 가상 첼리스트 · 가상 오케스트라 · 지휘: 가상 지휘자'
	);
	// 앞말은 첫 ': ' 까지, ': ' 가 없으면 모두 이름이다.
	const odd = performerEntries(plays[5], ALL_VIEW);
	assert.deepEqual(
		odd.map((entry) => [entry.lead, entry.name]),
		[
			['', '가상 이름만'],
			['하프: ', '가상: 하피스트']
		]
	);
	assert.deepEqual(
		odd.map((entry) => entry.href),
		['/stat/history?period=all&player_id=1', '/stat/history?period=all&player_id=3']
	);
});

test('workHistoryHref opens the plays of one work, all time or in one 학기', () => {
	assert.equal(workHistoryHref(20), '/stat/history?period=all&music_id=20');
	assert.equal(workHistoryHref('20', '3'), '/stat/history?semester_id=3&music_id=20');
	assert.deepEqual(read(workHistoryHref(20, '3').split('?')[1]), {
		...DEFAULT,
		period: '3',
		targets: [{ param: 'music_id', id: '20' }]
	});
	assert.deepEqual(read(workHistoryHref(20).split('?')[1]), {
		...DEFAULT,
		period: 'all',
		targets: [{ param: 'music_id', id: '20' }]
	});
});

test('targetHistoryHref opens the plays of one 독주자 (or other id filter), in one 학기 or all time', () => {
	assert.equal(targetHistoryHref('player_id', 5, '2'), '/stat/history?semester_id=2&player_id=5');
	assert.equal(targetHistoryHref('player_id', '5'), '/stat/history?period=all&player_id=5');
	assert.deepEqual(read(targetHistoryHref('player_id', 5, '2').split('?')[1]), {
		...DEFAULT,
		period: '2',
		targets: [{ param: 'player_id', id: '5' }]
	});
	// 학기 결산의 지휘자·오케스트라도 같은 id 필터로 간다.
	assert.equal(
		targetHistoryHref('conductor_id', 6, '2'),
		'/stat/history?semester_id=2&conductor_id=6'
	);
	assert.equal(
		targetHistoryHref('orchestra_id', 1, '2'),
		'/stat/history?semester_id=2&orchestra_id=1'
	);
	// 곡 하나는 workHistoryHref 와 같다.
	assert.equal(targetHistoryHref('music_id', 20, '3'), workHistoryHref(20, '3'));
	// 선곡 기록이 모르는 파라미터는 쓰지 않는다.
	assert.equal(targetHistoryHref('user_id', 5, '2'), '/stat/history?semester_id=2');
});

test('targetHistoryHref and workHistoryHref open one 지기 plays when given a member', () => {
	const member = { userId: 5, includeMentees: true };
	assert.equal(
		targetHistoryHref('conductor_id', 6, '2', member),
		'/stat/history?semester_id=2&user_id=5&include_mentees=true&conductor_id=6'
	);
	assert.equal(
		workHistoryHref(20, '3', member),
		'/stat/history?semester_id=3&user_id=5&include_mentees=true&music_id=20'
	);
	assert.deepEqual(read(workHistoryHref(20, '3', member).split('?')[1]), {
		...DEFAULT,
		period: '3',
		userId: '5',
		includeMentees: true,
		targets: [{ param: 'music_id', id: '20' }]
	});
	// 견습 포함이 꺼져 있으면 user_id 만.
	assert.equal(
		targetHistoryHref('player_id', 5, '2', { userId: '7', includeMentees: false }),
		'/stat/history?semester_id=2&user_id=7&player_id=5'
	);
	// 지기가 없으면(전체) 견습 포함도 쓰지 않고, 인자가 없을 때와 같다.
	for (const none of [{}, { userId: null, includeMentees: true }, { userId: '' }]) {
		assert.equal(
			targetHistoryHref('orchestra_id', 1, '2', none),
			targetHistoryHref('orchestra_id', 1, '2')
		);
		assert.equal(workHistoryHref(20, '3', none), '/stat/history?semester_id=3&music_id=20');
	}
});

test('targetHistoryHref and workHistoryHref carry the member 신청곡 filter (학기 결산)', () => {
	assert.equal(
		targetHistoryHref('player_id', 7, '6', { requested: 'true' }),
		'/stat/history?semester_id=6&requested=true&player_id=7'
	);
	assert.equal(
		workHistoryHref(20, '3', { userId: 5, includeMentees: true, requested: 'false' }),
		'/stat/history?semester_id=3&user_id=5&include_mentees=true&requested=false&music_id=20'
	);
	assert.deepEqual(
		read(targetHistoryHref('player_id', 7, '6', { requested: 'true' }).split('?')[1]),
		{
			...DEFAULT,
			period: '6',
			requested: 'true',
			targets: [{ param: 'player_id', id: '7' }]
		}
	);
	// 신청곡 포함('')이나 그 밖의 값은 오늘의 링크 그대로다.
	for (const requested of ['', undefined, 'TRUE', '1']) {
		assert.equal(
			targetHistoryHref('player_id', 7, '6', { requested }),
			'/stat/history?semester_id=6&player_id=7'
		);
	}
});

test('targetHistoryHref and workHistoryHref carry the member 시대 filter (학기 결산)', () => {
	assert.equal(
		decodeURIComponent(targetHistoryHref('player_id', 7, '6', { era: '바로크' })),
		'/stat/history?semester_id=6&era=바로크&player_id=7'
	);
	assert.equal(
		decodeURIComponent(
			workHistoryHref(20, '3', {
				userId: 5,
				includeMentees: true,
				requested: 'true',
				era: '미상'
			})
		),
		'/stat/history?semester_id=3&user_id=5&include_mentees=true&requested=true&era=미상&music_id=20'
	);
	assert.deepEqual(read(targetHistoryHref('conductor_id', 6, '2', { era: '낭만' }).split('?')[1]), {
		...DEFAULT,
		period: '2',
		era: '낭만',
		targets: [{ param: 'conductor_id', id: '6' }]
	});
	// 모든 시대('')나 ERAS 밖의 값은 오늘의 링크 그대로다.
	for (const era of ['', undefined, 'baroque', '시대 미상', ' 바로크']) {
		assert.equal(
			targetHistoryHref('player_id', 7, '6', { era }),
			'/stat/history?semester_id=6&player_id=7'
		);
		assert.equal(workHistoryHref(20, '3', { era }), '/stat/history?semester_id=3&music_id=20');
	}
});

test('historyFileTags names the id filters, 신청곡 and the search word', () => {
	const filter = {
		...DEFAULT,
		q: '서곡',
		requested: 'true',
		targets: [
			{ param: 'composer_id', id: '4' },
			{ param: 'music_id', id: '20' }
		]
	};
	const names = { composer_id: '가상 작곡가 D', music_id: '가상 작곡가 D - 가상 서곡 Op. 12' };
	assert.deepEqual(historyFileTags(filter, names), [
		'가상 작곡가 D',
		'가상 작곡가 D - 가상 서곡 Op. 12',
		'신청곡만',
		'검색 서곡'
	]);
	assert.deepEqual(historyFileTags({ ...DEFAULT, requested: 'false' }), ['신청곡 제외', '']);
});

test('historyFileTags names the 시대 after the id filters, before 신청곡', () => {
	const filter = {
		...DEFAULT,
		q: '서곡',
		requested: 'false',
		era: '바로크',
		targets: [{ param: 'composer_id', id: '4' }]
	};
	assert.deepEqual(historyFileTags(filter, { composer_id: '가상 작곡가 A' }), [
		'가상 작곡가 A',
		'바로크',
		'신청곡 제외',
		'검색 서곡'
	]);
	assert.deepEqual(historyFileTags({ ...DEFAULT, era: '미상' }), ['시대 미상', '', '']);
});

test('historyFileTags is empty without filters, so the file name stays as before', () => {
	assert.deepEqual(historyFileTags(DEFAULT), ['', '']);
	assert.deepEqual(historyFileTags({ ...DEFAULT, targets: undefined }, {}), ['', '']);
});

test('historyFileTags falls back to the id when a name was not found', () => {
	const filter = { ...DEFAULT, targets: [{ param: 'player_id', id: '5' }] };
	assert.deepEqual(historyFileTags(filter), ['연주자 #5', '', '']);
	assert.deepEqual(historyFileTags(filter, { player_id: null }), ['연주자 #5', '', '']);
	assert.deepEqual(historyFileTags(filter, { composer_id: '다른 사람' }), ['연주자 #5', '', '']);
});

test('historyFileTags clips long names and search words to 40 characters', () => {
	const long = '가'.repeat(41);
	const filter = { ...DEFAULT, q: long, targets: [{ param: 'music_id', id: '1' }] };
	assert.deepEqual(historyFileTags(filter, { music_id: long }), [
		`${'가'.repeat(40)}…`,
		'',
		`검색 ${'가'.repeat(40)}…`
	]);
	// 40자까지는 그대로, 서로게이트 쌍은 한 글자로 센다.
	const emoji = '🎻'.repeat(40);
	assert.deepEqual(historyFileTags({ ...DEFAULT, q: emoji }), ['', `검색 ${emoji}`]);
	assert.deepEqual(historyFileTags({ ...DEFAULT, q: `${emoji}🎻` }), ['', `검색 ${emoji}…`]);
});

test('bucketHistoryLinks opens each week of the timeline, clipped to the period, for the same 지기', () => {
	const filter = {
		period: 'current',
		start: '',
		end: '',
		q: '',
		userId: '12',
		includeMentees: true,
		requested: ''
	};
	const timeline = {
		filters: { start: '2026-09-01', end: '2026-10-28', bucket: 'week', user_id: 12 },
		labels: ['2026-08-31', '2026-09-07', '2026-10-26']
	};
	const links = bucketHistoryLinks(filter, timeline);
	assert.deepEqual(links, [
		'/stat/history?start=2026-09-01&end=2026-09-06&user_id=12&include_mentees=true',
		'/stat/history?start=2026-09-07&end=2026-09-13&user_id=12&include_mentees=true',
		'/stat/history?start=2026-10-26&end=2026-10-28&user_id=12&include_mentees=true'
	]);
	const read = readHistoryQuery(new URL(links[0], 'http://x').searchParams);
	assert.equal(read.period, 'custom');
	assert.equal(read.start, '2026-09-01');
	assert.equal(read.end, '2026-09-06');
});

test('bucketHistoryLinks keeps the id filters and reads 학기 and month buckets', () => {
	const filter = {
		period: 'all',
		start: '',
		end: '',
		q: '',
		userId: null,
		includeMentees: false,
		requested: '',
		targets: [{ param: 'composer_id', id: '4' }]
	};
	assert.deepEqual(
		bucketHistoryLinks(filter, { filters: { bucket: 'semester' }, labels: ['2025-2'] }),
		['/stat/history?start=2025-09-01&end=2026-02-28&composer_id=4']
	);
	assert.deepEqual(
		bucketHistoryLinks(filter, {
			filters: { bucket: 'month', start: '2026-03-01', end: '2026-08-31' },
			labels: ['2026-03', 'bad']
		}),
		['/stat/history?start=2026-03-01&end=2026-03-31&composer_id=4', null]
	);
	assert.deepEqual(bucketHistoryLinks(filter, null), []);
	// bucket 이 없으면 라벨을 날짜로 읽을 수 없으므로 링크도 없다.
	assert.deepEqual(bucketHistoryLinks(filter, { labels: ['2026-03'] }), [null]);
});

test('bucketHistoryLinks opens a whole 학기 in the 학기 list by semester_id, and a cut one by dates', () => {
	const semesters = [
		{ id: 1, year: 2025, semester_num: 2 },
		{ id: 3, year: 2025, semester_num: 1 },
		{ id: 2, year: 2026, semester_num: 2 }
	];
	const filter = {
		period: 'custom',
		start: '2025-05-01',
		end: '2026-10-01',
		q: '',
		userId: '12',
		includeMentees: false,
		requested: ''
	};
	const timeline = {
		filters: { start: '2025-05-01', end: '2026-10-01', bucket: 'semester', user_id: 12 },
		labels: ['2025-1', '2025-2', '2026-1', '2026-2']
	};
	const links = bucketHistoryLinks(filter, timeline, semesters);
	assert.deepEqual(links, [
		// 앞뒤 학기는 기간에 잘려 날짜로 연다.
		'/stat/history?start=2025-05-01&end=2025-08-31&user_id=12',
		'/stat/history?semester_id=1&user_id=12',
		// 학기 목록에 없는 학기는 날짜로 연다.
		'/stat/history?start=2026-03-01&end=2026-08-31&user_id=12',
		'/stat/history?start=2026-09-01&end=2026-10-01&user_id=12'
	]);
	const read = readHistoryQuery(new URL(links[1], 'http://x').searchParams);
	assert.equal(read.period, '1');
	assert.equal(read.userId, '12');
	// 전체 기간(filters 에 날짜가 없음)이면 목록에 있는 학기는 모두 semester_id 다.
	assert.deepEqual(
		bucketHistoryLinks(
			{ ...filter, period: 'all', start: '', end: '', userId: null },
			{ filters: { bucket: 'semester' }, labels: ['2025-1', '2026-2'] },
			semesters
		),
		['/stat/history?semester_id=3', '/stat/history?semester_id=2']
	);
	// 주·월 버킷은 학기 목록과 상관없이 날짜로 연다.
	assert.deepEqual(
		bucketHistoryLinks(
			filter,
			{ filters: { bucket: 'month', start: '2025-09-01', end: '2026-02-28' }, labels: ['2025-09'] },
			semesters
		),
		['/stat/history?start=2025-09-01&end=2025-09-30&user_id=12']
	);
});

test('bucketHistoryLinks leaves a 0-play bucket unlinked when the envelope carries values', () => {
	const filter = {
		period: 'current',
		start: '',
		end: '',
		q: '',
		userId: '12',
		includeMentees: false,
		requested: ''
	};
	const filters = { start: '2026-09-01', end: '2026-12-13', bucket: 'month' };
	const labels = ['2026-09', '2026-10', '2026-11'];
	const hrefs = [
		'/stat/history?start=2026-09-01&end=2026-09-30&user_id=12',
		'/stat/history?start=2026-10-01&end=2026-10-31&user_id=12',
		'/stat/history?start=2026-11-01&end=2026-11-30&user_id=12'
	];
	// 0곡인 달은 열어 볼 선곡이 없다(시대·요일·타임의 0곡인 행처럼).
	assert.deepEqual(bucketHistoryLinks(filter, { filters, labels, values: [3, 0, 2] }), [
		hrefs[0],
		null,
		hrefs[2]
	]);
	// 진행 중인 달(padRunning 이 덧붙인 0)도 링크가 없고, 선곡이 있으면 오늘까지로 연다.
	const running = { filters, labels: [...labels, '2026-12'] };
	assert.deepEqual(bucketHistoryLinks(filter, { ...running, values: [3, 1, 2, 0] }), [
		...hrefs,
		null
	]);
	assert.equal(
		bucketHistoryLinks(filter, { ...running, values: [3, 1, 2, 4] })[3],
		'/stat/history?start=2026-12-01&end=2026-12-13&user_id=12'
	);
	// 수가 아니거나 없는 값도 링크가 없다.
	assert.deepEqual(
		bucketHistoryLinks(filter, { filters, labels, values: [null, 'x', undefined] }),
		[null, null, null]
	);
	assert.deepEqual(bucketHistoryLinks(filter, { filters, labels, values: [5] }), [
		hrefs[0],
		null,
		null
	]);
	// values 가 없으면 수를 보지 않는다(지금과 같다).
	assert.deepEqual(bucketHistoryLinks(filter, { filters, labels }), hrefs);
	assert.deepEqual(bucketHistoryLinks(filter, { filters, labels, values: null }), hrefs);
});

test('jigiEntries gives each 지기 and 견습 with its flag, in jigiNames order', () => {
	const play = { jigi_names: ['가상일', '가상이'], mentee_names: ['가상사'] };
	assert.deepEqual(jigiEntries(play), [
		{ name: '가상일', mentee: false, text: '가상일', id: null },
		{ name: '가상이', mentee: false, text: '가상이', id: null },
		{ name: '가상사', mentee: true, text: '가상사(견습)', id: null }
	]);
	assert.deepEqual(
		jigiEntries(play).map((entry) => entry.text),
		jigiNames(play)
	);
	assert.deepEqual(jigiEntries({}), []);
	assert.deepEqual(jigiEntries({ mentee_names: ['가상사'] }), [
		{ name: '가상사', mentee: true, text: '가상사(견습)', id: null }
	]);
});

test("jigiEntries pairs each name with the row's id at the same place, only when the lengths match", () => {
	const play = {
		jigi_names: ['가상동', '가상동'],
		jigi_ids: [7, 8],
		mentee_names: ['가상사'],
		mentee_ids: [4]
	};
	assert.deepEqual(jigiEntries(play), [
		{ name: '가상동', mentee: false, text: '가상동', id: 7 },
		{ name: '가상동', mentee: false, text: '가상동', id: 8 },
		{ name: '가상사', mentee: true, text: '가상사(견습)', id: 4 }
	]);
	// 이전 백엔드(id 목록 없음), 길이가 다른 목록, 목록이 아닌 값: 그 목록의 이름은 id 없이(null).
	const ids = (row) => jigiEntries(row).map((entry) => entry.id);
	assert.deepEqual(ids({ ...play, jigi_ids: undefined }), [null, null, 4]);
	assert.deepEqual(ids({ ...play, jigi_ids: [7] }), [null, null, 4]);
	assert.deepEqual(ids({ ...play, jigi_ids: [7, 8, 9] }), [null, null, 4]);
	assert.deepEqual(ids({ ...play, mentee_ids: [] }), [7, 8, null]);
	assert.deepEqual(ids({ ...play, mentee_ids: '4' }), [7, 8, null]);
	assert.deepEqual(jigiEntries({ jigi_names: [], jigi_ids: [] }), []);
	assert.deepEqual(jigiEntries({ jigi_ids: [7] }), []);
});

test("jigiHistoryHref opens one 지기's plays and keeps the rest of the list", () => {
	const users = [
		{ id: 1, name: '가상일' },
		{ id: 2, name: '가상이' },
		{ id: 4, name: '가상사' },
		{ id: 7, name: '가상동' },
		{ id: 8, name: '가상동' }
	];
	const view = {
		period: '3',
		start: '',
		end: '',
		q: 'bach',
		userId: null,
		includeMentees: false,
		requested: 'true',
		targets: [{ param: 'composer_id', id: '5' }]
	};
	// 지기 이름: 기간·검색어·신청곡·id 필터는 그대로, 그 지기만.
	assert.equal(
		jigiHistoryHref('가상일', false, users, view),
		'/stat/history?semester_id=3&q=bach&user_id=1&requested=true&composer_id=5'
	);
	// 견습 이름: 견습 포함을 켠다.
	assert.equal(
		jigiHistoryHref('가상사', true, users, view),
		'/stat/history?semester_id=3&q=bach&user_id=4&include_mentees=true&requested=true&composer_id=5'
	);
	// 직접 지정, 다른 지기를 고른 목록: 그 지기로 바꾸고, 지기 이름이면 견습 포함을 끈다.
	const custom = {
		...view,
		period: 'custom',
		start: '2026-03-01',
		end: '2026-06-30',
		q: '',
		requested: '',
		targets: [],
		userId: '1',
		includeMentees: true
	};
	assert.equal(
		jigiHistoryHref('가상이', false, users, custom),
		'/stat/history?start=2026-03-01&end=2026-06-30&user_id=2'
	);
	// 목록이 이미 그 지기면 링크하지 않는다(견습 포함이 켜져 있어도 지기 이름은 그 지기다).
	assert.equal(jigiHistoryHref('가상일', false, users, custom), null);
	assert.equal(jigiHistoryHref('가상일', false, users, { ...custom, includeMentees: false }), null);
	// 견습 이름은 견습 포함까지 켜져 있어야 이미 그 목록이다.
	const sa = { ...view, userId: '4' };
	assert.equal(
		jigiHistoryHref('가상사', true, users, sa),
		'/stat/history?semester_id=3&q=bach&user_id=4&include_mentees=true&requested=true&composer_id=5'
	);
	assert.equal(jigiHistoryHref('가상사', true, users, { ...sa, includeMentees: true }), null);
	assert.equal(jigiHistoryHref('가상사', false, users, sa), null);
	// 숫자 userId 도 같은 지기로 본다.
	assert.equal(jigiHistoryHref('가상사', false, users, { ...sa, userId: 4 }), null);
});

test('jigiHistoryHref never guesses: unknown, duplicated or missing users give null', () => {
	const view = {
		period: 'all',
		start: '',
		end: '',
		q: '',
		userId: null,
		includeMentees: false,
		requested: '',
		targets: []
	};
	const users = [
		{ id: 1, name: '가상일' },
		{ id: 7, name: '가상동' },
		{ id: 8, name: '가상동' }
	];
	assert.equal(jigiHistoryHref('가상일', false, users, view), '/stat/history?period=all&user_id=1');
	assert.equal(jigiHistoryHref('가상구', false, users, view), null);
	assert.equal(jigiHistoryHref('가상동', false, users, view), null);
	assert.equal(jigiHistoryHref('가상동', true, users, view), null);
	// 이름은 그대로 견준다(앞뒤 공백·견습 표시가 붙은 글자는 다른 이름).
	assert.equal(jigiHistoryHref(' 가상일', false, users, view), null);
	assert.equal(jigiHistoryHref('가상일(견습)', true, users, view), null);
	assert.equal(jigiHistoryHref('', false, users, view), null);
	// 지기 목록을 아직 못 받았거나 못 받았으면.
	assert.equal(jigiHistoryHref('가상일', false, [], view), null);
	assert.equal(jigiHistoryHref('가상일', false, undefined, view), null);
	assert.equal(jigiHistoryHref('가상일', false, null, view), null);
	// id 가 쓸 수 없는 값이면.
	assert.equal(jigiHistoryHref('가상영', false, [{ id: 0, name: '가상영' }], view), null);
	assert.equal(jigiHistoryHref('가상영', false, [{ name: '가상영' }], view), null);
	assert.equal(
		jigiHistoryHref('가상영', false, [{ id: '9', name: '가상영' }], view),
		'/stat/history?period=all&user_id=9'
	);
});

test("jigiHistoryHref links by the row's id: same names apart, no wait for the 지기 list", () => {
	const view = {
		period: 'all',
		start: '',
		end: '',
		q: '',
		userId: null,
		includeMentees: false,
		requested: '',
		targets: []
	};
	const users = [
		{ id: 7, name: '가상동' },
		{ id: 8, name: '가상동' }
	];
	// 동명이인도 저마다 자기 id 로.
	assert.equal(
		jigiHistoryHref('가상동', false, users, view, 7),
		'/stat/history?period=all&user_id=7'
	);
	assert.equal(
		jigiHistoryHref('가상동', false, users, view, 8),
		'/stat/history?period=all&user_id=8'
	);
	// 지기 목록을 아직 못 받았거나 못 받았어도.
	for (const none of [[], null, undefined]) {
		assert.equal(
			jigiHistoryHref('가상동', false, none, view, 7),
			'/stat/history?period=all&user_id=7'
		);
	}
	// 견습 id 는 견습 포함을 켠다.
	assert.equal(
		jigiHistoryHref('가상사', true, [], view, 4),
		'/stat/history?period=all&user_id=4&include_mentees=true'
	);
	// 목록이 이미 그 id 의 지기면(견습 이름이면 견습 포함까지) 링크하지 않는다.
	assert.equal(jigiHistoryHref('가상동', false, [], { ...view, userId: '7' }, 7), null);
	assert.equal(
		jigiHistoryHref('가상동', false, [], { ...view, userId: '8' }, 7),
		'/stat/history?period=all&user_id=7'
	);
	assert.equal(
		jigiHistoryHref('가상사', true, [], { ...view, userId: '4' }, 4),
		'/stat/history?period=all&user_id=4&include_mentees=true'
	);
	assert.equal(
		jigiHistoryHref('가상사', true, [], { ...view, userId: '4', includeMentees: true }, 4),
		null
	);
	// 이름이 없으면 id 가 있어도 링크하지 않는다.
	assert.equal(jigiHistoryHref('', false, [], view, 7), null);
	// 쓸 수 없는 id 는 이름으로 찾는다: 하나뿐인 이름은 링크, 동명이인·빈 목록은 null.
	const one = [{ id: 1, name: '가상일' }, ...users];
	for (const bad of [0, -1, 'x', 1.5, null, undefined, NaN, [7], true]) {
		assert.equal(
			jigiHistoryHref('가상일', false, one, view, bad),
			'/stat/history?period=all&user_id=1'
		);
		assert.equal(jigiHistoryHref('가상동', false, one, view, bad), null);
		assert.equal(jigiHistoryHref('가상일', false, [], view, bad), null);
	}
});

test('partialPrintText: 인쇄본에 불러온 행만 실릴 때의 말', () => {
	const showAll = (n, total) =>
		`이 인쇄본에는 불러온 ${n}곡만 있습니다(총 ${total}곡 중). 화면에서 모두 보기를 누른 뒤 인쇄하면 모두 실립니다.`;
	const csv = (n, total) =>
		`이 인쇄본에는 불러온 ${n}곡만 있습니다(총 ${total}곡 중). 모든 선곡은 CSV 저장으로 받을 수 있습니다.`;
	assert.equal(SHOW_ALL_LIMIT, 1000);
	// 모두 보기가 있는 목록(1,000곡 이하)은 그것을 권한다.
	assert.equal(partialPrintText(50, 218), showAll('50', '218'));
	assert.equal(partialPrintText(100, 218), showAll('100', '218'));
	// 더 긴 목록은 CSV 저장을. 숫자는 천 단위로 끊는다.
	assert.equal(partialPrintText(50, 1262), csv('50', '1,262'));
	assert.equal(partialPrintText(1050, 1262), csv('1,050', '1,262'));
	// 경계: 1,000곡은 모두 보기, 1,001곡은 CSV 저장.
	assert.equal(partialPrintText(50, 1000), showAll('50', '1,000'));
	assert.equal(partialPrintText(50, 1001), csv('50', '1,001'));
	// 다 불러왔으면, 빈 목록이면, 개수를 모르면 말하지 않는다.
	assert.equal(partialPrintText(1000, 1000), '');
	assert.equal(partialPrintText(218, 218), '');
	assert.equal(partialPrintText(0, 0), '');
	assert.equal(partialPrintText(0, null), '');
	assert.equal(partialPrintText(50, null), '');
	// 경계는 인자로 바꿀 수 있다.
	assert.equal(partialPrintText(50, 218, 100), csv('50', '218'));
	assert.equal(partialPrintText(50, 100, 100), showAll('50', '100'));
});

test('emptyListText: 지기를 고르지 않으면 오늘의 말이고 지기 버튼은 없다', () => {
	assert.deepEqual(emptyListText({ period: '12', userId: null, upcoming: '' }, null), {
		text: '이 기간에는 조건에 맞는 선곡이 없습니다',
		widenMember: false,
		widenRequested: false,
		widenMentees: false,
		widenPeriod: true
	});
	assert.deepEqual(emptyListText({ period: 'all', userId: null, upcoming: '' }, null), {
		text: '조건에 맞는 선곡이 없습니다',
		widenMember: false,
		widenRequested: false,
		widenMentees: false,
		widenPeriod: false
	});
	assert.deepEqual(
		emptyListText({ period: '13', userId: null, upcoming: '시작 전 · 2027-03-01부터' }, null),
		{
			text: '아직 시작하지 않은 학기입니다.',
			widenMember: false,
			widenRequested: false,
			widenMentees: false,
			widenPeriod: true
		}
	);
});

test('emptyListText: 지기를 골랐고 클럽에 선곡이 있으면 그 수와 지기 버튼', () => {
	assert.deepEqual(emptyListText({ period: '12', userId: 3, upcoming: '' }, 12), {
		text: '이 기간에는 이 지기의 선곡이 없습니다 · 클럽 전체 12곡',
		widenMember: true,
		widenRequested: false,
		widenMentees: false,
		widenPeriod: true
	});
	assert.deepEqual(emptyListText({ period: 'all', userId: 3, upcoming: '' }, 12), {
		text: '이 지기의 선곡이 없습니다 · 클럽 전체 12곡',
		widenMember: true,
		widenRequested: false,
		widenMentees: false,
		widenPeriod: false
	});
	// 이번 학기·직접 지정도 '이 기간에는'
	assert.equal(
		emptyListText({ period: 'current', userId: '3' }, 1).text,
		'이 기간에는 이 지기의 선곡이 없습니다 · 클럽 전체 1곡'
	);
	assert.equal(
		emptyListText({ period: 'all', userId: 3 }, 1234).text,
		`이 지기의 선곡이 없습니다 · 클럽 전체 ${(1234).toLocaleString()}곡`
	);
});

test('emptyListText: 클럽도 0이면 오늘의 말, 클럽 수를 모르면 수 없이 지기 버튼', () => {
	assert.deepEqual(emptyListText({ period: '12', userId: 3, upcoming: '' }, 0), {
		text: '이 기간에는 조건에 맞는 선곡이 없습니다',
		widenMember: false,
		widenRequested: false,
		widenMentees: false,
		widenPeriod: true
	});
	assert.deepEqual(emptyListText({ period: 'all', userId: 3, upcoming: '' }, 0), {
		text: '조건에 맞는 선곡이 없습니다',
		widenMember: false,
		widenRequested: false,
		widenMentees: false,
		widenPeriod: false
	});
	for (const unknown of [null, undefined])
		assert.deepEqual(emptyListText({ period: 'all', userId: 3, upcoming: '' }, unknown), {
			text: '조건에 맞는 선곡이 없습니다',
			widenMember: true,
			widenRequested: false,
			widenMentees: false,
			widenPeriod: false
		});
	assert.deepEqual(emptyListText({ period: '12', userId: 3, upcoming: '' }, null), {
		text: '이 기간에는 조건에 맞는 선곡이 없습니다',
		widenMember: true,
		widenRequested: false,
		widenMentees: false,
		widenPeriod: true
	});
});

test('emptyListText: 시작하지 않은 학기는 지기를 골라도 그 말이고 지기 버튼은 없다', () => {
	for (const club of [null, 0])
		assert.deepEqual(
			emptyListText({ period: '13', userId: 3, upcoming: '시작 전 · 2027-03-01부터' }, club),
			{
				text: '아직 시작하지 않은 학기입니다.',
				widenMember: false,
				widenRequested: false,
				widenMentees: false,
				widenPeriod: true
			}
		);
});

test('emptyListText: 1,234곡처럼 천 단위를 끊어 쓴다', () => {
	assert.equal(
		emptyListText({ period: '12', userId: 3 }, 1234).text,
		'이 기간에는 이 지기의 선곡이 없습니다 · 클럽 전체 1,234곡'
	);
});

test('emptyListText: 신청곡만이면 말이 신청곡을 말하고 신청곡 버튼', () => {
	assert.deepEqual(emptyListText({ period: '12', userId: 3, upcoming: '', requested: 'true' }, 3), {
		text: '이 기간에는 이 지기의 신청곡이 없습니다 · 클럽 전체 3곡',
		widenMember: true,
		widenRequested: true,
		widenMentees: false,
		widenPeriod: true
	});
	assert.deepEqual(
		emptyListText({ period: 'all', userId: 3, upcoming: '', requested: 'true' }, 3),
		{
			text: '이 지기의 신청곡이 없습니다 · 클럽 전체 3곡',
			widenMember: true,
			widenRequested: true,
			widenMentees: false,
			widenPeriod: false
		}
	);
	// 지기를 고르지 않았거나, 클럽도 0이거나, 클럽 수를 모르면 '조건에 맞는 신청곡'
	assert.deepEqual(emptyListText({ period: '12', userId: null, requested: 'true' }, null), {
		text: '이 기간에는 조건에 맞는 신청곡이 없습니다',
		widenMember: false,
		widenRequested: true,
		widenMentees: false,
		widenPeriod: true
	});
	assert.deepEqual(emptyListText({ period: 'all', userId: null, requested: 'true' }, null), {
		text: '조건에 맞는 신청곡이 없습니다',
		widenMember: false,
		widenRequested: true,
		widenMentees: false,
		widenPeriod: false
	});
	assert.deepEqual(emptyListText({ period: '12', userId: 3, requested: 'true' }, 0), {
		text: '이 기간에는 조건에 맞는 신청곡이 없습니다',
		widenMember: false,
		widenRequested: true,
		widenMentees: false,
		widenPeriod: true
	});
	assert.deepEqual(emptyListText({ period: 'all', userId: 3, requested: 'true' }, null), {
		text: '조건에 맞는 신청곡이 없습니다',
		widenMember: true,
		widenRequested: true,
		widenMentees: false,
		widenPeriod: false
	});
});

test('emptyListText: 신청곡 제외는 오늘의 말이고 신청곡 버튼', () => {
	assert.deepEqual(emptyListText({ period: '12', userId: 3, requested: 'false' }, 3), {
		text: '이 기간에는 이 지기의 선곡이 없습니다 · 클럽 전체 3곡',
		widenMember: true,
		widenRequested: true,
		widenMentees: false,
		widenPeriod: true
	});
	assert.deepEqual(emptyListText({ period: 'all', userId: null, requested: 'false' }, null), {
		text: '조건에 맞는 선곡이 없습니다',
		widenMember: false,
		widenRequested: true,
		widenMentees: false,
		widenPeriod: false
	});
});

test('emptyListText: 신청곡 포함(빈 값·없음)이면 오늘의 말이고 신청곡 버튼은 없다', () => {
	for (const requested of ['', undefined])
		assert.deepEqual(emptyListText({ period: '12', userId: 3, requested }, 3), {
			text: '이 기간에는 이 지기의 선곡이 없습니다 · 클럽 전체 3곡',
			widenMember: true,
			widenRequested: false,
			widenMentees: false,
			widenPeriod: true
		});
	assert.deepEqual(emptyListText({ period: 'all', userId: null, requested: '' }, null), {
		text: '조건에 맞는 선곡이 없습니다',
		widenMember: false,
		widenRequested: false,
		widenMentees: false,
		widenPeriod: false
	});
});

test('emptyListText: 시작하지 않은 학기는 신청곡만이어도 그 말이고 버튼은 없다', () => {
	for (const requested of ['true', 'false'])
		assert.deepEqual(
			emptyListText(
				{ period: '13', userId: 3, upcoming: '시작 전 · 2027-03-01부터', requested },
				3
			),
			{
				text: '아직 시작하지 않은 학기입니다.',
				widenMember: false,
				widenRequested: false,
				widenMentees: false,
				widenPeriod: true
			}
		);
});

test('emptyListText: 견습으로 튼 곡이 있으면 그 수를 클럽의 수 앞에 넣고 견습 버튼', () => {
	const filter = { period: '4', userId: 4, upcoming: '', includeMentees: false };
	assert.deepEqual(emptyListText(filter, 2887, 591), {
		text: '이 기간에는 이 지기의 선곡이 없습니다 · 견습으로 591곡 · 클럽 전체 2,887곡',
		widenMember: true,
		widenRequested: false,
		widenMentees: true,
		widenPeriod: true
	});
	assert.deepEqual(emptyListText({ ...filter, period: 'all' }, 1, 1234), {
		text: `이 지기의 선곡이 없습니다 · 견습으로 ${(1234).toLocaleString()}곡 · 클럽 전체 1곡`,
		widenMember: true,
		widenRequested: false,
		widenMentees: true,
		widenPeriod: false
	});
	// includeMentees 를 주지 않으면 꺼진 것이다.
	assert.equal(
		emptyListText({ period: '4', userId: '4' }, 2887, 591).text,
		'이 기간에는 이 지기의 선곡이 없습니다 · 견습으로 591곡 · 클럽 전체 2,887곡'
	);
});

test('emptyListText: 클럽 수를 몰라도 견습 수가 있으면 이 지기의 말에 견습 수', () => {
	for (const unknown of [null, undefined])
		assert.deepEqual(emptyListText({ period: '4', userId: 4, upcoming: '' }, unknown, 591), {
			text: '이 기간에는 이 지기의 선곡이 없습니다 · 견습으로 591곡',
			widenMember: true,
			widenRequested: false,
			widenMentees: true,
			widenPeriod: true
		});
	assert.equal(
		emptyListText({ period: 'all', userId: 4 }, null, 591).text,
		'이 지기의 선곡이 없습니다 · 견습으로 591곡'
	);
});

test('emptyListText: 신청곡만이면 견습 수도 신청곡의 수다', () => {
	assert.deepEqual(emptyListText({ period: '4', userId: 4, requested: 'true' }, 30, 12), {
		text: '이 기간에는 이 지기의 신청곡이 없습니다 · 견습으로 12곡 · 클럽 전체 30곡',
		widenMember: true,
		widenRequested: true,
		widenMentees: true,
		widenPeriod: true
	});
	assert.deepEqual(emptyListText({ period: '4', userId: 4, requested: 'false' }, 30, 12), {
		text: '이 기간에는 이 지기의 선곡이 없습니다 · 견습으로 12곡 · 클럽 전체 30곡',
		widenMember: true,
		widenRequested: true,
		widenMentees: true,
		widenPeriod: true
	});
});

test('emptyListText: 견습 수가 0이거나 모르면 오늘의 말, 견습 포함이 켜져 있으면 견습 수 없이 지기·견습으로', () => {
	const filter = { period: '4', userId: 4, upcoming: '' };
	const today = (club) => ({ ...emptyListText(filter, club), widenMentees: false });
	for (const club of [2887, 0, null, undefined]) {
		for (const unknown of [0, null, undefined])
			assert.deepEqual(emptyListText(filter, club, unknown), today(club));
		// 견습 포함이면 견습 수와 단추는 없고, 지기의 말만 견습으로 든 타임까지 센 것을 말한다.
		assert.deepEqual(emptyListText({ ...filter, includeMentees: true }, club, 591), {
			...today(club),
			text:
				club === 2887
					? '이 기간에는 이 지기가 지기·견습으로 튼 선곡이 없습니다 · 클럽 전체 2,887곡'
					: today(club).text
		});
	}
	assert.deepEqual(emptyListText(filter, 2887, 0), {
		text: '이 기간에는 이 지기의 선곡이 없습니다 · 클럽 전체 2,887곡',
		widenMember: true,
		widenRequested: false,
		widenMentees: false,
		widenPeriod: true
	});
	assert.deepEqual(emptyListText({ ...filter, includeMentees: true }, null, 591), {
		text: '이 기간에는 조건에 맞는 선곡이 없습니다',
		widenMember: true,
		widenRequested: false,
		widenMentees: false,
		widenPeriod: true
	});
});

test('emptyListText: 전체 지기와 시작하지 않은 학기는 견습 버튼이 없다', () => {
	assert.deepEqual(emptyListText({ period: '4', userId: null, upcoming: '' }, null, 591), {
		text: '이 기간에는 조건에 맞는 선곡이 없습니다',
		widenMember: false,
		widenRequested: false,
		widenMentees: false,
		widenPeriod: true
	});
	assert.deepEqual(
		emptyListText({ period: '13', userId: 4, upcoming: '시작 전 · 2027-03-01부터' }, 5, 591),
		{
			text: '아직 시작하지 않은 학기입니다.',
			widenMember: false,
			widenRequested: false,
			widenMentees: false,
			widenPeriod: true
		}
	);
});

test('emptyListText: 전체 기간에 선곡이 있으면 그 수를 견습 뒤, 클럽 앞에 넣고 전체 기간 버튼', () => {
	assert.deepEqual(emptyListText({ period: '12', userId: null, upcoming: '' }, null, null, 12), {
		text: '이 기간에는 조건에 맞는 선곡이 없습니다 · 전체 기간 12곡',
		widenMember: false,
		widenRequested: false,
		widenMentees: false,
		widenPeriod: true
	});
	assert.deepEqual(emptyListText({ period: '4', userId: 4, upcoming: '' }, 40, 3, 12), {
		text: '이 기간에는 이 지기의 선곡이 없습니다 · 견습으로 3곡 · 전체 기간 12곡 · 클럽 전체 40곡',
		widenMember: true,
		widenRequested: false,
		widenMentees: true,
		widenPeriod: true
	});
	// 견습 수 없이·클럽 수 없이
	assert.equal(
		emptyListText({ period: 'current', userId: 4 }, 40, 0, 12).text,
		'이 기간에는 이 지기의 선곡이 없습니다 · 전체 기간 12곡 · 클럽 전체 40곡'
	);
	assert.equal(
		emptyListText({ period: 'custom', userId: 4 }, null, 3, 12).text,
		'이 기간에는 이 지기의 선곡이 없습니다 · 견습으로 3곡 · 전체 기간 12곡'
	);
	assert.equal(
		emptyListText({ period: '4', userId: 4 }, 0, 0, 12).text,
		'이 기간에는 조건에 맞는 선곡이 없습니다 · 전체 기간 12곡'
	);
	assert.equal(
		emptyListText({ period: '4', userId: null, requested: 'true' }, null, null, 1234).text,
		`이 기간에는 조건에 맞는 신청곡이 없습니다 · 전체 기간 ${(1234).toLocaleString()}곡`
	);
	assert.deepEqual(
		emptyListText({ period: '13', userId: 4, upcoming: '시작 전 · 2027-03-01부터' }, 5, 591, 12),
		{
			text: '아직 시작하지 않은 학기입니다 · 전체 기간 12곡',
			widenMember: false,
			widenRequested: false,
			widenMentees: false,
			widenPeriod: true
		}
	);
});

test('emptyListText: 전체 기간에도 없으면 오늘의 말이고 전체 기간 버튼은 없다', () => {
	for (const filter of [
		{ period: '12', userId: null, upcoming: '' },
		{ period: '4', userId: 4, upcoming: '' },
		{ period: 'current', userId: 4, requested: 'true' },
		{ period: '13', userId: 4, upcoming: '시작 전 · 2027-03-01부터' }
	])
		for (const [club, mentees] of [
			[null, null],
			[40, 3],
			[0, 591]
		])
			assert.deepEqual(emptyListText(filter, club, mentees, 0), {
				...emptyListText(filter, club, mentees),
				widenPeriod: false
			});
	assert.deepEqual(emptyListText({ period: '4', userId: 4, upcoming: '' }, 0, 591, 0), {
		text: '이 기간에는 이 지기의 선곡이 없습니다 · 견습으로 591곡',
		widenMember: false,
		widenRequested: false,
		widenMentees: true,
		widenPeriod: false
	});
	assert.deepEqual(
		emptyListText(
			{ period: '13', userId: null, upcoming: '시작 전 · 2027-03-01부터' },
			null,
			null,
			0
		),
		{
			text: '아직 시작하지 않은 학기입니다.',
			widenMember: false,
			widenRequested: false,
			widenMentees: false,
			widenPeriod: false
		}
	);
});

test('emptyListText: 전체 기간의 수를 모르면 오늘의 말에 전체 기간 버튼', () => {
	for (const filter of [
		{ period: '12', userId: null, upcoming: '' },
		{ period: '4', userId: 4, upcoming: '' },
		{ period: 'custom', userId: 4, requested: 'false' },
		{ period: '13', userId: 4, upcoming: '시작 전 · 2027-03-01부터' }
	])
		for (const [club, mentees] of [
			[null, null],
			[40, 3]
		])
			for (const unknown of [null, undefined]) {
				const today = emptyListText(filter, club, mentees);
				assert.deepEqual(emptyListText(filter, club, mentees, unknown), today);
				assert.equal(today.widenPeriod, true);
				assert.equal(today.text.includes('전체 기간'), false);
			}
});

test('emptyListText: 전체 기간은 전체 기간의 수를 쓰지 않고 버튼도 없다', () => {
	for (const wholeCount of [12, 0, null, undefined])
		for (const [filter, club, mentees, text] of [
			[{ period: 'all', userId: null }, null, null, '조건에 맞는 선곡이 없습니다'],
			[
				{ period: 'all', userId: 4 },
				40,
				3,
				'이 지기의 선곡이 없습니다 · 견습으로 3곡 · 클럽 전체 40곡'
			]
		]) {
			const list = emptyListText(filter, club, mentees, wholeCount);
			assert.equal(list.text, text);
			assert.equal(list.widenPeriod, false);
		}
});

// #360: 음반 번호 필터(?cd_id=)
test('readHistoryQuery reads cd_id trimmed, and only when it is set', () => {
	assert.equal(read('cd_id=DG-4471').cd, 'DG-4471');
	assert.equal(read('cd_id=%20dg-4471%20').cd, 'dg-4471');
	assert.equal(read('cd_id=DG+477+5432').cd, 'DG 477 5432');
	for (const search of ['cd_id=', 'cd_id=%20%20', 'cd_id=%09']) {
		assert.equal('cd' in read(search), false, search);
	}
	// 없으면 지금까지와 같은 결과다(키도 생기지 않는다).
	assert.deepEqual(read('period=all&q=바흐&cd_id='), read('period=all&q=바흐'));
	assert.deepEqual(read('cd_id='), DEFAULT);
});

test('readHistoryQuery keeps a 20-character 음반 번호 and drops a longer one', () => {
	const ascii = 'D'.repeat(20);
	assert.equal(read(`cd_id=${ascii}`).cd, ascii);
	assert.equal('cd' in read(`cd_id=${ascii}D`), false);
	// 글자로 센다: 한글 20자, 이모지 20자(UTF-16 으로는 40)도 20자다.
	const hangul = '가'.repeat(20);
	assert.equal(read(`cd_id=${encodeURIComponent(hangul)}`).cd, hangul);
	assert.equal('cd' in read(`cd_id=${encodeURIComponent(`${hangul}가`)}`), false);
	const emoji = '🎵'.repeat(20);
	assert.equal(read(`cd_id=${encodeURIComponent(emoji)}`).cd, emoji);
	// 앞뒤 공백은 세지 않는다(백엔드도 자른 뒤에 센다).
	assert.equal(read(`cd_id=${encodeURIComponent(`  ${ascii}  `)}`).cd, ascii);
});

test('historyHref writes cd_id, and it reads back', () => {
	const filter = { ...DEFAULT, period: 'all', userId: '2', order: 'oldest', cd: 'DG-4471' };
	const href = historyHref(filter);
	assert.equal(href, '/stat/history?period=all&user_id=2&cd_id=DG-4471&order=oldest');
	assert.deepEqual(read(new URL(href, 'http://x').search), filter);
	assert.equal(historyHref({ ...DEFAULT, cd: ' dg 1 ' }), '/stat/history?cd_id=dg+1');
	assert.equal(historyHref({ ...DEFAULT, cd: '' }), '/stat/history');
	assert.equal(historyHref({ ...DEFAULT, cd: '   ' }), '/stat/history');
	assert.equal(historyHref(DEFAULT), '/stat/history');
});

test('every plays/ request of the list carries cd_id', () => {
	const filter = { ...DEFAULT, period: '3', userId: '7', cd: 'DG-4471' };
	assert.equal(params(filter).cd_id, 'DG-4471');
	assert.equal(params(filter, 50).cd_id, 'DG-4471');
	assert.equal(club(filter).cd_id, 'DG-4471');
	assert.equal(mentee(filter).cd_id, 'DG-4471');
	assert.equal(whole(filter).cd_id, 'DG-4471');
	assert.equal(whole(filter).semester_id, undefined);
	assert.equal('cd_id' in params({ ...DEFAULT, period: '3' }), false);
	assert.equal('cd_id' in params({ ...DEFAULT, cd: ' ' }), false);
	// 통계에는 음반 필터가 없다.
	assert.equal(statHref({ ...filter, period: 'all', userId: null }), '/stat?period=all');
});

test('recordingHref opens the 음반 in the same 기간, 지기 and 순서, without the other filters', () => {
	const view = {
		...DEFAULT,
		period: 'custom',
		start: '2026-03-01',
		end: '2026-06-30',
		q: '협주곡',
		userId: '3',
		includeMentees: true,
		requested: 'true',
		era: '바로크',
		order: 'oldest',
		targets: [{ param: 'composer_id', id: '4' }]
	};
	const href = recordingHref({ cd_id: ' DG-4471 ' }, view);
	assert.deepEqual(read(new URL(href, 'http://x').search), {
		...DEFAULT,
		period: 'custom',
		start: '2026-03-01',
		end: '2026-06-30',
		userId: '3',
		includeMentees: true,
		order: 'oldest',
		cd: 'DG-4471'
	});
	assert.equal(
		recordingHref({ cd_id: 'PH 1' }, { ...DEFAULT, period: 'all' }),
		'/stat/history?period=all&cd_id=PH+1'
	);
	// 다른 음반으로 좁힌 목록에서는 그 음반으로 바꾼다.
	assert.equal(
		recordingHref({ cd_id: 'PH-100' }, { ...DEFAULT, cd: 'DG-4471' }),
		'/stat/history?cd_id=PH-100'
	);
});

test('recordingHref links nothing without a 음반 번호 or when the list is already that 음반', () => {
	assert.equal(recordingHref({}, DEFAULT), null);
	assert.equal(recordingHref({ cd_id: null }, DEFAULT), null);
	assert.equal(recordingHref({ cd_id: '  ' }, DEFAULT), null);
	assert.equal(recordingHref({ cd_id: 'DG-4471' }, { ...DEFAULT, cd: 'DG-4471' }), null);
	assert.equal(recordingHref({ cd_id: ' dg-4471 ' }, { ...DEFAULT, cd: 'DG-4471' }), null);
	assert.equal(recordingHref({ cd_id: 'DG-4471' }, { ...DEFAULT, cd: 'dg-4471' }), null);
	// 백엔드가 받지 않을 긴 번호도 링크하지 않는다.
	assert.equal(recordingHref({ cd_id: 'D'.repeat(21) }, DEFAULT), null);
	assert.notEqual(recordingHref({ cd_id: 'D'.repeat(20) }, DEFAULT), null);
});

test('historyFileTags names the 음반 after the id filters, before 시대', () => {
	const filter = {
		...DEFAULT,
		era: '바로크',
		requested: 'true',
		cd: 'DG-4471',
		targets: [{ param: 'composer_id', id: '4' }]
	};
	assert.deepEqual(historyFileTags(filter, { composer_id: '가상 작곡가 A' }), [
		'가상 작곡가 A',
		'음반 DG-4471',
		'바로크',
		'신청곡만',
		''
	]);
	assert.deepEqual(historyFileTags({ ...DEFAULT, cd: 'PH-100' }), ['음반 PH-100', '', '']);
	const long = '가'.repeat(45);
	assert.deepEqual(historyFileTags({ ...DEFAULT, cd: long }), [`음반 ${'가'.repeat(40)}…`, '', '']);
});

// #364: 빈 목록의 '· 모든 시대 12곡'·'· 신청곡 포함 3곡'
const eraWide = (filter) => {
	const p = eraWidePlaysParams({ ...DEFAULT, ...filter }, CURRENT_RANGE);
	return p && Object.fromEntries(p);
};
const requestedWide = (filter) => {
	const p = requestedWidePlaysParams({ ...DEFAULT, ...filter }, CURRENT_RANGE);
	return p && Object.fromEntries(p);
};
const WIDE_TARGETS = [
	{ param: 'composer_id', id: '4' },
	{ param: 'player_id', id: '12' }
];

test('the 모든 시대 count asks nothing without a 시대', () => {
	assert.equal(eraWide({}), null);
	assert.equal(eraWide({ era: '' }), null);
	assert.equal(
		eraWide({ period: '3', q: '바흐', userId: '2', requested: 'true', cd: 'DG-1' }),
		null
	);
});

test('the 모든 시대 count asks one row of the same plays, without the 시대 or the order', () => {
	const rest = {
		q: ' 첼로 ',
		userId: '7',
		includeMentees: true,
		requested: 'false',
		targets: WIDE_TARGETS,
		cd: 'DG-4471',
		order: 'oldest'
	};
	for (const [period, range] of [
		[{ period: '3' }, { semester_id: '3' }],
		[{ period: 'current' }, CURRENT_RANGE],
		[
			{ period: 'custom', start: '2025-03-01', end: '2025-06-30' },
			{ start: '2025-03-01', end: '2025-06-30' }
		],
		[{ period: 'all' }, {}]
	]) {
		const p = eraWide({ ...period, ...rest, era: '바로크' });
		assert.deepEqual(p, {
			...range,
			q: '첼로',
			loose: 'true',
			user_id: '7',
			include_mentees: 'true',
			requested: 'false',
			composer_id: '4',
			player_id: '12',
			cd_id: 'DG-4471',
			limit: '1'
		});
		// 모든 시대의 목록(최근 순)과 다른 것은 limit 뿐이다(offset 은 없다).
		assert.deepEqual(p, { ...params({ ...period, ...rest, era: '', order: '' }), limit: '1' });
		for (const key of ['era', 'order', 'offset']) assert.equal(key in p, false);
	}
	assert.deepEqual(eraWide({ era: '고전' }), { ...CURRENT_RANGE, limit: '1' });
});

test('the 신청곡 포함 count asks nothing without a 신청곡 filter', () => {
	assert.equal(requestedWide({}), null);
	assert.equal(
		requestedWide({ period: '3', q: '바흐', userId: '2', era: '바로크', cd: 'DG-1' }),
		null
	);
});

test('the 신청곡 포함 count asks one row of the same plays, without 신청곡 or the order', () => {
	for (const requested of ['true', 'false']) {
		const filter = {
			period: '3',
			q: ' 첼로 ',
			userId: '7',
			requested,
			era: '바로크',
			targets: WIDE_TARGETS,
			cd: 'DG-4471',
			order: 'oldest'
		};
		const p = requestedWide(filter);
		assert.deepEqual(p, {
			semester_id: '3',
			q: '첼로',
			loose: 'true',
			user_id: '7',
			era: '바로크',
			composer_id: '4',
			player_id: '12',
			cd_id: 'DG-4471',
			limit: '1'
		});
		assert.deepEqual(p, { ...params({ ...filter, requested: '', order: '' }), limit: '1' });
		for (const key of ['requested', 'order', 'offset']) assert.equal(key in p, false);
	}
	assert.deepEqual(requestedWide({ period: 'all', requested: 'true' }), { limit: '1' });
});

test('emptyListText: 시대를 고르면 모든 시대의 수를 넣고 모든 시대 버튼, 0이면 감추고, 모르면 수 없이', () => {
	const view = { period: '12', userId: null, upcoming: '', era: '바로크' };
	assert.deepEqual(emptyListText(view, null, null, null, 12), {
		text: '이 기간에는 조건에 맞는 선곡이 없습니다 · 모든 시대 12곡',
		widenMember: false,
		widenRequested: false,
		widenMentees: false,
		widenPeriod: true,
		widenEra: true
	});
	assert.deepEqual(emptyListText(view, null, null, null, 0), {
		text: '이 기간에는 조건에 맞는 선곡이 없습니다',
		widenMember: false,
		widenRequested: false,
		widenMentees: false,
		widenPeriod: true,
		widenEra: false
	});
	for (const unknown of [null, undefined])
		assert.deepEqual(emptyListText(view, null, null, null, unknown), {
			text: '이 기간에는 조건에 맞는 선곡이 없습니다',
			widenMember: false,
			widenRequested: false,
			widenMentees: false,
			widenPeriod: true,
			widenEra: true
		});
	assert.equal(
		emptyListText({ period: 'all', userId: 4, era: '고전' }, 40, null, null, 1234).text,
		`이 지기의 선곡이 없습니다 · 모든 시대 ${(1234).toLocaleString('ko-KR')}곡 · 클럽 전체 40곡`
	);
});

test('emptyListText: 시대를 고르지 않으면 widenEra 는 false, 넘기지 않으면 없다', () => {
	const today = emptyListText({ period: '12', userId: 4, upcoming: '' }, 40, 3, 12);
	assert.equal('widenEra' in today, false);
	assert.deepEqual(
		emptyListText({ period: '12', userId: 4, upcoming: '', era: '' }, 40, 3, 12, 7),
		{
			...today,
			widenEra: false
		}
	);
});

test('emptyListText: 신청곡 필터가 있으면 신청곡 포함의 수와 버튼, 0이면 감추고, 모르면 수 없이', () => {
	for (const [requested, noun] of [
		['true', '신청곡'],
		['false', '선곡']
	]) {
		const view = { period: '12', userId: null, upcoming: '', requested };
		assert.deepEqual(emptyListText(view, null, null, null, undefined, 3), {
			text: `이 기간에는 조건에 맞는 ${noun}이 없습니다 · 신청곡 포함 3곡`,
			widenMember: false,
			widenRequested: true,
			widenMentees: false,
			widenPeriod: true
		});
		assert.deepEqual(emptyListText(view, null, null, null, undefined, 0), {
			text: `이 기간에는 조건에 맞는 ${noun}이 없습니다`,
			widenMember: false,
			widenRequested: false,
			widenMentees: false,
			widenPeriod: true
		});
		for (const unknown of [null, undefined])
			assert.deepEqual(
				emptyListText(view, null, null, null, undefined, unknown),
				emptyListText(view, null)
			);
		assert.equal(emptyListText(view, null).widenRequested, true);
	}
	// 신청곡 필터가 없으면 그 수를 쓰지 않는다.
	assert.deepEqual(
		emptyListText({ period: '12', userId: null }, null, null, null, undefined, 3),
		emptyListText({ period: '12', userId: null }, null)
	);
});

test('emptyListText: 수의 차례는 견습·전체 기간·신청곡 포함·모든 시대·클럽 전체', () => {
	const view = { period: '4', userId: 4, upcoming: '', requested: 'true', era: '바로크' };
	assert.deepEqual(emptyListText(view, 40, 3, 12, 9, 5), {
		text: '이 기간에는 이 지기의 신청곡이 없습니다 · 견습으로 3곡 · 전체 기간 12곡 · 신청곡 포함 5곡 · 모든 시대 9곡 · 클럽 전체 40곡',
		widenMember: true,
		widenRequested: true,
		widenMentees: true,
		widenPeriod: true,
		widenEra: true
	});
	// 클럽 수 없이
	assert.equal(
		emptyListText(view, null, 3, 12, 9, 5).text,
		'이 기간에는 이 지기의 신청곡이 없습니다 · 견습으로 3곡 · 전체 기간 12곡 · 신청곡 포함 5곡 · 모든 시대 9곡'
	);
	// 전체 지기
	assert.equal(
		emptyListText({ ...view, userId: null }, null, null, 12, 9, 5).text,
		'이 기간에는 조건에 맞는 신청곡이 없습니다 · 전체 기간 12곡 · 신청곡 포함 5곡 · 모든 시대 9곡'
	);
	// 둘 다 0이면 두 버튼이 없고 오늘의 말이다.
	assert.deepEqual(emptyListText(view, 40, 3, 12, 0, 0), {
		...emptyListText({ ...view, era: undefined }, 40, 3, 12),
		widenRequested: false,
		widenEra: false
	});
});

test('emptyListText: 시작하지 않은 학기는 두 수를 쓰지 않고 두 버튼도 없다', () => {
	const view = {
		period: '13',
		userId: 4,
		upcoming: '시작 전 · 2027-03-01부터',
		requested: 'false',
		era: '바로크'
	};
	for (const [eraCount, requestedCount] of [
		[9, 5],
		[0, 0],
		[null, null]
	])
		assert.deepEqual(emptyListText(view, 40, 3, 12, eraCount, requestedCount), {
			text: '아직 시작하지 않은 학기입니다 · 전체 기간 12곡',
			widenMember: false,
			widenRequested: false,
			widenMentees: false,
			widenPeriod: true,
			widenEra: false
		});
	// 전체 기간은 시작하지 않은 학기가 아니다(오늘의 showWidenEra 와 같다).
	assert.equal(emptyListText({ ...view, period: 'all' }, 40, 3, 12, 9, 5).widenEra, true);
});

// #384: 검색어가 음반 번호이면 빈 목록이 '· 음반 번호 DG-4471 3곡'과 '음반 번호로 찾기'를 보인다.
const cdSearch = (filter) => {
	const p = cdSearchPlaysParams({ ...DEFAULT, ...filter }, CURRENT_RANGE);
	return p && Object.fromEntries(p);
};

test('the 음반 번호 count asks nothing without a search, with a 음반 filter, or past 20 characters', () => {
	assert.equal(cdSearch({}), null);
	assert.equal(cdSearch({ q: '   ' }), null);
	assert.equal(cdSearch({ q: 'DG-4471', cd: 'PH-100' }), null);
	assert.equal(cdSearch({ q: 'A'.repeat(21) }), null);
	assert.equal(cdSearch({ q: `  ${'가'.repeat(21)}  ` }), null);
	assert.deepEqual(cdSearch({ q: ` ${'가'.repeat(20)} ` }), {
		...CURRENT_RANGE,
		cd_id: '가'.repeat(20),
		limit: '1'
	});
});

test('the 음반 번호 count asks one row of the same plays, with the search as cd_id', () => {
	const rest = {
		userId: '7',
		includeMentees: true,
		requested: 'true',
		era: '바로크',
		targets: WIDE_TARGETS,
		order: 'oldest'
	};
	for (const [period, range] of [
		[{ period: '3' }, { semester_id: '3' }],
		[{ period: 'current' }, CURRENT_RANGE],
		[
			{ period: 'custom', start: '2025-03-01', end: '2025-06-30' },
			{ start: '2025-03-01', end: '2025-06-30' }
		],
		[{ period: 'all' }, {}]
	]) {
		const p = cdSearch({ ...period, ...rest, q: ' DG-4471 ' });
		assert.deepEqual(p, {
			...range,
			user_id: '7',
			include_mentees: 'true',
			requested: 'true',
			era: '바로크',
			composer_id: '4',
			player_id: '12',
			cd_id: 'DG-4471',
			limit: '1'
		});
		// 그 음반의 목록(최근 순)과 다른 것은 limit 뿐이다(offset 은 없다).
		assert.deepEqual(p, {
			...params({ ...period, ...rest, cd: 'DG-4471', order: '' }),
			limit: '1'
		});
		for (const key of ['q', 'loose', 'order', 'offset']) assert.equal(key in p, false);
	}
	assert.deepEqual(cdSearch({ q: 'dg-4471' }), { ...CURRENT_RANGE, cd_id: 'dg-4471', limit: '1' });
});

test('emptyListText: 음반 번호의 수를 첫 문장 바로 뒤에 넣고 음반 번호로 찾기 버튼', () => {
	const found = { cd: 'DG-4471', count: 3 };
	assert.deepEqual(
		emptyListText(
			{ period: '12', userId: null, upcoming: '' },
			null,
			null,
			null,
			undefined,
			undefined,
			found
		),
		{
			text: '이 기간에는 조건에 맞는 선곡이 없습니다 · 음반 번호 DG-4471 3곡',
			widenMember: false,
			widenRequested: false,
			widenMentees: false,
			widenPeriod: true,
			searchCd: true
		}
	);
	assert.deepEqual(
		emptyListText(
			{ period: '12', userId: 4, upcoming: '', requested: 'true', era: '바로크' },
			40,
			2,
			12,
			7,
			5,
			found
		),
		{
			text:
				'이 기간에는 이 지기의 신청곡이 없습니다 · 음반 번호 DG-4471 3곡 · 견습으로 2곡 · 전체 기간 12곡' +
				' · 신청곡 포함 5곡 · 모든 시대 7곡 · 클럽 전체 40곡',
			widenMember: true,
			widenRequested: true,
			widenMentees: true,
			widenPeriod: true,
			widenEra: true,
			searchCd: true
		}
	);
	assert.equal(
		emptyListText({ period: 'all', userId: 4 }, 0, 2, null, undefined, undefined, {
			cd: 'PH-100',
			count: 1234
		}).text,
		`이 지기의 선곡이 없습니다 · 음반 번호 PH-100 ${(1234).toLocaleString('ko-KR')}곡 · 견습으로 2곡`
	);
});

test('emptyListText: 음반 번호의 수가 0 이거나 모르거나 시작하지 않은 학기면 오늘의 말, 넘기지 않으면 searchCd 가 없다', () => {
	for (const view of [
		{ period: '12', userId: null, upcoming: '' },
		{ period: 'all', userId: 4, upcoming: '', era: '고전' },
		{ period: '13', userId: 4, upcoming: '시작 전 · 2027-03-01부터' }
	]) {
		const today = emptyListText(view, 40, 3, 12, 9, 5);
		assert.equal('searchCd' in today, false);
		for (const count of [0, null, undefined])
			assert.deepEqual(emptyListText(view, 40, 3, 12, 9, 5, { cd: 'DG-4471', count }), {
				...today,
				searchCd: false
			});
		assert.deepEqual(emptyListText(view, 40, 3, 12, 9, 5, { cd: '', count: 3 }), {
			...today,
			searchCd: false
		});
	}
	assert.deepEqual(
		emptyListText(
			{ period: '13', userId: 4, upcoming: '시작 전 · 2027-03-01부터' },
			40,
			3,
			12,
			9,
			5,
			{ cd: 'DG-4471', count: 3 }
		),
		{
			text: '아직 시작하지 않은 학기입니다 · 전체 기간 12곡',
			widenMember: false,
			widenRequested: false,
			widenMentees: false,
			widenPeriod: true,
			searchCd: false
		}
	);
});

test('readHistoryQuery reads weekday and slot, and historyHref writes them back after cd_id', () => {
	assert.deepEqual(read('weekday=0&slot=3'), { ...DEFAULT, weekday: '0', slot: '3' });
	assert.equal(read('weekday=6').weekday, '6');
	assert.equal(read('slot=24').slot, '24');
	assert.equal(
		historyHref({ ...DEFAULT, weekday: '0', slot: '3' }),
		'/stat/history?weekday=0&slot=3'
	);
	const filter = {
		...DEFAULT,
		period: '3',
		userId: '2',
		includeMentees: true,
		requested: 'false',
		era: '바로크',
		order: 'oldest',
		targets: [
			{ param: 'composer_id', id: '4' },
			{ param: 'music_id', id: '9' }
		],
		cd: 'DG-4471',
		weekday: '4',
		slot: '2'
	};
	const href = historyHref(filter);
	assert.equal(
		href,
		'/stat/history?semester_id=3&user_id=2&include_mentees=true&requested=false&era=%EB%B0%94%EB%A1%9C%ED%81%AC' +
			'&composer_id=4&music_id=9&cd_id=DG-4471&weekday=4&slot=2&order=oldest'
	);
	assert.deepEqual(read(new URL(href, 'http://x').search), filter);
});

test('a wrong weekday or slot reads as no filter, so a bad link never brings the 400', () => {
	for (const value of ['7', '-1', '%EC%9B%94', '1.5', '', '00', '%200', '0%20', '+0', '9']) {
		assert.equal('weekday' in read(`weekday=${value}`), false, value);
	}
	for (const value of ['0', '-2', '1.5', 'abc', '25', '99', '03', '1e1', '']) {
		assert.equal('slot' in read(`slot=${value}`), false, value);
	}
	assert.deepEqual(read('weekday=9&slot=0'), DEFAULT);
	// 직접 만든 필터의 틀린 값도 쓰지 않는다.
	assert.equal(historyHref({ ...DEFAULT, weekday: '7', slot: '25' }), '/stat/history');
	assert.equal(historyHref({ ...DEFAULT, weekday: '', slot: '' }), '/stat/history');
	assert.equal('weekday' in params({ weekday: '월', slot: '0' }), false);
	assert.equal('slot' in params({ weekday: '월', slot: '0' }), false);
});

test('every plays/ request of the list carries weekday and slot, so the side counts match', () => {
	const filter = {
		...DEFAULT,
		period: '3',
		q: 'DG-4471',
		userId: '7',
		requested: 'true',
		era: '낭만',
		weekday: '0',
		slot: '3'
	};
	for (const p of [
		params(filter),
		params(filter, 50),
		club(filter),
		mentee(filter),
		whole(filter),
		eraWide(filter),
		requestedWide(filter),
		cdSearch(filter)
	]) {
		assert.equal(p.weekday, '0');
		assert.equal(p.slot, '3');
	}
	assert.deepEqual(Object.keys(params({ weekday: '0' })), ['start', 'end', 'weekday', 'limit']);
	assert.equal('weekday' in params({ slot: '3' }), false);
	assert.equal('slot' in params({ weekday: '0' }), false);
});

test('통계 keeps weekday and slot; a target link, 곡·연주·음반 links drop both; a 지기 link keeps them', () => {
	const view = { ...DEFAULT, period: '3', era: '바로크', weekday: '0', slot: '3' };
	assert.equal(
		statHref(view),
		'/stat?semester_id=3&era=%EB%B0%94%EB%A1%9C%ED%81%AC&weekday=0&slot=3'
	);
	assert.equal(targetHistoryHref('player_id', 5, '3'), '/stat/history?semester_id=3&player_id=5');
	const work = playWorkHref({ music_id: 9, music_title: '가상 곡' }, view);
	assert.equal(work, '/stat/history?semester_id=3&music_id=9');
	const [performer] = performerEntries(
		{ player_names: ['피아노: 가상 연주자'], player_ids: [11] },
		view
	);
	assert.equal(performer.href, '/stat/history?semester_id=3&player_id=11');
	assert.equal(recordingHref({ cd_id: 'PH-1' }, view), '/stat/history?semester_id=3&cd_id=PH-1');
	assert.equal(
		jigiHistoryHref('가상일', false, null, view, 1),
		'/stat/history?semester_id=3&user_id=1&era=%EB%B0%94%EB%A1%9C%ED%81%AC&weekday=0&slot=3'
	);
});

test('weekdayText and slotText name the filter; historyFileTags puts them after 음반, before 시대', () => {
	assert.deepEqual(['0', '1', '2', '3', '4', '5', '6'].map(weekdayText), [
		'월요일',
		'화요일',
		'수요일',
		'목요일',
		'금요일',
		'토요일',
		'일요일'
	]);
	assert.equal(slotText('3'), '3타임');
	for (const bad of ['', '7', undefined, null, 0]) assert.equal(weekdayText(bad), '', String(bad));
	for (const bad of ['', '0', '25', undefined, 3]) assert.equal(slotText(bad), '', String(bad));
	const filter = { ...DEFAULT, cd: 'DG-4471', era: '바로크', weekday: '0', slot: '3' };
	assert.deepEqual(historyFileTags(filter), ['음반 DG-4471', '월요일', '3타임', '바로크', '', '']);
	assert.deepEqual(historyFileTags({ ...DEFAULT, slot: '3' }), ['3타임', '', '']);
	assert.deepEqual(historyFileTags({ ...DEFAULT, weekday: '9' }), ['', '']);
});

test('targetHistoryHref and workHistoryHref open one 요일 when the member has a weekday (학기 결산)', () => {
	assert.equal(
		workHistoryHref(20, '2', { userId: 5, era: '바로크', weekday: '5' }),
		'/stat/history?semester_id=2&user_id=5&era=%EB%B0%94%EB%A1%9C%ED%81%AC&music_id=20&weekday=5'
	);
	assert.equal(
		targetHistoryHref('conductor_id', 6, '2', { weekday: '0' }),
		'/stat/history?semester_id=2&conductor_id=6&weekday=0'
	);
	assert.deepEqual(read(targetHistoryHref('player_id', 5, '2', { weekday: '6' }).split('?')[1]), {
		...DEFAULT,
		period: '2',
		targets: [{ param: 'player_id', id: '5' }],
		weekday: '6'
	});
	// 모든 요일('')이나 틀린 값은 쓰지 않는다.
	for (const weekday of ['', '7', '토', ' 5', undefined]) {
		assert.equal(
			targetHistoryHref('player_id', 5, '2', { weekday }),
			'/stat/history?semester_id=2&player_id=5'
		);
	}
});

// #422: 타임 하나로 좁힌 학기 결산의 곡·연주자 행은 그 타임의 선곡 기록을 연다.
test('targetHistoryHref and workHistoryHref open one 타임 when the member has a slot (학기 결산)', () => {
	assert.equal(
		workHistoryHref(20, '2', { userId: 5, era: '바로크', weekday: '5', slot: '3' }),
		'/stat/history?semester_id=2&user_id=5&era=%EB%B0%94%EB%A1%9C%ED%81%AC&music_id=20&weekday=5&slot=3'
	);
	assert.equal(
		targetHistoryHref('orchestra_id', 1, '2', { slot: '3' }),
		'/stat/history?semester_id=2&orchestra_id=1&slot=3'
	);
	assert.deepEqual(read(targetHistoryHref('player_id', 5, '2', { slot: '4' }).split('?')[1]), {
		...DEFAULT,
		period: '2',
		targets: [{ param: 'player_id', id: '5' }],
		slot: '4'
	});
	// 모든 타임('')이나 틀린 값은 쓰지 않는다.
	for (const slot of ['', '0', '25', '3.5', ' 3', undefined]) {
		assert.equal(
			targetHistoryHref('player_id', 5, '2', { slot }),
			'/stat/history?semester_id=2&player_id=5'
		);
	}
});

// #401: 요일·타임 필터가 있는 빈 목록의 '· 모든 요일 12곡'과 '모든 요일에서 찾기'
const scheduleWide = (filter) => {
	const p = scheduleWidePlaysParams({ ...DEFAULT, ...filter }, CURRENT_RANGE);
	return p && Object.fromEntries(p);
};

test('the 모든 요일·타임 count asks nothing without a 요일 or 타임, or with wrong ones', () => {
	assert.equal(scheduleWide({}), null);
	assert.equal(scheduleWide({ weekday: '', slot: '' }), null);
	assert.equal(scheduleWide({ weekday: '9', slot: '0' }), null);
	assert.equal(scheduleWide({ weekday: '7', slot: '1.5' }), null);
	assert.equal(
		scheduleWide({
			period: '3',
			q: '바흐',
			userId: '2',
			requested: 'true',
			era: '바로크',
			cd: 'DG-1'
		}),
		null
	);
});

test('the 모든 요일·타임 count asks one row of the same plays, without 요일, 타임 or the order', () => {
	const rest = {
		q: ' 첼로 ',
		userId: '7',
		includeMentees: true,
		requested: 'false',
		era: '바로크',
		targets: WIDE_TARGETS,
		cd: 'DG-4471',
		order: 'oldest'
	};
	for (const schedule of [{ weekday: '5' }, { slot: '3' }, { weekday: '0', slot: '2' }])
		for (const [period, range] of [
			[{ period: '3' }, { semester_id: '3' }],
			[{ period: 'current' }, CURRENT_RANGE],
			[
				{ period: 'custom', start: '2025-03-01', end: '2025-06-30' },
				{ start: '2025-03-01', end: '2025-06-30' }
			],
			[{ period: 'all' }, {}]
		]) {
			const p = scheduleWide({ ...period, ...rest, ...schedule });
			assert.deepEqual(p, {
				...range,
				q: '첼로',
				loose: 'true',
				user_id: '7',
				include_mentees: 'true',
				requested: 'false',
				era: '바로크',
				composer_id: '4',
				player_id: '12',
				cd_id: 'DG-4471',
				limit: '1'
			});
			// 모든 요일·타임의 목록(최근 순)과 다른 것은 limit 뿐이다(offset 은 없다).
			assert.deepEqual(p, {
				...params({ ...period, ...rest, order: '' }),
				limit: '1'
			});
			for (const key of ['weekday', 'slot', 'order', 'offset']) assert.equal(key in p, false);
		}
	// 틀린 타임은 없는 것이다: 요일만 있는 것과 같다.
	assert.deepEqual(scheduleWide({ weekday: '6', slot: '99' }), { ...CURRENT_RANGE, limit: '1' });
});

test('scheduleWideLabel names the filters set: 요일, 타임 or 요일·타임', () => {
	assert.equal(scheduleWideLabel({ weekday: '0' }), '요일');
	assert.equal(scheduleWideLabel({ weekday: '6', slot: '' }), '요일');
	assert.equal(scheduleWideLabel({ slot: '3' }), '타임');
	assert.equal(scheduleWideLabel({ weekday: '', slot: '1' }), '타임');
	assert.equal(scheduleWideLabel({ weekday: '5', slot: '3' }), '요일·타임');
	assert.equal(scheduleWideLabel({}), '');
	assert.equal(scheduleWideLabel({ weekday: '', slot: '' }), '');
	assert.equal(scheduleWideLabel({ weekday: '7', slot: '0' }), '');
	assert.equal(scheduleWideLabel({ weekday: '월', slot: '99' }), '');
});

test('emptyListText: 요일·타임을 고르면 그 필터를 푼 수와 버튼, 0이면 감추고, 모르면 수 없이', () => {
	const view = { period: '12', userId: null, upcoming: '' };
	const base = {
		widenMember: false,
		widenRequested: false,
		widenMentees: false,
		widenPeriod: true
	};
	assert.deepEqual(
		emptyListText(view, null, null, null, undefined, undefined, undefined, {
			label: '요일',
			count: 12
		}),
		{
			text: '이 기간에는 조건에 맞는 선곡이 없습니다 · 모든 요일 12곡',
			...base,
			widenSchedule: true
		}
	);
	assert.deepEqual(
		emptyListText(view, null, null, null, undefined, undefined, undefined, {
			label: '요일',
			count: 0
		}),
		{ text: '이 기간에는 조건에 맞는 선곡이 없습니다', ...base, widenSchedule: false }
	);
	for (const unknown of [null, undefined])
		assert.deepEqual(
			emptyListText(view, null, null, null, undefined, undefined, undefined, {
				label: '요일',
				count: unknown
			}),
			{ text: '이 기간에는 조건에 맞는 선곡이 없습니다', ...base, widenSchedule: true }
		);
	for (const label of ['타임', '요일·타임'])
		assert.equal(
			emptyListText(view, null, null, null, undefined, undefined, undefined, {
				label,
				count: 1234
			}).text,
			`이 기간에는 조건에 맞는 선곡이 없습니다 · 모든 ${label} ${(1234).toLocaleString('ko-KR')}곡`
		);
	// 요일도 타임도 없으면(label '') 수를 쓰지 않고 버튼도 없다.
	assert.deepEqual(
		emptyListText(view, null, null, null, undefined, undefined, undefined, { label: '', count: 5 }),
		{ text: '이 기간에는 조건에 맞는 선곡이 없습니다', ...base, widenSchedule: false }
	);
});

test('emptyListText: 모든 요일의 수는 모든 시대 뒤, 클럽 전체 앞이고, 넘기지 않으면 widenSchedule 이 없다', () => {
	const view = { period: '4', userId: 4, upcoming: '', requested: 'true', era: '바로크' };
	const found = { cd: 'DG-4471', count: 3 };
	assert.deepEqual(emptyListText(view, 40, 2, 12, 9, 5, found, { label: '요일·타임', count: 7 }), {
		text:
			'이 기간에는 이 지기의 신청곡이 없습니다 · 음반 번호 DG-4471 3곡 · 견습으로 2곡 · 전체 기간 12곡' +
			' · 신청곡 포함 5곡 · 모든 시대 9곡 · 모든 요일·타임 7곡 · 클럽 전체 40곡',
		widenMember: true,
		widenRequested: true,
		widenMentees: true,
		widenPeriod: true,
		widenEra: true,
		searchCd: true,
		widenSchedule: true
	});
	// 전체 지기, 전체 기간
	assert.equal(
		emptyListText(
			{ period: 'all', userId: null, era: '고전' },
			null,
			null,
			null,
			9,
			undefined,
			undefined,
			{
				label: '타임',
				count: 4
			}
		).text,
		'조건에 맞는 선곡이 없습니다 · 모든 시대 9곡 · 모든 타임 4곡'
	);
	const today = emptyListText(view, 40, 2, 12, 9, 5, found);
	assert.equal('widenSchedule' in today, false);
	// 0이면 버튼만 없고 말은 오늘과 같다.
	assert.deepEqual(emptyListText(view, 40, 2, 12, 9, 5, found, { label: '요일', count: 0 }), {
		...today,
		widenSchedule: false
	});
});

test('emptyListText: 시작하지 않은 학기는 모든 요일의 수를 쓰지 않고 버튼도 없다', () => {
	const view = { period: '13', userId: 4, upcoming: '시작 전 · 2027-03-01부터' };
	for (const count of [7, 0, null])
		assert.deepEqual(
			emptyListText(view, 40, 3, 12, undefined, undefined, undefined, { label: '요일', count }),
			{
				text: '아직 시작하지 않은 학기입니다 · 전체 기간 12곡',
				widenMember: false,
				widenRequested: false,
				widenMentees: false,
				widenPeriod: true,
				widenSchedule: false
			}
		);
	// 전체 기간은 시작하지 않은 학기가 아니다.
	assert.equal(
		emptyListText({ ...view, period: 'all' }, 40, 3, 12, undefined, undefined, undefined, {
			label: '요일',
			count: 7
		}).widenSchedule,
		true
	);
});

test('emptyListText: 고른 요일·타임·시대(narrowed)를 지기의 말에 넣고, 버튼은 그대로다', () => {
	const view = { period: '2', userId: 1, upcoming: '', includeMentees: true, era: '낭만' };
	const counts = [1, null, 8, 4, undefined, undefined, { label: '타임', count: 20 }];
	const today = emptyListText(view, ...counts);
	assert.equal(
		today.text,
		'이 기간에는 이 지기가 지기·견습으로 튼 선곡이 없습니다 · 전체 기간 8곡 · 모든 시대 4곡 · 모든 타임 20곡 · 클럽 전체 1곡'
	);
	assert.deepEqual(emptyListText({ ...view, narrowed: '2타임 낭만' }, ...counts), {
		...today,
		text: '이 기간에는 이 지기가 지기·견습으로 튼 2타임 낭만 선곡이 없습니다 · 전체 기간 8곡 · 모든 시대 4곡 · 모든 타임 20곡 · 클럽 전체 1곡'
	});
	// 비었으면 오늘의 말과 같다.
	assert.deepEqual(emptyListText({ ...view, narrowed: '' }, ...counts), today);
	// 시대 미상도 eraText 의 이름 그대로
	assert.equal(
		emptyListText({ period: 'all', userId: 1, era: '?', narrowed: '시대 미상' }, 3).text,
		'이 지기의 시대 미상 선곡이 없습니다 · 클럽 전체 3곡'
	);
});

test('emptyListText: 견습 포함이면 지기의 말이 지기·견습으로 튼 선곡이고, 뒤의 수와 단추는 그대로다', () => {
	const view = { period: '2', userId: 1, upcoming: '', era: '낭만', narrowed: '2타임 낭만' };
	const counts = [1, 6, 8, 4, undefined, undefined, { label: '타임', count: 20 }];
	const plain = emptyListText(view, ...counts);
	assert.equal(
		plain.text,
		'이 기간에는 이 지기의 2타임 낭만 선곡이 없습니다 · 견습으로 6곡 · 전체 기간 8곡 · 모든 시대 4곡' +
			' · 모든 타임 20곡 · 클럽 전체 1곡'
	);
	const mentees = { ...view, includeMentees: true };
	assert.deepEqual(emptyListText(mentees, ...counts), {
		...plain,
		widenMentees: false,
		text:
			'이 기간에는 이 지기가 지기·견습으로 튼 2타임 낭만 선곡이 없습니다 · 전체 기간 8곡 · 모든 시대 4곡' +
			' · 모든 타임 20곡 · 클럽 전체 1곡'
	});
	// narrowed 가 없으면 '튼 선곡'
	assert.equal(
		emptyListText({ ...mentees, narrowed: '' }, 41).text,
		'이 기간에는 이 지기가 지기·견습으로 튼 선곡이 없습니다 · 클럽 전체 41곡'
	);
	// 신청곡만이면 '튼 낭만 신청곡', 음반 번호의 수는 여전히 첫 문장 바로 뒤
	assert.equal(
		emptyListText(
			{ ...mentees, requested: 'true', narrowed: '낭만' },
			41,
			null,
			8,
			undefined,
			undefined,
			{ cd: 'DG-4471', count: 3 }
		).text,
		'이 기간에는 이 지기가 지기·견습으로 튼 낭만 신청곡이 없습니다 · 음반 번호 DG-4471 3곡 · 전체 기간 8곡' +
			' · 클럽 전체 41곡'
	);
	// 전체 기간이면 '이 기간에는' 없이
	assert.deepEqual(emptyListText({ period: 'all', userId: 1, includeMentees: true }, 41), {
		text: '이 지기가 지기·견습으로 튼 선곡이 없습니다 · 클럽 전체 41곡',
		widenMember: true,
		widenRequested: false,
		widenMentees: false,
		widenPeriod: false
	});
	assert.equal(
		emptyListText({ period: 'all', userId: 1, includeMentees: false }, 41).text,
		'이 지기의 선곡이 없습니다 · 클럽 전체 41곡'
	);
	// 지기가 없는 말('조건에 맞는')과 시작하지 않은 학기의 말은 그대로다.
	assert.deepEqual(
		emptyListText({ ...mentees, userId: null }, ...counts),
		emptyListText({ ...view, userId: null }, ...counts)
	);
	assert.equal(
		emptyListText({ ...mentees, userId: 1 }, 0).text,
		'이 기간에는 조건에 맞는 선곡이 없습니다'
	);
	assert.equal(
		emptyListText({ ...mentees, period: '13', upcoming: '시작 전' }, 40, 3, 12).text,
		'아직 시작하지 않은 학기입니다 · 전체 기간 12곡'
	);
});

test('emptyListText: 신청곡만이면 narrowed 뒤에 신청곡, 음반 번호의 수는 여전히 첫 문장 바로 뒤', () => {
	const view = { period: '4', userId: 4, upcoming: '', requested: 'true', era: '바로크' };
	const found = { cd: 'DG-4471', count: 3 };
	const narrowed = { ...view, narrowed: '토요일 바로크' };
	assert.equal(
		emptyListText(narrowed, 40, 2, 12, 9, 5, found, { label: '요일', count: 7 }).text,
		'이 기간에는 이 지기의 토요일 바로크 신청곡이 없습니다 · 음반 번호 DG-4471 3곡 · 견습으로 2곡' +
			' · 전체 기간 12곡 · 신청곡 포함 5곡 · 모든 시대 9곡 · 모든 요일 7곡 · 클럽 전체 40곡'
	);
	// 클럽 수를 몰라도 견습이 있으면 지기의 말
	assert.equal(
		emptyListText(narrowed, null, 2).text,
		'이 기간에는 이 지기의 토요일 바로크 신청곡이 없습니다 · 견습으로 2곡'
	);
});

test('emptyListText: narrowed 는 지기가 없는 말과 시작하지 않은 학기의 말을 바꾸지 않는다', () => {
	const noUser = { period: '2', userId: null, upcoming: '', era: '중세' };
	const counts = [null, null, null, 5, undefined, undefined, { label: '타임', count: 0 }];
	assert.deepEqual(
		emptyListText({ ...noUser, narrowed: '2타임 중세' }, ...counts),
		emptyListText(noUser, ...counts)
	);
	assert.equal(
		emptyListText({ ...noUser, narrowed: '2타임 중세' }, ...counts).text,
		'이 기간에는 조건에 맞는 선곡이 없습니다 · 모든 시대 5곡'
	);
	// 지기를 골랐어도 클럽도 0이면 '조건에 맞는'
	assert.equal(
		emptyListText({ ...noUser, userId: 1, narrowed: '2타임 중세' }, 0).text,
		'이 기간에는 조건에 맞는 선곡이 없습니다'
	);
	const upcoming = { period: '13', userId: 4, upcoming: '시작 전 · 2027-03-01부터', era: '낭만' };
	assert.deepEqual(
		emptyListText({ ...upcoming, narrowed: '월요일 3타임 낭만' }, 40, 3, 12),
		emptyListText(upcoming, 40, 3, 12)
	);
	assert.equal(
		emptyListText({ ...upcoming, narrowed: '월요일 3타임 낭만' }, 40, 3, 12).text,
		'아직 시작하지 않은 학기입니다 · 전체 기간 12곡'
	);
});
