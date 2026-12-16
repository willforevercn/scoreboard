#!/usr/bin/env node
// Logic tests for the scoreboard. Loads the real <script> from the HTML into a
// minimal DOM stub and drives the game functions directly. Run: node test.js
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const html = fs.readFileSync(path.join(__dirname, 'universal_scoreboard_pwa.html'), 'utf8');
const code = html.match(/<script>([\s\S]*)<\/script>/)[1]
  .replace(/window\.addEventListener\('DOMContentLoaded'[\s\S]*$/, '');   // we call init pieces ourselves

// ---- DOM / browser stubs ----
const els = {};
const mk = (id) => els[id] || (els[id] = {
  id, textContent: '', value: '', className: '', dataset: {}, attrs: {}, style: { setProperty() {} },
  _listeners: {},
  setAttribute(k, v) { this.attrs[k] = v; },
  classList: {
    _s: new Set(),
    add(...c) { c.forEach((x) => this._s.add(x)); },
    remove(...c) { c.forEach((x) => this._s.delete(x)); },
    toggle(c, on) { on ? this._s.add(c) : this._s.delete(c); },
    contains(c) { return this._s.has(c); }
  },
  appendChild() {},
  addEventListener(type, fn) { (this._listeners[type] ||= []).push(fn); },
  dispatch(type, evt = {}) { (this._listeners[type] || []).forEach((fn) => fn({ stopPropagation() {}, ...evt })); },
  set innerHTML(v) {}, get innerHTML() { return ''; }
});
let store = {};
global.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; }
};
global.document = {
  getElementById: mk, querySelectorAll: () => [], createElement: () => mk('tmp' + Math.random()),
  head: { appendChild() {} }, addEventListener() {}, documentElement: mk('html'), visibilityState: 'visible'
};
const spoken = [];
const utterances = [];
global.window = {
  addEventListener() {}, innerWidth: 844, innerHeight: 390, scrollTo() {},
  matchMedia: () => ({ matches: false }),
  speechSynthesis: {
    speaking: false,
    pending: false,
    speak: (u) => { utterances.push(u); spoken.push(u.lang === 'zh-CN' ? `[zh]${u.text}` : u.text); },
    cancel: () => { spoken.push('<cancel>'); window.speechSynthesis.speaking = false; window.speechSynthesis.pending = false; }
  }
};
global.SpeechSynthesisUtterance = function (t) { this.text = t; };
Object.defineProperty(global, 'navigator', { value: {}, configurable: true });
global.screen = {}; global.location = { protocol: 'https:' };
global.getComputedStyle = () => ({ top: '0px', right: '0px', bottom: '0px', left: '0px', getPropertyValue: () => '' });
global.matchMedia = window.matchMedia;
global.console = { ...console, warn() {} };   // silence AudioContext warnings from the stub env

// Evaluate the app script in this scope; expose what we need.
const api = eval(code + `
  ;({ state, updateScore, swapTeams, confirmGameWin, undoWinningPoint, getServingTeam, setServingTeam, isDecidingGame,
      resetAll, renderUI, saveState, loadSavedState, isMatchInProgress, applySavedState, restorePreferences, teamName, isCJK, isRotated,
      isStacked, upAxisDelta, applyLayout, setupGestureHandlers, canSelectBestOf, activeUtterances,
      loadHistory, recordMatchHistory, deleteHistoryEntry, clearHistory, groupHistoryByDate, toLocalDateKey, formatDateLabel, renderHistoryModal })`);
const { state } = api;

function fresh(overrides = {}) {
  spoken.length = 0;
  utterances.length = 0;
  window.speechSynthesis.speaking = false;
  window.speechSynthesis.pending = false;
  api.activeUtterances.clear();
  Object.assign(state, {
    team1: { name: 'Percy', score: 0, sets: 0, color: 'orange', id: 1 },
    team2: { name: 'Li', score: 0, sets: 0, color: 'white', id: 2 },
    targetScore: 11, bestOf: 5, games: [], firstServer: 1, pendingWin: null, matchOver: false,
    midGameSwapped: false, layout: 'rotate', soundEnabled: true, wakeLock: null
  }, overrides);
}
const serving = () => api.getServingTeam();
const servingName = () => api.teamName(serving());
let passed = 0;
function test(name, fn) { fn(); passed++; console.log('  ok  ' + name); }

