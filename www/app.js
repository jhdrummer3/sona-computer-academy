// SPDX-License-Identifier: AGPL-3.0-or-later
// Main application logic for Sona Computer Academy (Android TalkBack, Windows Electron, & Web).
(function () {
  "use strict";

  var STORAGE_KEY = "sona_computer_academy_v1";
  var DEFAULT_STATE = {
    view: "home",
    moduleId: "os-basics",
    lectureIndex: 0,
    levelFilter: "all",
    platformFilter: "all",
    courseQuery: "",
    toolTab: "translator",
    translatorCat: "all",
    translatorQuery: "",
    labIndex: 0,
    deckName: "All",
    cardIndex: 0,
    cardFlipped: false,
    learnerName: "Josh",
    completedLectures: {},
    quizScores: {},
    completedLabs: {},
    practicedTranslator: {},
    completedDecks: {},
    itBestScore: 0,
    typingScores: {},
    keysFound: {},
    learners: {},
    current: null,
    lastSaved: "",
    settings: {
      theme: "light",
      size: "normal",
      sounds: true,
      volume: 85,
      autoSpeak: false,
      rate: 1.0,
      askAtStart: false,
      remindGuest: true,
      sayWhenSaved: false,
      keyVoice: false
    }
  };

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return JSON.parse(JSON.stringify(DEFAULT_STATE));
      var parsed = JSON.parse(raw);
      var out = JSON.parse(JSON.stringify(DEFAULT_STATE));
      Object.keys(out).forEach(function (k) {
        if (k === "settings" && parsed.settings) {
          out.settings = Object.assign({}, out.settings, parsed.settings);
        } else if (parsed[k] !== undefined) {
          out[k] = parsed[k];
        }
      });
      return setUpLearners(out, parsed);
    } catch (e) {
      return JSON.parse(JSON.stringify(DEFAULT_STATE));
    }
  }

  // Every learner on this device keeps their own progress in state.learners.
  // The signed-in learner's (or a guest's) live progress sits at the top of state.
  function setUpLearners(out, parsed) {
    var acc = fixAccounts(parsed);
    if (!parsed.learners && hasProgress(parsed)) {
      // Version 1.0 saved one person's progress. Keep it as a learner with no password.
      var name = String(parsed.learnerName || "Josh").trim() || "Josh";
      createLearner(acc, name, "", "", parsed);
      acc.current = findLearner(acc, name);
    }
    if (acc.current && needsPassword(acc, acc.current)) acc.current = null;
    // Setting "Ask who is learning each time the app opens": start with nobody signed in.
    if (acc.current && out.settings && out.settings.askAtStart) acc.current = null;
    out.learners = acc.learners;
    out.current = acc.current;
    applyProgress(out, acc.current ? acc.learners[acc.current].progress : newProgress(""), acc.current || "");
    out.lastSaved = acc.current ? acc.learners[acc.current].savedAt || "" : "";
    return out;
  }

  var state = loadState();
  var session = {
    mode: null, // null | "module-quiz" | "it-exam"
    moduleSubView: "list", // "list" | "detail" | "quiz"
    questions: [],
    qIndex: 0,
    correctCount: 0,
    answered: false,
    lastResult: null,
    examLabel: ""
  };

  // A guest's progress is not kept after the app closes.
  // Sign In and Save Progress settings: tell the learner about saves when asked to.
  var saveWatch = { key: null, switching: false, guestReminded: false, earned: null };
  function noticeAfterSave() {
    var key = progressKey(state);
    var changed = saveWatch.key !== null && key !== saveWatch.key && !saveWatch.switching;
    saveWatch.key = key;
    var msg = saveNotice(state.settings, !!state.current, changed, saveWatch.guestReminded);
    // Achievements: celebrate any that this change unlocked (not when switching learners).
    var fresh = changed && saveWatch.earned ? newAchievements(saveWatch.earned, state) : [];
    saveWatch.earned = earnedAchievementIds(state);
    var ach = achievementMessage(fresh);
    if (ach) {
      setTimeout(function () {
        playSound("module_complete");
        announce(ach, "success");
        if (state.view === "progress") render();
        else if (state.view === "keyboard" && !kb.mode) {
          var t = document.getElementById("tach-summary");
          if (t) t.textContent = achievementSummary(state, "typing");
        }
      }, msg ? 3200 : 1500);
    }
    if (!msg) return;
    if (!state.current) saveWatch.guestReminded = true;
    // Wait a moment so the message of the action itself is heard first.
    setTimeout(function () { announce(msg, state.current ? "success" : "warn"); }, 1500);
  }

  function saveState() {
    noticeAfterSave();
    if (state.current && state.learners[state.current]) {
      state.lastSaved = new Date().toISOString();
      state.learners[state.current].progress = pickProgress(state, state.current);
      state.learners[state.current].savedAt = state.lastSaved;
    }
    try {
      var out = JSON.parse(JSON.stringify(state));
      if (!out.current) applyProgress(out, newProgress(""), "");
      localStorage.setItem(STORAGE_KEY, JSON.stringify(out));
      return true;
    } catch (e) {
      return false;
    }
  }

  // ---- Screen reader & Speech ----
  function screenReaderActive() {
    try {
      if (window.AppNative && typeof window.AppNative.isScreenReaderOn === "function") {
        return !!window.AppNative.isScreenReaderOn();
      }
    } catch (e) { /* ignore */ }
    return false;
  }

  function announce(msg, tone) {
    var sr = document.getElementById("sr-live");
    if (sr) {
      sr.textContent = "";
      setTimeout(function () { sr.textContent = msg; }, 30);
    }
    var banner = document.getElementById("banner");
    if (banner) {
      banner.textContent = msg;
      banner.className = "banner " + (tone || "");
    }
    try {
      if (window.AppNative && typeof window.AppNative.announce === "function" && screenReaderActive()) {
        window.AppNative.announce(msg);
      }
    } catch (e) { /* ignore */ }
  }

  function speakText(text) {
    stopSpeech();
    if (!text) return;
    var rate = state.settings.rate || 1.0;
    try {
      if (window.AppNative && typeof window.AppNative.speak === "function") {
        window.AppNative.speak(String(text), rate, true);
        return;
      }
    } catch (e) { /* fallback */ }
    if (window.speechSynthesis && typeof window.SpeechSynthesisUtterance === "function") {
      try {
        var u = new SpeechSynthesisUtterance(String(text));
        u.rate = rate;
        window.speechSynthesis.speak(u);
      } catch (e) { /* ignore */ }
    }
  }

  function stopSpeech() {
    try {
      if (window.AppNative && typeof window.AppNative.stop === "function") {
        window.AppNative.stop();
      }
    } catch (e) { /* ignore */ }
    try {
      if (window.speechSynthesis) window.speechSynthesis.cancel();
    } catch (e) { /* ignore */ }
  }

  // ---- WebAudio Sound Effects ----
  var audioCtx = null;
  var audioBuffers = {};

  function ensureAudio() {
    if (!state.settings.sounds) return null;
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(function () {});
    }
    return audioCtx;
  }

  function playSound(name) {
    if (!state.settings.sounds) return;
    var ctx = ensureAudio();
    if (!ctx || typeof makeSound !== "function") return;
    try {
      var buf = audioBuffers[name];
      if (!buf) {
        var samples = makeSound(name);
        if (!samples) return;
        buf = ctx.createBuffer(1, samples.length, SOUND_RATE);
        buf.getChannelData(0).set(samples);
        audioBuffers[name] = buf;
      }
      var src = ctx.createBufferSource();
      src.buffer = buf;
      var gain = ctx.createGain();
      gain.gain.value = Math.max(0, Math.min(1, (state.settings.volume || 85) / 100));
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start();
    } catch (e) { /* ignore audio errors */ }
  }

  // ---- Theme & Progress UI Sync ----
  function applyAppearance() {
    var html = document.documentElement;
    html.setAttribute("data-theme", state.settings.theme || "light");
    html.setAttribute("data-size", state.settings.size || "normal");
    var qc = document.getElementById("btn-quick-contrast");
    if (qc) qc.setAttribute("aria-pressed", state.settings.theme === "contrast" ? "true" : "false");
    var ql = document.getElementById("btn-quick-large");
    if (ql) ql.setAttribute("aria-pressed", state.settings.size !== "normal" ? "true" : "false");
  }

  function updateProgressHeader() {
    var p = computeProgress(state);
    var txt = document.getElementById("hdr-progress-text");
    if (txt) {
      txt.textContent = "Overall Progress: " + p.percent + "% (" + p.passedModules + "/" + p.totalModules + " modules, " + p.completedLectures + "/" + p.totalLectures + " lectures, " + p.completedLabs + "/" + p.totalLabs + " labs)";
    }
    var fill = document.getElementById("hdr-progress-fill");
    if (fill) fill.style.width = p.percent + "%";
    var bar = document.getElementById("hdr-progressbar");
    if (bar) bar.setAttribute("aria-valuenow", String(p.percent));
    var badge = document.getElementById("hdr-cert-badge");
    if (badge) {
      badge.textContent = p.certificateUnlocked ? "Certificate Earned" : "In Progress";
      badge.className = p.certificateUnlocked ? "badge done" : "badge";
    }
  }

  // ---- DOM Helper ----
  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === "class") node.className = attrs[k];
        else if (k === "text") node.textContent = attrs[k];
        else if (k === "html") node.innerHTML = attrs[k];
        else if (k.indexOf("on") === 0 && typeof attrs[k] === "function") {
          node.addEventListener(k.slice(2).toLowerCase(), attrs[k]);
        } else {
          node.setAttribute(k, attrs[k]);
        }
      });
    }
    if (children) {
      (Array.isArray(children) ? children : [children]).forEach(function (ch) {
        if (ch == null) return;
        node.appendChild(typeof ch === "string" ? document.createTextNode(ch) : ch);
      });
    }
    return node;
  }

  function switchView(viewName) {
    state.view = viewName;
    if (viewName !== "courses") session.moduleSubView = "list";
    saveState();
    playSound("nav");
    render();
    var main = document.getElementById("main");
    if (main) main.focus();
  }

  function findNextIncompleteLecture() {
    for (var i = 0; i < MODULES.length; i++) {
      var m = MODULES[i];
      for (var j = 0; j < m.lectures.length; j++) {
        if (!state.completedLectures[m.lectures[j].id]) {
          return { module: m, lectureIndex: j };
        }
      }
    }
    return { module: MODULES[0], lectureIndex: 0 };
  }

  // ---- View Renderers ----
  function renderHome(main) {
    var p = computeProgress(state);
    var next = findNextIncompleteLecture();

    main.appendChild(el("section", { class: "card" }, [
      el("h2", { text: "Welcome to Sona Computer Academy" }),
      el("p", { text: "Learn computers from basic foundations to advanced IT administration across Windows, Linux, and Sona OS. Built for blind screen-reader users and sighted learners alike, with full lectures, hands-on tools, IT exam prep, and celebratory sounds." }),
      el("div", { class: "btn-row" }, [
        el("button", {
          type: "button",
          class: "btn-primary",
          text: "Continue Next Lecture: " + next.module.title,
          onClick: function () {
            state.moduleId = next.module.id;
            state.lectureIndex = next.lectureIndex;
            session.moduleSubView = "detail";
            switchView("courses");
          }
        }),
        el("button", { type: "button", class: "btn-secondary", text: "Open Windows to Linux/Sona Translator", onClick: function () { state.toolTab = "translator"; switchView("tools"); } }),
        el("button", { type: "button", class: "btn-secondary", text: "Open Command Lab", onClick: function () { state.toolTab = "lab"; switchView("tools"); } }),
        el("button", { type: "button", class: "btn-secondary", text: "Take IT Practice Exam", onClick: function () { switchView("exam"); } })
      ])
    ]));

    var levelGrid = el("div", { class: "grid" });
    LEVELS.forEach(function (lvl) {
      var mods = MODULES.filter(function (m) { return m.level === lvl.id; });
      var passed = mods.filter(function (m) { return (state.quizScores[m.id] || 0) >= 70; }).length;
      levelGrid.appendChild(el("section", { class: "card" }, [
        el("span", { class: passed === mods.length ? "badge done" : "badge", text: passed + "/" + mods.length + " Passed" }),
        el("h3", { text: lvl.name }),
        el("p", { text: lvl.summary }),
        el("button", {
          type: "button",
          class: "btn-secondary",
          text: "Browse " + lvl.name,
          onClick: function () {
            state.levelFilter = lvl.id;
            session.moduleSubView = "list";
            switchView("courses");
          }
        })
      ]));
    });
    main.appendChild(levelGrid);

    main.appendChild(el("section", { class: "card" }, [
      el("h3", { text: "Your Course Summary" }),
      el("p", { text: "Completed " + p.completedLectures + " of " + p.totalLectures + " lectures, " + p.completedLabs + " of " + p.totalLabs + " command lab challenges, " + p.passedModules + " of " + p.totalModules + " module quizzes, and best IT Exam score: " + p.itBestScore + "%." })
    ]));
  }

  function renderCourses(main) {
    if (session.moduleSubView === "quiz" && session.questions.length > 0) {
      renderQuizSession(main, "module-quiz");
      return;
    }
    if (session.moduleSubView === "detail") {
      renderModuleDetail(main);
      return;
    }

    main.appendChild(el("section", { class: "card" }, [
      el("h2", { text: "Course Modules (" + MODULES.length + " Modules, " + MODULES.reduce(function (n, m) { return n + m.lectures.length; }, 0) + " Lectures)" }),
      el("p", { text: "Filter by level or course (including the Linux Course and the Mac Course) or by operating system, then open any module to read lectures and take the quiz." }),
      (function () {
        var bar = el("div", { class: "filter-bar" });
        var lvlSel = el("select", { "aria-label": "Filter by level" }, [
          el("option", { value: "all", text: "All Levels" })
        ].concat(LEVELS.map(function (l) {
          return el("option", { value: l.id, text: l.name });
        })));
        lvlSel.value = state.levelFilter;
        lvlSel.addEventListener("change", function () {
          state.levelFilter = lvlSel.value;
          saveState();
          render();
        });

        var platSel = el("select", { "aria-label": "Filter by platform" }, [
          el("option", { value: "all", text: "All Platforms" }),
          el("option", { value: "Windows", text: "Windows" }),
          el("option", { value: "Linux / Sona", text: "Linux & Sona OS" }),
          el("option", { value: "Mac", text: "Mac" }),
          el("option", { value: "Cross-Platform", text: "Cross-Platform" })
        ]);
        platSel.value = state.platformFilter;
        platSel.addEventListener("change", function () {
          state.platformFilter = platSel.value;
          saveState();
          render();
        });

        var search = el("input", {
          type: "search",
          placeholder: "Search lectures or topics...",
          "aria-label": "Search modules",
          value: state.courseQuery
        });
        search.addEventListener("input", function () {
          state.courseQuery = search.value;
          saveState();
          renderModuleCardsOnly();
        });

        bar.appendChild(lvlSel);
        bar.appendChild(platSel);
        bar.appendChild(search);
        return bar;
      })()
    ]));

    var listWrap = el("div", { id: "module-cards-wrap", class: "grid" });
    main.appendChild(listWrap);
    renderModuleCardsOnly();
  }

  function renderModuleCardsOnly() {
    var wrap = document.getElementById("module-cards-wrap");
    if (!wrap) return;
    wrap.innerHTML = "";
    var q = (state.courseQuery || "").trim().toLowerCase();
    var filtered = MODULES.filter(function (m) {
      if (state.levelFilter !== "all" && m.level !== state.levelFilter) return false;
      if (state.platformFilter !== "all" && m.platform.indexOf(state.platformFilter) === -1) return false;
      if (q) {
        var hay = (m.title + " " + m.summary + " " + m.lectures.map(function (l) { return l.title; }).join(" ")).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      wrap.appendChild(el("div", { class: "card" }, [
        el("p", { text: "No modules match your filter. Clear search or pick All Levels." })
      ]));
      return;
    }

    filtered.forEach(function (m) {
      var doneCount = m.lectures.filter(function (l) { return !!state.completedLectures[l.id]; }).length;
      var best = state.quizScores[m.id];
      var statusText = typeof best === "number" ? "Quiz Best: " + best + "%" : "Quiz Not Taken";
      wrap.appendChild(el("article", { class: "card" }, [
        el("div", { class: "btn-row", style: "margin-top:0;margin-bottom:8px;" }, [
          el("span", { class: "badge", text: "Module " + m.number + " (" + m.platform + ")" }),
          el("span", { class: (typeof best === "number" && best >= 70) ? "badge done" : "badge", text: statusText })
        ]),
        el("h3", { text: m.title }),
        el("p", { text: m.summary }),
        el("p", { text: "Lectures done: " + doneCount + " of " + m.lectures.length }),
        el("div", { class: "btn-row" }, [
          el("button", {
            type: "button",
            class: "btn-primary",
            text: "Open Module " + m.number,
            onClick: function () {
              state.moduleId = m.id;
              state.lectureIndex = 0;
              session.moduleSubView = "detail";
              saveState();
              playSound("nav");
              render();
              document.getElementById("main").focus();
            }
          }),
          el("button", {
            type: "button",
            class: "btn-secondary",
            text: "Take Quiz",
            onClick: function () {
              startModuleQuiz(m);
            }
          })
        ])
      ]));
    });
  }

  function renderModuleDetail(main) {
    var mod = getModule(state.moduleId) || MODULES[0];
    var idx = Math.max(0, Math.min(mod.lectures.length - 1, state.lectureIndex || 0));
    var lec = mod.lectures[idx];
    var isDone = !!state.completedLectures[lec.id];

    main.appendChild(el("div", { class: "btn-row", style: "margin-bottom:14px;" }, [
      el("button", {
        type: "button",
        class: "btn-secondary",
        text: "Back to All Modules",
        onClick: function () {
          session.moduleSubView = "list";
          playSound("nav");
          render();
        }
      }),
      el("button", {
        type: "button",
        class: "btn-primary",
        text: "Start Module Quiz (" + mod.quiz.length + " Questions)",
        onClick: function () { startModuleQuiz(mod); }
      })
    ]));

    var lectureTabs = el("div", { class: "btn-row", style: "margin-bottom:14px;" });
    mod.lectures.forEach(function (l, i) {
      var done = !!state.completedLectures[l.id];
      lectureTabs.appendChild(el("button", {
        type: "button",
        class: i === idx ? "btn-primary" : (done ? "btn-success" : "btn-secondary"),
        text: "Lecture " + (i + 1) + (done ? " (Done)" : ""),
        onClick: function () {
          state.lectureIndex = i;
          saveState();
          playSound("nav");
          render();
        }
      }));
    });
    main.appendChild(lectureTabs);

    var card = el("article", { class: "card" }, [
      el("div", { class: "btn-row", style: "margin-top:0;margin-bottom:8px;" }, [
        el("span", { class: "badge", text: "Module " + mod.number + " • " + mod.platform }),
        el("span", { class: isDone ? "badge done" : "badge", text: isDone ? "Completed" : lec.duration })
      ]),
      el("h2", { text: lec.title }),
      el("div", { class: "btn-row", style: "margin-bottom:14px;" }, [
        el("button", {
          type: "button",
          class: "btn-secondary",
          text: "Read Lecture Aloud",
          onClick: function () {
            speakText(lec.title + ". " + lec.body + " Key takeaways: " + lec.takeaways.join(" "));
          }
        }),
        el("button", {
          type: "button",
          class: isDone ? "btn-success" : "btn-primary",
          text: isDone ? "Lecture Completed (Replay Chime)" : "Mark Lecture Complete",
          onClick: function () {
            var already = !!state.completedLectures[lec.id];
            state.completedLectures[lec.id] = true;
            saveState();
            updateProgressHeader();
            var prog = computeProgress(state);
            if (!already && prog.percent === 100) {
              playSound("course_complete");
              announce("Congratulations! You completed the lecture and finished 100% of Sona Computer Academy!", "success");
            } else {
              playSound("task_complete");
              announce("Congratulations! Lecture \"" + lec.title + "\" marked complete. Overall progress is " + prog.percent + "%.", "success");
            }
            render();
          }
        })
      ])
    ]);

    var bodyDiv = el("div", { class: "lecture-body" });
    lec.body.split(/\n\n+/).forEach(function (para) {
      bodyDiv.appendChild(el("p", { text: para }));
    });
    card.appendChild(bodyDiv);

    card.appendChild(el("h3", { text: "Key Takeaways" }));
    var ul = el("ul");
    lec.takeaways.forEach(function (tk) {
      ul.appendChild(el("li", { text: tk }));
    });
    card.appendChild(ul);

    if (lec.commands && lec.commands.length) {
      var hasMac = lec.commands.some(function (c) { return !!c.mac; });
      card.appendChild(el("h3", { text: hasMac ? "Windows, Linux, Sona, and Mac Commands" : "Windows, Linux, and Sona Commands" }));
      lec.commands.forEach(function (cmd) {
        var box = el("div", { class: "code-box" }, [
          el("div", { html: "<strong>" + escapeHtml(cmd.label) + "</strong>" }),
          el("div", { text: "Windows: " + cmd.windows }),
          el("div", { text: "Linux: " + cmd.linux }),
          el("div", { text: "Sona OS: " + cmd.sona })
        ].concat(cmd.mac ? [el("div", { text: "Mac: " + cmd.mac })] : []));
        card.appendChild(box);
      });
    }

    var navFoot = el("div", { class: "btn-row" });
    if (idx > 0) {
      navFoot.appendChild(el("button", {
        type: "button",
        class: "btn-secondary",
        text: "Previous Lecture",
        onClick: function () { state.lectureIndex = idx - 1; saveState(); render(); }
      }));
    }
    if (idx < mod.lectures.length - 1) {
      navFoot.appendChild(el("button", {
        type: "button",
        class: "btn-primary",
        text: "Next Lecture",
        onClick: function () { state.lectureIndex = idx + 1; saveState(); playSound("nav"); render(); }
      }));
    } else {
      navFoot.appendChild(el("button", {
        type: "button",
        class: "btn-primary",
        text: "Take Module " + mod.number + " Quiz",
        onClick: function () { startModuleQuiz(mod); }
      }));
    }
    card.appendChild(navFoot);
    main.appendChild(card);
  }

  function startModuleQuiz(mod) {
    session.mode = "module-quiz";
    session.moduleSubView = "quiz";
    session.questions = mod.quiz.slice();
    session.qIndex = 0;
    session.correctCount = 0;
    session.answered = false;
    session.lastResult = null;
    session.examLabel = "Module " + mod.number + " Quiz: " + mod.title;
    state.moduleId = mod.id;
    state.view = "courses";
    saveState();
    playSound("nav");
    render();
    document.getElementById("main").focus();
  }

  function startITExam(modeLabel, questions) {
    session.mode = "it-exam";
    session.questions = questions;
    session.qIndex = 0;
    session.correctCount = 0;
    session.answered = false;
    session.lastResult = null;
    session.examLabel = modeLabel;
    state.view = "exam";
    saveState();
    playSound("nav");
    render();
    document.getElementById("main").focus();
  }

  function renderQuizSession(main, mode) {
    var total = session.questions.length;
    if (session.qIndex >= total) {
      var pct = Math.round((session.correctCount / total) * 100);
      var passThreshold = mode === "module-quiz" ? 70 : 75;
      var passed = pct >= passThreshold;
      if (mode === "module-quiz") {
        var prev = state.quizScores[state.moduleId] || 0;
        if (pct > prev) state.quizScores[state.moduleId] = pct;
      } else {
        if (pct > (state.itBestScore || 0)) state.itBestScore = pct;
      }
      saveState();
      updateProgressHeader();
      var prog = computeProgress(state);

      if (passed) {
        if (prog.passedModules === prog.totalModules || (mode === "it-exam" && prog.certificateUnlocked && pct >= 80)) {
          playSound("course_complete");
          announce("Congratulations! You passed with " + pct + "% and earned course completion honors!", "success");
        } else {
          playSound("module_complete");
          announce("Congratulations! You passed " + session.examLabel + " with " + pct + "%!", "success");
        }
      } else {
        playSound("wrong");
        announce("You scored " + pct + "% (" + session.correctCount + " of " + total + "). Review and try again for " + passThreshold + "% or higher.", "warn");
      }

      main.appendChild(el("section", { class: "card" }, [
        el("span", { class: passed ? "badge done" : "badge", text: passed ? "Passed!" : "Keep Practicing" }),
        el("h2", { text: session.examLabel + " Complete" }),
        el("p", { text: "Score: " + session.correctCount + " out of " + total + " (" + pct + "%)." }),
        el("p", { text: passed ? "Great work! Your progress has been saved." : "Review the lectures or flashcards and retake this quiz anytime." }),
        el("div", { class: "btn-row" }, [
          el("button", {
            type: "button",
            class: "btn-primary",
            text: "Retake",
            onClick: function () {
              session.qIndex = 0;
              session.correctCount = 0;
              session.answered = false;
              session.lastResult = null;
              render();
            }
          }),
          el("button", {
            type: "button",
            class: "btn-secondary",
            text: mode === "module-quiz" ? "Back to Module" : "Back to IT Exam Menu",
            onClick: function () {
              session.mode = null;
              session.moduleSubView = mode === "module-quiz" ? "detail" : "list";
              render();
            }
          })
        ])
      ]));
      return;
    }

    var q = session.questions[session.qIndex];
    var card = el("section", { class: "card" }, [
      el("span", { class: "badge", text: session.examLabel + " • Question " + (session.qIndex + 1) + " of " + total }),
      el("h2", { text: q.q }),
      el("div", { class: "btn-row", style: "margin-bottom:8px;" }, [
        el("button", {
          type: "button",
          class: "btn-secondary",
          text: "Read Question Aloud",
          onClick: function () {
            speakText("Question " + (session.qIndex + 1) + ": " + q.q + ". Choices: " + q.choices.map(function (c, idx) { return (idx + 1) + ", " + c; }).join(". "));
          }
        })
      ])
    ]);

    var list = el("div", { class: "choice-list" });
    q.choices.forEach(function (choice, i) {
      var cls = "choice-btn";
      if (session.answered) {
        if (i === q.answer) cls += " btn-success";
        else if (session.lastResult && session.lastResult.chosen === i) cls += " btn-secondary";
      }
      var btn = el("button", {
        type: "button",
        class: cls,
        text: (i + 1) + ". " + choice,
        onClick: function () {
          if (session.answered) return;
          session.answered = true;
          var ok = i === q.answer;
          if (ok) {
            session.correctCount++;
            playSound("correct");
            announce("Correct! " + q.explain, "success");
          } else {
            playSound("wrong");
            announce("Not quite. The right answer is " + (q.answer + 1) + ": " + q.choices[q.answer] + ". " + q.explain, "error");
          }
          session.lastResult = { chosen: i, ok: ok };
          render();
        }
      });
      if (session.answered) btn.disabled = true;
      list.appendChild(btn);
    });
    card.appendChild(list);

    if (session.answered) {
      card.appendChild(el("div", { class: session.lastResult.ok ? "banner success" : "banner warn" }, [
        document.createTextNode((session.lastResult.ok ? "Correct! " : "Correct answer: " + q.choices[q.answer] + ". ") + q.explain)
      ]));
      card.appendChild(el("div", { class: "btn-row" }, [
        el("button", {
          type: "button",
          class: "btn-primary",
          text: session.qIndex + 1 < total ? "Next Question" : "Finish & See Score",
          onClick: function () {
            session.qIndex++;
            session.answered = false;
            session.lastResult = null;
            render();
          }
        })
      ]));
    }

    main.appendChild(card);
  }

  function renderTools(main) {
    var tabs = el("div", { class: "btn-row", style: "margin-bottom:14px;" }, [
      el("button", { type: "button", class: state.toolTab === "translator" ? "btn-primary" : "btn-secondary", text: "Windows to Linux & Sona Translator", onClick: function () { state.toolTab = "translator"; saveState(); playSound("nav"); render(); } }),
      el("button", { type: "button", class: state.toolTab === "lab" ? "btn-primary" : "btn-secondary", text: "Command Lab (" + LAB_TASKS.length + " Tasks)", onClick: function () { state.toolTab = "lab"; saveState(); playSound("nav"); render(); } }),
      el("button", { type: "button", class: state.toolTab === "cards" ? "btn-primary" : "btn-secondary", text: "Study Flashcards (" + FLASHCARDS.length + ")", onClick: function () { state.toolTab = "cards"; saveState(); playSound("nav"); render(); } })
    ]);
    main.appendChild(tabs);

    if (state.toolTab === "translator") renderTranslatorTool(main);
    else if (state.toolTab === "lab") renderLabTool(main);
    else renderFlashcardsTool(main);
  }

  function renderTranslatorTool(main) {
    var cats = ["all"];
    TRANSLATOR_ITEMS.forEach(function (it) {
      if (cats.indexOf(it.category) === -1) cats.push(it.category);
    });

    main.appendChild(el("section", { class: "card" }, [
      el("h2", { text: "Windows to Linux & Sona Side-by-Side Translator" }),
      el("p", { text: "Find how any Windows workflow maps to standard Linux and Sona OS." }),
      (function () {
        var bar = el("div", { class: "filter-bar" });
        var sel = el("select", { "aria-label": "Filter translator category" }, cats.map(function (c) {
          return el("option", { value: c, text: c === "all" ? "All Categories" : c });
        }));
        sel.value = state.translatorCat;
        sel.addEventListener("change", function () { state.translatorCat = sel.value; saveState(); render(); });
        var inp = el("input", { type: "search", placeholder: "Search task or command (e.g., wifi, disk, speech)...", "aria-label": "Search translator", value: state.translatorQuery });
        inp.addEventListener("input", function () { state.translatorQuery = inp.value; saveState(); renderTranslatorList(); });
        bar.appendChild(sel);
        bar.appendChild(inp);
        return bar;
      })()
    ]));
    main.appendChild(el("div", { id: "translator-list", class: "grid" }));
    renderTranslatorList();
  }

  function renderTranslatorList() {
    var wrap = document.getElementById("translator-list");
    if (!wrap) return;
    wrap.innerHTML = "";
    var q = (state.translatorQuery || "").trim().toLowerCase();
    var items = TRANSLATOR_ITEMS.filter(function (it) {
      if (state.translatorCat !== "all" && it.category !== state.translatorCat) return false;
      if (q) {
        var hay = (it.task + " " + it.windows + " " + it.linux + " " + it.sona + " " + it.tip).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
    items.forEach(function (it) {
      var practiced = !!state.practicedTranslator[it.id];
      wrap.appendChild(el("article", { class: "card" }, [
        el("span", { class: practiced ? "badge done" : "badge", text: it.category }),
        el("h3", { text: it.task }),
        el("div", { class: "code-box" }, [
          el("div", { text: "Windows: " + it.windows }),
          el("div", { text: "Linux: " + it.linux }),
          el("div", { text: "Sona OS: " + it.sona })
        ]),
        el("p", { text: "Tip: " + it.tip }),
        el("button", {
          type: "button",
          class: practiced ? "btn-success" : "btn-secondary",
          text: practiced ? "Practiced" : "Mark Practiced",
          onClick: function () {
            state.practicedTranslator[it.id] = true;
            saveState();
            playSound("task_complete");
            announce("Marked \"" + it.task + "\" practiced!", "success");
            renderTranslatorList();
          }
        })
      ]));
    });
  }

  function renderLabTool(main) {
    var idx = Math.max(0, Math.min(LAB_TASKS.length - 1, state.labIndex || 0));
    var task = LAB_TASKS[idx];
    var done = !!state.completedLabs[task.id];

    var picker = el("div", { class: "btn-row", style: "margin-bottom:14px;" });
    LAB_TASKS.forEach(function (t, i) {
      var d = !!state.completedLabs[t.id];
      picker.appendChild(el("button", {
        type: "button",
        class: i === idx ? "btn-primary" : (d ? "btn-success" : "btn-secondary"),
        text: (i + 1) + (d ? " Done" : ""),
        "aria-label": "Lab " + (i + 1) + ": " + t.title + (d ? " completed" : ""),
        onClick: function () { state.labIndex = i; saveState(); playSound("nav"); render(); }
      }));
    });
    main.appendChild(picker);

    var cmdInput = el("input", { type: "text", placeholder: "Type the exact command here...", "aria-label": "Command input" });
    function completeLab(ok, msg) {
      if (ok) {
        state.completedLabs[task.id] = true;
        saveState();
        updateProgressHeader();
        var prog = computeProgress(state);
        if (prog.percent === 100) {
          playSound("course_complete");
          announce("Congratulations! Lab complete and you reached 100% course completion!", "success");
        } else {
          playSound("task_complete");
          announce("Great job! Command accepted: " + task.explain, "success");
        }
        render();
      } else {
        playSound("wrong");
        announce(msg || "Not quite. Try the hint or pick one of the command choices below.", "error");
      }
    }

    var card = el("section", { class: "card" }, [
      el("span", { class: done ? "badge done" : "badge", text: "Task " + (idx + 1) + " of " + LAB_TASKS.length + " • " + task.os + " (" + task.level + ")" }),
      el("h2", { text: task.title }),
      el("p", { text: task.scenario }),
      cmdInput,
      el("div", { class: "btn-row" }, [
        el("button", {
          type: "button",
          class: "btn-primary",
          text: "Check Typed Command",
          onClick: function () {
            completeLab(checkLabCommand(task, cmdInput.value));
          }
        }),
        el("button", {
          type: "button",
          class: "btn-secondary",
          text: "Show Hint",
          onClick: function () {
            announce("Hint: " + task.hint, "warn");
          }
        })
      ]),
      el("h3", { text: "Or Select the Right Command (Accessible Quick Pick)" })
    ]);

    var cl = el("div", { class: "choice-list" });
    task.choices.forEach(function (ch, i) {
      cl.appendChild(el("button", {
        type: "button",
        class: "choice-btn",
        text: (i + 1) + ". " + ch,
        onClick: function () {
          completeLab(i === task.answer);
        }
      }));
    });
    card.appendChild(cl);
    if (done) {
      card.appendChild(el("div", { class: "banner success", text: "Completed: " + task.explain }));
    }
    main.appendChild(card);
  }

  function renderFlashcardsTool(main) {
    var decks = ["All"];
    FLASHCARDS.forEach(function (c) {
      if (decks.indexOf(c.deck) === -1) decks.push(c.deck);
    });
    var cards = FLASHCARDS.filter(function (c) {
      return state.deckName === "All" || c.deck === state.deckName;
    });
    var idx = Math.max(0, Math.min(cards.length - 1, state.cardIndex || 0));
    var card = cards[idx];

    var sel = el("select", { "aria-label": "Choose flashcard deck" }, decks.map(function (d) {
      return el("option", { value: d, text: d === "All" ? "All Decks (" + FLASHCARDS.length + " cards)" : d });
    }));
    sel.value = state.deckName;
    sel.addEventListener("change", function () {
      state.deckName = sel.value;
      state.cardIndex = 0;
      state.cardFlipped = false;
      saveState();
      render();
    });

    main.appendChild(el("section", { class: "card" }, [
      el("h2", { text: "Study Flashcards" }),
      sel,
      el("p", { text: "Card " + (idx + 1) + " of " + cards.length + " • Deck: " + card.deck }),
      el("div", { class: "flashcard-face", tabindex: "0", "aria-label": (state.cardFlipped ? "Answer: " + card.back : "Question: " + card.front) }, [
        document.createTextNode(state.cardFlipped ? card.back : card.front)
      ]),
      el("div", { class: "btn-row" }, [
        el("button", {
          type: "button",
          class: "btn-primary",
          text: state.cardFlipped ? "Show Front" : "Flip Card",
          onClick: function () {
            state.cardFlipped = !state.cardFlipped;
            saveState();
            playSound("nav");
            render();
          }
        }),
        el("button", {
          type: "button",
          class: "btn-secondary",
          text: "Read Card Aloud",
          onClick: function () {
            speakText(state.cardFlipped ? card.back : card.front);
          }
        }),
        el("button", {
          type: "button",
          class: "btn-secondary",
          text: "Previous",
          onClick: function () {
            state.cardIndex = (idx - 1 + cards.length) % cards.length;
            state.cardFlipped = false;
            saveState();
            render();
          }
        }),
        el("button", {
          type: "button",
          class: "btn-success",
          text: idx + 1 < cards.length ? "Got It — Next Card" : "Finish Deck!",
          onClick: function () {
            if (idx + 1 >= cards.length) {
              if (state.deckName === "All") {
                decks.slice(1).forEach(function (dn) { state.completedDecks[dn] = true; });
              } else {
                state.completedDecks[state.deckName] = true;
              }
              state.cardIndex = 0;
              state.cardFlipped = false;
              saveState();
              updateProgressHeader();
              playSound("task_complete");
              announce("Congratulations! You completed the " + state.deckName + " flashcard deck!", "success");
              render();
            } else {
              state.cardIndex = idx + 1;
              state.cardFlipped = false;
              saveState();
              playSound("correct");
              render();
            }
          }
        })
      ])
    ]));
    renderMatching(main);
  }

  function renderExam(main) {
    if (session.mode === "it-exam" && session.questions.length > 0) {
      renderQuizSession(main, "it-exam");
      return;
    }
    var topics = [];
    IT_QUESTIONS.forEach(function (q) {
      if (topics.indexOf(q.topic) === -1) topics.push(q.topic);
    });

    main.appendChild(el("section", { class: "card" }, [
      el("h2", { text: "IT Certification & Support Practice Exam" }),
      el("p", { text: "Test your knowledge across Hardware & UEFI, Windows IT Support, Linux & Sona Admin, Networking, and Security. Best IT Exam score: " + (state.itBestScore || 0) + "%." }),
      el("div", { class: "btn-row" }, [
        el("button", {
          type: "button",
          class: "btn-primary",
          text: "Full 30-Question IT Pro Exam",
          onClick: function () { startITExam("Full 30-Question IT Pro Exam", IT_QUESTIONS.slice()); }
        }),
        el("button", {
          type: "button",
          class: "btn-secondary",
          text: "Quick 10-Question IT Drill",
          onClick: function () {
            var mix = [];
            topics.forEach(function (t) {
              var list = IT_QUESTIONS.filter(function (q) { return q.topic === t; });
              mix.push(list[0], list[list.length - 1]);
            });
            startITExam("Quick 10-Question IT Drill", mix.slice(0, 10));
          }
        })
      ])
    ]));

    var grid = el("div", { class: "grid" });
    topics.forEach(function (t) {
      var qs = IT_QUESTIONS.filter(function (q) { return q.topic === t; });
      grid.appendChild(el("section", { class: "card" }, [
        el("h3", { text: t }),
        el("p", { text: qs.length + " IT questions from basic to IT Pro." }),
        el("button", {
          type: "button",
          class: "btn-secondary",
          text: "Practice " + t,
          onClick: function () { startITExam("Topic Drill: " + t, qs); }
        })
      ]));
    });
    main.appendChild(grid);
  }

  function renderProgress(main) {
    var p = computeProgress(state);
    var nameInput = el("input", { type: "text", value: state.learnerName || "Josh", "aria-label": "Learner name for certificate" });
    nameInput.addEventListener("input", function () {
      state.learnerName = nameInput.value;
      saveState();
    });

    main.appendChild(el("section", { class: "card" }, [
      el("h2", { text: "Course Progress & Certificate" }),
      el("p", { text: "Overall progress: " + p.percent + "% (" + p.doneTasks + " of " + p.totalTasks + " tasks complete)." }),
      el("ul", {}, [
        el("li", { text: "Lectures completed: " + p.completedLectures + " of " + p.totalLectures }),
        el("li", { text: "Module quizzes passed (70%+): " + p.passedModules + " of " + p.totalModules }),
        el("li", { text: "Command Lab challenges solved: " + p.completedLabs + " of " + p.totalLabs }),
        el("li", { text: "Flashcard decks completed: " + p.completedDecks + " of " + p.totalDecks }),
        el("li", { text: "Best IT Exam score: " + p.itBestScore + "%" })
      ])
    ]));

    var certCard = el("section", { class: "card" }, [
      el("span", { class: p.certificateUnlocked ? "badge done" : "badge", text: p.certificateUnlocked ? "Unlocked" : "Pass all " + MODULES.length + " modules OR 80%+ progress + 80%+ IT Exam" }),
      el("h3", { text: p.certificateUnlocked ? "Certificate of Completion — " + (state.learnerName || "Graduate") : "Certificate Locked" }),
      el("p", { text: p.certificateUnlocked ? "Congratulations! " + (state.learnerName || "You") + " mastered Basic-to-Advanced Windows, Linux (Sona OS), and IT Administration in Sona Computer Academy." : "Keep finishing lectures, Command Lab exercises, and module quizzes to unlock your completion certificate." }),
      el("label", { text: "Name on Certificate:" }),
      nameInput,
      el("div", { class: "btn-row" }, [
        el("button", {
          type: "button",
          class: "btn-primary",
          text: p.certificateUnlocked ? "Play Graduation Fanfare!" : "Test Fanfare Preview",
          onClick: function () {
            playSound("course_complete");
            announce(p.certificateUnlocked ? "Congratulations graduate " + (state.learnerName || "") + "!" : "Keep going—you are at " + p.percent + "% progress!", "success");
          }
        })
      ])
    ]);
    main.appendChild(certCard);

    var all = computeAchievements(state);
    var ordered = all.filter(function (a) { return a.earned; }).concat(all.filter(function (a) { return !a.earned; }));
    main.appendChild(el("section", { class: "card", "aria-labelledby": "ach-title" }, [
      el("h2", { id: "ach-title", text: "Achievements" }),
      el("p", { id: "ach-summary", text: achievementSummary(state) }),
      el("ul", { id: "ach-list", class: "ach-list" }, ordered.map(function (a) {
        return el("li", { class: a.earned ? "ach earned" : "ach" }, [
          el("span", { class: a.earned ? "badge done" : "badge", text: a.earned ? "Earned" : "Not yet" }),
          el("span", { text: " " + achievementLine(a).replace(/^(Earned|Not yet): /, "") })
        ]);
      }))
    ]));
  }

  function renderSettings(main) {
    var card = el("section", { class: "card" }, [
      el("h2", { text: "Display, Audio & Accessibility Settings" }),
      el("p", { text: "Tune colors, text size, congratulatory sound volume, and read-aloud speed for blind or sighted comfort." }),
      el("h3", { text: "Color Theme" }),
      el("div", { class: "btn-row" }, [
        el("button", { type: "button", class: state.settings.theme === "light" ? "btn-primary" : "btn-secondary", text: "Light", onClick: function () { state.settings.theme = "light"; saveState(); applyAppearance(); render(); } }),
        el("button", { type: "button", class: state.settings.theme === "dark" ? "btn-primary" : "btn-secondary", text: "Dark", onClick: function () { state.settings.theme = "dark"; saveState(); applyAppearance(); render(); } }),
        el("button", { type: "button", class: state.settings.theme === "contrast" ? "btn-primary" : "btn-secondary", text: "High Contrast", onClick: function () { state.settings.theme = "contrast"; saveState(); applyAppearance(); render(); } })
      ]),
      el("h3", { text: "Text Size" }),
      el("div", { class: "btn-row" }, [
        el("button", { type: "button", class: state.settings.size === "normal" ? "btn-primary" : "btn-secondary", text: "Normal", onClick: function () { state.settings.size = "normal"; saveState(); applyAppearance(); render(); } }),
        el("button", { type: "button", class: state.settings.size === "large" ? "btn-primary" : "btn-secondary", text: "Large", onClick: function () { state.settings.size = "large"; saveState(); applyAppearance(); render(); } }),
        el("button", { type: "button", class: state.settings.size === "xlarge" ? "btn-primary" : "btn-secondary", text: "Extra Large", onClick: function () { state.settings.size = "xlarge"; saveState(); applyAppearance(); render(); } })
      ]),
      el("h3", { text: "Congratulatory Sound Effects" }),
      el("div", { class: "btn-row" }, [
        el("button", {
          type: "button",
          class: state.settings.sounds ? "btn-success" : "btn-secondary",
          text: state.settings.sounds ? "Sounds: ON" : "Sounds: OFF",
          onClick: function () {
            state.settings.sounds = !state.settings.sounds;
            saveState();
            if (state.settings.sounds) playSound("task_complete");
            render();
          }
        }),
        el("button", {
          type: "button",
          class: "btn-primary",
          text: "Test Congratulatory Sound",
          onClick: function () {
            playSound("module_complete");
            announce("Playing congratulatory fanfare!", "success");
          }
        })
      ]),
      (function () {
        var row = el("div", { class: "range-row" });
        var lbl = el("label", { for: "vol-range", text: "Sound Volume (" + state.settings.volume + "%):" });
        var rng = el("input", { id: "vol-range", type: "range", min: "10", max: "100", step: "5", value: String(state.settings.volume) });
        rng.addEventListener("input", function () {
          state.settings.volume = Number(rng.value);
          lbl.textContent = "Sound Volume (" + state.settings.volume + "%):";
          saveState();
        });
        row.appendChild(lbl);
        row.appendChild(rng);
        return row;
      })(),
      (function () {
        var row = el("div", { class: "range-row" });
        var lbl = el("label", { for: "rate-range", text: "Read Aloud Speed (" + state.settings.rate.toFixed(1) + "x):" });
        var rng = el("input", { id: "rate-range", type: "range", min: "0.7", max: "1.8", step: "0.1", value: String(state.settings.rate) });
        rng.addEventListener("input", function () {
          state.settings.rate = Number(rng.value);
          lbl.textContent = "Read Aloud Speed (" + state.settings.rate.toFixed(1) + "x):";
          saveState();
        });
        row.appendChild(lbl);
        row.appendChild(rng);
        return row;
      })(),
      el("h3", { text: "Sign In and Save Progress" }),
      el("p", { text: state.current
        ? "Signed in as " + state.current + ". Progress saves by itself. Last saved: " + spokenTime(state.lastSaved) + "."
        : "You are learning as a guest, so your progress is not saved yet." }),
      (function () {
        var wrap = el("div", {});
        [
          ["askAtStart", "Ask who is learning each time the app opens", "Good for a shared device. The app opens on Sign In with nobody signed in."],
          ["remindGuest", "Remind me to sign in when I learn as a guest", "The first time a guest finishes something, the app says that it is not saved yet."],
          ["sayWhenSaved", "Say \"Progress saved\" after each automatic save", "Progress always saves by itself after every lecture, quiz, lab and flashcard deck. This only tells you when it happens."]
        ].forEach(function (opt) {
          var id = "set-" + opt[0];
          var box = el("input", { type: "checkbox", id: id, "aria-describedby": id + "-help" });
          box.checked = state.settings[opt[0]] !== false && !!state.settings[opt[0]];
          box.addEventListener("change", function () {
            state.settings[opt[0]] = box.checked;
            if (opt[0] === "remindGuest") saveWatch.guestReminded = false;
            saveState();
            announce(opt[1] + (box.checked ? ": on." : ": off."));
          });
          wrap.appendChild(el("div", { class: "check-row" }, [
            box,
            el("label", { for: id, text: opt[1] }),
            el("p", { id: id + "-help", class: "help-text", text: opt[2] })
          ]));
        });
        return wrap;
      })(),
      el("div", { class: "btn-row" }, [
        el("button", { type: "button", class: "btn-primary", text: "Open Sign In and Save", onClick: function () { switchView("account"); } })
      ]),
      el("h3", { text: "Reset Progress" }),
      el("button", {
        type: "button",
        class: "btn-secondary",
        text: "Reset Saved Progress",
        onClick: function () {
          var who = state.current || "the guest";
          if (window.confirm("Reset all completed lectures, labs, flashcards, and quiz scores for " + who + "? Other learners are not changed.")) {
            applyProgress(state, newProgress(state.current || ""), state.current || "");
            saveState();
            applyAppearance();
            updateProgressHeader();
            render();
            announce("Saved progress for " + who + " was reset.", "warn");
          }
        }
      })
    ]);
    main.appendChild(card);
  }

  // ---- Keyboard: Key Explorer, Guided Keyboard Tour, Typing Practice ----
  var kb = { mode: null, escAt: 0, tourIdx: 0, drillId: TYPING_DRILLS[0].id, drillStart: 0, result: "" };

  function kbSay(text, tone, sound) {
    var info = document.getElementById("kb-info");
    if (info) info.textContent = text;
    announce(text, tone);
    if (sound) playSound(sound);
    if (state.settings.keyVoice) speakText(text);
  }

  function kbFound(k) {
    if (!k) return;
    state.keysFound = state.keysFound || {};
    if (!state.keysFound[k.id]) { state.keysFound[k.id] = true; saveState(); }
  }

  function kbTourText() {
    var found = state.keysFound || {};
    var count = KEYS.filter(function (k) { return found[k.id]; }).length;
    var next = -1;
    for (var i = 0; i < TOUR_ORDER.length; i++) { if (!found[TOUR_ORDER[i]]) { next = i; break; } }
    return "You have found " + count + " of " + KEYS.length + " keys. " +
      (next === -1 ? "You found every key. Start the tour over to practice again." : "The tour continues with " + getKey(TOUR_ORDER[next]).name + ".");
  }

  function kbStart(mode, over) {
    kb.mode = mode;
    kb.escAt = 0;
    var cap = document.getElementById("kb-capture");
    if (cap) cap.focus();
    if (mode === "tour") {
      var found = state.keysFound || {};
      kb.tourIdx = 0;
      if (!over) { for (var i = 0; i < TOUR_ORDER.length; i++) { if (!found[TOUR_ORDER[i]]) { kb.tourIdx = i; break; } } }
      kbSay("Guided Keyboard Tour. I will name each key and where it is; press it to go on. Press Escape then Space to skip a key, or Escape twice to stop. " + tourPrompt(kb.tourIdx), "", "nav");
    } else {
      kbSay("Key Explorer is on. Press any key to hear about it. Press Escape twice to stop.", "", "nav");
    }
  }

  function kbStop(msg) {
    var was = kb.mode;
    kb.mode = null;
    saveState();
    var t = document.getElementById("kb-tour-status");
    if (t) t.textContent = kbTourText();
    kbSay(msg || (was === "tour" ? "Guided Tour stopped. Your place is saved; press Start Guided Tour to go on." : "Key Explorer stopped."), "", "nav");
    var b = document.getElementById(was === "tour" ? "kb-btn-tour" : "kb-btn-explore");
    if (b) b.focus();
  }

  function kbTourNext(before, sound) {
    kb.tourIdx++;
    var t = document.getElementById("kb-tour-status");
    if (kb.tourIdx >= TOUR_ORDER.length) {
      kb.mode = null;
      saveState();
      if (t) t.textContent = kbTourText();
      kbSay(before + "You finished the Guided Keyboard Tour and met every key on the keyboard. Well done!", "success", "course_complete");
      return;
    }
    if (t) t.textContent = kbTourText();
    kbSay(before + tourPrompt(kb.tourIdx), "", sound || "nav");
  }

  function modsText(ev, k) {
    if (!k || k.group === "modifiers" || /shift|caps/.test(k.id)) return "";
    var parts = [];
    if (ev.ctrlKey) parts.push("Control");
    if (ev.altKey) parts.push("Alt");
    if (ev.shiftKey) parts.push("Shift");
    return parts.length ? "You held " + parts.join(" and ") + " with it. " : "";
  }

  function kbKey(ev) {
    if (!kb.mode) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (ev.repeat) return;
    var k = findKeyByCode(ev.code);
    var isEsc = !!k && k.id === "key-escape";
    var now = Date.now();
    if (kb.mode === "explore") {
      if (isEsc && kb.escAt && now - kb.escAt < 2000) { kb.escAt = 0; kbStop(); return; }
      kb.escAt = isEsc ? now : 0;
      kbFound(k);
      kbSay(modsText(ev, k) + describeKey(k) + (isEsc ? " Press Escape again to stop the Key Explorer." : ""), "", "nav");
      return;
    }
    var target = getKey(TOUR_ORDER[kb.tourIdx]);
    if (kb.escAt) {
      kb.escAt = 0;
      if (isEsc) { kbStop(); return; }
      if (k && k.id === "key-space") { kbTourNext("Skipped " + target.name + ". "); return; }
    }
    if (k && k.id === target.id) {
      kbFound(k);
      kbTourNext("Yes, that is " + k.name + ". " + k.does + " " + k.why + " ", "correct");
      return;
    }
    if (isEsc) {
      kb.escAt = now;
      kbSay("Escape. Press Escape again to stop the tour, or Space to skip " + target.name + ". Any other key goes on.", "", "nav");
      return;
    }
    kbSay("That was " + (k ? k.name : "a key that is not in the guide") + ". Try again: find " + target.name + ". " + target.where, "warn", "wrong");
  }

  function renderKeyboard(main) {
    var found = state.keysFound || {};
    var cap = el("div", {
      id: "kb-capture", class: "kb-capture", tabindex: "0", role: "application",
      "aria-label": "Key area. While the Key Explorer or the Guided Tour is on, press keys here. Press Escape twice to stop.",
      "aria-describedby": "kb-info"
    }, [el("p", { id: "kb-info", text: kb.mode ? "Press a key." : "Start the Key Explorer or the Guided Tour, then press keys here." })]);
    cap.addEventListener("keydown", kbKey);

    var voice = el("input", { type: "checkbox", id: "kb-voice" });
    voice.checked = !!state.settings.keyVoice;
    voice.addEventListener("change", function () { state.settings.keyVoice = voice.checked; saveState(); announce("App voice " + (voice.checked ? "on." : "off.")); });

    main.appendChild(el("section", { class: "card" }, [
      el("h2", { text: "Keyboard: Hear Every Key and Practice Typing" }),
      el("p", { text: "This page goes with the Typing and Keyboard Course. While the Key Explorer or the Guided Tour is on, the key area hears every key, so Tab does not move away. Press Escape twice to stop. Your screen reader may say the key too, and it may keep a few keys, like Insert, for itself. Some keys, like the Windows key, may be taken by the system. Keys are described for a standard US keyboard." }),
      el("div", { class: "check-row" }, [voice, el("label", { for: "kb-voice", text: "Also speak with the app's own voice (turn this on if you do not use a screen reader)" })]),
      cap
    ]));

    main.appendChild(el("section", { class: "card" }, [
      el("h3", { text: "Key Explorer" }),
      el("p", { text: "Press any key to hear its name, where it is, what it does, and why it matters." }),
      el("div", { class: "btn-row" }, [el("button", { type: "button", id: "kb-btn-explore", class: "btn-primary", text: "Start Key Explorer", onClick: function () { kbStart("explore"); } })])
    ]));

    main.appendChild(el("section", { class: "card" }, [
      el("h3", { text: "Guided Keyboard Tour" }),
      el("p", { id: "kb-tour-status", text: kbTourText() }),
      el("div", { class: "btn-row" }, [
        el("button", { type: "button", id: "kb-btn-tour", class: "btn-primary", text: "Start Guided Tour", onClick: function () { kbStart("tour", false); } }),
        el("button", { type: "button", class: "btn-secondary", text: "Start the Tour Over", onClick: function () { kbStart("tour", true); } })
      ])
    ]));

    var drill = getDrill(kb.drillId) || TYPING_DRILLS[0];
    var set = practiceSetOf(drill.id) || PRACTICE_SETS[0];
    var scores = state.typingScores || {};
    var setSel = el("select", { id: "kb-set" }, PRACTICE_SETS.map(function (st) {
      var done = st.items.filter(function (d) { return scores[d.id] && scores[d.id].accuracy >= 90; }).length;
      return el("option", { value: st.id, text: st.name + ", " + done + " of " + st.items.length + " done" });
    }));
    setSel.value = set.id;
    setSel.addEventListener("change", function () {
      kb.drillId = getPracticeSet(setSel.value).items[0].id; kb.result = ""; kb.drillStart = 0;
      render(); focusId("kb-set");
    });
    var sel = el("select", { id: "kb-drill" }, set.items.map(function (d) {
      var best = scores[d.id];
      return el("option", { value: d.id, text: (set.id === "warmup" ? d.title + " (" + d.level + ")" : d.title + ": " + d.text) + (best ? ", best " + best.accuracy + "%, " + best.wpm + " words a minute" : "") });
    }));
    sel.value = drill.id;
    sel.addEventListener("change", function () { kb.drillId = sel.value; kb.result = ""; kb.drillStart = 0; render(); focusId("kb-drill"); });
    var input = el("input", { type: "text", id: "kb-typed", autocomplete: "off", autocapitalize: "off", spellcheck: "false", "aria-describedby": "kb-line kb-guide" });
    input.addEventListener("input", function () { if (!kb.drillStart && input.value) kb.drillStart = Date.now(); });
    var check = function () {
      if (!input.value.trim()) { kbSay("Type the line first. Press Hear the Line to hear it again.", "warn", "wrong"); input.focus(); return; }
      var secs = kb.drillStart ? (Date.now() - kb.drillStart) / 1000 : 1;
      var r = scoreTyping(drill.text, input.value, secs);
      state.typingScores = state.typingScores || {};
      var old = state.typingScores[drill.id];
      state.typingScores[drill.id] = betterTyping(old, { wpm: r.wpm, accuracy: r.accuracy });
      var best = state.typingScores[drill.id];
      var newBest = !old || best.accuracy !== old.accuracy || best.wpm !== old.wpm;
      saveState();
      kb.result = typingFeedback(drill.text, input.value, r) + (newBest ? " That is your best on this lesson." : "");
      kb.drillStart = 0;
      render();
      focusId("kb-typed");
      kbSay(kb.result, r.accuracy >= 90 ? "success" : "warn", r.perfect ? "task_complete" : (r.accuracy >= 90 ? "correct" : "wrong"));
    };
    input.addEventListener("keydown", function (ev) { if (ev.key === "Enter") { ev.preventDefault(); check(); } });
    var say = function (text) { speakText(text); announce(text); input.focus(); };

    main.appendChild(el("section", { class: "card" }, [
      el("h3", { text: "Typing Practice and Sentence Lessons" }),
      el("p", { text: "Start with the warm-up drills, then work through 110 sentence lessons in 11 stages, from simple sentences to compound, complex, and compound-complex sentences, quotations, and web symbols. Every lesson tells you what each punctuation mark is and where its key is." }),
      el("div", { class: "field-row" }, [el("label", { for: "kb-set", text: "Lessons:" }), setSel]),
      el("p", { id: "kb-set-about", text: set.about }),
      el("div", { class: "field-row" }, [el("label", { for: "kb-drill", text: "Lesson:" }), sel]),
      el("p", { id: "kb-line", class: "code-box", text: "Line to type: " + drill.text }),
      el("p", { id: "kb-guide", class: "kb-guide", text: drill.guide }),
      el("div", { class: "field-row" }, [el("label", { for: "kb-typed", text: "Type the line here, then press Enter:" }), input]),
      el("div", { class: "btn-row" }, [
        el("button", { type: "button", class: "btn-secondary", text: "Hear the Line", onClick: function () { say("Type: " + drill.spoken + ". " + drill.guide); } }),
        el("button", { type: "button", class: "btn-secondary", text: "Hear the Punctuation", onClick: function () { say(drill.guide); } }),
        el("button", { type: "button", class: "btn-primary", text: "Check My Typing", onClick: check }),
        el("button", { type: "button", class: "btn-secondary", text: "Next Lesson", onClick: function () {
          var next = nextPracticeItem(drill.id);
          var newSet = practiceSetOf(next.id) !== set;
          kb.drillId = next.id; kb.result = ""; kb.drillStart = 0;
          render(); focusId("kb-typed");
          announce((newSet ? "Next: " + practiceSetOf(next.id).name + ". " + practiceSetOf(next.id).about + " " : "") + "Type: " + next.spoken + ". " + next.guide);
        } })
      ]),
      kb.result ? el("p", { id: "kb-result", class: "banner", text: kb.result }) : null
    ]));

    renderTypingQuiz(main);
    renderTypingAchievements(main);
  }

  function renderTypingAchievements(main) {
    main.appendChild(el("section", { class: "card", "aria-labelledby": "tach-title" }, [
      el("h3", { id: "tach-title", text: "Typing Course Achievements" }),
      el("p", { id: "tach-summary", text: achievementSummary(state, "typing") }),
      el("ul", { id: "tach-list", class: "ach-list" }, courseAchievements(state, "typing").map(function (a) {
        return el("li", { class: a.earned ? "ach earned" : "ach" }, [
          el("span", { class: a.earned ? "badge done" : "badge", text: a.earned ? "Earned" : "Not yet" }),
          el("span", { text: " " + achievementLine(a).replace(/^(Earned|Not yet): /, "") })
        ]);
      }))
    ]));
  }

  // ---- Typing Quizzes ----
  var tq = { quizId: TYPING_QUIZZES[0].id, quiz: null, start: 0, hint: false, result: "" };

  function tqRoundPrompt() {
    var r = tq.quiz.rounds[tq.quiz.index];
    return "Round " + (tq.quiz.index + 1) + " of " + tq.quiz.rounds.length + ": " + r.prompt;
  }

  function tqSubmit(typed) {
    if (!tq.quiz || tq.quiz.index >= tq.quiz.rounds.length) return;
    var round = tq.quiz.rounds[tq.quiz.index];
    if (!String(typed).trim() && round.kind !== "key") { kbSay("Type your answer first. Press Hear Again to hear the round.", "warn", "wrong"); return; }
    if (!typed) return;
    var secs = tq.start ? (Date.now() - tq.start) / 1000 : 1;
    var res = gradeTypingRound(tq.quiz, typed, secs, tq.hint);
    tq.start = 0; tq.hint = false;
    var sound = res.correct ? (res.streak === 5 || res.streak === 10 ? "task_complete" : "correct") : "wrong";
    if (!res.done) {
      tq.result = res.message;
      render(); focusId("tq-answer");
      kbSay(res.message + " " + typingQuizRoundText(tq.quiz), res.correct ? "success" : "warn", sound);
      return;
    }
    var q = tq.quiz;
    var stars = quizStars(q.correct);
    state.typingQuizBest = state.typingQuizBest || {};
    var old = state.typingQuizBest[q.id];
    state.typingQuizBest[q.id] = betterQuiz(old, { score: q.score, stars: stars });
    var nb = state.typingQuizBest[q.id];
    var newBest = !old || nb.score !== old.score || nb.stars !== old.stars;
    saveState();
    tq.result = res.message + " " + typingQuizSummary(q) + (newBest ? " That is your best on this quiz." : "");
    tq.quiz = null;
    render(); focusId("tq-start");
    kbSay(tq.result, "success", stars === 3 ? "course_complete" : "module_complete");
  }

  function renderTypingQuiz(main) {
    var best = state.typingQuizBest || {};
    var sel = el("select", { id: "tq-select" }, TYPING_QUIZZES.map(function (q) {
      var b = best[q.id];
      return el("option", { value: q.id, text: q.name + (b ? ", best " + b.score + " points, " + b.stars + (b.stars === 1 ? " star" : " stars") : "") });
    }));
    sel.value = tq.quizId;
    sel.disabled = !!tq.quiz;
    sel.addEventListener("change", function () { tq.quizId = sel.value; tq.result = ""; render(); focusId("tq-select"); });
    var info = TYPING_QUIZZES.filter(function (q) { return q.id === tq.quizId; })[0];
    var kids = [
      el("h3", { text: "Typing Quizzes" }),
      el("p", { text: "Four quizzes of 10 rounds, from easy to expert. Earn points, speed bonuses, and streak bonuses, and up to three stars. There is no time limit. A hint costs half the points for that round." }),
      el("div", { class: "field-row" }, [el("label", { for: "tq-select", text: "Quiz:" }), sel]),
      el("p", { id: "tq-about", text: info.about })
    ];
    if (!tq.quiz) {
      kids.push(el("div", { class: "btn-row" }, [el("button", { type: "button", id: "tq-start", class: "btn-primary", text: "Start Quiz", onClick: function () {
        tq.quiz = makeTypingQuiz(tq.quizId); tq.start = 0; tq.hint = false; tq.result = "";
        render(); focusId("tq-answer");
        kbSay(info.name + ". " + info.about + " " + typingQuizRoundText(tq.quiz), "", "nav");
      } })]));
    } else {
      var input = el("input", { type: "text", id: "tq-answer", autocomplete: "off", autocapitalize: "off", spellcheck: "false", "aria-describedby": "tq-round" });
      input.addEventListener("input", function () {
        if (!tq.start && input.value) tq.start = Date.now();
        var r = tq.quiz && tq.quiz.rounds[tq.quiz.index];
        if (r && r.kind === "key" && input.value.length >= 1) tqSubmit(input.value);
      });
      input.addEventListener("keydown", function (ev) { if (ev.key === "Enter") { ev.preventDefault(); tqSubmit(input.value); } });
      kids.push(
        el("p", { id: "tq-round", class: "code-box", text: tqRoundPrompt() }),
        el("p", { id: "tq-score", text: "Score " + tq.quiz.score + ". Right so far: " + tq.quiz.correct + (tq.quiz.streak >= 2 ? ". Streak " + tq.quiz.streak : "") + "." }),
        el("div", { class: "field-row" }, [el("label", { for: "tq-answer", text: "Your answer:" }), input]),
        el("div", { class: "btn-row" }, [
          el("button", { type: "button", class: "btn-primary", text: "Check Answer", onClick: function () { tqSubmit(input.value); } }),
          el("button", { type: "button", class: "btn-secondary", text: "Hear Again", onClick: function () { kbSay(typingQuizRoundText(tq.quiz), ""); speakText(typingQuizRoundText(tq.quiz)); input.focus(); } }),
          el("button", { type: "button", class: "btn-secondary", text: "Hint", onClick: function () { tq.hint = true; kbSay("Hint: " + tq.quiz.rounds[tq.quiz.index].hint, "", "nav"); input.focus(); } }),
          el("button", { type: "button", class: "btn-secondary", text: "Stop Quiz", onClick: function () { tq.quiz = null; tq.result = "Quiz stopped. Press Start Quiz to try again."; render(); focusId("tq-start"); announce(tq.result); } })
        ])
      );
    }
    if (tq.result) kids.push(el("p", { id: "tq-result", class: "banner", text: tq.result }));
    main.appendChild(el("section", { class: "card" }, kids));
  }


  // ---- Matching Challenge (Flashcards) ----
  var mt = { course: LEVELS[0].id, size: "medium", round: null, result: "" };

  function mtSay(text, tone, sound) {
    announce(text, tone);
    if (sound) playSound(sound);
  }

  function mtChoose(answer) {
    var res = pickMatch(mt.round, answer);
    if (!res) return;
    if (!res.done) {
      mt.result = res.message;
      render();
      focusId(res.moved ? "mt-answer-0" : "mt-prompt");
      mtSay(res.message + " " + matchPromptText(mt.round), res.correct ? "success" : "warn", res.correct ? "correct" : "wrong");
      return;
    }
    var r = mt.round;
    var stars = matchStars(r);
    state.matchBest = state.matchBest || {};
    var old = state.matchBest[r.levelId];
    state.matchBest[r.levelId] = betterQuiz(old, { score: r.score, stars: stars });
    var nb = state.matchBest[r.levelId];
    var newBest = !old || nb.score !== old.score || nb.stars !== old.stars;
    saveState();
    mt.result = res.message + " " + matchSummary(r) + (newBest ? " That is your best for this course." : "");
    mt.round = null;
    render();
    focusId("mt-start");
    mtSay(mt.result, "success", stars === 3 ? "course_complete" : "module_complete");
  }

  function renderMatching(main) {
    var best = state.matchBest || {};
    var courseSel = el("select", { id: "mt-course" }, LEVELS.map(function (l) {
      var b = best[l.id];
      return el("option", { value: l.id, text: l.name + (b ? ", best " + b.score + " points, " + b.stars + (b.stars === 1 ? " star" : " stars") : "") });
    }));
    courseSel.value = mt.course;
    courseSel.disabled = !!mt.round;
    courseSel.addEventListener("change", function () { mt.course = courseSel.value; mt.result = ""; render(); focusId("mt-course"); });
    var sizeSel = el("select", { id: "mt-size" }, MATCH_SIZES.map(function (z) { return el("option", { value: z.id, text: z.name }); }));
    sizeSel.value = mt.size;
    sizeSel.disabled = !!mt.round;
    sizeSel.addEventListener("change", function () { mt.size = sizeSel.value; });
    var kids = [
      el("h2", { id: "mt-title", text: "Matching Challenge" }),
      el("p", { text: "Study for each course's quizzes by matching its quiz questions to their answers. A first-try match earns 10 points plus a streak bonus, a second try earns 5, and after two misses you see the right answer. No mistakes earns three stars." }),
      el("div", { class: "field-row" }, [el("label", { for: "mt-course", text: "Course:" }), courseSel]),
      el("div", { class: "field-row" }, [el("label", { for: "mt-size", text: "Level:" }), sizeSel])
    ];
    if (!mt.round) {
      kids.push(el("div", { class: "btn-row" }, [el("button", { type: "button", id: "mt-start", class: "btn-primary", text: "Start Matching", onClick: function () {
        mt.round = makeMatchRound(mt.course, mt.size); mt.result = "";
        render(); focusId("mt-answer-0");
        mtSay("Matching Challenge. " + matchPromptText(mt.round), "", "nav");
      } })]));
    } else {
      kids.push(el("p", { id: "mt-prompt", class: "code-box", tabindex: "-1", text: matchPromptText(mt.round) }));
      kids.push(el("p", { id: "mt-score", text: "Score " + mt.round.score + (mt.round.streak >= 2 ? ". Streak " + mt.round.streak : "") + "." }));
      kids.push(el("div", { class: "mt-answers", role: "group", "aria-labelledby": "mt-prompt" }, mt.round.answers.map(function (a, i) {
        return el("button", { type: "button", id: "mt-answer-" + i, class: "btn-secondary mt-answer", text: (i + 1) + ". " + a, onClick: function () { mtChoose(a); } });
      })));
      kids.push(el("div", { class: "btn-row" }, [el("button", { type: "button", class: "btn-secondary", text: "Stop Round", onClick: function () {
        mt.round = null; mt.result = "Round stopped. Press Start Matching to try again."; render(); focusId("mt-start"); announce(mt.result);
      } })]));
    }
    if (mt.result) kids.push(el("p", { id: "mt-result", class: "banner", text: mt.result }));
    main.appendChild(el("section", { class: "card", "aria-labelledby": "mt-title" }, kids));
  }

  // ---- Study Guide ----
  var studyCourseId = LEVELS[0].id;

  function renderStudyGuide(main) {
    var g = buildStudyGuide(studyCourseId);
    var sel = el("select", { id: "sg-course" }, LEVELS.map(function (l) { return el("option", { value: l.id, text: l.name }); }));
    sel.value = studyCourseId;
    sel.addEventListener("change", function () { studyCourseId = sel.value; render(); focusId("sg-course"); });
    main.appendChild(el("section", { class: "card" }, [
      el("h2", { text: "Study Guides" }),
      el("p", { text: "A study guide for every course: each module's summary, key points, commands to know, and every quiz question with its answer and why. Use headings to jump between modules, then practice with the Matching Challenge." }),
      el("div", { class: "field-row" }, [el("label", { for: "sg-course", text: "Course:" }), sel]),
      el("div", { class: "btn-row" }, [
        el("button", { type: "button", class: "btn-secondary", text: "Read Study Guide Aloud", onClick: function () { speakText(studyGuideText(studyCourseId)); announce("Reading the study guide aloud. Press Stop Speech to stop."); } }),
        el("button", { type: "button", class: "btn-primary", text: "Practice Matching for This Course", onClick: function () {
          mt.course = studyCourseId; mt.round = null; mt.result = "";
          state.toolTab = "cards"; switchView("tools");
          focusId("mt-start");
          announce("Matching Challenge for " + g.title.replace("Study Guide: ", "") + ". Choose a level and press Start Matching.");
        } })
      ])
    ]));
    var guide = el("article", { class: "card study-guide", "aria-labelledby": "sg-title" }, [
      el("h2", { id: "sg-title", text: g.title }),
      el("p", { text: g.summary }),
      el("p", { class: "banner", text: "Study tip: read each module's key points, then cover the answers in the quiz review and say them yourself. Then play the Matching Challenge for this course." })
    ]);
    g.sections.forEach(function (sec) {
      guide.appendChild(el("h3", { text: sec.title }));
      guide.appendChild(el("p", { text: sec.summary }));
      guide.appendChild(el("h4", { text: "Key points" }));
      sec.lectures.forEach(function (l) {
        guide.appendChild(el("p", { class: "sg-lecture", text: l.title }));
        guide.appendChild(el("ul", {}, l.points.map(function (p) { return el("li", { text: p }); })));
      });
      if (sec.commands.length) {
        guide.appendChild(el("h4", { text: "Commands to know" }));
        guide.appendChild(el("ul", {}, sec.commands.map(function (c) {
          return el("li", { text: c.label + ". Windows: " + c.windows + ". Linux: " + c.linux + ". Sona: " + c.sona + "." + (c.mac ? " Mac: " + c.mac + "." : "") });
        })));
      }
      guide.appendChild(el("h4", { text: "Know this for the quiz" }));
      guide.appendChild(el("ol", {}, sec.review.map(function (r) {
        return el("li", {}, [el("p", { text: r.q }), el("p", { html: "<strong>Answer:</strong> " + escapeHtml(r.a) }), el("p", { text: "Why: " + r.why })]);
      })));
    });
    main.appendChild(guide);
  }

  // ---- Sign In and Save ----
  function field(id, labelText, type, extra) {
    var input = el("input", Object.assign({ id: id, type: type || "text", autocomplete: "off" }, extra || {}));
    return { row: el("div", { class: "field-row" }, [el("label", { for: id, text: labelText }), input]), input: input };
  }

  function useLearner(name) {
    saveState();
    saveWatch.switching = true;
    state.current = name;
    applyProgress(state, name ? state.learners[name].progress : newProgress(""), name || "");
    state.lastSaved = name ? state.learners[name].savedAt || "" : "";
    session.mode = null;
    session.moduleSubView = "list";
    saveState();
    saveWatch.switching = false;
    saveWatch.guestReminded = false;
    render();
  }

  function focusId(id) {
    var n = document.getElementById(id);
    if (n) n.focus();
  }

  function renderAccount(main) {
    var names = learnerNames(state);
    var p = computeProgress(state);
    var cur = state.current;

    main.appendChild(el("section", { class: "card" }, [
      el("h2", { id: "acct-title", text: cur ? "Signed in as " + cur : "You are not signed in" }),
      el("p", { text: cur
        ? "Your progress is saved by itself after every lecture, quiz, lab and flashcard deck. You are " + p.percent + "% through the course. Last saved: " + spokenTime(state.lastSaved) + ". " +
          (needsPassword(state, cur) ? "You have a password." : "You have no password, so anyone on this device can sign in as you.")
        : "You are learning as a guest, so your progress is not saved yet. You are " + p.percent + "% through the course. " +
          (names.length ? "Sign in, or make a new learner to keep what you have done so far." : "Make a new learner to keep what you have done so far.") })
    ]));

    if (names.length) {
      var sel = el("select", { id: "acct-learner" }, names.map(function (n) {
        var o = el("option", { value: n, text: n + (needsPassword(state, n) ? " (has a password)" : "") });
        if (n === cur) o.selected = true;
        return o;
      }));
      var pass = field("acct-pass", "Password (only if this learner has one):", "password");
      var doSignIn = function () {
        var n = sel.value;
        if (!checkPassword(state, n, pass.input.value)) {
          pass.input.value = "";
          playSound("wrong");
          announce("That password is not right. Please try again.", "warn");
          pass.input.focus();
          return;
        }
        useLearner(n);
        playSound("task_complete");
        announce("Welcome, " + n + ". Your saved progress is loaded. You are " + computeProgress(state).percent + "% through the course.", "success");
        focusId("acct-title");
      };
      pass.input.addEventListener("keydown", function (ev) { if (ev.key === "Enter") doSignIn(); });
      main.appendChild(el("section", { class: "card" }, [
        el("h3", { text: "Sign In" }),
        el("div", { class: "field-row" }, [el("label", { for: "acct-learner", text: "Learner:" }), sel]),
        pass.row,
        el("div", { class: "btn-row" }, [el("button", { type: "button", class: "btn-primary", text: "Sign In", onClick: doSignIn })])
      ]));
    }

    var nn = field("acct-new-name", "Name:", "text", { maxlength: "40" });
    var np = field("acct-new-pass", "Password (you can leave it empty):", "password");
    var np2 = field("acct-new-pass2", "Type the password again:", "password");
    var doCreate = function () {
      var guest = state.current ? null : pickProgress(state, "");
      var r = createLearner(state, nn.input.value, np.input.value, np2.input.value, guest);
      np.input.value = "";
      np2.input.value = "";
      if (!r.ok) { playSound("wrong"); announce(r.error, "warn"); (nn.input.value.trim() ? np.input : nn.input).focus(); return; }
      useLearner(r.name);
      playSound("task_complete");
      announce("Welcome, " + r.name + ". Your learner is ready, and your progress will be saved by itself.", "success");
      focusId("acct-title");
    };
    np2.input.addEventListener("keydown", function (ev) { if (ev.key === "Enter") doCreate(); });
    main.appendChild(el("section", { class: "card" }, [
      el("h3", { text: "New Learner" }),
      el("p", { text: cur ? "Make a learner for someone else who uses this device." : "A guest keeps the progress they already have." }),
      nn.row, np.row, np2.row,
      el("div", { class: "btn-row" }, [el("button", { type: "button", class: "btn-primary", text: "Create Learner and Sign In", onClick: doCreate })])
    ]));

    if (!cur) return;

    var onPhone = !!window.AppNative;
    var code = el("textarea", { id: "acct-code", rows: "4", readonly: "readonly" });
    code.value = makeBackup(cur, state);
    var paste = el("textarea", { id: "acct-paste", rows: "4" });
    var loadText = function (text) {
      var r = readBackup(text);
      if (!r.ok) { playSound("wrong"); announce(r.error, "warn"); return; }
      var keepName = state.learnerName;
      applyProgress(state, mergeProgress(pickProgress(state, cur), r.progress), cur);
      state.learnerName = keepName || cur;
      useLearner(cur);
      playSound("task_complete");
      announce("Backup loaded" + (r.learner ? " from " + r.learner : "") + ". Nothing you had finished was lost. You are now " + computeProgress(state).percent + "% through the course.", "success");
    };
    var saveRow = [
      el("button", { type: "button", class: "btn-success", text: "Save Progress Now", onClick: function () {
        var ok = saveState();
        render();
        playSound(ok ? "correct" : "wrong");
        announce(ok ? "Progress saved for " + cur + "." : "Sorry, your progress could not be saved on this device.", ok ? "success" : "warn");
      } })
    ];
    if (!onPhone) {
      saveRow.push(el("button", { type: "button", class: "btn-secondary", text: "Download a Backup File", onClick: function () {
        saveState();
        var blob = new Blob([makeBackup(cur, state)], { type: "application/json" });
        var a = el("a", { href: URL.createObjectURL(blob), download: backupFileName(cur) });
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
        announce("Backup file " + backupFileName(cur) + " saved to your Downloads.", "success");
      } }));
      var fileIn = el("input", { id: "acct-file", type: "file", accept: ".json,application/json" });
      fileIn.addEventListener("change", function () {
        var f = fileIn.files && fileIn.files[0];
        if (!f) return;
        var rd = new FileReader();
        rd.onload = function () { loadText(rd.result); };
        rd.readAsText(f);
      });
    }
    main.appendChild(el("section", { class: "card" }, [
      el("h3", { text: "Save Progress" }),
      el("div", { class: "btn-row" }, saveRow),
      onPhone ? null : el("div", { class: "field-row" }, [el("label", { for: "acct-file", text: "Load a backup file:" }), fileIn]),
      el("label", { for: "acct-code", text: "Your backup code. Copy all of it to keep your progress safe or move it to another device:" }),
      code,
      el("div", { class: "btn-row" }, [el("button", { type: "button", class: "btn-secondary", text: "Copy Backup Code", onClick: function () {
        code.focus();
        code.select();
        var done = false;
        try { done = document.execCommand("copy"); } catch (e) { done = false; }
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code.value).catch(function () {});
        announce(done ? "Backup code copied." : "Backup code selected. Copy it with your device's copy command.", "success");
      } })]),
      el("label", { for: "acct-paste", text: "Paste a backup code here to add its progress. Nothing you already finished is lost:" }),
      paste,
      el("div", { class: "btn-row" }, [el("button", { type: "button", class: "btn-secondary", text: "Load Backup Code", onClick: function () { loadText(paste.value); } })])
    ]));

    var oldp = field("acct-old", "Old password (empty if you have none):", "password");
    var newp = field("acct-newp", "New password (empty for none):", "password");
    var newp2 = field("acct-newp2", "Type the new password again:", "password");
    main.appendChild(el("section", { class: "card" }, [
      el("h3", { text: "My Password and Sign Out" }),
      needsPassword(state, cur) ? oldp.row : null, newp.row, newp2.row,
      el("div", { class: "btn-row" }, [
        el("button", { type: "button", class: "btn-secondary", text: "Change My Password", onClick: function () {
          var r = changePassword(state, cur, oldp.input.value, newp.input.value, newp2.input.value);
          oldp.input.value = newp.input.value = newp2.input.value = "";
          if (!r.ok) { playSound("wrong"); announce(r.error, "warn"); return; }
          saveState();
          render();
          playSound("correct");
          announce(r.message, "success");
          focusId("acct-title");
        } }),
        el("button", { type: "button", class: "btn-secondary", text: "Sign Out", onClick: function () {
          useLearner(null);
          announce("Your progress is saved and you are signed out, " + cur + ". You are now a guest.");
          focusId("acct-title");
        } })
      ])
    ]));
  }

  function escapeHtml(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function render() {
    applyAppearance();
    updateProgressHeader();

    var navBtns = document.querySelectorAll(".nav-btn");
    for (var i = 0; i < navBtns.length; i++) {
      var v = navBtns[i].getAttribute("data-view");
      navBtns[i].setAttribute("aria-selected", v === state.view ? "true" : "false");
    }

    var main = document.getElementById("main");
    if (!main) return;
    main.innerHTML = "";

    if (state.view === "home") renderHome(main);
    else if (state.view === "courses") renderCourses(main);
    else if (state.view === "tools") renderTools(main);
    else if (state.view === "exam") renderExam(main);
    else if (state.view === "progress") renderProgress(main);
    else if (state.view === "account") renderAccount(main);
    else if (state.view === "keyboard") renderKeyboard(main);
    else if (state.view === "study") renderStudyGuide(main);
    else renderSettings(main);
  }

  // ---- Navigation & Header Event Wiring ----
  function init() {
    saveWatch.key = progressKey(state);
    saveWatch.earned = earnedAchievementIds(state);
    var navBtns = document.querySelectorAll(".nav-btn");
    for (var i = 0; i < navBtns.length; i++) {
      (function (btn) {
        btn.addEventListener("click", function () {
          switchView(btn.getAttribute("data-view"));
        });
      })(navBtns[i]);
    }

    var qc = document.getElementById("btn-quick-contrast");
    if (qc) {
      qc.addEventListener("click", function () {
        state.settings.theme = state.settings.theme === "contrast" ? "light" : "contrast";
        saveState();
        applyAppearance();
        announce("Theme set to " + state.settings.theme + ".");
      });
    }

    var ql = document.getElementById("btn-quick-large");
    if (ql) {
      ql.addEventListener("click", function () {
        state.settings.size = state.settings.size === "normal" ? "large" : (state.settings.size === "large" ? "xlarge" : "normal");
        saveState();
        applyAppearance();
        announce("Text size set to " + state.settings.size + ".");
      });
    }

    var st = document.getElementById("btn-stop-speech");
    if (st) {
      st.addEventListener("click", function () {
        stopSpeech();
        announce("Speech stopped.");
      });
    }

    if (!state.current) {
      state.view = "account";
      render();
      var names = learnerNames(state);
      announce(names.length
        ? "Welcome to Sona Computer Academy. Please sign in so your progress is saved."
        : "Welcome to Sona Computer Academy. Make a learner so your progress is saved. A password is only needed if you want one.");
    } else {
      render();
      announce("Welcome back, " + state.current + ". Your progress is saved by itself.");
    }
  }

  // Android Back button and Pause lifecycle hooks
  window.appBack = function () {
    stopSpeech();
    if (session.mode === "module-quiz") {
      session.mode = null;
      session.moduleSubView = "detail";
      render();
      return true;
    }
    if (session.mode === "it-exam") {
      session.mode = null;
      render();
      return true;
    }
    if (state.view === "courses" && session.moduleSubView === "detail") {
      session.moduleSubView = "list";
      render();
      return true;
    }
    if (state.view !== "home") {
      switchView("home");
      return true;
    }
    return false;
  };

  window.appPause = function () {
    stopSpeech();
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
