// v0.214.0: the game's scripts go out without their comments and indentation. The files in the repository stay as they are:
// this happens as a file is sent, and the server remembers the result.
//
// Nothing is renamed or reordered, and every line break that could matter stays, so the slim script is the same program
// (test/server/slim.test.js compares the two for every script of the game). Licence notices (/*! ... */, @license) are kept.
import { Script } from "node:vm";

const WORD = /[\p{ID_Continue}$\u200c\u200d\\]/u;
const NAME = /[\p{ID_Continue}$\u200c\u200d\\]+/uy, SPACE = /[^\S\n\r\u2028\u2029]+/y, REST = /[^\n\r\u2028\u2029]*/y;
// After these words a "/" starts a regular expression, not a division.
const BEFORE_REGEX = new Set(["return", "typeof", "instanceof", "in", "of", "new", "delete", "void", "throw", "case", "do", "else", "yield", "await"]);
// After the ")" of these it does too: if (x) /re/.test(y)
const HEAD = new Set(["if", "while", "for", "with"]);

export function slimScript(source) {
  const n = source.length, out = [];
  let i = 0, tail = "";   // tail: the last character written
  let last = "";          // the last thing that was not a space or a comment: a word, or one character
  let line = false, gap = false; // a line break or a space is owed before the next thing
  const open = [];        // brackets: { ch, head } and, for `${`, { ch: "`" }
  let closedHead = false; // the last ")" closed the brackets of an if, while, for or with
  const put = (text, name) => {
    if (line) { if (tail) out.push("\n"); }
    else if (gap && tail && ((WORD.test(tail) && WORD.test(text[0])) || ("+-/!".includes(text[0]) && "+-/<>!".includes(tail)) || (text[0] === "." && tail >= "0" && tail <= "9"))) out.push(" ");
    line = gap = false;
    out.push(text);
    tail = text[text.length - 1];
    last = name ?? text;
  };
  const upTo = (rule, from) => { rule.lastIndex = from; return rule.exec(source)?.[0] ?? ""; };
  const template = (from) => { // from: just after the ` or the } that goes on with it. Returns where the text stops.
    let j = from;
    for (; j < n; j++) {
      if (source[j] === "\\") j++;
      else if (source[j] === "`") return { end: j + 1, more: false };
      else if (source[j] === "$" && source[j + 1] === "{") return { end: j + 2, more: true };
    }
    throw new Error("unfinished template");
  };
  while (i < n) {
    const c = source[i], d = source[i + 1];
    if (c === "\n" || c === "\r" || c === "\u2028" || c === "\u2029") { line = true; i++; continue; }
    const space = c === " " || c === "\t" || c > "~" ? upTo(SPACE, i) : "";
    if (space) { gap = true; i += space.length; continue; }
    if (c === "/" && d === "/") { // to the end of the line; the line break itself still counts
      const text = upTo(REST, i);
      if (/@license|@preserve|^\/\/!/.test(text)) { const was = last; line = true; put(text, was); line = true; }
      gap = true; i += text.length; continue;
    }
    if (c === "/" && d === "*") {
      const j = source.indexOf("*/", i + 2); if (j < 0) throw new Error("unfinished comment");
      const text = source.slice(i, j + 2);
      if (/^\/\*!|@license|@preserve/.test(text)) { const was = last; put(text, was); }
      if (/[\n\r\u2028\u2029]/.test(text)) line = true; else gap = true;
      i = j + 2; continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1; while (j < n && source[j] !== c) { if (source[j] === "\\") j++; else if (source[j] === "\n") throw new Error("unfinished string"); j++; }
      put(source.slice(i, j + 1), '"'); i = j + 1; continue;
    }
    if (c === "`") {
      const t = template(i + 1);
      put(source.slice(i, t.end), t.more ? "(" : '"'); if (t.more) open.push({ ch: "`" }); i = t.end; continue;
    }
    if (c === "}" && open.at(-1)?.ch === "`") {
      const t = template(i + 1); open.pop();
      put(source.slice(i, t.end), t.more ? "(" : '"'); if (t.more) open.push({ ch: "`" }); i = t.end; continue;
    }
    if (c === "/") {
      const word = WORD.test(last.at(-1) || "") && last !== '"';
      const divides = word ? !BEFORE_REGEX.has(last) : last === '"' || last === "]" || (last === ")" && !closedHead) || last === "++" || last === "--";
      // After a "}" it can be either. No script of the game does that, so it is not guessed at.
      if (last === "}") throw new Error("a / after a }");
      if (!divides) {
        let j = i + 1, set = false;
        for (; ; j++) {
          if (j >= n || source[j] === "\n") throw new Error("unfinished regular expression");
          if (source[j] === "\\") j++;
          else if (source[j] === "[") set = true;
          else if (source[j] === "]") set = false;
          else if (source[j] === "/" && !set) break;
        }
        j++; j += upTo(NAME, j).length;
        put(source.slice(i, j), '"'); i = j; continue;
      }
    }
    const text = upTo(NAME, i);
    if (text) { put(text, last === "." ? "x" : text); i += text.length; continue; } // a.return is a name like any other
    if (c === "(") { open.push({ ch: c, head: HEAD.has(last) }); put(c); i++; continue; }
    if (c === "[" || c === "{") { open.push({ ch: c }); put(c); i++; continue; }
    if (c === ")" || c === "]" || c === "}") { const was = open.pop(); if (!was) throw new Error("a bracket too many"); put(c); closedHead = !!was.head; i++; continue; }
    if ((c === "+" || c === "-") && d === c) { put(c + d); i += 2; continue; }
    put(c); i++;
  }
  if (open.length) throw new Error("a bracket too few");
  return out.join("") + "\n";
}

// The slim script, or the script as it is when anything about it is unusual.
export function slimOrSame(source, name = "script") {
  try {
    const slim = slimScript(source);
    new Script(slim, { filename: name }); // reads it without running it
    return slim;
  } catch { return source; }
}