console.log('scoreboard tests');

test('service alternates every 2 points, every point from 10-10', () => {
  fresh();
  assert.equal(serving(), 1);
  api.updateScore(1, 1); api.updateScore(1, 1);            // 2-0
  assert.equal(serving(), 2);
  api.updateScore(2, 1); api.updateScore(2, 1);            // 2-2
  assert.equal(serving(), 1);
  fresh(); state.team1.score = 10; state.team2.score = 10;
  const first = serving();
  api.updateScore(1, 1);                                   // 11-10, not over (need 2)
  assert.equal(serving(), first === 1 ? 2 : 1, 'deuce: serve changes every point');
  assert.equal(state.pendingWin, null);
});

test('swap sides keeps the serve with the same player', () => {
  fresh(); api.updateScore(1, 1); api.updateScore(1, 1);    // Li serving now
  const before = servingName();
  api.swapTeams();
  assert.equal(servingName(), before);
  assert.equal(state.team1.name, 'Li');                    // Li is now on the left
});

test('manual serve override then game win alternates first server', () => {
  fresh(); api.setServingTeam(2);
  assert.equal(servingName(), 'Li');
  state.team1.score = 10; state.team2.score = 5; api.updateScore(1, 1);
  assert.ok(state.pendingWin && state.pendingWin.winner === 1);
  api.confirmGameWin();
  // new game: sides swapped and the other player (Percy) serves first
  assert.equal(state.games.length, 1);
  assert.equal(servingName(), 'Percy');
});

test('game history survives side swaps (recorded by team id)', () => {
  fresh();
  state.team1.score = 11; state.team2.score = 5; state.pendingWin = { winner: 1 }; api.confirmGameWin();
  const g = state.games[0];
  assert.deepEqual([g.id1, g.id2, g.t1, g.t2, g.winnerId], [1, 2, 11, 5, 1]);
  // after the automatic swap, team1 slot holds Li (id 2) but the record still says Percy won 11-5
  assert.equal(state.team1.id, 2);
});

test('deciding game: swap at 5, announced, only once', () => {
  fresh(); state.team1.sets = 2; state.team2.sets = 2; state.team1.score = 4;
  assert.ok(api.isDecidingGame());
  spoken.length = 0;
  api.updateScore(1, 1);
  assert.ok(state.midGameSwapped);
  assert.deepEqual(spoken, ['Change Sides', '5 - 0, Percy Serve']);
  api.updateScore(1, 1); api.updateScore(2, 1); api.updateScore(2, 1); api.updateScore(2, 1); api.updateScore(2, 1); api.updateScore(2, 1);
  assert.equal(spoken.filter((s) => s === 'Change Sides').length, 1);
});

test('end-of-game announcement sequence and match end', () => {
  fresh(); state.team1.sets = 1; state.team2.sets = 0; state.team1.score = 10; state.team2.score = 8;
  state.games = [{ t1: 11, t2: 6, id1: 1, id2: 2, winnerId: 1 }];
  spoken.length = 0; api.updateScore(1, 1);
  assert.deepEqual(spoken.slice(-1), ['Percy wins Game 2, 11 - 8']);
  spoken.length = 0; api.confirmGameWin();
  assert.deepEqual(spoken, ['Game 3, 0 - 2', 'Change Sides', '0 - 0, Li Serve']);
  // win the match
  const percy = state.team1.name === 'Percy' ? 1 : 2;
  state[`team${percy}`].sets = 2; state[`team${percy}`].score = 11; state[`team${percy === 1 ? 2 : 1}`].score = 3;
  state.pendingWin = { winner: percy }; spoken.length = 0; api.confirmGameWin();
  assert.ok(state.matchOver);
  assert.deepEqual(spoken, ['Match over, Percy wins, 3 - 0']);
  // board is frozen after the match
  const s1 = state.team1.score; api.updateScore(1, 1); assert.equal(state.team1.score, s1);
});

