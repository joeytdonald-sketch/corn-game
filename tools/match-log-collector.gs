// The Corn Game: match log collector (Google Apps Script).
//
// The game sends every finished match here. Each one is saved as a JSON file
// in a Drive folder, "Corn Game match logs", and gets one row in the
// spreadsheet "Corn Game match stats" in that folder. Both are made on the
// first match.
//
// Set up once (script.google.com):
//   1. New project, paste this whole file over the starter code, save.
//   2. Deploy > New deployment > type "Web app".
//      Execute as: Me.  Who has access: Anyone.  Deploy, and allow access.
//   3. Copy the Web app URL (ends in /exec) and give it to Claude.
//
// TOKEN must match MATCH_LOG_TOKEN in match-upload.js. It only keeps out
// stray requests: anyone reading the game's code can see it.

const TOKEN = "hvNOi4bAc850LZJVwEOwS2zr";
const FOLDER_NAME = "Corn Game match logs";
const SHEET_NAME = "Corn Game match stats";
const SEATS = ["P1", "P2", "P3", "P4"];
const HEADERS = [
  "Received", "Game version", "Online", "Players", "Winner", "Winner faction", "Winner leader", "Rounds",
  "P1", "P2", "P3", "P4",
  "P1 damage dealt", "P2 damage dealt", "P3 damage dealt", "P4 damage dealt",
  "P1 cards played", "P2 cards played", "P3 cards played", "P4 cards played",
  "Terrain seed", "Match id", "Log file"
];

function doPost(e) {
  let body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (error) {
    return reply({ ok: false, error: "bad json" });
  }
  if (!body || body.token !== TOKEN || !body.log || body.log.format !== "corn-game-match-log") {
    return reply({ ok: false, error: "rejected" });
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const { folder, sheet } = storage();
    const log = body.log;
    const matchId = String(body.matchId || "").slice(0, 120);
    // The same match sent twice (a retry) is stored once.
    if (matchId && sheet.getLastRow() > 1) {
      const ids = sheet.getRange(2, HEADERS.indexOf("Match id") + 1, sheet.getLastRow() - 1, 1).getValues();
      if (ids.some((row) => row[0] === matchId)) return reply({ ok: true, duplicate: true });
    }
    const seats = Array.isArray(log.seats) ? log.seats : [];
    const bySeat = {};
    seats.forEach((s) => { bySeat[s.seat] = s; });
    const players = (log.matchAnalytics && log.matchAnalytics.players) || {};
    const winner = log.result && log.result.winner;
    const stamp = Utilities.formatDate(new Date(), "Etc/UTC", "yyyy-MM-dd_HH-mm-ss");
    const vs = seats.map((s) => `${s.faction}-${String(s.leader || "").split(",")[0]}`).join("_vs_").replace(/[^A-Za-z0-9_-]/g, "");
    const file = folder.createFile(`${stamp}_v${log.gameVersion}_${vs}.json`, JSON.stringify(log), "application/json");
    const label = (s) => s ? `${s.faction} · ${s.leader}${s.bot ? " (bot)" : ""}` : "";
    sheet.appendRow([
      new Date(), log.gameVersion, !!log.online, seats.length,
      winner || "", bySeat[winner] ? bySeat[winner].faction : "", bySeat[winner] ? bySeat[winner].leader : "",
      log.result ? log.result.turnNumber : "",
      ...SEATS.map((seat) => label(bySeat[seat])),
      ...SEATS.map((seat) => players[seat] ? (players[seat].combatDamageDealt || 0) + (players[seat].spellAndAbilityDamageDealt || 0) : ""),
      ...SEATS.map((seat) => players[seat] ? players[seat].cardsPlayed || 0 : ""),
      (log.matchSetup && log.matchSetup.terrainSeed) || "", matchId, file.getUrl()
    ]);
    return reply({ ok: true });
  } finally {
    lock.releaseLock();
  }
}

// A browser visit to the URL: shows that the collector is up.
function doGet() {
  return reply({ ok: true, collector: "corn-game-match-logs" });
}

function storage() {
  const props = PropertiesService.getScriptProperties();
  let folderId = props.getProperty("folderId");
  let sheetId = props.getProperty("sheetId");
  if (!folderId) {
    folderId = DriveApp.createFolder(FOLDER_NAME).getId();
    props.setProperty("folderId", folderId);
  }
  const folder = DriveApp.getFolderById(folderId);
  if (!sheetId) {
    const spreadsheet = SpreadsheetApp.create(SHEET_NAME);
    DriveApp.getFileById(spreadsheet.getId()).moveTo(folder);
    const first = spreadsheet.getSheets()[0];
    first.setName("Matches");
    first.appendRow(HEADERS);
    first.setFrozenRows(1);
    first.getRange(1, 1, 1, HEADERS.length).setFontWeight("bold");
    sheetId = spreadsheet.getId();
    props.setProperty("sheetId", sheetId);
  }
  return { folder, sheet: SpreadsheetApp.openById(sheetId).getSheets()[0] };
}

function reply(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}
