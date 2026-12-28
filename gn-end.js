/* Game Night end-of-game card.
   When a match finishes, a card pops up with (1) a quick 1-5 star rating that goes privately to the creator
   and (2) three suggestions for what to play next. Every game page loads this file (from the hub's root) and calls
   GNE.seen(V) at the top of its render(); this file works out when a match has just finished.
   - Not shown on Game Night (?night=) links: the night has its own playlist.
   - Not shown when a saved finished game is reopened, only when a game ends while you are watching.
   - Rating: asked again for the same game only after 3 days (1 day if you tap "Not now"); "Don't ask me to rate" stops it.
   - At most one card every 5 minutes, so playing again and again is never nagged.
   - Ratings use the same private channel as Spade & Speak (game-log-google-sheet.gs). Nothing is sent from localhost.
   Test by hand in the browser console: GNE.show(true) */
(function () {
  'use strict';
  if (window.GNE) return;

  var LOG_URL = 'https://script.google.com/macros/s/AKfycbwIDuuDRhrCmpsr28mCGJp2kut1m7xUg5qlHcaMXpHbzVrLxCCMcgoWUfRE2oPPN4qPIg/exec';
  var LOG_KEY = 'sps-log-1';
  var DELAY = 7000, GAP = 5 * 60 * 1000, DAY = 864e5;

  /* every game: where it lives, how many can play, and what kind of game it is (for "same vibe") */
  var CAT = [
    { key: 'spade', name: 'Spade & Speak', path: '/spade-and-speak/', icon: '🎤', kind: 'party', min: 4, max: 12, line: 'Describe the word before time runs out' },
    { key: 'president', name: 'President & Peasant', path: '/president-and-peasant/', icon: '👑', kind: 'cards', min: 2, max: 8, line: 'Shed your cards, climb the ranks' },
    { key: 'tycoon', name: 'Grand Tour Tycoon', path: '/grand-tour-tycoon/', icon: '🏨', kind: 'board', min: 2, max: 8, line: 'Buy property and bankrupt your friends' },
    { key: 'ludo', name: 'Ludo', path: '/ludo/', icon: '🏁', kind: 'board', min: 2, max: 4, line: 'Roll a 6, race your tokens home' },
    { key: 'dominoes', name: 'Dominoes', path: '/dominoes/', icon: '🎴', kind: 'board', min: 2, max: 4, line: 'Match the ends, play out your tiles' },
    { key: 'liars', name: "Liar's Dice", path: '/liars-dice/', icon: '🎲', kind: 'social', min: 2, max: 6, line: 'Hide your dice, bid, call "Liar!"' },
    { key: 'four', name: 'Four in a Row', path: '/four-in-a-row/', icon: '🔴', kind: 'board', min: 2, max: 2, line: 'Drop discs, line up four' },
    { key: 'checkers', name: 'Checkers', path: '/checkers/', icon: '♟️', kind: 'board', min: 2, max: 2, line: 'Jump, capture and crown kings' },
    { key: 'dots', name: 'Dots and Boxes', path: '/dots-and-boxes/', icon: '🔲', kind: 'board', min: 2, max: 4, line: 'Join the dots, steal the chains' },
    { key: 'mancala', name: 'Mancala', path: '/mancala/', icon: '🌰', kind: 'board', min: 2, max: 2, line: 'Sow seeds, fill your store' },
    { key: 'imposter', name: 'Imposter', path: '/imposter/', icon: '🕵️', kind: 'social', min: 3, max: 10, line: 'One of you does not know the word' },
    { key: 'closest', name: 'Closest Guess', path: '/closest-guess/', icon: '🎯', kind: 'quiz', min: 2, max: 8, line: 'Guess the number, closest wins' },
    { key: 'codebreaker', name: 'Code Breaker', path: '/code-breaker/', icon: '🔐', kind: 'puzzle', min: 1, max: 8, line: 'Crack the secret colour code' },
    { key: 'memory', name: 'Memory Match', path: '/memory-match/', icon: '🧠', kind: 'puzzle', min: 1, max: 6, line: 'Flip cards, find the pairs' },
    { key: 'trivia', name: 'Trivia', path: '/trivia/', icon: '❓', kind: 'quiz', min: 1, max: 10, line: 'Quiz, knockout and Minefield' },
    { key: 'letters', name: 'Letter Game', path: '/letter-game/', icon: '🔤', kind: 'word', min: 2, max: 10, line: 'Words from a letter, fast' },
    { key: 'cluecards', name: 'Clue Cards', path: '/clue-cards/', icon: '💡', kind: 'word', min: 2, max: 10, line: 'Write a clue, guess whose word it is' },
    { key: 'draw', name: 'Draw & Guess', path: '/draw-guess/', icon: '🎨', kind: 'party', min: 2, max: 10, line: 'Draw it, everyone races to guess' },
    { key: 'eights', name: 'Crazy Eights', path: '/crazy-eights/', icon: '8️⃣', kind: 'cards', min: 2, max: 6, line: 'Match the suit or number' },
    { key: 'mafia', name: 'Mafia', path: '/mafia/', icon: '🌙', kind: 'social', min: 4, max: 16, line: 'Find the mafia before night falls' },
    { key: 'backgammon', name: 'Backgammon', path: '/backgammon/', icon: '🏛️', kind: 'board', min: 1, max: 2, line: 'Race your checkers home' },
    { key: 'words', name: 'Word Guess', path: '/word-guess/', icon: '🟩', kind: 'word', min: 1, max: 10, line: 'Daily word puzzle, English and Arabic' },
    { key: 'fake', name: 'Fake Answers', path: '/fake-answers/', icon: '🤥', kind: 'quiz', min: 2, max: 8, line: 'Write a believable fake answer' },
    { key: 'bomb', name: 'Word Bomb', path: '/word-bomb/', icon: '💣', kind: 'word', min: 2, max: 10, line: 'Type a word before the bomb blows' },
    { key: 'spyteams', name: 'Spy Teams', path: '/spy-teams/', icon: '🕶️', kind: 'word', min: 4, max: 16, line: 'Spymasters give one-word clues' },
    { key: 'defuse', name: 'Defuse', path: '/defuse/', icon: '🧨', kind: 'puzzle', min: 2, max: 8, line: 'One sees the bomb, the rest hold the manual' },
    { key: 'bluff', name: 'Bluff', path: '/bluff/', icon: '🎭', kind: 'cards', min: 2, max: 8, line: 'Play cards face down, call the lie' },
    { key: 'crowd', name: 'Match the Crowd', path: '/match-the-crowd/', icon: '👥', kind: 'party', min: 2, max: 8, line: 'Think like your friends, score when you match' },
    { key: 'wallrace', name: 'Wall Race', path: '/wall-race/', icon: '🧱', kind: 'board', min: 2, max: 4, line: 'Race across, block with walls' },
    { key: 'seabattle', name: 'Sea Battle', path: '/sea-battle/', icon: '🚢', kind: 'board', min: 2, max: 2, line: 'Hide your fleet, sink theirs' },
    { key: 'reversi', name: 'Reversi', path: '/reversi/', icon: '⚫', kind: 'board', min: 2, max: 2, line: 'Flip the board, grab the corners' },
    { key: 'gomoku', name: 'Gomoku', path: '/gomoku/', icon: '⚪', kind: 'board', min: 2, max: 2, line: 'Five in a row wins' },
    { key: 'hex', name: 'Hex', path: '/hex/', icon: '⬡', kind: 'board', min: 2, max: 2, line: 'Connect your two sides' },
    { key: 'survey', name: 'Survey Showdown', path: '/survey-showdown/', icon: '📊', kind: 'party', min: 2, max: 8, line: 'Guess the survey board' },
    { key: 'dial', name: 'Dial It In', path: '/dial-it-in/', icon: '🎯', kind: 'party', min: 2, max: 10, line: 'Read your friend\'s mind with one clue' },
    { key: 'oneword', name: 'One Word Only', path: '/one-word-only/', icon: '💬', kind: 'party', min: 3, max: 8, line: 'Team up to guess the word' },
    { key: 'dama', name: 'Dama', path: '/dama/', icon: '♛', kind: 'board', min: 2, max: 2, line: 'Arabic checkers' },
    { key: 'sketch', name: 'Pass the Sketch', path: '/pass-the-sketch/', icon: '✏️', kind: 'party', min: 3, max: 10, line: 'Draw, guess, laugh' },
    { key: 'hand', name: 'Hand', path: '/hand/', icon: '🃏', kind: 'cards', min: 2, max: 4, line: 'Arabic rummy' }
  ];

  var here = null;
  for (var i = 0; i < CAT.length; i++) if (location.pathname.indexOf(CAT[i].path) === 0) here = CAT[i];
  if (!here || here.key === 'spade') return;           /* hub and Spade & Speak have their own screens */
  var NIGHT = /[?&]night=/.test(location.search);
  var LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);

  /* ---------- little helpers ---------- */
  function ls(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage full or blocked */ } }
  function st() { var s = ls('gn-end', {}); s.rated = s.rated || {}; s.skip = s.skip || {}; s.played = s.played || {}; return s; }
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var lastV = null;   /* the game's latest state, given to us by GNE.seen */
  function cur() { return lastV; }

  /* how each game says "this game is finished" (default: phase 'over') */
  function isOver(v) {
    if (!v) return false;
    var p = v.phase;
    if (here.key === 'codebreaker' || here.key === 'imposter') return p === 'end';
    if (here.key === 'backgammon') return p === 'over' || p === 'gameover';
    if (here.key === 'words') return p === 'over' || (!!v.mode && v.mode !== 'room' && !!v.st && v.st !== 'play');
    return p === 'over';
  }

  /* ---------- private rating channel (same as Spade & Speak) ---------- */
  function sendRating(rating, text) {
    var q = ls('gn-fbq', []);
    q.push({ k: LOG_KEY, ev: 'feedback', t: Date.now(), ver: here.name + ' (online)', game: here.name, dev: matchMedia('(pointer: coarse)').matches ? 'phone/tablet' : 'computer', where: 'end', rating: rating || '', text: text || '', gid: '' });
    lsSet('gn-fbq', q.slice(-30));
    flush();
  }
  function flush() {
    if (!LOG_URL || flush.busy || navigator.onLine === false) return;
    var q = ls('gn-fbq', []); if (!q.length) return;
    if (LOCAL) { try { console.info('[GNE] would send (not sent from localhost):', q); } catch (e) { /* no console */ } lsSet('gn-fbq', []); return; }
    flush.busy = true;
    fetch(LOG_URL, { method: 'POST', mode: 'no-cors', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(q[0]) })
      .then(function () { var r = ls('gn-fbq', []); r.shift(); lsSet('gn-fbq', r); flush.busy = false; if (r.length) setTimeout(flush, 600); })
      .catch(function () { flush.busy = false; });
  }
  addEventListener('online', function () { setTimeout(flush, 2000); });
  setTimeout(flush, 6000);

  /* ---------- what to suggest next ---------- */
  function suggest(players) {
    var s = st(), now = Date.now(), pool = [];
    CAT.forEach(function (g) {
      if (g.key === here.key) return;
      var sc = Math.random() * 2, why = '';
      var pl = s.played[g.key];
      if (!pl) { sc += 4; why = 'New for you'; }
      else { sc += Math.min(3, (now - pl.t) / DAY); if (now - pl.t < 30 * 60 * 1000) sc -= 5; }
      if (g.kind === here.kind) { sc += 2; why = 'Same vibe'; }
      if (players > 0) {
        if (players >= g.min && players <= g.max) { sc += 3; if (!why) why = 'Fits ' + players + ' players'; }
        else sc -= 4;
      }
      pool.push({ g: g, sc: sc, why: why || 'Try something different' });
    });
    pool.sort(function (a, b) { return b.sc - a.sc; });
    var out = [], kinds = {};
    pool.forEach(function (c) { if (out.length < 3 && (kinds[c.g.kind] || 0) < 2) { out.push(c); kinds[c.g.kind] = (kinds[c.g.kind] || 0) + 1; } });
    return out;
  }

  /* ---------- the card ---------- */
  var CSS = '.gne-wrap{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:16px;background:rgba(8,6,20,.66);font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;-webkit-text-size-adjust:100%}' +
    '.gne-wrap[hidden]{display:none}' +
    '.gne-card{box-sizing:border-box;width:min(440px,100%);max-height:calc(100vh - 32px);max-height:calc(100dvh - 32px);overflow:auto;background:#1E1B2E;color:#F4F2FA;border:1px solid rgba(255,255,255,.14);border-radius:22px;padding:20px;box-shadow:0 24px 60px rgba(0,0,0,.5);display:flex;flex-direction:column;gap:12px;animation:gneIn .22s ease-out;line-height:1.35;text-align:left}' +
    '.gne-card *{box-sizing:border-box}' +
    '.gne-from{margin:0;font-size:.74rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#FFC857}' +
    '.gne-card h2{margin:0;font-size:1.45rem;line-height:1.15;font-weight:800;color:#F4F2FA;letter-spacing:0}' +
    '.gne-sub{margin:0;color:#A9A4C2;font-size:.92rem}' +
    '.gne-stars{display:flex;gap:2px}' +
    '.gne-star{width:46px;height:46px;font-size:2rem;line-height:1;background:none;border:0;border-radius:12px;cursor:pointer;color:rgba(255,255,255,.22);padding:0;touch-action:manipulation;transition:transform .08s}' +
    '.gne-star.on{color:#F5B400}.gne-star:active{transform:scale(.9)}' +
    '.gne-card textarea{width:100%;border-radius:14px;border:1.5px solid rgba(255,255,255,.18);background:#14121F;color:#F4F2FA;padding:10px 12px;font:inherit;font-size:16px;resize:vertical;min-height:72px}' +
    '.gne-row{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;align-items:center}' +
    '.gne-btn{min-height:44px;padding:0 16px;border-radius:12px;border:1.5px solid rgba(255,255,255,.22);background:transparent;color:#F4F2FA;font:inherit;font-weight:700;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;touch-action:manipulation}' +
    '.gne-btn.main{background:#FFC857;border-color:#FFC857;color:#241B00}' +
    '.gne-btn:focus-visible,.gne-star:focus-visible,.gne-tile:focus-visible{outline:3px solid #7DD3FC;outline-offset:2px}' +
    '.gne-never{font-size:.82rem;color:#A9A4C2;display:flex;gap:6px;align-items:center;margin-right:auto}' +
    '.gne-thanks{margin:0;font-weight:800;color:#7BE0A4}' +
    '.gne-h3{margin:4px 0 0;font-size:.74rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#A9A4C2}' +
    '.gne-tiles{display:flex;flex-direction:column;gap:8px}' +
    '.gne-tile{display:flex;gap:12px;align-items:center;padding:10px 12px;min-height:56px;border-radius:14px;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.1);color:#F4F2FA;text-decoration:none}' +
    '.gne-tile:hover{background:rgba(255,255,255,.12)}' +
    '.gne-ico{font-size:1.7rem;width:36px;text-align:center;flex:none}' +
    '.gne-tile b{display:block;font-size:1rem}.gne-tile span.l{display:block;font-size:.82rem;color:#A9A4C2}' +
    '.gne-chip{margin-left:auto;flex:none;font-size:.7rem;font-weight:800;padding:3px 8px;border-radius:99px;background:rgba(255,200,87,.16);color:#FFC857;white-space:nowrap}' +
    '.gne-foot{display:flex;gap:8px;flex-wrap:wrap}' +
    '.gne-foot .gne-btn{flex:1;min-width:90px;padding:0 10px}' +
    '@keyframes gneIn{from{opacity:0;transform:translateY(10px) scale(.98)}to{opacity:1;transform:none}}' +
    '@media (prefers-reduced-motion:reduce){.gne-card{animation:none}.gne-star{transition:none}}';

  var wrap = null, opener = null, rating = 0, canRate = false, sent = false;

  function build(canR, players) {
    var tiles = suggest(players).map(function (c) {
      return '<a class="gne-tile" href="' + esc(c.g.path) + '"><span class="gne-ico" aria-hidden="true">' + c.g.icon + '</span><span><b>' + '<bdi data-notr>' + esc(c.g.name) + '</bdi>' + '</b><span class="l">' + esc(c.g.line) + '</span></span><span class="gne-chip">' + esc(c.why) + '</span></a>';
    }).join('');
    return '<div class="gne-card" role="document">' +
      '<p class="gne-from">🎉 That\'s a wrap</p>' +
      '<h2 id="gneTitle">' + (canR ? 'How was ' + esc(here.name) + '?' : 'Nice game! What next?') + '</h2>' +
      (canR ? '<div class="gne-stars" role="group" aria-label="Rate ' + esc(here.name) + '">' + [1, 2, 3, 4, 5].map(function (n) { return '<button type="button" class="gne-star" data-star="' + n + '" aria-label="' + n + ' out of 5" aria-pressed="false">★</button>'; }).join('') + '</div>' +
        '<div class="gne-more" hidden><textarea id="gneText" maxlength="500" rows="3" placeholder="Anything to add? (optional)" aria-label="Your comment"></textarea>' +
        '<p class="gne-sub">Sent privately to the creator. No names, nothing personal.</p>' +
        '<div class="gne-row"><button type="button" class="gne-btn main" data-act="send">Send rating</button></div></div>' +
        '<label class="gne-never"><input type="checkbox" id="gneNever"> Don\'t ask me to rate games</label>' : '') +
      '<p class="gne-thanks" hidden role="status">Your rating is on its way to the creator. 💜</p>' +
      '<h3 class="gne-h3">Play next</h3>' + (/^#[A-Za-z]{4}$/.test(location.hash) ? '<p class="gne-sub">Opening another game takes only you there. Your friends stay in this room.</p>' : '') + '<div class="gne-tiles">' + tiles + '</div>' +
      '<div class="gne-foot"><button type="button" class="gne-btn" data-act="share">Share</button><a class="gne-btn" href="/">All games</a><button type="button" class="gne-btn" data-act="close">Close</button></div>' +
      '</div>';
  }

  function show(force) {
    if (NIGHT && !force) return;
    if (wrap && !wrap.hidden) return;
    var s = st(), now = Date.now();
    if (!force && s.last && now - s.last < GAP) return;
    canRate = !s.never && !(s.rated[here.key] && now - s.rated[here.key] < 3 * DAY) && !(s.skip[here.key] && now - s.skip[here.key] < DAY);
    if (force) canRate = true;
    s.last = now; lsSet('gn-end', s);
    var v = cur(), players = v && v.players && v.players.length ? v.players.length : 0;
    if (!document.getElementById('gneCss')) { var el = document.createElement('style'); el.id = 'gneCss'; el.textContent = CSS; document.head.appendChild(el); }
    if (!wrap) {
      wrap = document.createElement('div'); wrap.className = 'gne-wrap';
      wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-labelledby', 'gneTitle');
      wrap.addEventListener('click', onClick);
      document.body.appendChild(wrap);
    }
    rating = 0; sent = false; opener = document.activeElement;
    wrap.innerHTML = build(canRate, players); wrap.hidden = false;
    var first = wrap.querySelector('.gne-star') || wrap.querySelector('.gne-tile');
    if (first) first.focus({ preventScroll: true });
  }

  function close(quiet) {
    if (!wrap || wrap.hidden) return;
    var s = st(), nv = wrap.querySelector('#gneNever');
    if (nv && nv.checked) s.never = 1;
    if (canRate && !sent && quiet !== true) s.skip[here.key] = Date.now();
    lsSet('gn-end', s);
    wrap.hidden = true; wrap.innerHTML = '';
    try { if (opener && opener.focus) opener.focus({ preventScroll: true }); } catch (e) { /* element gone */ }
  }

  function submit() {
    if (!rating || sent) return;
    var ta = wrap.querySelector('#gneText');
    sendRating(rating, ta ? ta.value.replace(/\s+/g, ' ').trim().slice(0, 500) : '');
    sent = true;
    var s = st(); s.rated[here.key] = Date.now(); lsSet('gn-end', s);
    ['.gne-stars', '.gne-more', '.gne-never'].forEach(function (q) { var e = wrap.querySelector(q); if (e) e.hidden = true; });
    wrap.querySelector('.gne-thanks').hidden = false;
    wrap.querySelector('#gneTitle').textContent = 'Thanks for rating ' + here.name + '!';
  }

  function share(btn) {
    var url = location.origin + '/', text = 'Come play ' + here.name + ' with me on Game Night!';
    if (navigator.share) { navigator.share({ title: 'Game Night', text: text, url: url }).catch(function () { /* cancelled */ }); return; }
    var done = function (ok) { btn.textContent = ok ? 'Link copied ✓' : url; };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text + ' ' + url).then(function () { done(true); }, function () { done(false); });
    else done(false);
  }

  function onClick(e) {
    if (e.target === wrap) { close(); return; }
    var star = e.target.closest('[data-star]');
    if (star && !sent) {
      rating = +star.getAttribute('data-star');
      wrap.querySelectorAll('[data-star]').forEach(function (b) { var on = +b.getAttribute('data-star') <= rating; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(+b.getAttribute('data-star') === rating)); });
      wrap.querySelector('.gne-more').hidden = false;
      return;
    }
    var a = e.target.closest('[data-act]'); if (!a) return;
    var act = a.getAttribute('data-act');
    if (act === 'send') submit(); else if (act === 'share') share(a); else if (act === 'close') close();
  }

  document.addEventListener('keydown', function (e) {
    if (!wrap || wrap.hidden) return;
    if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
    if (e.key === 'Tab') {
      var f = [].filter.call(wrap.querySelectorAll('button,a[href],textarea,input'), function (x) { return !x.disabled && x.offsetParent !== null; });
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  }, true);

  /* ---------- "last played here" for the hub's Continue and Played lately rows ----------
     One tiny localStorage write when the game opens, then at most one every 30 s while it renders. */
  var touchedAt = 0;
  function touch() {
    touchedAt = Date.now();
    var r = ls('gn-recent', {});
    if (typeof r !== 'object' || !r) r = {};
    r[here.key] = touchedAt;
    if (NIGHT) r.night = touchedAt;
    lsSet('gn-recent', r);
  }
  touch();

  /* ---------- watching the game ---------- */
  var prev = null, pend = 0;
  function markPlayed() { var s = st(), p = s.played[here.key] || { n: 0 }; s.played[here.key] = { n: p.n + 1, t: Date.now() }; lsSet('gn-end', s); }
  function over() {
    markPlayed();
    clearTimeout(pend);
    pend = setTimeout(function ready() {
      if (prev !== true) return;                       /* they already hit Play again */
      var m = document.getElementById('modal');
      if (m && !m.hidden) { pend = setTimeout(ready, 700); return; }   /* reading the final scores: wait until that is closed */
      show(false);
    }, DELAY);
  }
  /* each game calls GNE.seen(V) at the top of its render(). Only a game seen in progress and then
     finished counts, so reopening a saved finished game never triggers the card. */
  function seen(v) {
    try {
      lastV = v;
      if (Date.now() - touchedAt > 30000) touch();
      if (!v) { prev = null; clearTimeout(pend); return; }
      var o = isOver(v);
      if (o && prev === false) over();
      if (!o) { clearTimeout(pend); if (prev === true && wrap && !wrap.hidden) close(true); }   /* the next game started: never cover it */
      prev = o;
    } catch (e) { /* never break the game */ }
  }

  window.GNE = { seen: seen, show: show, over: over, game: here.key };
})();
