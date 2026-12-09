import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PLACE_FILTERS,
  DEFAULT_PREFERENCES,
  INITIAL_EVENTS,
  INITIAL_PLACES,
} from '../data/mockData';
import {
  buildNewEvent,
  describeVoiceResults,
  resolveVoiceSearch,
  toggleEventTag,
  COST_SLIDER_STOPS,
  DISTANCE_SLIDER_OVER_10_VALUE,
  filterAndSortPlaces,
  filterEvents,
  formatCostPreference,
  formatDistancePreference,
  getActiveFilterChips,
  getNearestCostSliderIndex,
  getRecommendedItems,
  inferPreferredResultTab,
  isCostSliderStop,
  isDistanceSliderValue,
  milesToDistanceSliderValue,
  parseCustomCostInput,
  parseCustomDistanceInput,
  removeFilterChip,
  resolveDistanceSliderChange,
  sanitizeCustomCostDigits,
  validateCreateEventForm,
} from './thirdPlaceLogic';

test('mock data contains 125 total items (77 events, 48 places) and unique IDs', () => {
  assert.equal(INITIAL_EVENTS.length, 77);
  assert.equal(INITIAL_PLACES.length, 48);
  assert.equal(INITIAL_EVENTS.length + INITIAL_PLACES.length, 125);

  const uniqueEventIds = new Set(INITIAL_EVENTS.map((e) => e.id));
  const uniquePlaceIds = new Set(INITIAL_PLACES.map((p) => p.id));
  assert.equal(uniqueEventIds.size, INITIAL_EVENTS.length);
  assert.equal(uniquePlaceIds.size, INITIAL_PLACES.length);
});

test('all events and places have 1 to 5 tags and replace Accessible with Wheelchair Accessible', () => {
  for (const evt of INITIAL_EVENTS) {
    assert.ok(evt.tags.length >= 1 && evt.tags.length <= 5, `Event ${evt.id} tag count: ${evt.tags.length}`);
    assert.equal(evt.tags.includes('Accessible'), false, `Event ${evt.id} still uses Accessible`);
  }
  for (const plc of INITIAL_PLACES) {
    assert.ok(plc.tags.length >= 1 && plc.tags.length <= 5, `Place ${plc.id} tag count: ${plc.tags.length}`);
    assert.equal(plc.tags.includes('Accessible'), false, `Place ${plc.id} still uses Accessible`);
    if (plc.seatingType === 'Outdoor Patio') {
      assert.ok(plc.tags.includes('Outdoor Seating'), `Outdoor place ${plc.id} missing Outdoor Seating`);
    }
  }
});

test('filterAndSortPlaces applies WiFi, power supply, noise, open till, and distance sorting', () => {
  const filtered = filterAndSortPlaces(INITIAL_PLACES, '', {
    ...DEFAULT_PLACE_FILTERS,
    wifiOnly: true,
    powerSupply: true,
    laptopFriendly: true,
    openTill: '9 PM',
    sortBy: 'Distance',
  });

  assert.ok(filtered.length >= 2);
  for (const place of filtered) {
    assert.equal(place.hasWifi, true);
    assert.equal(place.powerSupply, true);
    assert.equal(place.laptopFriendly, true);
    assert.ok(place.openTillHour >= 21);
  }
  for (let i = 1; i < filtered.length; i += 1) {
    assert.ok(filtered[i - 1].distanceMiles <= filtered[i].distanceMiles);
  }
});

test('filterAndSortPlaces returns multiple WFH cafes with WiFi, power supply, and Light noise', () => {
  const filtered = filterAndSortPlaces(INITIAL_PLACES, 'WFH friendly cafe', {
    ...DEFAULT_PLACE_FILTERS,
    wifiOnly: true,
    powerSupply: true,
    laptopFriendly: true,
    noiseLevel: 'Light',
    sortBy: 'Distance',
  });

  assert.ok(filtered.length >= 6);
  for (const place of filtered) {
    assert.equal(place.hasWifi, true);
    assert.equal(place.powerSupply, true);
    assert.equal(place.laptopFriendly, true);
    assert.equal(place.noiseLevel, 'Light');
  }
});

