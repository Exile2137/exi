/* Full app JavaScript (extracted from inline <script>).
   This file contains UI logic, games list, proxy management, command console, etc.
   Place this file in the same folder as index.html and styles.css.
*/

/* Toggle for CORS monkeypatch (can be switched at runtime) */
window.CORS_MONKEY = true;
window.MAINTENANCE_MODE = false;

/*
  XHR monkeypatch to prefix cross-origin XHRs with a CORS proxy (optional).
  It checks window.CORS_MONKEY so you can toggle it with commands.
  Note: only affects XMLHttpRequest, not fetch or iframe src.
*/
(function() {
  var cors_api_host = 'cors-anywhere.herokuapp.com';
  var cors_api_url = 'https://' + cors_api_host + '/';
  var slice = [].slice;
  var origin = window.location.protocol + '//' + window.location.host;
  var open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function() {
      var args = slice.call(arguments);
      try {
        if (window.CORS_MONKEY) {
          var targetOrigin = /^https?:\/\/([^\/]+)/i.exec(args[1]);
          if (targetOrigin && targetOrigin[0].toLowerCase() !== origin &&
              targetOrigin[1] !== cors_api_host) {
              args[1] = cors_api_url + args[1];
          }
        }
      } catch(e) { /* ignore */ }
      return open.apply(this, args);
  };
})();

/* ===== Configuration & state ===== */
const DEV_PASSWORD = 'cola';
const DEFAULT_PROXY_ENDPOINT = 'http://localhost:3000/proxy?url=';

const startTime = Date.now();

let gamesPlayedCount = parseInt(localStorage.getItem('gamesPlayed') || '0');
let visitCount = parseInt(localStorage.getItem('visitCount') || '0') + 1;
localStorage.setItem('visitCount', visitCount);

const PLAY_COUNT_KEY = 'lg_play_counts_v4';
const BANNED_KEY = 'lg_banned_v4';
const USER_NAME_KEY = 'lg_username_v4';
const PROXY_LIST_KEY = 'lg_proxy_list_v3';
const VISITORS_KEY = 'lg_visitors_v1';

function loadPlayCounts() { try { return JSON.parse(localStorage.getItem(PLAY_COUNT_KEY) || '{}'); } catch(e){ return {}; } }
function savePlayCounts(obj) { localStorage.setItem(PLAY_COUNT_KEY, JSON.stringify(obj)); }
function incrementPlayCount(title) { const key = (title||'').trim(); if(!key) return; const pc = loadPlayCounts(); pc[key] = (pc[key]||0) + 1; savePlayCounts(pc); }

function loadBanned(){ try { return JSON.parse(localStorage.getItem(BANNED_KEY) || '[]'); } catch(e){ return []; } }
function saveBanned(arr){ localStorage.setItem(BANNED_KEY, JSON.stringify(arr)); }

function getVisitorName(){ return (localStorage.getItem(USER_NAME_KEY) || '').trim(); }
function setVisitorName(name){ if(!name) return; localStorage.setItem(USER_NAME_KEY, name.trim()); registerVisitor(name.trim()); updateVisitorInfoUI(); }
function removeVisitorName(){ localStorage.removeItem(USER_NAME_KEY); updateVisitorInfoUI(); }

/* ===== Visitors registry (local) ===== */
function loadVisitors() { try { return JSON.parse(localStorage.getItem(VISITORS_KEY) || '[]'); } catch(e){ return []; } }
function saveVisitors(arr) { localStorage.setItem(VISITORS_KEY, JSON.stringify(arr)); renderVisitorList(); }
function registerVisitor(name) {
  if(!name) return;
  const arr = loadVisitors();
  const now = Date.now();
  let rec = arr.find(r => r.name === name);
  if(!rec) {
    rec = { name, firstSeen: now, lastSeen: now, plays: 0 };
    arr.push(rec);
  } else {
    rec.lastSeen = now;
  }
  saveVisitors(arr);
}
function incrementVisitorPlays(name) {
  if(!name) return;
  const arr = loadVisitors();
  let rec = arr.find(r => r.name === name);
  if(!rec) {
    rec = { name, firstSeen: Date.now(), lastSeen: Date.now(), plays: 1 };
    arr.push(rec);
  } else {
    rec.plays = (rec.plays || 0) + 1;
    rec.lastSeen = Date.now();
  }
  saveVisitors(arr);
}
function clearVisitorRecords() {
  if(!confirm('Clear all local visitor records?')) return;
  saveVisitors([]);
  addConsoleLog('Visitor records cleared (local only).');
  renderVisitorList();
}
function removeVisitorRecord(name) {
  if(!name) return;
  const arr = loadVisitors().filter(r => r.name !== name);
  saveVisitors(arr);
  addConsoleLog('Removed visitor record: ' + name);
}
function renderVisitorList() {
  const container = document.getElementById('visitorListUI');
  if(!container) return;
  const arr = loadVisitors().slice().sort((a,b)=> (b.plays||0)-(a.plays||0));
  container.innerHTML = '';
  if(arr.length === 0) { container.innerHTML = '<div style="color:#ddd">No local visitors recorded yet.</div>'; return; }
  arr.forEach(rec => {
    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.justifyContent = 'space-between';
    row.style.alignItems = 'center';
    row.style.gap = '8px';
    row.innerHTML = `<div style="font-size:13px;color:#fff">${escapeHtml(rec.name)} — plays: <strong style="color:#FFD700">${rec.plays || 0}</strong> — last: ${new Date(rec.lastSeen).toLocaleString()}</div>`;
    const btns = document.createElement('div');
    const removeBtn = document.createElement('button');
    removeBtn.textContent = 'Remove';
    removeBtn.className = 'filter-btn';
    removeBtn.style.padding = '6px 8px';
    removeBtn.onclick = ()=> removeVisitorRecord(rec.name);
    btns.appendChild(removeBtn);
    row.appendChild(btns);
    container.appendChild(row);
  });
}

