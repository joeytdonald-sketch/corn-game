// v0.11 leader metadata placeholder for future setup phase.
window.LEADER_DB = {
  humanum_darius: { id: "humanum_darius", name: "Emperor Darius", faction: "Humanum", attack: 2, health: 12, move: 2, range: 1, keywords: { Shield: 1 } },
  nereid_leader: { id: "nereid_leader", name: "Thalassa, Tide-Sovereign", faction: "Nereids", attack: 2, health: 12, move: 2, range: 1, keywords: { Spellveil: 1, TideSovereign: 1, CallTheTide: 2 }, text: "Spellveil. Tide-Sovereign. Expend — Call the Tide." }
};


// v0.36 Starter Playtest Pack leader.
window.LEADER_DB = window.LEADER_DB || {};
window.LEADER_DB.elphin_faelan = {
  id: "elphin_faelan",
  name: "Faelan Thornpiercer",
  faction: "Elphin",
  attack: 2,
  health: 11,
  move: 2,
  range: 3,
  keywords: { Forestwalk: 1 },
  text: "Ranged (3). Forestwalk."
};


// v0.44 — Complete Approved Card Art Import (leaders).
window.LEADER_DB = window.LEADER_DB || {};
(function(){
  const imported = {
  "humanum_darius": {
    "name": "Emperor Darius",
    "faction": "Humanum",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/leaders/humanum_darius.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/leaders/humanum_darius.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/leaders/humanum_darius.png"
  },
  "nereid_leader": {
    "name": "Thalassa, Tide-Sovereign",
    "faction": "Nereids",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/leaders/nereid_leader.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/leaders/nereid_leader.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/leaders/nereid_leader.png"
  },
  "elphin_faelan": {
    "name": "Faelan Thornpiercer",
    "faction": "Elphin",
    "artist": "Art Department / OpenAI",
    "version": "art_v0_12",
    "template": "standard_card_template_v1",
    "cardRenderSrc": "assets/art_department/art_v0_12/cards/leaders/elphin_faelan.png",
    "artOnlySrc": "assets/art_department/art_v0_12/art/leaders/elphin_faelan.png",
    "thumbnailSrc": "assets/art_department/art_v0_12/thumbnails/leaders/elphin_faelan.png"
  }
};
  Object.entries(imported).forEach(([cardId, cfg]) => {
    const card = window.LEADER_DB?.[cardId]; if (!card) return;
    card.artist = cfg.artist || card.artist || "Art Department / OpenAI";
    card.artDepartment = card.artDepartment || {};
    card.artDepartment.completeApprovedImport = { version: cfg.version, template: cfg.template, status: "approved", importedIn: "v0.44" };
    card.vanity = card.vanity || {};
    card.vanity.frame = card.vanity.frame || "Leader";
    card.vanity.texture = card.vanity.texture || String(card.faction || "neutral").toLowerCase();
    card.vanity.watermark = card.vanity.watermark || card.faction || "Neutral";
    card.vanity.cardRender = { mode: "linked", src: cfg.cardRenderSrc, fit: "contain", template: cfg.template };
    card.vanity.art = { mode: "linked", src: cfg.artOnlySrc, fit: "cover" };
    card.vanity.thumbnail = { mode: "linked", src: cfg.thumbnailSrc, fit: "cover" };
  });
})();