test('a Chinese name is spoken in Mandarin, the rest of the call stays English', () => {
  fresh({ team1: { name: '小明', score: 0, sets: 0, color: 'orange', id: 1 } });
  assert.ok(api.isCJK('小明') && !api.isCJK('Li'));
  spoken.length = 0; api.updateScore(1, 1);
  assert.deepEqual(spoken, ['1 - 0,', '[zh]小明', 'Serve']);
  // English name: one merged utterance, as before
  fresh(); spoken.length = 0; api.updateScore(1, 1);
  assert.deepEqual(spoken, ['1 - 0, Percy Serve']);
  // game win with a Chinese winner
  state.team1.score = 10; state.team2.score = 5; state.team1.name = '小明'; spoken.length = 0; api.updateScore(1, 1);
  assert.deepEqual(spoken, ['[zh]小明', 'wins Game 1, 11 - 5']);
});

test('state persists and is detected as in progress', () => {
  fresh(); api.updateScore(1, 1); api.updateScore(1, 1); api.updateScore(2, 1);
  const saved = api.loadSavedState();
  assert.ok(api.isMatchInProgress(saved));
  fresh(); assert.equal(state.team1.score, 0);
  api.applySavedState(saved);
  assert.deepEqual([state.team1.score, state.team2.score, state.team1.name], [2, 1, 'Percy']);
  assert.equal(api.isMatchInProgress({ ...saved, matchOver: true }), false);
});

test('new match puts players back on their original sides', () => {
  fresh(); api.swapTeams();                                  // ended the last match swapped
  assert.equal(state.team1.id, 2);
  api.resetAll();
  assert.deepEqual([state.team1.id, state.team1.name, state.team2.name, state.firstServer], [1, 'Percy', 'Li', 1]);
  assert.equal(document.getElementById('name-team-1').value, 'Percy');
});

test('follow-system layout: stacked when upright, side by side when sideways; swipe axes', () => {
  fresh();
  const orig = window.matchMedia;
  const orient = o => { window.matchMedia = q => ({ matches: q.includes(o) }); };
  try {
    orient('portrait');
    state.layout = 'rotate';                                                                       // force landscape
    assert.ok(api.isRotated() && !api.isStacked());
    assert.equal(api.upAxisDelta({ clientX: 0, clientY: 0 }, { clientX: 50, clientY: 0 }), -50);   // swipe right = up when rotated
    state.layout = 'auto';                                                                         // follow system
    assert.ok(!api.isRotated() && api.isStacked());
    api.applyLayout();
    assert.ok(document.documentElement.classList.contains('layout-stack'));
    assert.equal(api.upAxisDelta({ clientX: 0, clientY: 50 }, { clientX: 0, clientY: 0 }), -50);   // plain swipe up

    orient('landscape');
    assert.ok(!api.isRotated() && !api.isStacked());
    api.applyLayout();
    assert.ok(!document.documentElement.classList.contains('layout-stack'));
    assert.equal(api.upAxisDelta({ clientX: 0, clientY: 50 }, { clientX: 0, clientY: 0 }), -50);
  } finally { window.matchMedia = orig; }
});

test('match end persists matchOver: true and is not flagged as in progress', () => {
  fresh();
  state.team1.sets = 2; state.team1.score = 11; state.team2.score = 4;
  state.pendingWin = { winner: 1 };
  api.confirmGameWin();
  assert.ok(state.matchOver);
  const saved = api.loadSavedState();
  assert.equal(saved.matchOver, true);
  assert.equal(api.isMatchInProgress(saved), false);
});

test('applySavedState migrates legacy stack layout and undoWinningPoint restores score', () => {
  fresh();
  api.applySavedState({
    team1: { name: 'A', score: 11, sets: 0, color: 'red', id: 1 },
    team2: { name: 'B', score: 9, sets: 0, color: 'blue', id: 2 },
    layout: 'stack',
    pendingWin: { winner: 1 }
  });
  assert.equal(state.layout, 'auto');
  assert.equal(state.team1.color, 'orange');
  api.undoWinningPoint();
  assert.equal(state.pendingWin, null);
  assert.equal(state.team1.score, 10);
});

test('bestOf cannot be shrunk below already-won sets mid-match', () => {
  fresh();
  state.team1.sets = 2; state.team2.sets = 1;
  assert.equal(api.canSelectBestOf(3), false);
  assert.equal(api.canSelectBestOf(5), true);
  state.matchOver = true;
  assert.equal(api.canSelectBestOf(3), true);
});