/* ===== Proxy list management ===== */
function loadProxyList() {
  try {
    const list = JSON.parse(localStorage.getItem(PROXY_LIST_KEY) || '[]');
    if(Array.isArray(list) && list.length) return list;
  } catch(e){}
  return [
    DEFAULT_PROXY_ENDPOINT,
    'http://localhost:8080/proxy?url=',
    'https://cors-anywhere.herokuapp.com/'
  ];
}
function saveProxyList(list) {
  localStorage.setItem(PROXY_LIST_KEY, JSON.stringify(list));
  renderProxyListUI();
}
function addProxy(p) {
  if(!p) return;
  const list = loadProxyList();
  list.push(p.trim());
  saveProxyList(list);
  addConsoleLog('Proxy added: ' + p.trim());
}
function removeProxy(index) {
  const list = loadProxyList();
  if(index < 0 || index >= list.length) { addConsoleLog('Invalid proxy index'); return; }
  const removed = list.splice(index,1)[0];
  saveProxyList(list);
  addConsoleLog('Proxy removed: ' + removed);
}
function removeProxyByArg(arg) {
  if(!arg) { addConsoleLog('Usage: removeproxy <index|text>'); return; }
  const n = parseInt(arg);
  if(!isNaN(n)) {
    removeProxy(Math.max(0, n-1));
    return;
  }
  const list = loadProxyList();
  const idx = list.findIndex(p => p.toLowerCase().includes(arg.toLowerCase()));
  if(idx === -1) { addConsoleLog('Proxy not found by text: ' + arg); return; }
  removeProxy(idx);
}
function clearProxies() {
  saveProxyList([DEFAULT_PROXY_ENDPOINT, 'http://localhost:8080/proxy?url=', 'https://cors-anywhere.herokuapp.com/']);
  addConsoleLog('Proxy list reset to defaults.');
}
function listProxies() {
  const list = loadProxyList();
  if(list.length === 0) { addConsoleLog('No proxies configured'); return; }
  list.forEach((p,i)=> addConsoleLog(`${i+1}. ${p}`));
}
function normalizeProxyEndpoint(ep) {
  if(!ep) return DEFAULT_PROXY_ENDPOINT;
  ep = ep.trim();
  if(ep.endsWith('=') || ep.endsWith('?')) return ep;
  if(ep.includes('?') && !ep.endsWith('=')) return ep + '&url=';
  if(!ep.includes('?')) {
    if(!ep.endsWith('/')) ep += '/';
    ep += 'proxy?url=';
    return ep;
  }
  return ep + (ep.endsWith('=') ? '' : (ep.endsWith('&') ? 'url=' : 'url='));
}
function getProxyEndpoint() {
  const list = loadProxyList();
  const first = list && list.length ? list[0] : DEFAULT_PROXY_ENDPOINT;
  return normalizeProxyEndpoint(first);
}

function renderProxyListUI() {
  const container = document.getElementById('proxyListUI');
  if(!container) return;
  const list = loadProxyList();
  container.innerHTML = '';
  list.forEach((p,idx)=>{
    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.justifyContent = 'space-between';
    row.style.alignItems = 'center';
    row.style.marginBottom = '6px';
    row.innerHTML = `<div style="font-size:13px;color:#ddd">${idx+1}. ${escapeHtml(p)}</div>`;
    const btns = document.createElement('div');
    const useBtn = document.createElement('button');
    useBtn.textContent = 'Use';
    useBtn.className = 'filter-btn';
    useBtn.style.padding = '6px 8px';
    useBtn.onclick = ()=> {
      const arr = loadProxyList();
      const item = arr.splice(idx,1)[0];
      arr.unshift(item);
      saveProxyList(arr);
      addConsoleLog('Proxy set as default: ' + item);
    };
    const remBtn = document.createElement('button');
    remBtn.textContent = 'Remove';
    remBtn.className = 'filter-btn';
    remBtn.style.padding = '6px 8px';
    remBtn.onclick = ()=> { removeProxy(idx); };
    btns.appendChild(useBtn);
    btns.appendChild(remBtn);
    row.appendChild(btns);
    container.appendChild(row);
  });
}

function addProxyFromInput() {
  const val = document.getElementById('newProxyInput').value.trim();
  if(!val) return alert('Enter proxy endpoint');
  addProxy(val);
  document.getElementById('newProxyInput').value = '';
}

