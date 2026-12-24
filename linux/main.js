// SPDX-License-Identifier: AGPL-3.0-or-later
// Sona Computer Academy for Linux / Sona OS: native GTK 3 app with GJS, ATK for Linda,
// GStreamer congratulatory sound effects, and high-contrast / large-text themes.

imports.gi.versions.Gtk = "3.0";
imports.gi.versions.Gdk = "3.0";
imports.gi.versions.Atk = "1.0";
const { Gtk, Gdk, GLib, Gio, Atk } = imports.gi;
const System = imports.system;
let Gst = null;
try {
  imports.gi.versions.Gst = "1.0";
  Gst = imports.gi.Gst;
  Gst.init(null);
} catch (e) {
  Gst = null;
}

const VERSION = "1.2.0";
const ACCOUNT_PAGE = 7;
const KEYBOARD_PAGE = 8;
const FLASHCARDS_PAGE = 3;
const STUDY_PAGE = 9;
const APP_ID = "org.sona.ComputerAcademy";
const NAME = "Sona Computer Academy";
const HERE = GLib.path_get_dirname(System.programPath || System.programInvocationName);
const WWW = GLib.getenv("SONA_ACADEMY_WWW") || GLib.build_filenamev([HERE, "..", "www"]);

function readText(path) {
  const [, bytes] = GLib.file_get_contents(path);
  return new TextDecoder().decode(bytes);
}

const NS = (0, eval)(
  ["course_data.js", "sounds.js", "accounts.js", "keyboard.js", "achievements.js", "study.js"].map(f => readText(GLib.build_filenamev([WWW, f]))).join("\n;\n") +
  "\n;({ LEVELS, MODULES, IT_QUESTIONS, TRANSLATOR_ITEMS, LAB_TASKS, FLASHCARDS, getModule, checkLabCommand, computeProgress, SOUND_NAMES, makeSound, wavBytes, " +
  "newProgress, hasProgress, pickProgress, applyProgress, mergeProgress, fixAccounts, learnerNames, findLearner, needsPassword, checkPassword, createLearner, changePassword, makeBackup, readBackup, backupFileName, spokenTime, SIGN_IN_DEFAULTS, progressKey, saveNotice, betterTyping, " +
  "KEY_GROUPS, KEYS, TOUR_ORDER, TYPING_DRILLS, findKeyByHardware, getKey, getDrill, describeKey, tourPrompt, scoreTyping, typingFeedback, TYPING_QUIZZES, makeTypingQuiz, gradeTypingRound, quizStars, typingQuizSummary, typingQuizRoundText, betterQuiz, SENTENCE_LESSONS, PRACTICE_SETS, getPracticeSet, practiceSetOf, nextPracticeItem, " +
  "computeAchievements, earnedAchievementIds, newAchievements, achievementMessage, achievementSummary, achievementLine, courseAchievements, " +
  "STUDY_COURSES, buildStudyGuide, studyGuideText, MATCH_SIZES, makeMatchRound, pickMatch, matchStars, matchPromptText, matchSummary })"
);

if (ARGV.indexOf("--headless-check") !== -1) {
  const wav = NS.wavBytes(NS.makeSound("course_complete"));
  print("HEADLESS_OK modules=" + NS.MODULES.length + " it=" + NS.IT_QUESTIONS.length + " wav=" + wav.length);
  System.exit(0);
}

// ---- Saved state & settings ----
const DIR = GLib.build_filenamev([GLib.get_user_config_dir(), "sona-computer-academy"]);
const FILE = GLib.build_filenamev([DIR, "data.json"]);
const DEFAULTS = {
  speech: true,
  speakMenus: null,
  rate: 175,
  sounds: true,
  volume: 85,
  contrast: false,
  large: false
};

function screenReaderRunning() {
  try {
    const [, out] = GLib.spawn_command_line_sync("pgrep -f -i -c /linda-|orca");
    return parseInt(new TextDecoder().decode(out), 10) > 0;
  } catch (e) {
    return false;
  }
}

// data.json holds the shared settings and every learner on this computer:
// { settings, learners: { name: { salt, hash, savedAt, progress } }, current }.
// The live progress of the signed-in learner (or guest) is kept at the top of this.data.
function loadState() {
  let d = {};
  try { d = JSON.parse(readText(FILE)); } catch (e) { /* fresh */ }
  const settings = Object.assign({}, DEFAULTS, NS.SIGN_IN_DEFAULTS, d.settings || {});
  if (settings.speakMenus === null) settings.speakMenus = !screenReaderRunning();
  let acc = NS.fixAccounts(d);
  if (!d.learners && NS.hasProgress(d)) {
    // Version 1.0 saved one person's progress. Keep it as a learner with no password.
    const name = String(d.learnerName || "Josh").trim() || "Josh";
    NS.createLearner(acc, name, "", "", d);
    acc.current = NS.findLearner(acc, name);
  }
  // A learner with a password must type it again each time the app opens.
  if (acc.current && NS.needsPassword(acc, acc.current)) acc.current = null;
  // Setting "Ask who is learning each time the app opens": start with nobody signed in.
  if (acc.current && settings.askAtStart) acc.current = null;
  const data = { settings, learners: acc.learners, current: acc.current, lastSaved: "" };
  NS.applyProgress(data, acc.current ? acc.learners[acc.current].progress : NS.newProgress(""), acc.current || "");
  if (acc.current) data.lastSaved = acc.learners[acc.current].savedAt || "";
  return data;
}

// ---- Speech Helper ----
class Speaker {
  constructor() {
    this.pipe = null;
    this.proc = null;
    try {
      this.proc = Gio.Subprocess.new(
        ["python3", GLib.build_filenamev([HERE, "speak_helper.py"])],
        Gio.SubprocessFlags.STDIN_PIPE
      );
      this.pipe = this.proc.get_stdin_pipe();
    } catch (e) {
      this.proc = null;
    }
  }
  send(line) {
    if (!this.pipe) return;
    try { this.pipe.write_all(new TextEncoder().encode(line + "\n"), null); } catch (e) { this.pipe = null; }
  }
  say(text, urgent, rate) {
    this.send("SAY " + Math.round(rate || 175) + " " + (urgent ? 1 : 0) + " 0 " + String(text).replace(/\s+/g, " "));
  }
  stop() { this.send("STOP"); }
  close() { this.stop(); if (this.proc) this.proc.force_exit(); }
}

// ---- GStreamer Sound Effects ----
class Audio {
  constructor(settings) {
    this.settings = settings;
    this.playing = new Set();
    this.dir = GLib.build_filenamev([GLib.get_user_cache_dir(), "sona-computer-academy", "sounds-" + VERSION]);
    this.ok = Gst !== null && Gst.ElementFactory.find("playbin") !== null;
    if (this.ok) {
      GLib.mkdir_with_parents(this.dir, 0o755);
      for (const n of NS.SOUND_NAMES) {
        const p = this.path(n);
        if (!GLib.file_test(p, GLib.FileTest.EXISTS)) {
          GLib.file_set_contents(p, NS.wavBytes(NS.makeSound(n)));
        }
      }
    }
  }
  path(n) { return GLib.build_filenamev([this.dir, n + ".wav"]); }
  play(n) {
    if (!this.ok || !this.settings.sounds || this.playing.size > 12) return;
    const pb = Gst.ElementFactory.make("playbin", null);
    if (!pb) return;
    pb.set_property("uri", GLib.filename_to_uri(this.path(n), null));
    pb.set_property("volume", Math.max(0, Math.min(1, (this.settings.volume || 85) / 100)));
    const bus = pb.get_bus();
    bus.add_signal_watch();
    bus.connect("message", (_b, m) => {
      if (m.type === Gst.MessageType.EOS || m.type === Gst.MessageType.ERROR) {
        pb.set_state(Gst.State.NULL);
        bus.remove_signal_watch();
        this.playing.delete(pb);
      }
    });
    this.playing.add(pb);
    pb.set_state(Gst.State.PLAYING);
  }
  stopAll() {
    for (const pb of this.playing) pb.set_state(Gst.State.NULL);
    this.playing.clear();
  }
}

function accName(w, name, desc) {
  const acc = w.get_accessible();
  if (acc) {
    if (name) Atk.Object.prototype.set_name.call(acc, name);
    if (desc) Atk.Object.prototype.set_description.call(acc, desc);
  }
  if (desc) w.set_tooltip_text(desc);
  return w;
}