test('gestures: 12px tap drift, horizontal swipe ignored, vertical swipe, hybrid mouse+touch', () => {
  fresh();
  const origMatchMedia = window.matchMedia;
  const hadTouch = 'ontouchstart' in window;
  window.matchMedia = () => ({ matches: false });   // normal landscape
  window.ontouchstart = null;
  try {
    const zone = mk('tap-zone-gesture-test');
    zone._listeners = {};
    api.setupGestureHandlers('tap-zone-gesture-test', 1);

    // 12px slight-drift tap -> +1 (and synthetic post-touch click within 500ms is ignored)
    zone.dispatch('touchstart', { touches: [{ clientX: 100, clientY: 100 }] });
    zone.dispatch('touchend', { changedTouches: [{ clientX: 108, clientY: 109 }] });
    zone.dispatch('click');
    assert.equal(state.team1.score, 1);

    // horizontal swipe -> ignored (not +1)
    zone.dispatch('touchstart', { touches: [{ clientX: 100, clientY: 100 }] });
    zone.dispatch('touchend', { changedTouches: [{ clientX: 180, clientY: 104 }] });
    assert.equal(state.team1.score, 1);

    // vertical swipe up -> +1, swipe down -> -1
    zone.dispatch('touchstart', { touches: [{ clientX: 100, clientY: 150 }] });
    zone.dispatch('touchend', { changedTouches: [{ clientX: 105, clientY: 90 }] });
    assert.equal(state.team1.score, 2);
    zone.dispatch('touchstart', { touches: [{ clientX: 100, clientY: 90 }] });
    zone.dispatch('touchend', { changedTouches: [{ clientX: 102, clientY: 150 }] });
    assert.equal(state.team1.score, 1);

    // touchcancel clears start
    zone.dispatch('touchstart', { touches: [{ clientX: 100, clientY: 100 }] });
    zone.dispatch('touchcancel');
    zone.dispatch('touchend', { changedTouches: [{ clientX: 100, clientY: 100 }] });
    assert.equal(state.team1.score, 1);

    // fresh element with mouse click on touch-capable device ('ontouchstart' in window)
    const hybrid = mk('tap-zone-hybrid-test');
    hybrid._listeners = {};
    api.setupGestureHandlers('tap-zone-hybrid-test', 2);
    hybrid.dispatch('click');
    assert.equal(state.team2.score, 1);
  } finally {
    window.matchMedia = origMatchMedia;
    if (!hadTouch) delete window.ontouchstart;
  }
});

test('match history: auto-recorded on match end (survives swaps & resetAll)', () => {
  api.clearHistory();
  fresh();
  // Game 1: Percy (id 1) wins 11-6 -> auto swaps sides (Li id 2 on left, Percy id 1 on right)
  state.team1.score = 11; state.team2.score = 6; state.pendingWin = { winner: 1 }; api.confirmGameWin();
  // Game 2: Percy (now team2) wins 11-4 -> auto swaps back
  state.team2.score = 11; state.team1.score = 4; state.pendingWin = { winner: 2 }; api.confirmGameWin();
  // Game 3: Percy (team1) wins 11-8 -> match over 3-0
  state.team1.score = 11; state.team2.score = 8; state.pendingWin = { winner: 1 }; api.confirmGameWin();

  const list = api.loadHistory();
  assert.equal(list.length, 1);
  assert.equal(list[0].winnerId, 1);
  assert.deepEqual([list[0].p1.name, list[0].p1.sets, list[0].p2.name, list[0].p2.sets], ['Percy', 3, 'Li', 0]);
  assert.deepEqual(list[0].games.map(g => [g.s1, g.s2]), [[11, 6], [11, 4], [11, 8]]);

  // Resetting current match must not clear match history
  api.resetAll();
  assert.equal(api.loadHistory().length, 1);
});

test('match history: grouped by date descending, most recent match first within each day', () => {
  const tOld = new Date(2026, 11, 1, 18, 0).getTime();
  const tMid1 = new Date(2026, 11, 2, 10, 0).getTime();
  const tMid2 = new Date(2026, 11, 2, 21, 30).getTime();
  const tNew = new Date(2026, 11, 3, 9, 15).getTime();

  const groups = api.groupHistoryByDate([
    { id: 'old', endedAt: tOld, dateKey: api.toLocalDateKey(tOld) },
    { id: 'mid1', endedAt: tMid1, dateKey: api.toLocalDateKey(tMid1) },
    { id: 'new', endedAt: tNew, dateKey: api.toLocalDateKey(tNew) },
    { id: 'mid2', endedAt: tMid2, dateKey: api.toLocalDateKey(tMid2) }
  ]);

  assert.deepEqual(groups.map(g => g.dateKey), ['2026-12-03', '2026-12-02', '2026-12-01']);
  assert.deepEqual(groups[1].items.map(i => i.id), ['mid2', 'mid1']);
  assert.equal(api.formatDateLabel('2026-12-03', tNew), 'Today · 2026-12-03');
  assert.equal(api.formatDateLabel('2026-12-02', tNew), 'Yesterday · 2026-12-02');
  assert.equal(api.formatDateLabel('2026-12-01', tNew), '2026-12-01');
});

