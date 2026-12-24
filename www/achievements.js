// SPDX-License-Identifier: AGPL-3.0-or-later
// Sona Computer Academy achievements (added in 1.2.0).
// Copyright (C) 2026 Carol and Josh (jhdrummer3)
// Achievements are worked out from each learner's progress, so nothing extra is saved:
// they follow the learner, their backups, and every device. Load after course_data.js
// and keyboard.js.

var ACH_LEVEL_NAMES = {
  basic: ["Basics Graduate", "Pass every Level 1 module quiz."],
  intermediate: ["Windows and Linux Bridge", "Pass every Level 2 module quiz."],
  advanced: ["System Admin", "Pass every Level 3 module quiz."],
  itpro: ["IT Pro Support", "Pass every Level 4 module quiz."],
  "linux-course": ["Linux Graduate", "Pass every module quiz in the Linux Course."],
  "mac-course": ["Mac Graduate", "Pass every module quiz in the Mac Course."],
  "screen-readers": ["Screen Reader Expert", "Pass every module quiz in the Screen Reader Course."],
  typing: ["Keyboard Graduate", "Pass every module quiz in the Typing and Keyboard Course."],
  history: ["Computer Historian", "Pass every module quiz in the History of Computers Course."]
};

// Typing results faster than this are not counted (for example, text pasted in).
var ACH_MAX_REAL_WPM = 200;

function achData() {
  if (typeof MODULES !== "undefined") {
    return { MODULES: MODULES, LEVELS: LEVELS, LAB_TASKS: LAB_TASKS, FLASHCARDS: FLASHCARDS, KEYS: KEYS, TYPING_DRILLS: TYPING_DRILLS, SENTENCE_STAGES: SENTENCE_STAGES, SENTENCE_LESSONS: SENTENCE_LESSONS, TYPING_QUIZZES: TYPING_QUIZZES, computeProgress: computeProgress };
  }
  var c = require("./course_data.js"), k = require("./keyboard.js");
  return { MODULES: c.MODULES, LEVELS: c.LEVELS, LAB_TASKS: c.LAB_TASKS, FLASHCARDS: c.FLASHCARDS, KEYS: k.KEYS, TYPING_DRILLS: k.TYPING_DRILLS, SENTENCE_STAGES: k.SENTENCE_STAGES, SENTENCE_LESSONS: k.SENTENCE_LESSONS, TYPING_QUIZZES: k.TYPING_QUIZZES, computeProgress: c.computeProgress };
}

function achCount(obj) {
  return Object.keys(obj || {}).filter(function (k) { return !!obj[k]; }).length;
}