test('getActiveFilterChips and removeFilterChip produce expected compact labels and removals', () => {
  const activeFilters = {
    ...DEFAULT_PLACE_FILTERS,
    wifiOnly: true,
    powerSupply: true,
    laptopFriendly: true,
  };

  const chips = getActiveFilterChips(activeFilters);
  assert.deepEqual(
    chips.map((c) => c.label),
    ['WiFi Only', 'Power Sup.', 'Laptop OK']
  );

  const afterRemove = removeFilterChip(activeFilters, 'powerSupply');
  assert.equal(afterRemove.powerSupply, false);
  assert.equal(afterRemove.wifiOnly, true);
  assert.equal(getActiveFilterChips(afterRemove).length, 2);
});

test('filterEvents matches chess voice query to Open Chess, NYPL Friday Morning, and Chess Game Night', () => {
  const results = filterEvents(INITIAL_EVENTS, 'Find chess events near me');
  const names = results.map((e) => e.name);
  assert.ok(names.includes('Open Chess'));
  assert.ok(names.includes('NYPL Friday Morning'));
  assert.ok(names.includes('Chess Game Night'));
  assert.equal(results.length, 3);
});

test('filterEvents and inferPreferredResultTab return matching events for board game cafes and board room queries', () => {
  const cafePluralResults = filterEvents(INITIAL_EVENTS, 'board game cafes');
  const cafeSingularResults = filterEvents(INITIAL_EVENTS, 'board game cafe');
  assert.ok(cafePluralResults.length >= 6);
  assert.equal(cafePluralResults.length, cafeSingularResults.length);
  assert.equal(inferPreferredResultTab('board game cafes'), 'events');

  const boardRoomResults = filterEvents(INITIAL_EVENTS, 'board room');
  const boardRoomCompactResults = filterEvents(INITIAL_EVENTS, 'boardroom');
  assert.ok(boardRoomResults.length >= 3);
  assert.equal(boardRoomResults.length, boardRoomCompactResults.length);
  assert.ok(
    boardRoomResults.every(
      (evt) =>
        evt.name.toLowerCase().includes('board room') ||
        evt.location.toLowerCase().includes('board room')
    )
  );
  assert.equal(inferPreferredResultTab('board room'), 'events');
  assert.equal(inferPreferredResultTab('WFH friendly cafe'), 'places');
});

test('getRecommendedItems surfaces gardening and bonsai events when Gardening interest is saved', () => {
  const recs = getRecommendedItems(INITIAL_EVENTS, INITIAL_PLACES, {
    ...DEFAULT_PREFERENCES,
    interests: ['Gardening', 'Pottery'],
    accessibleOnly: true,
    maxDistanceMiles: 5,
    maxCostDollars: 30,
  });

  const titles = recs.map((r) => r.title);
  assert.ok(titles.includes('Urban Rooftop Gardening'));
  assert.ok(titles.includes('Brooklyn Bonsai Workshop'));
  assert.ok(titles.includes('East Village Clay & Pottery'));
  assert.ok(!titles.includes('Wave Hill Botanical Walk'));
});

test('getRecommendedItems includes >10 mile events when maxDistanceMiles is null and filters strictly by maxCostDollars', () => {
  const overTenRecs = getRecommendedItems(INITIAL_EVENTS, INITIAL_PLACES, {
    ...DEFAULT_PREFERENCES,
    interests: ['Gardening'],
    accessibleOnly: true,
    maxDistanceMiles: null,
    maxCostDollars: 12,
  });

  const titles = overTenRecs.map((r) => r.title);
  assert.ok(titles.includes('Wave Hill Botanical Walk'));
  assert.ok(titles.includes('Urban Rooftop Gardening'));
  assert.ok(titles.includes('Community Herb Swap'));
  assert.ok(!titles.includes('Brooklyn Bonsai Workshop')); // $25 > $12
  assert.ok(!titles.includes('East Village Clay & Pottery')); // $30 > $12
});

