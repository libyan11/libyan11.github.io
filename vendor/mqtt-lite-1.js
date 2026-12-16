/* mqtt-lite 1: a small MQTT 3.1.1 client over WebSocket for the Game Night games (replaces the 95 KB mqtt.js).
   It does only what the games, Game Night and the hub use, with the same calls as mqtt.js:
     var c = mqtt.connect(url, { clientId, username, password, keepalive, connectTimeout, reconnectPeriod });
     c.on('connect' | 'message' | 'close' | 'error' | 'offline' | 'reconnect' | 'end', fn);
     c.subscribe(topic or [topics]);  c.publish(topic, text, { retain });  c.connected;  c.end(true);
   QoS 0 only. Messages arrive as text: on('message', function (topic, text) { ... text.toString() ... }).
   After a dropped link it reconnects every reconnectPeriod ms and fires 'connect' again: subscribe inside on('connect').
   Served from /vendor/ and kept forever by the games' offline helpers, so a change needs a new file name (mqtt-lite-2.js). */
(function (root) {
  'use strict';
  var enc = new TextEncoder(), dec = new TextDecoder();

  function str(s) { var b = enc.encode(String(s)), o = new Uint8Array(b.length + 2); o[0] = b.length >> 8; o[1] = b.length & 255; o.set(b, 2); return o; }
  function join(parts) {
    var n = 0, i, p = 0, o;
    for (i = 0; i < parts.length; i++) n += parts[i].length;
    o = new Uint8Array(n);
    for (i = 0; i < parts.length; i++) { o.set(parts[i], p); p += parts[i].length; }
    return o;
  }
  /* fixed header: packet type and flags, then the remaining length in 1-4 bytes */
  function packet(first, body) {
    var head = [first], len = body.length, d;
    do { d = len % 128; len = Math.floor(len / 128); head.push(len > 0 ? d | 128 : d); } while (len > 0);
    return join([new Uint8Array(head), body]);
  }

  function Client(url, o) {
    this.url = url; this.o = o || {}; this.h = {};
    this.connected = false; this.ended = false;
    this.ws = null; this.buf = null; this.pid = 0; this.pend = null; this.waitPing = false;
    this.open();
  }
  var C = Client.prototype;

  C.on = function (ev, fn) { (this.h[ev] = this.h[ev] || []).push(fn); return this; };
  C.emit = function (ev, a, b) {
    var l = (this.h[ev] || []).slice();
    for (var i = 0; i < l.length; i++) { try { l[i].call(this, a, b); } catch (e) { setTimeout(function () { throw e; }); } }
  };
  C.send = function (bytes) {
    try { if (this.ws && this.ws.readyState === 1) { this.ws.send(bytes); return true; } } catch (e) { /* the link just dropped */ }
    return false;
  };

  C.open = function () {
    var self = this, o = this.o, ws;
    clearTimeout(this.rt);
    if (this.ended) return;
    try { ws = new WebSocket(this.url, 'mqtt'); } catch (e) { this.emit('error', e); this.later(); return; }
    ws.binaryType = 'arraybuffer';
    this.ws = ws; this.buf = null;
    this.ct = setTimeout(function () { if (self.ws === ws && !self.connected) self.drop(); }, o.connectTimeout || 30000);
    ws.onopen = function () {
      var ka = o.keepalive == null ? 60 : o.keepalive, flags = 2;   /* 2 = clean session */
      var parts = [str('MQTT'), new Uint8Array([4, 0, ka >> 8, ka & 255]), str(o.clientId || 'lite-' + Math.random().toString(36).slice(2, 10))];
      if (o.username != null) { flags |= 128; parts.push(str(o.username)); }
      if (o.password != null) { flags |= 64; parts.push(str(o.password)); }
      parts[1][1] = flags;
      self.send(packet(0x10, join(parts)));
    };
    ws.onmessage = function (e) { if (self.ws === ws) self.data(new Uint8Array(e.data)); };
    ws.onerror = function () { if (self.ws === ws) self.emit('error', new Error('mqtt connection error')); };
    ws.onclose = function () { if (self.ws === ws) self.closed(); };
  };

  /* the socket can split a packet over several messages or carry several packets in one */
  C.data = function (chunk) {
    var b = this.buf ? join([this.buf, chunk]) : chunk, p = 0;
    this.waitPing = false;
    while (b.length - p >= 2) {
      var len = 0, mul = 1, i = p + 1, d, k, whole = false;
      for (k = 0; k < 4 && i < b.length; k++) { d = b[i++]; len += (d & 127) * mul; mul *= 128; if (!(d & 128)) { whole = true; break; } }
      if (!whole) { if (k >= 4) { this.drop(); return; } break; }
      if (b.length - i < len) break;
      this.packet(b[p], b.subarray(i, i + len));
      if (this.ws === null) return;
      p = i + len;
    }
    this.buf = p < b.length ? b.slice(p) : null;
  };

  C.packet = function (first, body) {
    var type = first >> 4;
    if (type === 2) {                                   /* CONNACK */
      clearTimeout(this.ct);
      if (body[1] !== 0) { this.emit('error', new Error('mqtt connection refused (' + body[1] + ')')); this.drop(); return; }
      this.connected = true; this.beat();
      if (this.pend) { var q = this.pend; this.pend = null; this.subscribe(q); }
      this.emit('connect', { cmd: 'connack' });
    } else if (type === 3) {                            /* PUBLISH */
      var qos = (first >> 1) & 3, tl = (body[0] << 8) | body[1], at = 2 + tl;
      var topic = dec.decode(body.subarray(2, at));
      if (qos > 0) { if (qos === 1) this.send(new Uint8Array([0x40, 2, body[at], body[at + 1]])); at += 2; }
      this.emit('message', topic, dec.decode(body.subarray(at)));
    }
    /* SUBACK, PINGRESP and the rest need nothing: any data from the server already counts as alive */
  };

  /* keepalive: ping every keepalive seconds; no reply by the next ping means the link is dead */
  C.beat = function () {
    var self = this, ka = (this.o.keepalive == null ? 60 : this.o.keepalive) * 1000;
    clearInterval(this.kt); this.waitPing = false;
    if (!ka) return;
    this.kt = setInterval(function () {
      if (!self.connected) return;
      if (self.waitPing) { self.drop(); return; }
      self.waitPing = true; self.send(new Uint8Array([0xC0, 0]));
    }, ka);
  };

  C.drop = function () {
    var ws = this.ws;
    if (ws) { ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null; try { ws.close(); } catch (e) { /* already closed */ } }
    this.closed();
  };
  C.closed = function () {
    var was = this.connected;
    this.ws = null; this.buf = null; this.connected = false;
    clearTimeout(this.ct); clearInterval(this.kt);
    this.emit('close');
    if (was) this.emit('offline');
    this.later();
  };
  C.later = function () {
    var self = this, rp = this.o.reconnectPeriod == null ? 1000 : this.o.reconnectPeriod;
    clearTimeout(this.rt);
    if (this.ended || !rp) return;
    this.rt = setTimeout(function () { if (!self.ended) { self.emit('reconnect'); self.open(); } }, rp);
  };

  C.subscribe = function (topics) {
    var list = [].concat(topics), id, parts, i;
    if (!this.connected) { this.pend = (this.pend || []).concat(list); return this; }
    this.pid = this.pid % 65535 + 1; id = this.pid;
    parts = [new Uint8Array([id >> 8, id & 255])];
    for (i = 0; i < list.length; i++) parts.push(str(list[i]), new Uint8Array([0]));
    this.send(packet(0x82, join(parts)));
    return this;
  };
  C.publish = function (topic, msg, opts) {
    var body = msg instanceof Uint8Array ? msg : enc.encode(msg == null ? '' : String(msg));
    this.send(packet(0x30 | (opts && typeof opts === 'object' && opts.retain ? 1 : 0), join([str(topic), body])));
    return this;
  };
  C.end = function (force, opts, cb) {
    var ws = this.ws;
    this.ended = true; clearTimeout(this.rt); clearTimeout(this.ct); clearInterval(this.kt);
    if (this.connected) this.send(new Uint8Array([0xE0, 0]));   /* DISCONNECT: a clean goodbye */
    this.ws = null; this.buf = null; this.connected = false;
    if (ws) { ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null; try { ws.close(); } catch (e) { /* already closed */ } }
    this.emit('close'); this.emit('end');
    cb = typeof cb === 'function' ? cb : typeof opts === 'function' ? opts : typeof force === 'function' ? force : null;
    if (cb) cb();
    return this;
  };

  root.mqtt = { connect: function (url, o) { return new Client(url, o); }, lite: 1 };
})(typeof window !== 'undefined' ? window : self);