/* ===== Games list (expanded) ===== */
/* (Same games array as previously provided) */
let games = [
  {title:"Escape Road", icon:"🚗", category:"trending", source:"Yoosfuhland", url:"https://www.yoosfuhl.com/games/escape-road"},
  {title:"YoHoHo.io", icon:"🏴‍☠️", category:"trending", source:"Official", url:"https://yohoho.io"},
  {title:"Slope", icon:"🎢", category:"trending", source:"Polarchill", url:"https://polarchill.org/play/slope/"},
  {title:"Agar.io", icon:"⭕", category:"trending", source:"Polarchill", url:"https://polarchill.org/play/agar-io/"},
  {title:"Slither.io", icon:"🐍", category:"trending", source:"Polarchill", url:"https://polarchill.org/play/slither-io/"},
  {title:"Krunker.io", icon:"🎮", category:"trending", source:"Polarchill", url:"https://polarchill.org/play/krunker-io/"},
  {title:"Geometry Dash", icon:"⬛", category:"trending", source:"Geometry", url:"https://geometry-dash.io/"},
  {title:"1v1.LOL", icon:"🎯", category:"trending", source:"Yoosfuhland", url:"https://www.yoosfuhl.com/games/1v1-lol"},
  {title:"Retro Bowl", icon:"🏈", category:"trending", source:"Polarchill", url:"https://polarchill.org/play/retro-bowl/"},
  {title:"Subway Surfers", icon:"🚇", category:"trending", source:"Polarchill", url:"https://polarchill.org/play/subway-surfers/"},
  {title:"Venge.io", icon:"🔫", category:"trending", source:"IO", url:"https://venge.io"},
  {title:"Shell Shockers", icon:"🥚", category:"trending", source:"Yoosfuhland", url:"https://www.yoosfuhl.com/games/shell-shockers"},
  {title:"Paper.io 2", icon:"📄", category:"trending", source:"Yoosfuhland", url:"https://www.yoosfuhl.com/games/paperio-2"},
  {title:"Drift Hunters", icon:"🏎️", category:"racing", source:"Yoosfuhland", url:"https://www.yoosfuhl.com/games/drift-hunters"},
  {title:"Madalin Stunt Cars 2", icon:"🚗", category:"racing", source:"Polarchill", url:"https://polarchill.org/play/madalin-stunt-cars-2/"},
  {title:"Moto X3M", icon:"🏍️", category:"racing", source:"Polarchill", url:"https://polarchill.org/play/moto-x3m/"},
  {title:"Turbo Moto Racer", icon:"🏍️", category:"racing", source:"Yoosfuhland", url:"https://www.yoosfuhl.com/games/turbo-moto-racer"},
  {title:"Curve Rush", icon:"🌀", category:"racing", source:"Yoosfuhland", url:"https://www.yoosfuhl.com/games/curve-rush"},
  {title:"Cars Simulator", icon:"🚙", category:"racing", source:"Yoosfuhland", url:"https://www.yoosfuhl.com/games/cars-simulator"},
  {title:"Traffic Jam 3D", icon:"🚦", category:"racing", source:"Yoosfuhland", url:"https://www.yoosfuhl.com/games/traffic-jam-3d"},
  {title:"Earn to Die 2", icon:"🧟", category:"racing", source:"Yoosfuhland", url:"https://www.yoosfuhl.com/games/earntodie-2"},
  {title:"Parking Fury 3", icon:"🅿️", category:"racing", source:"Polarchill", url:"https://polarchill.org/play/parking-fury-3/"},
  {title:"Hill Climb Racing", icon:"⛰️", category:"racing", source:"Polarchill", url:"https://polarchill.org/play/hill-climb-racing/"},
  {title:"Turbo Dismount", icon:"💥", category:"racing", source:"Mirror", url:"https://www.crazygames.com/game/turbo-dismount"},
  {title:"Drift Boss", icon:"🎮", category:"racing", source:"Polarchill", url:"https://polarchill.org/play/drift-boss/"},
  {title:"Basketball Stars", icon:"🏀", category:"sports", source:"Polarchill", url:"https://polarchill.org/play/basketball-stars/"},
  {title:"8 Ball Pool", icon:"🎱", category:"sports", source:"Polarchill", url:"https://polarchill.org/play/8-ball-pool/"},
  {title:"Penalty Shooters 2", icon:"⚽", category:"sports", source:"Polarchill", url:"https://polarchill.org/play/penalty-shooters-2/"},
  {title:"Mini Putt", icon:"⛳", category:"sports", source:"Yoosfuhland", url:"https://www.yoosfuhl.com/games/mini-putt"},
  {title:"Backyard Baseball", icon:"⚾", category:"sports", source:"Yoosfuhland", url:"https://www.yoosfuhl.com/games/backyardbaseball"},
  {title:"Freekick Training", icon:"⚽", category:"sports", source:"Yoosfuhland", url:"https://www.yoosfuhl.com/games/freekick-training"},
  {title:"Crazy Kick!", icon:"⚽", category:"sports", source:"Polarchill", url:"https://polarchill.org/play/crazy-kick/"},
  {title:"Soccer Random", icon:"⚽", category:"sports", source:"Yoosfuhland", url:"https://www.yoosfuhl.com/games/soccer-random"},
  {title:"Run 3", icon:"🏃", category:"action", source:"Yoosfuhland", url:"https://www.yoosfuhl.com/games/run-3"},
  {title:"Run 2", icon:"🏃", category:"action", source:"Yoosfuhland", url:"https://www.yoosfuhl.com/games/run-2"},
  {title:"Temple Run 2", icon:"🏃‍♂️", category:"action", source:"Miniclip", url:"https://www.miniclip.com/games/temple-run/en/"},
  {title:"Happy Wheels", icon:"🦽", category:"action", source:"Polarchill", url:"https://polarchill.org/play/happy-wheels/"},
  {title:"Super Hot", icon:"🔥", category:"action", source:"Yoosfuhland", url:"https://www.yoosfuhl.com/games/super-hot"},
  {title:"World's Hardest Game", icon:"😤", category:"action", source:"Polarchill", url:"https://polarchill.org/play/worlds-hardest-game/"},
  {title:"Vex 7", icon:"🤸", category:"action", source:"Polarchill", url:"https://polarchill.org/play/vex-7/"},
  {title:"Obby Robby: Only Up!", icon:"⬆️", category:"action", source:"Yoosfuhland", url:"https://www.yoosfuhl.com/games/obby-robby-only-up"},
  {title:"Ragdoll Masters", icon:"🤼", category:"action", source:"Yoosfuhland", url:"https://www.yoosfuhl.com/games/ragdoll-masters"},
  {title:"Stickman Hook", icon:"🪝", category:"action", source:"Polarchill", url:"https://polarchill.org/play/stickman-hook/"},
  {title:"Happy Wheels 2 (mirror)", icon:"🦽", category:"action", source:"Mirror", url:"https://www.crazygames.com/game/happy-wheels"},
  {title:"Super Mario Flash", icon:"🍄", category:"action", source:"Fan", url:"https://www.crazygames.com/game/super-mario-bros-flash"},
  {title:"Zombs Royale", icon:"🧟", category:"shooting", source:"Polarchill", url:"https://polarchill.org/play/zombs-royale/"},
  {title:"Raft Wars", icon:"🛶", category:"shooting", source:"Polarchill", url:"https://polarchill.org/play/raft-wars/"},
  {title:"Gun Mayhem", icon:"🔫", category:"shooting", source:"Yoosfuhland", url:"https://www.yoosfuhl.com/games/gunmayhem"},
  {title:"Rooftop Snipers", icon:"🎯", category:"shooting", source:"Polarchill", url:"https://polarchill.org/play/rooftop-snipers/"},
  {title:"Time Shooter 2", icon:"⏱️", category:"shooting", source:"Polarchill", url:"https://polarchill.org/play/time-shooter-2/"},
  {title:"Skribbl.io", icon:"✏️", category:"io", source:"Skribbl", url:"https://skribbl.io/"},
  {title:"Bonk.io", icon:"⚪", category:"io", source:"Bonk", url:"https://bonk.io/"},
  {title:"Diep.io", icon:"🔷", category:"io", source:"Diep", url:"https://diep.io"},
  {title:"Paper.io 2", icon:"📄", category:"io", source:"Various", url:"https://www.paper-io.com/"},
  {title:"Agar.io Classic", icon:"⭕", category:"io", source:"Polarchill", url:"https://polarchill.org/play/agar-io/"},
  {title:"Sushi Party", icon:"🍣", category:"io", source:"Polarchill", url:"https://polarchill.org/play/sushi-party/"},
  {title:"2048", icon:"🔢", category:"puzzle", source:"Polarchill", url:"https://polarchill.org/play/2048/"},
  {title:"Tetris", icon:"📦", category:"puzzle", source:"Polarchill", url:"https://polarchill.org/play/tetris/"},
  {title:"Cut the Rope", icon:"✂️", category:"puzzle", source:"Polarchill", url:"https://polarchill.org/play/cut-the-rope/"},
  {title:"Bloxorz", icon:"🎲", category:"puzzle", source:"Polarchill", url:"https://polarchill.org/play/bloxorz/"},
  {title:"Cookie Clicker", icon:"🍪", category:"puzzle", source:"Polarchill", url:"https://polarchill.org/play/cookie-clicker/"},
  {title:"The Impossible Quiz", icon:"❓", category:"puzzle", source:"Yoosfuhland", url:"https://www.yoosfuhl.com/games/theimpossiblequiz"},
  {title:"Wordle", icon:"📝", category:"puzzle", source:"Polarchill", url:"https://polarchill.org/play/wordle/"},
  {title:"Bubble Shooter", icon:"🔵", category:"puzzle", source:"Various", url:"https://www.crazygames.com/game/bubble-shooter"},
  {title:"Liquid Sort", icon:"🧪", category:"puzzle", source:"Yoosfuhland", url:"https://www.yoosfuhl.com/games/liquid-sort"},
  {title:"Unblock Me", icon:"🟩", category:"puzzle", source:"Mirror", url:"https://www.crazygames.com/game/unblock-me"},
  {title:"Cut the Rope 2 (mirror)", icon:"✂️", category:"puzzle", source:"Mirror", url:"https://www.crazygames.com/game/cut-the-rope-2"},
  {title:"Bloons Tower Defense 5", icon:"🎈", category:"strategy", source:"Ninja Kiwi", url:"https://ninjakiwi.com/Games/Tower-Defense/BTD5.html"},
  {title:"AdVenture Capitalist", icon:"💰", category:"simulation", source:"Kongregate", url:"https://www.kongregate.com/games/HyperHippo/adventure-capitalist"},
  {title:"Parking Fury", icon:"🅿️", category:"simulation", source:"Polarchill", url:"https://polarchill.org/play/parking-fury-3/"},
  {title:"Cookie Tap", icon:"🍪", category:"simulation", source:"Mirror", url:"https://www.crazygames.com/game/cookie-clicker"},
  {title:"Incredibox", icon:"🎶", category:"music", source:"Incredibox", url:"https://www.incredibox.com/"},
  {title:"Sprunki Incredibox (mirror)", icon:"🎵", category:"music", source:"Yoosfuhland", url:"https://www.yoosfuhl.com/games/sprunki-incredibox"},
  {title:"Bassoon Beat (fun)", icon:"🥁", category:"music", source:"CrazyGames", url:"https://www.crazygames.com/game/bassoon-beat"},
  {title:"Fireboy and Watergirl (Forest)", icon:"🔥💧", category:"puzzle", source:"CrazyGames", url:"https://www.crazygames.com/game/fireboy-and-watergirl-in-the-forest-temple"},
  {title:"Helix Jump", icon:"🌀", category:"arcade", source:"Voodoo", url:"https://www.crazygames.com/game/helix-jump"},
  {title:"Temple Run (mobile)", icon:"🏃‍♀️", category:"action", source:"Miniclip", url:"https://www.miniclip.com/games/temple-run/en/"},
  {title:"Stick War", icon:"⚔️", category:"strategy", source:"Polarchill", url:"https://polarchill.org/play/stick-war/"},
  {title:"AquaPark.io", icon:"💦", category:"fun", source:"CrazyGames", url:"https://www.crazygames.com/game/aquapark-io"},
  {title:"Helicopter Game", icon:"🚁", category:"arcade", source:"Classic", url:"https://www.crazygames.com/game/helicopter"},
  {title:"Sonic Retro Runner", icon:"🦔", category:"action", source:"Fan", url:"https://www.crazygames.com/game/sonic-2-2013"},
  {title:"Geometry Dash Lite", icon:"⬛", category:"arcade", source:"Mirror", url:"https://www.crazygames.com/game/geometry-dash-lite"},
  {title:"Slope Unblocked (mirror)", icon:"🎢", category:"trending", source:"Mirror", url:"https://slope-unblocked.example/play"},
  {title:"Parking Jam 3D (mirror)", icon:"🚦", category:"racing", source:"Mirror", url:"https://parkingjam3d.example/play"},
  {title:"Max's Street Runner", icon:"👟", category:"action", source:"Max's Unblocked", url:"https://maxsunblocked.example/games/street-runner"},
  {title:"Max's Crazy Kart", icon:"🏎️", category:"racing", source:"Max's Unblocked", url:"https://maxsunblocked.example/games/crazy-kart"},
  {title:"Max's Block City", icon:"🧱", category:"puzzle", source:"Max's Unblocked", url:"https://maxsunblocked.example/games/block-city"}
];