test('match history: delete single entry, render modal, and clear all', () => {
  api.clearHistory();
  fresh();
  api.recordMatchHistory(new Date(2026, 11, 2, 15, 0).getTime());
  api.recordMatchHistory(new Date(2026, 11, 3, 9, 0).getTime());
  const all = api.loadHistory();
  assert.equal(all.length, 2);

  api.renderHistoryModal();
  assert.equal(document.getElementById('clear-history-btn').classList.contains('hidden'), false);

  api.deleteHistoryEntry(all[0].id);
  assert.equal(api.loadHistory().length, 1);

  api.clearHistory();
  api.renderHistoryModal();
  assert.equal(api.loadHistory().length, 0);
  assert.equal(document.getElementById('clear-history-btn').classList.contains('hidden'), true);
});

test('iOS speech safety: only cancels when speaking/pending, retains active utterances until onend', () => {
  fresh();
  // Idle: no cancel() before speak()
  api.updateScore(1, 1);
  assert.deepEqual(spoken, ['1 - 0, Percy Serve']);
  assert.equal(api.activeUtterances.size, 1);
  utterances[utterances.length - 1].onend();
  assert.equal(api.activeUtterances.size, 0);

  // Speaking: cancel() fires to interrupt stale score call
  spoken.length = 0;
  window.speechSynthesis.speaking = true;
  api.updateScore(1, 1);
  assert.deepEqual(spoken, ['<cancel>', '0 - 2, Li Serve']);
});

test('deciding game: undoing the 5th point reverts automatic side swap and re-arms it', () => {
  fresh(); state.team1.sets = 2; state.team2.sets = 2; state.team1.score = 4; state.team2.score = 3;
  api.updateScore(1, 1);                                     // 5-3 -> auto swaps (Li id 2 on left, Percy id 1 on right)
  assert.equal(state.midGameSwapped, true);
  assert.equal(state.team2.id, 1);
  assert.equal(state.team2.score, 5);

  // Undo the 5th point -> both scores < 5 -> swaps back and re-arms
  api.updateScore(2, -1);
  assert.equal(state.midGameSwapped, false);
  assert.equal(state.team1.id, 1);
  assert.equal(state.team1.score, 4);

  // Reaching 5 again triggers the swap properly
  api.updateScore(1, 1);
  assert.equal(state.midGameSwapped, true);
  assert.equal(state.team2.id, 1);
});

test('restorePreferences preserves player id/colour alignment after a swapped finished match', () => {
  fresh();
  api.swapTeams();                                           // team1 is now Li (id 2, white), team2 is Percy (id 1, orange)
  state.matchOver = true;
  api.saveState();
  const saved = api.loadSavedState();

  // Simulate fresh launch with default slots (id 1 orange on left, id 2 white on right)
  fresh({
    team1: { name: 'Home', score: 0, sets: 0, color: 'orange', id: 1 },
    team2: { name: 'Away', score: 0, sets: 0, color: 'white', id: 2 }
  });
  api.restorePreferences(saved);
  assert.deepEqual([state.team1.id, state.team1.name, state.team1.color], [1, 'Percy', 'orange']);
  assert.deepEqual([state.team2.id, state.team2.name, state.team2.color], [2, 'Li', 'white']);
});

test('applySavedState handles malformed/partial saved data safely', () => {
  fresh();
  api.applySavedState({ team1: { name: 'X', score: -5 }, bestOf: 99, games: 'bad', layout: 'weird' });
  assert.equal(state.team1.name, 'X');
  assert.equal(state.team1.score, 0);
  assert.equal(state.bestOf, 5);
  assert.deepEqual(state.games, []);
  assert.equal(state.layout, 'rotate');
});

console.log(`\n${passed} tests passed`);
