// SPDX-License-Identifier: AGPL-3.0-or-later
// Sona Computer Academy study tools (added in 1.2.0): the Matching Challenge and Study Guides.
// Copyright (C) 2026 Carol and Josh (jhdrummer3)
// Both are built from each course's own lectures and quiz questions, so they always match
// what the quizzes ask. Load after course_data.js.

function studyData() {
  if (typeof MODULES !== "undefined") return { MODULES: MODULES, LEVELS: LEVELS };
  var c = require("./course_data.js");
  return { MODULES: c.MODULES, LEVELS: c.LEVELS };
}

var STUDY_COURSES = function () {
  var D = studyData();
  return D.LEVELS.map(function (l) {
    return { id: l.id, name: l.name, summary: l.summary, modules: D.MODULES.filter(function (m) { return m.level === l.id; }) };
  });
};

function studyCourse(levelId) {
  var list = STUDY_COURSES();
  for (var i = 0; i < list.length; i++) if (list[i].id === levelId) return list[i];
  return null;
}

// ---- Study Guide ----
// A guide for one course: for every module, its summary, the key points of every lecture,
// the commands to know, and every quiz question with its answer and why.
var buildStudyGuide = function (levelId) {
  var c = studyCourse(levelId);
  if (!c) return null;
  return {
    id: c.id, title: "Study Guide: " + c.name, summary: c.summary,
    sections: c.modules.map(function (m) {
      var commands = [];
      m.lectures.forEach(function (l) { (l.commands || []).forEach(function (cmd) { commands.push(cmd); }); });
      return {
        moduleId: m.id, title: "Module " + m.number + ": " + m.title, summary: m.summary,
        lectures: m.lectures.map(function (l) { return { title: l.title, points: l.takeaways.slice() }; }),
        commands: commands,
        review: m.quiz.map(function (q) { return { q: q.q, a: q.choices[q.answer], why: q.explain }; })
      };
    })
  };
};

function commandText(cmd) {
  return cmd.label + ". Windows: " + cmd.windows + ". Linux: " + cmd.linux + ". Sona: " + cmd.sona + "." + (cmd.mac ? " Mac: " + cmd.mac + "." : "");
}

// The whole guide as plain text, for reading line by line with a screen reader or aloud.
var studyGuideText = function (levelId) {
  var g = buildStudyGuide(levelId);
  if (!g) return "";
  var lines = [g.title, g.summary, "Study tip: read each module's key points, then cover the answers in the quiz review and say them yourself. Then play the Matching Challenge for this course on the Flashcards page.", ""];
  g.sections.forEach(function (s) {
    lines.push(s.title, s.summary, "", "Key points:");
    s.lectures.forEach(function (l) {
      lines.push("  " + l.title + ":");
      l.points.forEach(function (p) { lines.push("    - " + p); });
    });
    if (s.commands.length) {
      lines.push("", "Commands to know:");
      s.commands.forEach(function (cmd) { lines.push("  - " + commandText(cmd)); });
    }
    lines.push("", "Know this for the quiz:");
    s.review.forEach(function (r, i) {
      lines.push("  " + (i + 1) + ". " + r.q, "     Answer: " + r.a, "     Why: " + r.why);
    });
    lines.push("");
  });
  return lines.join("\n");
};

// ---- Matching Challenge ----
var MATCH_SIZES = [
  { id: "easy", name: "Easy: 4 pairs", size: 4 },
  { id: "medium", name: "Medium: 6 pairs", size: 6 },
  { id: "hard", name: "Hard: 8 pairs", size: 8 }
];

// Every quiz question in a course, paired with its right answer.
var matchPool = function (levelId) {
  var c = studyCourse(levelId);
  if (!c) return [];
  var pool = [];
  c.modules.forEach(function (m) {
    m.quiz.forEach(function (q) { pool.push({ id: q.id, q: q.q, a: q.choices[q.answer], why: q.explain, module: m.title }); });
  });
  return pool;
};