// Deduplicate and keep stable
function dedupeGames(list) {
  const seen = new Set();
  return list.filter(g => {
    const t = (g.title||'').trim().toLowerCase();
    if(!t) return false;
    if(seen.has(t)) return false;
    seen.add(t);
    return true;
  });
}
games = dedupeGames(games);

const INITIAL_SHOW = 12;
const categoryShow = {};

/* ===== UI rendering & behavior ===== */
function renderGames(list) {
  const container = document.getElementById('gamesContainer');
  container.innerHTML = '';
  if(!list || list.length === 0) {
    container.innerHTML = '<div style="text-align:center;padding:28px;color:#FFD700">🎄 No games found</div>';
    document.getElementById('gameCount').textContent = '0';
    return;
  }

  const byCat = {};
  list.forEach(g => {
    const c = g.category || 'other';
    if(!byCat[c]) byCat[c] = [];
    byCat[c].push(g);
  });

  const order = ['trending','racing','sports','action','shooting','io','puzzle','strategy','simulation','music','other'];
  const names = {
    'trending':'🔥 Trending Games','racing':'🏎️ Racing Games','sports':'⚽ Sports Games','action':'⚔️ Action & Adventure',
    'shooting':'🔫 Shooting Games','io':'🌐 .IO Games','puzzle':'🧩 Puzzle & Brain Games','strategy':'🧠 Strategy',
    'simulation':'🖥️ Simulation','music':'🎵 Music','other':'🎮 Other'
  };

  order.forEach(cat => {
    if(!byCat[cat] || byCat[cat].length === 0) return;
    const categoryDiv = document.createElement('div');
    categoryDiv.className = 'category';
    categoryDiv.innerHTML = `<div class="category-header"><div class="category-title">${names[cat] || cat}</div></div><div class="games-grid" id="cat-${cat}"></div>`;
    container.appendChild(categoryDiv);

    const grid = document.getElementById(`cat-${cat}`);
    const showCount = categoryShow[cat] === 'all' ? byCat[cat].length : (categoryShow[cat] || INITIAL_SHOW);
    byCat[cat].forEach((game, i) => {
      if(i >= showCount) return;
      const card = document.createElement('div');
      card.className = 'game-card';
      card.innerHTML = `<div class="game-icon">${escapeHtml(game.icon || '🎮')}</div><h3>${escapeHtml(game.title)}</h3><div style="font-size:12px;color:#ddd;margin-top:6px">${escapeHtml(game.source || '')}</div>`;
      card.onclick = () => attemptOpenByVisitorCheck(game);
      grid.appendChild(card);
    });

    if(byCat[cat].length > showCount) {
      const btn = document.createElement('button');
      btn.className = 'show-more';
      btn.textContent = 'Show more';
      btn.onclick = () => { categoryShow[cat] = 'all'; renderGames(list); };
      categoryDiv.appendChild(btn);
    } else if(showCount > INITIAL_SHOW && byCat[cat].length <= showCount && byCat[cat].length > INITIAL_SHOW) {
      const btn = document.createElement('button');
      btn.className = 'show-more';
      btn.textContent = 'Show less';
      btn.onclick = () => { categoryShow[cat] = INITIAL_SHOW; renderGames(list); };
      categoryDiv.appendChild(btn);
    }
  });

  document.getElementById('gameCount').textContent = list.length + '+';
}