// The list of achievements, each with a check that returns how much is done and how much is needed.
function achievementList() {
  var D = achData();
  var totalLectures = D.MODULES.reduce(function (n, m) { return n + m.lectures.length; }, 0);
  var decks = [];
  D.FLASHCARDS.forEach(function (f) { if (decks.indexOf(f.deck) === -1) decks.push(f.deck); });
  var homeKeys = D.KEYS.filter(function (k) { return k.group === "home"; });
  var passed = function (st, m) { var s = (st.quizScores || {})[m.id]; return typeof s === "number" && s >= 70; };
  var realScores = function (st) {
    var t = st.typingScores || {};
    return Object.keys(t).map(function (id) { return t[id]; }).filter(function (r) { return r && Number(r.wpm) <= ACH_MAX_REAL_WPM; });
  };
  var typingLectures = [];
  D.MODULES.filter(function (m) { return m.level === "typing"; }).forEach(function (m) { typingLectures = typingLectures.concat(m.lectures); });
  var goodLessons = function (st, minAcc) {
    var t = st.typingScores || {};
    return D.SENTENCE_LESSONS.filter(function (l) { var r = t[l.id]; return r && Number(r.accuracy) >= minAcc && Number(r.wpm) <= ACH_MAX_REAL_WPM; });
  };
  var bestWpm = function (st, minAcc) {
    return realScores(st).filter(function (r) { return Number(r.accuracy) >= minAcc; }).reduce(function (b, r) { return Math.max(b, Number(r.wpm) || 0); }, 0);
  };

  var list = [
    { id: "first-lecture", group: "Lectures", name: "First Steps", desc: "Finish your first lecture.", check: function (st) { return [achCount(st.completedLectures), 1]; } },
    { id: "lectures-10", group: "Lectures", name: "Bookworm", desc: "Finish 10 lectures.", check: function (st) { return [achCount(st.completedLectures), 10]; } },
    { id: "lectures-half", group: "Lectures", name: "Halfway Scholar", desc: "Finish half of all lectures.", check: function (st) { return [achCount(st.completedLectures), Math.ceil(totalLectures / 2)]; } },
    { id: "lectures-all", group: "Lectures", name: "Lecture Master", desc: "Finish every lecture.", check: function (st) { return [achCount(st.completedLectures), totalLectures]; } },
    { id: "first-quiz", group: "Quizzes", name: "Quiz Starter", desc: "Pass your first module quiz with 70 percent or more.", check: function (st) { return [D.MODULES.filter(function (m) { return passed(st, m); }).length, 1]; } },
    { id: "perfect-quiz", group: "Quizzes", name: "Perfect Score", desc: "Get 100 percent on a module quiz.", check: function (st) { var q = st.quizScores || {}; return [Object.keys(q).filter(function (id) { return q[id] === 100; }).length, 1]; } },
    { id: "quizzes-10", group: "Quizzes", name: "Quiz Champion", desc: "Pass 10 module quizzes.", check: function (st) { return [D.MODULES.filter(function (m) { return passed(st, m); }).length, 10]; } },
    { id: "quizzes-all", group: "Quizzes", name: "Every Module Passed", desc: "Pass every module quiz in the Academy.", check: function (st) { return [D.MODULES.filter(function (m) { return passed(st, m); }).length, D.MODULES.length]; } }
  ];

  D.LEVELS.forEach(function (lvl) {
    var mods = D.MODULES.filter(function (m) { return m.level === lvl.id; });
    var names = ACH_LEVEL_NAMES[lvl.id] || [lvl.name + " Complete", "Pass every module quiz in " + lvl.name + "."];
    list.push({ id: "level-" + lvl.id, group: "Levels and Courses", name: names[0], desc: names[1],
      check: function (st) { return [mods.filter(function (m) { return passed(st, m); }).length, mods.length]; } });
  });

  list.push(
    { id: "exam-taken", group: "IT Exam", name: "Exam Taker", desc: "Finish an IT Practice Exam or Drill.", check: function (st) { return [Number(st.itBestScore) > 0 ? 1 : 0, 1]; } },
    { id: "exam-80", group: "IT Exam", name: "IT Exam Pass", desc: "Score 80 percent or more on the IT Exam.", check: function (st) { return [Math.min(Number(st.itBestScore) || 0, 80), 80]; } },
    { id: "exam-100", group: "IT Exam", name: "IT Exam Perfect", desc: "Score 100 percent on the IT Exam.", check: function (st) { return [Number(st.itBestScore) || 0, 100]; } },
    { id: "lab-1", group: "Practice Tools", name: "First Command", desc: "Solve your first Command Lab task.", check: function (st) { return [achCount(st.completedLabs), 1]; } },
    { id: "lab-all", group: "Practice Tools", name: "Command Lab Expert", desc: "Solve every Command Lab task.", check: function (st) { return [D.LAB_TASKS.filter(function (t) { return (st.completedLabs || {})[t.id]; }).length, D.LAB_TASKS.length]; } },
    { id: "deck-1", group: "Practice Tools", name: "First Deck", desc: "Finish a flashcard deck.", check: function (st) { return [decks.filter(function (d) { return (st.completedDecks || {})[d]; }).length, 1]; } },
    { id: "deck-all", group: "Practice Tools", name: "Flashcard Master", desc: "Finish every flashcard deck.", check: function (st) { return [decks.filter(function (d) { return (st.completedDecks || {})[d]; }).length, decks.length]; } },
    { id: "translator-10", group: "Practice Tools", name: "Bridge Builder", desc: "Mark 10 Translator tasks as practiced.", check: function (st) { return [achCount(st.practicedTranslator), 10]; } },
    { id: "keys-10", group: "Keyboard", name: "Key Finder", desc: "Find 10 keys with the Key Explorer or the Guided Tour.", check: function (st) { return [D.KEYS.filter(function (k) { return (st.keysFound || {})[k.id]; }).length, 10]; } },
    { id: "home-row", group: "Keyboard", name: "Home Row Hero", desc: "Find every key on the home row.", check: function (st) { return [homeKeys.filter(function (k) { return (st.keysFound || {})[k.id]; }).length, homeKeys.length]; } },
    { id: "keys-50", group: "Keyboard", name: "Keyboard Explorer", desc: "Find 50 keys.", check: function (st) { return [D.KEYS.filter(function (k) { return (st.keysFound || {})[k.id]; }).length, 50]; } },
    { id: "keys-all", group: "Keyboard", name: "Every Key", desc: "Find every key on the keyboard.", check: function (st) { return [D.KEYS.filter(function (k) { return (st.keysFound || {})[k.id]; }).length, D.KEYS.length]; } },
    { id: "drill-1", group: "Typing", name: "First Drill", desc: "Finish a Typing Practice drill.", check: function (st) { return [realScores(st).length ? 1 : 0, 1]; } },
    { id: "drill-perfect", group: "Typing", name: "Perfect Typist", desc: "Type a drill with no mistakes.", check: function (st) { return [realScores(st).filter(function (r) { return Number(r.accuracy) === 100; }).length ? 1 : 0, 1]; } },
    { id: "wpm-30", group: "Typing", name: "Speedy Fingers", desc: "Type 30 words a minute with at least 90 percent accuracy.", check: function (st) { return [Math.min(bestWpm(st, 90), 30), 30]; } },
    { id: "wpm-50", group: "Typing", name: "Lightning Fingers", desc: "Type 50 words a minute with at least 95 percent accuracy.", check: function (st) { return [Math.min(bestWpm(st, 95), 50), 50]; } },
    { id: "drills-all", group: "Typing", name: "Drill Master", desc: "Finish every typing drill with at least 90 percent accuracy.", check: function (st) { var t = st.typingScores || {}; return [D.TYPING_DRILLS.filter(function (d) { return t[d.id] && Number(t[d.id].accuracy) >= 90 && Number(t[d.id].wpm) <= ACH_MAX_REAL_WPM; }).length, D.TYPING_DRILLS.length]; } },
    { id: "sentence-1", group: "Sentence Lessons", name: "Sentence Starter", desc: "Finish your first sentence lesson.", check: function (st) { return [goodLessons(st, 0).length ? 1 : 0, 1]; } },
    { id: "sentence-stage", group: "Sentence Lessons", name: "Sentence Builder", desc: "Finish all 10 lessons of any sentence stage with at least 90 percent accuracy.", check: function (st) { var good = goodLessons(st, 90); return [D.SENTENCE_STAGES.reduce(function (b, s) { return Math.max(b, good.filter(function (l) { return l.stage === s.id; }).length); }, 0), 10]; } },
    { id: "sentence-all", group: "Sentence Lessons", name: "Sentence Master", desc: "Finish all 110 sentence lessons with at least 90 percent accuracy.", check: function (st) { return [goodLessons(st, 90).length, D.SENTENCE_LESSONS.length]; } },
    { id: "tquiz-1", group: "Typing Quizzes", name: "Quiz Typist", desc: "Finish a typing quiz.", check: function (st) { return [Object.keys(st.typingQuizBest || {}).length ? 1 : 0, 1]; } },
    { id: "tquiz-3stars", group: "Typing Quizzes", name: "Three Stars", desc: "Get three stars, all 10 rounds right, on any typing quiz.", check: function (st) { var q = st.typingQuizBest || {}; return [Object.keys(q).filter(function (id) { return Number(q[id].stars) >= 3; }).length ? 1 : 0, 1]; } },
    { id: "tquiz-all", group: "Typing Quizzes", name: "Typing Quiz Champion", desc: "Get three stars on all 4 typing quizzes.", check: function (st) { var q = st.typingQuizBest || {}; return [D.TYPING_QUIZZES.filter(function (t) { return q[t.id] && Number(q[t.id].stars) >= 3; }).length, D.TYPING_QUIZZES.length]; } },
    { id: "wpm-70", group: "Typing", name: "Rocket Fingers", desc: "Type 70 words a minute with at least 95 percent accuracy.", check: function (st) { return [Math.min(bestWpm(st, 95), 70), 70]; } },
    { id: "typing-scholar", group: "Typing", name: "Typing Scholar", desc: "Finish all 12 lectures of the Typing and Keyboard Course.", check: function (st) { return [typingLectures.filter(function (l) { return (st.completedLectures || {})[l.id]; }).length, typingLectures.length]; } },
    { id: "match-1", group: "Study Tools", name: "Match Maker", desc: "Finish a Matching Challenge round.", check: function (st) { return [Object.keys(st.matchBest || {}).length ? 1 : 0, 1]; } },
    { id: "match-3stars", group: "Study Tools", name: "Perfect Match", desc: "Get three stars, no mistakes, in a Matching Challenge round.", check: function (st) { var m = st.matchBest || {}; return [Object.keys(m).filter(function (id) { return Number(m[id].stars) >= 3; }).length ? 1 : 0, 1]; } },
    { id: "match-all", group: "Study Tools", name: "Matching Master", desc: "Get three stars in the Matching Challenge for every course.", check: function (st) { var m = st.matchBest || {}; return [D.LEVELS.filter(function (l) { return m[l.id] && Number(m[l.id].stars) >= 3; }).length, D.LEVELS.length]; } },
    { id: "certificate", group: "Certificate", name: "Graduate", desc: "Unlock the Sona Computer Academy certificate.", check: function (st) { return [D.computeProgress(st).certificateUnlocked ? 1 : 0, 1]; } }
  );
  // One for each typing course module quiz, each sentence stage, and three stars on each typing quiz.
  D.MODULES.filter(function (m) { return m.level === "typing"; }).forEach(function (m, i) {
    var names = ACH_TYPING_MODULES[m.id] || ["Typing Module " + (i + 1)];
    list.push({ id: "tmod-" + m.id, group: "Typing Course Modules", name: names[0], desc: "Pass the quiz for " + m.title + " with 70 percent or more.",
      check: function (st) { return [passed(st, m) ? 1 : 0, 1]; } });
  });
  D.SENTENCE_STAGES.forEach(function (stg) {
    list.push({ id: "stage-" + stg.id, group: "Sentence Stages", name: ACH_STAGE_NAMES[stg.id] || stg.name, desc: "Finish all 10 lessons in " + stg.name + " with at least 90 percent accuracy.",
      check: function (st) { return [goodLessons(st, 90).filter(function (l) { return l.stage === stg.id; }).length, 10]; } });
  });
  D.TYPING_QUIZZES.forEach(function (tq) {
    list.push({ id: "tquiz-" + tq.id, group: "Typing Quizzes", name: ACH_QUIZ_NAMES[tq.id] || tq.name, desc: "Get three stars on " + tq.name.replace(/ \(.*\)$/, "") + ".",
      check: function (st) { var q = (st.typingQuizBest || {})[tq.id]; return [q && Number(q.stars) >= 3 ? 1 : 0, 1]; } });
  });
  // Mark the ones that belong to the Typing and Keyboard Course, for the Keyboard page.
  list.forEach(function (a) {
    a.course = (TYPING_GROUPS.indexOf(a.group) !== -1 || a.id === "level-typing") ? "typing" : "";
  });
  return list;
}

