import { createReadStream } from "node:fs";
import { readFile, realpath, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
import { createServer as createHttpServer } from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { WebSocket, WebSocketServer } from "ws";

import { ProtocolError, RoomManager } from "./room-manager.js";
import { slimOrSame } from "./slim.js";

const SERVER_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT_DIR = path.resolve(SERVER_DIR, "..");
const DEFAULT_HOST = "127.0.0.1";
const DEFAULT_PORT = 5173;
const PUBLIC_ROOT_FILES = new Set([
  "/index.html",
  "/game.js",
  "/ui-polish.js",
  "/combat-forecast.js",
  "/tile-language.js",
  "/styles.css",
  "/multiplayer-client.js",
  "/multiseat.js",
  "/mana-pips.js",
  "/board-overlay.js",
  "/visual-pass.js",
  "/forest-cover.js",
  "/layout-board-first.js",
  "/board-hud.js",
  "/board-pieces.js",
  "/board-side-panel.js",
  "/new-cards.js",
  "/daemons.js",
  "/leaders.js",
  "/card-pool.js",
  "/draft.js",
  "/sim.js",
  "/leader-banners.js",
  "/art-pass.js",
  "/art-manifest.js",
  "/art-lookup.js", "/expansion-rules.js", "/expansion-cards.js", "/sylphs.js",
  "/setup-screen.js",
  "/zone-markers.js",
  "/target-clicks.js",
  "/match-log.js",
  "/match-upload.js",
  "/spell-fx.js",
  "/victory.js",
  "/playtest-v0151.js",
  "/roster-v0152.js",
  "/hand-pin-version.js",
  "/push-preview.js",
  "/spawn-paths.js",
  "/sound-motion.js",
  "/action-feed.js",
  "/combat-fx.js",
  "/leader-strikes.js",
  "/battle-cutin.js", "/leader-video.js",
  "/new-tiles.js",
  "/action-cues.js",
  "/mulligan.js",
  "/xcost.js",
  "/leader-decks.js",
  "/finishers.js",
  "/hellfire.js",
  "/cancel-action.js",
  "/leader-presence.js",
  "/well-draw.js",
  "/online-lobby.js",
  "/perf.js",
  "/leader-rules-v0152.js",
  "/planner-bot.js",
  "/strategist-mind.js",
  "/strategist-bot.js",
  "/ability-focus.js", "/draw-units-v0154.js", "/decks-v0154.js", "/decks-screen.js", "/living-card.js", "/rarity.js", "/saga-board.js", "/mechanics-v0156.js", "/series-v0157.js",
  "/rail-trim.js",
  "/playtest-v01587.js",
  "/ally-buffs.js",
  "/phone-fit.js",
  "/playtest-v01589.js",
  "/playtest-v015812.js",
  "/removal-v015815.js",
  "/dwarves.js",
  "/duneborn.js",
  "/cards-v0194.js",
  "/dwarf-leaders.js",
  "/dwarf-dragons.js",
  "/melt.js",
  "/evolve.js",
  "/evolve-screen.js",
  "/decks-v0203.js",
  "/sun-glass.js",
  "/tunnel.js",
  "/duelist.js",
  "/molten-king.js",
  "/moult.js",
  "/harvest-run.js", "/harvest-cards.js", "/harvest-boss-fx.js", "/saga-preview.js",
  "/title-screen.js", "/packs.js", "/setup-tidy.js",
  "/match-screens.js",
  "/opponents.js",
  "/settings.js",
  "/replay.js",
  "/puzzles.js",
  "/first-match.js",
  "/ui-sounds.js",
  "/save-move.js",
  "/spectate.js",
  "/phone-layout.js",
  "/tile-art.js",
  "/board3d.js",
  "/ui-stone.js",
  "/vendor/three.module.min.js",
  "/vendor/three-LICENSE.txt",
  "/tools.html",
  "/boot-done.js",
  "/deck_upload_template_v0_66.json",
  "/favicon.ico"
]);
const PUBLIC_PATH_PREFIXES = ["/assets/", "/public/", "/data/"];
// v0.214.0: the docs folder also holds private notes (balance reports, plans, hand-overs), so only the pages index.html
// links to are served, by exact name. A new docs file stays private until it is added here.
const PUBLIC_DOCS = new Set([
  "art_integration_notes_v0_102.md", "art_link_audit_v0_104.html", "art_manifest_refactor_v0_44.html", "board_action_dock_v0_84.html",
  "board_inspection_cards_v0_79.html", "board_orientation_toggle_v0_53.html", "board_overlay_followup_v0_82.html",
  "board_visibility_overlay_v0_81.html", "bot_leader_guard_v0_71.html", "bot_setup_checkbox_fix_v0_59.html", "canva_command_rail_v0_75.html",
  "canva_layout_lock_v0_76.html", "canva_layout_reset_v0_77.html", "canva_layout_tuning_v0_78.html", "canva_precise_layout_v0_80.html",
  "card_art_sanity_v0_70.html", "card_preview_legacy_override_v0_92.html", "card_preview_length_v0_94.html", "card_preview_source_fix_v0_103.html",
  "Corn_Game_Player_Quickstart_v0_21.docx", "Corn_Game_Record_of_Work_v0_21.docx", "declutter_bot_recovery_v0_73.html",
  "inspector_threat_combat_fix_v0_86.html", "layout_dock_preview_fix_v0_85.html", "layout_followup_v0_83.html", "layout_reflow_v0_51.html",
  "leader_card_dimensions_v0_101.html", "leader_health_bars_v0_63.html", "leader_health_bars_v0_64.html", "mana_wells_v0_61.html",
  "modernised_art_runtime_import_v0_45.html", "playability_hud_v0_72.html", "playability_ui_polish_v0_52.html", "playtest_bot_alpha_v0_58.html",
  "playtest_clarity_reliability_v0_62.html", "premium_leader_runtime_import_v0_46.html", "preview_filter_length_v0_95.html",
  "preview_turn_filters_v0_88.html", "quickstart.html", "rail_narrow_card_preview_v0_90.html", "rail_narrow_preview_repair_v0_91.html",
  "rail_tools_filters_fix_v0_87.html", "right_rail_layout_v0_74.html", "right_rail_stability_v0_89.html", "setup_deck_upload_v0_66.html",
  "stable_rebase_v0_100.html", "starter_playtest_pack_v0_36.html", "terrain_clarity_patch_v0_49.html", "thalassa_spellveil_v0_65.html",
  "threat_privacy_leader_preview_v0_97.html", "tile_registry_v0_68.html", "tile_sync_patch_v0_55.html", "tile_threat_dom_fix_v0_96.html",
  "tile_threat_preview_v0_69.html", "tile_visual_rollback_v0_57.html", "traditional_hand_zone_v0_50.html", "ui_reskin_foundation_v0_47.html",
  "ui_skin_v0_02_import_v0_54.html", "unique_art_implementation_v0_105.html", "unit_tokens_and_skin_restore_v0_67.html"
].map((name) => `/docs/${name}`));

const LEGACY_ART_RELOCATIONS = new Map([
  ["assets/art/elphin/elphin_faelan.png", "assets/art/leaders/elphin_faelan.png"],
  ["assets/art/humanum/humanum_darius.png", "assets/art/leaders/humanum_darius.png"],
  ["assets/art/nereids/nereid_leader.png", "assets/art/leaders/nereid_leader.png"],
  ["assets/art/support/building_encampment.png", "assets/art/buildings/building_encampment.png"]
]);

// Content hash per file, remembered until the file changes (size or time).
const contentTags = new Map();
async function content(filePath, fileStat) {
  const known = contentTags.get(filePath);
  if (known && known.size === fileStat.size && known.mtimeMs === fileStat.mtimeMs) return known;
  let body = await readFile(filePath);
  // v0.214.0: the game's scripts go out without comments and indentation (slim.js), so what is hashed is what is sent.
  const slim = filePath.endsWith(".js") && !filePath.includes(`${path.sep}vendor${path.sep}`);
  if (slim) body = Buffer.from(slimOrSame(body.toString("utf8"), path.basename(filePath)));
  const tag = `"${createHash("sha1").update(body).digest("base64url").slice(0, 22)}"`;
  const entry = { size: fileStat.size, mtimeMs: fileStat.mtimeMs, tag, body: slim ? body : null };
  contentTags.set(filePath, entry);
  return entry;
}
const contentTag = async (filePath, fileStat) => (await content(filePath, fileStat)).tag;

// v0.152.7: every script and stylesheet a page loads gets ?v=<its own content hash>,
// written into the HTML as it is served. A deploy then only changes the addresses
// of files that really changed, and a file with a ?v= can be cached for good.
const ASSET_REF = /(\s(?:src|href)=")([^"?#:]+\.(?:js|css))(?:\?v=[^"]*)?"/g;
async function versionedHtml(filePath, pageUrl, rootDir) {
  const html = await readFile(filePath, "utf8");
  const refs = [...new Set([...html.matchAll(ASSET_REF)].map((m) => m[2]))];
  const versions = new Map();
  await Promise.all(refs.map(async (ref) => {
    try {
      const target = safeRequestPath(new URL(ref, pageUrl).pathname, rootDir);
      const targetStat = await stat(target);
      if (targetStat.isFile()) versions.set(ref, (await contentTag(target, targetStat)).slice(1, 11));
    } catch { /* not a public file: leave the reference as it is */ }
  }));
  return html.replace(ASSET_REF, (all, lead, ref) => versions.has(ref) ? `${lead}${ref}?v=${versions.get(ref)}"` : all);
}

const CONTENT_TYPES = new Map([
  [".css", "text/css; charset=utf-8"],
  [".gif", "image/gif"],
  [".html", "text/html; charset=utf-8"],
  [".ico", "image/x-icon"],
  [".jpeg", "image/jpeg"],
  [".jpg", "image/jpeg"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".md", "text/markdown; charset=utf-8"],
  [".png", "image/png"],
  [".svg", "image/svg+xml"],
  [".webp", "image/webp"],
  [".webm", "video/webm"],
  [".woff", "font/woff"],
  [".woff2", "font/woff2"]
]);

function parsePort(value) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65_535) {
    throw new Error(`Invalid PORT: ${value}`);
  }
  return parsed;
}