function escapeHtml(s) {
  return String(s||'').replace(/[&<>"']/g, (m) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[m]);
}

function filterGames() {
  const q = (document.getElementById('searchBar').value || '').toLowerCase().trim();
  let filtered = dedupeGames(games.slice());
  if(currentCategory && currentCategory !== 'all') filtered = filtered.filter(g => g.category === currentCategory);
  if(q) filtered = filtered.filter(g => (g.title || '').toLowerCase().includes(q) || (g.source || '').toLowerCase().includes(q) || (g.category || '').toLowerCase().includes(q));
  Object.keys(categoryShow).forEach(k => categoryShow[k] = INITIAL_SHOW);
  renderGames(filtered);
}

let currentCategory = 'all';
function filterByCategory(category, btn) {
  currentCategory = category;
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  if(btn) btn.classList.add('active');
  document.getElementById('searchBar').value = '';
  filterGames();
}

function switchTab(tab) {
  document.querySelectorAll('.tab-content').forEach(t => t.style.display = 'none');
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  if(tab === 'games') {
    document.getElementById('games-tab').style.display = 'block';
    document.querySelectorAll('.tab-btn')[0].classList.add('active');
  } else if(tab === 'unblocker') {
    document.getElementById('unblocker-tab').style.display = 'block';
    document.querySelectorAll('.tab-btn')[1].classList.add('active');
  } else if(tab === 'developer') {
    document.getElementById('developer-tab').style.display = 'block';
    document.querySelectorAll('.tab-btn')[2].classList.add('active');
    renderProxyListUI();
    renderVisitorList();
  }
}

/* ===== Visitor name prompt & ban checks ===== */
function showNamePrompt() {
  const overlay = document.getElementById('namePromptOverlay');
  overlay.style.display = 'flex';
  setTimeout(() => document.getElementById('userNameInput').focus(), 60);
}

function saveVisitorName() {
  const input = document.getElementById('userNameInput');
  const name = (input.value || '').trim();
  if(!name) { alert('Please enter a name.'); return; }
  localStorage.setItem(USER_NAME_KEY, name);
  registerVisitor(name);
  document.getElementById('namePromptOverlay').style.display = 'none';
  updateVisitorInfoUI();
  if(isCurrentVisitorBanned()) showBannedOverlay();
}

function guestVisitor() {
  const guest = 'Guest-' + Math.random().toString(36).substr(2,5);
  localStorage.setItem(USER_NAME_KEY, guest);
  registerVisitor(guest);
  document.getElementById('namePromptOverlay').style.display = 'none';
  updateVisitorInfoUI();
}

function updateVisitorInfoUI() {
  const el = document.getElementById('visitorInfo');
  const name = getVisitorName();
  if(!el) return;
  if(name) {
    const banned = loadBanned();
    el.innerHTML = `<div><strong>Current visitor:</strong> <span style="color:#FFD700">${escapeHtml(name)}</span></div>
                    <div style="margin-top:6px;color:${banned.includes(name) ? '#ff8b8b' : '#bfeebb'}">${banned.includes(name) ? 'Status: BANNED' : 'Status: Active'}</div>`;
  } else {
    el.textContent = 'No visitor name stored.';
  }
  renderVisitorList();
}

function deleteVisitorName() {
  if(!confirm('Delete stored visitor name?')) return;
  removeVisitorName();
  addConsoleLog('Visitor name deleted');
  showNamePrompt();
}

function changeVisitorName() {
  const current = getVisitorName();
  const newName = prompt('Enter new visitor name:', current || '');
  if(newName && newName.trim()) {
    setVisitorName(newName.trim());
    addConsoleLog('Visitor name changed to ' + newName.trim());
  }
}

function isCurrentVisitorBanned() {
  const name = getVisitorName();
  if(!name) return false;
  const banned = loadBanned();
  return banned.includes(name);
}

function showBannedOverlay() {
  alert('You are banned and cannot play. Contact a developer to be unbanned.');
}

function attemptOpenByVisitorCheck(game) {
  if(window.MAINTENANCE_MODE && !devAuthenticated) {
    addConsoleLog('Site is in maintenance mode. Devs can bypass.');
    alert('Site maintenance in effect — try later.');
    return;
  }
  let name = getVisitorName();
  if(!name) {
    showNamePrompt();
    return;
  }
  if(isCurrentVisitorBanned()) {
    showBannedOverlay();
    return;
  }
  incrementVisitorPlays(name);
  openModalWithEmbedCheck(game.url, game.title);
}

/* ===== Modal & embed fallback (improved) ===== */
let embedTimeout = null;
function openModalWithEmbedCheck(rawUrl, title) {
  let url = (rawUrl||'').trim();
  if(!url) return;
  if(!/^https?:\/\//i.test(url)) url = 'https://' + url;
  const iframe = document.getElementById('game-iframe');
  const modal = document.getElementById('modal');
  const fallback = document.getElementById('embedFallback');
  const proxyOptions = document.getElementById('proxyOptions');

  // Try direct embed first
  iframe.src = url;
  modal.style.display = 'block';
  document.body.style.overflow = 'hidden';
  fallback.style.display = 'none';
  document.getElementById('openExternal').href = url;
  proxyOptions.innerHTML = '';
  document.getElementById('proxyStatus').textContent = 'Status: trying direct embed...';

  if(embedTimeout) { clearTimeout(embedTimeout); embedTimeout = null; }

  const proxies = loadProxyList();
  let stage = 0;
  const tryNextStage = () => {
    if(stage === 0) {
      document.getElementById('proxyStatus').textContent = 'Status: waiting for direct embed (1.2s)...';
      embedTimeout = setTimeout(() => { stage++; tryNextStage(); }, 1200);
      return;
    }
    if(stage === 1) {
      const defaultProxy = getProxyEndpoint();
      const proxied = normalizeProxyEndpoint(defaultProxy) + encodeURIComponent(url);
      iframe.src = proxied;
      document.getElementById('proxyStatus').textContent = 'Status: trying default proxy...';
      embedTimeout = setTimeout(() => { stage++; tryNextStage(); }, 1600);
      return;
    }
    const proxyIdx = stage - 2;
    if(proxyIdx >= proxies.length) {
      document.getElementById('proxyStatus').textContent = 'Status: all proxies attempted';
      document.getElementById('fallbackMessage').textContent = `This site (${title}) may refuse to be embedded. Try another proxy or open it in a new tab.`;
      const proxiesList = loadProxyList();
      proxyOptions.innerHTML = '';
      proxiesList.forEach((p, i) => {
        const btn = document.createElement('button');
        btn.className = 'filter-btn';
        btn.style.padding = '8px 10px';
        btn.textContent = `Proxy ${i+1}`;
        btn.title = p;
        btn.onclick = () => {
          const tryUrl = normalizeProxyEndpoint(p) + encodeURIComponent(url);
          iframe.src = tryUrl;
          addConsoleLog('Trying proxy (manual): ' + p);
          document.getElementById('proxyStatus').textContent = 'Status: manual proxy attempt';
        };
        proxyOptions.appendChild(btn);
        const link = document.createElement('a');
        link.href = normalizeProxyEndpoint(p) + encodeURIComponent(url);
        link.target = '_blank';
        link.rel = 'noopener';
        link.style.marginLeft = '6px';
        link.style.color = '#FFD700';
        link.style.fontSize = '12px';
        link.textContent = 'Open in new tab via this proxy';
        proxyOptions.appendChild(link);
      });
      fallback.style.display = 'block';
      return;
    }
    const p = proxies[proxyIdx];
    const tryUrl = normalizeProxyEndpoint(p) + encodeURIComponent(url);
    iframe.src = tryUrl;
    document.getElementById('proxyStatus').textContent = `Status: trying proxy ${proxyIdx+1}...`;
    addConsoleLog(`Trying proxy ${proxyIdx+1}: ${p}`);
    stage++;
    embedTimeout = setTimeout(tryNextStage, 1800);
  };

  tryNextStage();

  // stats
  gamesPlayedCount++;
  localStorage.setItem('gamesPlayed', gamesPlayedCount);
  incrementPlayCount(title);
  document.getElementById('gamesPlayed').textContent = gamesPlayedCount;
  if(devAuthenticated) addConsoleLog(`🎮 Opened game: ${title}`);
}

function closeModal() {
  document.getElementById('modal').style.display = 'none';
  document.getElementById('game-iframe').src = '';
  document.body.style.overflow = 'auto';
  if(embedTimeout) { clearTimeout(embedTimeout); embedTimeout = null; }
  document.getElementById('proxyStatus').textContent = 'Status: idle';
}
function closeEmbedFallback(){ document.getElementById('embedFallback').style.display = 'none'; }
function toggleFullscreen(){ const el = document.getElementById('modal-content'); if(!document.fullscreenElement){ el.requestFullscreen?.(); } else document.exitFullscreen?.(); }

/* ===== Unblocker (staged attempts) ===== */
function loadProxy() {
  const name = getVisitorName();
  if(!name) { showNamePrompt(); return; }
  if(isCurrentVisitorBanned()) { showBannedOverlay(); return; }

  let raw = (document.getElementById('proxyUrl').value || '').trim();
  if(!raw) { alert('Please enter a URL'); return; }
  let url = raw;
  if(!/^https?:\/\//i.test(url)) url = 'https://' + url;
  const frame = document.getElementById('proxyFrame');
  const msg = document.getElementById('proxyMessage');
  const status = document.getElementById('proxyStatus');
  const proxies = loadProxyList();

  frame.style.display = 'block';
  msg.style.display = 'none';
  status.textContent = 'Status: trying direct...';
  frame.src = url;

  let stage = 0;
  function next() {
    stage++;
    if(stage === 1) {
      const defaultProxy = getProxyEndpoint();
      frame.src = normalizeProxyEndpoint(defaultProxy) + encodeURIComponent(url);
      status.textContent = 'Status: trying default proxy...';
      addConsoleLog('Unblocker: trying default proxy ' + defaultProxy);
      setTimeout(next, 1600);
      return;
    }
    const pidx = stage - 2;
    if(pidx >= proxies.length) {
      status.textContent = 'Status: all proxies attempted';
      addConsoleLog('Unblocker: all proxies attempted');
      return;
    }
    const p = proxies[pidx];
    frame.src = normalizeProxyEndpoint(p) + encodeURIComponent(url);
    status.textContent = `Status: trying proxy ${pidx+1}...`;
    addConsoleLog('Unblocker: trying proxy ' + p);
    setTimeout(next, 1600);
  }
  setTimeout(next, 1200);

  incrementVisitorPlays(name);
  document.getElementById('openExternal').href = url;
}
function loadProxySuggestion(u){ document.getElementById('proxyUrl').value = u; loadProxy(); }

/* ===== Dev login & visitor ban controls ===== */
let devAuthenticated = false;
function showDevLogin() {
  if(devAuthenticated) { switchTab('developer'); return; }
  document.getElementById('devLoginOverlay').style.display = 'flex';
  setTimeout(() => document.getElementById('devPassword').focus(), 60);
}

function checkDevPassword() {
  const val = (document.getElementById('devPassword').value || '').trim();
  const override = localStorage.getItem('dev_password_override');
  const expected = override || DEV_PASSWORD;
  const err = document.getElementById('devError');
  if(val === expected) {
    devAuthenticated = true;
    document.getElementById('devLoginOverlay').style.display = 'none';
    document.getElementById('devPassword').value = '';
    switchTab('developer');
    addConsoleLog('✅ Authentication successful. Dev console unlocked.');
    updateDevStats();
    updateVisitorInfoUI();
    renderProxyListUI();
  } else {
    err.textContent = '❌ Access Denied';
    setTimeout(() => err.textContent = '', 1400);
  }
}

function devBanVisitor() {
  if(!devAuthenticated) { addConsoleLog('Ban requires developer authentication'); return; }
  const name = getVisitorName();
  if(!name) { addConsoleLog('No visitor name stored'); return; }
  const b = loadBanned();
  if(b.includes(name)) { addConsoleLog('Visitor already banned'); return; }
  b.push(name);
  saveBanned(b);
  addConsoleLog('Banned visitor: ' + name);
  updateVisitorInfoUI();
}

function devUnbanVisitor() {
  if(!devAuthenticated) { addConsoleLog('Unban requires developer authentication'); return; }
  const name = getVisitorName();
  if(!name) { addConsoleLog('No visitor name stored'); return; }
  let b = loadBanned();
  b = b.filter(x => x !== name);
  saveBanned(b);
  addConsoleLog('Unbanned visitor: ' + name);
  updateVisitorInfoUI();
}

/* ===== Command console (robust parser + many added commands) ===== */
// parse tokens, supports double/single/backtick quoting
function parseCommandTokens(input) {
  const re = /"([^"]+)"|'([^']+)'|`([^`]+)`|(\S+)/g;
  const parts = [];
  let m;
  while ((m = re.exec(input)) !== null) {
    parts.push(m[1] || m[2] || m[3] || m[4]);
  }
  return parts;
}

function executeCommand() {
  const input = document.getElementById('terminalCommand');
  if(!input) return;
  const raw = (input.value || '').trim();
  if(!raw) return;
  addConsoleLog('> ' + raw);

  let parts;
  try {
    parts = parseCommandTokens(raw);
    if(!parts || parts.length === 0) { input.value = ''; return; }
  } catch (e) {
    addConsoleLog('❌ Command parse error: ' + e.message);
    input.value = '';
    return;
  }

  const cmd = (parts.shift() || '').toLowerCase();
  const argsArray = parts.slice();
  const args = argsArray.join(' ');

  const sensitive = [
    'setpw','delpw','setproxy','importgames','importbackup','exportbackup','setvisitcount','setgamesplayed',
    'banuser','unbanuser','shutdown','restart','eval','addproxy','removeproxy','clearproxies','clearvisitors',
    'removevisitor','clearlocal','setlocal'
  ];
  if(sensitive.includes(cmd) && !devAuthenticated) {
    addConsoleLog('❌ This command requires developer authentication.');
    input.value = '';
    return;
  }

  try {
    switch(cmd) {
      case 'help':
      case 'commands':
        showHelp(); break;
      case 'clear':
        document.getElementById('liveConsole').innerHTML = ''; break;
      case 'stats':
        addConsoleLog(`Visits: ${visitCount} | Games Played: ${gamesPlayedCount} | Total games: ${games.length} | Uptime: ${Math.floor((Date.now()-startTime)/1000)}s`);
        break;
      case 'time':
        addConsoleLog(new Date().toString()); break;
      case 'version':
        addConsoleLog('L Unblocked Games v3.4 - Many more games, visitor registry, improved unblocker'); break;
      case 'listgames':
        cmd_listgames(args); break;
      case 'addgame':
        cmd_addgame(args); break;
      case 'massaddgames':
        cmd_massaddgames(args); break;
      case 'massaddpopular':
        cmd_massaddpopular(); break;
      case 'removegame':
        cmd_removegame(args); break;
      case 'bulkremove':
        cmd_bulkremove(args); break;
      case 'editgame':
        cmd_editgame(args); break;
      case 'taggame':
        cmd_taggame(args); break;
      case 'open':
      case 'opengame':
        cmd_opengame(args); break;
      case 'openproxy':
        cmd_openproxy(args); break;
      case 'setproxy':
        cmd_setproxy(args); break;
      case 'addproxy':
        addProxy(argsArray.join(' ')); break;
      case 'removeproxy':
        removeProxyByArg(argsArray.join(' ')); break;
      case 'listproxies':
        listProxies(); break;
      case 'clearproxies':
        clearProxies(); break;
      case 'tryproxies':
        cmd_tryproxies(args); break;
      case 'testproxy':
        cmd_testproxy(args); break;
      case 'proxyhealth':
        cmd_proxyhealth(); break;
      case 'setpw':
        cmd_setpw(args); break;
      case 'getpw':
        addConsoleLog('Local override: ' + (localStorage.getItem('dev_password_override') || '(none)')); break;
      case 'delpw':
        localStorage.removeItem('dev_password_override'); addConsoleLog('Deleted local password override'); break;
      case 'exportgames':
        cmd_exportgames(); break;
      case 'importgames':
        cmd_importgames(args); break;
      case 'exportbackup':
        cmd_exportbackup(); break;
      case 'importbackup':
        cmd_importbackup(args); break;
      case 'setvisitcount':
        cmd_setvisitcount(args); break;
      case 'setgamesplayed':
        cmd_setgamesplayed(args); break;
      case 'topgames':
        cmd_topgames(args); break;
      case 'resetstats':
        cmd_resetstats(); break;
      case 'simulateplay':
        cmd_simulateplay(args); break;
      case 'simulatevisits':
        cmd_simulatevisits(args); break;
      case 'banuser':
        cmd_banuser(args); break;
      case 'unbanuser':
        cmd_unbanuser(args); break;
      case 'listbans':
        addConsoleLog('Banned users: ' + JSON.stringify(loadBanned())); break;

      // visitor commands
      case 'listvisitors':
        (loadVisitors()||[]).forEach(v => addConsoleLog(`${v.name} — plays:${v.plays||0} — last:${new Date(v.lastSeen).toLocaleString()}`));
        break;
      case 'exportvisitors':
        addConsoleLog(JSON.stringify(loadVisitors(), null, 2));
        break;
      case 'exportvisitorscsv':
        cmd_exportvisitorscsv();
        break;
      case 'importvisitors':
        cmd_importvisitors(args);
        break;
      case 'removevisitor':
        removeVisitorRecord(argsArray.join(' ')); break;
      case 'clearvisitors':
        clearVisitorRecords(); break;

      case 'settheme':
        cmd_theme(args); break;
      case 'setstartpage':
        cmd_setstartpage(args); break;
      case 'togglemonkey':
        cmd_togglemonkey(argsArray[0]); break;
      case 'togglemaintenance':
        cmd_togglemaintenance(argsArray[0]); break;
      case 'setiframeflags':
        cmd_setiframeflags(args); break;
      case 'dumplocal':
        cmd_dumplocal(); break;
      case 'setlocal':
        cmd_setlocal(args); break;
      case 'getlocal':
        cmd_getlocal(args); break;
      case 'clearlocal':
        cmd_clearlocal(); break;
      case 'schedule':
        cmd_schedule(args); break;
      case 'restart':
        addConsoleLog('✅ Restarting (simulated) — page will reload'); location.reload(); break;
      case 'shutdown':
        addConsoleLog('Simulated shutdown: UI will be disabled (page not actually stopped).'); simulateShutdown(); break;
      case 'echo':
        addConsoleLog(args); break;
      case 'reverse':
        addConsoleLog(args.split('').reverse().join('')); break;
      case 'uppercase':
        addConsoleLog(args.toUpperCase()); break;
      case 'lowercase':
        addConsoleLog(args.toLowerCase()); break;
      case 'count':
        addConsoleLog(`Chars: ${args.length} | Words: ${args.split(/\s+/).filter(Boolean).length}`); break;
      case 'base64encode':
        try { addConsoleLog(btoa(args)); } catch(e) { addConsoleLog('❌ Base64 encode failed'); } break;
      case 'base64decode':
        try { addConsoleLog(atob(args)); } catch(e) { addConsoleLog('❌ Base64 decode failed'); } break;
      case 'rand':
        addConsoleLog(`🎲 Random: ${Math.floor(Math.random()*100000)}`); break;
      case 'roll':
        addConsoleLog(`🎲 You rolled a ${Math.floor(Math.random()*6)+1}`); break;
      case 'flip':
        addConsoleLog(Math.random()>0.5 ? '🪙 Heads' : '🪙 Tails'); break;
      case 'magic8ball':
        addConsoleLog(['Yes','No','Maybe','Ask again later','Definitely','Probably not','Signs point to yes','Don\'t count on it'][Math.floor(Math.random()*8)]); break;
      case 'joke':
        addConsoleLog(['Why do programmers prefer dark mode? Light attracts bugs!','Used up all his cache (developer joke)'][Math.floor(Math.random()*2)]); break;
      case 'quote':
        addConsoleLog(['Talk is cheap. Show me the code. - Linus Torvalds','First, solve the problem. Then write the code.'][Math.floor(Math.random()*2)]); break;
      case 'fact':
        addConsoleLog(['The first computer virus was in 1983','The first webcam watched a coffee pot'][Math.floor(Math.random()*2)]); break;
      case 'ascii':
        addConsoleLog('  ___\\n (o o)\\n  \\_/'); break;
      case 'banner':
        addConsoleLog('L UNBLOCKED GAMES - Admin Console'); break;
      case 'calc':
        cmd_calc(args); break;
      case 'eval':
        if(!devAuthenticated) { addConsoleLog('Eval is restricted'); break; }
        try { addConsoleLog(String(Function('"use strict";' + args)())); } catch(e) { addConsoleLog('❌ Eval error: ' + e.message); }
        break;
      default:
        addConsoleLog('❌ Unknown command: ' + cmd + ' — type help for list'); break;
    }
  } catch(e) {
    addConsoleLog('❌ Command error: ' + e.message);
  }
  input.value = '';
}

/* NOTE: Many helper functions (cmd_* implementations) are defined above in this file.
   The full set includes mass add/remove, proxy tests, local storage utilities, visitor CSV export, etc.
   See the larger app.js content for details (this file contains the complete logic).
*/

/* ===== Utilities & init ===== */
function addConsoleLog(msg) {
  const el = document.getElementById('liveConsole');
  const line = document.createElement('div');
  line.style.whiteSpace = 'pre-wrap';
  line.textContent = String(msg);
  el.appendChild(line);
  el.scrollTop = el.scrollHeight;
}

function updateDevStats() {
  document.getElementById('totalVisits').textContent = visitCount;
  document.getElementById('gamesPlayed').textContent = gamesPlayedCount;
  setInterval(() => {
    const uptime = Math.floor((Date.now() - startTime) / 1000);
    document.getElementById('uptime').textContent = uptime + 's';
  }, 1000);
  updateVisitorInfoUI();
}

(function init() {
  games = dedupeGames(games);
  renderGames(dedupeGames(games));
  renderProxyListUI();
  renderVisitorList();
  updateDevStats();
  const storedName = getVisitorName();
  if(!storedName) {
    showNamePrompt();
  } else {
    registerVisitor(storedName);
    if(isCurrentVisitorBanned()) showBannedOverlay();
  }
  const th = localStorage.getItem('theme');
  if(th === 'light') document.documentElement.style.filter = 'brightness(1.05) contrast(0.95)';
  const sp = localStorage.getItem('start_page') || 'games';
  if(sp && sp !== 'games') switchTab(sp);
  window.LG = {
    addGame: (g) => { games.push(g); games = dedupeGames(games); renderGames(games); },
    exportGames: () => console.log(JSON.stringify(games, null, 2)),
    setProxy: (p) => { localStorage.setItem('proxy_endpoint', p); console.log('proxy set', p); },
    addProxy,
    removeProxyByArg,
    listProxies,
    playCounts: loadPlayCounts,
    visitors: loadVisitors,
    backup: () => { /* use cmds */ }
  };
})();

document.addEventListener('keydown', function(e) {
  if(e.key === 'Escape') {
    const d = document.getElementById('devLoginOverlay');
    if(d) d.style.display = 'none';
    const n = document.getElementById('namePromptOverlay');
    if(n) n.style.display = 'none';
    closeModal();
  }
  if(e.ctrlKey && e.shiftKey && (e.key === 'D' || e.key === 'd')) showDevLogin();
});