test('distance and cost formatting and custom cost parsing handle edge cases', () => {
  assert.equal(formatDistancePreference(1), 'Within 1 mile');
  assert.equal(formatDistancePreference(5), 'Within 5 miles');
  assert.equal(formatDistancePreference(null), '> 10 miles');
  assert.equal(formatDistancePreference(null, true), '> 10 mi');

  assert.equal(formatCostPreference(0), 'Free ($0)');
  assert.equal(formatCostPreference(25), 'Up to $25');
  assert.equal(formatCostPreference(75), 'Up to $75');

  assert.deepEqual(parseCustomCostInput('75'), { valid: true, value: 75 });
  assert.deepEqual(parseCustomCostInput('$12.50'), { valid: true, value: 12.5 });
  assert.deepEqual(parseCustomCostInput('0'), { valid: true, value: 0 });
  assert.equal(parseCustomCostInput('-10').valid, false);
  assert.equal(parseCustomCostInput('abc').valid, false);
  assert.equal(parseCustomCostInput('').valid, false);

  assert.deepEqual([...COST_SLIDER_STOPS], [0, 10, 30, 50]);
  assert.equal(isCostSliderStop(0), true);
  assert.equal(isCostSliderStop(30), true);
  assert.equal(isCostSliderStop(50), true);
  assert.equal(isCostSliderStop(25), false);
  assert.equal(isCostSliderStop(75), false);

  assert.equal(sanitizeCustomCostDigits('75'), '75');
  assert.equal(sanitizeCustomCostDigits('abc75!@#'), '75');
  assert.equal(sanitizeCustomCostDigits('-12.50$'), '1250');
  assert.equal(sanitizeCustomCostDigits('abc'), '');

  assert.equal(getNearestCostSliderIndex(0), 0);
  assert.equal(getNearestCostSliderIndex(10), 1);
  assert.equal(getNearestCostSliderIndex(12), 1);
  assert.equal(getNearestCostSliderIndex(25), 2);
  assert.equal(getNearestCostSliderIndex(30), 2);
  assert.equal(getNearestCostSliderIndex(50), 3);
  assert.equal(getNearestCostSliderIndex(75), 3);

  assert.equal(milesToDistanceSliderValue(5), 5);
  assert.equal(milesToDistanceSliderValue(10), 10);
  assert.equal(milesToDistanceSliderValue(null), DISTANCE_SLIDER_OVER_10_VALUE);
  assert.equal(resolveDistanceSliderChange(10, 5), 10);
  assert.equal(resolveDistanceSliderChange(11, 10), null);
  assert.equal(resolveDistanceSliderChange(12, null), 10);
  assert.equal(resolveDistanceSliderChange(7, null), 7);

  assert.equal(isDistanceSliderValue(1), true);
  assert.equal(isDistanceSliderValue(10), true);
  assert.equal(isDistanceSliderValue(null), true);
  assert.equal(isDistanceSliderValue(15), false);
  assert.equal(isDistanceSliderValue(0), false);

  assert.deepEqual(parseCustomDistanceInput('15'), { valid: true, value: 15 });
  assert.deepEqual(parseCustomDistanceInput('1'), { valid: true, value: 1 });
  assert.equal(parseCustomDistanceInput('0').valid, false);
  assert.equal(parseCustomDistanceInput('-5').valid, false);
  assert.equal(parseCustomDistanceInput('abc').valid, false);
  assert.equal(parseCustomDistanceInput('').valid, false);
  assert.equal(parseCustomDistanceInput('1500').valid, false);
});

