import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { runInNewContext } from "node:vm";

import { slimOrSame, slimScript } from "../../server/slim.js";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
// Every script a page of the game loads.
const scripts = [...new Set(["index.html", "tools.html"].flatMap((page) => [...readFileSync(path.join(ROOT_DIR, page), "utf8").matchAll(/<script[^>]*\ssrc="([^"?#:]+\.js)/g)].map((m) => m[1])))].filter((f) => !f.startsWith("vendor/"));

test("comments and indentation go, everything that counts stays", () => {
  const cases = [
    ["a = 1; // one\n\n\n   b = /* two */ 2;", "a=1;\nb=2;\n"],
    ["x = \"// not a comment\" + '/* nor this */';", "x=\"// not a comment\"+'/* nor this */';\n"],
    ["x = `a // b ${ y /* gone */ } /* c */\n   d`;", "x=`a // b ${y} /* c */\n   d`;\n"],
    ["x = `${ `in ${ 1 } side` }`;", "x=`${`in ${1} side`}`;\n"],
    ["r = /[/*]\\/\\//g; q = a / b / c;", "r=/[/*]\\/\\//g;q=a/b/c;\n"],
    ["if (a) /x/.test(b); y = (a) / 2;", "if(a)/x/.test(b);y=(a)/2;\n"],
    ["return / a/.source", "return/ a/.source\n"],
    ["a + +b - -c + ++d; e = f\n++g", "a+ +b- -c+ ++d;e=f\n++g\n"],
    ["a = b < ! --c;", "a=b< ! --c;\n"],
    ["1 .toFixed(); a. return / 2", "1 .toFixed();a.return/2\n"],
    ["/*! licence */\nx = 1; // @license MIT\ny = 2", "/*! licence */\nx=1;\n// @license MIT\ny=2\n"],
    ["a = 1 /* over\n two lines */ b = 2", "a=1\nb=2\n"]
  ];
  for (const [from, to] of cases) assert.equal(slimScript(from), to, from);
});

test("a script it can't read goes out as it is", () => {
  for (const odd of ["x = `never closed", "x = {} / 2; }", "f() {", "a = 1;;; ) b"]) assert.equal(slimOrSame(odd), odd);
});

test("the slim script does the same as the full one", () => {
  const code = "/* sum */ var out = []; // list\nfor (let i = 0; i < 3; i++) { out.push(`${ i } / ${ i / 2 }`); }\nout.push(/a\\/b/.test(\"a/b\"), 5 - -3, \"a  b\");\nout";
  assert.deepEqual([...runInNewContext(slimScript(code))], [...runInNewContext(code)]);
});

test("every script of the game gets slimmer and none is left as it was", () => {
  assert.ok(scripts.length > 100, `${scripts.length} scripts found`);
  for (const file of scripts) {
    const source = readFileSync(path.join(ROOT_DIR, file), "utf8");
    assert.notEqual(slimOrSame(source, file), source, file);
  }
});

// Node's own parser reads both and they have to be the same program, down to every name, number and string.
test("every script of the game is still the same program", (t) => {
  const child = `
    const { readFileSync } = require("node:fs"), acorn = require("internal/deps/acorn/acorn/dist/acorn");
    const skip = new Set(["start", "end", "raw"]);
    const tree = (s) => JSON.stringify(acorn.parse(s, { ecmaVersion: "latest" }), (k, v) => (skip.has(k) ? undefined : typeof v === "bigint" ? String(v) : v));
    import(${JSON.stringify(new URL("../../server/slim.js", import.meta.url).href)}).then(({ slimScript }) => {
      const changed = JSON.parse(process.argv[1]).filter((f) => { const s = readFileSync(f, "utf8"); return tree(s) !== tree(slimScript(s)); });
      console.log(JSON.stringify(changed));
    });`;
  let answer;
  try {
    answer = execFileSync(process.execPath, ["--expose-internals", "-e", child, JSON.stringify(scripts.map((f) => path.join(ROOT_DIR, f)))], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (error) {
    if (/Cannot find module 'internal/.test(String(error.stderr))) return t.skip("this Node has no parser to borrow");
    throw error;
  }
  assert.deepEqual(JSON.parse(answer), []);
});
