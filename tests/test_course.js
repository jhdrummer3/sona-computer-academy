// SPDX-License-Identifier: AGPL-3.0-or-later
"use strict";
const assert = require("assert");
const course = require("../www/course_data.js");
const sounds = require("../www/sounds.js");

assert.strictEqual(course.LEVELS.length, 9, "Expected 4 difficulty levels plus the Linux, Mac, Screen Reader, Typing, and History courses");
assert.strictEqual(course.MODULES.length, 32, "Expected 32 modules");

const levelSeen = new Set();
const seenQuestionIds = new Set();
let totalLectures = 0;
let totalQuiz = 0;

for (const mod of course.MODULES) {
  levelSeen.add(mod.level);
  assert.strictEqual(mod.lectures.length, 3, `Module ${mod.id} should have 3 lectures`);
  assert.strictEqual(mod.quiz.length, 6, `Module ${mod.id} should have 6 quiz questions`);

  for (const lec of mod.lectures) {
    totalLectures++;
    assert(lec.body.length >= 350, `Lecture ${lec.id} body too short: ${lec.body.length}`);
    assert(Array.isArray(lec.takeaways) && lec.takeaways.length >= 3, `Lecture ${lec.id} needs >= 3 takeaways`);
    assert(Array.isArray(lec.commands) && lec.commands.length >= 1, `Lecture ${lec.id} needs >= 1 command`);
    for (const cmd of lec.commands) {
      assert(cmd.windows && cmd.linux && cmd.sona, `Lecture ${lec.id} command missing platform field`);
    }
  }

  for (const q of mod.quiz) {
    totalQuiz++;
    assert(!seenQuestionIds.has(q.id), `Duplicate question id ${q.id}`);
    seenQuestionIds.add(q.id);
    assert.strictEqual(q.choices.length, 4, `Question ${q.id} must have 4 choices`);
    assert(q.answer >= 0 && q.answer <= 3, `Question ${q.id} answer out of range`);
    assert(q.explain && q.explain.length > 10, `Question ${q.id} needs explanation`);
  }
}

assert.strictEqual(levelSeen.size, 9, "All 9 levels and courses must be covered");
assert.strictEqual(totalLectures, 96, "Expected 96 lectures total");
assert.strictEqual(totalQuiz, 192, "Expected 192 module quiz questions");

assert.strictEqual(course.IT_QUESTIONS.length, 36, "Expected 36 IT questions");
for (const q of course.IT_QUESTIONS) {
  assert(!seenQuestionIds.has(q.id), `Duplicate IT question id ${q.id}`);
  seenQuestionIds.add(q.id);
  assert.strictEqual(q.choices.length, 4, `IT question ${q.id} must have 4 choices`);
  assert(q.answer >= 0 && q.answer <= 3, `IT question ${q.id} answer out of range`);
  assert(q.topic && q.difficulty && q.explain, `IT question ${q.id} missing metadata`);
}

assert(course.TRANSLATOR_ITEMS.length >= 28, "Expected >= 28 translator items");
for (const tr of course.TRANSLATOR_ITEMS) {
  assert(tr.windows && tr.linux && tr.sona && tr.tip, `Translator ${tr.id} missing fields`);
}

assert(course.LAB_TASKS.length >= 16, "Expected >= 16 Command Lab tasks");
assert(course.checkLabCommand(course.LAB_TASKS[0], "  IPCONFIG   /ALL "), "checkLabCommand should normalize case/spaces");
assert(!course.checkLabCommand(course.LAB_TASKS[0], "wrong command"), "checkLabCommand must reject invalid command");

assert(course.FLASHCARDS.length >= 56, "Expected >= 56 flashcards");

// Linux Course and Mac Course
for (const courseId of ["linux-course", "mac-course"]) {
  assert(course.LEVELS.some(l => l.id === courseId), `Missing level ${courseId}`);
  const mods = course.MODULES.filter(m => m.level === courseId);
  assert.strictEqual(mods.length, 3, `${courseId} should have 3 modules`);
  for (const m of mods) {
    for (const lec of m.lectures) {
      for (const cmd of lec.commands) assert(cmd.mac, `Lecture ${lec.id} command needs a mac field`);
    }
  }
}
assert(course.MODULES.filter(m => m.level === "mac-course").every(m => m.platform === "Mac"), "Mac Course modules use the Mac platform");
for (const courseId of ["screen-readers", "typing", "history"]) {
  const mods = course.MODULES.filter(m => m.level === courseId);
  assert.strictEqual(mods.length, 4, `${courseId} should have 4 modules`);
  for (const m of mods) for (const lec of m.lectures) for (const cmd of lec.commands) assert(cmd.mac, `Lecture ${lec.id} command needs a mac field`);
}
const nums = course.MODULES.map(m => m.number);
assert.strictEqual(new Set(nums).size, nums.length, "Module numbers must be unique");
const lecIds = course.MODULES.flatMap(m => m.lectures.map(l => l.id));
assert.strictEqual(new Set(lecIds).size, lecIds.length, "Lecture ids must be unique");

// Progress tests
const p0 = course.computeProgress({});
assert.strictEqual(p0.percent, 0);
assert.strictEqual(p0.certificateUnlocked, false);

const fullState = { completedLectures: {}, quizScores: {}, completedLabs: {}, completedDecks: {}, itBestScore: 90 };
for (const m of course.MODULES) {
  for (const l of m.lectures) fullState.completedLectures[l.id] = true;
  fullState.quizScores[m.id] = 100;
}
for (const lab of course.LAB_TASKS) fullState.completedLabs[lab.id] = true;
for (const fc of course.FLASHCARDS) fullState.completedDecks[fc.deck] = true;
const pFull = course.computeProgress(fullState);
assert.strictEqual(pFull.percent, 100);
assert.strictEqual(pFull.certificateUnlocked, true);

// Sound synthesis & WAV tests
for (const sname of sounds.SOUND_NAMES) {
  const samples = sounds.makeSound(sname);
  assert(samples && samples.length > 500, `Sound ${sname} empty`);
  const wav = sounds.wavBytes(samples);
  assert.strictEqual(String.fromCharCode(wav[0], wav[1], wav[2], wav[3]), "RIFF", `Sound ${sname} missing RIFF`);
  assert.strictEqual(String.fromCharCode(wav[8], wav[9], wav[10], wav[11]), "WAVE", `Sound ${sname} missing WAVE`);
}

console.log(`ALL COURSE TESTS PASSED: ${course.MODULES.length} modules, ${totalLectures} lectures, ${totalQuiz + course.IT_QUESTIONS.length} questions, ${course.TRANSLATOR_ITEMS.length} translator items, ${course.LAB_TASKS.length} lab tasks, ${course.FLASHCARDS.length} flashcards, ${sounds.SOUND_NAMES.length} sounds.`);
