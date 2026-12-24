// SPDX-License-Identifier: AGPL-3.0-or-later
// Sona Computer Academy keyboard guide (added in 1.2.0).
// Copyright (C) 2026 Carol and Josh (jhdrummer3)
// Every key of a standard US keyboard: where it is, which finger types it, what it does,
// why it matters, and tips for screen reader users. Used by the Key Explorer, the
// Guided Keyboard Tour, and Typing Practice on Linux, the web, Android, and Windows.
// Each key has "code" (the web KeyboardEvent.code) and "evdev" (the Linux key number;
// GTK hardware keycodes are evdev + 8).

var KEY_GROUPS = [
  { id: "home", name: "Home Row" },
  { id: "top", name: "Top Letter Row" },
  { id: "bottom", name: "Bottom Letter Row" },
  { id: "numbers", name: "Number Row" },
  { id: "typing", name: "Space, Enter, Backspace, Tab, Shift, and Caps Lock" },
  { id: "punctuation", name: "Punctuation and Symbols" },
  { id: "modifiers", name: "Modifier Keys: Control, Alt, Windows, and Menu" },
  { id: "navigation", name: "Arrows and Editing Keys" },
  { id: "function", name: "Escape and the Function Keys" },
  { id: "numpad", name: "Number Pad" },
  { id: "special", name: "Print Screen, Scroll Lock, and Pause" }
];

var FINGERS = {
  lp: "your left little finger (pinky)", lr: "your left ring finger", lm: "your left middle finger", li: "your left pointer finger",
  ri: "your right pointer finger", rm: "your right middle finger", rr: "your right ring finger", rp: "your right little finger (pinky)",
  th: "either thumb", rt: "your right hand"
};

var ROW_WHERE = {
  home: "on the home row, the middle row of letters where your fingers rest",
  top: "on the top letter row, one row above the home row",
  bottom: "on the bottom letter row, one row below the home row",
  numbers: "on the number row along the top of the main keys"
};

// [letter, row, finger, what Control (Command on a Mac) plus this letter usually does, NVDA browse mode quick key]
var LETTER_TABLE = [
  ["A", "home", "lp", "selects everything (Select All)", ""],
  ["S", "home", "lr", "saves your work", "moves to the next separator"],
  ["D", "home", "lm", "adds a bookmark in web browsers", "moves to the next landmark, such as main content or navigation"],
  ["F", "home", "li", "finds text on the page or in a document", "moves to the next form field"],
  ["G", "home", "li", "finds the next match in many apps", "moves to the next graphic"],
  ["H", "home", "ri", "opens history in browsers or find and replace in some editors", "moves to the next heading, the most used quick key of all"],
  ["J", "home", "ri", "opens downloads in browsers", ""],
  ["K", "home", "rm", "adds a link in many editors", "moves to the next link"],
  ["L", "home", "rr", "moves to the address bar in web browsers", "moves to the next list"],
  ["Q", "top", "lp", "quits the app in many Linux apps (Command+Q quits apps on a Mac)", "moves to the next block quote"],
  ["W", "top", "lr", "closes the current tab or window", ""],
  ["E", "top", "lm", "centers text in word processors or jumps to search in some browsers", "moves to the next edit field"],
  ["R", "top", "li", "reloads a web page", "moves to the next radio button"],
  ["T", "top", "li", "opens a new tab in web browsers", "moves to the next table"],
  ["Y", "top", "ri", "redoes what you just undid", ""],
  ["U", "top", "ri", "underlines text", "moves to the next link you have not visited yet"],
  ["I", "top", "rm", "makes text italic", "moves to the next list item"],
  ["O", "top", "rr", "opens a file", "moves to the next embedded object"],
  ["P", "top", "rp", "prints", ""],
  ["Z", "bottom", "lp", "undoes your last change, the safest key combination to remember", ""],
  ["X", "bottom", "lr", "cuts the selection so you can paste it somewhere else", "moves to the next check box"],
  ["C", "bottom", "lm", "copies the selection", "moves to the next combo box"],
  ["V", "bottom", "li", "pastes what you copied or cut", "moves to the next link you have already visited"],
  ["B", "bottom", "li", "makes text bold", "moves to the next button"],
  ["N", "bottom", "ri", "opens a new document or window", "skips past a block of links to the next text"],
  ["M", "bottom", "ri", "minimizes a window in some apps", "moves to the next frame"]
];

var LETTER_EVDEV = { Q: 16, W: 17, E: 18, R: 19, T: 20, Y: 21, U: 22, I: 23, O: 24, P: 25, A: 30, S: 31, D: 32, F: 33, G: 34, H: 35, J: 36, K: 37, L: 38, Z: 44, X: 45, C: 46, V: 47, B: 48, N: 49, M: 50 };

function letterKey(row) {
  var L = row[0];
  var bump = (L === "F" || L === "J") ? " It has a small raised bump so you can find it by touch; your " + (L === "F" ? "left" : "right") + " pointer finger rests here." : "";
  return {
    id: "key-" + L.toLowerCase(), name: L, group: row[1], code: "Key" + L, evdev: LETTER_EVDEV[L],
    where: ROW_WHERE[row[1]] + ", typed with " + FINGERS[row[2]] + "." + bump,
    does: "Types the letter " + L.toLowerCase() + ". Hold Shift to type a capital " + L + ".",
    why: "Control+" + L + " " + row[3] + ". On a Mac, use Command+" + L + ".",
    sr: row[4] ? "In browse mode on web pages, NVDA and Linda use " + L + " as a quick key: it " + row[4] + ". Shift+" + L + " goes back." : "Screen readers echo each letter as you type when character echo is on."
  };
}

function K(id, name, group, code, evdev, where, does, why, sr, extra) {
  var k = { id: id, name: name, group: group, code: code, evdev: evdev, where: where, does: does, why: why, sr: sr || "" };
  if (extra) Object.keys(extra).forEach(function (x) { k[x] = extra[x]; });
  return k;
}

var NUMBER_SHIFT = { "1": "exclamation mark (!)", "2": "at sign (@), used in email addresses", "3": "number sign or hash (#)", "4": "dollar sign ($)", "5": "percent sign (%)", "6": "caret (^)", "7": "ampersand (&), meaning and", "8": "asterisk (*), also used for multiply", "9": "left parenthesis ((), which opens a bracket", "0": "right parenthesis ()), which closes a bracket" };
var NUMBER_FINGER = { "1": "lp", "2": "lr", "3": "lm", "4": "li", "5": "li", "6": "ri", "7": "ri", "8": "rm", "9": "rr", "0": "rp" };
var NUMBER_SR = { "1": "1 to 6 jump to headings of that level in browse mode (1 is the main heading).", "2": "2 jumps to the next level 2 heading in browse mode.", "3": "3 jumps to the next level 3 heading in browse mode.", "4": "4 jumps to the next level 4 heading in browse mode.", "5": "5 jumps to the next level 5 heading in browse mode.", "6": "6 jumps to the next level 6 heading in browse mode.", "7": "", "8": "", "9": "", "0": "" };