function studyShuffle(list, rnd) {
  var a = list.slice();
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(rnd() * (i + 1));
    var t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

// A new round: some questions from the course and their answers in mixed order.
var makeMatchRound = function (levelId, sizeId, rnd) {
  rnd = rnd || Math.random;
  var size = (MATCH_SIZES.filter(function (s) { return s.id === sizeId; })[0] || MATCH_SIZES[1]).size;
  var seen = {};
  var pairs = studyShuffle(matchPool(levelId), rnd).filter(function (p) {
    var key = p.a.toLowerCase();
    if (seen[key]) return false; // no two questions with the same answer in one round
    seen[key] = true;
    return true;
  }).slice(0, size);
  return {
    levelId: levelId, sizeId: sizeId, pairs: pairs,
    answers: studyShuffle(pairs.map(function (p) { return p.a; }), rnd),
    index: 0, tries: 0, score: 0, streak: 0, bestStreak: 0, mistakes: 0, firstTry: 0
  };
};

var MATCH_CHEERS = ["Match!", "Right!", "Nice match!", "Correct!", "You got it!", "Great!"];

// Picks an answer for the current question. Two misses show the right answer and move on.
var pickMatch = function (round, answerText) {
  var pair = round.pairs[round.index];
  if (!pair) return null;
  if (answerText === pair.a) {
    var first = round.tries === 0;
    round.streak = first ? round.streak + 1 : 0;
    round.bestStreak = Math.max(round.bestStreak, round.streak);
    var points = first ? 10 + (round.streak >= 3 ? Math.min(round.streak - 2, 5) : 0) : 5;
    if (first) round.firstTry++;
    round.score += points;
    round.answers.splice(round.answers.indexOf(pair.a), 1);
    round.index++;
    round.tries = 0;
    return { correct: true, moved: true, points: points, done: round.index >= round.pairs.length,
      message: MATCH_CHEERS[(round.index + round.score) % MATCH_CHEERS.length] + " Plus " + points + " points" + (first ? "" : " on the second try") + "." +
        (round.streak === 3 ? " Three in a row!" : round.streak === 5 ? " Five in a row, amazing!" : "") + " " + pair.why };
  }
  round.mistakes++;
  round.streak = 0;
  round.tries++;
  if (round.tries < 2) {
    return { correct: false, moved: false, points: 0, done: false, message: "Not that one. That answer goes with a different question. Try once more." };
  }
  round.answers.splice(round.answers.indexOf(pair.a), 1);
  round.index++;
  round.tries = 0;
  return { correct: false, moved: true, points: 0, done: round.index >= round.pairs.length,
    message: "The right answer is: " + pair.a + ". " + pair.why };
};

var matchStars = function (round) { return round.mistakes === 0 ? 3 : (round.mistakes <= 2 ? 2 : (round.mistakes <= 4 ? 1 : 0)); };

var matchPromptText = function (round) {
  var pair = round.pairs[round.index];
  if (!pair) return "";
  return "Question " + (round.index + 1) + " of " + round.pairs.length + (round.tries ? ", second try" : "") + ": " + pair.q +
    " Choose the matching answer from the " + round.answers.length + " left.";
};

var matchSummary = function (round) {
  var stars = matchStars(round);
  return "Round finished! You matched " + round.firstTry + " of " + round.pairs.length + " on the first try, with " + round.mistakes +
    (round.mistakes === 1 ? " mistake" : " mistakes") + ", and scored " + round.score + " points. Best streak: " + round.bestStreak + ". " +
    (stars === 3 ? "Three stars, a perfect round!" : stars === 2 ? "Two stars! Make no mistakes for three stars." : stars === 1 ? "One star! Keep to 2 mistakes or fewer for two stars." : "No stars yet. Read the study guide for this course, then try again!");
};

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    STUDY_COURSES: STUDY_COURSES, buildStudyGuide: buildStudyGuide, studyGuideText: studyGuideText,
    MATCH_SIZES: MATCH_SIZES, matchPool: matchPool, makeMatchRound: makeMatchRound, pickMatch: pickMatch,
    matchStars: matchStars, matchPromptText: matchPromptText, matchSummary: matchSummary
  };
}
