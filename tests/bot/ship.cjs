// Puts the best bot the tests found into the game: its settings become the defaults in strategist-bot.js, and what it
// learned becomes strategist-mind.js (loaded by index.html, served by server/index.js). Safe to run again.
//   node tests/bot/ship.cjs <best.json from ladder.cjs>
"use strict";
const fs = require("fs"), path = require("path"), assert = require("node:assert/strict");
const ROOT = path.resolve(__dirname, "../.."), at = (f) => path.join(ROOT, f), read = (f) => fs.readFileSync(at(f), "utf8");
const { brain, ...set } = JSON.parse(fs.readFileSync(process.argv[2], "utf8")).set;
const mind = JSON.parse(fs.readFileSync(brain, "utf8").replace(/^[^{]*/, "").replace(/;\s*$/, ""));

let bot = read("strategist-bot.js");
for (const [k, v] of Object.entries(set)) {
  assert.equal(typeof v, "number", `${k} is not a number`);
  const line = new RegExp(`^(    ${k}: )-?[\\d.]+`, "m");
  assert.equal((bot.match(new RegExp(line.source, "gm")) || []).length, 1, `setting ${k} should be in strategist-bot.js once`);
  bot = bot.replace(line, `$1${v}`);
}
const code = `// What the Strategist bot learned from ${mind.games || "its"} games against itself: how much each thing it sees says about who wins.\n// Written by tests/bot/ship.cjs. Used by strategist-bot.js.\nwindow.CORN_STRATEGIST_MIND = ${JSON.stringify(mind)};\n`;
let page = read("index.html"), server = read("server/index.js");
if (!page.includes("strategist-mind.js")) {
  assert.ok(/^ *<script src="strategist-bot\.js/m.test(page), "index.html doesn't load strategist-bot.js");
  page = page.replace(/^( *)<script src="strategist-bot\.js(\?v=[^"]*)?"><\/script>/m, (m, pad, v) => `${pad}<script src="strategist-mind.js${v || ""}"></script>\n${m}`);
}
if (!server.includes('"/strategist-mind.js"')) {
  assert.ok(server.includes('  "/strategist-bot.js",'), "server/index.js doesn't serve strategist-bot.js");
  server = server.replace('  "/strategist-bot.js",', '  "/strategist-mind.js",\n  "/strategist-bot.js",');
}
fs.writeFileSync(at("strategist-mind.js"), code); fs.writeFileSync(at("strategist-bot.js"), bot); fs.writeFileSync(at("index.html"), page); fs.writeFileSync(at("server/index.js"), server);

// Read it back the way the game does.
const g = require("./scene.cjs").game();
const now = g.json("return { tuning: CornStrategist.tuning, mind: CornStrategist.mind }");
for (const k in set) assert.equal(now.tuning[k], set[k], k);
assert.deepEqual(now.mind, mind);
console.log(`shipped: ${Object.entries(set).map(([k, v]) => k + "=" + v).join(", ")}; learned from ${mind.games} games`);
process.exit(0);