function numberKey(d) {
  var evdev = d === "0" ? 11 : 1 + Number(d);
  return K("key-" + d, d, "numbers", "Digit" + d, evdev,
    ROW_WHERE.numbers + ", typed with " + FINGERS[NUMBER_FINGER[d]] + (d === "6" ? " (some typists use the left pointer finger)" : "") + ".",
    "Types the number " + d + ". With Shift it types the " + NUMBER_SHIFT[d] + ".",
    "Numbers are needed for passwords, phone numbers, dates, and amounts of money." + (d === "1" ? " In the Academy quizzes, 1 to 4 also pick an answer." : ""),
    NUMBER_SR[d] || "Screen readers say numbers as whole numbers or digit by digit, depending on settings.");
}

var KEYS = [];
LETTER_TABLE.filter(function (r) { return r[1] === "home"; }).forEach(function (r) { KEYS.push(letterKey(r)); });
KEYS.push(K("key-semicolon", "Semicolon", "home", "Semicolon", 39, ROW_WHERE.home + ", right of L, typed with your right little finger.",
  "Types a semicolon (;). With Shift it types a colon (:).", "The colon is used in times like 10:30 and in web addresses. Programmers end many lines with a semicolon.",
  "In browse mode, screen readers may read punctuation or not, depending on the punctuation level setting."));
KEYS.push(K("key-quote", "Apostrophe", "home", "Quote", 40, ROW_WHERE.home + ", right of the semicolon, typed with your right little finger.",
  "Types an apostrophe or single quote ('). With Shift it types a double quote (\").", "Apostrophes make words like don't and Josh's. Quotes mark exact words someone said.", ""));
LETTER_TABLE.filter(function (r) { return r[1] === "top"; }).forEach(function (r) { KEYS.push(letterKey(r)); });
LETTER_TABLE.filter(function (r) { return r[1] === "bottom"; }).forEach(function (r) { KEYS.push(letterKey(r)); });
["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"].forEach(function (d) { KEYS.push(numberKey(d)); });

KEYS.push(
  K("key-space", "Space Bar", "typing", "Space", 57, "The long bar at the bottom center of the keyboard, pressed with either thumb.",
    "Types a space between words. On buttons and check boxes, Space presses or ticks them.",
    "It is the most pressed key on any keyboard. In web browsers, Space scrolls down a page; Shift+Space scrolls up.",
    "In dialogs, Space toggles check boxes and presses buttons, the same as with a mouse click."),
  K("key-enter", "Enter", "typing", "Enter", 28, "A large key on the right side of the letters, pressed with your right little finger. Mac keyboards call it Return.",
    "Starts a new line when you type, sends a message, or activates the button or link you are on.",
    "Enter is how you say yes or go ahead: it presses the default button in most dialogs.",
    "On web pages, Enter follows the link the screen reader is on."),
  K("key-backspace", "Backspace", "typing", "Backspace", 14, "Top right of the main keys, above Enter, pressed with your right little finger. Mac keyboards label it Delete.",
    "Erases the character to the left of the cursor. Control+Backspace erases a whole word (Option+Delete on a Mac).",
    "Fixing mistakes quickly keeps you typing smoothly. In some file managers, Backspace goes up to the parent folder.",
    "Screen readers say the character you erase, so you know what was removed."),
  K("key-tab", "Tab", "typing", "Tab", 15, "Far left of the top letter row, left of Q, pressed with your left little finger.",
    "Moves to the next button, link, or field. Shift+Tab moves back. In a document it indents text.",
    "Tab is the main way to move around any app without a mouse. Alt+Tab switches between open apps (Command+Tab on a Mac).",
    "Each time you press Tab, the screen reader says the control you landed on."),
  K("key-shift-left", "Left Shift", "typing", "ShiftLeft", 42, "Far left of the bottom letter row, pressed with your left little finger.",
    "Hold it while pressing a letter for a capital, or a number key for its symbol. Shift plus arrows selects text.",
    "Typing names, sentences, and passwords needs capitals and symbols. Shift+Tab moves backward. Use the Shift on the opposite side from the letter you are typing.",
    "Pressing Shift alone pauses speech in NVDA and Linda."),
  K("key-shift-right", "Right Shift", "typing", "ShiftRight", 54, "Far right of the bottom letter row, pressed with your right little finger.",
    "Works the same as Left Shift: capitals, symbols, and selecting text with the arrow keys.",
    "Use Right Shift for capitals typed with the left hand, like a capital A or S.", ""),
  K("key-capslock", "Caps Lock", "typing", "CapsLock", 58, "Left of A on the home row, pressed with your left little finger.",
    "Turns capital letters on until you press it again. It does not change number keys into symbols.",
    "Leaving it on by accident TYPES LIKE THIS and breaks passwords. Many password boxes warn you when it is on.",
    "With the laptop layout, NVDA, Linda, Narrator, and Orca use Caps Lock as the screen reader key. Press it twice quickly to turn capitals on or off.",
    { tourTip: "After the tour moves on, press Caps Lock again if capitals stayed on. If your screen reader keeps this key, press it twice quickly." })
);

KEYS.push(
  K("key-backquote", "Grave Accent", "punctuation", "Backquote", 41, "Top left, left of 1 and under Escape, pressed with your left little finger.",
    "Types a grave accent or backtick (`). With Shift it types a tilde (~).", "In Linux and Mac terminals, ~ means your home folder. Programmers use backticks to mark code.", ""),
  K("key-minus", "Minus", "punctuation", "Minus", 12, "Number row, right of 0, pressed with your right little finger.",
    "Types a hyphen or minus sign (-). With Shift it types an underscore (_).", "Hyphens join words like well-known; underscores are common in file names and email addresses. Control+Minus zooms out.", ""),
  K("key-equal", "Equals", "punctuation", "Equal", 13, "Number row, right of Minus, pressed with your right little finger.",
    "Types an equals sign (=). With Shift it types a plus sign (+).", "Used in math and formulas. Control+Plus (Control+Equals) zooms in, which helps people with low vision.", ""),
  K("key-bracketleft", "Left Bracket", "punctuation", "BracketLeft", 26, "Top letter row, right of P, pressed with your right little finger.",
    "Types a left square bracket ([). With Shift it types a left curly brace ({).", "Brackets are used in writing notes and in programming.",
    "In some apps, Control+Left Bracket makes text smaller."),
  K("key-bracketright", "Right Bracket", "punctuation", "BracketRight", 27, "Top letter row, right of the left bracket, pressed with your right little finger.",
    "Types a right square bracket (]). With Shift it types a right curly brace (}).", "Every opening bracket needs a closing one.", ""),
  K("key-backslash", "Backslash", "punctuation", "Backslash", 43, "Right end of the top letter row, above Enter, pressed with your right little finger.",
    "Types a backslash (\\). With Shift it types a vertical bar (|), also called a pipe.", "Windows uses backslashes in paths like C:\\Users. In Linux and Mac terminals the pipe sends one command's output into another.", ""),
  K("key-comma", "Comma", "punctuation", "Comma", 51, "Bottom letter row, right of M, pressed with your right middle finger.",
    "Types a comma (,). With Shift it types a less-than sign (<).", "Commas separate parts of a sentence and items in a list.", ""),
  K("key-period", "Period", "punctuation", "Period", 52, "Bottom letter row, right of the comma, pressed with your right ring finger.",
    "Types a period or dot (.). With Shift it types a greater-than sign (>).", "Periods end sentences and appear in every web address and file name, like notes.txt.", ""),
  K("key-slash", "Slash", "punctuation", "Slash", 53, "Bottom letter row, right of the period, pressed with your right little finger.",
    "Types a forward slash (/). With Shift it types a question mark (?).", "Web addresses and Linux and Mac paths use forward slashes. The question mark ends every question.",
    "In many apps, Control+Slash or Shift+Slash shows a list of keyboard shortcuts.")
);

