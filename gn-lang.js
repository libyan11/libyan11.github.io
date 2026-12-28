/* Game Night languages. Served at /gn-lang.js and loaded in <head> by the hub and every game.
   The language is picked on the main page (localStorage 'gn-lang'); English is the default and costs nothing extra.
   Any other language loads /lang/<code>.js, which calls GNL.add({ "English text": "translation" }).
   Texts are matched as they appear on screen, so the games keep drawing in English:
   - "Copy link" matches exactly;  - "Question {0} of {1}" matches with anything in the gaps.
   A text without a translation stays English. Put data-notr on anything that must never be translated. */
(function () {
  if (window.GNL) return;
  var LANGS = { en: 'English', ar: 'العربية', es: 'Español', fr: 'Français', pt: 'Português', de: 'Deutsch', tr: 'Türkçe' };
  var lang = 'en', exact = Object.create(null), pats = [], cache = new Map(), wrote = new WeakMap(), ready = false;
  try { var v = JSON.parse(localStorage.getItem('gn-lang') || '"en"'); if (Object.prototype.hasOwnProperty.call(LANGS, v)) lang = v; } catch (e) { /* stay English */ }
  /* Words that belong to the game itself (secret words, answers, bomb words, names, chat) are played as written: a card that
     says "Doctor" is never turned into another language. OWN always holds such words. The games also mark theirs with
     dir="auto"; there a short text is left alone and a whole sentence is still translated. */
  var OWN = '[data-pick],[data-own],[data-guess],[data-choose],.cat,.secret,.wscreen,.wbtn,.words div,.mcode,.wofl li,.wofl b,.question:not([dir])';
  function own(el, s) {
    if (el.matches(OWN)) return true;
    if (!el.matches('[dir=auto]:not(li):not(p)')) return false;
    s = s.trim();
    return s !== 'You' && !/\(you\)$|[.…!?:]$/.test(s) && s.split(/\s+/).length < 3;
  }
  var SKIP = 'h1,script,style,textarea,svg,[data-notr],[contenteditable]', ATTRS = ['placeholder', 'aria-label', 'title'];

  /* What a gap may hold. Before a counted word only a number fits ("5 rounds", never "Clue rounds"); in a short text only
     something name-sized, so "{0} wins." can't swallow a whole sentence and leave it half translated. */
  var COUNTED = /^ (players?|games|rounds?|seconds|points|computer players|seconds each)\b/;
  function gap(k, p, lit) {
    if (p === '{0}' && ['Game {0}', 'Round {0}', 'Question {0}'].some(function (x) { return k.indexOf(x) === 0; })) return '(\\d+)';
    if (COUNTED.test(k.slice(k.indexOf(p) + p.length))) return '([\\d.,+–-]+)';
    if (/["“]$/.test(k.slice(0, k.indexOf(p)))) return '([^"“”]*?)';
    return lit < 20 ? '((?:(?![.!?] |\\b(?:the|a|an|and|or|on|of|to|this|with|again|instead|it|is|nobody|in)\\b).){0,24}?)' : '(.*?)';
  }
  /* Words in quotes were typed or picked by someone and stay as written, except a card claim like "three Kings". */
  var CLAIM = /^(?:an?|two|three|four|five|six|seven|eight) (?:\d+|Ace|Jack|Queen|King)s?$/;
  function add(d) {
    Object.keys(d).forEach(function (k) {
      if (!/\{\d\}/.test(k)) { exact[k] = d[k]; return; }
      var order = [], lit = k.replace(/\{\d\}/g, '').length;
      var re = k.split(/(\{\d\})/).map(function (p) {
        var m = /^\{(\d)\}$/.exec(p);
        if (m) { order.push(+m[1]); return gap(k, p, lit); }
        return p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      }).join('');
      pats.push({ src: k, re: new RegExp('^' + re + '$'), order: order, to: d[k], lit: lit });
    });
    pats.sort(function (a, b) { return b.lit - a.lit; });   /* the most specific sentence wins */
    cache.clear();
  }
  function t(s) {
    if (lang === 'en') return s;
    var key = s.replace(/\s+/g, ' ').trim();
    if (!/[A-Za-z]/.test(key)) return s;
    var out = cache.get(key);
    if (out === undefined) {
      out = exact[key];
      for (var i = 0; out === undefined && i < pats.length; i++) {
        var m = pats[i].re.exec(key);
        if (!m) continue;
        var got = {};
        pats[i].order.forEach(function (n, j) { var w = m[j + 1], q = pats[i].src.charAt(pats[i].src.indexOf('{' + n + '}') - 1); got[n] = (q !== '"' && q !== '“') || (exact[w] && CLAIM.test(w)) ? (exact[w] || (/ /.test(w) ? t(w) : w)) : w; });
        out = pats[i].to.replace(/\{(\d)\}/g, function (x, n) { return got[n] === undefined ? '' : got[n]; });
      }
      if (out === undefined) out = joined(key);
      if (cache.size > 3000) cache.clear();
      cache.set(key, out);
    }
    return out === null ? s : s.replace(/^(\s*)[\s\S]*?(\s*)$/, function (x, a, b) { return a + out + b; });
  }
  /* Two known texts in one line ("Your turn. Pick a word." or "Room ABCD · Round 2") are translated piece by piece, but
     only when every sentence is known, so a line never comes out half in English. One word between dots may be a name. */
  function joined(key) {
    var hit = false, dots = /(^| )· /.test(key), sep = dots ? ' · ' : ' ', lead = dots && /^· /.test(key) ? '· ' : '';
    var list = (lead ? key.slice(2) : dots ? key : key.replace(/([.!?…]) (?=[A-Z])/g, '$1\n')).split(dots ? ' · ' : '\n');
    if (list.length < 2 && !lead) return null;
    for (var i = 0; i < list.length; i++) {
      var r = t(list[i]);
      if (r !== list[i]) { hit = true; list[i] = r; }
      else if (/[A-Za-z]{2}/.test(r) && (!dots || / /.test(r))) return null;
    }
    return hit ? lead + list.join(sep) : null;
  }
  function text(n) {
    var s = n.nodeValue;
    if (wrote.get(n) === s || !n.parentElement || n.parentElement.closest(SKIP) || own(n.parentElement, s)) return;
    var r = t(s);
    if (r !== s) { wrote.set(n, r); n.nodeValue = r; }
  }
  function attrs(el) {
    if (el.closest('[data-notr]')) return;
    ATTRS.forEach(function (a) { var s = el.getAttribute(a); if (s) { var r = t(s); if (r !== s) el.setAttribute(a, r); } });
  }
  function walk(root) {
    if (root.nodeType === 3) return text(root);
    if (root.nodeType !== 1) return;
    attrs(root);
    root.querySelectorAll('[placeholder],[aria-label],[title]').forEach(attrs);
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), n, all = [];
    while ((n = w.nextNode())) all.push(n);
    all.forEach(text);
  }
  function start() {
    if (ready || !document.body) return;
    ready = true;
    walk(document.body);
    new MutationObserver(function (list) {
      list.forEach(function (m) {
        if (m.type === 'characterData') text(m.target);
        else if (m.type === 'attributes') attrs(m.target);
        else m.addedNodes.forEach(walk);
      });
    }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  window.GNL = {
    lang: lang, langs: LANGS, t: t, add: add,
    set: function (l) { if (!LANGS[l]) return; try { localStorage.setItem('gn-lang', JSON.stringify(l)); } catch (e) { /* private mode */ } location.reload(); }
  };
  if (lang === 'en') return;
  document.documentElement.lang = lang;
  if (lang === 'ar') {
    document.documentElement.dir = 'rtl';
    /* Boards, hands and dice must not be mirrored: the play screen (#app) keeps its left-to-right layout and only the
       sentences on it read right to left. Defuse was built with its own right-to-left screen, so it is left alone. */
    if (!/^\/defuse\//.test(location.pathname)) {
      var css = document.createElement('style');
      css.textContent = 'html[dir=rtl] #app{direction:ltr}html[dir=rtl] #app :is(p,li,span,div,button,h2,h3,small,b,label){unicode-bidi:plaintext}';
      document.head.appendChild(css);
    }
  }
  var s = document.createElement('script');
  s.src = '/lang/' + lang + '.js';
  s.onload = function () { if (document.body && document.readyState !== 'loading') start(); else document.addEventListener('DOMContentLoaded', start); };
  document.head.appendChild(s);
})();