test('validateCreateEventForm enforces required fields and valid options', () => {
  const invalid = validateCreateEventForm({
    name: '',
    startDate: '2026-12-10',
    startTime: '6:00 PM',
    endDate: '2026-12-09',
    endTime: '8:00 PM',
    location: '',
    description: '',
    ticketPrice: 'abc',
    capacity: '0',
    imageLabel: 'Cover',
    tags: [],
  });

  assert.ok(invalid.name);
  assert.ok(invalid.location);
  assert.ok(invalid.dates);
  assert.ok(invalid.ticketPrice);
  assert.ok(invalid.capacity);

  const validInput = {
    name: 'Bryant Park Sketch Night',
    startDate: '2026-12-10',
    startTime: '6:00 PM',
    endDate: '2026-12-10',
    endTime: '8:00 PM',
    location: 'Bryant Park, Midtown',
    description: 'Bring a sketchbook and warm coat.',
    ticketPrice: '10',
    capacity: '25',
    imageLabel: 'Cover Photo',
    tags: ['Wheelchair Accessible', 'Outdoor', 'All Ages'],
  };

  assert.deepEqual(validateCreateEventForm(validInput), {});
  const created = buildNewEvent(validInput, 'evt-new-1');
  assert.equal(created.price, '$10');
  assert.equal(created.capacity, '25');
  assert.equal(created.rsvpCount, 0);
  assert.equal(created.isUserCreated, true);
  assert.deepEqual(created.tags, ['Wheelchair Accessible', 'Outdoor', 'All Ages']);
  assert.equal(created.accessible, true);

  const notAccessible = buildNewEvent({ ...validInput, tags: ['Lively'] }, 'evt-new-2');
  assert.equal(notAccessible.accessible, false);
});

test('toggleEventTag keeps only one tag per exclusive group', () => {
  let tags = toggleEventTag(['Wheelchair Accessible', 'Indoor'], 'Outdoor');
  assert.deepEqual(tags, ['Wheelchair Accessible', 'Outdoor']);
  tags = toggleEventTag(tags, 'Pet Friendly');
  tags = toggleEventTag(tags, 'Pets Not Allowed');
  assert.ok(!tags.includes('Pet Friendly'));
  tags = toggleEventTag(tags, 'Cozy');
  tags = toggleEventTag(tags, 'Quiet');
  assert.ok(tags.includes('Cozy') && tags.includes('Quiet'));
  assert.ok(!toggleEventTag(tags, 'Wheelchair Accessible').includes('Wheelchair Accessible'));
});

test('resolveVoiceSearch strips filler words from a spoken chess request', () => {
  const result = resolveVoiceSearch(
    'Hey, can you find me some chess events near me tonight?',
    INITIAL_EVENTS,
    INITIAL_PLACES,
    DEFAULT_PLACE_FILTERS
  );
  assert.equal(result.query, 'chess');
  assert.equal(result.tab, 'events');
  assert.ok(result.events.some((event) => event.name === 'Open Chess'));
  assert.match(describeVoiceResults(result), /^Found \d+ events? for “chess” near you: /);
});

test('resolveVoiceSearch routes cafe requests to places', () => {
  const result = resolveVoiceSearch(
    'Show me WFH cafes open late',
    INITIAL_EVENTS,
    INITIAL_PLACES,
    DEFAULT_PLACE_FILTERS
  );
  assert.equal(result.tab, 'places');
  assert.ok(result.places.length > 0);
});

test('resolveVoiceSearch falls back to the best single keyword', () => {
  const result = resolveVoiceSearch(
    'gardening zzzunknownword',
    INITIAL_EVENTS,
    INITIAL_PLACES,
    DEFAULT_PLACE_FILTERS
  );
  assert.equal(result.query, 'gardening');
  assert.ok(result.events.length > 0);
});

test('describeVoiceResults explains when nothing matches', () => {
  const result = resolveVoiceSearch('xyzzy', INITIAL_EVENTS, INITIAL_PLACES, DEFAULT_PLACE_FILTERS);
  assert.match(describeVoiceResults(result), /couldn't find anything/);
});

test('resolveVoiceSearch narrows a long spoken chess request to quiet chess events', () => {
  const result = resolveVoiceSearch(
    'Find me a quiet place nearby where I can play a casual game of chess this morning.',
    INITIAL_EVENTS,
    INITIAL_PLACES,
    DEFAULT_PLACE_FILTERS
  );
  assert.equal(result.query, 'quiet chess');
  assert.equal(result.tab, 'events');
  assert.ok(result.events.length > 0);
  for (const event of result.events) {
    assert.ok(event.topics.includes('Chess'), `${event.name} is not a chess event`);
    assert.ok(event.tags.includes('Quiet'), `${event.name} is not quiet`);
  }
});