function sendJson(socket, message) {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

function sendError(socket, error, requestType = null) {
  const protocolError = error instanceof ProtocolError
    ? error
    : new ProtocolError("INTERNAL_ERROR", "The server could not process the request.");
  sendJson(socket, {
    type: "ERROR",
    code: protocolError.code,
    message: protocolError.message,
    ...(requestType ? { requestType } : {})
  });
}

function safeRequestPath(requestUrl, rootDir) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(requestUrl, "http://localhost").pathname);
  } catch {
    throw new ProtocolError("INVALID_PATH", "The request path is invalid.");
  }
  if (pathname.includes("\0")) throw new ProtocolError("INVALID_PATH", "The request path is invalid.");
  if (pathname === "/") pathname = "/index.html";
  const isPublicPath = PUBLIC_ROOT_FILES.has(pathname)
    || PUBLIC_DOCS.has(pathname)
    || PUBLIC_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  const hasPrivateSegment = pathname.split("/").some((segment) => segment.startsWith("."));
  if (!isPublicPath || hasPrivateSegment) throw new Error("Not a public asset");
  const filePath = path.resolve(rootDir, `.${pathname}`);
  if (filePath !== rootDir && !filePath.startsWith(`${rootDir}${path.sep}`)) {
    throw new ProtocolError("INVALID_PATH", "The request path is outside the static root.");
  }
  return filePath;
}

