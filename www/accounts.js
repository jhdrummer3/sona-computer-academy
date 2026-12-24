// SPDX-License-Identifier: AGPL-3.0-or-later
// Sign in and save progress for Sona Computer Academy.
// Shared by Linux (GJS), Android (WebView), Windows (Electron), the web, and Node tests.
// Each learner on this device has a name, an optional password, and their own progress.
// A password keeps other people on the same device out of a learner's progress. It is
// stored only as a salted SHA-256 fingerprint, never as plain text.

// typingScores: { drillId: { wpm, accuracy } }, keysFound: { keyId: true }, and
// typingQuizBest: { quizId: { score, stars } }, and matchBest: { courseId: { score, stars } } were added in 1.2.0.
var PROGRESS_KEYS = ["learnerName", "completedLectures", "quizScores", "completedLabs", "practicedTranslator", "completedDecks", "itBestScore", "typingScores", "keysFound", "typingQuizBest", "matchBest"];
var LEARNER_NAME_MAX = 40;
var BACKUP_KIND = "sona-computer-academy-progress";

function sha256Hex(text) {
  var bytes = [];
  var s = unescape(encodeURIComponent(String(text)));
  for (var i = 0; i < s.length; i++) bytes.push(s.charCodeAt(i));
  var K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];
  var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  var bitLen = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  var hi = Math.floor(bitLen / 0x100000000), lo = bitLen >>> 0;
  bytes.push((hi >>> 24) & 255, (hi >>> 16) & 255, (hi >>> 8) & 255, hi & 255);
  bytes.push((lo >>> 24) & 255, (lo >>> 16) & 255, (lo >>> 8) & 255, lo & 255);
  function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }
  var w = new Array(64);
  for (var off = 0; off < bytes.length; off += 64) {
    for (var t = 0; t < 16; t++) {
      w[t] = (bytes[off + t * 4] << 24) | (bytes[off + t * 4 + 1] << 16) | (bytes[off + t * 4 + 2] << 8) | bytes[off + t * 4 + 3];
    }
    for (t = 16; t < 64; t++) {
      var s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
      var s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
    }
    var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
    for (t = 0; t < 64; t++) {
      var S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      var ch = (e & f) ^ (~e & g);
      var t1 = (h + S1 + ch + K[t] + w[t]) | 0;
      var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      var maj = (a & b) ^ (a & c) ^ (b & c);
      var t2 = (S0 + maj) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
    H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
  }
  return H.map(function (x) { return ("00000000" + (x >>> 0).toString(16)).slice(-8); }).join("");
}

function newProgress(name) {
  return { learnerName: name || "", completedLectures: {}, quizScores: {}, completedLabs: {}, practicedTranslator: {}, completedDecks: {}, itBestScore: 0, typingScores: {}, keysFound: {}, typingQuizBest: {}, matchBest: {} };
}

function hasProgress(obj) {
  if (!obj) return false;
  return ["completedLectures", "quizScores", "completedLabs", "practicedTranslator", "completedDecks", "typingScores", "keysFound", "typingQuizBest", "matchBest"].some(function (k) {
    return obj[k] && typeof obj[k] === "object" && Object.keys(obj[k]).length > 0;
  }) || Number(obj.itBestScore) > 0;
}

// A clean copy of only the progress parts of a state object.
function pickProgress(obj, fallbackName) {
  var out = newProgress(fallbackName);
  if (!obj) return out;
  PROGRESS_KEYS.forEach(function (k) {
    if (obj[k] === undefined || obj[k] === null) return;
    if (k === "learnerName") out[k] = String(obj[k]);
    else if (k === "itBestScore") out[k] = Math.max(0, Math.min(100, Number(obj[k]) || 0));
    else if (typeof obj[k] === "object") out[k] = JSON.parse(JSON.stringify(obj[k]));
  });
  return out;
}

// Put a learner's progress into the app's live state object.
function applyProgress(target, progress, fallbackName) {
  var p = pickProgress(progress, fallbackName);
  PROGRESS_KEYS.forEach(function (k) { target[k] = p[k]; });
  return target;
}

// The better of two typing results: higher accuracy first, then more words per minute.
function betterTyping(a, b) {
  if (!a || typeof a !== "object") return b ? { wpm: Number(b.wpm) || 0, accuracy: Number(b.accuracy) || 0 } : a;
  if (!b || typeof b !== "object") return a;
  var aa = Number(a.accuracy) || 0, ba = Number(b.accuracy) || 0;
  if (ba > aa || (ba === aa && (Number(b.wpm) || 0) > (Number(a.wpm) || 0))) return { wpm: Number(b.wpm) || 0, accuracy: ba };
  return { wpm: Number(a.wpm) || 0, accuracy: aa };
}

