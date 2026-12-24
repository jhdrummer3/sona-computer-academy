// SPDX-License-Identifier: AGPL-3.0-or-later
"use strict";
const assert = require("assert");
const S = require("../www/study.js");
const C = require("../www/course_data.js");
const A = require("../www/accounts.js");

let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

// A study guide and a matching pool for every course.
const courses = S.STUDY_COURSES();
assert.strictEqual(courses.length, C.LEVELS.length);
for (const c of courses) {
  const g = S.buildStudyGuide(c.id);
  assert(g.title.indexOf("Study Guide: ") === 0 && g.sections.length === c.modules.length, c.id + " guide has every module");
  for (const sec of g.sections) {
    const m = c.modules.find(x => sec.moduleId === x.id);
    assert.strictEqual(sec.review.length, m.quiz.length, "every quiz question is reviewed");
    sec.review.forEach((r, i) => assert.strictEqual(r.a, m.quiz[i].choices[m.quiz[i].answer], "review answers are the quiz answers"));
    assert.strictEqual(sec.lectures.length, m.lectures.length);
    assert(sec.commands.length >= m.lectures.length, "commands from every lecture");
  }
  const text = S.studyGuideText(c.id);
  for (const w of ["Key points:", "Commands to know:", "Know this for the quiz:", "Answer: ", "Why: "]) assert(text.indexOf(w) !== -1, c.id + " text has " + w);
  const pool = S.matchPool(c.id);
  assert.strictEqual(pool.length, c.modules.reduce((n, m) => n + m.quiz.length, 0));
  assert(pool.length >= 8, c.id + " has enough pairs for a hard round");
}
assert.strictEqual(S.buildStudyGuide("nope"), null);

// Rounds: sizes, unique answers, and every answer belongs to a question in the round.
for (const z of S.MATCH_SIZES) {
  const r = S.makeMatchRound("typing", z.id, rnd);
  assert.strictEqual(r.pairs.length, z.size);
  assert.strictEqual(new Set(r.answers).size, z.size);
  assert.deepStrictEqual(r.answers.slice().sort(), r.pairs.map(p => p.a).sort());
}

// Scoring: first try 10 plus streak bonus, second try 5, two misses reveal the answer.
let r = S.makeMatchRound("history", "hard", rnd);
let g = S.pickMatch(r, r.pairs[0].a);
assert(g.correct && g.points === 10 && r.answers.length === 7);
S.pickMatch(r, r.pairs[1].a);
g = S.pickMatch(r, r.pairs[2].a);
assert.strictEqual(g.points, 11, "third in a row adds a streak bonus");
assert(g.message.indexOf("Three in a row") !== -1);
const wrongFor = round => round.answers.find(a => a !== round.pairs[round.index].a);
g = S.pickMatch(r, wrongFor(r));
assert(!g.correct && !g.moved && r.index === 3 && r.streak === 0, "first miss: try again");
g = S.pickMatch(r, r.pairs[3].a);
assert(g.correct && g.points === 5, "second try earns 5");
S.pickMatch(r, wrongFor(r));
g = S.pickMatch(r, wrongFor(r));
assert(!g.correct && g.moved && g.message.indexOf("The right answer is: ") === 0 && r.index === 5, "two misses reveal the answer and move on");
while (r.index < r.pairs.length) g = S.pickMatch(r, r.pairs[r.index].a);
assert(g.done && r.mistakes === 3 && S.matchStars(r) === 1);
assert(S.matchSummary(r).indexOf("Round finished!") === 0);
r = S.makeMatchRound("basic", "easy", rnd);
while (r.index < r.pairs.length) S.pickMatch(r, r.pairs[r.index].a);
assert.strictEqual(S.matchStars(r), 3);
assert(S.matchSummary(r).indexOf("Three stars") !== -1);

// Best matching scores travel with the learner.
const m = A.mergeProgress({ matchBest: { typing: { score: 60, stars: 2 } } }, { matchBest: { typing: { score: 40, stars: 3 }, history: { score: 30, stars: 1 } } });
assert.deepStrictEqual(m.matchBest, { typing: { score: 40, stars: 3 }, history: { score: 30, stars: 1 } });
assert(A.hasProgress({ matchBest: { typing: { score: 10, stars: 0 } } }));

console.log("STUDY TESTS PASSED: " + courses.length + " study guides and matching courses.");