class AcademyWin {
  constructor(app) {
    this.data = loadState();
    this.settings = this.data.settings;
    this.savedKey = NS.progressKey(this.data);
    this.guestReminded = false;
    this.switching = false;
    this.lastNotice = "";
    this.earnedIds = NS.earnedAchievementIds(this.data);
    this.lastAchievement = "";
    this.kbMode = null; // null | "explore" | "tour"
    this.kbHeld = new Set();
    this.kbEscAt = 0;
    this.tourIdx = 0;
    this.drill = null;
    this.drillStart = 0;
    this.speaker = new Speaker();
    this.audio = new Audio(this.settings);
    this.win = new Gtk.ApplicationWindow({ application: app, title: NAME, default_width: 1080, default_height: 780 });
    this.css = new Gtk.CssProvider();
    Gtk.StyleContext.add_provider_for_screen(Gdk.Screen.get_default(), this.css, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);

    this.selectedModule = NS.MODULES[0];
    this.lectureIdx = 0;
    this.quizState = null;
    this.examState = null;
    this.labIdx = 0;
    this.cardDeck = "All";
    this.cardIdx = 0;
    this.cardFlipped = false;
    this.activeReadText = "Welcome to Sona Computer Academy. Pick a course module or tool tab to get started.";

    const root = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 8, margin: 12 });
    this.win.add(root);

    // Top Header
    const topBar = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL, spacing: 8 });
    this.headerTitle = new Gtk.Label({ label: NAME + " — Windows, Linux (Sona OS) & IT", xalign: 0 });
    this.headerTitle.get_style_context().add_class("title");
    topBar.pack_start(this.headerTitle, true, true, 0);

    this.btnRead = this.mkBtn("Read Aloud (Alt+R)", () => this.say(this.activeReadText, true), "Read the active section aloud");
    this.btnStop = this.mkBtn("Stop Speech (Esc)", () => this.speaker.stop(), "Stop read-aloud speech");
    this.btnContrast = this.mkBtn("High Contrast", () => this.toggleContrast(), "Toggle high contrast colors");
    this.btnLarge = this.mkBtn("Large Text", () => this.toggleLarge(), "Toggle large font size");
    topBar.pack_start(this.btnRead, false, false, 0);
    topBar.pack_start(this.btnStop, false, false, 0);
    topBar.pack_start(this.btnContrast, false, false, 0);
    topBar.pack_start(this.btnLarge, false, false, 0);
    root.pack_start(topBar, false, false, 0);

    // Progress Bar & Status Line
    this.progressBar = new Gtk.ProgressBar({ show_text: true });
    root.pack_start(this.progressBar, false, false, 0);
    this.statusLbl = new Gtk.Label({ label: "Ready.", xalign: 0, wrap: true });
    this.statusLbl.get_style_context().add_class("status-msg");
    root.pack_start(this.statusLbl, false, false, 0);

    // Main Notebook Tabs
    this.notebook = new Gtk.Notebook();
    root.pack_start(this.notebook, true, true, 0);

    this.notebook.append_page(this.buildCoursesTab(), new Gtk.Label({ label: "Courses" }));
    this.notebook.append_page(this.buildTranslatorTab(), new Gtk.Label({ label: "Translator" }));
    this.notebook.append_page(this.buildLabTab(), new Gtk.Label({ label: "Command Lab" }));
    this.notebook.append_page(this.buildFlashcardsTab(), new Gtk.Label({ label: "Flashcards" }));
    this.notebook.append_page(this.buildExamTab(), new Gtk.Label({ label: "IT Exam" }));
    this.notebook.append_page(this.buildProgressTab(), new Gtk.Label({ label: "Progress" }));
    this.notebook.append_page(this.buildSettingsTab(), new Gtk.Label({ label: "Settings" }));
    this.notebook.append_page(this.buildAccountTab(), new Gtk.Label({ label: "Sign In and Save" }));
    this.notebook.append_page(this.buildKeyboardTab(), new Gtk.Label({ label: "Keyboard" }));
    this.notebook.append_page(this.buildStudyGuideTab(), new Gtk.Label({ label: "Study Guide" }));

    this.notebook.connect("switch-page", (_nb, _page, num) => {
      this.audio.play("nav");
      if (num === 5) this.refreshProgressTab();
      if (num === ACCOUNT_PAGE) this.refreshAccountTab();
      if (num === STUDY_PAGE && this.studyText) this.activeReadText = this.studyText;
      if (num !== KEYBOARD_PAGE) this.stopKbMode(true);
      else this.refreshKeyboardTab();
    });

    this.win.connect("key-press-event", (_w, ev) => this.onKey(ev));
    this.win.connect("key-release-event", (_w, ev) => {
      const [, code] = ev.get_keycode();
      this.kbHeld.delete(code);
      return !!this.kbMode;
    });
    this.win.connect("set-focus", (_w, w) => this.onFocus(w));
    this.win.connect("delete-event", () => { this.quit(); return false; });

    this.applyStyle();
    this.refreshProgressHeader();
    this.selectModule(NS.MODULES[0], 0);
    this.refreshLab();
    this.refreshFlashcard();
    this.refreshProgressTab();
    this.refreshAccountTab();
    this.win.show_all();
    if (!this.data.current) {
      this.notebook.set_current_page(ACCOUNT_PAGE);
      const names = NS.learnerNames(this.data);
      this.announce(names.length
        ? "Welcome to Sona Computer Academy. Please sign in so your progress is saved. Choose your name, type your password if you have one, and press Sign In."
        : "Welcome to Sona Computer Academy. Make a learner so your progress is saved. Type your name, and press Create Learner and Sign In. A password is only needed if you want one.", null);
      GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => { (names.length ? this.acctPicker : this.acctNewName).grab_focus(); return GLib.SOURCE_REMOVE; });
    } else {
      this.statusLbl.set_text("Welcome back, " + this.data.current + ". Your progress is saved by itself.");
    }
    if (GLib.getenv("SONA_ACADEMY_SELFTEST") === "1") GLib.timeout_add(GLib.PRIORITY_DEFAULT, 500, () => { this.selfTest(); return GLib.SOURCE_REMOVE; });
  }

  // Runs the sign-in steps once and quits (SONA_ACADEMY_SELFTEST=1, hidden test screens only).
  selfTest() {
    const out = [];
    const check = (ok, what) => out.push((ok ? "ok " : "FAIL ") + what);
    const d = this.data;
    check(d.current === "Josh" && Object.keys(d.completedLectures).length === 1, "old progress became learner Josh");
    this.acctNewName.set_text("Carol"); this.acctNewPass.set_text("pw"); this.acctNewPass2.set_text("pw");
    this.createLearner();
    check(d.current === "Carol" && Object.keys(d.completedLectures).length === 0, "new learner Carol starts fresh");
    this.completeCurrentLecture();
    check(Object.keys(d.completedLectures).length === 1, "Carol finished a lecture");
    check(this.lastAchievement.indexOf("Achievement unlocked: First Steps") === 0, "Carol unlocks First Steps");
    this.signOut();
    check(d.current === null && Object.keys(d.completedLectures).length === 0, "signed out as guest");
    this.refreshAccountTab();
    const names = NS.learnerNames(d);
    this.acctPicker.set_active(names.indexOf("Carol"));
    this.acctPass.set_text("wrong"); this.signIn();
    check(d.current === null, "wrong password refused");
    this.acctPass.set_text("pw"); this.signIn();
    check(d.current === "Carol" && Object.keys(d.completedLectures).length === 1, "Carol signs in and gets her progress back");
    this.acctPicker.set_active(names.indexOf("Josh")); this.signIn();
    check(d.current === "Josh" && Object.keys(d.completedLectures).length === 1, "switch to Josh with no password");
    const saved = readText(FILE);
    check(saved.indexOf('"pw"') === -1 && JSON.parse(saved).learners.Carol.hash.length === 64, "password stored only as a fingerprint");
    const again = loadState();
    check(again.current === "Josh" && Object.keys(again.learners).length === 2, "saved file loads again");
    // Sign In and Save Progress settings
    check(this.setAcctLbl.get_text().indexOf("Signed in as Josh") === 0, "Settings shows who is signed in");
    this.chkSayWhenSaved.set_active(true);
    this.selectModule(NS.MODULES[1], 0); this.completeCurrentLecture();
    check(this.lastNotice === "Progress saved.", "says Progress saved when that setting is on");
    this.chkSayWhenSaved.set_active(false);
    this.selectModule(NS.MODULES[1], 1); this.completeCurrentLecture();
    check(this.lastNotice === "", "quiet when that setting is off");
    this.chkAskAtStart.set_active(true);
    check(loadState().current === null, "ask at start opens with nobody signed in");
    this.chkAskAtStart.set_active(false);
    check(loadState().current === "Josh", "without it, Josh stays signed in");
    this.signOut();
    this.selectModule(NS.MODULES[2], 0); this.completeCurrentLecture();
    check(this.lastNotice.indexOf("guest") !== -1, "a guest is reminded to sign in");
    this.selectModule(NS.MODULES[2], 1); this.completeCurrentLecture();
    check(this.lastNotice === "", "the guest is reminded only once");
    for (const [courseId, word] of [["linux-course", "Linux Course"], ["mac-course", "Mac Course"]]) {
      this.levelCombo.set_active_id(courseId);
      const rows = this.modList.get_children();
      check(rows.length === 3 && rows.every(r => r._mod.title.indexOf(word) === 0), word + " lists its 3 modules");
    }
    this.levelCombo.set_active_id("history");
    check(this.modList.get_children().length === 4 && this.modList.get_children()[0]._mod.title.indexOf("History 1") === 0, "History of Computers Course lists its 4 modules");
    this.selectModule(NS.getModule("mac-course-start"), 1);
    check(this.activeReadText.indexOf("VoiceOver") !== -1 && this.activeReadText.indexOf("  Mac:     Command+F5") !== -1, "Mac lecture shows Mac commands");
    this.levelCombo.set_active_id("all");
    // Keyboard page: Guided Tour, Key Explorer, and Typing Practice (keycodes are evdev + 8).
    check(NS.KEYS.length >= 100 && NS.findKeyByHardware(33 + 8).id === "key-f", "keyboard guide finds keys by hardware code");
    this.startTour(true);
    check(this.kbMode === "tour" && this.notebook.get_current_page() === KEYBOARD_PAGE && this.tourIdx === 0, "tour starts at F on the Keyboard page");
    this.handleKbKey(33 + 8, 0);
    check(this.tourIdx === 1 && this.data.keysFound["key-f"], "pressing F goes on to J");
    this.handleKbKey(30 + 8, 0);
    check(this.tourIdx === 1 && this.kbInfoLbl.get_text().indexOf("That was A") === 0, "a wrong key is named and the tour waits");
    this.handleKbKey(1 + 8, 0); this.handleKbKey(57 + 8, 0);
    check(this.tourIdx === 2 && this.kbMode === "tour", "Escape then Space skips a key");
    this.handleKbKey(1 + 8, 0); this.handleKbKey(1 + 8, 0);
    check(this.kbMode === null, "Escape twice stops the tour");
    this.startKbMode("explore");
    this.handleKbKey(15 + 8, Gdk.ModifierType.CONTROL_MASK);
    check(this.kbInfoLbl.get_text().indexOf("You held Control with it. Tab.") === 0, "Key Explorer describes Control+Tab");
    this.handleKbKey(1 + 8, 0); this.handleKbKey(1 + 8, 0);
    check(this.kbMode === null, "Escape twice stops the Key Explorer");
    this.drillCombo.set_active_id("drill-home-left");
    this.drillEntry.set_text(NS.getDrill("drill-home-left").text);
    this.drillStart = GLib.get_monotonic_time() - 20000000; // as if typed over 20 seconds
    this.checkDrill();
    check(this.data.typingScores["drill-home-left"].accuracy === 100 && this.drillResultLbl.get_text().indexOf("Perfect") !== -1, "typing practice scores a perfect line");
    check(this.lastAchievement.indexOf("Perfect Typist") !== -1 && this.lastAchievement.indexOf("First Drill") !== -1, "a perfect drill unlocks typing achievements: " + this.lastAchievement);
    this.refreshProgressTab();
    check(this.achList.get_children().length === NS.computeAchievements({}).length && this.achSummaryLbl.get_text().indexOf("You have earned") === 0, "Progress tab lists every achievement");
    this.save();
    check(this.lastAchievement === "", "nothing new, nothing announced");
    // Sentence lessons
    check(NS.SENTENCE_LESSONS.length === 110 && NS.PRACTICE_SETS.length === 12, "110 sentence lessons in 11 stages");
    this.setCombo.set_active_id("questions");
    check(this.drill.id === "sentence-questions-1" && this.drillGuideLbl.get_text().indexOf("Question mark (?): hold Left Shift and press the Slash key") !== -1, "a question lesson explains the question mark and where it is");
    this.drillCombo.set_active_id("sentence-questions-10");
    this.nextDrill();
    check(this.drill.id === "sentence-exclamations-1" && this.setCombo.get_active_id() === "exclamations", "Next Lesson goes on to the next stage");
    // Typing quizzes
    this.tquizCombo.set_active_id("tq-keys");
    this.startTypingQuiz();
    check(this.tquiz && this.tquiz.rounds.length === 10 && this.tquizPromptLbl.get_text().indexOf("Round 1 of 10") === 0, "typing quiz starts at round 1 of 10");
    for (let i = 0; i < 10; i++) this.submitTypingQuiz(this.tquiz.rounds[this.tquiz.index].answer);
    check(this.data.typingQuizBest["tq-keys"].stars === 3 && this.tquizResultLbl.get_text().indexOf("Three stars") !== -1, "all 10 right gives three stars and saves the best");
    check(this.lastAchievement.indexOf("Three Stars") !== -1 && this.lastAchievement.indexOf("Quiz Typist") !== -1 && this.lastAchievement.indexOf("Key Hunter") !== -1, "typing quiz achievements unlock: " + this.lastAchievement);
    this.tquizCombo.set_active_id("tq-fix");
    this.startTypingQuiz();
    const ans = this.tquiz.rounds[0].answer;
    this.typingQuizHint();
    this.submitTypingQuiz(ans.toLowerCase().replace(/[.,?]/g, ""));
    check(this.tquiz.index === 1 && this.tquiz.score === 0 && this.tquizResultLbl.get_text().indexOf("The answer is: " + ans) !== -1, "a wrong Punctuation Detective answer shows the right one");
    this.submitTypingQuiz(this.tquiz.rounds[1].answer);
    check(this.tquiz.score > 0 && this.tquiz.score <= 18, "a right answer earns points");
    this.stopTypingQuiz();
    check(this.tquiz === null && this.btnTquizStart.get_sensitive(), "Stop Quiz ends the quiz");
    this.refreshKeyboardTab();
    const typingCount = NS.computeAchievements({}).filter(a => a.course === "typing").length;
    check(this.tachList.get_children().length === typingCount && /^You have earned \d+ of \d+ Typing Course achievements\.$/.test(this.tachSummaryLbl.get_text()), "Keyboard page lists the Typing Course achievements");
    check(this.tachList.get_children()[0].get_child().get_text().indexOf("★ Earned:") === 0, "earned typing achievements come first");
    // Matching Challenge and Study Guide
    this.studyCombo.set_active_id("typing");
    check(this.studyText.indexOf("Study Guide: Typing and Keyboard Course") === 0 && this.studyText.indexOf("Know this for the quiz:") !== -1 && this.studyText.indexOf("Answer: Command") !== -1 && this.studyText.indexOf("Commands to know:") !== -1, "study guide has key points, commands, and quiz answers");
    this.studyCombo.set_active_id("history");
    this.practiceStudyCourse();
    check(this.notebook.get_current_page() === FLASHCARDS_PAGE && this.matchCourseCombo.get_active_id() === "history", "Practice Matching opens the Flashcards page with the course chosen");
    this.matchSizeCombo.set_active_id("easy");
    this.startMatch();
    check(this.match && this.match.pairs.length === 4 && this.matchAnswerBox.get_children().length === 4, "an easy round has 4 questions and 4 answer buttons");
    const wrong = this.match.answers.find(a => a !== this.match.pairs[0].a);
    this.chooseMatch(wrong);
    check(this.match.index === 0 && this.matchResultLbl.get_text().indexOf("Try once more") !== -1, "a wrong pick gives a second try");
    this.chooseMatch(this.match.pairs[0].a);
    check(this.match.index === 1 && this.match.score === 5 && this.matchAnswerBox.get_children().length === 3, "a second-try match earns 5 and removes the answer");
    while (this.match) this.chooseMatch(this.match.pairs[this.match.index].a);
    check(this.data.matchBest.history && this.data.matchBest.history.stars === 2 && this.matchResultLbl.get_text().indexOf("Round finished") !== -1, "the round finishes, saves the best, and gives two stars for one mistake");
    check(this.lastAchievement.indexOf("Match Maker") !== -1, "Match Maker unlocks: " + this.lastAchievement);
    this.notebook.set_current_page(0);
    print("SELFTEST " + (out.some(l => l.startsWith("FAIL")) ? "FAILED" : "PASSED") + "\n" + out.join("\n"));
    this.quit();
  }

  // Saves settings and all learners. The signed-in learner's progress is copied in first.
  // A guest's progress is not written to disk.
  save() {
    const d = this.data;
    // Tell the learner about the save if the Sign In and Save settings ask for it.
    const key = NS.progressKey(d);
    const changed = key !== this.savedKey && !this.switching;
    this.savedKey = key;
    this.lastNotice = NS.saveNotice(this.settings, !!d.current, changed, this.guestReminded);
    if (this.lastNotice) {
      if (!d.current) this.guestReminded = true;
      this.noticeLater(this.lastNotice);
    }
    // Achievements: celebrate any that this change unlocked (not when switching learners).
    const fresh = changed ? NS.newAchievements(this.earnedIds, d) : [];
    this.earnedIds = NS.earnedAchievementIds(d);
    this.lastAchievement = NS.achievementMessage(fresh);
    if (this.lastAchievement) this.celebrateLater(this.lastAchievement);
    if (d.current && d.learners[d.current]) {
      d.lastSaved = new Date().toISOString();
      d.learners[d.current].progress = NS.pickProgress(d, d.current);
      d.learners[d.current].savedAt = d.lastSaved;
    }
    try {
      GLib.mkdir_with_parents(DIR, 0o700);
      GLib.file_set_contents(FILE, JSON.stringify({ version: 2, settings: d.settings, learners: d.learners, current: d.current }, null, 2));
      GLib.chmod(FILE, 0o600);
      return true;
    } catch (e) {
      return false;
    }
  }

  announce(msg, sound) {
    this.statusLbl.set_text(msg);
    if (sound) this.audio.play(sound);
    if (this.settings.speech && this.settings.speakMenus) {
      this.speaker.say(msg, true, this.settings.rate);
    }
  }

  say(text, urgent) {
    if (!text) return;
    if (this.settings.speech) this.speaker.say(text, urgent, this.settings.rate);
  }

  mkBtn(label, fn, desc) {
    const b = new Gtk.Button({ label });
    b.set_use_underline(false);
    b.connect("clicked", () => fn());
    return accName(b, label, desc);
  }

  applyStyle() {
    const sz = this.settings.large ? 20 : 15;
    const colors = this.settings.contrast
      ? "window, box, scrolledwindow, list, row, textview, text { background: #000; color: #fff; } " +
        "button { background: #000; color: #ffe600; border: 2px solid #ffe600; padding: 8px 12px; } " +
        "button:focus, row:selected { background: #ffe600; color: #000; } " +
        "entry { background: #000; color: #fff; border: 2px solid #fff; }"
      : "window { background: #f3f6fa; color: #0f172a; } " +
        "button { padding: 8px 12px; } " +
        "button:focus { outline: 3px solid #1d4ed8; } " +
        ".status-msg { background: #e2e8f0; padding: 8px 12px; border-radius: 6px; font-weight: 600; }";
    this.css.load_from_data(
      `* { font-size: ${sz}px; } .title { font-size: ${sz + 5}px; font-weight: bold; } ${colors}`
    );
  }

  toggleContrast() {
    this.settings.contrast = !this.settings.contrast;
    this.save();
    this.applyStyle();
    this.announce("High contrast " + (this.settings.contrast ? "enabled." : "disabled."), "nav");
  }

  toggleLarge() {
    this.settings.large = !this.settings.large;
    this.save();
    this.applyStyle();
    this.announce("Large text " + (this.settings.large ? "enabled." : "disabled."), "nav");
  }

  refreshProgressHeader() {
    const p = NS.computeProgress(this.data);
    this.progressBar.set_fraction(p.percent / 100);
    this.progressBar.set_text(
      `Course Progress: ${p.percent}% (${p.passedModules}/${p.totalModules} modules passed, ${p.completedLectures}/${p.totalLectures} lectures, ${p.completedLabs}/${p.totalLabs} labs)`
    );
    accName(this.progressBar, `Course Progress ${p.percent} percent`, null);
  }

  onFocus(w) {
    if (!w || !this.settings.speakMenus) return;
    const acc = w.get_accessible();
    let t = acc ? Atk.Object.prototype.get_name.call(acc) || "" : "";
    if (w instanceof Gtk.CheckButton) t += w.get_active() ? ", on" : ", off";
    if (t) this.speaker.say(t, true, this.settings.rate);
  }

  onKey(ev) {
    if (this.kbMode) {
      // Key Explorer and Guided Tour hear every key. Escape twice leaves.
      const [, code] = ev.get_keycode();
      const [, mods] = ev.get_state();
      if (this.kbHeld.has(code)) return true; // a held key repeating
      this.kbHeld.add(code);
      this.handleKbKey(code, mods);
      return true;
    }
    const [, key] = ev.get_keyval();
    const [, state] = ev.get_state();
    const ctrl = (state & Gdk.ModifierType.CONTROL_MASK) !== 0;
    const alt = (state & Gdk.ModifierType.MOD1_MASK) !== 0;
    if (ctrl && (key === Gdk.KEY_s || key === Gdk.KEY_S)) {
      this.saveNow();
      return true;
    }
    if (ctrl && (key === Gdk.KEY_q || key === Gdk.KEY_Q)) {
      this.quit();
      return true;
    }
    if (alt && (key === Gdk.KEY_r || key === Gdk.KEY_R)) {
      this.say(this.activeReadText, true);
      return true;
    }
    if (key === Gdk.KEY_Escape) {
      this.speaker.stop();
      return true;
    }
    const num = key >= Gdk.KEY_1 && key <= Gdk.KEY_4 ? key - Gdk.KEY_1 : -1;
    if (num >= 0) {
      const pg = this.notebook.get_current_page();
      if (pg === 0 && this.quizState && this.quizBtns[num] && this.quizBtns[num].get_sensitive()) {
        this.quizBtns[num].clicked();
        return true;
      }
      if (pg === 4 && this.examState && this.examBtns[num] && this.examBtns[num].get_sensitive()) {
        this.examBtns[num].clicked();
        return true;
      }
    }
    return false;
  }

  // ---- Tab 1: Courses ----
  buildCoursesTab() {
    const hbox = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL, spacing: 12, margin: 10 });
    const left = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 8 });
    left.set_size_request(330, -1);

    this.levelCombo = new Gtk.ComboBoxText();
    this.levelCombo.append("all", `All Levels and Courses (${NS.MODULES.length} Modules)`);
    for (const l of NS.LEVELS) this.levelCombo.append(l.id, l.name);
    this.levelCombo.set_active(0);
    accName(this.levelCombo, "Filter course level", null);
    this.levelCombo.connect("changed", () => this.populateModulesList());
    left.pack_start(this.levelCombo, false, false, 0);

    this.modList = new Gtk.ListBox();
    this.modList.connect("row-selected", (_lb, row) => {
      if (row && row._mod) this.selectModule(row._mod, 0);
    });
    const modScroll = new Gtk.ScrolledWindow();
    modScroll.add(this.modList);
    left.pack_start(modScroll, true, true, 0);
    hbox.pack_start(left, false, false, 0);

    const right = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 8 });
    this.courseRightStack = new Gtk.Stack();
    right.pack_start(this.courseRightStack, true, true, 0);

    // Lecture View
    const lecBox = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 8 });
    this.modTitleLbl = new Gtk.Label({ label: "", xalign: 0, wrap: true });
    this.modTitleLbl.get_style_context().add_class("title");
    lecBox.pack_start(this.modTitleLbl, false, false, 0);

    const lecNav = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL, spacing: 6 });
    this.lecPickerBtns = [0, 1, 2].map(i => this.mkBtn("Lecture " + (i + 1), () => this.selectModule(this.selectedModule, i), "Open lecture " + (i + 1)));
    for (const b of this.lecPickerBtns) lecNav.pack_start(b, false, false, 0);
    this.btnCompleteLec = this.mkBtn("Mark Lecture Complete", () => this.completeCurrentLecture(), "Mark this lecture finished and earn progress");
    this.btnStartModQuiz = this.mkBtn("Start Module Quiz", () => this.startModuleQuiz(), "Start the 6-question module quiz");
    lecNav.pack_start(this.btnCompleteLec, false, false, 0);
    lecNav.pack_start(this.btnStartModQuiz, false, false, 0);
    lecBox.pack_start(lecNav, false, false, 0);

    this.lecTextView = new Gtk.TextView({ editable: false, wrap_mode: Gtk.WrapMode.WORD });
    accName(this.lecTextView, "Lecture content", "Use arrow keys to read line by line with Linda");
    const lecScroll = new Gtk.ScrolledWindow();
    lecScroll.add(this.lecTextView);
    lecBox.pack_start(lecScroll, true, true, 0);
    this.courseRightStack.add_named(lecBox, "lecture");

    // Module Quiz View
    const qBox = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 10 });
    this.quizPromptLbl = new Gtk.Label({ label: "", xalign: 0, wrap: true });
    this.quizPromptLbl.get_style_context().add_class("title");
    qBox.pack_start(this.quizPromptLbl, false, false, 0);
    this.quizBtns = [0, 1, 2, 3].map(i => this.mkBtn("Choice " + (i + 1), () => this.answerModuleQuiz(i), "Press " + (i + 1)));
    for (const b of this.quizBtns) qBox.pack_start(b, false, false, 0);
    this.quizFeedbackLbl = new Gtk.Label({ label: "", xalign: 0, wrap: true });
    qBox.pack_start(this.quizFeedbackLbl, false, false, 0);
    const qFoot = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL, spacing: 8 });
    this.btnQuizNext = this.mkBtn("Next Question", () => this.nextModuleQuiz(), "Advance quiz");
    this.btnQuizBack = this.mkBtn("Back to Lecture", () => this.courseRightStack.set_visible_child_name("lecture"), "Return to lectures");
    qFoot.pack_start(this.btnQuizNext, false, false, 0);
    qFoot.pack_start(this.btnQuizBack, false, false, 0);
    qBox.pack_start(qFoot, false, false, 0);
    this.courseRightStack.add_named(qBox, "quiz");

    hbox.pack_start(right, true, true, 0);
    this.populateModulesList();
    return hbox;
  }

  populateModulesList() {
    for (const ch of this.modList.get_children()) this.modList.remove(ch);
    const lvl = this.levelCombo.get_active_id() || "all";
    for (const m of NS.MODULES) {
      if (lvl !== "all" && m.level !== lvl) continue;
      const done = m.lectures.filter(l => !!this.data.completedLectures[l.id]).length;
      const best = this.data.quizScores[m.id];
      const text = `${m.number}. ${m.title} (${m.platform}) — ${done}/${m.lectures.length} lectures` + (typeof best === "number" ? `, Quiz ${best}%` : "");
      const row = new Gtk.ListBoxRow();
      row._mod = m;
      const lbl = new Gtk.Label({ label: text, xalign: 0, wrap: true, margin: 6 });
      row.add(lbl);
      accName(row, text, m.summary);
      this.modList.add(row);
    }
    this.modList.show_all();
  }

  selectModule(mod, lecIdx) {
    this.selectedModule = mod;
    this.lectureIdx = Math.max(0, Math.min(mod.lectures.length - 1, lecIdx || 0));
    this.courseRightStack.set_visible_child_name("lecture");
    const lec = mod.lectures[this.lectureIdx];
    const done = !!this.data.completedLectures[lec.id];
    this.modTitleLbl.set_text(`Module ${mod.number}: ${mod.title} — ${lec.title}` + (done ? " [Completed]" : ""));

    mod.lectures.forEach((l, i) => {
      const ld = !!this.data.completedLectures[l.id];
      this.lecPickerBtns[i].set_label(`Lecture ${i + 1}${ld ? " (Done)" : ""}`);
    });
    this.btnCompleteLec.set_label(done ? "Lecture Done (Replay Sound)" : "Mark Lecture Complete");

    let text = `${lec.title} (${lec.duration})\nPlatform: ${mod.platform}\n\n${lec.body}\n\nKEY TAKEAWAYS:\n`;
    for (const tk of lec.takeaways) text += `• ${tk}\n`;
    if (lec.commands && lec.commands.length) {
      const hasMac = lec.commands.some(c => c.mac);
      text += hasMac ? `\nCOMMANDS (WINDOWS / LINUX / SONA OS / MAC):\n` : `\nCOMMANDS (WINDOWS / LINUX / SONA OS):\n`;
      for (const c of lec.commands) {
        text += `- ${c.label}\n  Windows: ${c.windows}\n  Linux:   ${c.linux}\n  Sona OS: ${c.sona}\n` + (c.mac ? `  Mac:     ${c.mac}\n` : "");
      }
    }
    this.lecTextView.get_buffer().set_text(text, -1);
    this.activeReadText = text;
  }

  completeCurrentLecture() {
    const lec = this.selectedModule.lectures[this.lectureIdx];
    this.data.completedLectures[lec.id] = true;
    this.save();
    this.refreshProgressHeader();
    this.populateModulesList();
    this.selectModule(this.selectedModule, this.lectureIdx);
    const p = NS.computeProgress(this.data);
    this.announce(
      `Congratulations! Lecture "${lec.title}" completed. Overall course progress is ${p.percent}%.`,
      p.percent === 100 ? "course_complete" : "task_complete"
    );
  }

  startModuleQuiz() {
    this.quizState = { mod: this.selectedModule, qs: this.selectedModule.quiz, idx: 0, right: 0, answered: false };
    this.courseRightStack.set_visible_child_name("quiz");
    this.renderModuleQuizQ();
  }

  renderModuleQuizQ() {
    const qs = this.quizState;
    if (qs.idx >= qs.qs.length) {
      const pct = Math.round((qs.right / qs.qs.length) * 100);
      const passed = pct >= 70;
      if (pct > (this.data.quizScores[qs.mod.id] || 0)) this.data.quizScores[qs.mod.id] = pct;
      this.save();
      this.refreshProgressHeader();
      this.populateModulesList();
      const p = NS.computeProgress(this.data);
      const snd = passed ? (p.passedModules === p.totalModules ? "course_complete" : "module_complete") : "wrong";
      this.quizPromptLbl.set_text(`Module ${qs.mod.number} Quiz Finished: ${qs.right}/${qs.qs.length} (${pct}%)`);
      this.quizFeedbackLbl.set_text(passed ? "Congratulations! You passed this module!" : "Score 70% or higher to pass. Review the lectures and try again!");
      for (const b of this.quizBtns) b.set_sensitive(false);
      this.btnQuizNext.set_sensitive(false);
      this.announce(`Module quiz score: ${pct} percent.`, snd);
      return;
    }
    const q = qs.qs[qs.idx];
    this.quizPromptLbl.set_text(`Question ${qs.idx + 1} of ${qs.qs.length}: ${q.q}`);
    this.quizFeedbackLbl.set_text("Press keys 1 through 4 or click an answer.");
    this.btnQuizNext.set_sensitive(false);
    q.choices.forEach((c, i) => {
      this.quizBtns[i].set_label(`${i + 1}. ${c}`);
      this.quizBtns[i].set_sensitive(true);
      accName(this.quizBtns[i], `${i + 1}, ${c}`, null);
    });
    this.activeReadText = q.q + ". " + q.choices.map((c, i) => (i + 1) + ", " + c).join(". ");
  }

  answerModuleQuiz(choiceIdx) {
    const qs = this.quizState;
    if (!qs || qs.answered || qs.idx >= qs.qs.length) return;
    qs.answered = true;
    const q = qs.qs[qs.idx];
    const ok = choiceIdx === q.answer;
    if (ok) qs.right++;
    for (const b of this.quizBtns) b.set_sensitive(false);
    this.btnQuizNext.set_sensitive(true);
    const msg = (ok ? "Correct! " : `Wrong. Correct answer is ${q.answer + 1}: ${q.choices[q.answer]}. `) + q.explain;
    this.quizFeedbackLbl.set_text(msg);
    this.announce(msg, ok ? "correct" : "wrong");
  }

  nextModuleQuiz() {
    if (!this.quizState) return;
    this.quizState.idx++;
    this.quizState.answered = false;
    this.renderModuleQuizQ();
  }

  // ---- Tab 2: Translator ----
  buildTranslatorTab() {
    const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 8, margin: 10 });
    this.trSearch = new Gtk.SearchEntry({ placeholder_text: "Search Windows, Linux, or Sona commands..." });
    accName(this.trSearch, "Search Windows to Linux and Sona translator", null);
    this.trSearch.connect("search-changed", () => this.populateTranslator());
    box.pack_start(this.trSearch, false, false, 0);

    const hbox = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL, spacing: 10 });
    this.trList = new Gtk.ListBox();
    this.trList.set_size_request(360, -1);
    const scroll = new Gtk.ScrolledWindow();
    scroll.add(this.trList);
    hbox.pack_start(scroll, false, false, 0);

    const detailBox = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 8 });
    this.trDetailLbl = new Gtk.Label({ label: "Select any task to compare Windows, Linux, and Sona OS.", xalign: 0, wrap: true });
    this.trBtnPractice = this.mkBtn("Mark Practiced", () => {
      if (!this.curTr) return;
      this.data.practicedTranslator[this.curTr.id] = true;
      this.save();
      this.announce(`Marked ${this.curTr.task} practiced!`, "task_complete");
    }, "Mark this translator item practiced");
    detailBox.pack_start(this.trDetailLbl, true, true, 0);
    detailBox.pack_start(this.trBtnPractice, false, false, 0);
    hbox.pack_start(detailBox, true, true, 0);

    this.trList.connect("row-selected", (_lb, row) => {
      if (!row || !row._item) return;
      const it = row._item;
      this.curTr = it;
      const txt = `${it.task} (${it.category})\n\nWindows: ${it.windows}\nLinux:   ${it.linux}\nSona OS: ${it.sona}\n\nTip: ${it.tip}`;
      this.trDetailLbl.set_text(txt);
      this.activeReadText = txt;
    });

    box.pack_start(hbox, true, true, 0);
    this.populateTranslator();
    return box;
  }

  populateTranslator() {
    for (const ch of this.trList.get_children()) this.trList.remove(ch);
    const q = (this.trSearch.get_text() || "").trim().toLowerCase();
    for (const it of NS.TRANSLATOR_ITEMS) {
      if (q && (it.task + " " + it.windows + " " + it.linux + " " + it.sona).toLowerCase().indexOf(q) === -1) continue;
      const row = new Gtk.ListBoxRow();
      row._item = it;
      const labelText = `${it.category}: ${it.task}`;
      row.add(new Gtk.Label({ label: labelText, xalign: 0, wrap: true, margin: 6 }));
      accName(row, labelText, `Windows ${it.windows}, Sona ${it.sona}`);
      this.trList.add(row);
    }
    this.trList.show_all();
  }

  // ---- Tab 3: Command Lab ----
  buildLabTab() {
    const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 8, margin: 10 });
    const nav = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL, spacing: 8 });
    this.labTitleLbl = new Gtk.Label({ label: "", xalign: 0, wrap: true });
    this.labTitleLbl.get_style_context().add_class("title");
    nav.pack_start(this.labTitleLbl, true, true, 0);
    nav.pack_start(this.mkBtn("Prev Task", () => { this.labIdx = (this.labIdx - 1 + NS.LAB_TASKS.length) % NS.LAB_TASKS.length; this.refreshLab(); }, null), false, false, 0);
    nav.pack_start(this.mkBtn("Next Task", () => { this.labIdx = (this.labIdx + 1) % NS.LAB_TASKS.length; this.refreshLab(); }, null), false, false, 0);
    box.pack_start(nav, false, false, 0);

    this.labScenarioLbl = new Gtk.Label({ label: "", xalign: 0, wrap: true });
    box.pack_start(this.labScenarioLbl, false, false, 0);

    const entryRow = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL, spacing: 8 });
    this.labEntry = new Gtk.Entry({ placeholder_text: "Type the exact command and press Check Command..." });
    accName(this.labEntry, "Command Lab input", null);
    this.labEntry.connect("activate", () => this.submitLabText());
    entryRow.pack_start(this.labEntry, true, true, 0);
    entryRow.pack_start(this.mkBtn("Check Command", () => this.submitLabText(), null), false, false, 0);
    entryRow.pack_start(this.mkBtn("Hint", () => this.announce("Hint: " + NS.LAB_TASKS[this.labIdx].hint, "nav"), null), false, false, 0);
    box.pack_start(entryRow, false, false, 0);

    box.pack_start(new Gtk.Label({ label: "Or pick a command choice:", xalign: 0 }), false, false, 0);
    this.labChoiceBtns = [0, 1, 2, 3].map(i => this.mkBtn("Option " + (i + 1), () => this.pickLabChoice(i), null));
    for (const b of this.labChoiceBtns) box.pack_start(b, false, false, 0);

    this.labFeedbackLbl = new Gtk.Label({ label: "", xalign: 0, wrap: true });
    box.pack_start(this.labFeedbackLbl, false, false, 0);
    return box;
  }

  refreshLab() {
    const t = NS.LAB_TASKS[this.labIdx];
    const done = !!this.data.completedLabs[t.id];
    this.labTitleLbl.set_text(`Command Lab ${this.labIdx + 1}/${NS.LAB_TASKS.length}: ${t.title} (${t.os}, ${t.level})` + (done ? " [Completed]" : ""));
    this.labScenarioLbl.set_text(t.scenario);
    this.labEntry.set_text("");
    t.choices.forEach((c, i) => {
      this.labChoiceBtns[i].set_label(`${i + 1}. ${c}`);
      accName(this.labChoiceBtns[i], `${i + 1}, ${c}`, null);
    });
    this.labFeedbackLbl.set_text(done ? "Completed: " + t.explain : "Type the command or choose one of the 4 options.");
    this.activeReadText = `${t.title}. ${t.scenario}`;
  }

  finishLab(ok) {
    const t = NS.LAB_TASKS[this.labIdx];
    if (ok) {
      this.data.completedLabs[t.id] = true;
      this.save();
      this.refreshProgressHeader();
      this.refreshLab();
      const p = NS.computeProgress(this.data);
      this.announce("Correct! " + t.explain, p.percent === 100 ? "course_complete" : "task_complete");
    } else {
      this.labFeedbackLbl.set_text("Not quite. Try the hint or pick the matching choice.");
      this.announce("Not quite. Try again or use Hint.", "wrong");
    }
  }

  submitLabText() { this.finishLab(NS.checkLabCommand(NS.LAB_TASKS[this.labIdx], this.labEntry.get_text())); }
  pickLabChoice(i) { this.finishLab(i === NS.LAB_TASKS[this.labIdx].answer); }

  // ---- Tab 4: Flashcards ----
  buildFlashcardsTab() {
    const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 10, margin: 14 });
    this.deckCombo = new Gtk.ComboBoxText();
    const decks = ["All"];
    for (const c of NS.FLASHCARDS) if (decks.indexOf(c.deck) === -1) decks.push(c.deck);
    for (const d of decks) this.deckCombo.append(d, d === "All" ? `All Decks (${NS.FLASHCARDS.length} cards)` : d);
    this.deckCombo.set_active(0);
    accName(this.deckCombo, "Flashcard deck", null);
    this.deckCombo.connect("changed", () => {
      this.cardDeck = this.deckCombo.get_active_id() || "All";
      this.cardIdx = 0;
      this.cardFlipped = false;
      this.refreshFlashcard();
    });
    box.pack_start(this.deckCombo, false, false, 0);

    this.cardMetaLbl = new Gtk.Label({ label: "", xalign: 0 });
    this.cardFaceLbl = new Gtk.Label({ label: "", xalign: 0.5, wrap: true });
    this.cardFaceLbl.get_style_context().add_class("title");
    box.pack_start(this.cardMetaLbl, false, false, 0);
    box.pack_start(this.cardFaceLbl, true, true, 0);

    const row = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL, spacing: 8 });
    row.pack_start(this.mkBtn("Flip Card", () => { this.cardFlipped = !this.cardFlipped; this.audio.play("nav"); this.refreshFlashcard(); }, null), false, false, 0);
    row.pack_start(this.mkBtn("Previous Card", () => { const cards = this.deckCards(); this.cardIdx = (this.cardIdx - 1 + cards.length) % cards.length; this.cardFlipped = false; this.refreshFlashcard(); }, null), false, false, 0);
    row.pack_start(this.mkBtn("Got It / Next", () => this.nextFlashcard(), null), false, false, 0);
    box.pack_start(row, false, false, 0);

    // Matching Challenge
    const mc = this.mkSection(box, "Matching Challenge");
    mc.pack_start(new Gtk.Label({ xalign: 0, wrap: true, label: "Study for each course's quizzes by matching its quiz questions to their answers. A first-try match earns 10 points plus a streak bonus, a second try earns 5, and after two misses you hear the right answer. No mistakes earns three stars." }), false, false, 0);
    const mRow = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL, spacing: 8 });
    const mLbl = new Gtk.Label({ label: "C_ourse:", use_underline: true, xalign: 0 });
    this.matchCourseCombo = new Gtk.ComboBoxText({ hexpand: true });
    mLbl.set_mnemonic_widget(this.matchCourseCombo);
    accName(this.matchCourseCombo, "Course to match", null);
    const zLbl = new Gtk.Label({ label: "Le_vel:", use_underline: true, xalign: 0 });
    this.matchSizeCombo = new Gtk.ComboBoxText();
    zLbl.set_mnemonic_widget(this.matchSizeCombo);
    accName(this.matchSizeCombo, "Matching level", "Easy 4 pairs, Medium 6, Hard 8");
    for (const z of NS.MATCH_SIZES) this.matchSizeCombo.append(z.id, z.name);
    this.matchSizeCombo.set_active_id("medium");
    mRow.pack_start(mLbl, false, false, 0);
    mRow.pack_start(this.matchCourseCombo, true, true, 0);
    mRow.pack_start(zLbl, false, false, 0);
    mRow.pack_start(this.matchSizeCombo, false, false, 0);
    mc.pack_start(mRow, false, false, 0);
    const msRow = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL, spacing: 8 });
    this.btnMatchStart = this.mkBtn("Start Matching", () => this.startMatch(), "Start a round for the chosen course and level");
    this.btnMatchStop = this.mkBtn("Stop Round", () => this.stopMatch(), null);
    msRow.pack_start(this.btnMatchStart, false, false, 0);
    msRow.pack_start(this.btnMatchStop, false, false, 0);
    mc.pack_start(msRow, false, false, 0);
    this.matchPromptLbl = new Gtk.Label({ label: "", xalign: 0, wrap: true, selectable: true });
    accName(this.matchPromptLbl, "Matching question", null);
    mc.pack_start(this.matchPromptLbl, false, false, 0);
    this.matchAnswerBox = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 6 });
    mc.pack_start(this.matchAnswerBox, false, false, 0);
    this.matchResultLbl = new Gtk.Label({ label: "", xalign: 0, wrap: true, selectable: true });
    mc.pack_start(this.matchResultLbl, false, false, 0);
    this.fillMatchCourses();
    this.btnMatchStop.set_sensitive(false);

    const scroll = new Gtk.ScrolledWindow({ hscrollbar_policy: Gtk.PolicyType.NEVER });
    scroll.add(box);
    return scroll;
  }

  fillMatchCourses() {
    const keep = this.matchCourseCombo.get_active_id() || NS.LEVELS[0].id;
    const best = this.data.matchBest || {};
    this.matchCourseCombo.remove_all();
    for (const l of NS.LEVELS) {
      const b = best[l.id];
      this.matchCourseCombo.append(l.id, l.name + (b ? ` — best ${b.score} points, ${b.stars} ${b.stars === 1 ? "star" : "stars"}` : ""));
    }
    this.matchCourseCombo.set_active_id(keep);
  }

  matchSay(text, sound) {
    this.statusLbl.set_text(text);
    this.activeReadText = text;
    if (sound) this.audio.play(sound);
    this.say(text, true);
  }

  startMatch(rnd) {
    const course = this.matchCourseCombo.get_active_id() || NS.LEVELS[0].id;
    this.match = NS.makeMatchRound(course, this.matchSizeCombo.get_active_id() || "medium", rnd);
    this.matchResultLbl.set_text("");
    this.btnMatchStart.set_sensitive(false);
    this.btnMatchStop.set_sensitive(true);
    this.matchCourseCombo.set_sensitive(false);
    this.matchSizeCombo.set_sensitive(false);
    this.showMatch("Matching Challenge. ");
  }

  showMatch(before) {
    for (const ch of this.matchAnswerBox.get_children()) this.matchAnswerBox.remove(ch);
    const m = this.match;
    const text = NS.matchPromptText(m);
    this.matchPromptLbl.set_text(text);
    m.answers.forEach((a, i) => {
      const b = this.mkBtn(`${i + 1}. ${a}`, () => this.chooseMatch(a), "Match this answer to the question");
      b.get_child().set_line_wrap(true);
      b.get_child().set_xalign(0);
      this.matchAnswerBox.pack_start(b, false, false, 0);
    });
    this.matchAnswerBox.show_all();
    this.matchSay((before || "") + text, null);
    const first = this.matchAnswerBox.get_children()[0];
    if (first) first.grab_focus();
  }

  chooseMatch(answer) {
    if (!this.match) return;
    const res = NS.pickMatch(this.match, answer);
    if (!res) return;
    this.matchResultLbl.set_text(res.message);
    if (!res.done) {
      this.audio.play(res.correct ? "correct" : "wrong");
      if (res.moved) this.showMatch(res.message + " ");
      else this.matchSay(res.message + " " + NS.matchPromptText(this.match), null);
      return;
    }
    const m = this.match;
    const stars = NS.matchStars(m);
    const best = this.data.matchBest || (this.data.matchBest = {});
    const old = best[m.levelId];
    best[m.levelId] = NS.betterQuiz(old, { score: m.score, stars });
    const newBest = !old || best[m.levelId].score !== old.score || best[m.levelId].stars !== old.stars;
    this.save();
    const summary = NS.matchSummary(m) + (newBest ? " That is your best for this course." : "");
    this.endMatch();
    this.matchPromptLbl.set_text(summary);
    this.matchResultLbl.set_text(res.message + " " + summary);
    this.matchSay(res.message + " " + summary, stars === 3 ? "course_complete" : "module_complete");
    this.btnMatchStart.grab_focus();
  }

  endMatch() {
    this.match = null;
    for (const ch of this.matchAnswerBox.get_children()) this.matchAnswerBox.remove(ch);
    this.btnMatchStart.set_sensitive(true);
    this.btnMatchStop.set_sensitive(false);
    this.matchCourseCombo.set_sensitive(true);
    this.matchSizeCombo.set_sensitive(true);
    this.fillMatchCourses();
  }

  stopMatch() {
    if (!this.match) return;
    this.endMatch();
    this.matchPromptLbl.set_text("");
    this.matchSay("Round stopped. Press Start Matching to try again.", "nav");
    this.btnMatchStart.grab_focus();
  }

  // ---- Tab 10: Study Guide ----
  buildStudyGuideTab() {
    const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 8, margin: 12 });
    const title = new Gtk.Label({ label: "Study Guides", xalign: 0 });
    title.get_style_context().add_class("title");
    box.pack_start(title, false, false, 0);
    box.pack_start(new Gtk.Label({ xalign: 0, wrap: true, label: "A study guide for every course: each module's summary, key points, commands to know, and every quiz question with its answer and why. Read it with the arrow keys, hear it aloud, then practice with the Matching Challenge." }), false, false, 0);
    const row = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL, spacing: 8 });
    const lbl = new Gtk.Label({ label: "_Course:", use_underline: true, xalign: 0 });
    this.studyCombo = new Gtk.ComboBoxText({ hexpand: true });
    lbl.set_mnemonic_widget(this.studyCombo);
    accName(this.studyCombo, "Course study guide", null);
    for (const l of NS.LEVELS) this.studyCombo.append(l.id, l.name);
    this.studyCombo.connect("changed", () => this.showStudyGuide());
    row.pack_start(lbl, false, false, 0);
    row.pack_start(this.studyCombo, true, true, 0);
    box.pack_start(row, false, false, 0);
    const bRow = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL, spacing: 8 });
    bRow.pack_start(this.mkBtn("Read Study Guide Aloud", () => this.say(this.studyText, true), "Alt+R also reads it; Escape stops speech"), false, false, 0);
    bRow.pack_start(this.mkBtn("Practice Matching for This Course", () => this.practiceStudyCourse(), "Go to the Matching Challenge on the Flashcards page with this course chosen"), false, false, 0);
    box.pack_start(bRow, false, false, 0);
    this.studyView = new Gtk.TextView({ editable: false, wrap_mode: Gtk.WrapMode.WORD, cursor_visible: true });
    accName(this.studyView, "Study guide", "Use the arrow keys to read line by line");
    const sc = new Gtk.ScrolledWindow();
    sc.add(this.studyView);
    box.pack_start(sc, true, true, 0);
    this.studyCombo.set_active(0);
    return box;
  }

  showStudyGuide() {
    const id = this.studyCombo.get_active_id();
    if (!id) return;
    this.studyText = NS.studyGuideText(id);
    this.studyView.get_buffer().set_text(this.studyText, -1);
    this.activeReadText = this.studyText;
  }

  practiceStudyCourse() {
    const id = this.studyCombo.get_active_id();
    this.matchCourseCombo.set_active_id(id);
    this.notebook.set_current_page(FLASHCARDS_PAGE);
    this.btnMatchStart.grab_focus();
    this.matchSay("Matching Challenge for " + NS.LEVELS.find(l => l.id === id).name + ". Choose a level and press Start Matching.", "nav");
  }

  deckCards() {
    return NS.FLASHCARDS.filter(c => this.cardDeck === "All" || c.deck === this.cardDeck);
  }

  refreshFlashcard() {
    const cards = this.deckCards();
    const c = cards[this.cardIdx % cards.length];
    this.cardMetaLbl.set_text(`Card ${this.cardIdx + 1} of ${cards.length} — Deck: ${c.deck} (${this.cardFlipped ? "Back / Answer" : "Front / Prompt"})`);
    const face = this.cardFlipped ? c.back : c.front;
    this.cardFaceLbl.set_text(face);
    this.activeReadText = face;
  }

  nextFlashcard() {
    const cards = this.deckCards();
    if (this.cardIdx + 1 >= cards.length) {
      if (this.cardDeck === "All") {
        for (const c of NS.FLASHCARDS) this.data.completedDecks[c.deck] = true;
      } else {
        this.data.completedDecks[this.cardDeck] = true;
      }
      this.cardIdx = 0;
      this.cardFlipped = false;
      this.save();
      this.refreshProgressHeader();
      this.refreshFlashcard();
      this.announce(`Congratulations! Completed the ${this.cardDeck} flashcard deck!`, "task_complete");
    } else {
      this.cardIdx++;
      this.cardFlipped = false;
      this.audio.play("correct");
      this.refreshFlashcard();
    }
  }

  // ---- Tab 5: IT Exam ----
  buildExamTab() {
    const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 10, margin: 12 });
    const top = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL, spacing: 8 });
    top.pack_start(this.mkBtn("Full 30-Question IT Pro Exam", () => this.startITExam("Full 30-Question IT Exam", NS.IT_QUESTIONS.slice()), null), false, false, 0);
    top.pack_start(this.mkBtn("Quick 10-Question IT Drill", () => this.startITExam("Quick 10-Question IT Drill", NS.IT_QUESTIONS.slice(0, 10)), null), false, false, 0);
    box.pack_start(top, false, false, 0);

    this.examPromptLbl = new Gtk.Label({ label: "Choose Full 30-Question IT Pro Exam or Quick 10-Question IT Drill above.", xalign: 0, wrap: true });
    this.examPromptLbl.get_style_context().add_class("title");
    box.pack_start(this.examPromptLbl, false, false, 0);

    this.examBtns = [0, 1, 2, 3].map(i => this.mkBtn("Choice " + (i + 1), () => this.answerITExam(i), "Press " + (i + 1)));
    for (const b of this.examBtns) { b.set_sensitive(false); box.pack_start(b, false, false, 0); }

    this.examFeedbackLbl = new Gtk.Label({ label: "", xalign: 0, wrap: true });
    box.pack_start(this.examFeedbackLbl, false, false, 0);
    this.btnExamNext = this.mkBtn("Next IT Question", () => this.nextITExam(), null);
    this.btnExamNext.set_sensitive(false);
    box.pack_start(this.btnExamNext, false, false, 0);
    return box;
  }

  startITExam(label, qs) {
    this.examState = { label, qs, idx: 0, right: 0, answered: false };
    this.renderITExamQ();
  }

  renderITExamQ() {
    const es = this.examState;
    if (es.idx >= es.qs.length) {
      const pct = Math.round((es.right / es.qs.length) * 100);
      if (pct > (this.data.itBestScore || 0)) this.data.itBestScore = pct;
      this.save();
      this.refreshProgressHeader();
      const passed = pct >= 75;
      this.examPromptLbl.set_text(`${es.label} Finished: ${es.right}/${es.qs.length} (${pct}%)`);
      this.examFeedbackLbl.set_text(passed ? "Congratulations! Strong IT score!" : "Keep studying the modules and Command Lab, then try again.");
      for (const b of this.examBtns) b.set_sensitive(false);
      this.btnExamNext.set_sensitive(false);
      this.announce(`IT Exam score: ${pct} percent.`, passed ? "course_complete" : "wrong");
      return;
    }
    const q = es.qs[es.idx];
    this.examPromptLbl.set_text(`[${q.topic} • ${q.difficulty}] Question ${es.idx + 1}/${es.qs.length}: ${q.q}`);
    this.examFeedbackLbl.set_text("Press 1 to 4 or click an answer.");
    this.btnExamNext.set_sensitive(false);
    q.choices.forEach((c, i) => {
      this.examBtns[i].set_label(`${i + 1}. ${c}`);
      this.examBtns[i].set_sensitive(true);
      accName(this.examBtns[i], `${i + 1}, ${c}`, null);
    });
    this.activeReadText = q.q + ". " + q.choices.map((c, i) => (i + 1) + ", " + c).join(". ");
  }

  answerITExam(choiceIdx) {
    const es = this.examState;
    if (!es || es.answered || es.idx >= es.qs.length) return;
    es.answered = true;
    const q = es.qs[es.idx];
    const ok = choiceIdx === q.answer;
    if (ok) es.right++;
    for (const b of this.examBtns) b.set_sensitive(false);
    this.btnExamNext.set_sensitive(true);
    const msg = (ok ? "Correct! " : `Wrong. Correct answer is ${q.answer + 1}: ${q.choices[q.answer]}. `) + q.explain;
    this.examFeedbackLbl.set_text(msg);
    this.announce(msg, ok ? "correct" : "wrong");
  }

  nextITExam() {
    if (!this.examState) return;
    this.examState.idx++;
    this.examState.answered = false;
    this.renderITExamQ();
  }

  // ---- Tab 6: Progress ----
  buildProgressTab() {
    const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 10, margin: 14 });
    this.progSummaryLbl = new Gtk.Label({ label: "", xalign: 0, wrap: true });
    this.progSummaryLbl.get_style_context().add_class("title");
    box.pack_start(this.progSummaryLbl, false, false, 0);
    this.progDetailLbl = new Gtk.Label({ label: "", xalign: 0, wrap: true });
    box.pack_start(this.progDetailLbl, false, false, 0);
    box.pack_start(this.mkBtn("Play Congratulatory Fanfare", () => this.announce("Playing course victory fanfare!", "course_complete"), null), false, false, 0);

    // Achievements
    const ach = this.mkSection(box, "Achievements");
    this.achSummaryLbl = new Gtk.Label({ label: "", xalign: 0, wrap: true });
    ach.pack_start(this.achSummaryLbl, false, false, 0);
    this.achList = new Gtk.ListBox();
    this.achList.set_selection_mode(Gtk.SelectionMode.NONE);
    accName(this.achList, "Achievements", "Earned achievements come first. Use the arrow keys to read each one.");
    ach.pack_start(this.achList, false, false, 0);

    const scroll = new Gtk.ScrolledWindow({ hscrollbar_policy: Gtk.PolicyType.NEVER });
    scroll.add(box);
    return scroll;
  }

  refreshProgressTab() {
    const p = NS.computeProgress(this.data);
    this.progSummaryLbl.set_text(`Overall Completion: ${p.percent}% (${p.certificateUnlocked ? "Certificate Unlocked!" : "In Progress"})`);
    this.progDetailLbl.set_text(
      `Lectures completed: ${p.completedLectures} of ${p.totalLectures}\n` +
      `Module quizzes passed (70%+): ${p.passedModules} of ${p.totalModules}\n` +
      `Command Lab tasks completed: ${p.completedLabs} of ${p.totalLabs}\n` +
      `Flashcard decks completed: ${p.completedDecks} of ${p.totalDecks}\n` +
      `Best IT Practice Exam score: ${p.itBestScore}%`
    );
    if (!this.achList) return;
    const all = NS.computeAchievements(this.data);
    this.achSummaryLbl.set_text(NS.achievementSummary(this.data));
    for (const ch of this.achList.get_children()) this.achList.remove(ch);
    for (const a of all.filter(x => x.earned).concat(all.filter(x => !x.earned))) {
      const text = NS.achievementLine(a);
      const row = new Gtk.ListBoxRow();
      row.add(new Gtk.Label({ label: (a.earned ? "★ " : "") + text, xalign: 0, wrap: true, margin: 4 }));
      accName(row, text, a.group);
      this.achList.add(row);
    }
    this.achList.show_all();
  }

  // ---- Tab 7: Settings ----
  buildSettingsTab() {
    const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 10, margin: 14 });
    const chkSounds = new Gtk.CheckButton({ label: "Enable Congratulatory & Quiz Sounds", active: !!this.settings.sounds });
    chkSounds.connect("toggled", () => { this.settings.sounds = chkSounds.get_active(); this.save(); });
    box.pack_start(chkSounds, false, false, 0);

    const chkSpeech = new Gtk.CheckButton({ label: "Enable Built-In Read Aloud Speech", active: !!this.settings.speech });
    chkSpeech.connect("toggled", () => { this.settings.speech = chkSpeech.get_active(); this.save(); });
    box.pack_start(chkSpeech, false, false, 0);

    const chkMenus = new Gtk.CheckButton({ label: "Speak Focused Controls Automatically (off automatically when Linda runs)", active: !!this.settings.speakMenus });
    chkMenus.connect("toggled", () => { this.settings.speakMenus = chkMenus.get_active(); this.save(); });
    box.pack_start(chkMenus, false, false, 0);

    box.pack_start(this.mkBtn("Test Congratulatory Sound", () => this.announce("Congratulations!", "module_complete"), null), false, false, 0);

    // Sign In and Save Progress settings
    const sv = this.mkSection(box, "Sign In and Save Progress");
    this.setAcctLbl = new Gtk.Label({ label: "", xalign: 0, wrap: true, selectable: true });
    sv.pack_start(this.setAcctLbl, false, false, 0);
    const mkChk = (label, key, desc, after) => {
      const c = new Gtk.CheckButton({ label, active: !!this.settings[key] });
      accName(c, label, desc);
      c.connect("toggled", () => {
        this.settings[key] = c.get_active();
        this.save();
        this.announce(label + (c.get_active() ? ": on." : ": off."), "nav");
        if (after) after();
      });
      sv.pack_start(c, false, false, 0);
      return c;
    };
    this.chkAskAtStart = mkChk("Ask who is learning each time the app opens", "askAtStart",
      "Good for a shared computer. The app opens on Sign In and Save with nobody signed in.");
    this.chkRemindGuest = mkChk("Remind me to sign in when I learn as a guest", "remindGuest",
      "The first time a guest finishes something, the app says that it is not saved yet.", () => { this.guestReminded = false; });
    this.chkSayWhenSaved = mkChk("Say \"Progress saved\" after each automatic save", "sayWhenSaved",
      "Progress always saves by itself after every lecture, quiz, lab and flashcard deck. This only tells you when it happens.");
    const svRow = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL, spacing: 8 });
    svRow.pack_start(this.mkBtn("Open Sign In and Save", () => this.notebook.set_current_page(ACCOUNT_PAGE), "Sign in, make a learner, change your password, or save a backup"), false, false, 0);
    svRow.pack_start(this.mkBtn("Save Progress Now", () => this.saveNow(), "Save the signed-in learner's progress right away"), false, false, 0);
    sv.pack_start(svRow, false, false, 0);

    const scroll = new Gtk.ScrolledWindow({ hscrollbar_policy: Gtk.PolicyType.NEVER });
    scroll.add(box);
    return scroll;
  }

  // ---- Tab 8: Sign In and Save ----
  mkEntry(box, text, secret, desc) {
    const row = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL, spacing: 8 });
    const lbl = new Gtk.Label({ label: text, xalign: 0, use_underline: true });
    const e = new Gtk.Entry({ visibility: !secret, hexpand: true, activates_default: false });
    if (secret) e.set_input_purpose(Gtk.InputPurpose.PASSWORD);
    lbl.set_mnemonic_widget(e);
    accName(e, text.replace(/_/g, "").replace(/:$/, ""), desc);
    row.pack_start(lbl, false, false, 0);
    row.pack_start(e, true, true, 0);
    box.pack_start(row, false, false, 0);
    return e;
  }

  mkSection(outer, title) {
    const frame = new Gtk.Frame({ label: title });
    const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 8, margin: 10 });
    frame.add(box);
    outer.pack_start(frame, false, false, 0);
    return box;
  }

  buildAccountTab() {
    const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 12, margin: 14 });
    this.acctTitle = new Gtk.Label({ label: "", xalign: 0, wrap: true });
    this.acctTitle.get_style_context().add_class("title");
    box.pack_start(this.acctTitle, false, false, 0);
    this.acctInfo = new Gtk.Label({ label: "", xalign: 0, wrap: true, selectable: true });
    box.pack_start(this.acctInfo, false, false, 0);

    // Sign in
    const sin = this.mkSection(box, "Sign In");
    const pickRow = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL, spacing: 8 });
    const pickLbl = new Gtk.Label({ label: "_Learner:", xalign: 0, use_underline: true });
    this.acctPicker = new Gtk.ComboBoxText({ hexpand: true });
    pickLbl.set_mnemonic_widget(this.acctPicker);
    accName(this.acctPicker, "Learner", "Choose your name");
    this.acctPicker.connect("changed", () => {
      const n = this.acctPicker.get_active_text();
      this.acctPass.set_sensitive(!!n && NS.needsPassword(this.data, n));
    });
    pickRow.pack_start(pickLbl, false, false, 0);
    pickRow.pack_start(this.acctPicker, true, true, 0);
    sin.pack_start(pickRow, false, false, 0);
    this.acctPass = this.mkEntry(sin, "_Password:", true, "Only needed if this learner has a password");
    this.acctPass.connect("activate", () => this.signIn());
    sin.pack_start(this.mkBtn("Sign In", () => this.signIn(), "Sign in as the chosen learner and load their saved progress"), false, false, 0);

    // New learner
    const nw = this.mkSection(box, "New Learner");
    this.acctNewName = this.mkEntry(nw, "_Name:", false, "The name of the new learner");
    this.acctNewPass = this.mkEntry(nw, "Pass_word (you can leave it empty):", true, null);
    this.acctNewPass2 = this.mkEntry(nw, "Type the password _again:", true, null);
    this.acctNewPass2.connect("activate", () => this.createLearner());
    nw.pack_start(this.mkBtn("Create Learner and Sign In", () => this.createLearner(), "Make a new learner. A guest keeps the progress they already have."), false, false, 0);

    // Save and backups
    const sv = this.mkSection(box, "Save Progress");
    const svRow = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL, spacing: 8 });
    this.acctSaveBtn = this.mkBtn("Save Progress Now (Ctrl+S)", () => this.saveNow(), "Progress also saves by itself after every lecture, quiz, lab and flashcard deck");
    this.acctBackupBtn = this.mkBtn("Save a Backup File", () => this.saveBackup(), "Save this learner's progress to a file, to keep it safe or move it to another computer or phone");
    this.acctRestoreBtn = this.mkBtn("Load a Backup File", () => this.loadBackup(), "Add progress from a backup file. Nothing you already finished is lost.");
    for (const b of [this.acctSaveBtn, this.acctBackupBtn, this.acctRestoreBtn]) svRow.pack_start(b, false, false, 0);
    sv.pack_start(svRow, false, false, 0);

    // Password and sign out
    const pw = this.mkSection(box, "My Password and Sign Out");
    this.acctOld = this.mkEntry(pw, "_Old password:", true, "Leave empty if you have no password yet");
    this.acctNew = this.mkEntry(pw, "N_ew password (empty for none):", true, null);
    this.acctNew2 = this.mkEntry(pw, "Type the new password a_gain:", true, null);
    const pwRow = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL, spacing: 8 });
    this.acctChangeBtn = this.mkBtn("Change My Password", () => this.changePassword(), null);
    this.acctOutBtn = this.mkBtn("Sign Out", () => this.signOut(), "Save and sign out. The next person can then sign in.");
    pwRow.pack_start(this.acctChangeBtn, false, false, 0);
    pwRow.pack_start(this.acctOutBtn, false, false, 0);
    pw.pack_start(pwRow, false, false, 0);

    const scroll = new Gtk.ScrolledWindow({ hscrollbar_policy: Gtk.PolicyType.NEVER });
    scroll.add(box);
    return scroll;
  }

  refreshAccountTab() {
    const d = this.data;
    const names = NS.learnerNames(d);
    const p = NS.computeProgress(d);
    if (d.current) {
      this.acctTitle.set_text("Signed in as " + d.current);
      this.acctInfo.set_text("Your progress is saved by itself after every lecture, quiz, lab and flashcard deck. " +
        "You are " + p.percent + " percent through the course. Last saved: " + NS.spokenTime(d.lastSaved) + ". " +
        (NS.needsPassword(d, d.current) ? "You have a password." : "You have no password, so anyone on this computer can sign in as you."));
    } else {
      this.acctTitle.set_text("You are not signed in");
      this.acctInfo.set_text("You are learning as a guest, so your progress is not saved yet. You are " + p.percent + " percent through the course. " +
        (names.length ? "Sign in, or make a new learner to keep what you have done so far." : "Make a new learner to keep what you have done so far."));
    }
    this.acctPicker.remove_all();
    for (const n of names) this.acctPicker.append_text(n);
    const idx = d.current ? names.indexOf(d.current) : (names.length === 1 ? 0 : -1);
    this.acctPicker.set_active(idx);
    this.acctPass.set_sensitive(idx >= 0 && NS.needsPassword(d, names[idx]));
    this.acctPicker.set_sensitive(names.length > 0);
    for (const w of [this.acctSaveBtn, this.acctBackupBtn, this.acctRestoreBtn, this.acctOld, this.acctNew, this.acctNew2, this.acctChangeBtn, this.acctOutBtn]) {
      w.set_sensitive(!!d.current);
    }
    this.acctOld.set_sensitive(!!d.current && NS.needsPassword(d, d.current));
    this.headerTitle.set_text(NAME + " — Windows, Linux (Sona OS) & IT" + (d.current ? " — " + d.current : " — Guest"));
    if (this.setAcctLbl) {
      this.setAcctLbl.set_text(d.current
        ? "Signed in as " + d.current + ". Progress saves by itself. Last saved: " + NS.spokenTime(d.lastSaved) + "."
        : "You are learning as a guest, so your progress is not saved yet.");
    }
  }

  // Adds a short note after the message the current action shows (and speaks it after, if speaking is on).
  noticeLater(msg) {
    GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
      if (this.closing) return GLib.SOURCE_REMOVE;
      const old = this.statusLbl.get_text();
      this.statusLbl.set_text(old && old.indexOf(msg) === -1 ? old + " " + msg : msg);
      if (this.settings.speech && this.settings.speakMenus) this.speaker.say(msg, false, this.settings.rate);
      return GLib.SOURCE_REMOVE;
    });
  }

  // Says a newly unlocked achievement after the action's own message and sound.
  celebrateLater(msg) {
    GLib.timeout_add(GLib.PRIORITY_DEFAULT, 700, () => {
      if (this.closing) return GLib.SOURCE_REMOVE;
      const old = this.statusLbl.get_text();
      this.statusLbl.set_text(old && old.indexOf(msg) === -1 ? old + " " + msg : msg);
      this.audio.play("module_complete");
      this.say(msg, false);
      if (this.achList) this.refreshProgressTab();
      this.refreshTypingAchievements();
      return GLib.SOURCE_REMOVE;
    });
  }

  // Show another learner's progress (or a fresh guest) everywhere in the window.
  useLearner(name) {
    const d = this.data;
    this.save();
    this.switching = true;
    d.current = name;
    NS.applyProgress(d, name ? d.learners[name].progress : NS.newProgress(""), name || "");
    d.lastSaved = name ? d.learners[name].savedAt || "" : "";
    this.quizState = null;
    this.examState = null;
    this.examPromptLbl.set_text("Choose Full 30-Question IT Pro Exam or Quick 10-Question IT Drill above.");
    this.examFeedbackLbl.set_text("");
    for (const btn of this.examBtns) btn.set_sensitive(false);
    this.btnExamNext.set_sensitive(false);
    this.save();
    this.switching = false;
    this.guestReminded = false;
    this.refreshProgressHeader();
    this.refreshProgressTab();
    this.selectModule(this.selectedModule, this.lectureIdx);
    this.refreshLab();
    this.refreshFlashcard();
    this.refreshAccountTab();
    if (this.kbInfoLbl) this.refreshKeyboardTab(true);
    if (this.match) this.endMatch(); else if (this.matchCourseCombo) this.fillMatchCourses();
  }

  signIn() {
    const n = this.acctPicker.get_active_text();
    if (!n) { this.announce("Please choose your name first.", "wrong"); this.acctPicker.grab_focus(); return; }
    if (!NS.checkPassword(this.data, n, this.acctPass.get_text())) {
      this.acctPass.set_text("");
      this.announce("That password is not right. Please try again.", "wrong");
      this.acctPass.grab_focus();
      return;
    }
    this.acctPass.set_text("");
    this.useLearner(n);
    const p = NS.computeProgress(this.data);
    this.announce("Welcome, " + n + ". Your saved progress is loaded. You are " + p.percent + " percent through the course.", "task_complete");
  }

  createLearner() {
    const d = this.data;
    const guest = d.current ? null : NS.pickProgress(d, "");
    const r = NS.createLearner(d, this.acctNewName.get_text(), this.acctNewPass.get_text(), this.acctNewPass2.get_text(), guest);
    this.acctNewPass.set_text("");
    this.acctNewPass2.set_text("");
    if (!r.ok) { this.announce(r.error, "wrong"); (this.acctNewName.get_text().trim() ? this.acctNewPass : this.acctNewName).grab_focus(); return; }
    this.acctNewName.set_text("");
    // useLearner saves the old learner first, then loads the new one (which already has the guest's progress).
    this.useLearner(r.name);
    this.announce("Welcome, " + r.name + ". Your learner is ready, and your progress will be saved by itself.", "task_complete");
    this.acctSaveBtn.grab_focus();
  }

  saveNow() {
    if (!this.data.current) {
      this.notebook.set_current_page(ACCOUNT_PAGE);
      this.announce("You are a guest. Sign in or make a new learner to save your progress.", "wrong");
      return;
    }
    const ok = this.save();
    this.refreshAccountTab();
    this.announce(ok ? "Progress saved for " + this.data.current + "." : "Sorry, your progress could not be saved. Is the disk full?", ok ? "correct" : "wrong");
  }

  changePassword() {
    const d = this.data;
    const r = NS.changePassword(d, d.current, this.acctOld.get_text(), this.acctNew.get_text(), this.acctNew2.get_text());
    for (const e of [this.acctOld, this.acctNew, this.acctNew2]) e.set_text("");
    if (!r.ok) { this.announce(r.error, "wrong"); return; }
    this.save();
    this.refreshAccountTab();
    this.announce(r.message, "correct");
  }

  signOut() {
    const n = this.data.current;
    if (!n) return;
    this.useLearner(null);
    this.announce("Your progress is saved and you are signed out, " + n + ". You are now a guest.", "nav");
    this.acctPicker.grab_focus();
  }

  fileDialog(save, title) {
    const dlg = new Gtk.FileChooserNative({ title, transient_for: this.win, action: save ? Gtk.FileChooserAction.SAVE : Gtk.FileChooserAction.OPEN, modal: true });
    const filter = new Gtk.FileFilter();
    filter.set_name("Progress backups (JSON)");
    filter.add_pattern("*.json");
    dlg.add_filter(filter);
    if (save) {
      dlg.set_do_overwrite_confirmation(true);
      dlg.set_current_name(NS.backupFileName(this.data.current));
      const docs = GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_DOCUMENTS) || GLib.get_home_dir();
      dlg.set_current_folder(docs);
    }
    const res = dlg.run();
    const path = res === Gtk.ResponseType.ACCEPT ? dlg.get_filename() : null;
    dlg.destroy();
    return path;
  }

  saveBackup() {
    if (!this.data.current) return;
    this.save();
    const path = this.fileDialog(true, "Save a Backup of Your Progress");
    if (!path) { this.announce("No backup was saved.", null); return; }
    try {
      GLib.file_set_contents(path, NS.makeBackup(this.data.current, this.data));
      this.announce("Backup saved as " + GLib.path_get_basename(path) + " in " + GLib.path_get_dirname(path) + ".", "correct");
    } catch (e) {
      this.announce("Sorry, the backup could not be saved there.", "wrong");
    }
  }

  loadBackup() {
    const d = this.data;
    if (!d.current) return;
    const path = this.fileDialog(false, "Load a Progress Backup");
    if (!path) { this.announce("No backup was loaded.", null); return; }
    let r;
    try { r = NS.readBackup(readText(path)); } catch (e) { r = { ok: false, error: "Sorry, that file could not be read." }; }
    if (!r.ok) { this.announce(r.error, "wrong"); return; }
    const name = d.learnerName;
    NS.applyProgress(d, NS.mergeProgress(NS.pickProgress(d, d.current), r.progress), d.current);
    d.learnerName = name || d.current;
    this.save();
    this.useLearner(d.current);
    const p = NS.computeProgress(d);
    this.announce("Backup loaded" + (r.learner ? " from " + r.learner : "") + ". Nothing you had finished was lost. You are now " + p.percent + " percent through the course.", "task_complete");
  }

  // ---- Tab 9: Keyboard (Key Explorer, Guided Keyboard Tour, Typing Practice) ----
  buildKeyboardTab() {
    const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 12, margin: 14 });
    const title = new Gtk.Label({ label: "Keyboard: Hear Every Key and Practice Typing", xalign: 0, wrap: true });
    title.get_style_context().add_class("title");
    box.pack_start(title, false, false, 0);
    box.pack_start(new Gtk.Label({ xalign: 0, wrap: true, label:
      "This page goes with the Typing and Keyboard Course. The Key Explorer and the Guided Tour hear every key you press, so Tab and other keys do not move around while they run. Press Escape twice to stop them. Your screen reader may say the key too, and it may keep a few keys, like Insert, for itself. Keys are described for a standard US keyboard." }), false, false, 0);

    this.kbInfoLbl = new Gtk.Label({ label: "", xalign: 0, wrap: true, selectable: true });
    accName(this.kbInfoLbl, "Key information", null);
    box.pack_start(this.kbInfoLbl, false, false, 0);

    const ex = this.mkSection(box, "Key Explorer");
    ex.pack_start(new Gtk.Label({ xalign: 0, wrap: true, label: "Press any key to hear its name, where it is, what it does, and why it matters. Nothing else happens while the explorer runs." }), false, false, 0);
    this.btnExplore = this.mkBtn("Start Key Explorer", () => this.startKbMode("explore"), "Then press any key to hear about it. Press Escape twice to stop.");
    ex.pack_start(this.btnExplore, false, false, 0);

    const tour = this.mkSection(box, "Guided Keyboard Tour");
    this.tourLbl = new Gtk.Label({ label: "", xalign: 0, wrap: true });
    tour.pack_start(this.tourLbl, false, false, 0);
    const tRow = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL, spacing: 8 });
    this.btnTour = this.mkBtn("Start Guided Tour", () => this.startTour(false), "Talks you through every key, starting with the home row. Press Escape then Space to skip a key, Escape twice to stop.");
    this.btnTourOver = this.mkBtn("Start the Tour Over", () => this.startTour(true), "Start again from the F key");
    tRow.pack_start(this.btnTour, false, false, 0);
    tRow.pack_start(this.btnTourOver, false, false, 0);
    tour.pack_start(tRow, false, false, 0);

    const tp = this.mkSection(box, "Typing Practice and Sentence Lessons");
    tp.pack_start(new Gtk.Label({ xalign: 0, wrap: true, label: "Start with the warm-up drills, then work through 110 sentence lessons in 11 stages, from simple sentences to compound, complex, and compound-complex sentences, quotations, and web symbols. Every lesson tells you what each punctuation mark is and where its key is." }), false, false, 0);
    const sRow = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL, spacing: 8 });
    const sLbl = new Gtk.Label({ label: "_Lessons:", use_underline: true, xalign: 0 });
    this.setCombo = new Gtk.ComboBoxText({ hexpand: true });
    sLbl.set_mnemonic_widget(this.setCombo);
    accName(this.setCombo, "Lesson set", "Warm-up drills or one of the 11 sentence stages");
    this.setCombo.connect("changed", () => {
      const set = NS.getPracticeSet(this.setCombo.get_active_id());
      if (!set || this.fillingSets) return;
      this.setAboutLbl.set_text(set.about);
      this.fillDrillCombo(set.items[0].id);
    });
    sRow.pack_start(sLbl, false, false, 0);
    sRow.pack_start(this.setCombo, true, true, 0);
    tp.pack_start(sRow, false, false, 0);
    this.setAboutLbl = new Gtk.Label({ label: "", xalign: 0, wrap: true });
    tp.pack_start(this.setAboutLbl, false, false, 0);
    const dRow = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL, spacing: 8 });
    const dLbl = new Gtk.Label({ label: "Less_on:", use_underline: true, xalign: 0 });
    this.drillCombo = new Gtk.ComboBoxText({ hexpand: true });
    dLbl.set_mnemonic_widget(this.drillCombo);
    accName(this.drillCombo, "Lesson", "Choose a line to practice");
    this.drillCombo.connect("changed", () => this.selectDrill(this.drillCombo.get_active_id()));
    dRow.pack_start(dLbl, false, false, 0);
    dRow.pack_start(this.drillCombo, true, true, 0);
    tp.pack_start(dRow, false, false, 0);
    this.drillLineLbl = new Gtk.Label({ label: "", xalign: 0, wrap: true, selectable: true });
    accName(this.drillLineLbl, "Line to type", null);
    tp.pack_start(this.drillLineLbl, false, false, 0);
    this.drillGuideLbl = new Gtk.Label({ label: "", xalign: 0, wrap: true, selectable: true });
    accName(this.drillGuideLbl, "Punctuation guide", "What each punctuation mark is and where its key is");
    tp.pack_start(this.drillGuideLbl, false, false, 0);
    this.drillEntry = this.mkEntry(tp, "_Type the line here, then press Enter:", false, "The timer starts with your first key");
    this.drillEntry.connect("changed", () => {
      if (!this.drillStart && this.drillEntry.get_text()) this.drillStart = GLib.get_monotonic_time();
    });
    this.drillEntry.connect("activate", () => this.checkDrill());
    const pRow = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL, spacing: 8 });
    pRow.pack_start(this.mkBtn("Hear the Line", () => this.hearDrill(), "Speak the line with its punctuation, then where each punctuation key is"), false, false, 0);
    pRow.pack_start(this.mkBtn("Hear the Punctuation", () => this.hearGuide(), "What each punctuation mark in this line is and where its key is"), false, false, 0);
    pRow.pack_start(this.mkBtn("Check My Typing", () => this.checkDrill(), "Same as pressing Enter in the typing box"), false, false, 0);
    pRow.pack_start(this.mkBtn("Next Lesson", () => this.nextDrill(), "Go to the next lesson and hear it"), false, false, 0);
    tp.pack_start(pRow, false, false, 0);
    this.drillResultLbl = new Gtk.Label({ label: "", xalign: 0, wrap: true, selectable: true });
    tp.pack_start(this.drillResultLbl, false, false, 0);

    // Typing Quizzes
    const tq = this.mkSection(box, "Typing Quizzes");
    tq.pack_start(new Gtk.Label({ xalign: 0, wrap: true, label: "Four quizzes of 10 rounds, from easy to expert. Earn points, speed bonuses, and streak bonuses, and up to three stars. There is no time limit. A hint costs half the points for that round." }), false, false, 0);
    const qRow = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL, spacing: 8 });
    const qLbl = new Gtk.Label({ label: "_Quiz:", use_underline: true, xalign: 0 });
    this.tquizCombo = new Gtk.ComboBoxText({ hexpand: true });
    qLbl.set_mnemonic_widget(this.tquizCombo);
    accName(this.tquizCombo, "Typing quiz", "Choose a quiz, then press Start Quiz");
    this.tquizCombo.connect("changed", () => {
      const q = NS.TYPING_QUIZZES.find(x => x.id === this.tquizCombo.get_active_id());
      if (q) this.tquizAboutLbl.set_text(q.about);
    });
    qRow.pack_start(qLbl, false, false, 0);
    qRow.pack_start(this.tquizCombo, true, true, 0);
    tq.pack_start(qRow, false, false, 0);
    this.tquizAboutLbl = new Gtk.Label({ label: "", xalign: 0, wrap: true });
    tq.pack_start(this.tquizAboutLbl, false, false, 0);
    this.btnTquizStart = this.mkBtn("Start Quiz", () => this.startTypingQuiz(), "Start the chosen typing quiz");
    tq.pack_start(this.btnTquizStart, false, false, 0);
    this.tquizPromptLbl = new Gtk.Label({ label: "", xalign: 0, wrap: true, selectable: true });
    accName(this.tquizPromptLbl, "Quiz round", null);
    tq.pack_start(this.tquizPromptLbl, false, false, 0);
    this.tquizEntry = this.mkEntry(tq, "Your _answer:", false, "Type your answer and press Enter. In Quiz 1, one key is enough.");
    this.tquizEntry.connect("changed", () => {
      const r = this.tquiz && this.tquiz.rounds[this.tquiz.index];
      if (!this.tquizStart && this.tquizEntry.get_text()) this.tquizStart = GLib.get_monotonic_time();
      if (r && r.kind === "key" && this.tquizEntry.get_text().length >= 1 && !this.tquizPending) {
        this.tquizPending = true;
        GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => { this.tquizPending = false; this.submitTypingQuiz(this.tquizEntry.get_text()); return GLib.SOURCE_REMOVE; });
      }
    });
    this.tquizEntry.connect("activate", () => this.submitTypingQuiz(this.tquizEntry.get_text()));
    const qbRow = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL, spacing: 8 });
    this.tquizBtns = [
      this.mkBtn("Check Answer", () => this.submitTypingQuiz(this.tquizEntry.get_text()), "Same as pressing Enter"),
      this.mkBtn("Hear Again", () => this.hearTypingQuiz(), "Hear this round again"),
      this.mkBtn("Hint", () => this.typingQuizHint(), "Get a hint. This round is then worth half the points."),
      this.mkBtn("Stop Quiz", () => this.stopTypingQuiz(), null)
    ];
    for (const b of this.tquizBtns) qbRow.pack_start(b, false, false, 0);
    tq.pack_start(qbRow, false, false, 0);
    this.tquizResultLbl = new Gtk.Label({ label: "", xalign: 0, wrap: true, selectable: true });
    tq.pack_start(this.tquizResultLbl, false, false, 0);
    this.fillTypingQuizCombo();
    this.setTypingQuizActive(false);

    // Typing Course Achievements
    const ta = this.mkSection(box, "Typing Course Achievements");
    this.tachSummaryLbl = new Gtk.Label({ label: "", xalign: 0, wrap: true });
    ta.pack_start(this.tachSummaryLbl, false, false, 0);
    this.tachList = new Gtk.ListBox();
    this.tachList.set_selection_mode(Gtk.SelectionMode.NONE);
    accName(this.tachList, "Typing Course achievements", "Earned achievements come first. Use the arrow keys to read each one.");
    ta.pack_start(this.tachList, false, false, 0);

    this.fillDrillCombo();
    const scroll = new Gtk.ScrolledWindow({ hscrollbar_policy: Gtk.PolicyType.NEVER });
    scroll.add(box);
    return scroll;
  }

  refreshTypingAchievements() {
    if (!this.tachList) return;
    this.tachSummaryLbl.set_text(NS.achievementSummary(this.data, "typing"));
    for (const ch of this.tachList.get_children()) this.tachList.remove(ch);
    for (const a of NS.courseAchievements(this.data, "typing")) {
      const text = NS.achievementLine(a);
      const row = new Gtk.ListBoxRow();
      row.add(new Gtk.Label({ label: (a.earned ? "★ " : "") + text, xalign: 0, wrap: true, margin: 4 }));
      accName(row, text, a.group);
      this.tachList.add(row);
    }
    this.tachList.show_all();
  }

  fillTypingQuizCombo() {
    const keep = this.tquizCombo.get_active_id() || NS.TYPING_QUIZZES[0].id;
    const best = this.data.typingQuizBest || {};
    this.tquizCombo.remove_all();
    for (const q of NS.TYPING_QUIZZES) {
      const b = best[q.id];
      this.tquizCombo.append(q.id, q.name + (b ? ` — best ${b.score} points, ${b.stars} ${b.stars === 1 ? "star" : "stars"}` : ""));
    }
    this.tquizCombo.set_active_id(keep);
  }

  setTypingQuizActive(on) {
    this.tquizEntry.set_sensitive(on);
    for (const b of this.tquizBtns) b.set_sensitive(on);
    this.tquizCombo.set_sensitive(!on);
    this.btnTquizStart.set_sensitive(!on);
  }

  startTypingQuiz(rnd) {
    const id = this.tquizCombo.get_active_id() || NS.TYPING_QUIZZES[0].id;
    this.tquiz = NS.makeTypingQuiz(id, rnd);
    this.tquizStart = 0;
    this.tquizHint = false;
    this.tquizResultLbl.set_text("");
    this.setTypingQuizActive(true);
    const q = NS.TYPING_QUIZZES.find(x => x.id === id);
    this.showTypingQuizRound(q.name + ". " + q.about + " ");
    this.tquizEntry.grab_focus();
  }

  showTypingQuizRound(before) {
    const r = this.tquiz.rounds[this.tquiz.index];
    this.tquizPromptLbl.set_text(`Round ${this.tquiz.index + 1} of ${this.tquiz.rounds.length}: ${r.prompt}`);
    this.kbSay((before || "") + NS.typingQuizRoundText(this.tquiz), null);
  }

  hearTypingQuiz() {
    if (this.tquiz) this.kbSay(NS.typingQuizRoundText(this.tquiz), null);
    this.tquizEntry.grab_focus();
  }

  typingQuizHint() {
    if (!this.tquiz) return;
    this.tquizHint = true;
    this.kbSay("Hint: " + this.tquiz.rounds[this.tquiz.index].hint, "nav");
    this.tquizEntry.grab_focus();
  }

  submitTypingQuiz(typed) {
    if (!this.tquiz || this.tquiz.index >= this.tquiz.rounds.length) return;
    if (!String(typed).trim() && this.tquiz.rounds[this.tquiz.index].kind !== "key") {
      this.kbSay("Type your answer first. Press Hear Again to hear the round.", "wrong");
      return;
    }
    if (!typed) return;
    const secs = this.tquizStart ? (GLib.get_monotonic_time() - this.tquizStart) / 1000000 : 1;
    const res = NS.gradeTypingRound(this.tquiz, typed, secs, this.tquizHint);
    this.tquizEntry.set_text("");
    this.tquizStart = 0;
    this.tquizHint = false;
    this.tquizResultLbl.set_text(res.message);
    const sound = res.correct ? (res.streak === 5 || res.streak === 10 ? "task_complete" : "correct") : "wrong";
    if (!res.done) {
      this.audio.play(sound);
      this.showTypingQuizRound(res.message + " ");
      this.tquizEntry.grab_focus();
      return;
    }
    const q = this.tquiz;
    const stars = NS.quizStars(q.correct);
    const best = this.data.typingQuizBest || (this.data.typingQuizBest = {});
    const old = best[q.id];
    best[q.id] = NS.betterQuiz(old, { score: q.score, stars });
    const newBest = !old || best[q.id].score !== old.score || best[q.id].stars !== old.stars;
    this.save();
    const summary = NS.typingQuizSummary(q) + (newBest ? " That is your best on this quiz." : "");
    this.tquizResultLbl.set_text(res.message + " " + summary);
    this.tquizPromptLbl.set_text(summary);
    this.setTypingQuizActive(false);
    this.fillTypingQuizCombo();
    this.kbSay(res.message + " " + summary, stars === 3 ? "course_complete" : "module_complete");
    this.btnTquizStart.grab_focus();
  }

  stopTypingQuiz() {
    if (!this.tquiz) return;
    this.tquiz = null;
    this.setTypingQuizActive(false);
    this.tquizPromptLbl.set_text("");
    this.kbSay("Quiz stopped. Press Start Quiz to try again.", "nav");
    this.btnTquizStart.grab_focus();
  }

  // Fills both menus. selectId picks a lesson (and its set); otherwise the current lesson stays.
  fillDrillCombo(selectId) {
    const keep = selectId || this.drillCombo.get_active_id() || NS.TYPING_DRILLS[0].id;
    const set = NS.practiceSetOf(keep) || NS.PRACTICE_SETS[0];
    const scores = this.data.typingScores || {};
    this.fillingSets = true;
    this.setCombo.remove_all();
    for (const st of NS.PRACTICE_SETS) {
      const done = st.items.filter(d => scores[d.id] && scores[d.id].accuracy >= 90).length;
      this.setCombo.append(st.id, `${st.name} — ${done} of ${st.items.length} done`);
    }
    this.setCombo.set_active_id(set.id);
    this.fillingSets = false;
    this.setAboutLbl.set_text(set.about);
    this.drillCombo.remove_all();
    for (const d of set.items) {
      const best = scores[d.id];
      this.drillCombo.append(d.id, (set.id === "warmup" ? `${d.title} (${d.level})` : `${d.title}: ${d.text}`) + (best ? ` — best ${best.accuracy}%, ${best.wpm} words a minute` : ""));
    }
    this.drillCombo.set_active_id(keep);
  }

  refreshKeyboardTab(withDrills) {
    const found = Object.keys(this.data.keysFound || {}).filter(id => NS.getKey(id)).length;
    const next = NS.TOUR_ORDER.findIndex(id => !(this.data.keysFound || {})[id]);
    this.tourLbl.set_text(`You have found ${found} of ${NS.KEYS.length} keys. ` +
      (next === -1 ? "You found every key. Start the tour over to practice again." : `The tour continues with ${NS.getKey(NS.TOUR_ORDER[next]).name}.`));
    if (withDrills) { this.fillDrillCombo(); this.fillTypingQuizCombo(); }
    this.refreshTypingAchievements();
    if (!this.kbMode && !this.kbInfoLbl.get_text()) this.kbInfoLbl.set_text("Start the Key Explorer or the Guided Tour, or pick a typing drill below.");
  }

  kbSay(text, sound) {
    this.kbInfoLbl.set_text(text);
    this.statusLbl.set_text(text);
    this.activeReadText = text;
    if (sound) this.audio.play(sound);
    this.say(text, true);
  }

  startKbMode(mode) {
    this.kbMode = mode;
    this.kbHeld.clear();
    this.kbEscAt = 0;
    this.notebook.set_current_page(KEYBOARD_PAGE);
    this.kbInfoLbl.grab_focus();
  }

  stopKbMode(quiet) {
    if (!this.kbMode) return;
    const was = this.kbMode;
    this.kbMode = null;
    this.kbHeld.clear();
    this.save();
    if (this.tourLbl) this.refreshKeyboardTab();
    if (!quiet) {
      this.kbSay(was === "tour" ? "Guided Tour stopped. Your place is saved; press Start Guided Tour to go on." : "Key Explorer stopped.", "nav");
      (was === "tour" ? this.btnTour : this.btnExplore).grab_focus();
    }
  }

  startTour(over) {
    const found = this.data.keysFound || (this.data.keysFound = {});
    this.tourIdx = over ? 0 : Math.max(0, NS.TOUR_ORDER.findIndex(id => !found[id]));
    this.startKbMode("tour");
    this.kbSay("Guided Keyboard Tour. I will name each key and where it is; press it to go on. Press Escape then Space to skip a key, or Escape twice to stop. " + NS.tourPrompt(this.tourIdx), "nav");
  }

  markFound(k) {
    if (!k) return;
    const found = this.data.keysFound || (this.data.keysFound = {});
    if (!found[k.id]) { found[k.id] = true; this.save(); }
  }

  modsText(mods, k) {
    if (!k || k.group === "modifiers" || /shift|caps/.test(k.id)) return "";
    const parts = [];
    if (mods & Gdk.ModifierType.CONTROL_MASK) parts.push("Control");
    if (mods & Gdk.ModifierType.MOD1_MASK) parts.push("Alt");
    if (mods & Gdk.ModifierType.SHIFT_MASK) parts.push("Shift");
    return parts.length ? "You held " + parts.join(" and ") + " with it. " : "";
  }

  // keycode is a GTK hardware keycode (Linux evdev number + 8).
  handleKbKey(keycode, mods) {
    const k = NS.findKeyByHardware(keycode);
    const isEsc = k && k.id === "key-escape";
    const now = GLib.get_monotonic_time();
    if (this.kbMode === "explore") {
      if (isEsc && this.kbEscAt && now - this.kbEscAt < 2000000) { this.kbEscAt = 0; this.stopKbMode(false); return; }
      this.kbEscAt = isEsc ? now : 0;
      this.markFound(k);
      this.kbSay(this.modsText(mods, k) + NS.describeKey(k) + (isEsc ? " Press Escape again to stop the Key Explorer." : ""), "nav");
      return;
    }
    if (this.kbMode !== "tour") return;
    const target = NS.getKey(NS.TOUR_ORDER[this.tourIdx]);
    if (this.kbEscAt) {
      this.kbEscAt = 0;
      if (isEsc) { this.stopKbMode(false); return; }
      if (k && k.id === "key-space") { this.tourNext("Skipped " + target.name + ". "); return; }
    }
    if (k && k.id === target.id) {
      this.markFound(k);
      this.tourNext("Yes, that is " + k.name + ". " + k.does + " " + k.why + " ", "correct");
      return;
    }
    if (isEsc) {
      this.kbEscAt = now;
      this.kbSay("Escape. Press Escape again to stop the tour, or Space to skip " + target.name + ". Any other key goes on.", "nav");
      return;
    }
    this.kbSay("That was " + (k ? k.name : "a key that is not in the guide") + ". Try again: find " + target.name + ". " + target.where, "wrong");
  }

  tourNext(before, sound) {
    this.tourIdx++;
    if (this.tourIdx >= NS.TOUR_ORDER.length) {
      this.kbMode = null;
      this.save();
      this.refreshKeyboardTab();
      this.kbSay(before + "You finished the Guided Keyboard Tour and met every key on the keyboard. Well done!", "course_complete");
      this.btnTour.grab_focus();
      return;
    }
    this.refreshKeyboardTab();
    this.kbSay(before + NS.tourPrompt(this.tourIdx), sound || "nav");
  }

  selectDrill(id) {
    this.drill = NS.getDrill(id) || NS.TYPING_DRILLS[0];
    this.drillLineLbl.set_text("Line to type: " + this.drill.text);
    this.drillGuideLbl.set_text(this.drill.guide);
    this.drillEntry.set_text("");
    this.drillStart = 0;
    this.drillResultLbl.set_text("");
  }

  hearGuide() {
    if (!this.drill) return;
    this.activeReadText = this.drill.guide;
    this.statusLbl.set_text(this.activeReadText);
    this.say(this.activeReadText, true);
    this.drillEntry.grab_focus();
  }

  hearDrill() {
    if (!this.drill) return;
    this.activeReadText = "Type: " + this.drill.spoken + ". " + this.drill.guide;
    this.statusLbl.set_text(this.activeReadText);
    this.say(this.activeReadText, true);
    this.drillEntry.grab_focus();
  }

  checkDrill() {
    if (!this.drill) return;
    const typed = this.drillEntry.get_text();
    if (!typed.trim()) { this.kbSay("Type the line first. Press Hear the Line to hear it again.", "wrong"); this.drillEntry.grab_focus(); return; }
    const secs = this.drillStart ? (GLib.get_monotonic_time() - this.drillStart) / 1000000 : 1;
    const r = NS.scoreTyping(this.drill.text, typed, secs);
    const scores = this.data.typingScores || (this.data.typingScores = {});
    const old = scores[this.drill.id];
    scores[this.drill.id] = NS.betterTyping(old, { wpm: r.wpm, accuracy: r.accuracy });
    const newBest = !old || scores[this.drill.id].accuracy !== old.accuracy || scores[this.drill.id].wpm !== old.wpm;
    this.save();
    const msg = NS.typingFeedback(this.drill.text, typed, r) + (newBest ? " That is your best on this drill." : "");
    this.drillResultLbl.set_text(msg);
    this.kbSay(msg, r.perfect ? "task_complete" : (r.accuracy >= 90 ? "correct" : "wrong"));
    this.drillEntry.set_text("");
    this.drillStart = 0;
    this.fillDrillCombo(this.drill.id);
    this.drillResultLbl.set_text(msg);
    this.drillEntry.grab_focus();
  }

  nextDrill() {
    const next = NS.nextPracticeItem(this.drill ? this.drill.id : "");
    const newSet = NS.practiceSetOf(next.id) !== NS.practiceSetOf(this.drill ? this.drill.id : "");
    this.fillDrillCombo(next.id);
    if (newSet) {
      const set = NS.practiceSetOf(next.id);
      this.say("Next: " + set.name + ". " + set.about, true);
    }
    this.hearDrill();
  }

  quit() {
    this.closing = true;
    this.save();
    this.audio.stopAll();
    this.speaker.close();
    this.win.destroy();
  }
}

const app = new Gtk.Application({ application_id: APP_ID });
app.connect("activate", () => new AcademyWin(app));
app.run(ARGV);