KEYS.push(
  K("key-ctrl-left", "Left Control", "modifiers", "ControlLeft", 29, "Bottom left corner, pressed with your left little finger. Labeled Ctrl.",
    "Does nothing alone; held with another key it runs a shortcut, like Control+C to copy.",
    "Control shortcuts save time in every app: copy, paste, save, undo, find, and select all. On a Mac, most of these use Command instead.",
    "Pressing Control alone stops speech in NVDA, Linda, JAWS, Narrator, and VoiceOver."),
  K("key-ctrl-right", "Right Control", "modifiers", "ControlRight", 97, "Bottom row, right side, near the arrow keys. Some laptops do not have it.",
    "Works like Left Control. Handy with the right hand while the left hand presses letters.", "Two Control keys let you use shortcuts with either hand.", "", { optional: true }),
  K("key-alt-left", "Left Alt", "modifiers", "AltLeft", 56, "Bottom row, left of the Space Bar, pressed with your left thumb. Mac keyboards call it Option.",
    "Opens the menu bar in many Windows and Linux apps. Alt+Tab switches apps, Alt+F4 closes the window.",
    "Underlined letters in menus and buttons can be pressed with Alt to jump straight to them.", "Screen readers announce menus when you press Alt."),
  K("key-alt-right", "Right Alt", "modifiers", "AltRight", 100, "Bottom row, right of the Space Bar. On some keyboards it is labeled Alt Gr.",
    "Works like Alt, or as Alt Gr types extra characters such as accented letters on other layouts.", "People who write in other languages use Alt Gr for letters like é and ñ.", "", { optional: true }),
  K("key-meta-left", "Windows Key", "modifiers", "MetaLeft", 125, "Bottom row, between Left Control and Left Alt, with a window logo. Linux calls it Super; Mac keyboards have Command here.",
    "Opens the Start menu on Windows or the Sona Menu on Sona. Windows+D shows the desktop, Windows+L locks the computer.",
    "It is the fastest way to start any app: press it, type the name, press Enter. On a Mac, Command is used for most shortcuts.",
    "Careful in the Guided Tour: pressing it may open the Start menu or Sona Menu. Press Escape to close the menu and come back.", { careful: true }),
  K("key-meta-right", "Right Windows Key", "modifiers", "MetaRight", 126, "Bottom row, right side. Many keyboards do not have it.",
    "Works like the left Windows (Super) key.", "Having one on each side lets you press Windows shortcuts with either hand.",
    "Careful in the Guided Tour: pressing it may open the Start menu or Sona Menu. Press Escape to close the menu and come back.", { optional: true, careful: true }),
  K("key-menu", "Menu Key", "modifiers", "ContextMenu", 127, "Bottom row, right side, between Right Alt and Right Control, with a little menu picture. Many laptops do not have it.",
    "Opens the right-click menu for whatever is selected. Shift+F10 does the same.",
    "Right-click menus hold options like Rename, Properties, and Copy, without needing a mouse.", "This key is one of the most useful for screen reader users who cannot click with a mouse.", { optional: true })
);

KEYS.push(
  K("key-up", "Up Arrow", "navigation", "ArrowUp", 103, "In the group of four arrow keys at the bottom right, pressed with your right middle finger.",
    "Moves up one line, or to the item above in a list or menu.", "Arrows move through text, lists, and menus one step at a time.",
    "Screen readers read the new line each time you press Up or Down Arrow."),
  K("key-down", "Down Arrow", "navigation", "ArrowDown", 108, "Below Up Arrow, in the middle of the bottom arrow row.",
    "Moves down one line, or to the next item in a list or menu. Alt+Down Arrow opens a drop-down list.", "Down Arrow is how you read a document line by line.", "In browse mode, Down Arrow reads the next line of a web page."),
  K("key-left", "Left Arrow", "navigation", "ArrowLeft", 105, "Left of Down Arrow, pressed with your right pointer finger.",
    "Moves the cursor one character to the left. Control+Left Arrow moves back one word.", "Checking a word letter by letter catches spelling mistakes.", "Screen readers say each character as you move."),
  K("key-right", "Right Arrow", "navigation", "ArrowRight", 106, "Right of Down Arrow, pressed with your right ring finger.",
    "Moves the cursor one character to the right. Control+Right Arrow moves ahead one word.", "Shift+Right Arrow selects text one character at a time.", ""),
  K("key-home", "Home", "navigation", "Home", 102, "In the block of six keys above the arrows. On laptops it may need Fn with Left Arrow.",
    "Moves to the start of the line. Control+Home goes to the very top of a document or page.", "The quickest way to get back to the beginning.", "Control+Home is a fast way to restart reading from the top of a web page.", { optional: true }),
  K("key-end", "End", "navigation", "End", 107, "Below Home in the six-key block. On laptops it may need Fn with Right Arrow.",
    "Moves to the end of the line. Control+End goes to the very bottom of a document.", "Use it to add text at the end of a line or document.", "", { optional: true }),
  K("key-pageup", "Page Up", "navigation", "PageUp", 104, "Right of Home in the six-key block. On laptops it may need Fn with Up Arrow.",
    "Moves up one screen at a time.", "Skims long documents and web pages quickly.", "", { optional: true }),
  K("key-pagedown", "Page Down", "navigation", "PageDown", 109, "Below Page Up. On laptops it may need Fn with Down Arrow.",
    "Moves down one screen at a time.", "Pairs with Page Up for fast reading.", "", { optional: true }),
  K("key-insert", "Insert", "navigation", "Insert", 110, "Top left of the six-key block above the arrows. Many laptops do not have it.",
    "Switches between inserting text and typing over it in some apps.",
    "For blind users, Insert matters most as the screen reader key: NVDA, JAWS, Linda, and Narrator use it with other keys for their commands.",
    "Most screen readers keep this key for themselves. To send it to the app, use pass-through (NVDA+F2 in NVDA, Insert+3 in JAWS).",
    { optional: true, tourTip: "If your screen reader keeps Insert, use its pass-through key first (NVDA+F2 in NVDA), then press Insert." }),
  K("key-delete", "Delete", "navigation", "Delete", 111, "Below Insert in the six-key block, or top right on laptops. Labeled Del.",
    "Erases the character to the right of the cursor, or moves selected files to the trash.",
    "Shift+Delete removes files without the trash on Windows and many Linux file managers, so use it with care.",
    "Screen readers say the character that is now under the cursor after you delete.")
);