// The better of two typing quiz results: more stars first, then more points.
function betterQuiz(a, b) {
  var fix = function (r) { return { score: Math.max(0, Number(r.score) || 0), stars: Math.max(0, Math.min(3, Number(r.stars) || 0)) }; };
  if (!a || typeof a !== "object") return b && typeof b === "object" ? fix(b) : a;
  if (!b || typeof b !== "object") return fix(a);
  a = fix(a); b = fix(b);
  return (b.stars > a.stars || (b.stars === a.stars && b.score > a.score)) ? b : a;
}

// Keep everything from both: finished stays finished, the best score wins.
function mergeProgress(a, b) {
  var out = pickProgress(a);
  var other = pickProgress(b);
  ["completedLectures", "completedLabs", "practicedTranslator", "completedDecks", "keysFound"].forEach(function (k) {
    Object.keys(other[k]).forEach(function (id) { if (other[k][id]) out[k][id] = other[k][id]; });
  });
  Object.keys(other.quizScores).forEach(function (id) {
    out.quizScores[id] = Math.max(Number(out.quizScores[id]) || 0, Number(other.quizScores[id]) || 0);
  });
  out.itBestScore = Math.max(out.itBestScore, other.itBestScore);
  Object.keys(other.typingScores).forEach(function (id) {
    out.typingScores[id] = betterTyping(out.typingScores[id], other.typingScores[id]);
  });
  ["typingQuizBest", "matchBest"].forEach(function (k) {
    Object.keys(other[k]).forEach(function (id) { out[k][id] = betterQuiz(out[k][id], other[k][id]); });
  });
  if (!out.learnerName) out.learnerName = other.learnerName;
  return out;
}

function cleanLearnerName(name) {
  return String(name || "").replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim().slice(0, LEARNER_NAME_MAX);
}

function makeSalt() {
  var s = "";
  for (var i = 0; i < 4; i++) s += Math.floor(Math.random() * 0x100000000).toString(16);
  return s + Date.now().toString(16);
}

function hashPassword(password, salt) {
  return sha256Hex(salt + ":" + password);
}

function emptyAccounts() {
  return { learners: {}, current: null };
}

function fixAccounts(acc) {
  var out = emptyAccounts();
  if (!acc || typeof acc !== "object") return out;
  var src = acc.learners && typeof acc.learners === "object" ? acc.learners : {};
  Object.keys(src).forEach(function (n) {
    var name = cleanLearnerName(n);
    var u = src[n] || {};
    if (!name) return;
    out.learners[name] = {
      salt: typeof u.salt === "string" ? u.salt : "",
      hash: typeof u.hash === "string" ? u.hash : "",
      savedAt: typeof u.savedAt === "string" ? u.savedAt : "",
      progress: pickProgress(u.progress, name)
    };
  });
  out.current = acc.current && out.learners[acc.current] ? acc.current : null;
  return out;
}

function learnerNames(acc) {
  return Object.keys(acc.learners).sort(function (x, y) { return x.toLowerCase() < y.toLowerCase() ? -1 : x.toLowerCase() > y.toLowerCase() ? 1 : 0; });
}

function findLearner(acc, name) {
  var want = cleanLearnerName(name).toLowerCase();
  var names = Object.keys(acc.learners);
  for (var i = 0; i < names.length; i++) if (names[i].toLowerCase() === want) return names[i];
  return null;
}

function needsPassword(acc, name) {
  var u = acc.learners[name];
  return !!(u && u.salt && u.hash);
}

function checkPassword(acc, name, password) {
  var u = acc.learners[name];
  if (!u) return false;
  if (!u.salt || !u.hash) return true;
  return hashPassword(String(password || ""), u.salt) === u.hash;
}

// Make a new learner. startProgress lets a guest keep what they already finished.
function createLearner(acc, name, password, again, startProgress) {
  var n = cleanLearnerName(name);
  if (!n) return { ok: false, error: "Please type a name for the new learner." };
  if (findLearner(acc, n)) return { ok: false, error: "There is already a learner named " + findLearner(acc, n) + ". Choose that name under Sign In, or type a different name." };
  password = String(password || "");
  if (password !== String(again || "")) return { ok: false, error: "The two passwords are not the same. Please type them again." };
  var salt = password ? makeSalt() : "";
  var progress = pickProgress(startProgress, n);
  progress.learnerName = n;
  acc.learners[n] = { salt: salt, hash: salt ? hashPassword(password, salt) : "", savedAt: "", progress: progress };
  return { ok: true, name: n };
}