// v0.44 — Runtime art_manifest.json synchronous fallback for leaders.
window.LEADER_DB = window.LEADER_DB || {};
(function(){
  const manifestAssets = {
  "humanum_darius": {
    "name": "Emperor Darius",
    "faction": "Humanum",
    "type": "Leader",
    "cardRender": "assets/cards/leaders/humanum_darius.png",
    "art": "assets/art/leaders/humanum_darius.png",
    "thumbnail": "assets/thumbnails/leaders/humanum_darius.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "nereid_leader": {
    "name": "Thalassa, Tide-Sovereign",
    "faction": "Nereids",
    "type": "Leader",
    "cardRender": "assets/cards/leaders/nereid_leader.png",
    "art": "assets/art/leaders/nereid_leader.png",
    "thumbnail": "assets/thumbnails/leaders/nereid_leader.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  },
  "elphin_faelan": {
    "name": "Faelan Thornpiercer",
    "faction": "Elphin",
    "type": "Leader",
    "cardRender": "assets/cards/leaders/elphin_faelan.png",
    "art": "assets/art/leaders/elphin_faelan.png",
    "thumbnail": "assets/thumbnails/leaders/elphin_faelan.png",
    "status": "approved",
    "sourcePackage": "art_v0_12",
    "template": "standard_card_template_v1"
  }
};
  Object.entries(manifestAssets).forEach(([cardId, asset]) => {
    const card = window.LEADER_DB?.[cardId]; if (!card) return;
    card.artDepartment = card.artDepartment || {};
    card.artDepartment.runtimeManifest = { version: 'art_runtime_v0_44', sourcePackage: asset.sourcePackage, status: asset.status, importedIn: 'v0.44' };
    card.vanity = card.vanity || {};
    card.vanity.cardRender = { mode: 'linked', src: asset.cardRender, fit: 'contain', template: asset.template };
    card.vanity.art = { mode: 'linked', src: asset.art, fit: 'cover' };
    card.vanity.thumbnail = { mode: 'linked', src: asset.thumbnail, fit: 'cover' };
  });
})();


// v0.45 — Modernised art_v0_17 runtime fallback for leaders.
window.LEADER_DB = window.LEADER_DB || {};
(function(){
  const manifestAssets = {
  "elphin_faelan": {
    "name": "Faelan Thornpiercer",
    "faction": "Elphin",
    "type": "Leader",
    "cardRender": "assets/cards/leaders/elphin_faelan.png",
    "art": "assets/art/leaders/elphin_faelan.png",
    "thumbnail": "assets/thumbnails/leaders/elphin_faelan.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "humanum_darius": {
    "name": "Emperor Darius",
    "faction": "Humanum",
    "type": "Leader",
    "cardRender": "assets/cards/leaders/humanum_darius.png",
    "art": "assets/art/leaders/humanum_darius.png",
    "thumbnail": "assets/thumbnails/leaders/humanum_darius.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  },
  "nereid_leader": {
    "name": "Thalassa, Tide-Sovereign",
    "faction": "Nereids",
    "type": "Leader",
    "cardRender": "assets/cards/leaders/nereid_leader.png",
    "art": "assets/art/leaders/nereid_leader.png",
    "thumbnail": "assets/thumbnails/leaders/nereid_leader.png",
    "status": "approved",
    "sourcePackage": "art_v0_17",
    "template": "standard_card_template_v1"
  }
};
  Object.entries(manifestAssets).forEach(([cardId, asset]) => {
    const card = window.LEADER_DB?.[cardId]; if (!card) return;
    card.artDepartment = card.artDepartment || {};
    card.artDepartment.runtimeManifest = { version: 'art_runtime_v0_45', sourcePackage: asset.sourcePackage, status: asset.status, importedIn: 'v0.45' };
    card.vanity = card.vanity || {};
    card.vanity.cardRender = { mode: 'linked', src: asset.cardRender, fit: 'contain', template: asset.template };
    card.vanity.art = { mode: 'linked', src: asset.art, fit: 'cover' };
    card.vanity.thumbnail = { mode: 'linked', src: asset.thumbnail, fit: 'cover' };
  });
})();


// v0.46 — Premium leader runtime fallback and Nereids leader rename.
window.LEADER_DB = window.LEADER_DB || {};
(function(){
  const manifestAssets = {
  "elphin_faelan": {
    "name": "Faelan Thornpiercer",
    "faction": "Elphin",
    "type": "Leader",
    "assetType": "premium_leader_replacement",
    "cardRender": "assets/cards/leaders/elphin_faelan.png",
    "art": "assets/art/leaders/elphin_faelan.png",
    "thumbnail": "assets/thumbnails/leaders/elphin_faelan.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "humanum_darius": {
    "name": "Emperor Darius",
    "faction": "Humanum",
    "type": "Leader",
    "assetType": "premium_leader_replacement",
    "cardRender": "assets/cards/leaders/humanum_darius.png",
    "art": "assets/art/leaders/humanum_darius.png",
    "thumbnail": "assets/thumbnails/leaders/humanum_darius.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  },
  "nereid_leader": {
    "name": "Thalassa, Tide-Sovereign",
    "faction": "Nereids",
    "type": "Leader",
    "assetType": "premium_leader_replacement",
    "cardRender": "assets/cards/leaders/nereid_leader.png",
    "art": "assets/art/leaders/nereid_leader.png",
    "thumbnail": "assets/thumbnails/leaders/nereid_leader.png",
    "status": "approved",
    "sourcePackage": "art_v0_19",
    "template": "standard_card_template_v1"
  }
};
  Object.entries(manifestAssets).forEach(([cardId, asset]) => {
    const card = window.LEADER_DB?.[cardId]; if (!card) return;
    card.name = asset.name || card.name;
    card.artDepartment = card.artDepartment || {};
    card.artDepartment.runtimeManifest = { version: 'art_runtime_v0_46', sourcePackage: asset.sourcePackage, status: asset.status, importedIn: 'v0.46', assetType: asset.assetType };
    card.vanity = card.vanity || {};
    card.vanity.cardRender = { mode: 'linked', src: asset.cardRender, fit: 'contain', template: asset.template };
    card.vanity.art = { mode: 'linked', src: asset.art, fit: 'cover', note: 'fallback/support art only for premium leaders' };
    card.vanity.thumbnail = { mode: 'linked', src: asset.thumbnail, fit: 'cover' };
  });
})();


// v0.49 — Leader metadata display consistency.
(function(){
  Object.values(window.LEADER_DB || {}).forEach(leader => {
    leader.type = "Leader";
  });
})();


// v0.104 — Normalize all leader runtime asset links after updated art package.
(function(){
  function leaderPaths(id) {
    return {
      cardRender: `assets/cards/leaders/${id}.png`,
      art: `assets/art/leaders/${id}.png`,
      thumbnail: `assets/thumbnails/leaders/${id}.png`
    };
  }

  for (const [id, leader] of Object.entries(window.LEADER_DB || {})) {
    if (!["humanum_darius", "nereid_leader", "elphin_faelan"].includes(id)) continue;
    const paths = leaderPaths(id);
    leader.type = "Leader";
    leader.vanity = leader.vanity || {};
    leader.vanity.frame = "Leader";
    leader.vanity.cardRender = { mode: "linked", src: paths.cardRender, fit: "contain", template: "standard_card_template_v1" };
    leader.vanity.art = { mode: "linked", src: paths.art, fit: "cover" };
    leader.vanity.thumbnail = { mode: "linked", src: paths.thumbnail, fit: "cover" };
    leader.runtimeAssetLinksV104 = { version: "v0.104", ...paths };
  }
})();