KEYS.push(
  K("key-escape", "Escape", "function", "Escape", 1, "Top left corner of the keyboard, pressed with your left little finger. Labeled Esc.",
    "Cancels or closes a dialog, menu, or pop-up without making changes.",
    "When something unexpected opens, Escape is the safe way out. In this app, Escape also stops speech.",
    "In NVDA and Linda, Escape switches from focus mode back to browse mode on web pages.")
);
var FKEY_INFO = {
  1: ["opens help in most apps", "Insert+F1 in JAWS gives help for where you are."],
  2: ["renames the selected file in Windows and many Linux file managers", "NVDA+F2 passes the next key straight to the app."],
  3: ["finds the next match when searching", ""],
  4: ["Alt+F4 closes the current window or app", ""],
  5: ["refreshes or reloads a web page or folder", ""],
  6: ["moves between parts of a window, like the address bar and the page", "In JAWS, Insert+F6 lists headings."],
  7: ["turns on caret browsing in web browsers or checks spelling in word processors", "NVDA+F7 opens the Elements List of headings, links, and landmarks; Insert+F7 in JAWS lists links."],
  8: ["is used by some apps for special tools", ""],
  9: ["is used by some apps for special tools", ""],
  10: ["moves to the menu bar in many apps; Shift+F10 opens the right-click menu", ""],
  11: ["switches full screen on and off in web browsers", ""],
  12: ["opens Save As in word processors", ""]
};
for (var fk = 1; fk <= 12; fk++) {
  KEYS.push(K("key-f" + fk, "F" + fk, "function", "F" + fk, fk <= 10 ? 58 + fk : 76 + fk,
    "In the row of function keys along the very top of the keyboard" + (fk === 1 ? ", right of Escape" : "") + ". On many laptops you hold Fn to use them.",
    "F" + fk + " " + FKEY_INFO[fk][0] + ".",
    "Function keys are shortcuts that save many steps. What each one does can change from app to app.",
    FKEY_INFO[fk][1], fk === 4 || fk === 11 ? { careful: true } : null));
}

var NUMPAD = [
  ["numpad-0", "Number Pad 0", "Numpad0", 82, "0, or Insert when Num Lock is off"],
  ["numpad-1", "Number Pad 1", "Numpad1", 79, "1, or End when Num Lock is off"],
  ["numpad-2", "Number Pad 2", "Numpad2", 80, "2, or Down Arrow when Num Lock is off"],
  ["numpad-3", "Number Pad 3", "Numpad3", 81, "3, or Page Down when Num Lock is off"],
  ["numpad-4", "Number Pad 4", "Numpad4", 75, "4, or Left Arrow when Num Lock is off"],
  ["numpad-5", "Number Pad 5", "Numpad5", 76, "5. It has a raised bump in the middle of the pad, like F and J"],
  ["numpad-6", "Number Pad 6", "Numpad6", 77, "6, or Right Arrow when Num Lock is off"],
  ["numpad-7", "Number Pad 7", "Numpad7", 71, "7, or Home when Num Lock is off"],
  ["numpad-8", "Number Pad 8", "Numpad8", 72, "8, or Up Arrow when Num Lock is off"],
  ["numpad-9", "Number Pad 9", "Numpad9", 73, "9, or Page Up when Num Lock is off"],
  ["numpad-decimal", "Number Pad Period", "NumpadDecimal", 83, "a decimal point, or Delete when Num Lock is off"],
  ["numpad-add", "Number Pad Plus", "NumpadAdd", 78, "a plus sign for adding"],
  ["numpad-subtract", "Number Pad Minus", "NumpadSubtract", 74, "a minus sign for subtracting"],
  ["numpad-multiply", "Number Pad Star", "NumpadMultiply", 55, "an asterisk, which means multiply"],
  ["numpad-divide", "Number Pad Slash", "NumpadDivide", 98, "a slash, which means divide"],
  ["numpad-enter", "Number Pad Enter", "NumpadEnter", 96, "Enter, the same as the main Enter key"]
];
KEYS.push(K("key-numlock", "Num Lock", "numpad", "NumLock", 69, "Top left of the number pad on the right side of full-size keyboards.",
  "Switches the number pad between typing numbers and moving like arrow keys.",
  "If the number pad moves the cursor instead of typing numbers, Num Lock is off.",
  "With the NVDA and Orca desktop layouts, the number pad with Num Lock off becomes the screen reader's review keys.", { optional: true }));
NUMPAD.forEach(function (n) {
  KEYS.push(K(n[0], n[1], "numpad", n[2], n[3], "On the number pad on the right side of full-size keyboards, laid out like a calculator.",
    "Types " + n[4] + ".", "The number pad makes typing long numbers and money amounts fast, like a calculator.",
    n[0] === "numpad-add" ? "In NVDA's desktop layout and in Orca, Number Pad Plus reads everything from the cursor on (Say All)." :
    (n[0] === "numpad-0" ? "With the desktop layout, NVDA and Linda can use Number Pad 0 (Insert) as the screen reader key." : ""), { optional: true }));
});

KEYS.push(
  K("key-printscreen", "Print Screen", "special", "PrintScreen", 99, "Top right, right of F12. Labeled PrtSc or PrtScn.",
    "Takes a picture of the screen (a screenshot). On Windows, Windows+Shift+S lets you choose part of the screen.",
    "Screenshots help a support person see what went wrong.", "The desktop may take the screenshot itself, so the Guided Tour might not hear this key.", { optional: true, careful: true }),
  K("key-scrolllock", "Scroll Lock", "special", "ScrollLock", 70, "Top right, right of Print Screen. Many laptops do not have it.",
    "In spreadsheets, makes the arrow keys move the page instead of the selected cell.", "Rarely used today, but if arrows act strangely in a spreadsheet, check Scroll Lock.", "", { optional: true }),
  K("key-pause", "Pause", "special", "Pause", 119, "Top right corner, right of Scroll Lock. Also labeled Break.",
    "Pauses some older programs. Windows+Pause opens system information on older Windows versions.", "Rarely used, but good to know what it is.", "", { optional: true })
);

// Guided tour: home row first, then outward, the way typing is taught.
var TOUR_ORDER = ["key-f", "key-j"].concat(KEYS.filter(function (k) { return k.id !== "key-f" && k.id !== "key-j"; }).map(function (k) { return k.id; }));

var KEY_BY_CODE = {};
var KEY_BY_EVDEV = {};
var KEY_BY_ID = {};
KEYS.forEach(function (k) { KEY_BY_CODE[k.code] = k; KEY_BY_EVDEV[k.evdev] = k; KEY_BY_ID[k.id] = k; });

var findKeyByCode = function (code) { return KEY_BY_CODE[code] || null; };
// GTK gives hardware keycodes that are the Linux evdev number plus 8.
var findKeyByHardware = function (keycode) { return KEY_BY_EVDEV[keycode - 8] || null; };
var getKey = function (id) { return KEY_BY_ID[id] || null; };

var describeKey = function (k, short) {
  if (!k) return "That key is not in the guide. It may be a media or laptop key.";
  if (short) return k.name + ". " + k.does;
  return k.name + ". Where: " + k.where + " What it does: " + k.does + " Why it matters: " + k.why + (k.sr ? " Screen reader tip: " + k.sr : "");
};

