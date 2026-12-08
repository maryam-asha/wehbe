/*!
 * WBDC — tiny runtime that renders the WEHBE AUTO SERVICES design components
 * (templates with {{ holes }}, <sc-for>, <sc-if>, <dc-import> and a logic class
 * with renderVals()) using Preact. Works in any browser, including from file://.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else root.WBDC = factory(root.preact);
})(typeof self !== 'undefined' ? self : this, function (preact) {
  'use strict';
  var h = preact.h, Fragment = preact.Fragment, PComponent = preact.Component, render = preact.render;

  var VOID = { area: 1, base: 1, br: 1, col: 1, embed: 1, hr: 1, img: 1, input: 1, link: 1, meta: 1, source: 1, track: 1, wbr: 1 };
  var RAW = { script: 1, style: 1 };
  var BOOL = { disabled: 1, checked: 1, selected: 1, hidden: 1, required: 1, readonly: 1, readOnly: 1, multiple: 1, autofocus: 1, open: 1, novalidate: 1 };
  var ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', mdash: '—', ndash: '–', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', copy: '©', reg: '®', trade: '™', times: '×', larr: '←', rarr: '→', uarr: '↑', darr: '↓', bull: '•', deg: '°', euro: '€', laquo: '«', raquo: '»', eacute: 'é', egrave: 'è', agrave: 'à', ccedil: 'ç', ocirc: 'ô', ecirc: 'ê', icirc: 'î', ucirc: 'û', iuml: 'ï', shy: '­' };

  function decode(s) {
    if (s.indexOf('&') < 0) return s;
    return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+[0-9]*);/gi, function (m, e) {
      if (e.charAt(0) === '#') {
        var n = (e.charAt(1) === 'x' || e.charAt(1) === 'X') ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return isFinite(n) ? String.fromCodePoint(n) : m;
      }
      var v = ENT[e]; if (v === undefined) v = ENT[e.toLowerCase()];
      return v === undefined ? m : v;
    });
  }

  /* ---------- template parser (well-formed .dc.html markup) ---------- */
  var START = /<([A-Za-z][\w:-]*)((?:\s+[^\s"'>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>/y;
  var ATTR = /([^\s"'>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

  function parse(src) {
    var rootNode = { children: [] }, stack = [rootNode], i = 0, n = src.length, lower = null;
    function top() { return stack[stack.length - 1]; }
    function text(t) {
      if (!t) return;
      var c = top().children, last = c[c.length - 1];
      if (last && last.text !== undefined && !last.raw) last.text += t; else c.push({ text: t });
    }
    while (i < n) {
      if (src.charCodeAt(i) === 60 /* < */) {
        if (src.startsWith('<!--', i)) { var e = src.indexOf('-->', i + 4); i = e < 0 ? n : e + 3; continue; }
        if (src.charAt(i + 1) === '/') {
          var g = src.indexOf('>', i), name = src.slice(i + 2, g).trim().toLowerCase();
          for (var k = stack.length - 1; k > 0; k--) { if (stack[k].lname === name) { stack.length = k; break; } }
          i = g + 1; continue;
        }
        if (/[A-Za-z]/.test(src.charAt(i + 1))) {
          START.lastIndex = i;
          var m = START.exec(src);
          if (m) {
            var tag = m[1], lname = tag.toLowerCase(), attrs = [], a;
            ATTR.lastIndex = 0;
            while ((a = ATTR.exec(m[2]))) attrs.push([a[1], a[2] !== undefined ? a[2] : a[3] !== undefined ? a[3] : a[4] !== undefined ? a[4] : '']);
            var node = { tag: tag, lname: lname, attrs: attrs, children: [] };
            top().children.push(node);
            i += m[0].length;
            if (RAW[lname]) {
              if (!lower) lower = src.toLowerCase();
              var close = lower.indexOf('</' + lname, i); if (close < 0) close = n;
              node.children.push({ text: src.slice(i, close), raw: true });
              var gt = src.indexOf('>', close); i = gt < 0 ? n : gt + 1; continue;
            }
            if (!VOID[lname] && !m[3]) stack.push(node);
            continue;
          }
        }
        text('<'); i++; continue;
      }
      var j = src.indexOf('<', i); if (j < 0) j = n;
      text(src.slice(i, j)); i = j;
    }
    return rootNode.children;
  }

  /* ---------- holes ---------- */
  var HOLE = /\{\{\s*([\s\S]+?)\s*\}\}/g;
  var WHOLE = /^\s*\{\{\s*([\s\S]+?)\s*\}\}\s*$/;
  function lookup(expr, scope) {
    expr = expr.trim();
    if (expr === 'true') return true;
    if (expr === 'false') return false;
    if (expr === 'null') return null;
    if (expr === 'undefined') return undefined;
    if (/^-?\d+(\.\d+)?$/.test(expr)) return Number(expr);
    if (/^(['"]).*\1$/.test(expr)) return expr.slice(1, -1);
    var parts = expr.split('.'), v = scope[parts[0]];
    for (var k = 1; k < parts.length && v != null; k++) v = v[parts[k]];
    return v;
  }
  function interp(str, scope) {
    return decode(str).replace(HOLE, function (m, e) { var v = lookup(e, scope); return v == null ? '' : String(v); });
  }
  function attrVal(raw, scope) {
    var first = raw.indexOf('{{');
    var m = (first >= 0 && first === raw.lastIndexOf('{{')) ? WHOLE.exec(raw) : null;
    if (m) return lookup(m[1], scope);
    return raw.indexOf('{{') >= 0 ? interp(raw, scope) : decode(raw);
  }
  function attr(node, name) { for (var k = 0; k < node.attrs.length; k++) if (node.attrs[k][0] === name) return node.attrs[k][1]; return undefined; }
  function camel(s) { return s.replace(/-([a-z])/g, function (m, c) { return c.toUpperCase(); }); }

  /* ---------- country: one site-wide choice, made in the header ----------
   * The visitor picks a country once (header, top of every page). The choice is
   * kept in localStorage and can be forced with ?country=lb|ci in the URL.
   * Every component reads it with this.country(); every template can use
   * {{ $lb }}, {{ $ci }}, {{ $country }} and {{ $c.name }} / {{ $c.dial }} / ... */
  var COUNTRIES = {
    lb: { key: 'lb', code: 'LB', name: 'Lebanon', fr: 'Liban', ar: 'لبنان', dial: '+961', wa: 'https://wa.me/961' },
    ci: { key: 'ci', code: 'CI', name: 'Côte d’Ivoire', fr: 'Côte d’Ivoire', ar: 'ساحل العاج', dial: '+225', wa: 'https://wa.me/225' }
  };
  var COUNTRY_KEY = 'wehbe.country', DEFAULT_COUNTRY = 'lb', REMOUNTS = [];
  function store(c) { try { localStorage.setItem(COUNTRY_KEY, c); } catch (e) { /* storage blocked: choice lasts for this page only */ } }
  function readCountry() {
    var c = null;
    try { var q = /[?&]country=(lb|ci)(?:&|$)/i.exec(location.search || ''); if (q) { c = q[1].toLowerCase(); store(c); } } catch (e) { /* no location */ }
    if (!c) { try { c = localStorage.getItem(COUNTRY_KEY); } catch (e) { c = null; } }
    return COUNTRIES[c] ? c : DEFAULT_COUNTRY;
  }
  var country = readCountry();
  function markRoot() { if (typeof document !== 'undefined') document.documentElement.setAttribute('data-country', country); }
  markRoot();
  function setCountry(c) {
    if (!COUNTRIES[c] || c === country) return;
    country = c; store(c); markRoot();
    var y = typeof scrollY === 'number' ? scrollY : 0;
    for (var r = 0; r < REMOUNTS.length; r++) REMOUNTS[r]();
    if (typeof scrollTo === 'function') scrollTo(0, y);
  }
  if (typeof addEventListener === 'function') addEventListener('storage', function (e) { if (e.key === COUNTRY_KEY) setCountry(e.newValue); });

  /* ---------- components ---------- */
  var DEFS = {}, COMPS = {}, OPTS = { swap: {} };

  function DCLogic(props, ctx) { PComponent.call(this, props, ctx); if (!this.state) this.state = {}; }
  DCLogic.prototype = Object.create(PComponent.prototype);
  DCLogic.prototype.constructor = DCLogic;
  DCLogic.prototype.country = function () { return country; };
  DCLogic.prototype.countryInfo = function () { return COUNTRIES[country]; };
  DCLogic.prototype.setCountry = function (c) { setCountry(c); };
  DCLogic.prototype.render = function () {
    var vals = {};
    try { vals = (this.renderVals ? this.renderVals() : {}) || {}; }
    catch (err) { if (typeof console !== 'undefined') console.error('[WBDC] renderVals failed in ' + this.constructor.__dcName, err); }
    var scope = { $country: country, $lb: country === 'lb', $ci: country === 'ci', $c: COUNTRIES[country] };
    for (var vk in vals) scope[vk] = vals[vk];
    var out = build(this.constructor.__dcTree, scope, []);
    return out.length === 1 ? out[0] : h(Fragment, null, out);
  };

  function getComp(name) {
    if (OPTS.swap[name]) name = OPTS.swap[name];
    if (COMPS[name]) return COMPS[name];
    var def = DEFS[name];
    if (!def) { var Missing = function () { return null; }; COMPS[name] = Missing; return Missing; }
    var User = null;
    try { User = new Function('DCLogic', def.script + '\n;return typeof Component !== "undefined" ? Component : null;')(DCLogic); }
    catch (err) { if (typeof console !== 'undefined') console.error('[WBDC] script failed in ' + name, err); }
    if (!User) { User = function (p, c) { DCLogic.call(this, p, c); }; User.prototype = Object.create(DCLogic.prototype); User.prototype.constructor = User; }
    var C = class extends User {};
    C.__dcName = name; C.__dcTree = parse(def.template); C.displayName = name;
    COMPS[name] = C; return C;
  }

  function build(nodes, scope, out) {
    for (var q = 0; q < nodes.length; q++) {
      var nd = nodes[q];
      if (nd.text !== undefined) {
        var t = nd.raw ? nd.text : (nd.text.indexOf('{{') >= 0 ? interp(nd.text, scope) : decode(nd.text));
        if (t) { if (typeof out[out.length - 1] === 'string') out[out.length - 1] += t; else out.push(t); }
        continue;
      }
      var ln = nd.lname;
      if (ln === 'helmet') continue;
      if (ln === 'sc-for') {
        var list = attrVal(attr(nd, 'list') || '', scope), as = attr(nd, 'as') || 'item';
        if (list && typeof list.length === 'number') {
          for (var x = 0; x < list.length; x++) { var s = Object.create(scope); s[as] = list[x]; s.$index = x; build(nd.children, s, out); }
        }
        continue;
      }
      if (ln === 'sc-if') { if (attrVal(attr(nd, 'value') || '', scope)) build(nd.children, scope, out); continue; }
      if (ln === 'dc-import') {
        var cname = '', cprops = {};
        for (var y = 0; y < nd.attrs.length; y++) {
          var ak = nd.attrs[y][0];
          if (ak === 'name') cname = nd.attrs[y][1];
          else if (ak.indexOf('hint-') !== 0) cprops[camel(ak)] = attrVal(nd.attrs[y][1], scope);
        }
        out.push(h(getComp(cname), cprops));
        continue;
      }
      var props = {}, isText = (ln === 'textarea') || (ln === 'input' && !/^(checkbox|radio|file|submit|button|reset)$/i.test(attr(nd, 'type') || ''));
      for (var z = 0; z < nd.attrs.length; z++) {
        var k = nd.attrs[z][0];
        if (k.indexOf('hint-') === 0) continue;
        var v = attrVal(nd.attrs[z][1], scope);
        if (/^on[A-Z]/.test(k)) {
          if (typeof v !== 'function') continue;
          props[(k === 'onChange' && isText) ? 'onInput' : k] = v; continue;
        }
        if (BOOL[k]) { if (v === false || v == null || v === 'false') continue; if (v === '' || v === k) v = true; }
        if (v === undefined) continue;
        props[k] = v;
      }
      var kids = build(nd.children, scope, []);
      if (ln === 'textarea' && props.value === undefined && kids.length) { props.value = kids.join(''); kids = []; }
      out.push(h(nd.tag, props, kids));
    }
    return out;
  }

  /* ---------- public API ---------- */
  function register(name, def) { DEFS[name] = def; delete COMPS[name]; }
  function element(name) { return h(getComp(name), {}); }
  function mount(el, opts) {
    var query = opts.query || '(max-width: 760px)';
    var mq = (typeof matchMedia === 'function') ? matchMedia(query) : null;
    function go() {
      var phone = !!(mq && mq.matches);
      OPTS.swap = phone ? (opts.phoneSwap || {}) : {};
      for (var key in COMPS) delete COMPS[key];
      var name = phone && opts.phone ? opts.phone : opts.page;
      render(null, el);
      el.textContent = '';
      render(element(name), el);
      el.setAttribute('data-variant', phone ? 'phone' : 'desktop');
    }
    go();
    REMOUNTS.push(go);
    // the page <head> hides the prerendered markup when it was built for another country
    if (typeof document !== 'undefined') document.documentElement.removeAttribute('data-wb-wait');
    if (mq) {
      var onChange = function () { go(); };
      if (mq.addEventListener) mq.addEventListener('change', onChange); else if (mq.addListener) mq.addListener(onChange);
    }
  }
  return { register: register, mount: mount, element: element, parse: parse,
    country: function () { return country; }, setCountry: setCountry, countries: COUNTRIES,
    setSwap: function (m) { OPTS.swap = m || {}; for (var key in COMPS) delete COMPS[key]; } };
});