function legacyArtReplacement(filePath, rootDir) {
  const relativePath = path.relative(rootDir, filePath).split(path.sep).join("/");
  if (!/^public\/assets\/art\/[a-z0-9_-]+\/[a-z0-9_-]+\.png$/.test(relativePath)) return null;
  const canonicalPath = relativePath.slice("public/".length);
  return safeRequestPath("/" + (LEGACY_ART_RELOCATIONS.get(canonicalPath) ?? canonicalPath), rootDir);
}

function createStaticHandler(rootDir) {
  const realRootPromise = realpath(rootDir);
  return async (request, response) => {
    if (request.method !== "GET" && request.method !== "HEAD") {
      response.writeHead(405, { Allow: "GET, HEAD", "Content-Type": "text/plain; charset=utf-8" });
      response.end("Method not allowed\n");
      return;
    }

    try {
      const requestUrl = new URL(request.url || "/", "http://localhost");
      if (requestUrl.pathname === "/health") {
        const body = JSON.stringify({ ok: true, service: "corn-game", version: "v0.111" });
        response.writeHead(200, {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Length": Buffer.byteLength(body),
          "Cache-Control": "no-store"
        });
        response.end(request.method === "HEAD" ? undefined : body);
        return;
      }
      let filePath = safeRequestPath(request.url || "/", rootDir);
      let fileStat;
      try {
        fileStat = await stat(filePath);
      } catch (error) {
        const replacement = error.code === "ENOENT" && legacyArtReplacement(filePath, rootDir);
        if (!replacement) throw error;
        // A retained public file takes precedence over its canonical counterpart.
        filePath = replacement;
        fileStat = await stat(filePath);
      }
      if (fileStat.isDirectory()) {
        filePath = path.join(filePath, "index.html");
        fileStat = await stat(filePath);
      }
      if (!fileStat.isFile()) throw new Error("Not a file");
      const [realRoot, realFilePath] = await Promise.all([
        realRootPromise,
        realpath(filePath)
      ]);
      if (realFilePath !== realRoot && !realFilePath.startsWith(`${realRoot}${path.sep}`)) {
        throw new Error("Asset symlink escapes the static root");
      }
      // However the address was written, nothing else from docs goes out.
      const inRoot = `/${path.relative(realRoot, realFilePath).split(path.sep).join("/")}`;
      if (inRoot.toLowerCase().startsWith("/docs/") && !PUBLIC_DOCS.has(inRoot)) {
        throw new Error("Private notes are outside the public runtime");
      }
      filePath = realFilePath;

      // v0.148.4: a .png with a .webp beside it goes out as WebP to browsers
      // that accept it (about 20 times smaller; no game code changes).
      const isPng = path.extname(filePath).toLowerCase() === ".png";
      if (isPng && /image\/webp/.test(request.headers.accept || "")) {
        const webpPath = `${filePath.slice(0, -4)}.webp`;
        try {
          const webpStat = await stat(webpPath);
          if (webpStat.isFile()) { filePath = webpPath; fileStat = webpStat; }
        } catch { /* no WebP version: send the PNG */ }
      }

      const contentType = CONTENT_TYPES.get(path.extname(filePath).toLowerCase()) || "application/octet-stream";
      // Pages are written with a content hash on every script and stylesheet
      // (versionedHtml) and checked every time.
      if (contentType.startsWith("text/html")) {
        const html = await versionedHtml(filePath, `http://localhost${requestUrl.pathname}`, rootDir);
        const pageTag = `"${createHash("sha1").update(html).digest("base64url").slice(0, 22)}"`;
        const pageHeaders = { "Content-Type": contentType, ETag: pageTag, "Cache-Control": "no-cache" };
        if (request.headers["if-none-match"] === pageTag) {
          response.writeHead(304, pageHeaders);
          response.end();
          return;
        }
        response.writeHead(200, { ...pageHeaders, "Content-Length": Buffer.byteLength(html) });
        response.end(request.method === "HEAD" ? undefined : html);
        return;
      }
      const isCode = contentType.startsWith("text/javascript") || contentType.startsWith("text/css");
      // Code asked for with a ?v= that is its own content hash never changes: keep it for a year.
      // v0.213.1: only then. While a deploy switches over, the old server can be asked for a file under
      // its new hash and answers with the old file; Cloudflare kept such a draft.js for a week.
      // (vendor/ files carry their library's version instead, and that is just as fixed.)
      // Code without one is checked every time. Pictures are kept for 7 days, other
      // files for a day; after that a content-hash ETag turns the check into a tiny 304.
      const { tag: etag, body } = await content(filePath, fileStat);
      const asked = requestUrl.searchParams.get("v");
      const fixed = !!asked && (asked === etag.slice(1, 11) || requestUrl.pathname.startsWith("/vendor/"));
      const cacheControl = isCode
        ? (fixed ? "public, max-age=31536000, immutable" : "no-cache")
        : contentType.startsWith("image/") || contentType.startsWith("video/") ? "public, max-age=604800" : "public, max-age=86400";
      const headers = {
        "Content-Type": contentType,
        ETag: etag,
        "Cache-Control": cacheControl
      };
      if (isPng) headers.Vary = "Accept";
      if (request.headers["if-none-match"] === etag) {
        response.writeHead(304, headers);
        response.end();
        return;
      }
      response.writeHead(200, { ...headers, "Content-Length": body ? body.length : fileStat.size });
      if (request.method === "HEAD" || body) {
        response.end(request.method === "HEAD" ? undefined : body);
        return;
      }
      createReadStream(filePath).on("error", () => response.destroy()).pipe(response);
    } catch (error) {
      const status = error instanceof ProtocolError ? 400 : 404;
      // no-store: a CDN must never keep a "not found" (it can happen for a moment mid-deploy).
      response.writeHead(status, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
      response.end(status === 400 ? "Bad request\n" : "Not found\n");
    }
  };
}

export function createServer(options = {}) {
  const rootDir = path.resolve(options.rootDir ?? process.env.STATIC_ROOT ?? DEFAULT_ROOT_DIR);
  const host = options.host ?? process.env.HOST ?? DEFAULT_HOST;
  const port = parsePort(options.port ?? process.env.PORT ?? DEFAULT_PORT);
  const roomManager = options.roomManager ?? new RoomManager(options.roomManagerOptions);
  const socketMembership = new Map();
  const socketRateState = new WeakMap();
  const maxMessagesPerWindow = options.maxMessagesPerWindow ?? 120;
  const messageWindowMs = options.messageWindowMs ?? 10_000;
  const configuredOrigins = options.allowedOrigins ?? process.env.ALLOWED_ORIGINS ?? "";
  const allowedOrigins = new Set(
    (Array.isArray(configuredOrigins) ? configuredOrigins : String(configuredOrigins).split(","))
      .map((origin) => String(origin).trim())
      .filter(Boolean)
  );
  const httpServer = createHttpServer(createStaticHandler(rootDir));
  const webSocketServer = new WebSocketServer({
    noServer: true,
    maxPayload: 768 * 1024,
    // v0.181.1: compress messages (browsers agree to it on their own). A move's game state is
    // repetitive JSON, and consecutive moves share most of it, so it shrinks several times over.
    perMessageDeflate: { threshold: 512, zlibDeflateOptions: { level: 6 } }
  });

  const broadcastRoom = (roomCode, message, except = null) => {
    for (const connection of roomManager.connections(roomCode)) {
      if (connection !== except) sendJson(connection, message);
    }
  };

  const broadcastStatus = (roomCode) => {
    broadcastRoom(roomCode, roomManager.roomStatus(roomCode));
  };

  // v0.167: spectators watch a room by its code. They get the board with every
  // hand and deck hidden, and can't act, emote or take a seat.
  const spectators = new Map(); // room code -> Set of sockets
  const spectatorRoom = new Map(); // socket -> room code
  const MAX_SPECTATORS = 12;
  const sendSpectators = (roomCode, extra = {}) => {
    const set = spectators.get(roomCode);
    if (!set?.size) return;
    let room;
    try { room = roomManager.requireRoom(roomCode); } catch { return; }
    const message = {
      type: "SPECTATE_UPDATE", roomCode: room.code, revision: room.revision,
      snapshot: roomManager.snapshotView(room, "SPECTATOR"), seatCount: room.seatCount, ...extra
    };
    for (const socket of set) sendJson(socket, message);
  };
  const spectatorCount = (roomCode) => {
    broadcastRoom(roomCode, { type: "SPECTATORS", roomCode, count: spectators.get(roomCode)?.size || 0 });
  };
  const stopSpectating = (socket) => {
    const code = spectatorRoom.get(socket);
    if (!code) return;
    spectatorRoom.delete(socket);
    const set = spectators.get(code);
    set?.delete(socket);
    if (set && !set.size) spectators.delete(code);
    try { spectatorCount(code); } catch {}
  };
  const handleSpectate = (socket, message) => {
    if (socketMembership.has(socket)) throw new ProtocolError("ALREADY_IN_ROOM", "Players can't also spectate.");
    requireCurrentVersion(message);
    stopSpectating(socket);
    const room = roomManager.requireRoom(message.roomCode);
    const set = spectators.get(room.code) || new Set();
    if (set.size >= MAX_SPECTATORS) throw new ProtocolError("ROOM_FULL", "This room already has the most spectators it allows.");
    set.add(socket);
    spectators.set(room.code, set);
    spectatorRoom.set(socket, room.code);
    sendSpectators(room.code, { joined: true });
    spectatorCount(room.code);
  };

  const requireSocketMembership = (socket, roomCode) => {
    const membership = socketMembership.get(socket);
    if (!membership) throw new ProtocolError("NOT_IN_ROOM", "Join or create a room first.");
    const normalizedCode = roomManager.requireRoom(roomCode).code;
    if (membership.roomCode !== normalizedCode) {
      throw new ProtocolError("NOT_IN_ROOM", "This connection is not a player in that room.");
    }
    return membership;
  };

  // v0.150.5: the server knows its own build (the <title> of the page it serves) and
  // turns away screens on any other version when they create or newly join a room.
  // Seats already in a room can always reconnect, so a game survives a deploy.
  let serverVersion = null;
  readFile(path.join(rootDir, "index.html"), "utf8")
    .then((html) => { serverVersion = html.match(/<title>The Corn Game v([0-9.]+)/)?.[1] || null; })
    .catch(() => {});
  const requireCurrentVersion = (message) => {
    if (!serverVersion || message.version === serverVersion) return;
    throw new ProtocolError("VERSION_MISMATCH",
      `This screen is on ${message.version ? "v" + message.version : "an old version"}; the server is on v${serverVersion}. Reloading…`);
  };

  const handleCreateRoom = (socket, message) => {
    if (socketMembership.has(socket)) throw new ProtocolError("ALREADY_IN_ROOM", "Leave the current room first.");
    requireCurrentVersion(message);
    const result = roomManager.createRoom({
      clientId: message.clientId,
      connection: socket,
      seatCount: message.seatCount ?? undefined,
      botSeats: message.botSeats
    });
    socketMembership.set(socket, {
      roomCode: result.roomCode,
      clientId: message.clientId,
      assignedPlayer: result.assignedPlayer
    });
    sendJson(socket, {
      type: "ROOM_CREATED",
      roomCode: result.roomCode,
      assignedPlayer: result.assignedPlayer,
      seatCount: result.seatCount,
      botSeats: result.botSeats,
      revision: result.revision,
      snapshot: result.snapshot
    });
    broadcastStatus(result.roomCode);
  };

  const handleRestoreRoom = (socket, message) => {
    if (socketMembership.has(socket)) throw new ProtocolError("ALREADY_IN_ROOM", "Leave the current room first.");
    const result = roomManager.restoreRoom({
      roomCode: message.roomCode,
      clientId: message.clientId,
      connection: socket,
      seat: message.seat,
      seatCount: message.seatCount,
      botSeats: message.botSeats,
      revision: message.revision,
      snapshot: message.snapshot
    });
    if (result.replacedConnection) {
      socketMembership.delete(result.replacedConnection);
      try { result.replacedConnection.close(4001, "Seat reconnected in another session"); } catch { result.replacedConnection.terminate?.(); }
    }
    socketMembership.set(socket, { roomCode: result.roomCode, clientId: message.clientId, assignedPlayer: result.assignedPlayer });
    sendJson(socket, {
      type: "ROOM_JOINED",
      roomCode: result.roomCode,
      assignedPlayer: result.assignedPlayer,
      reconnected: true,
      restored: true,
      restoring: result.restoring || [],
      seatCount: result.seatCount,
      botSeats: result.botSeats,
      revision: result.revision,
      snapshot: result.snapshot
    });
    broadcastStatus(result.roomCode);
    if (!result.restoring?.length && result.revision >= 1) {
      // Everyone is back: send each seat the merged board.
      for (const connection of roomManager.connections(result.roomCode)) {
        const viewer = socketMembership.get(connection)?.assignedPlayer;
        if (!viewer || connection === socket) continue;
        sendJson(connection, {
          type: "STATE_UPDATE",
          roomCode: result.roomCode,
          revision: result.revision,
          actionId: null,
          snapshot: roomManager.snapshotFor(result.roomCode, viewer)
        });
      }
      sendSpectators(result.roomCode);
    }
  };

  const handleJoinRoom = (socket, message) => {
    if (socketMembership.has(socket)) throw new ProtocolError("ALREADY_IN_ROOM", "Leave the current room first.");
    if (!roomManager.isMember(message.roomCode, message.clientId)) requireCurrentVersion(message);
    const result = roomManager.joinRoom({
      roomCode: message.roomCode,
      clientId: message.clientId,
      connection: socket
    });
    if (result.replacedConnection) {
      socketMembership.delete(result.replacedConnection);
      try {
        result.replacedConnection.close(4001, "Seat reconnected in another session");
      } catch {
        result.replacedConnection.terminate?.();
      }
    }
    socketMembership.set(socket, {
      roomCode: result.roomCode,
      clientId: message.clientId,
      assignedPlayer: result.assignedPlayer
    });
    sendJson(socket, {
      type: "ROOM_JOINED",
      roomCode: result.roomCode,
      assignedPlayer: result.assignedPlayer,
      revision: result.revision,
      snapshot: result.snapshot,
      reconnected: result.reconnected,
      seatCount: result.seatCount,
      botSeats: result.botSeats,
      peerConnected: Object.entries(result.status.players)
        .some(([seatId, seat]) => seatId !== result.assignedPlayer && seat.connected)
    });
    if (spectators.get(result.roomCode)?.size) spectatorCount(result.roomCode);
    broadcastRoom(result.roomCode, {
      type: "PEER_JOINED",
      roomCode: result.roomCode,
      player: result.assignedPlayer,
      reconnected: result.reconnected
    }, socket);
    broadcastStatus(result.roomCode);
  };

  const handleActionRequest = (socket, message) => {
    const membership = requireSocketMembership(socket, message.roomCode);
    const result = roomManager.commitAction({
      roomCode: membership.roomCode,
      clientId: membership.clientId,
      baseRevision: message.baseRevision,
      action: message.action
    });
    if (result.duplicate) {
      sendJson(socket, {
        type: "ACTION_ACCEPTED",
        roomCode: result.roomCode,
        revision: result.revision,
        actionId: result.actionId,
        duplicate: true,
        snapshot: result.snapshot
      });
      return;
    }
    for (const connection of roomManager.connections(result.roomCode)) {
      const viewer = socketMembership.get(connection)?.assignedPlayer;
      if (!viewer) continue;
      sendJson(connection, {
        type: "STATE_UPDATE",
        roomCode: result.roomCode,
        revision: result.revision,
        actionId: result.actionId,
        snapshot: roomManager.snapshotFor(result.roomCode, viewer)
      });
    }
    sendSpectators(result.roomCode);
  };

  const handleLeaveRoom = (socket, message) => {
    const membership = requireSocketMembership(socket, message.roomCode);
    const result = roomManager.leaveRoom({
      roomCode: membership.roomCode,
      clientId: membership.clientId,
      connection: socket
    });
    socketMembership.delete(socket);
    if (!result.deleted) broadcastStatus(result.roomCode);
  };

  const handleMessage = (socket, rawData, isBinary) => {
    let message;
    try {
      const now = Date.now();
      const previousRate = socketRateState.get(socket);
      const rate = !previousRate || now - previousRate.startedAt >= messageWindowMs
        ? { startedAt: now, count: 1 }
        : { startedAt: previousRate.startedAt, count: previousRate.count + 1 };
      socketRateState.set(socket, rate);
      if (rate.count > maxMessagesPerWindow) {
        socket.close(1008, "Message rate limit exceeded");
        return;
      }
      if (isBinary) throw new ProtocolError("INVALID_MESSAGE", "Binary messages are not supported.");
      message = JSON.parse(rawData.toString("utf8"));
      if (!message || typeof message !== "object" || Array.isArray(message) || typeof message.type !== "string") {
        throw new ProtocolError("INVALID_MESSAGE", "Message must be a JSON object with a type.");
      }

      switch (message.type) {
        case "CREATE_ROOM":
          handleCreateRoom(socket, message);
          break;
        case "JOIN_ROOM":
          handleJoinRoom(socket, message);
          break;
        case "RESTORE_ROOM":
          handleRestoreRoom(socket, message);
          break;
        case "ACTION_REQUEST":
          handleActionRequest(socket, message);
          break;
        case "LEAVE_ROOM":
          handleLeaveRoom(socket, message);
          break;
        case "CLOSE_ROOM": {
          const membership = requireSocketMembership(socket, message.roomCode);
          const result = roomManager.closeRoom({ roomCode: membership.roomCode, clientId: membership.clientId });
          for (const [other, member] of socketMembership) {
            if (member.roomCode === result.roomCode) socketMembership.delete(other);
          }
          const notice = { type: "ROOM_CLOSED", roomCode: result.roomCode, by: result.player };
          for (const connection of new Set([socket, ...result.connections])) sendJson(connection, notice);
          for (const watcher of spectators.get(result.roomCode) || []) { sendJson(watcher, notice); spectatorRoom.delete(watcher); }
          spectators.delete(result.roomCode);
          break;
        }
        case "RESET_LOBBY": {
          // v0.158.12: the host brings everyone back to the room after a match (or changes its seats).
          const membership = requireSocketMembership(socket, message.roomCode);
          const result = roomManager.resetLobby({
            roomCode: membership.roomCode,
            clientId: membership.clientId,
            seatCount: message.seatCount ?? null,
            botSeats: message.botSeats ?? null
          });
          const room = roomManager.requireRoom(result.roomCode);
          for (const connection of roomManager.connections(result.roomCode)) {
            const viewer = socketMembership.get(connection)?.assignedPlayer;
            if (!viewer) continue;
            sendJson(connection, { type: "LOBBY_RESET", by: result.player, rematch: message.rematch === true, ...roomManager.membershipResult(room, viewer, true) });
          }
          broadcastStatus(result.roomCode);
          sendSpectators(result.roomCode, { lobby: true });
          spectatorCount(result.roomCode);
          break;
        }
        case "SEAT_CHOICE": {
          const membership = requireSocketMembership(socket, message.roomCode);
          const result = roomManager.setSeatChoice({ roomCode: membership.roomCode, clientId: membership.clientId, choice: message.choice });
          broadcastStatus(result.roomCode);
          break;
        }
        case "EMOTE": {
          // v0.166: a quick emote from a fixed list (no free text), passed to the rest of the room.
          const membership = requireSocketMembership(socket, message.roomCode);
          const emote = String(message.emote || "");
          if (!/^[a-z_]{1,24}$/.test(emote)) throw new ProtocolError("INVALID_EMOTE", "Unknown emote.");
          const now = Date.now();
          if (now - (socket.__lastEmote || 0) < 2500) break; // at most one every 2.5 s
          socket.__lastEmote = now;
          broadcastRoom(membership.roomCode, { type: "EMOTE", player: membership.assignedPlayer, emote }, socket);
          break;
        }
        case "RUN_MSG": {
          // v0.169 co-op Harvest Run: between fights the two players' screens trade small run
          // messages (votes on the route, the run's map, each player's Leader and Health).
          const membership = requireSocketMembership(socket, message.roomCode);
          const msg = message.msg;
          if (!msg || typeof msg !== "object" || Array.isArray(msg) || typeof msg.t !== "string" || !/^[a-z_]{1,24}$/.test(msg.t)) {
            throw new ProtocolError("INVALID_RUN_MSG", "Run messages need a short type.");
          }
          if (JSON.stringify(msg).length > 256 * 1024) throw new ProtocolError("RUN_MSG_TOO_LARGE", "Run message too large.");
          const now = Date.now();
          socket.__runMsgs = (socket.__runMsgs || []).filter((at) => now - at < 10000);
          if (socket.__runMsgs.length >= 60) throw new ProtocolError("RUN_MSG_RATE", "Too many run messages; slow down.");
          socket.__runMsgs.push(now);
          broadcastRoom(membership.roomCode, { type: "RUN_MSG", player: membership.assignedPlayer, msg }, socket);
          break;
        }
        case "SPECTATE":
          handleSpectate(socket, message);
          break;
        case "STOP_SPECTATING":
          stopSpectating(socket);
          break;
        case "PING":
          sendJson(socket, { type: "PONG", nonce: message.nonce ?? null, serverTime: new Date().toISOString() });
          break;
        default:
          throw new ProtocolError("UNKNOWN_MESSAGE_TYPE", `Unsupported message type: ${message.type}`);
      }
    } catch (error) {
      if (!(error instanceof ProtocolError)) console.error("WebSocket request failed", error);
      sendError(socket, error, message?.type ?? null);
    }
  };

  const handleDisconnect = (socket) => {
    stopSpectating(socket);
    const membership = socketMembership.get(socket);
    socketMembership.delete(socket);
    if (!membership) return;
    try {
      const result = roomManager.disconnect({
        roomCode: membership.roomCode,
        clientId: membership.clientId,
        connection: socket
      });
      if (!result) return;
      broadcastRoom(result.roomCode, {
        type: "PEER_DISCONNECTED",
        roomCode: result.roomCode,
        player: result.player
      });
      broadcastStatus(result.roomCode);
    } catch (error) {
      if (!(error instanceof ProtocolError) || error.code !== "ROOM_NOT_FOUND") {
        console.error("WebSocket disconnect handling failed", error);
      }
    }
  };

  webSocketServer.on("connection", (socket) => {
    socket.isAlive = true;
    socket.on("pong", () => {
      socket.isAlive = true;
    });
    socket.on("message", (data, isBinary) => handleMessage(socket, data, isBinary));
    socket.on("close", () => handleDisconnect(socket));
    socket.on("error", () => {
      // The close event performs membership cleanup. Avoid logging client transport noise.
    });
  });

  httpServer.on("upgrade", (request, socket, head) => {
    let pathname;
    try {
      pathname = new URL(request.url || "/", "http://localhost").pathname;
    } catch {
      pathname = "";
    }
    if (pathname !== "/ws") {
      socket.write("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n");
      socket.destroy();
      return;
    }
    const origin = request.headers.origin;
    if (origin) {
      let sameHost = false;
      try {
        sameHost = new URL(origin).host === request.headers.host;
      } catch {
        sameHost = false;
      }
      if (!sameHost && !allowedOrigins.has(origin)) {
        socket.write("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
        socket.destroy();
        return;
      }
    }
    webSocketServer.handleUpgrade(request, socket, head, (webSocket) => {
      webSocketServer.emit("connection", webSocket, request);
    });
  });

  const cleanupIntervalMs = options.cleanupIntervalMs ?? 60_000;
  const cleanupTimer = setInterval(() => roomManager.sweepStaleRooms(), cleanupIntervalMs);
  cleanupTimer.unref();
  const heartbeatIntervalMs = options.heartbeatIntervalMs ?? 30_000;
  const heartbeatTimer = setInterval(() => {
    for (const socket of webSocketServer.clients) {
      if (socket.isAlive === false) {
        socket.terminate();
        continue;
      }
      socket.isAlive = false;
      socket.ping();
    }
  }, heartbeatIntervalMs);
  heartbeatTimer.unref();

  return {
    httpServer,
    webSocketServer,
    roomManager,
    host,
    port,
    rootDir,
    async listen() {
      if (!httpServer.listening) {
        await new Promise((resolve, reject) => {
          const onError = (error) => {
            httpServer.off("listening", onListening);
            reject(error);
          };
          const onListening = () => {
            httpServer.off("error", onError);
            resolve();
          };
          httpServer.once("error", onError);
          httpServer.once("listening", onListening);
          httpServer.listen(port, host);
        });
      }
      return httpServer.address();
    },
    address() {
      return httpServer.address();
    },
    async close() {
      clearInterval(cleanupTimer);
      clearInterval(heartbeatTimer);
      for (const client of webSocketServer.clients) client.terminate();
      await new Promise((resolve) => webSocketServer.close(() => resolve()));
      if (httpServer.listening) {
        await new Promise((resolve, reject) => {
          httpServer.close((error) => error ? reject(error) : resolve());
        });
      }
    }
  };
}

const isMain = process.argv[1]
  && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMain) {
  const app = createServer();
  app.listen()
    .then((address) => {
      const shownHost = address.address === "::" ? "localhost" : address.address;
      console.log(`Corn Game v0.111 server listening on http://${shownHost}:${address.port}`);
    })
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    });
}