var tourPrompt = function (index) {
  var k = getKey(TOUR_ORDER[index]);
  if (!k) return "";
  var group = KEY_GROUPS.filter(function (g) { return g.id === k.group; })[0];
  return "Key " + (index + 1) + " of " + TOUR_ORDER.length + ", " + group.name + ": " + k.name + ". Where: " + k.where +
    (k.optional ? " Your keyboard may not have this key; press Escape then Space to skip it." : "") +
    (k.careful ? " " + (k.sr || "") : "") + (k.tourTip ? " " + k.tourTip : "") + " Press it now.";
};

// ---- Typing Practice ----
var TYPING_DRILLS = [
  { id: "drill-home-left", title: "Home Row: Left Hand", level: "Beginner", text: "asdf fdsa asdf sad dad fad", spoken: "a s d f, f d s a, a s d f, sad, dad, fad" },
  { id: "drill-home-right", title: "Home Row: Right Hand", level: "Beginner", text: "jkl; ;lkj jkl; all ask lad", spoken: "j k l semicolon, semicolon l k j, j k l semicolon, all, ask, lad" },
  { id: "drill-home-words", title: "Home Row Words", level: "Beginner", text: "a sad lad asks dad; all fall", spoken: "a sad lad asks dad, semicolon, all fall" },
  { id: "drill-top", title: "Top Row", level: "Beginner", text: "we type quite pretty poetry", spoken: "we type quite pretty poetry" },
  { id: "drill-bottom", title: "Bottom Row", level: "Beginner", text: "zebras can move much faster", spoken: "zebras can move much faster" },
  { id: "drill-numbers", title: "Number Row", level: "Intermediate", text: "call 555 0123 at 10 or 4", spoken: "call 5 5 5, 0 1 2 3, at 10 or 4" },
  { id: "drill-capitals", title: "Capitals and Periods", level: "Intermediate", text: "Josh and Carol learn Linux.", spoken: "Capital Josh and capital Carol learn capital Linux, period" },
  { id: "drill-pangram-1", title: "Every Letter 1", level: "Intermediate", text: "The quick brown fox jumps over the lazy dog.", spoken: "The quick brown fox jumps over the lazy dog, period" },
  { id: "drill-pangram-2", title: "Every Letter 2", level: "Advanced", text: "Sphinx of black quartz, judge my vow.", spoken: "Capital Sphinx of black quartz, comma, judge my vow, period" },
  { id: "drill-symbols", title: "Email and Web Symbols", level: "Advanced", text: "Send it to help@example.com today!", spoken: "Capital Send it to help, at sign, example dot com, today, exclamation mark" },
  { id: "drill-commands", title: "Terminal Command", level: "Advanced", text: "ls -la ~/Documents | grep notes", spoken: "l s, space, dash l a, space, tilde slash capital Documents, space, pipe, space, grep notes" },
  { id: "drill-sentence", title: "Full Sentence", level: "Advanced", text: "Press Tab to move, Enter to choose, and Escape to cancel.", spoken: "Capital Press capital Tab to move, comma, capital Enter to choose, comma, and capital Escape to cancel, period" }
];

var getDrill = function (id) {
  for (var i = 0; i < TYPING_DRILLS.length; i++) if (TYPING_DRILLS[i].id === id) return TYPING_DRILLS[i];
  if (typeof SENTENCE_LESSONS !== "undefined") {
    for (var j = 0; j < SENTENCE_LESSONS.length; j++) if (SENTENCE_LESSONS[j].id === id) return SENTENCE_LESSONS[j];
  }
  return null;
};