var TYPING_GROUPS = ["Keyboard", "Typing", "Sentence Lessons", "Typing Quizzes", "Typing Course Modules", "Sentence Stages"];
var ACH_TYPING_MODULES = {
  "typing-home-row": ["Home Row Ready"], "typing-letters-numbers": ["Symbol Seeker"],
  "typing-navigation": ["Arrow Ace"], "typing-modifiers": ["Shortcut Pro"]
};
var ACH_STAGE_NAMES = {
  simple: "Simple Sentence Star", lists: "List Maker", questions: "Question Asker", exclamations: "Exclamation Expert",
  compound: "Compound Builder", semicolons: "Semicolon Specialist", complex: "Complex Thinker", "compound-complex": "Sentence Architect",
  quotes: "Quote Keeper", colons: "Colon Captain", symbols: "Symbol Wizard"
};
var ACH_QUIZ_NAMES = { "tq-keys": "Key Hunter", "tq-words": "Word Sprinter", "tq-sentences": "Sentence Champion", "tq-fix": "Master Detective" };

var ACHIEVEMENTS = null;

// Every achievement with earned, have, and need for this learner's progress.
var computeAchievements = function (state) {
  if (!ACHIEVEMENTS) ACHIEVEMENTS = achievementList();
  state = state || {};
  return ACHIEVEMENTS.map(function (a) {
    var r = a.check(state);
    var have = Math.min(Number(r[0]) || 0, r[1]);
    return { id: a.id, group: a.group, course: a.course, name: a.name, desc: a.desc, have: have, need: r[1], earned: have >= r[1] };
  });
};

