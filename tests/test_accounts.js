// SPDX-License-Identifier: AGPL-3.0-or-later
// Tests for sign in and save progress (www/accounts.js).
"use strict";
const assert = require("assert");
const A = require("../www/accounts.js");

// SHA-256 known answers.
assert.strictEqual(A.sha256Hex(""), "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
assert.strictEqual(A.sha256Hex("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
assert.strictEqual(A.sha256Hex("a".repeat(1000)).length, 64);

const acc = A.emptyAccounts();
let r = A.createLearner(acc, "  Carol  ", "", "", null);
assert(r.ok && r.name === "Carol", "learner with no password");
assert(!A.needsPassword(acc, "Carol"));
assert(A.checkPassword(acc, "Carol", "anything"));
assert(!A.createLearner(acc, "carol", "", "", null).ok, "names are not case sensitive");
assert(!A.createLearner(acc, "   ", "", "", null).ok, "empty name refused");
assert(!A.createLearner(acc, "Josh", "a", "b", null).ok, "passwords must match");

const guest = A.newProgress("");
guest.completedLectures.l1 = true;
r = A.createLearner(acc, "Josh", "drums", "drums", guest);
assert(r.ok);
assert(A.needsPassword(acc, "Josh"));
assert(acc.learners.Josh.hash && acc.learners.Josh.hash.indexOf("drums") === -1, "password not kept as plain text");
assert(A.checkPassword(acc, "Josh", "drums"));
assert(!A.checkPassword(acc, "Josh", "Drums"));
assert(acc.learners.Josh.progress.completedLectures.l1, "guest keeps progress");
assert.strictEqual(acc.learners.Josh.progress.learnerName, "Josh");
assert.deepStrictEqual(A.learnerNames(acc), ["Carol", "Josh"]);
assert.strictEqual(A.findLearner(acc, "josh"), "Josh");

assert(!A.changePassword(acc, "Josh", "wrong", "x", "x").ok);
assert(A.changePassword(acc, "Josh", "drums", "", "").ok);
assert(!A.needsPassword(acc, "Josh"));

// Live state copy and apply.
const live = { view: "home", settings: { a: 1 } };
A.applyProgress(live, acc.learners.Josh.progress, "Josh");
assert(live.completedLectures.l1 && live.view === "home" && live.settings.a === 1);
const picked = A.pickProgress(live);
assert(!("view" in picked) && !("settings" in picked));
picked.completedLectures.l2 = true;
assert(!live.completedLectures.l2, "pickProgress copies");

// Merge keeps everything and the best scores.
const a = A.newProgress("Carol"); a.quizScores.m1 = 50; a.itBestScore = 90; a.completedLabs.x = true;
const b = A.newProgress("Other"); b.quizScores.m1 = 80; b.quizScores.m2 = 40; b.itBestScore = 60; b.completedDecks.d = true;
const m = A.mergeProgress(a, b);
assert.strictEqual(m.quizScores.m1, 80);
assert.strictEqual(m.quizScores.m2, 40);
assert.strictEqual(m.itBestScore, 90);
assert(m.completedLabs.x && m.completedDecks.d);
assert.strictEqual(m.learnerName, "Carol");

// Backups.
const text = A.makeBackup("Carol", m, "2026-12-18T10:00:00.000Z");
const back = A.readBackup(text);
assert(back.ok && back.learner === "Carol" && back.progress.quizScores.m1 === 80);
assert(!A.readBackup("not json").ok);
assert(!A.readBackup('{"kind":"other"}').ok);
assert.strictEqual(A.backupFileName("Mary Ann!"), "sona-computer-academy-Mary-Ann.json");

// Saved data from the store is cleaned, and an unknown current learner is dropped.
const fixed = A.fixAccounts({ learners: { Bob: { progress: { itBestScore: 500 } } }, current: "Nobody" });
assert.strictEqual(fixed.current, null);
assert.strictEqual(fixed.learners.Bob.progress.itBestScore, 100);
assert(A.hasProgress({ completedLectures: { a: true } }) && !A.hasProgress(A.newProgress("x")));

const rm = A.removeLearner(acc, "Carol", "");
assert(rm.ok && !acc.learners.Carol);

// Sign In and Save Progress settings.
assert.deepStrictEqual(A.SIGN_IN_DEFAULTS, { askAtStart: false, remindGuest: true, sayWhenSaved: false });
const k1 = A.progressKey({ learnerName: "A", completedLectures: { x: true } });
assert.strictEqual(k1, A.progressKey({ learnerName: "B", completedLectures: { x: true }, view: "home" }), "progressKey ignores names and screen state");
assert.notStrictEqual(k1, A.progressKey({ completedLectures: { x: true, y: true } }));
const D = A.SIGN_IN_DEFAULTS;
assert.strictEqual(A.saveNotice(D, true, false, false), "", "nothing new, nothing said");
assert.strictEqual(A.saveNotice(D, true, true, false), "", "saved message is off by default");
assert.strictEqual(A.saveNotice(Object.assign({}, D, { sayWhenSaved: true }), true, true, false), "Progress saved.");
assert(A.saveNotice(D, false, true, false).indexOf("guest") !== -1, "a guest is reminded");
assert.strictEqual(A.saveNotice(D, false, true, true), "", "a guest is reminded only once");
assert.strictEqual(A.saveNotice(Object.assign({}, D, { remindGuest: false }), false, true, false), "", "reminder can be turned off");
assert(A.saveNotice({}, false, true, false), "old settings files still remind guests");

console.log("ACCOUNT TESTS PASSED");