function editDistance(a, b) {
  var prev = [], cur = [], i, j;
  for (j = 0; j <= b.length; j++) prev[j] = j;
  for (i = 1; i <= a.length; i++) {
    cur = [i];
    for (j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

// Scores a typing try. Words per minute counts five characters as one word.
var scoreTyping = function (target, typed, seconds) {
  target = String(target || "");
  typed = String(typed || "").replace(/\s+$/, "");
  var errors = editDistance(target, typed);
  var accuracy = target.length ? Math.max(0, Math.round((1 - errors / target.length) * 100)) : 0;
  var minutes = Math.max(seconds || 0, 1) / 60;
  var wpm = Math.round((typed.length / 5) / minutes);
  var firstWrong = -1;
  for (var i = 0; i < Math.max(target.length, typed.length); i++) {
    if (target[i] !== typed[i]) { firstWrong = i; break; }
  }
  return { accuracy: accuracy, wpm: wpm, errors: errors, perfect: errors === 0, firstWrong: firstWrong };
};

var typingFeedback = function (target, typed, result) {
  var msg = result.accuracy + " percent accurate, " + result.wpm + " words a minute. ";
  if (result.perfect) return msg + "Perfect, no mistakes!";
  msg += result.errors + (result.errors === 1 ? " mistake. " : " mistakes. ");
  if (result.firstWrong >= 0) {
    var want = target[result.firstWrong];
    var got = typed[result.firstWrong];
    msg += "The first one is at character " + (result.firstWrong + 1) + ": " +
      (want === undefined ? "the line should end there." : "it should be " + spokenChar(want) + (got === undefined ? ", but the line stopped early." : ", you typed " + spokenChar(got) + "."));
  }
  return msg;
};

function spokenChar(c) {
  var names = { " ": "space", ".": "period", ",": "comma", ";": "semicolon", ":": "colon", "'": "apostrophe", "\"": "quote", "-": "dash", "_": "underscore", "/": "slash", "\\": "backslash", "|": "pipe", "~": "tilde", "@": "at sign", "!": "exclamation mark", "?": "question mark" };
  if (names[c]) return names[c];
  if (/[A-Z]/.test(c)) return "capital " + c;
  return c;
}


// ---- Sentence Lessons (110 lessons in 11 stages, added in 1.2.0) ----
// Every lesson tells you what each punctuation mark is and where its key is.

var PUNCT_INFO = {
  ".": ["Period", "press the Period key on the bottom letter row, right of the Comma key, with your right ring finger"],
  ",": ["Comma", "press the Comma key on the bottom letter row, right of M, with your right middle finger"],
  "?": ["Question mark", "hold Left Shift and press the Slash key at the right end of the bottom letter row, with your right little finger"],
  "!": ["Exclamation mark", "hold Right Shift and press the 1 key at the left end of the number row, with your left little finger"],
  ";": ["Semicolon", "press the Semicolon key on the home row, right of L, with your right little finger"],
  ":": ["Colon", "hold Left Shift and press the Semicolon key on the home row, right of L, with your right little finger"],
  "'": ["Apostrophe", "press the Apostrophe key on the home row, right of Semicolon, with your right little finger"],
  "\"": ["Quotation mark", "hold Left Shift and press the Apostrophe key on the home row, right of Semicolon, with your right little finger"],
  "-": ["Hyphen", "press the Minus key on the number row, right of 0, with your right little finger"],
  "(": ["Left parenthesis", "hold Left Shift and press the 9 key on the number row, with your right ring finger"],
  ")": ["Right parenthesis", "hold Left Shift and press the 0 key on the number row, with your right little finger"],
  "@": ["At sign", "hold Right Shift and press the 2 key on the number row, with your left ring finger"],
  "#": ["Number sign", "hold Right Shift and press the 3 key on the number row, with your left middle finger"],
  "$": ["Dollar sign", "hold Right Shift and press the 4 key on the number row, with your left pointer finger"],
  "%": ["Percent sign", "hold Right Shift and press the 5 key on the number row, with your left pointer finger"],
  "&": ["Ampersand", "hold Left Shift and press the 7 key on the number row, with your right pointer finger"],
  "*": ["Asterisk", "hold Left Shift and press the 8 key on the number row, with your right middle finger"],
  "/": ["Slash", "press the Slash key at the right end of the bottom letter row, with your right little finger"],
  "_": ["Underscore", "hold Left Shift and press the Minus key on the number row, right of 0, with your right little finger"],
  "=": ["Equals sign", "press the Equals key on the number row, right of Minus, with your right little finger"],
  "+": ["Plus sign", "hold Left Shift and press the Equals key on the number row, with your right little finger"],
  "~": ["Tilde", "hold Right Shift and press the Grave Accent key at the top left, left of 1, with your left little finger"],
  "|": ["Vertical bar", "hold Left Shift and press the Backslash key above Enter, with your right little finger"]
};

var SENTENCE_STAGES = [
  { id: "simple", name: "Stage 1: Simple Sentences", about: "One complete thought, a capital letter at the start, and a period at the end.", lines: [
    "The cat sleeps on the warm rug.", "Josh plays the drums every night.", "Carol reads a book before bed.", "The computer starts in ten seconds.", "My screen reader speaks very fast.",
    "We drink hot tea in the morning.", "The dog runs across the green yard.", "Rain falls softly on the roof.", "Sona helps me learn new skills.", "The keyboard has many useful keys."] },
  { id: "lists", name: "Stage 2: Simple Sentences with Lists", about: "Commas separate three or more things in a list.", lines: [
    "I bought apples, bread, and milk.", "Red, blue, and yellow are bright colors.", "Press Tab, Enter, or Escape.", "We packed shirts, socks, shoes, and hats.", "The lab has a desk, a chair, and a laptop.",
    "Cats, dogs, and birds live on our street.", "Copy, cut, and paste are basic commands.", "She likes music, movies, and long walks.", "The menu offers soup, salad, and pie.", "Linux, Windows, and macOS are operating systems."] },
  { id: "questions", name: "Stage 3: Questions", about: "A question ends with a question mark instead of a period.", lines: [
    "Where is the Enter key?", "Can you hear the screen reader?", "What time does the class start?", "Is the printer turned on?", "Why did the computer restart?",
    "Do you know your password?", "How many keys are on the keyboard?", "Which app do you use for email?", "Are you ready for the quiz?", "Who saved the file on the desktop?"] },
  { id: "exclamations", name: "Stage 4: Exclamations", about: "Strong feelings end with an exclamation mark.", lines: [
    "What a great job you did!", "The cake smells wonderful!", "Watch out for the step!", "I passed the typing test!", "That was an amazing song!",
    "Hooray, the update is done!", "You found every key!", "Wow, this game is so much fun!", "Stop, do not unplug the drive!", "Happy birthday, Carol!"] },
  { id: "compound", name: "Stage 5: Compound Sentences", about: "Two complete thoughts joined by a comma and a joining word: and, but, or, or so.", lines: [
    "I like coffee, but Josh prefers tea.", "The sun came out, and the snow melted.", "We can walk to the park, or we can drive.", "The battery was low, so I plugged in the charger.", "Carol typed the letter, and Josh mailed it.",
    "The file was large, but the download was quick.", "You can use the mouse, or you can use the keyboard.", "It started to rain, so we stayed inside.", "The music was loud, but the speech was clear.", "I saved my work, and then I shut down the computer."] },
  { id: "semicolons", name: "Stage 6: Compound Sentences with Semicolons", about: "A semicolon joins two complete thoughts without a joining word.", lines: [
    "The store was closed; we went home.", "I studied hard; the test felt easy.", "Josh plays drums; Carol sings.", "The screen went dark; the battery had died.", "Press Tab to move; press Space to choose.",
    "The wind was cold; we wore warm coats.", "Linux is free; it runs on many computers.", "She checked the log; the error was clear.", "The bread is fresh; the butter is soft.", "Backups matter; they keep your files safe."] },
  { id: "complex", name: "Stage 7: Complex Sentences", about: "A main thought plus a part that cannot stand alone, starting with words like when, because, if, or although. A comma follows that part when it comes first.", lines: [
    "When the bell rings, the class begins.", "Because it was late, we went to bed.", "Although the test was hard, I passed it.", "If you press Escape, the menu closes.", "After the update finished, the computer restarted.",
    "While Josh cooked dinner, Carol set the table.", "Since the Wi-Fi was down, we read books.", "Before you unplug the drive, eject it safely.", "The app that I installed works well.", "I will call you when I get home."] },
  { id: "compound-complex", name: "Stage 8: Compound-Complex Sentences", about: "Two complete thoughts and at least one part that cannot stand alone, all in one sentence.", lines: [
    "When the power went out, we lit candles, and Josh told stories.", "Although I was tired, I finished the lesson, but I skipped the quiz.", "Because the file was important, I saved a backup, and I emailed a copy.", "If the speech is too fast, open the settings, and lower the rate.", "After we ate lunch, Carol practiced typing, and Josh fixed the printer.",
    "The dog barked when the mail came, but the cat kept sleeping.", "Since the store was open late, we bought milk, and we picked up bread.", "When you finish the tour, take the quiz, or try a typing drill.", "I wanted to go outside, but it rained while I was getting ready.", "Before the class began, the teacher checked the sound, and everyone listened."] },
  { id: "quotes", name: "Stage 9: Apostrophes and Quotations", about: "Apostrophes make short forms and show who owns something; quotation marks show someone's exact words.", lines: [
    "I can't find my keys.", "Josh's drums are in the garage.", "It's time to start the lesson.", "The students' computers are new.", "We're going to the library today.",
    "\"Press Enter,\" said the teacher.", "Carol asked, \"Is the file saved?\"", "\"Great work!\" Josh shouted.", "The sign said \"Quiet Please\" in big letters.", "\"Don't forget your password,\" she said."] },
  { id: "colons", name: "Stage 10: Colons, Hyphens, and Parentheses", about: "A colon introduces a list or an explanation, a hyphen joins words, and parentheses add extra information.", lines: [
    "Bring three things: a pen, paper, and a laptop.", "The answer is simple: save often.", "This is a well-known shortcut for copying.", "The meeting (on Friday) is in room nine.", "Use the Escape key (top left corner) to cancel.",
    "Note: the lab closes early today.", "She is a part-time teacher and a full-time mom.", "The tour covers every key (all of them).", "We need two items: milk and eggs.", "The up-to-date guide (version two) is online."] },
  { id: "symbols", name: "Stage 11: Numbers, Times, Money, and Web Symbols", about: "Numbers, times, prices, percentages, email addresses, web addresses, and file names.", lines: [
    "The class starts at 10:30 in the morning.", "A new keyboard costs $25.", "The download is 75% done.", "Send the report to help@example.com today.", "Call me at 555-0123 after 6:00.",
    "Visit https://example.com/help for more tips.", "I typed 42 words per minute!", "The recipe needs 2 cups of flour & 3 eggs.", "Save the file as notes_2026.txt in your home folder.", "Use #1 for the first step and #2 for the next."] }
];

// Says a line the way you type it: punctuation by name, and capital before capital letters.
var speakTyping = function (text) {
  return String(text).split(" ").map(function (token) {
    var out = [];
    var word = "";
    var flush = function () { if (word) { out.push((/^[A-Z]/.test(word) ? "capital " : "") + word); word = ""; } };
    for (var i = 0; i < token.length; i++) {
      var c = token[i];
      if (PUNCT_INFO[c]) {
        flush();
        var inside = i > 0 && i < token.length - 1 && /[A-Za-z0-9]/.test(token[i + 1]);
        out.push(c === "." && inside ? "dot" : PUNCT_INFO[c][0].toLowerCase());
      } else {
        word += c;
      }
    }
    flush();
    return out.join(" ");
  }).join(" ");
};

// What each punctuation mark in the line is and where its key is, in the order they appear.
var punctuationGuide = function (text) {
  text = String(text);
  var seen = {};
  var parts = [];
  for (var i = 0; i < text.length; i++) {
    var c = text[i];
    if (PUNCT_INFO[c] && !seen[c]) {
      seen[c] = true;
      parts.push(PUNCT_INFO[c][0] + " (" + c + "): " + PUNCT_INFO[c][1] + ".");
    }
  }
  var extra = [];
  if (/[A-Z]/.test(text)) extra.push("Capital letters: hold the Shift key on the other hand from the letter, Right Shift for left-hand letters and Left Shift for right-hand letters.");
  if (/[0-9]/.test(text)) extra.push("Numbers: use the number row above the letters; 1 to 5 with the left hand and 6 to 0 with the right hand.");
  if (!parts.length) return extra.length ? "This line has no punctuation marks. " + extra.join(" ") : "This line has no punctuation marks.";
  return "Punctuation in this line: " + parts.join(" ") + (extra.length ? " Also: " + extra.join(" ") : "");
};

var SENTENCE_LESSONS = [];
SENTENCE_STAGES.forEach(function (st, si) {
  st.lines.forEach(function (line, li) {
    SENTENCE_LESSONS.push({
      id: "sentence-" + st.id + "-" + (li + 1), stage: st.id, title: st.name.replace(/^Stage \d+: /, "") + " " + (li + 1),
      level: "Stage " + (si + 1), text: line, spoken: speakTyping(line)
    });
  });
});

// Practice sets for the Typing Practice menus: the warm-up drills, then the 11 sentence stages.
var PRACTICE_SETS = [{ id: "warmup", name: "Warm-up Drills", about: "Short drills for each row of keys, numbers, and symbols.", items: TYPING_DRILLS }].concat(
  SENTENCE_STAGES.map(function (st) {
    return { id: st.id, name: st.name, about: st.about, items: SENTENCE_LESSONS.filter(function (l) { return l.stage === st.id; }) };
  }));
TYPING_DRILLS.concat(SENTENCE_LESSONS).forEach(function (d) { d.guide = punctuationGuide(d.text); });

var getPracticeSet = function (id) {
  for (var i = 0; i < PRACTICE_SETS.length; i++) if (PRACTICE_SETS[i].id === id) return PRACTICE_SETS[i];
  return null;
};
var practiceSetOf = function (drillId) {
  for (var i = 0; i < PRACTICE_SETS.length; i++) {
    if (PRACTICE_SETS[i].items.some(function (d) { return d.id === drillId; })) return PRACTICE_SETS[i];
  }
  return null;
};
// The next lesson after this one, going on to the next set at the end of a set.
var nextPracticeItem = function (drillId) {
  var all = [];
  PRACTICE_SETS.forEach(function (s) { all = all.concat(s.items); });
  var i = all.map(function (d) { return d.id; }).indexOf(drillId);
  return all[(i + 1) % all.length];
};

// ---- Typing Quizzes (added in 1.2.0) ----
// Four quizzes of 10 rounds: simple and fun, with points, streaks, stars, and hints.
// There is no time limit; typing quickly only adds bonus points.

var QUIZ_ROUNDS = 10;
var TYPING_QUIZZES = [
  { id: "tq-keys", name: "Quiz 1: Find the Key (Easy)", about: "I name a punctuation mark, a number, or a capital letter. Press it. Each answer is one key, so it checks itself as soon as you type." },
  { id: "tq-words", name: "Quiz 2: Word Sprint (Medium)", about: "Type each computer word exactly, then press Enter." },
  { id: "tq-sentences", name: "Quiz 3: Sentence Challenge (Hard)", about: "Type each sentence with at least 90 percent accuracy, then press Enter." },
  { id: "tq-fix", name: "Quiz 4: Punctuation Detective (Expert)", about: "I say a sentence with no capital letters and no punctuation. Type it with the right capitals and punctuation, then press Enter. Names and the word I start with a capital. In lists, and when joining two sentences, put a comma before and, but, or, or so." }
];

var QUIZ_WORDS = ["keyboard", "screen", "mouse", "password", "folder", "laptop", "printer", "update", "backup", "browser",
  "email", "desktop", "terminal", "speech", "braille", "headphones", "network", "battery", "monitor", "download",
  "shortcut", "cursor", "settings", "program", "website", "Linux", "Sona", "Windows", "Wi-Fi", "don't",
  "it's", "copy", "paste", "undo", "escape", "volume", "bluetooth", "microphone", "keyboarding", "accessible"];

var QUIZ_CHEERS = ["Correct!", "Nice!", "Great job!", "You got it!", "Well done!", "Super!"];

function quizShuffle(list, rnd) {
  var a = list.slice();
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(rnd() * (i + 1));
    var t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

function spellOut(word) {
  return word.split("").map(function (c) { return PUNCT_INFO[c] ? PUNCT_INFO[c][0].toLowerCase() : (/[A-Z]/.test(c) ? "capital " + c : c); }).join(" ");
}

// Sentences that have one clear right answer once capitals and punctuation are taken away.
var FIX_NAMES = ["I", "Josh", "Carol", "Sona", "Linux", "Windows"];
var FIX_POOL = SENTENCE_LESSONS.filter(function (l) {
  if (["simple", "lists", "questions", "compound", "complex"].indexOf(l.stage) === -1) return false;
  var words = l.text.replace(/[^A-Za-z' ]/g, "").split(" ");
  return words.every(function (w, i) { return i === 0 || !/[A-Z]/.test(w) || FIX_NAMES.indexOf(w) !== -1; }) && !/[A-Z]/.test(words.join("").replace(/\b[A-Z]/g, ""));
});

function stripSentence(text) {
  return text.toLowerCase().replace(/[.,?!;:"()]/g, "").replace(/\s+/g, " ").trim();
}

// Makes a new quiz. rnd is a random number function (Math.random unless a test passes its own).
var makeTypingQuiz = function (quizId, rnd) {
  rnd = rnd || Math.random;
  var rounds = [];
  if (quizId === "tq-keys") {
    var marks = quizShuffle(Object.keys(PUNCT_INFO), rnd).slice(0, 6).map(function (c) {
      return { kind: "key", prompt: "Type the " + PUNCT_INFO[c][0].toLowerCase(), spoken: "Type the " + PUNCT_INFO[c][0].toLowerCase() + ".", answer: c,
        hint: PUNCT_INFO[c][0] + ": " + PUNCT_INFO[c][1] + "." };
    });
    var digits = quizShuffle("0123456789".split(""), rnd).slice(0, 2).map(function (d) {
      return { kind: "key", prompt: "Type the number " + d, spoken: "Type the number " + d + ".", answer: d, hint: "Numbers are on the number row above the letters; 1 to 5 with the left hand and 6 to 0 with the right." };
    });
    var caps = quizShuffle("ABCDEFGHIJKLMNOPQRSTUVWXYZ".split(""), rnd).slice(0, 2).map(function (L) {
      var k = typeof KEY_BY_CODE !== "undefined" ? KEY_BY_CODE["Key" + L] : null;
      return { kind: "key", prompt: "Type a capital " + L, spoken: "Type a capital " + L + ".", answer: L,
        hint: "Hold Shift and press " + L + ". " + (k ? "The " + L + " key is " + k.where : "") };
    });
    rounds = quizShuffle(marks.concat(digits, caps), rnd);
  } else if (quizId === "tq-words") {
    rounds = quizShuffle(QUIZ_WORDS, rnd).slice(0, QUIZ_ROUNDS).map(function (w) {
      return { kind: "word", prompt: "Type the word: " + w, spoken: "Type the word " + w + ".", answer: w, hint: "It is spelled: " + spellOut(w) + "." };
    });
  } else if (quizId === "tq-sentences") {
    rounds = quizShuffle(SENTENCE_LESSONS, rnd).slice(0, QUIZ_ROUNDS).map(function (l) {
      return { kind: "sentence", prompt: "Type: " + l.text, spoken: "Type: " + l.spoken + ".", answer: l.text, hint: l.guide };
    });
  } else if (quizId === "tq-fix") {
    rounds = quizShuffle(FIX_POOL, rnd).slice(0, QUIZ_ROUNDS).map(function (l) {
      var plain = stripSentence(l.text);
      return { kind: "fix", prompt: "Fix it: " + plain, spoken: "Add the capitals and punctuation: " + plain + ".", answer: l.text,
        hint: "This sentence needs: " + l.guide.replace(/^Punctuation in this line: /, "") };
    });
  }
  return { id: quizId, rounds: rounds, index: 0, score: 0, streak: 0, bestStreak: 0, correct: 0 };
};

// Grades one round and updates the quiz. seconds is how long the round took.
var gradeTypingRound = function (quiz, typed, seconds, usedHint) {
  var round = quiz.rounds[quiz.index];
  typed = String(typed || "");
  var clean = typed.replace(/\s+/g, " ").trim();
  var correct = false, accuracy = 0, why = "";
  if (round.kind === "key") {
    correct = typed === round.answer || clean === round.answer;
    accuracy = correct ? 100 : 0;
    if (!correct) {
      var got = typed ? typed[0] : "";
      why = "You typed " + (got ? spellOut(got) : "nothing") + ". " + round.hint;
    }
  } else if (round.kind === "word") {
    correct = clean === round.answer;
    accuracy = scoreTyping(round.answer, clean, seconds).accuracy;
    if (!correct) why = "The word " + round.answer + " is spelled: " + spellOut(round.answer) + ".";
  } else {
    var r = scoreTyping(round.answer, clean, seconds);
    accuracy = r.accuracy;
    correct = round.kind === "sentence" ? r.accuracy >= 90 : r.perfect;
    if (!correct) why = (round.kind === "fix" ? "The answer is: " + round.answer + " " : "") + typingFeedback(round.answer, clean, r);
  }
  var points = 0, bonus = 0;
  if (correct) {
    quiz.streak++;
    quiz.correct++;
    quiz.bestStreak = Math.max(quiz.bestStreak, quiz.streak);
    var expected = 2 + round.answer.length * 0.6;
    bonus = seconds <= expected * 0.5 ? 5 : (seconds <= expected ? 3 : (seconds <= expected * 2 ? 1 : 0));
    var streakBonus = quiz.streak >= 3 ? Math.min(quiz.streak - 2, 5) : 0;
    points = 10 + bonus + streakBonus;
    if (usedHint) points = Math.floor(points / 2);
    quiz.score += points;
  } else {
    quiz.streak = 0;
  }
  quiz.index++;
  var cheer = QUIZ_CHEERS[(quiz.correct + quiz.index) % QUIZ_CHEERS.length];
  var message = correct
    ? cheer + " Plus " + points + " points" + (bonus ? ", with a speed bonus" : "") + (usedHint ? ", half for the hint" : "") + "." +
      (quiz.streak === 3 ? " Three in a row, streak bonus!" : quiz.streak === 5 ? " Five in a row, you are on fire!" : quiz.streak === 10 ? " Ten in a row, perfect!" : "")
    : "Not quite. " + why;
  return { correct: correct, points: points, accuracy: accuracy, streak: quiz.streak, message: message, done: quiz.index >= quiz.rounds.length };
};

var quizStars = function (correct) { return correct >= QUIZ_ROUNDS ? 3 : (correct >= 8 ? 2 : (correct >= 5 ? 1 : 0)); };

var typingQuizSummary = function (quiz) {
  var stars = quizStars(quiz.correct);
  return "Quiz finished! You got " + quiz.correct + " of " + quiz.rounds.length + " right and scored " + quiz.score + " points. " +
    "Your best streak was " + quiz.bestStreak + ". " +
    (stars === 3 ? "Three stars, a perfect quiz!" : stars === 2 ? "Two stars! Get all 10 right for three stars." : stars === 1 ? "One star! Get 8 right for two stars." : "No stars yet. Get 5 right for your first star. Try again!");
};

var typingQuizRoundText = function (quiz) {
  var round = quiz.rounds[quiz.index];
  if (!round) return "";
  return "Round " + (quiz.index + 1) + " of " + quiz.rounds.length + ". Score " + quiz.score + (quiz.streak >= 2 ? ", streak " + quiz.streak : "") + ". " + round.spoken;
};

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    KEY_GROUPS: KEY_GROUPS, KEYS: KEYS, TOUR_ORDER: TOUR_ORDER, TYPING_DRILLS: TYPING_DRILLS,
    findKeyByCode: findKeyByCode, findKeyByHardware: findKeyByHardware, getKey: getKey, getDrill: getDrill,
    describeKey: describeKey, tourPrompt: tourPrompt, scoreTyping: scoreTyping, typingFeedback: typingFeedback,
    PUNCT_INFO: PUNCT_INFO, SENTENCE_STAGES: SENTENCE_STAGES, SENTENCE_LESSONS: SENTENCE_LESSONS, PRACTICE_SETS: PRACTICE_SETS,
    speakTyping: speakTyping, punctuationGuide: punctuationGuide, getPracticeSet: getPracticeSet, practiceSetOf: practiceSetOf, nextPracticeItem: nextPracticeItem,
    TYPING_QUIZZES: TYPING_QUIZZES, QUIZ_ROUNDS: QUIZ_ROUNDS, FIX_POOL: FIX_POOL, makeTypingQuiz: makeTypingQuiz, gradeTypingRound: gradeTypingRound,
    quizStars: quizStars, typingQuizSummary: typingQuizSummary, typingQuizRoundText: typingQuizRoundText, stripSentence: stripSentence
  };
}