var earnedAchievementIds = function (state) {
  return computeAchievements(state).filter(function (a) { return a.earned; }).map(function (a) { return a.id; });
};

// Achievements earned now that were not in the list from before.
var newAchievements = function (beforeIds, state) {
  var before = {};
  (beforeIds || []).forEach(function (id) { before[id] = true; });
  return computeAchievements(state).filter(function (a) { return a.earned && !before[a.id]; });
};

var achievementMessage = function (list) {
  if (!list || !list.length) return "";
  if (list.length === 1) return "Achievement unlocked: " + list[0].name + ". " + list[0].desc;
  return list.length + " achievements unlocked: " + list.map(function (a) { return a.name; }).join(", ") + ".";
};

// course: leave out for all achievements, or "typing" for the Typing and Keyboard Course.
var achievementSummary = function (state, course) {
  var all = computeAchievements(state).filter(function (a) { return !course || a.course === course; });
  var got = all.filter(function (a) { return a.earned; }).length;
  return "You have earned " + got + " of " + all.length + (course === "typing" ? " Typing Course achievements." : " achievements.");
};

// The achievements of one course, earned ones first.
var courseAchievements = function (state, course) {
  var all = computeAchievements(state).filter(function (a) { return a.course === course; });
  return all.filter(function (a) { return a.earned; }).concat(all.filter(function (a) { return !a.earned; }));
};

// One line per achievement, for lists read by screen readers.
var achievementLine = function (a) {
  return (a.earned ? "Earned: " : "Not yet: ") + a.name + ". " + a.desc + (a.earned || a.need === 1 ? "" : " Progress: " + a.have + " of " + a.need + ".");
};

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    computeAchievements: computeAchievements, earnedAchievementIds: earnedAchievementIds, newAchievements: newAchievements,
    achievementMessage: achievementMessage, achievementSummary: achievementSummary, achievementLine: achievementLine, courseAchievements: courseAchievements,
    ACH_MAX_REAL_WPM: ACH_MAX_REAL_WPM
  };
}