function changePassword(acc, name, oldPassword, password, again) {
  var u = acc.learners[name];
  if (!u) return { ok: false, error: "Please sign in first." };
  if (!checkPassword(acc, name, oldPassword)) return { ok: false, error: "The old password is not right." };
  password = String(password || "");
  if (password !== String(again || "")) return { ok: false, error: "The two new passwords are not the same." };
  u.salt = password ? makeSalt() : "";
  u.hash = u.salt ? hashPassword(password, u.salt) : "";
  return { ok: true, message: password ? "Your new password is saved." : "Your password is removed. Anyone on this device can now sign in as " + name + "." };
}

function removeLearner(acc, name, password) {
  if (!acc.learners[name]) return { ok: false, error: "That learner was not found." };
  if (!checkPassword(acc, name, password)) return { ok: false, error: "The password is not right." };
  delete acc.learners[name];
  if (acc.current === name) acc.current = null;
  return { ok: true };
}

function makeBackup(name, progress, when) {
  return JSON.stringify({ kind: BACKUP_KIND, version: 1, learner: name || "", savedAt: when || new Date().toISOString(), progress: pickProgress(progress, name) }, null, 2);
}

function readBackup(text) {
  var d;
  try { d = JSON.parse(String(text)); } catch (e) { return { ok: false, error: "That file is not a Sona Computer Academy progress backup." }; }
  if (!d || d.kind !== BACKUP_KIND || !d.progress) return { ok: false, error: "That file is not a Sona Computer Academy progress backup." };
  return { ok: true, learner: cleanLearnerName(d.learner), savedAt: String(d.savedAt || ""), progress: pickProgress(d.progress, cleanLearnerName(d.learner)) };
}

function backupFileName(name) {
  var safe = cleanLearnerName(name).replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "") || "learner";
  return "sona-computer-academy-" + safe + ".json";
}

function spokenTime(iso) {
  if (!iso) return "not yet";
  var d = new Date(iso);
  if (isNaN(d.getTime())) return "not yet";
  var h = d.getHours(), m = d.getMinutes();
  var ampm = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  var months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  return months[d.getMonth()] + " " + d.getDate() + ", " + h + ":" + (m < 10 ? "0" : "") + m + " " + ampm;
}

// ---- Sign In and Save Progress settings (1.2.0) ----
// askAtStart: always open on the sign-in page with nobody signed in (for a shared computer).
// remindGuest: tell a guest once that their progress is not saved yet (on unless turned off).
// sayWhenSaved: say "Progress saved." after each automatic save of a signed-in learner.
var SIGN_IN_DEFAULTS = { askAtStart: false, remindGuest: true, sayWhenSaved: false };

// A fingerprint of the progress only, so a save can tell if anything was finished.
function progressKey(obj) {
  var p = pickProgress(obj, "");
  delete p.learnerName;
  return JSON.stringify(p);
}

// What to tell the learner after a save. An empty string means say nothing.
function saveNotice(settings, signedIn, progressChanged, guestReminded) {
  settings = settings || {};
  if (!progressChanged) return "";
  if (signedIn) return settings.sayWhenSaved ? "Progress saved." : "";
  if (settings.remindGuest !== false && !guestReminded) {
    return "You are learning as a guest, so this is not saved yet. Open Sign In and Save to keep your progress.";
  }
  return "";
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    PROGRESS_KEYS: PROGRESS_KEYS,
    sha256Hex: sha256Hex,
    newProgress: newProgress,
    hasProgress: hasProgress,
    pickProgress: pickProgress,
    applyProgress: applyProgress,
    mergeProgress: mergeProgress,
    cleanLearnerName: cleanLearnerName,
    hashPassword: hashPassword,
    emptyAccounts: emptyAccounts,
    fixAccounts: fixAccounts,
    learnerNames: learnerNames,
    findLearner: findLearner,
    needsPassword: needsPassword,
    checkPassword: checkPassword,
    createLearner: createLearner,
    changePassword: changePassword,
    removeLearner: removeLearner,
    makeBackup: makeBackup,
    readBackup: readBackup,
    backupFileName: backupFileName,
    spokenTime: spokenTime,
    SIGN_IN_DEFAULTS: SIGN_IN_DEFAULTS,
    progressKey: progressKey,
    betterTyping: betterTyping,
    betterQuiz: betterQuiz,
    saveNotice: saveNotice
  };
}
