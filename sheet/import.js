// makes one of our characters out of what D&D Beyond says about theirs. it reads no page and no store, has no clock and builds no markup
// old syntax on purpose, like work.js: Windows' script host runs it in the tests. WIRING-ddb.md says what goes in and comes out
// everything in here is a stranger's data. any field can be missing or wrong, and one bad row costs one line
var fromDdb = (function () {
  var AB = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
  var ABS = {strength: 'str', dexterity: 'dex', constitution: 'con', intelligence: 'int', wisdom: 'wis', charisma: 'cha'};
  // D&D Beyond's numbers for a skill start at 2
  var SKILLS = ['Athletics', 'Acrobatics', 'Sleight of Hand', 'Stealth', 'Arcana', 'History', 'Investigation', 'Nature', 'Religion',
    'Animal Handling', 'Insight', 'Medicine', 'Perception', 'Survival', 'Deception', 'Intimidation', 'Performance', 'Persuasion'];
  // what a row comes from
  var FEATURE = '12168134', TRAIT = '1960452172', BACK = '1669830167', FEAT = '1088085227', OPTION = '258900837', ORIGIN = '306912077', MAGIC = '112130694';
  var TOOL = '2103445194', WEAPON = '1782728300', INBAG = '1439493548';
  var WAYS = {standard: '15,14,13,12,10,8', specialist: '17,15,13,10,10,7', rounded: '14,13,13,13,12,9', auroraverse: '16,14,12,12,10,8'};
  var COST = {8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9};
  var ARMOR = {'light-armor': 'light', 'medium-armor': 'medium', 'heavy-armor': 'heavy', shields: 'shield', 'simple-weapons': 'simple', 'martial-weapons': 'martial'};
  var DAMAGE = 'acid bludgeoning cold fire force lightning necrotic piercing poison psychic radiant slashing thunder'.split(' ');
  // where a number or a feat somebody added by hand can be from
  var FROM = ['start', 'prestige:4', 'prestige:8', 'tome', 'species', 'background', 'training', 'dm'];
  var BIG = 5000000;
  var ix = null; // the names, sorted

  function has(o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }
  function isList(v) { return Object.prototype.toString.call(v) === '[object Array]'; }
  function isObj(v) { return !!v && typeof v === 'object' && !isList(v); }
  function obj(v) { return isObj(v) ? v : {}; }
  function isNum(v) { return typeof v === 'number' && v === v && v - v === 0; }
  function whole(v, lo, hi) { return isNum(v) && v % 1 === 0 && v >= lo && v <= hi; }
  function id(v) { return typeof v === 'string' ? v.slice(0, 80) : isNum(v) ? String(v) : ''; }
  function isIn(a, x) {
    for (var i = 0; i < a.length; i++) if (a[i] === x) return true;
    return false;
  }
  function add(a, x) { if (!isIn(a, x)) a.push(x); }
  function keys(o) {
    var out = [], k;
    for (k in o) if (has(o, k)) out.push(k);
    return out;
  }
  function copy(v) {
    var out, k;
    if (!v || typeof v !== 'object') return v;
    out = isList(v) ? [] : {};
    if (isList(v)) for (k = 0; k < v.length; k++) out.push(copy(v[k]));
    else for (k in v) if (has(v, k)) out[k] = copy(v[k]);
    return out;
  }
  // a name somebody typed: one line, 100 characters and no half emoji at the end, without the signs that turn the writing around
  function name(v) { return typeof v === 'string' ? v.slice(0, 400).replace(/[\u202a-\u202e\u2066-\u2069]/g, '').replace(/[\s\x00-\x1f\x7f]+/g, ' ').replace(/^ | $/g, '').slice(0, 100).replace(/[\ud800-\udbff]$/, '') : ''; }
  // clean() in mknames.py does the same
  function clean(s) {
    s = name(s).toLowerCase().replace(/['\u2018\u2019]/g, '').replace(/\((legacy|2014|2024)\) ?$/, '');
    return s.replace(/[^a-z0-9]+/g, ' ').replace(/^ | $/g, '');
  }
  function short(s) { return name(s).replace(/ ?\([^()]*\)$/, ''); }
  function less(s) {
    return clean(s).replace(/^(path of the|path of|college of|circle of the|circle of|order of the|order of|way of the|way of|oath of the|oath of|school of|the) /, '').replace(/ domain$/, '');
  }
  function title(s) {
    return s.replace(/-/g, ' ').replace(/(^| )[a-z]/g, function (c) { return c.toUpperCase(); });
  }
  function low(v) { return name(v).toLowerCase(); }
  // a number of theirs, also when it came as text. null: there's none. NaN: there's something else
  function number(v) { return v === null || v === undefined || v === '' ? null : isNum(v) ? v : typeof v === 'string' && /^-?\d{1,9}$/.test(v) ? +v : NaN; }

  function index(data, names) {
    var i, r, k, x;
    if (ix && ix.names === names && ix.list === data.list) return;
    x = {names: names, list: data.list, key: {}, kids: {}, tool: {}, skill: {}, lang: {}};
    for (i = 0; i < data.list.length; i++) {
      r = data.list[i];
      x.key[r.key] = r;
      if (!r.of) continue;
      if (!has(x.kids, r.of)) x.kids[r.of] = [];
      x.kids[r.of].push(r);
    }
    k = ['items', 'spells', 'feats', 'backgrounds'];
    for (i = 0; i < k.length; i++) x[k[i]] = {num: {}, name: {}, rows: names[k[i]]};
    function put(o, word, row) {
      word = clean(word);
      if (!has(o, word)) o[word] = [];
      add(o[word], row);
    }
    for (k in x) {
      if (!isIn(['items', 'spells', 'feats', 'backgrounds'], k)) continue;
      for (i = 0; i < names[k].length; i++) {
        r = names[k][i];
        if (r[0]) {
          if (!has(x[k].num, r[0])) x[k].num[r[0]] = [];
          x[k].num[r[0]].push(r);
        }
        put(x[k].name, k === 'items' ? r[1] : r[2], r);
      }
    }
    // another name only where nothing has it as its own
    for (i = 0; i < names.spells.length; i++) {
      r = names.spells[i];
      for (k = 0; r[3] && k < r[3].length; k++) if (!has(x.spells.name, clean(r[3][k])) || x.spells.name[clean(r[3][k])].aka) {
        put(x.spells.name, r[3][k], r);
        x.spells.name[clean(r[3][k])].aka = true;
      }
    }
    x.gear = {name: {}};
    for (i = 0; i < names.gear.length; i++) {
      r = names.gear[i];
      put(x.gear.name, r[1], r);
      for (k = 0; r[3] && k < r[3].length; k++) put(x.gear.name, r[3][k], r);
      if (r[2]) x.tool[clean(r[1])] = r[1];
    }
    x.species = {num: {}, name: {}};
    for (i = 0; i < names.species.length; i++) {
      r = names.species[i];
      if (r[0]) {
        if (!has(x.species.num, r[0])) x.species.num[r[0]] = [];
        x.species.num[r[0]].push(r);
      }
      put(x.species.name, r[2], r);
    }
    r = data.basics.skills.rows;
    for (i = 0; i < r.length; i++) x.skill[clean(r[i].name)] = r[i].name;
    for (i = 0; i < names.langs.length; i++) x.lang[clean(names.langs[i])] = names.langs[i];
    ix = x;
  }
  function entry(k) { return has(ix.key, k) ? ix.key[k] : null; }
  function kids(k) { return has(ix.kids, k) ? ix.kids[k] : []; }
  function one(o, word) { return has(o, word) && o[word].length === 1 ? o[word][0] : null; }

  // the ones of their rows that look like rows, each with a place for what became of it
  function Read(d, t) {
    this.d = d;
    this.t = t;
    this.all = [];
    this.broken = 0;
    this.over = [];
    this.missing = [];
    this.left = [];
    this.changed = [];
    this.late = [];
    this.say = [];
    this.ask = [];
    this.adds = [];
    this.typed = {};
    this.ready = {};
    this.idle = [];
    this.c = {v: 1, need: 1, name: name(d.name) || 'No name', scores: {}, levels: [], subs: {}, got: {}, typed: {}, adds: this.adds, gear: [], own: [], ok: {}, ddb: '', notes: ''};
  }
  var S = Read.prototype;

  S.track = function (kind, v, most) {
    var out = [], i, w;
    for (i = 0; isList(v) && i < v.length; i++) {
      if (out.length >= most) {
        add(this.over, kind);
        break;
      }
      if (!isObj(v[i])) {
        this.broken++;
        continue;
      }
      w = {r: v[i], kind: kind, done: ''};
      out.push(w);
      this.all.push(w);
    }
    return out;
  };
  S.lose = function (is, what, why, of) {
    var x = {is: is, name: name(what), why: why};
    if (of) x.of = of;
    this.left.push(x);
  };
  S.change = function (is, what, why, to) {
    this.changed.push({is: is, name: name(what), why: why, to: to});
  };
  S.at = function (s) {
    if (!has(this.c.got, s)) this.c.got[s] = {};
    return this.c.got[s];
  };
  function into(o, word, v) {
    if (!has(o, word)) o[word] = [];
    add(o[word], v);
  }
  function raise(o, a, n) {
    if (!has(o, 'up')) o.up = {};
    o.up[a] = Math.max(-10, Math.min(10, (has(o.up, a) ? o.up[a] : 0) + n));
  }

  // the parts that have to be there. what isn't, isn't the same as empty
  S.parts = function () {
    var d = this.d, i, k, v;
    var need = {classes: 1, modifiers: 0, stats: 1, choices: 0, options: 0, spells: 0, classSpells: 1, feats: 1, inventory: 1, race: 0, background: 0, optionalClassFeatures: 1,
      bonusStats: 1, overrideStats: 1, characterValues: 1};
    k = keys(need);
    for (i = 0; i < k.length; i++) {
      v = has(d, k[i]) ? d[k[i]] : undefined;
      if (need[k[i]] ? !isList(v) : !isObj(v)) this.missing.push(k[i]);
    }
    need = {modifiers: ['race', 'class', 'background', 'feat'], choices: ['race', 'class', 'background', 'feat', 'choiceDefinitions'], options: ['race', 'class', 'feat'], spells: ['race', 'class', 'feat']};
    k = keys(need);
    for (i = 0; i < k.length; i++) {
      if (!isObj(d[k[i]])) continue;
      // null is one of their ways to say nothing
      for (v = 0; v < need[k[i]].length; v++) if (!has(d[k[i]], need[k[i]][v])) this.missing.push(k[i] + '.' + need[k[i]][v]);
    }
  };

  S.is2024 = function (def) {
    var s = def.sources, i;
    for (i = 0; isList(s) && i < s.length && i < 50; i++) if (isObj(s[i]) && s[i].sourceType === 1 && isIn(ix.names['new'], s[i].sourceId)) return true;
    return false;
  };
  // why a match is worth a line. '' when it isn't. mine: it's Aurora's own
  S.why = function (def, how, mine) {
    if (this.is2024(def)) return '2024';
    if (def.isHomebrew === true && how !== 'num') return mine ? 'name' : 'copy';
    return how === 'short' || how === 'less' || how === 'word' || how === 'aka' ? 'name' : '';
  };

  // classes and what's in them

  S.classes = function () {
    var ws = this.track('class', this.d.classes, 40), first = -1, i, j, r, x, def, row, fs, f, e, lvl = 0, had = {};
    this.cls = [];
    this.byRow = {};
    this.feature = {};
    for (i = 0; i < ws.length && first < 0; i++) if (ws[i].r.isStartingClass === true) first = i;
    if (first > 0) ws.unshift(ws.splice(first, 1)[0]);
    for (i = 0; i < ws.length; i++) {
      r = ws[i].r;
      def = obj(r.definition);
      if (!whole(r.level, 1, 20)) {
        ws[i].done = 'listed';
        this.lose('class', def.name, 'level');
        continue;
      }
      x = {id: id(r.id), lvl: Math.min(r.level, 20 - lvl), start: !this.cls.length, name: name(def.name), k: '', sub: '', die: def.hitDice, open: false};
      row = has(ix.names.classes, id(def.id)) ? ix.names.classes[id(def.id)] : null;
      if (row) x.k = row[0];
      else {
        fs = kids0('class');
        for (j = 0; j < fs.length; j++) if (clean(fs[j].name) === clean(def.name)) x.k = fs[j].key;
        if (x.k) this.change('class', def.name, def.isHomebrew === true ? 'copy' : 'name', x.k);
      }
      x['new'] = !!row && row[1] === 1;
      if (x['new']) this.change('class', def.name, '2024', x.k);
      ws[i].done = x.k ? 'put' : 'listed';
      if (!x.k) this.lose('class', def.name, 'unknown');
      if (x.lvl < r.level) {
        // the page takes 20 levels, so the numbers are worked out on those. a class with none left stays for its rows to end on
        this.lose('class', def.name, 'past20');
        this.cut = true;
      }
      if (x.lvl) this.c.levels.push([x.k, x.lvl]);
      else ws[i].done = 'listed';
      lvl += x.lvl;
      if (x.k && x.lvl) {
        if (has(had, x.k) && !has(had, x.k + ' said')) {
          this.lose('class', def.name, 'twice');
          had[x.k + ' said'] = 1;
        }
        had[x.k] = (had[x.k] || 0) + x.lvl;
      }
      if (x.lvl && isObj(r.subclassDefinition)) this.subclass(x, r.subclassDefinition);
      this.cls.push(x);
      if (x.id) this.byRow[x.id] = x;
      fs = isList(r.classFeatures) ? r.classFeatures : [];
      if (!fs.length) this.blank = true;
      for (j = 0; j < fs.length && j < 500; j++) {
        f = obj(obj(fs[j]).definition);
        if (!id(f.id)) continue;
        this.feature[id(f.id)] = {id: id(f.id), c: x, lvl: whole(f.requiredLevel, 1, 20) ? f.requiredLevel : 0, name: name(f.name), sub: !!id(f.classId) && id(f.classId) !== id(def.id)};
      }
    }
    this.level = lvl;
    if (this.cls.length > 1) this.say.push({say: 'order'});
    for (i = 0; i < this.cls.length; i++) {
      this.cls[i].top = has(had, this.cls[i].k) && this.cls[i].lvl ? had[this.cls[i].k] : this.cls[i].lvl;
      e = entry(this.cls[i].k);
      if (this.cls[i]['new']) this.say.push({say: '2024'});
      if (e && !this.cls[i].sub && this.cls[i].lvl >= e.subAt) this.cls[i].open = true;
    }
  };
  function kids0(is) {
    for (var i = 0, out = []; i < ix.list.length; i++) if (ix.list[i].is === is) out.push(ix.list[i]);
    return out;
  }
  S.subclass = function (x, def) {
    var all = kids(x.k), tries = [clean, function (s) { return clean(short(s)); }, function (s) { return less(short(s)); }], i, j, hit, how = '';
    x.subName = name(def.name);
    if (!x.subName) return;
    for (i = 0; i < 3 && !x.sub; i++) {
      hit = [];
      for (j = 0; j < all.length; j++) if (all[j].is === 'sub' && tries[i](all[j].name) === tries[i](x.subName)) hit.push(all[j].key);
      if (hit.length === 1) {
        x.sub = hit[0];
        how = i ? 'short' : 'same';
      }
      if (!i && !x.sub && has(ix.names.subs, x.k) && has(ix.names.subs[x.k], clean(x.subName))) {
        x.sub = ix.names.subs[x.k][clean(x.subName)];
        how = 'renamed';
      }
    }
    if (!x.sub) return this.lose('sub', x.subName, 'unknown', x.k);
    if (has(this.c.subs, x.k) && this.c.subs[x.k] !== x.sub) return this.lose('sub', x.subName, 'second', x.k);
    this.c.subs[x.k] = x.sub;
    hit = how === 'renamed' ? how : this.why(def, how, isIn(ix.names.pa, x.sub));
    // a 2024 class has its own line already
    if (hit && !(hit === '2024' && x['new'])) this.change('sub', x.subName, hit, x.sub);
  };

  // optional features. they have no name, but the one that's replaced has

  S.optional = function () {
    var ws = this.track('optional', this.d.optionalClassFeatures, 200), i, j, m, r, f, all, hit, e, part;
    this.opt = {};
    this.swapped = {};
    this.nameless = {};
    for (i = 0; i < ws.length; i++) {
      r = ws[i].r;
      this.opt[id(r.classFeatureId)] = id(r.affectedClassFeatureId);
      if (!id(r.affectedClassFeatureId)) {
        // those are on for everybody in our data. one for a later level is kept too, it waits
        ws[i].done = 'known';
        continue;
      }
      f = has(this.feature, id(r.affectedClassFeatureId)) ? this.feature[id(r.affectedClassFeatureId)] : null;
      if (!f && !this.blank) {
        // left over: none of their classes has what it would replace, and the sheet there doesn't show it
        ws[i].done = 'drop:noclass';
        continue;
      }
      hit = [];
      all = f ? kids(f.c.k).concat(kids(f.c.sub)) : [];
      for (j = 0; j < all.length; j++) {
        e = all[j];
        for (m = 0; e.replaces && m < e.replaces.length; m++) {
          part = e.replaces[m].split('/');
          if (clean(part[part.length - 1]) === clean(f.name)) add(hit, e);
        }
      }
      if (f) this.swapped[f.id] = true;
      if (hit.length === 1) {
        into(this.at(f.c.k + ':' + hit[0].lvl), 'instead', hit[0].key);
        ws[i].done = 'put';
      } else {
        ws[i].done = 'listed';
        if (f) this.nameless[f.id] = true;
        this.lose('optional', f ? f.name : '', 'unnamed', f ? f.c.k : '');
      }
    }
    // the same for a species. the name of the field is a guess, so any that starts like it counts
    ws = this.track('origin', this.d.optionalOrigins, 200);
    this.traits = {};
    this.moved = ws.length > 0;
    for (i = 0; i < ws.length; i++) {
      ws[i].done = 'known';
      all = keys(ws[i].r);
      for (j = 0; j < all.length && j < 30; j++) if (/^affected.*id$/i.test(all[j]) && id(ws[i].r[all[j]])) this.traits[id(ws[i].r[all[j]])] = true;
    }
  };

  // the feature a row hangs on. through an option to its feature, and through an optional feature to the one it replaces
  S.where = function (r) {
    var c = id(r.componentId), type = id(r.componentTypeId), via = '', i;
    for (i = 0; i < 4; i++) {
      if (type === OPTION && has(this.picked, c)) {
        via = via || name(obj(this.picked[c].definition).name);
        type = id(this.picked[c].componentTypeId);
        c = id(this.picked[c].componentId);
        continue;
      }
      if (type !== FEATURE) return null;
      if (has(this.feature, c)) return {f: this.feature[c], via: via};
      if (has(this.opt, c) && this.opt[c] && has(this.feature, this.opt[c])) return {f: this.feature[this.opt[c]], via: via, instead: true};
      return null;
    }
    return null;
  };
  S.above = function (f) { return !f.c.lvl || f.lvl > f.c.top; };
  S.source = function (f) { return f.c.k ? f.c.k + (f.lvl ? ':' + f.lvl : '') : 'typed'; };

  // a pick whose feature nobody can name: an optional one that gives a pick of this kind, when only one class has that
  S.guess = function (word) {
    var i, j, m, e, x, all, steps, hit = [], ks = [], g;
    if (!has(this.slots, word)) {
      this.slots[word] = [];
      for (i = 0; i < this.cls.length; i++) {
        x = this.cls[i];
        all = kids(x.k).concat(kids(x.sub));
        for (j = 0; j < all.length; j++) {
          e = all[j];
          if (!e.opt) continue;
          steps = [e].concat(e.more || []);
          for (m = 0; m < steps.length; m++) {
            g = obj(steps[m].gives)[word === 'expert' ? 'expertise' : word === 'langs' ? 'languages' : word];
            if (isObj(g) && g.pick && steps[m].lvl <= x.lvl && (!e.replaces || isIn(this.at(x.k + ':' + e.lvl).instead || [], e.key))) this.slots[word].push({k: x.k, s: x.k + ':' + steps[m].lvl, n: g.pick});
          }
        }
      }
    }
    all = this.slots[word];
    for (i = 0; i < all.length; i++) if (all[i].n > 0) {
      hit.push(all[i]);
      add(ks, all[i].k);
    }
    if (ks.length === 1) {
      hit[0].n--;
      return hit[0].s;
    }
    return this.cls.length === 1 && this.cls[0].k ? this.cls[0].k : '';
  };

  // feats

  function named(def, kind) {
    // the row of ours, and how it was found
    var x = ix[kind], n = has(x.num, id(def.id)) ? x.num[id(def.id)] : null, w = clean(def.name), i, r;
    if (n) {
      for (i = 0; i < n.length; i++) if (clean(n[i][2]) === w) return {r: n[i], how: 'num'};
      if (n.length === 1) return {r: n[0], how: 'num'};
    }
    r = one(x.name, w);
    if (r) return {r: r, how: x.name[w].aka ? 'aka' : 'same'};
    r = one(x.name, clean(short(def.name)));
    return r ? {r: r, how: 'short'} : null;
  }

  S.feats = function () {
    var ws = this.track('feat', this.d.feats, 100), i, j, r, def, m, o, s, f, tags, mods = [], w, n = 0;
    this.holds = {};
    this.raises = {};
    for (i = 0; i < this.mods.feat.length; i++) if (id(this.mods.feat[i].r.componentTypeId) === FEAT) {
      add(mods, id(this.mods.feat[i].r.componentId));
      m = what(this.mods.feat[i].r);
      if (m.is === 'up' && !this.sometimes(this.mods.feat[i].r)) this.raises[id(this.mods.feat[i].r.componentId) + ' ' + m.a] = true;
    }
    for (i = 0; i < ws.length; i++) {
      r = ws[i].r;
      def = obj(r.definition);
      tags = [];
      for (j = 0; isList(def.categories) && j < def.categories.length && j < 50; j++) tags.push(id(obj(def.categories[j]).tagName));
      o = {w: ws[i], id: id(def.id), o: null, s: '', key: '', name: name(def.name), hidden: false, up: {}};
      if (!has(this.holds, id(def.id))) this.holds[id(def.id)] = [];
      this.holds[id(def.id)].push(o);
      w = this.where(r);
      if (isIn(tags, '__DISGUISE_FEAT') || /^[a-z ]*ability scores? improvements?\b/.test(clean(def.name))) {
        // the raises of a 2024 background hang on one of these, and an improvement there is a feat too
        o.hidden = true;
        ws[i].done = 'drop:hidden';
        if (!isIn(mods, id(def.id))) continue;
        o.s = w && w.f.c.k ? this.source(w.f) : 'background';
        o.o = this.at(o.s);
        ws[i].done = 'put';
        if (o.s === 'background') this.back2024 = true;
        continue;
      }
      m = named(def, 'feats');
      s = clean(def.name);
      if (!m && has(ix.names.feats2024, s)) m = {r: one(ix.feats.name, clean(ix.names.feats2024[s])), how: 'renamed'};
      if (w && !m && this.styleFeat(ws[i], w, def)) continue;
      o.o = m ? {key: m.r[1]} : {name: o.name || 'A feat'};
      o.key = m ? m.r[1] : '';
      // it's another feat for each class, and there the class is a part of the name
      f = o.key === 'magic-initiate' ? /\(([^()]+)\)$/.exec(o.name.replace(/ ?\((legacy|2014|2024)\)$/i, '')) : null;
      f = f && entry(clean(f[1]));
      f = f && f.is === 'class' ? f.name : '';
      if (f) o.o.pick = {choice: f};
      if (m) {
        s = m.how === 'renamed' ? m.how : this.why(def, m.how, !m.r[0]);
        // then all of the name came along
        if (s && !(f && s === 'name')) this.change('feat', o.name, s, o.key);
      }
      if (w && this.above(w.f)) {
        ws[i].done = 'drop:above';
        o.o = {};
        continue;
      }
      ws[i].done = m ? 'put' : 'listed';
      if (w) o.s = this.source(w.f);
      else if (id(r.componentTypeId) === TRAIT) o.s = 'species';
      else if (id(r.componentTypeId) === BACK) o.s = 'background';
      if (!m) this.lose('feat', o.name, 'unknown', o.s);
      if (o.s) {
        f = this.at(o.s);
        if (!has(f, 'feats')) f.feats = [];
        f.feats.push(o.o);
      } else this.ask.push({id: 'feat:' + n++, is: 'feat', name: o.name, feat: o.o, may: FROM});
    }
  };
  S.styleFeat = function (w, at, def) {
    // a fighting style of a 2024 class is a feat there and a pick here
    var all = kids('fighting-style'), i;
    if (!at.f.c.k || this.above(at.f)) return false;
    for (i = 0; i < all.length; i++) if (clean(all[i].name) === clean(def.name)) {
      into(this.at(this.source(at.f)), 'options', all[i].key);
      w.done = 'put';
      this.change('pick', def.name, '2024', all[i].key);
      return true;
    }
    return false;
  };
  // which of them, when somebody has it twice. their rows stand in the same order and say no more
  S.holder = function (w, ws) {
    var k = id(w.r.componentId), hs = has(this.holds, k) ? this.holds[k] : [], i, n, x;
    if (hs.length < 2) return hs[0] || null;
    if (!ws.dealt) {
      // counted once for the whole list, or a long one takes minutes
      ws.dealt = n = {};
      for (i = 0; i < ws.length; i++) {
        x = id(ws[i].r.componentId);
        if (!has(n, x)) n[x] = 0;
        ws[i].nth = n[x];
        if (!this.sometimes(ws[i].r) && ws[i].r.optionValue !== null) n[x]++;
      }
    }
    if (!hs[0].said) {
      hs[0].said = true;
      this.say.push({say: 'twice', name: hs[0].name});
    }
    return hs[Math.min(hs.length - 1, Math.floor(w.nth * hs.length / (ws.dealt[k] || 1)))];
  };

  // what a row of theirs is about

  // "not if it's higher already" is what a score that's set does anyway. anything behind that is a condition again
  function anyway(r) { return low(r.type) === 'set' && /^[a-z]+-score$/.test(low(r.subType)) && /^if ((it is |its )?not|it isnt) already higher\.?$/.test(low(r.restriction).replace(/['\u2019]/g, '')); }
  S.sometimes = function (r) { return !!name(r.restriction) && !anyway(r) || r.duration !== null && r.duration !== undefined; };

  // to: the numbers a bonus goes to
  function lineTo(t) {
    var m, w = clean(t);
    if (t === 'saving-throws') return ['save'];
    if (t === 'initiative') return ['init'];
    if (t === 'ability-checks') return ['skill', 'init'];
    if (t === 'spell-save-dc') return ['dc'];
    if (t === 'spell-attacks') return ['hit'];
    if (t === 'hit-points') return ['hp'];
    if (has(ix.skill, w)) return ['skill:' + ix.skill[w]];
    m = /^passive-(perception|investigation|insight)$/.exec(t);
    if (m) return ['passive:' + title(m[1])];
    m = /^([a-z]+)-saving-throws$/.exec(t);
    if (m && has(ABS, m[1])) return ['save:' + ABS[m[1]]];
    m = /^([a-z-]+)-spell-(save-dc|attacks)$/.exec(t);
    if (m && entry(m[1]) && entry(m[1]).is === 'class') return [(m[2] === 'attacks' ? 'hit:' : 'dc:') + m[1]];
    return null;
  }

  function what(r) {
    var type = low(r.type), t = low(r.subType), w = clean(t), m = /^([a-z]+)-(score|saving-throws)$/.exec(t), ty = id(r.entityTypeId), n = isNum(r.value) ? r.value : isNum(r.fixedValue) && !isObj(r.dice) ? r.fixedValue : null, to;
    if (/^choose-/.test(t)) return {is: 'choose'};
    if (type === 'proficiency' || type === 'expertise') {
      if (has(ix.skill, w)) return {is: 'word', word: type === 'expertise' ? 'expert' : 'skills', v: ix.skill[w]};
      if (type === 'expertise') return {is: 'word', word: 'expert', v: has(ix.tool, w) ? ix.tool[w] : title(t)};
      if (m && m[2] === 'saving-throws' && has(ABS, m[1])) return {is: 'word', word: 'saves', v: ABS[m[1]]};
      if (has(ARMOR, t)) return {is: 'word', word: /weapons$/.test(t) ? 'weapons' : 'armor', v: ARMOR[t]};
      if (has(ix.tool, w)) return {is: 'word', word: 'tools', v: ix.tool[w]};
      if (ty === WEAPON) return {is: 'word', word: 'weapons', v: t};
      if (ty === TOOL) return {is: 'word', word: 'tools', v: title(t)};
      to = one(ix.gear.name, w);
      return {is: 'word', word: to ? 'weapons' : 'tools', v: to ? to[0] : title(t)};
    }
    if (type === 'language') return {is: 'word', word: 'langs', v: has(ix.lang, w) ? ix.lang[w] : title(t)};
    // the page takes whole numbers within these, so anything else is one we can't read
    if (n !== null && !whole(n, -99, 999)) return {is: type === 'bonus' || type === 'set' && m ? 'bad' : 'text', t: t};
    if (type === 'set' && m && m[2] === 'score' && has(ABS, m[1]) && n !== null) return {is: 'least', a: ABS[m[1]], n: n};
    if (type !== 'bonus') return {is: 'text', t: t};
    if (m && m[2] === 'score' && has(ABS, m[1])) return n === null || !whole(n, -10, 10) ? {is: 'bad', t: t} : {is: 'up', a: ABS[m[1]], n: n};
    if (/armor-class|ac-max/.test(t)) return {is: 'ac'};
    if (/speed/.test(t)) return {is: 'text', t: t};
    if (t === 'ability-score-maximum') return {is: 'text', t: t};
    if (t === 'hit-points-per-level') return n === null || !whole(n, -20, 20) ? {is: 'bad', t: t} : {is: 'per', n: n};
    to = lineTo(t);
    if (to) {
      // dice are healing and the like. fixedValue is what's added to the roll then
      if (n === null && isObj(r.dice)) return {is: 'text', t: t};
      if (n === null && whole(r.statId, 1, 6)) return {is: 'line', to: to, n: AB[r.statId - 1]};
      // a row without a number and without a score: hit points that are a potion's look like this too
      if (n === null) return {is: t === 'hit-points' ? 'text' : 'bad', t: t};
      return {is: 'line', to: to, n: n};
    }
    if (t === 'magic' || /attacks|damage/.test(t)) return {is: 'attack'};
    return {is: 'other', t: t};
  }

  // a bonus that goes on a number as a line by hand
  S.line = function (w, x, why, of, levels) {
    var i, a;
    if (x.is === 'per') {
      a = {to: 'hp', add: x.n * levels, why: name(why + ', ' + x.n + ' for each of ' + levels + ' levels')};
      if (of) a.of = of;
      this.adds.push(a);
      this.per = true;
    } else for (i = 0; i < x.to.length; i++) {
      a = {to: x.to[i], add: x.n, why: name(why) || 'From D&D Beyond'};
      if (of) a.of = of;
      if (x.n) this.adds.push(a);
    }
    w.done = 'put';
  };
  // what a row says, in names and numbers. never its restriction, that's a text of theirs
  function tell(r) {
    var t = low(r.type).replace(/-/g, ' '), n = number(r.value);
    if (n === null) n = number(r.fixedValue);
    return title(low(r.subType)) + (n ? ': ' + n : '') + (t && !/^(bonus|set|set base)$/.test(t) ? ' (' + t + ')' : '');
  }
  // what's left for every kind of row. alien: what gives it isn't one of ours, so nothing of ours says it
  S.rest = function (w, x, from, alien) {
    var plain = x.is === 'text' || x.is === 'ac' || x.is === 'attack';
    if (plain && !alien) w.done = 'drop:' + x.is;
    else {
      w.done = 'listed';
      this.lose('bonus', plain ? tell(w.r) : title(x.t || low(w.r.subType)), x.is === 'bad' ? 'novalue' : 'noplace', from);
    }
  };
  // a row that only counts sometimes is a text of ours, but not when what gives it isn't ours
  S.maybe = function (w, from) {
    if (w.done !== 'drop:sometimes') return;
    w.done = 'listed';
    this.lose('bonus', tell(w.r), 'sometimes', from);
  };

  // names of picks

  S.labels = function () {
    var defs = obj(this.d.choices).choiceDefinitions, i, j, r, o, n = 0;
    this.label = {};
    for (i = 0; isList(defs) && i < defs.length && i < 200; i++) {
      r = obj(defs[i]);
      o = this.label[id(r.id)] = {};
      for (j = 0; isList(r.options) && j < r.options.length && n < 50000; j++, n++) if (isObj(r.options[j])) o[id(r.options[j].id)] = name(r.options[j].label);
    }
  };
  S.called = function (r) {
    var k = id(r.componentTypeId) + '-' + id(r.type), v = id(r.optionValue);
    if (has(this.label, k) && has(this.label[k], v) && this.label[k][v]) return this.label[k][v];
    return has(this.picked, v) ? name(obj(this.picked[v].definition).name) : '';
  };

  function lists(e) {
    var out = [];
    if (e && e.picks) out.push(e.picks.list);
    if (e && e.picks2) out.push(e.picks2.list);
    return out;
  }
  // tries: the whole name, another name, one of ours standing in theirs as whole words
  function inList(ls, label, words) {
    var w = clean(label), i, j, t, all, n, hit, one;
    for (t = 0; t < (words ? 3 : 2); t++) {
      hit = [];
      for (i = 0; i < ls.length; i++) {
        all = kids(ls[i]);
        for (j = 0; j < all.length; j++) {
          if (all[j].is !== 'option') continue;
          n = clean(all[j].name);
          one = t === 0 ? n === w : t === 1 ? n.replace(/^the /, '') === w.replace(/^the /, '') || has(ix.names.aka, all[j].key) && isIn(ix.names.aka[all[j].key], w) :
            (' ' + w + ' ').indexOf(' ' + n.replace(/^the /, '') + ' ') >= 0;
          if (one) add(hit, all[j].key);
        }
      }
      if (hit.length === 1) return {key: hit[0], how: t === 2 ? 'word' : 'same'};
      if (hit.length > 1) return null;
    }
    return null;
  }

  // the entries of ours a feature of theirs stands for
  S.ours = function (f, via) {
    var all = kids(f.c.k).concat(kids(f.c.sub)), out = [], i, e = entry(f.c.sub);
    if (via) for (i = 0; i < ix.list.length; i++) if (ix.list[i].is === 'option' && ix.list[i].picks && clean(ix.list[i].name) === clean(via)) out.push(ix.list[i]);
    if (out.length) return out;
    for (i = 0; i < all.length; i++) if (all[i].is === 'feat' && clean(all[i].name) === clean(f.name)) out.push(all[i]);
    if (!out.length && e && e.picks && f.sub) out.push(e);
    return out;
  };
  // a feature's name without what one side may write in another way: a bracket, more than one of it
  function bare(s) { return clean(short(s)).replace(/ improvements?$/, '').replace(/ies$/, 'y').replace(/s$/, ''); }
  // do we have this feature of theirs, by its name? at: what where() gave
  S.have = function (at) {
    var f = at.f, all, i;
    if (at.via && inList(this.every([f.c]), at.via, true)) return true;
    if (at.instead) return !has(this.nameless, f.id);
    if (!has(f, 'ours')) {
      f.ours = false;
      all = kids(f.c.k).concat(kids(f.c.sub));
      for (i = 0; i < all.length; i++) if (all[i].is === 'feat') {
        // "Channel Divinity: Something" is one entry here for all of an oath's
        if (bare(all[i].name) === bare(f.name) || f.sub && all[i].of === f.c.sub && bare(all[i].name) === bare(f.name.replace(/:.*$/, ''))) f.ours = true;
      }
    }
    return f.ours;
  };
  // the parts of gives in our data that a row of theirs can stand for
  function kinds(r, x) {
    var t = low(r.subType), to = x.to ? x.to[0].split(':')[0] : '';
    if (x.is === 'per') return ['hp'];
    if (x.is === 'ac' || /armor-class/.test(t)) return ['ac'];
    if (/speed|movement/.test(t)) return ['speed', 'speeds'];
    return to ? [to === 'skill' || to === 'passive' ? 'check' : to] : [];
  }
  // one of ours for the same level that gives the same, and that none of theirs is called: it has another name there
  S.renamed = function (f, r, x) {
    var ks = kinds(r, x), all = kids(f.c.k).concat(kids(f.c.sub)), i, j, k;
    if (!f.c.called) {
      f.c.called = {};
      for (k in this.feature) if (has(this.feature, k) && this.feature[k].c === f.c) f.c.called[bare(this.feature[k].name)] = true;
    }
    for (i = 0; i < all.length; i++) {
      if (all[i].is !== 'feat' || all[i].lvl !== f.lvl) continue;
      for (j = 0; j < ks.length; j++) if (has(obj(all[i].gives), ks[j]) && !has(f.c.called, bare(all[i].name))) return true;
    }
    return false;
  };
  S.every = function (cs) {
    var out = [], i, j, all;
    for (i = 0; i < cs.length; i++) {
      all = [entry(cs[i].sub)].concat(kids(cs[i].k), kids(cs[i].sub));
      for (j = 0; j < all.length; j++) out = out.concat(lists(all[j]));
    }
    return out;
  };

  S.option = function (w, label) {
    // a pick from a list of a class
    var r = w.r, at = this.where(r), f = at && at.f, m, ls = [], i, all, hit, s, lvl = 0, a, two, k;
    if (f && has(this.swapped, f.id) && !at.instead) return 'drop:swapped';
    if (f && this.above(f)) return 'drop:above';
    m = /^(\d{1,2}): ?/.exec(label);
    if (m) {
      lvl = +m[1];
      label = label.slice(m[0].length);
    } else if ((m = /^choose a level (\d{1,2}) option$/i.exec(name(r.label)))) lvl = +m[1];
    label = label.replace(/ ?\([^()]*points?\)$/i, '');
    // "Hemocraft Modifier: Wisdom" there
    s = f && f.c.k === 'blood-hunter' ? label.replace(/^hemocraft[^:]*: ?/i, '') : label;
    a = /^([a-z]+)/.exec(clean(s));
    if (f && a && has(ABS, a[1]) && /^[a-z]+( score| modifier)?$/.test(clean(s))) {
      // the score that hemocraft or maneuvers go by
      k = f.c.k === 'blood-hunter' && isIn(['int', 'wis'], ABS[a[1]]) ? 'hemocraft' : f.c.sub === 'fighter/battle-master' && isIn(['str', 'dex'], ABS[a[1]]) ? 'maneuver' : '';
      if (k) {
        this.score(k, ABS[a[1]], f);
        return 'put';
      }
    }
    if (f) {
      if (clean(label).indexOf(clean(f.name) + ' ') === 0 && /^[^:]+: /.test(label)) label = label.replace(/^[^:]+: /, '');
      all = this.ours(f, at.via);
      for (i = 0; i < all.length; i++) ls = ls.concat(lists(all[i]));
    }
    hit = ls.length ? inList(ls, label, true) : null;
    // an option that picks on, both in one label
    two = /^([^:]+): (.+)$/.exec(label);
    if (two && ls.length && (!hit || hit.how === 'word')) {
      s = inList(ls, two[1], false);
      m = s && entry(s.key).picks ? inList(lists(entry(s.key)), two[2], false) : null;
      if (m) hit = {key: s.key, how: 'same', also: m.key};
    }
    if (!hit) hit = inList(this.every(f ? [f.c] : this.cls), label, false);
    if (!hit && f && w.kind === 'option') {
      // nobody picked it: a feature gives it by itself, and we have it as one
      all = kids(f.c.k).concat(kids(f.c.sub));
      for (i = 0; i < all.length; i++) if (all[i].is === 'feat' && all[i].lvl <= f.c.top && clean(all[i].name) === clean(label)) return 'known';
    }
    if (!hit) {
      this.lose('pick', label, label ? 'unknown' : 'unnamed', f && f.c.k ? this.source(f) : '');
      return 'listed';
    }
    if (f) s = lvl > f.lvl && lvl <= f.c.lvl ? f.c.k + ':' + lvl : this.source(f);
    else {
      s = '';
      for (i = 0; i < this.cls.length; i++) if (isIn(this.every([this.cls[i]]), hit.key.split('/')[0])) s = s ? 'typed' : this.cls[i].k;
    }
    // the same one twice is two picks
    all = this.at(s || 'typed');
    if (!has(all, 'options')) all.options = [];
    all.options.push(hit.key);
    if (hit.also) all.options.push(hit.also);
    if (hit.how === 'word') this.change('pick', label, 'name', hit.key);
    s = entry(entry(hit.key).of);
    if (!lvl && s && (f ? this.later(f, s.key) : this.level > 1)) add(this.late, s.name);
    return 'put';
  };
  // can a pick from this list have come after the feature it hangs on? only when the class picks more of them by now, and
  // theirs has no feature of its own for that, like Favored Enemy Improvement
  S.later = function (f, list) {
    var all = [entry(f.c.sub)].concat(kids(f.c.k), kids(f.c.sub)), rows = obj(entry(f.c.k)).levels || [], own = obj(obj(entry(f.c.sub)).cols), i, j, n, ps, p, k;
    function many(col, lvl) { return isList(own[col]) ? own[col][lvl - 1] || 0 : obj(obj(rows[lvl - 1]).cols)[col] || 0; }
    for (k in this.feature) if (has(this.feature, k) && this.feature[k].c === f.c && this.feature[k].lvl > f.lvl && this.feature[k].lvl <= f.c.lvl && bare(this.feature[k].name) === bare(f.name)) return false;
    for (i = 0; i < all.length; i++) {
      ps = all[i] ? [all[i].picks, all[i].picks2] : [];
      for (j = 0; j < ps.length; j++) {
        p = ps[j];
        if (!p || p.list !== list) continue;
        if (p.col && many(p.col, f.c.lvl) > many(p.col, f.lvl)) return true;
        for (n = 1; p.at && n < p.at.length; n++) if (p.at[n][0] > f.lvl && p.at[n][0] <= f.c.lvl) return true;
      }
    }
    return false;
  };
  S.score = function (k, a, f) {
    var i, s = k === 'hemocraft' ? 'blood-hunter:1' : 'fighter:3', g;
    for (i = 0; i < this.cls.length; i++) if (k === 'maneuver' && f && f.lvl > 2) s = 'fighter:' + f.lvl;
    g = this.at(s);
    if (!g.pick) g.pick = {};
    g.pick[k] = a;
    this.scored[k] = true;
  };

  S.choices = function () {
    var ch = obj(this.d.choices), kinds = ['class', 'race', 'background', 'feat'], i, j, k, ws, w, r, h, label, a, ls, m;
    this.took = {};
    this.spellPick = {};
    this.asi = [];
    for (i = 0; i < 4; i++) {
      k = kinds[i];
      ws = this.track('choice', ch[k], 1000);
      for (j = 0; j < ws.length; j++) {
        w = ws[j];
        r = w.r;
        if (r.optionValue === null || r.optionValue === undefined || r.optionValue === '') {
          w.done = 'drop:open';
          if (k === 'feat') this.open(w, ws);
          continue;
        }
        if (r.type === 2) {
          // the pick itself is a row in modifiers
          m = /^2-(.+)$/.exec(id(r.id));
          w.done = m && has(this.modId, m[1]) ? 'known' : '';
          if (w.done) continue;
          label = this.called(r);
          w.done = 'listed';
          this.lose('pick', label, 'norow', k === 'race' ? 'species' : k === 'background' ? k : '');
        } else if (r.type === 4) {
          this.spellPick[k + ' ' + id(r.componentId) + ' ' + id(r.optionValue)] = w;
        } else if (r.type === 1) {
          w.done = 'known';
          if (id(r.optionValue) === '695') this.asi.push(w);
        } else if (r.type === 6 || r.type === 7) {
          w.done = 'known';
          if (r.type === 6 && !has(this.holds, id(r.optionValue))) {
            w.done = 'listed';
            this.lose('feat', this.called(r), 'norow');
          }
        } else if (r.type !== 3 && r.type !== 8) {
          w.done = 'listed';
          this.lose('pick', this.called(r), 'kind');
        } else {
          label = this.called(r);
          this.took[k + ' ' + id(r.optionValue)] = true;
          if (k === 'class') w.done = this.option(w, label);
          else if (k !== 'feat') {
            w.done = has(this.traits, id(r.componentId)) ? 'drop:swapped' : k === 'race' && this.origin(id(r.optionValue), label) || 'listed';
            if (w.done === 'listed') this.lose('pick', label, 'noplace', k === 'race' ? 'species' : k);
          } else w.done = this.featPick(this.holder(w, ws), label);
        }
      }
    }
    // a pick that only stands in options
    for (i = 0; i < this.optRows.length; i++) {
      w = this.optRows[i];
      r = obj(w.r.definition);
      if (has(this.took, w.from + ' ' + id(r.id))) w.done = 'known';
      else if (w.from === 'class') w.done = this.option(w, name(r.name));
      else if (w.from === 'feat') w.done = this.featPick(this.holder(w, this.optRows), name(r.name));
      else {
        w.done = w.from === 'race' && this.origin(id(r.id), name(r.name)) || 'listed';
        if (w.done === 'listed') this.lose('pick', r.name, 'noplace', w.from === 'race' ? 'species' : w.from);
      }
    }
  };
  // a feat with nothing picked on it. once, and not for one that waits or that nobody picked
  S.open = function (w, ws) {
    var hs = has(this.holds, id(w.r.componentId)) ? this.holds[id(w.r.componentId)] : [], h;
    if (!hs.length || hs[0].hidden) return;
    h = this.holder(w, ws);
    if (h.open || /^drop/.test(h.w.done)) return;
    h.open = true;
    this.lose('feat', h.name, 'open', h.s);
  };
  // what a pick of a species brings hangs on the pick itself, and those rows are read on their own. '' when nothing does
  S.origin = function (o, label) {
    var ws = this.mods.race, sp = obj(this.d.spells).race, a = clean(label), i, g, h = this.hung;
    if (!h) {
      h = this.hung = {row: {}, spell: {}};
      for (i = 0; i < ws.length; i++) if (id(ws[i].r.componentTypeId) === ORIGIN && what(ws[i].r).is !== 'choose') h.row[id(ws[i].r.componentId)] = true;
      for (i = 0; isList(sp) && i < sp.length && i < 1000; i++) if (id(obj(sp[i]).componentTypeId) === ORIGIN) h.spell[id(sp[i].componentId)] = true;
    }
    if (has(h.row, o)) return 'known';
    if (!has(ABS, a) || !has(h.spell, o)) return '';
    // the score its spells go by
    g = this.at('species');
    if (!g.pick) g.pick = {};
    g.pick.spells = ABS[a];
    return 'put';
  };
  S.featPick = function (h, label) {
    var a, l, m, o, k, n = 2;
    if (!h) {
      this.lose('pick', label, 'nofeat');
      return 'listed';
    }
    if (h.hidden || !h.o) return 'drop:hidden';
    o = h.o;
    a = clean(label);
    if (has(ABS, a)) {
      // a raise has its own row, and stands for one pick. anything else is the score its spells go by
      if (has(this.raises, h.id + ' ' + ABS[a]) && !has(h.up, a)) {
        h.up[a] = true;
        return 'known';
      }
      if (!o.pick) o.pick = {};
      o.pick.spells = ABS[a];
      return 'put';
    }
    l = has(ix.names.from, h.key) ? ix.names.from[h.key] : '';
    m = l ? inList([l], label.replace(/ ?\([^()]*points?\)$/i, '').replace(/^\d{1,2}: ?/, ''), true) : null;
    if (m) {
      into(o, 'options', m.key);
      return 'put';
    }
    if (!label) {
      this.lose('pick', '', 'unnamed', h.s);
      return 'listed';
    }
    if (!o.pick) o.pick = {};
    k = isIn(DAMAGE, a.replace(/ damage$/, '')) ? 'damage' : 'choice';
    if (k === 'damage') label = a.replace(/ damage$/, '');
    while (has(o.pick, k) && n < 50) k = k.split(':')[0] + ':' + n++;
    o.pick[k] = label;
    return 'put';
  };

  // the rows in modifiers

  S.collect = function () {
    var m = obj(this.d.modifiers), o = obj(this.d.options), k = ['race', 'class', 'background', 'feat'], i, j, ws;
    this.mods = {};
    this.modId = {};
    this.picked = {};
    this.optRows = [];
    this.slots = {};
    this.scored = {};
    for (i = 0; i < 4; i++) {
      ws = this.mods[k[i]] = this.track('modifier', m[k[i]], 1000);
      for (j = 0; j < ws.length; j++) if (id(ws[j].r.id)) this.modId[id(ws[j].r.id)] = ws[j];
      ws = this.track('option', o[k[i]], 1000);
      for (j = 0; j < ws.length; j++) {
        ws[j].from = k[i];
        this.optRows.push(ws[j]);
        if (id(obj(ws[j].r.definition).id)) this.picked[id(obj(ws[j].r.definition).id)] = ws[j].r;
      }
    }
    // each item has its own. this list has everything in the bag, worn or not
    ws = this.track('modifier', m.item, 5000);
    for (i = 0; i < ws.length; i++) ws[i].done = 'drop:bag';
    ws = this.track('modifier', m.condition, 1000);
    for (i = 0; i < ws.length; i++) ws[i].done = 'drop:condition';
  };

  S.trained = function (skill) {
    var k, i, w, x, hs;
    if (!this.has) {
      this.has = {};
      for (k in this.mods) for (i = 0; has(this.mods, k) && i < this.mods[k].length; i++) {
        w = this.mods[k][i];
        if (/^drop/.test(w.done) || w.r.type !== 'proficiency' || this.dropped(w.r, k)) continue;
        hs = k === 'feat' && has(this.holds, id(w.r.componentId)) ? this.holds[id(w.r.componentId)] : null;
        if (hs && hs.length === 1 && /^drop/.test(hs[0].w.done)) continue;
        x = what(w.r);
        if (x.word === 'skills') this.has[x.v] = true;
      }
    }
    return has(this.has, skill);
  };
  S.dropped = function (r, k) {
    var at;
    if (this.sometimes(r)) return 'drop:sometimes';
    if (what(r).is === 'choose') return 'drop:placeholder';
    if (k === 'race') return has(this.traits, id(r.componentId)) ? 'drop:swapped' : '';
    if (k !== 'class') return '';
    at = this.where(r);
    if (!at) return '';
    if (has(this.swapped, at.f.id) && !at.instead) return 'drop:swapped';
    if (this.above(at.f)) return 'drop:above';
    return !at.f.c.start && r.availableToMulticlass === false ? 'drop:second' : '';
  };

  S.modifiers = function () {
    var i, w, x, ws, h, hold, bg = false, alien = !has(this.c.background, 'key');
    ws = this.mods.background;
    for (i = 0; i < ws.length; i++) {
      w = ws[i];
      w.done = this.dropped(w.r, 'background');
      if (alien) this.maybe(w, 'background');
      if (w.done) continue;
      x = what(w.r);
      if (x.is === 'up') bg = true;
      this.plain(w, x, this.at('background'), 'background', name(obj(this.back).name) || 'Background', '', alien);
    }
    if (bg || this.back2024) {
      this.back2024 = true;
      this.say.push({say: 'backup'});
    }
    ws = this.mods.race;
    alien = !has(this.c.species, 'key');
    for (i = 0; i < ws.length; i++) {
      w = ws[i];
      w.done = this.dropped(w.r, 'race');
      if (alien) this.maybe(w, 'species');
      if (w.done) continue;
      x = what(w.r);
      if (x.is === 'up' && this.back2024) w.done = 'drop:background';
      else this.plain(w, x, this.at('species'), 'species', name(obj(this.d.race).fullName) || 'Species', '', alien);
    }
    ws = this.mods['class'];
    this.later = [];
    for (i = 0; i < ws.length; i++) this.classRow(ws[i]);
    this.lateRaises();
    ws = this.mods.feat;
    for (i = 0; i < ws.length; i++) {
      w = ws[i];
      w.done = this.dropped(w.r, 'feat');
      h = this.holder(w, ws);
      if (h && h.o && !h.hidden && !h.key && !/^drop/.test(h.w.done)) this.maybe(w, h.s);
      if (w.done) continue;
      x = what(w.r);
      if (!h || !h.o) {
        // what a feat above the level gives waits with it
        w.done = h ? 'drop:hidden' : 'listed';
        if (!h) this.lose('bonus', title(low(w.r.subType)), 'nofeat');
      } else if (/^drop:above/.test(h.w.done)) w.done = 'drop:above';
      else {
        hold = h.hidden && h.s === 'background' ? 'background' : h.s || 'typed';
        this.plain(w, x, h.o, hold, h.name, h.key, !h.key && !h.hidden);
      }
    }
  };
  // a row of a species, a background or a feat. everything in it is kept, picked or not
  S.plain = function (w, x, o, from, why, of, alien) {
    if (x.is === 'up') {
      raise(o, x.a, x.n);
      w.done = 'put';
    } else if (x.is === 'word') {
      into(o, x.word, x.v);
      w.done = 'put';
    } else if (x.is === 'line' || x.is === 'per') this.line(w, x, why, of, this.level);
    else if (x.is === 'least') this.least(w, x, why, of);
    else this.rest(w, x, from, alien);
  };
  S.least = function (w, x, why, of) {
    var a = {to: x.a, least: x.n, why: name(why)};
    if (of) a.of = of;
    this.adds.push(a);
    w.done = 'put';
  };

  // the armor, weapons, tools and languages our data has for a class, its subclass and all that can be picked there
  S.kit = function (c) {
    var i, j, k, m, g, all, ls, w = ['armor', 'weapons', 'tools', 'languages'];
    function put(v) { for (var n = 0; isList(v) && n < v.length; n++) if (typeof v[n] === 'string') c.kit[clean(v[n])] = true; }
    if (c.kit) return c.kit;
    c.kit = {};
    put(has(ix.names.prof, c.k) ? ix.names.prof[c.k] : []);
    all = kids(c.k).concat(kids(c.sub));
    ls = this.every([c]);
    for (i = 0; i < ls.length; i++) all = all.concat(kids(ls[i]));
    for (i = 0; i < all.length; i++) for (j = -1; j < (all[i].more || []).length; j++) {
      g = obj((j < 0 ? all[i] : all[i].more[j]).gives);
      for (k = 0; k < 4; k++) {
        m = g[w[k]];
        put(isList(m) ? m : obj(m).fixed);
        // one of some, so which one is theirs to say
        if (k === 1 && obj(m).pick) c.kit.firearms = true;
      }
    }
    return c.kit;
  };
  S.inKit = function (x, f) {
    var i, k, g = x.word === 'tools' || x.word === 'weapons' ? one(ix.gear.name, clean(x.v)) : null;
    for (i = 0; i < this.cls.length; i++) {
      if (f && f.c.k !== this.cls[i].k) continue;
      k = this.kit(this.cls[i]);
      if (has(k, clean(x.v)) || g && has(k, clean(g[0]))) return true;
      if (x.word === 'weapons' && (has(k, 'firearms') || has(k, 'simple') && has(k, 'martial'))) return true;
    }
    return false;
  };

  S.classRow = function (w) {
    var r = w.r, at, f, x, picked = r.isGranted === false, own, alien, odd, s, o, i, all, hit, label, g, both;
    w.done = this.dropped(r, 'class');
    at = this.where(r);
    f = at && at.f;
    // a class or subclass we don't have: what it gives by itself is nowhere else
    own = !!f && (!f.c.k || f.sub && !f.c.sub);
    alien = own || !f && !has(this.opt, id(r.componentId));
    // a feature we don't have, in a class that we do
    odd = !!f && !own && !this.have(at);
    if (alien && !f || (own || odd) && !this.above(f)) this.maybe(w, f ? this.source(f) : '');
    if (w.done) return;
    x = what(r);
    if (low(r.type) === 'set' && low(r.subType) === 'subclass') {
      w.done = 'known';
      return;
    }
    if (x.is === 'up') {
      if (f && (picked || own || clean(f.name) === 'ability score improvement')) {
        raise(this.at(this.source(f)), x.a, x.n);
        w.done = 'put';
      } else if (!f && picked || f && !this.gives(f, 'scores')) this.later.push({w: w, x: x, c: f ? f.c : null});
      else w.done = f ? 'known' : (this.later.push({w: w, x: x, c: null}), '');
      return;
    }
    if (x.is !== 'word') {
      if (own && (x.is === 'line' || x.is === 'per')) this.line(w, x, f.name, '', f.c.lvl);
      else if (alien || !f && (x.is === 'line' || x.is === 'per')) this.rest(w, {is: x.is === 'text' || x.is === 'ac' || x.is === 'attack' ? x.is : 'other', t: low(r.subType)}, f ? this.source(f) : '', true);
      else if (odd && !this.renamed(f, r, x)) {
        w.done = 'listed';
        this.lose('bonus', tell(r), 'feature', at.instead ? '' : f.name);
      } else w.done = 'known';
      return;
    }
    if (!picked && !own) {
      // our class data has it. for skills and saves the numbers at the end say if not
      if (!isIn(['skills', 'expert', 'saves'], x.word)) {
        w.done = 'known';
        if (this.inKit(x, f)) return;
        s = f ? this.source(f) : 'typed';
        into(this.at(s), x.word, x.v);
        w.done = 'put';
        this.lose('bonus', x.word === 'weapons' || x.word === 'armor' ? title(low(r.subType)) : x.v, 'extra', s);
        return;
      }
      w.done = f ? 'known' : '';
      if (w.done) return;
    }
    if (f && !own) {
      // some of our lists have skills in them, and there it's a plain skill
      label = x.word === 'saves' ? keys(ABS)[pos(AB, x.v)] + ' saving throws' : x.v;
      all = this.ours(f, at.via);
      for (i = 0; i < all.length; i++) {
        hit = inList(lists(all[i]), label, false);
        if (!hit) continue;
        if (x.word !== 'expert') {
          o = this.at(this.source(f));
          if (!has(o, 'options')) o.options = [];
          o.options.push(hit.key);
        }
        w.done = x.word === 'expert' ? 'known' : 'put';
        return;
      }
    }
    s = f && !at.instead ? this.source(f) : f ? this.guess(x.word) || this.source(f) : this.guess(x.word);
    if (!s) {
      s = 'typed';
      this.lose('pick', x.v, 'where');
    }
    o = this.at(s);
    into(o, x.word, x.v);
    w.done = 'put';
    if (x.word === 'expert' && has(ix.skill, clean(x.v)) && !this.trained(x.v)) {
      // one row for both, when our feature says it brings the skill too
      all = f ? this.ours(f, '') : [];
      both = false;
      for (i = 0; i < all.length; i++) {
        g = obj(all[i].gives).skills;
        if (isObj(g) && g.twice || isIn(isList(g) ? g : obj(g).fixed || [], x.v)) both = true;
      }
      if (both) into(o, 'skills', x.v);
      else this.lose('pick', x.v, 'untrained', s);
    }
  };
  function pos(a, x) {
    for (var i = 0; i < a.length; i++) if (a[i] === x) return i;
    return -1;
  }
  S.gives = function (f, word) {
    for (var i = 0, all = this.ours(f, ''); i < all.length; i++) if (obj(all[i].gives)[word]) return true;
    return false;
  };
  function full(o) { return has(o, 'up') || !!(o.feats && o.feats.length); }
  S.lateRaises = function () {
    // a raise without a level goes on the oldest improvement that has nothing, or two of 1 would fill two
    var i, j, x, l, c, e, s, to = '', n = 0;
    for (i = 0; i < this.later.length; i++) {
      x = this.later[i];
      if (!to || n + x.x.n > 2) {
        to = '';
        n = 0;
        for (j = 0; j < this.cls.length && !to; j++) {
          c = this.cls[j];
          e = entry(c.k);
          if (!e || x.c && x.c !== c) continue;
          for (l = 0; l < e.asi.length && !to; l++) {
            s = c.k + ':' + e.asi[l];
            if (e.asi[l] <= c.lvl && !(has(this.c.got, s) && full(this.c.got[s]))) to = s;
          }
        }
        if (!to) to = 'typed';
      }
      raise(this.at(to), x.x.a, x.x.n);
      n += x.x.n;
      x.w.done = 'put';
      this.lose('raise', x.x.a, 'where', to);
    }
    for (i = 0; i < this.asi.length; i++) {
      x = this.where(this.asi[i].r);
      if (!x || this.above(x.f)) continue;
      s = this.source(x.f);
      n = 0;
      e = has(this.c.got, s) ? this.c.got[s].up : {};
      for (j = 0; j < 6; j++) if (has(e, AB[j])) n += e[AB[j]];
      if (n < 2) this.lose('raise', '', 'unread', s);
    }
  };

  // species and background

  S.species = function () {
    var r = obj(this.d.race), nums = [id(r.entityRaceId), id(r.baseRaceId)], full = name(r.fullName), names = [], known = [], hit = [], more = [], i, j, m, why, x;
    if (!full) full = name(r.baseRaceName) || name(r.baseName);
    if (!full) return;
    add(names, clean(full));
    if (name(r.subRaceShortName)) {
      add(names, clean(r.subRaceShortName));
      add(names, clean(name(r.subRaceShortName) + ' ' + name(r.baseRaceName)));
      add(names, clean(name(r.baseRaceName) + ' ' + name(r.subRaceShortName)));
    }
    for (i = 0; i < 2; i++) if (has(ix.species.num, nums[i])) for (j = 0; j < ix.species.num[nums[i]].length; j++) add(known, ix.species.num[nums[i]][j]);
    // the whole name counts most
    for (i = 0; i < names.length && !hit.length; i++) for (j = 0; j < known.length; j++) if (clean(known[j][2]) === names[i]) hit.push(known[j]);
    for (i = 0; i < names.length; i++) for (j = 0; has(ix.species.name, names[i]) && j < ix.species.name[names[i]].length; j++) add(more, ix.species.name[names[i]][j]);
    why = '';
    if (hit.length !== 1 && known.length === 1 && !more.length) {
      // a number that stands for one species only, and nothing has the name
      hit = known;
      why = 'other';
    }
    // a number we don't know and a name that only one has
    if (!hit.length && !known.length && more.length === 1) {
      hit = more;
      why = r.isHomebrew === true ? more[0][3] === 'PA' ? 'name' : 'copy' : 'name';
    }
    if (hit.length === 1) {
      m = hit[0];
      this.c.species = {name: m[2], key: m[1], book: m[3]};
      this.total = m[4];
      if (r.isSubRace === true && clean(m[2]) !== clean(full)) why = why || 'parent';
      if (this.is2024(r)) why = '2024';
      if (why) this.change('species', full, why, m[1]);
      return;
    }
    this.c.species = {name: full};
    if (!known.length && !more.length) return this.lose('species', full, 'unknown');
    for (i = 0; i < known.length; i++) add(more, known[i]);
    this.lose('species', full, 'several');
    x = [];
    for (i = 0; i < more.length; i++) x.push({key: more[i][1], name: more[i][2], book: more[i][3]});
    this.ask.push({id: 'species', is: 'species', name: full, may: x});
  };
  S.speciesUp = function () {
    // moved scores: nobody knows yet if the old ones stay in the list beside the new ones
    var up = has(this.c.got, 'species') ? this.c.got.species.up : null, i, n = 0;
    if (this.back2024) return;
    for (i = 0; i < 6; i++) if (has(up, AB[i])) n += up[AB[i]];
    if (up && (this.moved || n > (this.total === 6 ? 6 : this.total > 3 ? this.total : 3)) || this.total && n !== this.total) this.ask.push({id: 'up', is: 'up', up: copy(up || {}), n: n, want: this.total || 0});
  };
  S.background = function () {
    var b = obj(this.d.background), own = obj(b.customBackground), def = obj(b.definition), m, why;
    this.back = b.hasCustomBackground === true ? own : def;
    if (b.hasCustomBackground === true) {
      if (name(own.name)) this.c.background = {name: name(own.name), custom: 1};
      return;
    }
    if (!name(def.name)) return;
    m = named(def, 'backgrounds');
    if (!m) {
      this.c.background = {name: name(def.name)};
      return this.lose('background', def.name, 'unknown');
    }
    this.c.background = {name: m.r[2], key: m.r[1]};
    why = this.why(def, m.how, !m.r[0]);
    if (why) this.change('background', def.name, why, m.r[1]);
  };

  // scores and hit points

  S.six = function (v) {
    var out = [null, null, null, null, null, null], i;
    for (i = 0; isList(v) && i < v.length && i < 50; i++) if (isObj(v[i]) && whole(number(v[i].id), 1, 6)) out[number(v[i].id) - 1] = number(v[i].value);
    return out;
  };
  S.scores = function () {
    var base = this.six(this.d.stats), more = this.six(this.d.bonusStats), over = this.six(this.d.overrideStats), i, k, n = 0, sum = 0, how = '', all;
    for (i = 0; i < 6; i++) {
      if (whole(base[i], 1, 30)) {
        this.c.scores[AB[i]] = base[i];
        n++;
        sum += has(COST, base[i]) ? COST[base[i]] : 99;
      } else this.lose('score', AB[i], base[i] === null ? 'novalue' : isNum(base[i]) ? 'range' : 'unread');
      if (more[i]) {
        if (whole(more[i], -10, 10)) this.ask.push({id: 'bonus:' + AB[i], is: 'bonus', to: AB[i], n: more[i], may: FROM});
        else this.lose('score', AB[i], 'range');
      } else if (more[i] !== more[i]) this.lose('score', AB[i], 'unread');
      if (over[i]) {
        if (whole(over[i], 1, 30)) this.c.typed[AB[i]] = {n: over[i]};
        else this.lose('score', AB[i], 'range');
      } else if (over[i] !== over[i]) this.lose('score', AB[i], 'unread');
      if (!isNum(base[i])) base[i] = null;
    }
    if (!n) add(this.missing, 'stats');
    all = base.slice(0).sort(function (a, b) { return b - a; }).join();
    for (k in WAYS) if (has(WAYS, k) && WAYS[k] === all) how = k;
    if (n === 6 && sum === 27 && (!how || how === 'standard' && obj(this.d.configuration).abilityScoreType === 3)) how = 'buy';
    if (how) this.c.scores.how = how;
    else if (n === 6) this.ask.push({id: 'base', is: 'base', may: AB});
    this.base = {s: base, more: more, over: over};
  };
  S.points = function (k, lo, hi) {
    var n = number(this.d[k]);
    if (n === null || whole(n, lo, hi)) return n;
    this.lose('hp', {baseHitPoints: 'Base', bonusHitPoints: 'Bonus', overrideHitPoints: 'Typed over'}[k], isNum(n) ? 'range' : 'unread');
    return null;
  };
  S.hits = function () {
    var i, x, n = 0, e, die, base = this.points('baseHitPoints', -9999, 9999), bonus = this.points('bonusHitPoints', -99, 999) || 0;
    for (i = 0; i < this.cls.length; i++) {
      x = this.cls[i];
      e = entry(x.k);
      die = e ? e.hitDie : whole(x.die, 4, 12) ? x.die : NaN;
      n += i ? x.lvl * (die / 2 + 1) : die + (x.lvl - 1) * (die / 2 + 1);
    }
    // theirs has the levels past 20 in it, so it says nothing about the ones that are kept
    if (this.cut && n === n) base = n;
    this.hp = {base: base, fixed: n === n ? n : null, bonus: bonus, over: this.points('overrideHitPoints', 0, 999) || null, per: 0};
    if (bonus) this.adds.push({to: 'hp', add: bonus, why: 'Typed in on D&D Beyond'});
    if (this.hp.base === null && this.hp.over === null) this.say.push({say: 'nohp'});
  };
  // flying, swimming and the like say nothing about walking
  function walks(r) { return /speed/.test(low(r.subType)) && !/fly|swim|climb|burrow/.test(low(r.subType)); }
  S.speed = function () {
    var walk = obj(obj(obj(this.d.race).weightSpeeds).normal).walk, i, j, ws, all, moved = false, k;
    for (k in this.mods) for (i = 0; has(this.mods, k) && i < this.mods[k].length; i++) if (walks(this.mods[k][i].r) && !/^drop:(above|second|swapped)/.test(this.mods[k][i].done)) moved = true;
    for (i = 0; i < this.itemMods.length; i++) if (walks(this.itemMods[i].r) && this.itemMods[i].on) moved = true;
    for (i = 0; i < this.cls.length; i++) {
      all = kids(this.cls[i].k).concat(kids(this.cls[i].sub));
      for (j = 0; j < all.length; j++) {
        ws = [all[j]].concat(all[j].more || []);
        for (k = 0; k < ws.length; k++) if (ws[k].lvl <= this.cls[i].lvl && obj(ws[k].gives).speed && all[j].is === 'feat') moved = true;
      }
    }
    if (!moved && isList(this.d.customSpeeds) && this.d.customSpeeds.length) moved = true;
    if (!moved && whole(walk, 5, 200)) this.c.typed.speed = {n: walk};
    else this.say.push({say: 'speed'});
  };

  // spells

  S.spell = function (def, of) {
    var m = named(def, 'spells'), why;
    if (!m) {
      this.lose('spell', def.name, 'unknown', of);
      return '';
    }
    why = this.why(def, m.how, !m.r[0]);
    if (why) this.change('spell', def.name, why, m.r[1]);
    return m.r[1];
  };
  S.spells = function () {
    var rows = isList(this.d.classSpells) ? this.d.classSpells : [], i, j, ws, x, e, how, k, def, n, all, sp = obj(this.d.spells), kinds = ['class', 'race', 'background', 'feat'], w, p, o, at, hs;
    for (i = 0; i < rows.length && i < 40; i++) {
      if (!isObj(rows[i])) {
        this.broken++;
        continue;
      }
      ws = this.track('spell', rows[i].spells, 1000);
      x = has(this.byRow, id(rows[i].characterClassId)) ? this.byRow[id(rows[i].characterClassId)] : null;
      e = x && entry(x.k);
      how = x && entry(x.sub) && obj(entry(x.sub).cast).how || e && obj(e.cast).how || '';
      n = 0;
      all = true;
      if (x && !x.lvl) {
        for (j = 0; j < ws.length; j++) ws[j].done = 'drop:above';
        continue;
      }
      for (j = 0; j < ws.length; j++) {
        def = obj(ws[j].r.definition);
        if (!name(def.name) && !id(def.id)) {
          ws[j].done = 'listed';
          this.lose('spell', '', 'broken');
          continue;
        }
        if (ws[j].r.alwaysPrepared === true && x && (k = named(def, 'spells')) && has(this.always(x), k.r[1])) {
          ws[j].done = 'known';
          continue;
        }
        k = this.spell(def, x ? x.k : '');
        ws[j].done = k ? 'put' : 'listed';
        if (!k) continue;
        if (ws[j].r.alwaysPrepared === true && e) {
          // ours doesn't give it, so it's written down like a picked one
          into(this.at(x.k), 'spells', k);
          this.lose('spell', def.name, 'always', x.k);
          continue;
        }
        if (!e) {
          into(this.at('typed'), 'spells', k);
          this.lose('spell', def.name, 'where');
          continue;
        }
        if (def.level === 0 || how === 'known' || how === 'book' || !how) into(this.at(x.k), 'spells', k);
        if (def.level !== 0 && how === 'book') {
          n++;
          if (ws[j].r.prepared !== true) all = false;
        }
        if (def.level !== 0 && (how === 'prepared' || how === 'book') && ws[j].r.prepared === true) into(this.ready, x.k, k);
        if (def.level !== 0 && how === 'prepared' && ws[j].r.prepared !== true) ws[j].done = 'drop:notready';
      }
      if (n) this.say.push({say: 'book', n: n, sure: !all && n >= 6 + 2 * (x.lvl - 1)});
      if (ws.length && x && x.lvl > 1 && how === 'known') this.levelless = true;
    }
    for (i = 0; i < 4; i++) {
      ws = this.track('spell', sp[kinds[i]], 1000);
      for (j = 0; j < ws.length; j++) {
        w = ws[j];
        def = obj(w.r.definition);
        p = kinds[i] + ' ' + id(w.r.componentId) + ' ' + id(def.id);
        if (!has(this.spellPick, p) && this.brings(kinds[i], w, ws)) {
          // it comes with the feature, so it's in the data already
          w.done = 'known';
          continue;
        }
        at = kinds[i] === 'class' ? this.where(w.r) : null;
        if (at && this.above(at.f)) {
          w.done = 'drop:above';
          if (has(this.spellPick, p)) this.spellPick[p].done = w.done;
          continue;
        }
        k = this.spell(def, kinds[i] === 'race' ? 'species' : kinds[i]);
        w.done = k ? 'put' : 'listed';
        if (has(this.spellPick, p)) this.spellPick[p].done = w.done;
        if (k) this.spellTo(kinds[i], w, ws, k);
        // nothing else says that there's a feature we don't have
        if (at && k && !has(this.spellPick, p) && at.f.c.k && !(at.f.sub && !at.f.c.sub)) this.lose('spell', def.name, 'extra', this.source(at.f));
      }
    }
    ws = this.track('spell', sp.item, 1000);
    for (i = 0; i < ws.length; i++) {
      ws[i].done = 'drop:item';
      k = id(ws[i].r.componentId);
      if (!has(this.alien, k)) continue;
      ws[i].done = 'listed';
      this.lose('spell', obj(ws[i].r.definition).name, 'item', this.alien[k]);
    }
    // a pick without its row: the number is enough
    all = keys(this.spellPick);
    for (i = 0; i < all.length; i++) {
      w = this.spellPick[all[i]];
      if (w.done) continue;
      p = has(ix.spells.num, id(w.r.optionValue)) ? ix.spells.num[id(w.r.optionValue)][0] : null;
      w.done = p ? 'put' : 'listed';
      if (p) this.spellTo(all[i].split(' ')[0], w, [w], p[1]);
      else this.lose('spell', this.called(w.r), 'unknown');
    }
  };
  // the spells our data has for a class and its subclass
  S.always = function (x) {
    var i, j, all, ls;
    function put(v) {
      var k;
      if (typeof v === 'string') x.always[v] = true;
      else if (v && typeof v === 'object') for (k in v) if (has(v, k)) put(v[k]);
    }
    if (x.always) return x.always;
    x.always = {};
    all = [entry(x.sub)].concat(kids(x.k), kids(x.sub));
    ls = this.every([x]);
    for (i = 0; i < ls.length; i++) all = all.concat(kids(ls[i]));
    for (i = 0; i < all.length; i++) if (all[i] && (all[i].is !== 'sub' || all[i].key === x.sub)) {
      // the other subclasses hang on the class as well
      put(all[i].spells);
      for (j = -1; j < (all[i].more || []).length; j++) put(obj((j < 0 ? all[i] : all[i].more[j]).gives));
    }
    return x.always;
  };
  // is what gives a spell one of ours?
  S.brings = function (kind, w, ws) {
    var at, m;
    if (kind === 'race') return has(this.c.species, 'key');
    if (kind === 'background') return has(this.c.background, 'key');
    if (kind === 'feat') {
      at = this.holder(w, ws);
      return !!at && (!!at.key || at.hidden || /^drop/.test(at.w.done));
    }
    at = this.where(w.r);
    // an optional one that takes no other's place is in our data. one that does and has no class here is a hint, so its spell is said
    if (!at) return has(this.opt, id(w.r.componentId)) && !this.opt[id(w.r.componentId)];
    if (!at.f.c.k || at.f.sub && !at.f.c.sub) return false;
    if (this.have(at)) return true;
    // a list of spells has a name there and none here
    m = named(obj(w.r.definition), 'spells');
    return !!m && has(this.always(at.f.c), m.r[1]);
  };
  S.spellTo = function (kind, w, ws, k) {
    var o = null, at;
    if (kind === 'race') o = this.at('species');
    else if (kind === 'background') o = this.at('background');
    else if (kind === 'feat') o = obj(this.holder(w, ws)).o;
    else {
      at = this.where(w.r);
      if (at && this.above(at.f)) {
        w.done = 'drop:above';
        return;
      }
      if (at) o = this.at(this.source(at.f));
    }
    if (!o) {
      o = this.at('typed');
      this.lose('spell', k, 'where');
    }
    into(o, 'spells', k);
  };

  // things

  S.item = function (def, g) {
    // which of ours it is. gives why it's worth a line, or ''
    var full = name(def.name), w = clean(full), magic = id(def.entityTypeId) === MAGIC, r = null, how = '', m, kind, i, n = 0, base = name(def.type) || name(def.baseArmorName);
    if (magic && has(ix.items.num, id(def.id))) {
      r = ix.items.num[id(def.id)][0];
      how = 'num';
    }
    if (!r && (r = one(ix.items.name, w))) how = 'same';
    if (!r && magic && has(ix.items.num, id(def.groupedId))) {
      r = ix.items.num[id(def.groupedId)][0];
      how = 'form';
    }
    if (!r && has(ix.names.forms, clean(short(full)))) {
      r = one(ix.items.name, ix.names.forms[clean(short(full))]);
      how = 'form';
    }
    m = /^(.+), \+([1-3])$/.exec(full);
    if (!r && m && magic) {
      kind = low(def.filterType);
      kind = /ammunition|arrow|bolt|bullet|needle/.test(low(m[1])) ? 'Ammunition' : /shield/.test(low(m[1])) ? 'Shield' : kind === 'armor' ? 'Armor' : kind === 'weapon' ? 'Weapon' : '';
      r = kind ? one(ix.items.name, clean(kind + ', +' + m[2])) : null;
      how = 'form';
      base = base || m[1];
    }
    // plain things have no number of ours
    if (!r && !magic && (m = one(ix.gear.name, w) || one(ix.gear.name, clean(short(full))))) {
      g.plain = m[0];
      return this.is2024(def) ? '2024' : '';
    }
    m = clean(short(full));
    if (!r && m !== w && (r = one(ix.items.name, m))) {
      // "(greater)" isn't decoration when others of ours begin the same way
      for (i = 0; i < ix.items.rows.length; i++) if (clean(ix.items.rows[i][1]).indexOf(m + ' ') === 0) n++;
      if (n) r = null;
      how = 'short';
    }
    // "Something, 3rd Level [a spell]"
    m = clean(full.replace(/ ?\[[^\[\]]*\]?$/, '').replace(/,? \(?\d(st|nd|rd|th)[ -]level\)?$/i, ''));
    if (!r && m !== w && (r = one(ix.items.name, m))) how = 'short';
    if (!r && (m = one(ix.gear.name, w))) {
      g.plain = m[0];
      return this.is2024(def) ? '2024' : '';
    }
    if (!r) {
      g.name = full || 'A thing';
      if (def.magic === true && name(def.rarity)) g.rar = name(def.rarity).slice(0, 30);
      return 'unknown';
    }
    g.item = r[0];
    if (r[2] && name(def.rarity)) g.rar = name(def.rarity).slice(0, 30);
    if (how === 'form' && base && (isIn(['weapon', 'armor'], low(def.filterType)) || name(def.baseArmorName))) g.as = base;
    if ((how === 'form' || how === 'short') && clean(r[1]) !== w) g.name = full;
    if (this.is2024(def)) return '2024';
    return how === 'same' && def.isHomebrew === true ? 'copy' : how === 'num' || how === 'same' ? '' : how;
  };
  S.many = function (g, v, label) {
    v = number(v);
    if (whole(v, 0, 1e6)) {
      if (v !== 1) g.n = v;
    } else if (v !== null) this.lose('item', label, 'count');
  };
  S.gear = function () {
    var ws = this.track('item', this.d.inventory, 1000), own = {}, i, j, g, def, r, why, w, x, on, mods, worn = 1000, bag = 5000, n2024 = 0, is2024 = [], names = {}, v = isList(this.d.characterValues) ? this.d.characterValues : [], label, q;
    this.itemMods = [];
    this.alien = {};
    for (i = 0; i < v.length && i < 1000; i++) if (isObj(v[i]) && v[i].typeId === 8 && (!id(v[i].valueTypeId) || id(v[i].valueTypeId) === INBAG)) names[id(v[i].valueId)] = name(v[i].value);
    for (i = 0; i < ws.length; i++) {
      r = ws[i].r;
      def = obj(r.definition);
      if (!name(def.name) && !id(def.id)) {
        ws[i].done = 'listed';
        this.lose('item', '', 'broken');
        continue;
      }
      g = {id: 'g' + (this.c.gear.length + 1)};
      if (def.isCustomItem === true) {
        g.name = name(def.name);
        own[clean(def.name)] = true;
        why = '';
      } else why = this.item(def, g);
      ws[i].done = why === 'unknown' ? 'listed' : 'put';
      label = name(def.name);
      if (why === 'unknown') {
        this.lose('item', label, why);
        if (id(def.id)) this.alien[id(def.id)] = label;
      } else if (why === '2024') {
        n2024++;
        add(is2024, label);
      } else if (why) this.change('item', label, why, g.item);
      if (has(names, id(r.id)) && names[id(r.id)]) label = g.name = names[id(r.id)];
      if (r.equipped === true && def.canEquip === true) g.on = 1;
      if (r.isAttuned === true && def.canAttune === true) g.att = 1;
      this.many(g, r.quantity, label);
      this.c.gear.push(g);
      // one limit for all that's worn, or a bag full of bonuses takes a minute. what isn't worn costs less
      on = r.equipped === true;
      mods = this.track('modifier', def.grantedModifiers, Math.min(100, on ? worn : bag));
      if (on) worn -= mods.length;
      else bag -= mods.length;
      for (j = 0; j < mods.length; j++) {
        w = mods[j];
        on = r.equipped === true && !((w.r.requiresAttunement === true || def.canAttune === true) && r.isAttuned !== true);
        w.on = on;
        this.itemMods.push(w);
        x = what(w.r);
        if (!on) {
          w.done = 'drop:notworn';
          if (isIn(['up', 'least', 'line', 'per'], x.is) && !this.sometimes(w.r)) add(this.idle, label);
        } else if (this.sometimes(w.r)) {
          w.done = 'drop:sometimes';
          // a number of a thing of ours has to be said too, nothing on the page adds it up
          if (why === 'unknown' || isIn(['up', 'least', 'line', 'per'], x.is) || isIn(['skills', 'saves', 'expert'], x.word)) this.maybe(w, label);
        }
        else if (x.is === 'up') {
          this.adds.push({to: x.a, add: x.n, why: label, of: g.id});
          w.done = 'put';
        } else if (x.is === 'least') this.least(w, x, label, g.id);
        else if (x.is === 'line' || x.is === 'per') this.line(w, x, label, g.id, this.level);
        else if (x.is === 'word') {
          w.done = why === 'unknown' || isIn(['skills', 'saves', 'expert'], x.word) ? 'listed' : 'drop:text';
          if (w.done === 'listed') this.lose('bonus', x.v, 'item', label);
        } else {
          if (x.is === 'choose') w.done = 'drop:placeholder';
          else this.rest(w, x, label, why === 'unknown');
        }
      }
    }
    // the made-up ones stand in a list of their own, with one address in both
    ws = this.track('item', this.d.customItems, 1000);
    for (i = 0; i < ws.length; i++) {
      q = name(ws[i].r.name);
      if (!q || has(own, clean(q))) {
        ws[i].done = q ? 'known' : 'listed';
        if (!q) this.lose('item', '', 'broken');
        continue;
      }
      g = {id: 'g' + (this.c.gear.length + 1), name: q};
      this.many(g, ws[i].r.quantity, q);
      this.c.gear.push(g);
      ws[i].done = 'put';
    }
    if (n2024) this.say.push({say: 'items2024', n: n2024, names: is2024});
    if (this.idle.length) this.say.push({say: 'notworn', names: this.idle});
    x = obj(this.d.currencies);
    this.coins = {};
    v = ['cp', 'sp', 'ep', 'gp', 'pp'];
    for (i = 0; i < 5; i++) {
      q = number(x[v[i]]);
      if (whole(q, 1, 1e9)) this.coins[v[i]] = q;
      else if (q !== null && q !== 0) this.lose('coins', v[i], isNum(q) ? 'range' : 'unread');
    }
  };

  // numbers the player changed there

  S.values = function () {
    var ws = this.track('value', this.d.characterValues, 1000), i, r, t, n, s, a, bad = 0, k, more;
    for (i = 0; i < ws.length; i++) {
      r = ws[i].r;
      t = r.typeId;
      n = typeof r.value === 'string' && /^-?\d{1,4}$/.test(r.value) ? +r.value : r.value;
      s = whole(+id(r.valueId), 2, 19) ? SKILLS[+id(r.valueId) - 2] : '';
      a = whole(+id(r.valueId), 1, 6) ? AB[+id(r.valueId) - 1] : '';
      k = whole(n, -99, 999);
      ws[i].done = 'put';
      if (t === 8) ws[i].done = 'known';
      // a note on a thing, and how it's shown, what it costs or weighs. a note is never kept
      else if (isIn([9, 16, 18, 19, 20, 21, 22, 28, 29], t)) ws[i].done = 'drop:text';
      else if (r.value === null || r.value === undefined) ws[i].done = 'drop:open';
      else if (t === 1 && k) this.c.typed.ac = {n: n};
      else if ((t === 2 || t === 3) && k) this.adds.push({to: 'ac', add: n, why: 'Typed in on D&D Beyond'});
      else if (t === 23 && k && s) this.c.typed['skill:' + s] = {n: n};
      else if ((t === 24 || t === 25) && k && s) this.adds.push({to: 'skill:' + s, add: n, why: 'Typed in on D&D Beyond'});
      else if ((t === 39 || t === 40) && k && a) this.adds.push({to: 'save:' + a, add: n, why: 'Typed in on D&D Beyond'});
      else if (t === 26 && (n === 3 || n === 4) && s) {
        into(this.at('typed'), 'skills', s);
        if (n === 4) into(this.at('typed'), 'expert', s);
      } else if (t === 34 && n === 3 && id(r.valueTypeId) === TOOL) {
        // trained in a tool. the lists don't have the number of every one
        if (has(ix.names.tools, id(r.valueId))) into(this.at('typed'), 'tools', ix.names.tools[id(r.valueId)]);
        else {
          ws[i].done = 'listed';
          this.lose('training', '', 'unnamed');
        }
      } else {
        ws[i].done = 'listed';
        bad++;
      }
    }
    if (bad) this.lose('value', String(bad), 'unread');
    more = [['customActions', 'attack'], ['customProficiencies', 'training'], ['customSenses', 'sense'], ['customSpeeds', 'speed'], ['customDefenseAdjustments', 'defense'], ['creatures', 'creature']];
    for (i = 0; i < more.length; i++) {
      ws = this.track(more[i][1], this.d[more[i][0]], 200);
      for (n = 0; n < ws.length; n++) {
        ws[n].done = 'listed';
        this.lose(more[i][1], name(ws[n].r.name) || name(obj(ws[n].r.definition).name), 'noplace');
      }
    }
  };

  S.scoreAsks = function () {
    var i, x;
    for (i = 0; i < this.cls.length; i++) {
      x = this.cls[i];
      if (x.k === 'blood-hunter' && !this.scored.hemocraft) this.ask.push({id: 'hemocraft', is: 'score', may: ['int', 'wis']});
      if (x.sub === 'fighter/battle-master' && !this.scored.maneuver) this.ask.push({id: 'maneuver', is: 'score', may: ['str', 'dex']});
      if (x.k === 'artificer' && x.lvl > 1 && !this.infused()) this.say.push({say: 'infusions'});
    }
  };
  S.infused = function () {
    var g = keys(this.c.got), i, j, o;
    for (i = 0; i < g.length; i++) for (j = 0, o = this.c.got[g[i]].options || []; j < o.length; j++) if (/^infusion\//.test(o[j])) return true;
    return false;
  };

  // their numbers, added up from their rows and not from what we made of them

  S.theirs = function () {
    var out = {scores: {}, skills: [], expert: [], saves: [], level: this.level}, ws = this.itemMods.slice(0), k, i, x, w, a, at, sum = {}, least = {}, per = 0, lv, e, high = [];
    for (k in this.mods) if (has(this.mods, k)) ws = ws.concat(this.mods[k]);
    for (i = 0; i < 6; i++) sum[AB[i]] = this.base.s[i] === null ? NaN : this.base.s[i] + (this.base.more[i] || 0);
    for (i = 0; i < ws.length; i++) {
      w = ws[i];
      if (/^drop/.test(w.done) || this.sometimes(w.r)) continue;
      x = what(w.r);
      if (x.is === 'up') sum[x.a] += x.n;
      else if (x.is === 'least') least[x.a] = Math.max(least[x.a] || 0, x.n);
      else if (x.is === 'per') {
        at = this.where(w.r);
        lv = at ? at.f.c.lvl : this.level;
        per += x.n * lv;
      } else if (x.is === 'word' && has(out, x.word)) add(out[x.word], x.v);
    }
    for (i = 0; i < 6; i++) {
      a = AB[i];
      if (sum[a] > 20 && !this.base.over[i]) high.push(a);
      if (has(least, a) && least[a] > sum[a]) sum[a] = least[a];
      out.scores[a] = this.base.over[i] ? this.base.over[i] : sum[a] === sum[a] ? sum[a] : null;
    }
    // theirs stops at 20 or at what an item allows, and nobody has seen by which rule
    if (high.length) this.say.push({say: 'high', names: high});
    // a skill picked by hand
    x = obj(this.c.got.typed);
    for (i = 0; x.skills && i < x.skills.length; i++) add(out.skills, x.skills[i]);
    for (i = 0; x.expert && i < x.expert.length; i++) add(out.expert, x.expert[i]);
    // doubled is trained as well, also when only the doubling has a row
    for (i = 0; i < out.expert.length; i++) if (has(ix.skill, clean(out.expert[i]))) add(out.skills, out.expert[i]);
    e = out.scores.con;
    out.hp = this.hp.over !== null ? this.hp.over : this.hp.base === null || e === null ? null : this.hp.base + (Math.floor(e / 2) - 5) * this.level + per + this.hp.bonus;
    out.rolled = this.hp.over !== null || this.hp.base !== null && this.hp.base !== this.hp.fixed;
    return out;
  };

  S.count = function () {
    var out = {rows: this.all.length, put: 0, known: 0, listed: 0, drop: {}, broken: this.broken}, i, w, d;
    for (i = 0; i < this.all.length; i++) {
      w = this.all[i];
      if (!w.done) {
        // nothing above had a place for it
        w.done = 'listed';
        this.lose(w.kind === 'modifier' ? 'bonus' : w.kind, w.kind === 'modifier' ? title(low(w.r.subType)) : name(w.r.name) || name(obj(w.r.definition).name), 'unread');
      }
      d = w.done.split(':');
      if (d[0] === 'drop') out.drop[d[1]] = (has(out.drop, d[1]) ? out.drop[d[1]] : 0) + 1;
      else out[d[0]]++;
    }
    return out;
  };

  S.run = function () {
    var raw;
    this.parts();
    this.collect();
    this.classes();
    this.optional();
    this.labels();
    this.feats();
    this.background();
    this.species();
    this.scores();
    this.choices();
    this.gear();
    this.modifiers();
    this.speciesUp();
    this.hits();
    this.spells();
    this.values();
    this.scoreAsks();
    this.speed();
    if (/^[1-9]\d{0,11}$/.test(id(this.d.id))) this.c.ddb = 'https://www.dndbeyond.com/characters/' + id(this.d.id);
    if (this.late.length) this.say.push({say: 'picklevel', names: this.late});
    if (this.levelless) this.say.push({say: 'spelllevel'});
    if (!has(this.c.typed, 'ac')) this.say.push({say: 'ac'});
    if (this.missing.length) this.say.unshift({say: 'missing', names: this.missing});
    if (this.over.length) this.say.unshift({say: 'over', names: this.over});
    if (this.broken) this.say.push({say: 'broken', n: this.broken});
    raw = {c: this.c, ready: this.ready, coins: this.coins, their: this.theirs(), count: this.count()};
    raw.ask = [{id: 'kind', is: 'kind', may: ['pc', 'plan', 'tc'], pick: 'pc'}, {id: 'prestige', is: 'prestige'}].concat(this.ask);
    raw.left = this.left;
    raw.changed = this.changed;
    raw.say = this.say;
    raw.missing = this.missing;
    return raw;
  };

  // puts in what the player said and works the numbers out. what nobody answered stays as a line by hand or in got.typed

  function finish(raw, said, t) {
    var c = copy(raw.c), i, j, a, x, v, n, m, out, pres = whole(said.prestige, 0, 8) ? said.prestige : -1, their = raw.their, r, ask = copy(raw.ask), g, left, got, hp;
    function at(s) {
      if (!has(c.got, s)) c.got[s] = {};
      return c.got[s];
    }
    function from(s) {
      m = /^prestige:([48])$/.exec(s);
      if (m) pres = Math.max(pres, +m[1]);
      return at(s);
    }
    c.kind = isIn(['pc', 'plan', 'tc'], said.kind) ? said.kind : 'pc';
    for (i = 0; i < ask.length; i++) {
      a = ask[i];
      v = has(said, a.id) ? said[a.id] : null;
      a.said = v !== null;
      if (a.is === 'bonus') {
        n = a.n;
        x = typeof v === 'string' ? [[v, n]] : isList(v) ? v : [];
        for (j = 0; j < x.length; j++) {
          // a part can't be more than what's there
          if (!isList(x[j]) || !isIn(FROM, x[j][0]) || !whole(x[j][1], -10, 10) || !x[j][1] || Math.abs(n - x[j][1]) >= Math.abs(n)) continue;
          raise(from(x[j][0]), a.to, x[j][1]);
          n -= x[j][1];
        }
        if (n) c.adds.push({to: a.to, add: n, why: 'Typed in on D&D Beyond'});
        a.rest = n;
      } else if (a.is === 'feat') {
        g = isIn(FROM, v) ? from(v) : at('typed');
        if (!has(g, 'feats')) g.feats = [];
        g.feats.push(a.feat);
        a.said = isIn(FROM, v);
        delete a.feat;
      } else if (a.is === 'score') {
        a.said = isIn(a.may, v);
        if (!a.said) continue;
        g = at(a.id === 'hemocraft' ? 'blood-hunter:1' : 'fighter:3');
        if (!g.pick) g.pick = {};
        g.pick[a.id] = v;
      } else if (a.is === 'species') {
        a.said = false;
        for (j = 0; j < a.may.length; j++) if (a.may[j].key === v) {
          c.species = copy(a.may[j]);
          a.said = true;
        }
      } else if (a.is === 'up' && isObj(v)) {
        g = {};
        for (j = 0; j < 6; j++) if (has(v, AB[j]) && whole(v[AB[j]], -10, 10) && v[AB[j]]) g[AB[j]] = v[AB[j]];
        at('species').up = g;
      } else if (a.is === 'base' && isObj(v)) {
        for (j = 0; j < 6; j++) if (has(v, AB[j]) && whole(v[AB[j]], 1, 2) && c.scores[AB[j]] > v[AB[j]]) {
          c.scores[AB[j]] -= v[AB[j]];
          raise(at('start'), AB[j], v[AB[j]]);
        }
        x = way(c.scores);
        if (x) c.scores.how = x;
      }
    }
    if (pres >= 0) c.prestige = pres;
    got = {};
    x = keys(c.got);
    for (i = 0; i < x.length; i++) if (keys(c.got[x[i]]).length) got[x[i]] = c.got[x[i]];
    c.got = got;
    out = t.work(c, t.data, 0);
    // work.js adds up and the page puts what was typed over it. saw is what it was typed over
    if (their.rolled && whole(their.hp, 1, 999)) {
      c.typed.hp = {n: their.hp};
      if (isNum(out.hp)) c.typed.hp.saw = out.hp;
    }
    for (i = 0; i < SKILLS.length; i++) if (has(c.typed, 'skill:' + SKILLS[i]) && isNum(out.skills[SKILLS[i]])) c.typed['skill:' + SKILLS[i]].saw = out.skills[SKILLS[i]];
    hp = has(c.typed, 'hp') ? c.typed.hp.n : out.hp;
    for (i = 0; i < 6; i++) if (has(c.typed, AB[i])) c.typed[AB[i]].saw = sum(out.lines[AB[i]], 'Score you typed, with items');
    left = raw.left.slice(0);
    for (i = 0; i < ask.length; i++) if (ask[i].is === 'species' && ask[i].said) for (j = left.length - 1; j >= 0; j--) if (left[j].is === 'species' && left[j].why === 'several') left.splice(j, 1);
    c.came = {by: 'ddb', left: copy(left.slice(0, 300)), changed: copy(raw.changed.slice(0, 300))};
    if (isNum(t.now)) c.came.at = t.now;
    if (keys(raw.coins).length) c.came.coins = copy(raw.coins);
    r = {ok: true, c: c, ready: copy(raw.ready), came: came(c, raw.ready), changed: c.came.changed, left: c.came.left, ask: ask, say: copy(raw.say), missing: copy(raw.missing), numbers: {scores: out.scores, hp: hp, level: out.level, their: copy(their)}, differ: differ(out, their, hp), out: out, count: copy(raw.count), raw: raw};
    r.all = !r.left.length && !r.differ.length && !r.missing.length;
    for (i = 0; i < r.say.length; i++) if (r.say[i].say === 'over' || r.say[i].say === 'broken') r.all = false;
    for (i = 0; i < ask.length; i++) if (!ask[i].said && !ask[i].pick) r.all = false;
    return r;
  }
  function sum(line, but) {
    for (var i = 0, n = 0; i < line.length; i++) if (has(line[i], 'n') && line[i].say !== but) n += line[i].n || 0;
    return n;
  }
  function way(s) {
    var i, all = [], n = 0, k;
    for (i = 0; i < 6; i++) {
      if (!isNum(s[AB[i]])) return '';
      all.push(s[AB[i]]);
      n += has(COST, s[AB[i]]) ? COST[s[AB[i]]] : 99;
    }
    all = all.sort(function (a, b) { return b - a; }).join();
    for (k in WAYS) if (has(WAYS, k) && WAYS[k] === all) return k;
    return n === 27 ? 'buy' : '';
  }

  // what came in, for the top of the list. names and counts
  function came(c, ready) {
    var out = {name: c.name, classes: [], subs: [], species: c.species ? c.species.name : '', background: c.background ? c.background.name : '', feats: 0, options: 0, spells: 0, skills: 0, items: c.gear.length}, i, j, k, g, e, had = {};
    for (i = 0; i < c.levels.length; i++) {
      e = entry(c.levels[i][0]);
      out.classes.push([e ? e.name : '', c.levels[i][1]]);
    }
    for (k in c.subs) if (has(c.subs, k)) out.subs.push(entry(c.subs[k]).name);
    k = keys(c.got);
    for (i = 0; i < k.length; i++) {
      g = [c.got[k[i]]].concat(c.got[k[i]].feats || []);
      out.feats += g.length - 1;
      for (j = 0; j < g.length; j++) {
        out.options += (g[j].options || []).length;
        for (e = 0; g[j].spells && e < g[j].spells.length; e++) if (!has(had, 's ' + g[j].spells[e])) {
          had['s ' + g[j].spells[e]] = 1;
          out.spells++;
        }
        for (e = 0; g[j].skills && e < g[j].skills.length; e++) if (!has(had, 'k ' + g[j].skills[e])) {
          had['k ' + g[j].skills[e]] = 1;
          out.skills++;
        }
      }
    }
    // the prepared ones aren't in the character
    k = keys(ready);
    for (i = 0; i < k.length; i++) for (e = 0; e < ready[k[i]].length; e++) if (!has(had, 's ' + ready[k[i]][e])) {
      had['s ' + ready[k[i]][e]] = 1;
      out.spells++;
    }
    return out;
  }

  // trained against trained, not the totals: ours has things in them that aren't in their rows
  function differ(out, their, hp) {
    var rows = [], i, k, line, here = {skills: [], expert: [], saves: []}, j, w;
    for (i = 0; i < 6; i++) {
      k = AB[i];
      if (out.scores[k] !== their.scores[k]) rows.push({is: 'score', name: k, here: out.scores[k], there: their.scores[k]});
      line = out.lines['save:' + k];
      for (j = 0; j < line.length; j++) if (line[j].say === 'Proficiency bonus') here.saves.push(k);
    }
    for (i = 0; i < SKILLS.length; i++) {
      line = out.lines['skill:' + SKILLS[i]] || [];
      for (j = 0; j < line.length; j++) {
        if (line[j].say === 'Proficiency bonus' || line[j].say === 'Proficiency bonus, doubled') here.skills.push(SKILLS[i]);
        if (line[j].say === 'Proficiency bonus, doubled') here.expert.push(SKILLS[i]);
      }
    }
    w = {skills: SKILLS, expert: SKILLS, saves: AB};
    for (k in w) if (has(w, k)) for (i = 0; i < w[k].length; i++) if (isIn(here[k], w[k][i]) !== isIn(their[k], w[k][i])) rows.push({is: k, name: w[k][i], here: isIn(here[k], w[k][i]) ? 1 : 0, there: isIn(their[k], w[k][i]) ? 1 : 0});
    if (out.level !== their.level) rows.push({is: 'level', name: '', here: out.level, there: their.level});
    if (hp !== their.hp) rows.push({is: 'hp', name: '', here: hp, there: their.hp});
    return rows;
  }

  // text to data, or why not

  function find(text, parse) {
    var a, b, o, d, k, n = 0;
    if (typeof text !== 'string') return {no: 'other'};
    if (text.length > BIG) return {no: 'big'};
    if (/^\s*$/.test(text)) return {no: 'empty'};
    if (/^[\ufeff\s]*(<|bplist)/.test(text.slice(0, 200))) return {no: 'page'};
    if (text.length < 3000 && link(text).n) return {no: 'link'};
    a = text.indexOf('{');
    b = text.lastIndexOf('}');
    o = null;
    if (a >= 0 && b > a) try { o = parse(text.slice(a, b + 1)); } catch (e) { o = null; }
    if (!isObj(o)) return {no: a >= 0 && /"(classFeatures|classSpells|modifiers|bonusStats|racialTraits|inventory)"/.test(text) ? 'half' : 'other'};
    if (o.success === false || has(o, 'relay')) {
      k = id(o.relay);
      return {no: isIn(['private', 'gone', 'busy', 'big', 'down', 'bad'], k) ? k : 'refused'};
    }
    d = isObj(o.data) ? o.data : o;
    k = ['classes', 'stats', 'modifiers'];
    for (a = 0; a < 3; a++) if (a < 2 ? isList(d[k[a]]) && d[k[a]].length : isObj(d[k[a]])) n++;
    if (n === 3) return {d: d};
    if (isList(o.levels) || isObj(o.got) || isList(o.all)) return {no: 'ours'};
    return {no: n || isList(d.inventory) || isObj(d.race) ? 'broken' : 'other'};
  }

  function link(s) {
    var m;
    if (typeof s !== 'string') return {no: 'nolink'};
    s = s.slice(0, 3000);
    m = /(?:^|[\s<("'])(?:https?:\/\/)?(?:(?:www\.)?dndbeyond\.com|(?:www\.)?ddb\.ac)\/(?:[a-z]{2}\/)?(?:profile\/[^\/\s]{1,100}\/)?characters\/([1-9]\d{0,11})(?!\d)/i.exec(s) ||
      /(?:^|[\s<("'])(?:https?:\/\/)?character-service\.dndbeyond\.com\/character\/v\d{1,2}\/character\/([1-9]\d{0,11})(?!\d)/i.exec(s);
    if (m) return {n: m[1]};
    if (/#[cj]=/.test(s)) return {no: 'ours'};
    return {no: /(?:^|[\s<("'])(?:https?:\/\/)?(?:[a-z-]+\.)?(?:dndbeyond\.com|ddb\.ac)(?:[\/?#\s]|$)/i.test(s) ? 'notchar' : 'nolink'};
  }

  // t: parse (JSON.parse), data (the page's DATA), names (names.json), work (workOut), now. said: answers by the id of the question
  function read(text, t, said) {
    var f;
    try {
      f = find(text, t.parse);
      if (f.no) return f;
      index(t.data, t.names);
      return finish(new Read(f.d, t).run(), obj(said), t);
    } catch (e) { return {no: 'broken', why: String(e && e.message || e).slice(0, 200)}; }
  }
  // the same character again with other answers. the text isn't needed anymore
  function again(r, said, t) {
    try {
      index(t.data, t.names);
      return finish(r.raw, obj(said), t);
    } catch (e) { return {no: 'broken', why: String(e && e.message || e).slice(0, 200)}; }
  }

  return {read: read, again: again, link: link, version: 1};
})();
var NAMES = {
"classes":{"252717":["artificer"],"9":["barbarian"],"1":["bard"],"357975":["blood-hunter"],"2":["cleric"],"3":["druid"],"10":["fighter"],"11":["monk"],"4":["paladin"],"5":["ranger"],"12":["rogue"],"6":["sorcerer"],"7":["warlock"],"8":["wizard"],"2190875":["barbarian",1],"2190876":["bard",1],"2190877":["cleric",1],"2190878":["druid",1],"2190879":["fighter",1],"2190880":["monk",1],"2190881":["paladin",1],"2190882":["ranger",1],"2190883":["rogue",1],"2190884":["sorcerer",1],"2190885":["warlock",1],"2190886":["wizard",1],"2656866":["artificer",1]},
"subs":{"barbarian":{"path of the wild heart":"barbarian/totem-warrior"},"fighter":{"banneret":"fighter/purple-dragon-knight","purple dragon knight banneret":"fighter/purple-dragon-knight"},"monk":{"warrior of mercy":"monk/mercy","warrior of shadow":"monk/shadow","warrior of the elements":"monk/four-elements","warrior of the open hand":"monk/open-hand"},"ranger":{"beastmaster":"ranger/beast-master","gloom stalker conclave":"ranger/gloom-stalker","hunter conclave":"ranger/hunter","beast master conclave":"ranger/beast-master"},"sorcerer":{"aberrant sorcery":"sorcerer/aberrant-mind","clockwork sorcery":"sorcerer/clockwork-soul","draconic sorcery":"sorcerer/draconic-bloodline","wild magic sorcery":"sorcerer/wild-magic"},"warlock":{"archfey patron":"warlock/archfey","celestial patron":"warlock/celestial","fiend patron":"warlock/fiend","great old one patron":"warlock/great-old-one"},"wizard":{"abjurer":"wizard/abjuration","bladesinger":"wizard/bladesinging","diviner":"wizard/divination","evoker":"wizard/evocation","illusionist":"wizard/illusion"}},
"feats2024":{"speedy":"mobile"},
"from":{"fighting-initiate":"fighting-style","martial-adept":"maneuver","eldritch-adept":"invocation","metamagic-adept":"metamagic"},
"new":[145,146,148],
"pa":["artificer/animator","artificer/weaver","barbarian/draconic-scourge","barbarian/elemental-fury","bard/fate","bard/resonance","bard/shanties","blood-hunter/daywalker","blood-hunter/sacrifant","blood-hunter/scalebearer","blood-hunter/yokai-spirit","cleric/strength","cleric/time","cleric/water","cleric/wealth","druid/deepwoods","druid/dragon","druid/iron","fighter/bulwark","fighter/cerastes-warrior","fighter/valkyrie","monk/dancing-fist","monk/gun-kata","monk/righteous","paladin/gallantry","paladin/majesty","paladin/storms","ranger/echo-hunter","ranger/ravenguard","ranger/saddlemaster","rogue/echo-thief","rogue/trapmaster","rogue/vaultbreaker","sorcerer/frozen-heart","sorcerer/infernal-heritage","sorcerer/sanguine-heart","warlock/dragon","warlock/syndicate","wizard/improvisation","wizard/martial-magi"],
"prof":{"artificer":["light","medium","shield","simple","thieves-tools","artisans-tools/tinkers-tools"],"barbarian":["light","medium","shield","simple","martial"],"bard":["light","simple","crossbow-hand","longsword","rapier","shortsword"],"blood-hunter":["light","medium","shield","simple","martial","artisans-tools/alchemists-supplies"],"cleric":["light","medium","shield","simple"],"druid":["light","medium","shield","club","dagger","dart","javelin","mace","quarterstaff","scimitar","sickle","sling","spear","herbalism-kit"],"fighter":["light","medium","heavy","shield","simple","martial"],"monk":["simple","shortsword"],"paladin":["light","medium","heavy","shield","simple","martial"],"ranger":["light","medium","shield","simple","martial"],"rogue":["light","simple","crossbow-hand","longsword","rapier","shortsword","thieves-tools"],"sorcerer":["dagger","dart","sling","quarterstaff","crossbow-light"],"warlock":["light","simple"],"wizard":["dagger","dart","sling","quarterstaff","crossbow-light"]},
"aka":{"pact-boon/pact-of-the-blade":["pact weapon"],"pact-boon/pact-of-the-tome":["book of shadows"]},
"feats":[
[26817,"aberrant-dragonmark","Aberrant Dragonmark"],
[11,"actor","Actor"],
[1158422,"adept-of-the-black-robes","Adept of the Black Robes"],
[1158423,"adept-of-the-red-robes","Adept of the Red Robes"],
[1158424,"adept-of-the-white-robes","Adept of the White Robes"],
[12,"alert","Alert"],
[451312,"artificer-initiate","Artificer Initiate"],
[13,"athlete","Athlete"],
[80,"bountiful-luck","Bountiful Luck"],
[0,"brutal-attacker","Brutal Attacker"],
[1491728,"cartomancer","Cartomancer"],
[14,"charger","Charger"],
[451316,"chef","Chef"],
[0,"cosmopolitan","Cosmopolitan"],
[15,"crossbow-expert","Crossbow Expert"],
[1420447,"cruel","Cruel"],
[451347,"crusher","Crusher"],
[0,"dagger-master","Dagger Master"],
[16,"defensive-duelist","Defensive Duelist"],
[0,"deft-weapon-master","Deft Weapon Master"],
[1158425,"divinely-favored","Divinely Favored"],
[82,"dragon-fear","Dragon Fear"],
[84,"dragon-hide","Dragon Hide"],
[85,"drow-high-magic","Drow High Magic"],
[17,"dual-wielder","Dual Wielder"],
[18,"dungeon-delver","Dungeon Delver"],
[19,"durable","Durable"],
[87,"dwarven-fortitude","Dwarven Fortitude"],
[451339,"eldritch-adept","Eldritch Adept"],
[20,"elemental-adept","Elemental Adept"],
[89,"elven-accuracy","Elven Accuracy"],
[1405417,"ember-of-the-fire-giant","Ember of the Fire Giant"],
[90,"fade-away","Fade Away"],
[92,"fey-teleportation","Fey Teleportation"],
[451349,"fey-touched","Fey Touched"],
[451309,"fighting-initiate","Fighting Initiate"],
[16938,"firearm-specialist","Firearm Specialist"],
[94,"flames-of-phlegethos","Flames of Phlegethos"],
[1420448,"flash-recall","Flash Recall"],
[1405418,"fury-of-the-frost-giant","Fury of the Frost Giant"],
[766446,"gift-of-the-chromatic-dragon","Gift of the Chromatic Dragon"],
[0,"gift-of-the-dracolich","Gift of the Dracolich"],
[766450,"gift-of-the-gem-dragon","Gift of the Gem Dragon"],
[766454,"gift-of-the-metallic-dragon","Gift of the Metallic Dragon"],
[0,"gourmand","Gourmand"],
[10,"grappler","Grappler"],
[21,"great-weapon-master","Great Weapon Master"],
[1405419,"guile-of-the-cloud-giant","Guile of the Cloud Giant"],
[452830,"gunner","Gunner"],
[22,"healer","Healer"],
[23,"heavily-armored","Heavily Armored"],
[24,"heavy-armor-master","Heavy Armor Master"],
[93,"infernal-constitution","Infernal Constitution"],
[1158429,"initiate-of-high-sorcery","Initiate of High Sorcery"],
[25,"inspiring-leader","Inspiring Leader"],
[0,"keen-intellect","Keen Intellect"],
[26,"keen-mind","Keen Mind"],
[1405420,"keenness-of-the-stone-giant","Keenness of the Stone Giant"],
[1158430,"knight-of-the-crown","Knight of the Crown"],
[1158431,"knight-of-the-rose","Knight of the Rose"],
[1158432,"knight-of-the-sword","Knight of the Sword"],
[0,"light-armor-expert","Light Armor Expert"],
[27,"lightly-armored","Lightly Armored"],
[28,"linguist","Linguist"],
[29,"lucky","Lucky"],
[30,"mage-slayer","Mage Slayer"],
[31,"magic-initiate","Magic Initiate"],
[32,"martial-adept","Martial Adept"],
[0,"master-craftsman","Master Craftsman"],
[33,"medium-armor-master","Medium Armor Master"],
[452833,"metamagic-adept","Metamagic Adept"],
[0,"mighty","Mighty"],
[34,"mobile","Mobile"],
[35,"moderately-armored","Moderately Armored"],
[36,"mounted-combatant","Mounted Combatant"],
[1420449,"mystic-conflux","Mystic Conflux"],
[37,"observant","Observant"],
[91,"orcish-fury","Orcish Fury"],
[0,"peasant-weapon-master","Peasant Weapon Master"],
[0,"physician","Physician"],
[452845,"piercer","Piercer"],
[452849,"poisoner","Poisoner"],
[38,"polearm-master","Polearm Master"],
[88,"prodigy","Prodigy"],
[0,"psionic-adept","Psionic Adept"],
[1420450,"remarkable-recovery","Remarkable Recovery"],
[39,"resilient","Resilient"],
[27301,"revenant-blade","Revenant Blade"],
[40,"ritual-caster","Ritual Caster"],
[1405421,"rune-shaper","Rune Shaper"],
[52,"savage-attacker","Savage Attacker"],
[86,"second-chance","Second Chance"],
[41,"sentinel","Sentinel"],
[456446,"shadow-touched","Shadow Touched"],
[42,"sharpshooter","Sharpshooter"],
[43,"shield-master","Shield Master"],
[456476,"skill-expert","Skill Expert"],
[44,"skilled","Skilled"],
[45,"skulker","Skulker"],
[456474,"slasher","Slasher"],
[1405422,"soul-of-the-storm-giant","Soul of the Storm Giant"],
[374946,"spell-sniper","Spell Sniper"],
[1420451,"spelldriver","Spelldriver"],
[83,"squat-nimbleness","Squat Nimbleness"],
[1158433,"squire-of-solamnia","Squire of Solamnia"],
[1405429,"strike-of-the-giants","Strike of the Giants"],
[804992,"strixhaven-initiate","Strixhaven Initiate"],
[804993,"strixhaven-mascot","Strixhaven Mascot"],
[47,"svirfneblin-magic","Svirfneblin Magic"],
[48,"tavern-brawler","Tavern Brawler"],
[456458,"telekinetic","Telekinetic"],
[456465,"telepathic","Telepathic"],
[1420452,"thrown-arms-master","Thrown Arms Master"],
[49,"tough","Tough"],
[0,"toxicologist","Toxicologist"],
[0,"unyielding","Unyielding"],
[0,"vanguard-adept","Vanguard Adept"],
[1405430,"vigor-of-the-hill-giant","Vigor of the Hill Giant"],
[1420453,"vital-sacrifice","Vital Sacrifice"],
[50,"war-caster","War Caster"],
[51,"weapon-master","Weapon Master"],
[81,"wood-elf-magic","Wood Elf Magic"],
[0,"wrestler","Wrestler"]
],
"spells":[
[2367,"abi-dalzims-horrid-wilting","Abi-Dalzim's Horrid Wilting",["Horrid Wilting"]],
[2368,"absorb-elements","Absorb Elements"],
[1989,"acid-splash","Acid Splash"],
[0,"adnohrs-arsenal","Adnohr's Arsenal"],
[2369,"aganazzars-scorcher","Aganazzar's Scorcher"],
[1990,"aid","Aid"],
[1585025,"air-bubble","Air Bubble"],
[1991,"alarm","Alarm"],
[1992,"alter-self","Alter Self"],
[1993,"animal-friendship","Animal Friendship"],
[1994,"animal-messenger","Animal Messenger"],
[1995,"animal-shapes","Animal Shapes"],
[1996,"animate-dead","Animate Dead"],
[1997,"animate-objects","Animate Objects"],
[2158656,"antagonize","Antagonize"],
[1998,"antilife-shell","Antilife Shell"],
[1999,"antimagic-field","Antimagic Field"],
[2000,"antipathy-sympathy","Antipathy/Sympathy"],
[2001,"arcane-eye","Arcane Eye"],
[2358,"arcane-gate","Arcane Gate"],
[2003,"arcane-lock","Arcane Lock"],
[2310,"armor-of-agathys","Armor of Agathys"],
[2311,"arms-of-hadar","Arms of Hadar"],
[1183862,"ashardalons-stride","Ashardalon's Stride"],
[2006,"astral-projection","Astral Projection"],
[2007,"augury","Augury"],
[2342,"aura-of-life","Aura of Life"],
[2343,"aura-of-purity","Aura of Purity"],
[0,"aura-of-restraint","Aura of Restraint"],
[2333,"aura-of-vitality","Aura of Vitality"],
[2008,"awaken","Awaken"],
[2009,"bane","Bane"],
[2351,"banishing-smite","Banishing Smite"],
[2010,"banishment","Banishment"],
[2011,"barkskin","Barkskin"],
[2012,"beacon-of-hope","Beacon of Hope"],
[2370,"beast-bond","Beast Bond"],
[2325,"beast-sense","Beast Sense"],
[2013,"bestow-curse","Bestow Curse"],
[2002,"bigbys-hand","Bigby's Hand",["Arcane Hand"]],
[0,"binding-strike","Binding Strike"],
[2015,"blade-barrier","Blade Barrier"],
[654072,"blade-of-disaster","Blade of Disaster"],
[2307,"blade-ward","Blade Ward"],
[2016,"bless","Bless"],
[2017,"blight","Blight"],
[2334,"blinding-smite","Blinding Smite"],
[2018,"blindness-deafness","Blindness/Deafness"],
[2019,"blink","Blink"],
[2020,"blur","Blur"],
[2371,"bones-of-the-earth","Bones of the Earth"],
[2410,"booming-blade","Booming Blade"],
[1239802,"borrowed-knowledge","Borrowed Knowledge"],
[2326,"branding-smite","Branding Smite"],
[0,"buffeting-swoop","Buffeting Swoop"],
[2021,"burning-hands","Burning Hands"],
[2022,"call-lightning","Call Lightning"],
[2023,"calm-emotions","Calm Emotions"],
[2372,"catapult","Catapult"],
[14754,"catnap","Catnap"],
[14758,"cause-fear","Cause Fear"],
[14760,"ceremony","Ceremony"],
[2024,"chain-lightning","Chain Lightning"],
[14761,"chaos-bolt","Chaos Bolt"],
[14763,"charm-monster","Charm Monster"],
[2025,"charm-person","Charm Person"],
[2026,"chill-touch","Chill Touch"],
[2312,"chromatic-orb","Chromatic Orb"],
[2027,"circle-of-death","Circle of Death"],
[2353,"circle-of-power","Circle of Power"],
[2028,"clairvoyance","Clairvoyance"],
[0,"cleansing-light","Cleansing Light"],
[2029,"clone","Clone"],
[2327,"cloud-of-daggers","Cloud of Daggers"],
[2030,"cloudkill","Cloudkill"],
[2031,"color-spray","Color Spray"],
[2032,"command","Command"],
[2033,"commune","Commune"],
[2034,"commune-with-nature","Commune with Nature"],
[2313,"compelled-duel","Compelled Duel"],
[2035,"comprehend-languages","Comprehend Languages"],
[2036,"compulsion","Compulsion"],
[2037,"cone-of-cold","Cone of Cold"],
[2038,"confusion","Confusion"],
[2039,"conjure-animals","Conjure Animals"],
[2335,"conjure-barrage","Conjure Barrage"],
[2040,"conjure-celestial","Conjure Celestial"],
[2041,"conjure-elemental","Conjure Elemental"],
[2042,"conjure-fey","Conjure Fey"],
[2043,"conjure-minor-elementals","Conjure Minor Elementals"],
[2354,"conjure-volley","Conjure Volley"],
[2044,"conjure-woodland-beings","Conjure Woodland Beings"],
[2045,"contact-other-plane","Contact Other Plane"],
[2046,"contagion","Contagion"],
[2047,"contingency","Contingency"],
[2048,"continual-flame","Continual Flame"],
[0,"contract","Contract"],
[2374,"control-flames","Control Flames"],
[2049,"control-water","Control Water"],
[2050,"control-weather","Control Weather"],
[2375,"control-winds","Control Winds"],
[2328,"cordon-of-arrows","Cordon of Arrows"],
[2051,"counterspell","Counterspell"],
[2373,"create-bonfire","Create Bonfire"],
[2052,"create-food-and-water","Create Food and Water"],
[14765,"create-homunculus","Create Homunculus"],
[2053,"create-or-destroy-water","Create or Destroy Water",["Create Water","Destroy Water"]],
[1585026,"create-spelljamming-helm","Create Spelljamming Helm"],
[2054,"create-undead","Create Undead"],
[2055,"creation","Creation"],
[0,"crouton","Crouton"],
[2329,"crown-of-madness","Crown of Madness"],
[14827,"crown-of-stars","Crown of Stars"],
[2336,"crusaders-mantle","Crusader's Mantle"],
[2056,"cure-wounds","Cure Wounds"],
[2057,"dancing-lights","Dancing Lights"],
[14830,"danse-macabre","Danse Macabre"],
[416800,"dark-star","Dark Star"],
[2058,"darkness","Darkness"],
[2059,"darkvision","Darkvision"],
[0,"darlings-mind-coil","Darling's Mind Coil"],
[14831,"dawn","Dawn"],
[2060,"daylight","Daylight"],
[2061,"death-ward","Death Ward"],
[0,"deathlight-censer","Deathlight Censer"],
[2062,"delayed-blast-fireball","Delayed Blast Fireball"],
[2063,"demiplane","Demiplane"],
[2355,"destructive-wave","Destructive Wave"],
[2064,"detect-evil-and-good","Detect Evil and Good"],
[2065,"detect-magic","Detect Magic"],
[2066,"detect-poison-and-disease","Detect Poison and Disease"],
[2067,"detect-thoughts","Detect Thoughts"],
[2068,"dimension-door","Dimension Door",["Dim Door"]],
[2069,"disguise-self","Disguise Self"],
[2070,"disintegrate","Disintegrate"],
[2071,"dispel-evil-and-good","Dispel Evil and Good"],
[2072,"dispel-magic","Dispel Magic"],
[2314,"dissonant-whispers","Dissonant Whispers"],
[188092,"distort-value","Distort Value"],
[2073,"divination","Divination"],
[2074,"divine-favor","Divine Favor"],
[2075,"divine-word","Divine Word"],
[2076,"dominate-beast","Dominate Beast"],
[2077,"dominate-monster","Dominate Monster"],
[2078,"dominate-person","Dominate Person"],
[1183863,"draconic-transformation","Draconic Transformation"],
[14832,"dragons-breath","Dragon's Breath"],
[2158,"drawmijs-instant-summons","Drawmij's Instant Summons",["Instant Summons"]],
[2079,"dream","Dream"],
[717915,"dream-of-the-blue-veil","Dream of the Blue Veil"],
[14834,"druid-grove","Druid Grove"],
[2080,"druidcraft","Druidcraft"],
[2376,"dust-devil","Dust Devil"],
[0,"earth-spear","Earth Spear"],
[2378,"earth-tremor","Earth Tremor"],
[2377,"earthbind","Earthbind"],
[2081,"earthquake","Earthquake"],
[2082,"eldritch-blast","Eldritch Blast"],
[2379,"elemental-bane","Elemental Bane"],
[2337,"elemental-weapon","Elemental Weapon"],
[83532,"encode-thoughts","Encode Thoughts"],
[14836,"enemies-abound","Enemies Abound"],
[14869,"enervation","Enervation"],
[2083,"enhance-ability","Enhance Ability"],
[2084,"enlarge-reduce","Enlarge/Reduce"],
[2315,"ensnaring-strike","Ensnaring Strike"],
[0,"enspell","Enspell"],
[2085,"entangle","Entangle"],
[2086,"enthrall","Enthrall"],
[2380,"erupting-earth","Erupting Earth"],
[2087,"etherealness","Etherealness"],
[2014,"evards-black-tentacles","Evard's Black Tentacles",["Black Tentacles"]],
[2088,"expeditious-retreat","Expeditious Retreat"],
[2089,"eyebite","Eyebite"],
[2090,"fabricate","Fabricate"],
[2091,"faerie-fire","Faerie Fire"],
[2093,"false-life","False Life"],
[14870,"far-step","Far Step"],
[188104,"fast-friends","Fast Friends"],
[2094,"fear","Fear"],
[2095,"feather-fall","Feather Fall",["Featherfall"]],
[2096,"feeblemind","Feeblemind"],
[2338,"feign-death","Feign Death"],
[2097,"find-familiar","Find Familiar"],
[14871,"find-greater-steed","Find Greater Steed"],
[2098,"find-steed","Find Steed"],
[2099,"find-the-path","Find the Path"],
[2100,"find-traps","Find Traps"],
[2101,"finger-of-death","Finger of Death"],
[0,"finnians-frivolous-filibuster","Finnian's Frivolous Filibuster"],
[2103,"fire-bolt","Fire Bolt",["Firebolt"]],
[2104,"fire-shield","Fire Shield"],
[2105,"fire-storm","Fire Storm"],
[2102,"fireball","Fireball"],
[1183864,"fizbans-platinum-shield","Fizban's Platinum Shield"],
[2381,"flame-arrows","Flame Arrows"],
[2106,"flame-blade","Flame Blade"],
[2107,"flame-strike","Flame Strike"],
[2108,"flaming-sphere","Flaming Sphere"],
[2109,"flesh-to-stone","Flesh to Stone"],
[2111,"fly","Fly"],
[2112,"fog-cloud","Fog Cloud"],
[2113,"forbiddance","Forbiddance"],
[2114,"forcecage","Forcecage"],
[2115,"foresight","Foresight"],
[176232,"fortunes-favor","Fortune's Favor"],
[2116,"freedom-of-movement","Freedom of Movement"],
[1343136,"freedom-of-the-waves","Freedom of the Waves"],
[1343171,"freedom-of-the-winds","Freedom of the Winds"],
[2308,"friends","Friends"],
[2382,"frostbite","Frostbite"],
[0,"frostfire","Frostfire"],
[2118,"gaseous-form","Gaseous Form"],
[2119,"gate","Gate"],
[0,"gazs-arcane-rebuttal","Gaz's Arcane Rebuttal"],
[2120,"geas","Geas"],
[2121,"gentle-repose","Gentle Repose"],
[2122,"giant-insect","Giant Insect"],
[176233,"gift-of-alacrity","Gift of Alacrity"],
[188118,"gift-of-gab","Gift of Gab"],
[0,"glacial-waltz","Glacial Waltz"],
[2123,"glibness","Glibness"],
[2124,"globe-of-invulnerability","Globe of Invulnerability"],
[2125,"glyph-of-warding","Glyph of Warding"],
[2126,"goodberry","Goodberry"],
[2345,"grasping-vine","Grasping Vine"],
[416801,"gravity-fissure","Gravity Fissure"],
[416802,"gravity-sinkhole","Gravity Sinkhole"],
[2127,"grease","Grease"],
[2128,"greater-invisibility","Greater Invisibility"],
[2129,"greater-restoration","Greater Restoration"],
[2411,"green-flame-blade","Green-Flame Blade"],
[2130,"guardian-of-faith","Guardian of Faith"],
[14872,"guardian-of-nature","Guardian of Nature"],
[0,"guarding-step","Guarding Step"],
[2131,"guards-and-wards","Guards and Wards"],
[2132,"guidance","Guidance"],
[2133,"guiding-bolt","Guiding Bolt"],
[2383,"gust","Gust"],
[2134,"gust-of-wind","Gust of Wind"],
[2316,"hail-of-thorns","Hail of Thorns"],
[2135,"hallow","Hallow"],
[2136,"hallucinatory-terrain","Hallucinatory Terrain"],
[2137,"harm","Harm"],
[2138,"haste","Haste"],
[2139,"heal","Heal"],
[14873,"healing-spirit","Healing Spirit"],
[2140,"healing-word","Healing Word"],
[2141,"heat-metal","Heat Metal"],
[2142,"hellish-rebuke","Hellish Rebuke"],
[2143,"heroes-feast","Heroes' Feast"],
[2144,"heroism","Heroism"],
[2317,"hex","Hex"],
[2146,"hold-monster","Hold Monster"],
[2147,"hold-person","Hold Person"],
[2148,"holy-aura","Holy Aura"],
[14874,"holy-weapon","Holy Weapon"],
[2339,"hunger-of-hadar","Hunger of Hadar"],
[2149,"hunters-mark","Hunter's Mark"],
[2150,"hypnotic-pattern","Hypnotic Pattern"],
[2384,"ice-knife","Ice Knife"],
[2151,"ice-storm","Ice Storm"],
[2152,"identify","Identify"],
[14876,"illusory-dragon","Illusory Dragon"],
[2153,"illusory-script","Illusory Script"],
[2385,"immolation","Immolation"],
[416803,"immovable-object","Immovable Object"],
[2154,"imprisonment","Imprisonment"],
[2155,"incendiary-cloud","Incendiary Cloud"],
[188121,"incite-greed","Incite Greed"],
[14877,"infernal-calling","Infernal Calling"],
[14878,"infestation","Infestation"],
[2156,"inflict-wounds","Inflict Wounds"],
[2157,"insect-plague","Insect Plague"],
[718549,"intellect-fortress","Intellect Fortress"],
[0,"intuition","Intuition"],
[2386,"investiture-of-flame","Investiture of Flame"],
[2387,"investiture-of-ice","Investiture of Ice"],
[2388,"investiture-of-stone","Investiture of Stone"],
[2389,"investiture-of-wind","Investiture of Wind"],
[2159,"invisibility","Invisibility"],
[14879,"invulnerability","Invulnerability"],
[0,"istfans-azure-benediction","Istfan's Azure Benediction"],
[188126,"jims-glowing-coin","Jim's Glowing Coin"],
[188129,"jims-magic-missile","Jim's Magic Missile"],
[2161,"jump","Jump"],
[0,"karlels-magic-needle","Karlel's Magic Needle"],
[1239803,"kinetic-jaunt","Kinetic Jaunt"],
[2162,"knock","Knock"],
[2163,"legend-lore","Legend Lore"],
[2240,"leomunds-secret-chest","Leomund's Secret Chest",["Secret Chest"]],
[2280,"leomunds-tiny-hut","Leomund's Tiny Hut",["Tiny Hut"]],
[0,"lesser-regenerate","Lesser Regenerate"],
[2164,"lesser-restoration","Lesser Restoration"],
[2165,"levitate","Levitate"],
[14880,"life-transference","Life Transference"],
[2166,"light","Light"],
[2341,"lightning-arrow","Lightning Arrow"],
[2167,"lightning-bolt","Lightning Bolt"],
[2412,"lightning-lure","Lightning Lure"],
[2168,"locate-animals-or-plants","Locate Animals or Plants"],
[2169,"locate-creature","Locate Creature"],
[2170,"locate-object","Locate Object"],
[2171,"longstrider","Longstrider"],
[14881,"maddening-darkness","Maddening Darkness"],
[2390,"maelstrom","Maelstrom"],
[2172,"mage-armor","Mage Armor"],
[2173,"mage-hand","Mage Hand"],
[2174,"magic-circle","Magic Circle"],
[2175,"magic-jar","Magic Jar"],
[2176,"magic-missile","Magic Missile"],
[2177,"magic-mouth","Magic Mouth"],
[2391,"magic-stone","Magic Stone"],
[2178,"magic-weapon","Magic Weapon"],
[416804,"magnify-gravity","Magnify Gravity"],
[2180,"major-image","Major Image"],
[2181,"mass-cure-wounds","Mass Cure Wounds"],
[2182,"mass-heal","Mass Heal"],
[2183,"mass-healing-word","Mass Healing Word"],
[14882,"mass-polymorph","Mass Polymorph"],
[2184,"mass-suggestion","Mass Suggestion"],
[2392,"maximilians-earthen-grasp","Maximilian's Earthen Grasp",["Earthen Grasp"]],
[2185,"maze","Maze"],
[2186,"meld-into-stone","Meld into Stone"],
[1988,"melfs-acid-arrow","Melf's Acid Arrow",["Acid Arrow"]],
[2393,"melfs-minute-meteors","Melf's Minute Meteors",["Minute Meteors"]],
[2187,"mending","Mending"],
[14883,"mental-prison","Mental Prison"],
[2188,"message","Message"],
[0,"metallic-dragons-breath","Metallic Dragon's Breath"],
[2189,"meteor-swarm","Meteor Swarm"],
[14474,"mighty-fortress","Mighty Fortress"],
[0,"mimics-metamorphosis","Mimic's Metamorphosis"],
[2190,"mind-blank","Mind Blank"],
[0,"mind-extension","Mind Extension"],
[718568,"mind-sliver","Mind Sliver"],
[14482,"mind-spike","Mind Spike"],
[2191,"minor-illusion","Minor Illusion"],
[2192,"mirage-arcane","Mirage Arcane"],
[2193,"mirror-image","Mirror Image"],
[2194,"mislead","Mislead"],
[2195,"misty-step","Misty Step"],
[2196,"modify-memory","Modify Memory"],
[2394,"mold-earth","Mold Earth"],
[2197,"moonbeam","Moonbeam"],
[2092,"mordenkainens-faithful-hound","Mordenkainen's Faithful Hound",["Faithful Hound"]],
[2179,"mordenkainens-magnificent-mansion","Mordenkainen's Magnificent Mansion",["Magnificent Mansion"]],
[2216,"mordenkainens-private-sanctum","Mordenkainen's Private Sanctum",["Private Sanctum"]],
[2004,"mordenkainens-sword","Mordenkainen's Sword",["Arcane Sword"]],
[188142,"motivational-speech","Motivational Speech"],
[2198,"move-earth","Move Earth"],
[0,"muffling-strike","Muffling Strike"],
[1183865,"nathairs-mischief","Nathair's Mischief"],
[14519,"negative-energy-flood","Negative Energy Flood"],
[2199,"nondetection","Nondetection"],
[2005,"nystuls-magic-aura","Nystul's Magic Aura",["Arcanist's Magic Aura"]],
[2117,"otilukes-freezing-sphere","Otiluke's Freezing Sphere",["Freezing Sphere"]],
[2230,"otilukes-resilient-sphere","Otiluke's Resilient Sphere",["Resilient Sphere"]],
[2160,"ottos-irresistible-dance","Otto's Irresistible Dance",["Irresistible Dance"]],
[2201,"pass-without-trace","Pass without Trace",["PWT"]],
[2200,"passwall","Passwall"],
[0,"pendragon-barrage","Pendragon Barrage"],
[2332,"phantasmal-force","Phantasmal Force"],
[2202,"phantasmal-killer","Phantasmal Killer"],
[2203,"phantom-steed","Phantom Steed"],
[2204,"planar-ally","Planar Ally"],
[2205,"planar-binding","Planar Binding"],
[2206,"plane-shift","Plane Shift"],
[2207,"plant-growth","Plant Growth"],
[2208,"poison-spray","Poison Spray"],
[2209,"polymorph","Polymorph"],
[2366,"power-word-heal","Power Word Heal"],
[2210,"power-word-kill","Power Word Kill"],
[14520,"power-word-pain","Power Word Pain"],
[2211,"power-word-stun","Power Word Stun"],
[2212,"prayer-of-healing","Prayer of Healing"],
[2213,"prestidigitation","Prestidigitation"],
[14558,"primal-savagery","Primal Savagery"],
[2395,"primordial-ward","Primordial Ward"],
[2214,"prismatic-spray","Prismatic Spray"],
[2215,"prismatic-wall","Prismatic Wall"],
[2217,"produce-flame","Produce Flame"],
[2218,"programmed-illusion","Programmed Illusion"],
[2219,"project-image","Project Image"],
[2220,"protection-from-energy","Protection from Energy"],
[2221,"protection-from-evil-and-good","Protection from Evil and Good"],
[2222,"protection-from-poison","Protection from Poison"],
[0,"psiomancy","Psiomancy"],
[14592,"psychic-scream","Psychic Scream"],
[416805,"pulse-wave","Pulse Wave"],
[2223,"purify-food-and-drink","Purify Food and Drink"],
[2396,"pyrotechnics","Pyrotechnics"],
[2224,"raise-dead","Raise Dead"],
[2274,"rarys-telepathic-bond","Rary's Telepathic Bond",["Telepathic Bond"]],
[1183866,"raulothims-psychic-lance","Raulothim's Psychic Lance"],
[416806,"ravenous-void","Ravenous Void"],
[2225,"ray-of-enfeeblement","Ray of Enfeeblement"],
[2226,"ray-of-frost","Ray of Frost"],
[2318,"ray-of-sickness","Ray of Sickness"],
[416807,"reality-break","Reality Break"],
[2227,"regenerate","Regenerate"],
[0,"regulate-temperature","Regulate Temperature"],
[2228,"reincarnate","Reincarnate"],
[2229,"remove-curse","Remove Curse"],
[2231,"resistance","Resistance"],
[2232,"resurrection","Resurrection"],
[2233,"reverse-gravity","Reverse Gravity"],
[2234,"revivify","Revivify"],
[1183867,"rimes-binding-ice","Rime's Binding Ice"],
[0,"rock-fang","Rock Fang"],
[2235,"rope-trick","Rope Trick"],
[2236,"sacred-flame","Sacred Flame"],
[2237,"sanctuary","Sanctuary"],
[416808,"sapping-sting","Sapping Sting"],
[14593,"scatter","Scatter"],
[2238,"scorching-ray","Scorching Ray"],
[2239,"scrying","Scrying"],
[2319,"searing-smite","Searing Smite"],
[2242,"see-invisibility","See Invisibility"],
[2241,"seeming","Seeming"],
[2243,"sending","Sending"],
[0,"sense-weakness","Sense Weakness"],
[2244,"sequester","Sequester"],
[14595,"shadow-blade","Shadow Blade"],
[14596,"shadow-of-moil","Shadow of Moil"],
[2397,"shape-water","Shape Water"],
[2245,"shapechange","Shapechange"],
[2246,"shatter","Shatter"],
[2247,"shield","Shield"],
[2248,"shield-of-faith","Shield of Faith"],
[2249,"shillelagh","Shillelagh"],
[2250,"shocking-grasp","Shocking Grasp"],
[14597,"sickening-radiance","Sickening Radiance"],
[2251,"silence","Silence"],
[2252,"silent-image","Silent Image"],
[1239804,"silvery-barbs","Silvery Barbs"],
[2253,"simulacrum","Simulacrum"],
[14599,"skill-empowerment","Skill Empowerment"],
[2398,"skywrite","Skywrite"],
[2254,"sleep","Sleep"],
[2255,"sleet-storm","Sleet Storm"],
[2256,"slow","Slow"],
[14600,"snare","Snare"],
[2399,"snillocs-snowball-swarm","Snilloc's Snowball Swarm",["Snowball Swarm"]],
[0,"song-of-chills","Song of Chills"],
[14601,"soul-cage","Soul Cage"],
[0,"soul-harrow","Soul Harrow"],
[2257,"spare-the-dying","Spare the Dying"],
[2258,"speak-with-animals","Speak with Animals"],
[2259,"speak-with-dead","Speak with Dead"],
[2260,"speak-with-plants","Speak with Plants"],
[2261,"spider-climb","Spider Climb"],
[2262,"spike-growth","Spike Growth"],
[2264,"spirit-guardians","Spirit Guardians"],
[2158657,"spirit-of-death","Spirit of Death"],
[718581,"spirit-shroud","Spirit Shroud"],
[2263,"spiritual-weapon","Spiritual Weapon"],
[2158658,"spray-of-cards","Spray of Cards"],
[2350,"staggering-smite","Staggering Smite"],
[14602,"steel-wind-strike","Steel Wind Strike"],
[2265,"stinking-cloud","Stinking Cloud"],
[0,"stone-bullet","Stone Bullet"],
[2267,"stone-shape","Stone Shape"],
[2266,"stoneskin","Stoneskin"],
[2268,"storm-of-vengeance","Storm of Vengeance"],
[2400,"storm-sphere","Storm Sphere"],
[2269,"suggestion","Suggestion"],
[718613,"summon-aberration","Summon Aberration"],
[721187,"summon-beast","Summon Beast"],
[721194,"summon-celestial","Summon Celestial"],
[721195,"summon-construct","Summon Construct"],
[1183868,"summon-draconic-spirit","Summon Draconic Spirit"],
[721199,"summon-elemental","Summon Elemental"],
[721204,"summon-fey","Summon Fey"],
[719934,"summon-fiend","Summon Fiend"],
[14603,"summon-greater-demon","Summon Greater Demon"],
[14604,"summon-lesser-demons","Summon Lesser Demons"],
[719948,"summon-shadowspawn","Summon Shadowspawn"],
[719951,"summon-undead","Summon Undead"],
[2270,"sunbeam","Sunbeam"],
[2271,"sunburst","Sunburst"],
[0,"sundering-swipe","Sundering Swipe"],
[2357,"swift-quiver","Swift Quiver"],
[2413,"sword-burst","Sword Burst"],
[2272,"symbol","Symbol"],
[14605,"synaptic-static","Synaptic Static"],
[719953,"tashas-caustic-brew","Tasha's Caustic Brew",["Caustic Brew"]],
[2145,"tashas-hideous-laughter","Tasha's Hideous Laughter",["Hideous Laughter"]],
[719959,"tashas-mind-whip","Tasha's Mind Whip",["Mind Whip"]],
[719961,"tashas-otherworldly-guise","Tasha's Otherworldly Guise",["Otherworldly Guise"]],
[2273,"telekinesis","Telekinesis"],
[2364,"telepathy","Telepathy"],
[2275,"teleport","Teleport"],
[2276,"teleportation-circle","Teleportation Circle",["Teleport Circle"]],
[14606,"temple-of-the-gods","Temple of the Gods"],
[416809,"temporal-shunt","Temporal Shunt"],
[2110,"tensers-floating-disk","Tenser's Floating Disk",["Floating Disk","Floating Disc"]],
[14612,"tensers-transformation","Tenser's Transformation"],
[416810,"tether-essence","Tether Essence"],
[2277,"thaumaturgy","Thaumaturgy"],
[2309,"thorn-whip","Thorn Whip"],
[14613,"thunder-step","Thunder Step"],
[2401,"thunderclap","Thunderclap"],
[2322,"thunderous-smite","Thunderous Smite"],
[2278,"thunderwave","Thunderwave"],
[2402,"tidal-wave","Tidal Wave"],
[416811,"time-ravage","Time Ravage"],
[2279,"time-stop","Time Stop"],
[14614,"tiny-servant","Tiny Servant"],
[14615,"toll-the-dead","Toll the Dead"],
[2281,"tongues","Tongues"],
[2403,"transmute-rock","Transmute Rock"],
[2282,"transport-via-plants","Transport via Plants"],
[2283,"tree-stride","Tree Stride"],
[2284,"true-polymorph","True Polymorph"],
[2285,"true-resurrection","True Resurrection"],
[2286,"true-seeing","True Seeing"],
[2287,"true-strike","True Strike"],
[2365,"tsunami","Tsunami"],
[2288,"unseen-servant","Unseen Servant"],
[2289,"vampiric-touch","Vampiric Touch"],
[2290,"vicious-mockery","Vicious Mockery"],
[0,"vincens-dayspring-palm","Vincen's Dayspring Palm"],
[2404,"vitriolic-sphere","Vitriolic Sphere"],
[1239805,"vortex-warp","Vortex Warp"],
[2291,"wall-of-fire","Wall of Fire"],
[2292,"wall-of-force","Wall of Force"],
[2293,"wall-of-ice","Wall of Ice"],
[14616,"wall-of-light","Wall of Light"],
[2405,"wall-of-sand","Wall of Sand"],
[2294,"wall-of-stone","Wall of Stone"],
[2295,"wall-of-thorns","Wall of Thorns"],
[2406,"wall-of-water","Wall of Water"],
[2296,"warding-bond","Warding Bond"],
[2407,"warding-wind","Warding Wind"],
[2297,"water-breathing","Water Breathing"],
[2298,"water-walk","Water Walk"],
[2408,"watery-sphere","Watery Sphere"],
[2299,"web","Web"],
[2300,"weird","Weird"],
[0,"wheel-of-inevitability","Wheel of Inevitability"],
[2409,"whirlwind","Whirlwind"],
[2301,"wind-walk","Wind Walk"],
[2302,"wind-wall","Wind Wall"],
[0,"winter-roses-bloom","Winter Rose's Bloom"],
[2303,"wish","Wish"],
[2323,"witch-bolt","Witch Bolt"],
[1239806,"wither-and-bloom","Wither and Bloom"],
[14618,"word-of-radiance","Word of Radiance"],
[2304,"word-of-recall","Word of Recall"],
[14619,"wrath-of-nature","Wrath of Nature"],
[2324,"wrathful-smite","Wrathful Smite"],
[416812,"wristpocket","Wristpocket"],
[14622,"zephyr-strike","Zephyr Strike"],
[2305,"zone-of-truth","Zone of Truth"],
[0,"zyzacks-necromantic-creation","Zyzack's Necromantic Creation"]
],
"backgrounds":[
[7,"acolyte","Acolyte"],
[62791,"acolyte-baldurs-gate","Acolyte - Baldur's Gate"],
[102348,"acolyte-luxonborn","Acolyte (Luxonborn)"],
[35,"anthropologist","Anthropologist"],
[36,"archaeologist","Archaeologist"],
[345845,"ashari","Ashari"],
[279258,"astral-drifter","Astral Drifter"],
[121634,"athlete","Athlete"],
[24595,"azorius-functionary","Azorius Functionary"],
[24676,"boros-legionnaire","Boros Legionnaire"],
[53558,"celebrity-adventurers-scion","Celebrity Adventurer's Scion"],
[13,"charlatan","Charlatan"],
[62794,"charlatan-baldurs-gate","Charlatan - Baldur's Gate"],
[20,"city-watch","City Watch"],
[3,"clan-crafter","Clan Crafter"],
[345846,"clasp-member","Clasp Member"],
[22,"cloistered-scholar","Cloistered Scholar"],
[23,"courtier","Courtier"],
[8,"criminal","Criminal"],
[70731,"criminal-baldurs-gate","Criminal - Baldur's Gate"],
[102349,"criminal-myriad-operative","Criminal (Myriad Operative)"],
[24769,"dimir-operative","Dimir Operative"],
[14,"entertainer","Entertainer"],
[70734,"entertainer-baldurs-gate","Entertainer - Baldur's Gate"],
[62357,"faceless","Faceless"],
[24,"faction-agent","Faction Agent"],
[53560,"failed-merchant","Failed Merchant"],
[25,"far-traveler","Far Traveler"],
[215754,"feylost","Feylost"],
[44042,"fisher","Fisher"],
[9,"folk-hero","Folk Hero"],
[70735,"folk-hero-baldurs-gate","Folk Hero - Baldur's Gate"],
[53565,"gambler","Gambler"],
[353717,"gate-warden","Gate Warden"],
[343060,"giant-foundling","Giant Foundling"],
[33,"gladiator","Gladiator"],
[24776,"golgari-agent","Golgari Agent"],
[102350,"grinner","Grinner"],
[24773,"gruul-anarch","Gruul Anarch"],
[15,"guild-artisan","Guild Artisan"],
[70736,"guild-artisan-baldurs-gate","Guild Artisan - Baldur's Gate"],
[34,"haunted-one","Haunted One"],
[16,"hermit","Hermit"],
[70737,"hermit-baldurs-gate","Hermit - Baldur's Gate"],
[16815,"house-agent-cannith","House Agent (Cannith)"],
[16820,"house-agent-deneith","House Agent (Deneith)"],
[16824,"house-agent-ghallanda","House Agent (Ghallanda)"],
[16825,"house-agent-jorasco","House Agent (Jorasco)"],
[16827,"house-agent-kundarak","House Agent (Kundarak)"],
[16831,"house-agent-lyrandar","House Agent (Lyrandar)"],
[16843,"house-agent-medani","House Agent (Medani)"],
[16846,"house-agent-orien","House Agent (Orien)"],
[16851,"house-agent-phiarlan","House Agent (Phiarlan)"],
[16852,"house-agent-sivis","House Agent (Sivis)"],
[16853,"house-agent-tharashk","House Agent (Tharashk)"],
[16855,"house-agent-thuranni","House Agent (Thuranni)"],
[16857,"house-agent-vadalis","House Agent (Vadalis)"],
[26,"inheritor","Inheritor"],
[191911,"investigator","Investigator"],
[24784,"izzet-engineer","Izzet Engineer"],
[31,"knight","Knight"],
[300042,"knight-of-solamnia","Knight of Solamnia"],
[27,"knight-of-the-order","Knight of the Order"],
[229692,"lorehold-student","Lorehold Student"],
[345847,"lyceum-scholar","Lyceum Scholar"],
[300043,"mage-of-high-sorcery","Mage of High Sorcery"],
[44049,"marine","Marine"],
[28,"mercenary-veteran","Mercenary Veteran"],
[10,"noble","Noble"],
[70738,"noble-baldurs-gate","Noble - Baldur's Gate"],
[24807,"orzhov-representative","Orzhov Representative"],
[17,"outlander","Outlander"],
[70739,"outlander-baldurs-gate","Outlander - Baldur's Gate"],
[32,"pirate","Pirate"],
[53567,"plaintiff","Plaintiff"],
[353718,"planar-philosopher","Planar Philosopher"],
[229693,"prismari-student","Prismari Student"],
[229694,"quandrix-student","Quandrix Student"],
[24803,"rakdos-cultist","Rakdos Cultist"],
[345848,"reformed-cultist","Reformed Cultist"],
[358307,"rewarded","Rewarded"],
[53570,"rival-intern","Rival Intern"],
[358308,"ruined","Ruined"],
[343061,"rune-carver","Rune Carver"],
[11,"sage","Sage"],
[70740,"sage-baldurs-gate","Sage - Baldur's Gate"],
[102351,"sage-cobalt-scholar","Sage (Cobalt Scholar)"],
[18,"sailor","Sailor"],
[70741,"sailor-baldurs-gate","Sailor - Baldur's Gate"],
[102352,"sailor-revelry-pirate","Sailor (Revelry Pirate)"],
[24779,"selesnya-initiate","Selesnya Initiate"],
[44062,"shipwright","Shipwright"],
[229695,"silverquill-student","Silverquill Student"],
[24799,"simic-scientist","Simic Scientist"],
[44119,"smuggler","Smuggler"],
[12,"soldier","Soldier"],
[70742,"soldier-baldurs-gate","Soldier - Baldur's Gate"],
[102353,"spy-augen-trust","Spy (Augen Trust)"],
[1,"urban-bounty-hunter","Urban Bounty Hunter"],
[19,"urchin","Urchin"],
[70743,"urchin-baldurs-gate","Urchin - Baldur's Gate"],
[29,"uthgardt-tribe-member","Uthgardt Tribe Member"],
[102354,"volstrucker-agent","Volstrucker Agent"],
[30,"waterdhavian-noble","Waterdhavian Noble"],
[345849,"whitestone-rifle-corps","Whitestone Rifle Corps"],
[279259,"wildspacer","Wildspacer"],
[215755,"witchlight-hand","Witchlight Hand"],
[229696,"witherbloom-student","Witherbloom Student"],
[20,"city-watch-investigator","Investigator (City Watch)"],
[15,"guild-merchant","Guild Merchant"],
[0,"successor","Successor"],
[0,"custom-background","Custom Background"]
],
"species":[
[4,"aarakocra","Aarakocra","EGW",3],
[1026377,"aarakocra-mpmm","Aarakocra","MPMM",3],
[24,"aasimar","Aasimar","VGM",2],
[24,"aasimar-dmg","Variant Aasimar","DMG",3],
[1026378,"aasimar-mpmm","Aasimar","MPMM",3],
[23,"air-genasi","Air Genasi","EGW",3],
[1026379,"air-genasi-mpmm","Air Genasi","MPMM",3],
[20,"aquatic-half-elf","Aquatic Half-Elf","SCAG",0],
[1121694,"astral-elf","Astral Elf","AAG",3],
[1121695,"autognome","Autognome","AAG",3],
[260758,"beasthide-shifter","Beasthide Shifter","ERLW",3],
[32,"bugbear","Bugbear","VGM",3],
[1026380,"bugbear-mpmm","Bugbear","MPMM",3],
[67624,"centaur","Centaur","GGR",3],
[1026381,"centaur-mpmm","Centaur","MPMM",3],
[260666,"changeling","Changeling","ERLW",3],
[1026382,"changeling-mpmm","Changeling","MPMM",3],
[16,"chromatic-dragonborn","Chromatic Dragonborn","FTD",3],
[0,"custom-lineage","Custom Lineage","TCE",2],
[18,"deep-gnome","Deep Gnome","SCAG",3],
[1026383,"deep-gnome-mpmm","Deep Gnome","MPMM",3],
[0,"deep-gnome-mtf","Deep Gnome","MTF",3],
[2108557,"dhampir","Dhampir","VRGR",3],
[16,"draconblood-dragonborn","Draconblood Dragonborn","EGW",3],
[16,"dragonborn","Dragonborn","PHB",3],
[3,"drow","Drow","PHB",3],
[20,"drow-half-elf","Drow Half-Elf","SCAG",0],
[13,"duergar","Gray Dwarf (Duergar)","SCAG",3],
[1026384,"duergar-mpmm","Duergar","MPMM",3],
[0,"duergar-mtf","Duergar","MTF",3],
[13,"dwarf","Dwarf","PHB",2],
[23,"earth-genasi","Earth Genasi","EGW",3],
[1026385,"earth-genasi-mpmm","Earth Genasi","MPMM",3],
[3,"eladrin-dmg","Eladrin (Variant)","DMG",1],
[1026386,"eladrin-mpmm","Eladrin","MPMM",3],
[3,"elf","Elf","PHB",2],
[814913,"fairy","Fairy","MPMM",3],
[24,"fallen-aasimar","Fallen Aasimar","VGM",3],
[40,"feral-tiefling","Feral Tiefling","SCAG",3],
[25,"firbolg","Firbolg","VGM",3],
[1026387,"firbolg-mpmm","Firbolg","MPMM",3],
[23,"fire-genasi","Fire Genasi","EGW",3],
[1026388,"fire-genasi-mpmm","Fire Genasi","MPMM",3],
[18,"forest-gnome","Forest Gnome","PHB",3],
[16,"gem-dragonborn","Gem Dragonborn","FTD",3],
[23,"genasi","Genasi","EGW",2],
[14,"ghostwise-halfling","Ghostwise Halfling","SCAG",3],
[1121696,"giff","Giff","AAG",3],
[25294,"gith","Gith","MTF",1],
[25294,"githyanki","Githyanki","MTF",3],
[1026389,"githyanki-mpmm","Githyanki","MPMM",3],
[25294,"githzerai","Githzerai","MTF",3],
[1026390,"githzerai-mpmm","Githzerai","MPMM",3],
[18,"gnome","Gnome","PHB",2],
[33,"goblin","Goblin","VGM",3],
[1026391,"goblin-mpmm","Goblin","MPMM",3],
[22,"goliath","Goliath","EGW",3],
[1026392,"goliath-mpmm","Goliath","MPMM",3],
[1121697,"hadozee","Hadozee","AAG",3],
[20,"half-elf","Half-Elf","PHB",4],
[2,"half-orc","Half-Orc","PHB",3],
[14,"halfling","Halfling","PHB",2],
[814914,"harengon","Harengon","MPMM",3],
[2108558,"hexblood","Hexblood","VRGR",3],
[3,"high-elf","High Elf","PHB",3],
[20,"high-half-elf","High Half-Elf","SCAG",0],
[13,"hill-dwarf","Hill Dwarf","PHB",3],
[34,"hobgoblin","Hobgoblin","VGM",3],
[1026393,"hobgoblin-mpmm","Hobgoblin","MPMM",3],
[1,"human","Human","PHB",6],
[260720,"kalashtar","Kalashtar","ERLW",3],
[1214237,"kender","Kender","DSotDQ",3],
[28,"kenku","Kenku","VGM",3],
[1026394,"kenku-mpmm","Kenku","MPMM",3],
[516426,"kobold","Kobold","VGM",2],
[1026395,"kobold-mpmm","Kobold","MPMM",3],
[410992,"leonin","Leonin","MOT",3],
[14,"lightfoot-halfling","Lightfoot Halfling","PHB",3],
[29,"lizardfolk","Lizardfolk","VGM",3],
[1026396,"lizardfolk-mpmm","Lizardfolk","MPMM",3],
[260758,"longtooth-shifter","Longtooth Shifter","ERLW",3],
[14,"lotusden-halfling","Lotusden Halfling","EGW",3],
[67607,"loxodon","Loxodon","GGR",3],
[20,"mark-of-detection-half-elf","Mark of Detection Half-Elf","ERLW",3],
[2,"mark-of-finding-half-orc","Mark of Finding Half-Orc","ERLW",3],
[1,"mark-of-finding-human","Mark of Finding Human","ERLW",3],
[1,"mark-of-handling-human","Mark of Handling Human","ERLW",3],
[14,"mark-of-healing-halfling","Mark of Healing Halfling","ERLW",3],
[14,"mark-of-hospitality-halfling","Mark of Hospitality Halfling","ERLW",3],
[1,"mark-of-making-human","Mark of Making Human","ERLW",3],
[1,"mark-of-passage-human","Mark of Passage Human","ERLW",3],
[18,"mark-of-scribing-gnome","Mark of Scribing Gnome","ERLW",3],
[1,"mark-of-sentinel-human","Mark of Sentinel Human","ERLW",3],
[3,"mark-of-shadow-elf","Mark of Shadow Elf","ERLW",3],
[20,"mark-of-storm-half-elf","Mark of Storm Half-Elf","ERLW",3],
[13,"mark-of-warding-dwarf","Mark of Warding Dwarf","ERLW",3],
[16,"metallic-dragonborn","Metallic Dragonborn","FTD",3],
[67599,"minotaur","Minotaur","GGR",3],
[1026397,"minotaur-mpmm","Minotaur","MPMM",3],
[13,"mountain-dwarf","Mountain Dwarf","PHB",4],
[516433,"orc","Orc","VGM",3],
[0,"orc-egw","Orc","EGW",3],
[0,"orc-erlw","Orc","ERLW",3],
[1026398,"orc-mpmm","Orc","MPMM",3],
[883673,"owlin","Owlin","SCC",3],
[3,"pallid-elf","Pallid Elf","EGW",3],
[1121698,"plasmoid","Plasmoid","AAG",3],
[24,"protector-aasimar","Protector Aasimar","VGM",3],
[16,"ravenite-dragonborn","Ravenite Dragonborn","EGW",3],
[2108559,"reborn","Reborn","VRGR",3],
[18,"rock-gnome","Rock Gnome","PHB",3],
[410993,"satyr","Satyr","MOT",3],
[1026399,"satyr-mpmm","Satyr","MPMM",3],
[24,"scourge-aasimar","Scourge Aasimar","VGM",3],
[3,"sea-elf","Sea Elf","MTF",3],
[1026400,"sea-elf-mpmm","Sea Elf","MPMM",3],
[0,"shadar-kai","Shadar-kai","MTF",3],
[1026401,"shadar-kai-mpmm","Shadar-kai","MPMM",3],
[260758,"shifter","Shifter","ERLW",0],
[1026402,"shifter-mpmm","Shifter","MPMM",3],
[67585,"simic-hybrid","Simic Hybrid","GGR",3],
[14,"stout-halfling","Stout Halfling","PHB",3],
[260758,"swiftstride-shifter","Swiftstride Shifter","ERLW",3],
[30,"tabaxi","Tabaxi","VGM",3],
[1026403,"tabaxi-mpmm","Tabaxi","MPMM",3],
[1121699,"thri-kreen","Thri-kreen","AAG",3],
[7,"tiefling","Tiefling","PHB",3],
[7,"tiefling-devils-tongue","Tiefling: Devil's Tongue","SCAG",0],
[7,"tiefling-hellfire","Tiefling: Hellfire","SCAG",0],
[7,"tiefling-winged","Tiefling: Winged","SCAG",0],
[41,"tortle","Tortle","EGW",3],
[1026404,"tortle-mpmm","Tortle","MPMM",3],
[31,"triton","Triton","VGM",3],
[1026405,"triton-mpmm","Triton","MPMM",3],
[1,"variant-human","Variant Human","PHB",2],
[67582,"vedalken","Vedalken","GGR",3],
[169862,"verdan","Verdan","AI",3],
[260828,"warforged","Warforged","ERLW",3],
[23,"water-genasi","Water Genasi","EGW",3],
[1026406,"water-genasi-mpmm","Water Genasi","MPMM",3],
[260758,"wildhunt-shifter","Wildhunt Shifter","ERLW",3],
[3,"wood-elf","Wood Elf","PHB",3],
[20,"wood-half-elf","Wood Half-Elf","SCAG",0],
[1026407,"yuan-ti","Yuan-ti","MPMM",3],
[37,"yuan-ti-pureblood","Yuan-ti Pureblood","VGM",3],
[2177463,"air-tribe-venavis","Air Tribe Venavis","PA",3],
[853623,"arid-floralin","Arid Floralin","PA",3],
[2245784,"astrum","Astrum","PA",3],
[1981156,"axolotl","Axolotl","PA",3],
[1964173,"bearkin","Bearkin","PA",3],
[1895868,"bijou","Bijou","PA",3],
[1910727,"blue-orc","Blue Orc","PA",3],
[853689,"boreal-floralin","Boreal Floralin","PA",3],
[2166450,"dakuin","Dakuin","PA",3],
[2039015,"dragontortle","Dragontortle","PA",3],
[2089384,"dullahan","Dullahan","PA",3],
[2177464,"earth-tribe-venavis","Earth Tribe Venavis","PA",3],
[2177465,"fire-tribe-venavis","Fire Tribe Venavis","PA",3],
[2155694,"firenewt","Firenewt","PA",3],
[1704315,"floralin","Floralin","PA",3],
[1541077,"glacier-dwarf","Glacier Dwarf","PA",3],
[853691,"glade-floralin","Glade Floralin","PA",3],
[1023352,"half-land-siren","Half Land Siren","PA",0],
[1023351,"half-sea-siren","Half Sea Siren","PA",0],
[2177459,"half-siren","Half-Siren","PA",3],
[1023350,"half-sky-siren","Half Sky Siren","PA",0],
[2222899,"hanu","Hanu","PA",3],
[2180900,"hundari","Hundari","PA",3],
[2187029,"kitsune","Kitsune","PA",3],
[2123557,"lepidon","Lepidon","PA",3],
[2005778,"myconid","Myconid","PA",3],
[2215876,"oculai","Oculai","PA",2],
[629021,"pixie","Pixie","PA",3],
[2096219,"red-orc","Red Orc","PA",3],
[2038415,"ringtail","Ringtail","PA",3],
[976749,"roadlander","Roadlander","PA",0],
[853621,"shore-floralin","Shore Floralin","PA",3],
[628989,"sprite","Sprite","PA",3],
[2222945,"tetrad-genasi","Tetrad Genasi","PA",3],
[976617,"treesage","Treesage","PA",0],
[1981145,"trollkin","Trollkin","PA",3],
[2183070,"unchained","Unchained","PA",3],
[853693,"urban-floralin","Urban Floralin","PA",3],
[0,"venavis","Venavis","PA",3],
[2177467,"water-tribe-venavis","Water Tribe Venavis","PA",3],
[976618,"wildkin","Wildkin","PA",0],
[1402684,"xeno-beast","Xeno-Beast","PA",3],
[1977621,"yiri-kesh","Yiri-kesh","PA",3]
],
"gear":[
["padded","Padded",0],
["leather","Leather",0],
["studded-leather","Studded leather",0],
["hide","Hide",0],
["chain-shirt","Chain shirt",0],
["scale-mail","Scale mail",0],
["breastplate","Breastplate",0],
["half-plate","Half plate",0],
["ring-mail","Ring mail",0],
["chain-mail","Chain mail",0],
["splint","Splint",0],
["plate","Plate",0],
["shield","Shield",0],
["club","Club",0],
["dagger","Dagger",0],
["greatclub","Greatclub",0],
["handaxe","Handaxe",0],
["javelin","Javelin",0],
["light-hammer","Light hammer",0],
["mace","Mace",0],
["quarterstaff","Quarterstaff",0],
["sickle","Sickle",0],
["spear","Spear",0],
["crossbow-light","Crossbow, light",0,["light crossbow"]],
["dart","Dart",0],
["shortbow","Shortbow",0],
["sling","Sling",0],
["battleaxe","Battleaxe",0],
["flail","Flail",0],
["glaive","Glaive",0],
["greataxe","Greataxe",0],
["greatsword","Greatsword",0],
["halberd","Halberd",0],
["lance","Lance",0],
["longsword","Longsword",0],
["maul","Maul",0],
["morningstar","Morningstar",0],
["pike","Pike",0],
["rapier","Rapier",0],
["scimitar","Scimitar",0],
["shortsword","Shortsword",0],
["trident","Trident",0],
["war-pick","War pick",0],
["warhammer","Warhammer",0],
["whip","Whip",0],
["blowgun","Blowgun",0],
["crossbow-hand","Crossbow, hand",0,["hand crossbow"]],
["crossbow-heavy","Crossbow, heavy",0,["heavy crossbow"]],
["longbow","Longbow",0],
["net","Net",0],
["unarmed","Unarmed strike",0,["punch","kick"]],
["double-bladed-scimitar","Double-bladed scimitar",0],
["musket","Musket",0],
["pistol","Pistol",0],
["artisans-tools/alchemists-supplies","Alchemist's supplies",1],
["artisans-tools/brewers-supplies","Brewer's supplies",1],
["artisans-tools/calligraphers-supplies","Calligrapher's supplies",1],
["artisans-tools/carpenters-tools","Carpenter's tools",1],
["artisans-tools/cartographers-tools","Cartographer's tools",1],
["artisans-tools/cobblers-tools","Cobbler's tools",1],
["artisans-tools/cooks-utensils","Cook's utensils",1],
["artisans-tools/glassblowers-tools","Glassblower's tools",1],
["artisans-tools/jewelers-tools","Jeweler's tools",1],
["artisans-tools/leatherworkers-tools","Leatherworker's tools",1],
["artisans-tools/masons-tools","Mason's tools",1],
["artisans-tools/painters-supplies","Painter's supplies",1],
["artisans-tools/potters-tools","Potter's tools",1],
["artisans-tools/smiths-tools","Smith's tools",1],
["artisans-tools/tinkers-tools","Tinker's tools",1],
["artisans-tools/weavers-tools","Weaver's tools",1],
["artisans-tools/woodcarvers-tools","Woodcarver's tools",1],
["disguise-kit","Disguise kit",1],
["forgery-kit","Forgery kit",1],
["gaming-set/dice-set","Dice set",1],
["gaming-set/playing-card-set","Playing card set",1],
["herbalism-kit","Herbalism kit",1],
["musical-instrument/bagpipes","Bagpipes",1],
["musical-instrument/drum","Drum",1],
["musical-instrument/dulcimer","Dulcimer",1],
["musical-instrument/flute","Flute",1],
["musical-instrument/lute","Lute",1],
["musical-instrument/lyre","Lyre",1],
["musical-instrument/horn","Horn",1],
["musical-instrument/pan-flute","Pan flute",1],
["musical-instrument/shawm","Shawm",1],
["musical-instrument/viol","Viol",1],
["navigators-tools","Navigator's tools",1],
["poisoners-kit","Poisoner's kit",1],
["thieves-tools","Thieves' tools",1],
["vehicles","Vehicles",1],
["vehicles-land","Vehicles (land)",1],
["vehicles-water","Vehicles (water)",1],
["vehicles-air","Vehicles (air)",1],
["abacus","Abacus",0],
["acid","Acid",0],
["alchemists-fire","Alchemist's fire",0],
["ammunition/arrows","Arrows",0],
["ammunition/blowgun-needles","Blowgun needles",0],
["ammunition/crossbow-bolts","Crossbow bolts",0],
["ammunition/sling-bullets","Sling bullets",0],
["antitoxin","Antitoxin",0],
["arcane-focus/crystal","Crystal",0],
["arcane-focus/orb","Orb",0],
["arcane-focus/rod","Rod",0],
["arcane-focus/staff","Staff",0],
["arcane-focus/wand","Wand",0],
["backpack","Backpack",0],
["ball-bearings","Ball bearings",0],
["barrel","Barrel",0],
["basket","Basket",0],
["bedroll","Bedroll",0],
["bell","Bell",0],
["blanket","Blanket",0],
["block-and-tackle","Block and tackle",0],
["book","Book",0],
["bottle-glass","Bottle, glass",0,["glass bottle"]],
["bucket","Bucket",0],
["caltrops","Caltrops",0],
["candle","Candle",0],
["case-crossbow-bolt","Case, crossbow bolt",0,["crossbow bolt case"]],
["case-map-or-scroll","Case, map or scroll",0,["map or scroll case"]],
["chain","Chain",0],
["chalk","Chalk",0],
["chest","Chest",0],
["climbers-kit","Climber's kit",0],
["clothes-common","Clothes, common",0,["common clothes"]],
["clothes-costume","Clothes, costume",0,["costume clothes"]],
["clothes-fine","Clothes, fine",0,["fine clothes"]],
["clothes-travelers","Clothes, traveler's",0,["traveler’s clothes"]],
["component-pouch","Component pouch",0],
["crowbar","Crowbar",0],
["druidic-focus/sprig-of-mistletoe","Sprig of mistletoe",0],
["druidic-focus/totem","Totem",0],
["druidic-focus/wooden-staff","Wooden staff",0],
["druidic-focus/yew-wand","Yew wand",0],
["fishing-tackle","Fishing tackle",0],
["flask-or-tankard","Flask or tankard",0],
["grappling-hook","Grappling hook",0],
["hammer","Hammer",0],
["hammer-sledge","Hammer, sledge",0,["sledge hammer"]],
["healers-kit","Healer's kit",0],
["holy-symbol/amulet","Amulet",0],
["holy-symbol/emblem","Emblem",0],
["holy-symbol/reliquary","Reliquary",0],
["holy-water","Holy water",0],
["hourglass","Hourglass",0],
["hunting-trap","Hunting trap",0],
["ink","Ink",0],
["ink-pen","Ink pen",0],
["jug-or-pitcher","Jug or pitcher",0],
["ladder","Ladder",0],
["lamp","Lamp",0],
["lantern-bullseye","Lantern, bullseye",0,["bullseye lantern"]],
["lantern-hooded","Lantern, hooded",0,["hooded lantern"]],
["lock","Lock",0],
["magnifying-glass","Magnifying glass",0],
["manacles","Manacles",0],
["mess-kit","Mess kit",0],
["mirror-steel","Mirror, steel",0,["steel mirror"]],
["oil","Oil",0],
["paper","Paper",0],
["parchment","Parchment",0],
["perfume","Perfume",0],
["pick-miners","Pick, miner's",0,["miner’s pick"]],
["piton","Piton",0],
["poison-basic","Poison, basic",0,["basic poison"]],
["pole","Pole",0],
["pot-iron","Pot, iron",0,["iron pot"]],
["potion-of-healing","Potion of healing",0],
["pouch","Pouch",0],
["quiver","Quiver",0],
["ram-portable","Ram, portable",0,["portable ram"]],
["rations","Rations",0],
["robes","Robes",0],
["rope-hempen","Rope, hempen",0,["hempen rope"]],
["rope-silk","Rope, silk",0,["silk rope"]],
["sack","Sack",0],
["scale-merchants","Scale, merchant's",0,["merchant’s scale"]],
["sealing-wax","Sealing wax",0],
["shovel","Shovel",0],
["signal-whistle","Signal whistle",0],
["signet-ring","Signet ring",0],
["soap","Soap",0],
["spellbook","Spellbook",0],
["spikes-iron","Spikes, iron",0,["iron spikes"]],
["spyglass","Spyglass",0],
["tent-two-person","Tent, two-person",0,["two-person tent"]],
["tinderbox","Tinderbox",0],
["torch","Torch",0],
["vial","Vial",0],
["waterskin","Waterskin",0],
["whetstone","Whetstone",0],
["ammunition/bullets","Bullets",0,["firearm bullets"]],
["burglars-pack","Burglar's Pack",0],
["diplomats-pack","Diplomat's Pack",0],
["dungeoneers-pack","Dungeoneer's Pack",0],
["entertainers-pack","Entertainer's Pack",0],
["explorers-pack","Explorer's Pack",0],
["priests-pack","Priest's Pack",0],
["scholars-pack","Scholar's Pack",0],
["artisans-tools","Artisan's Tools",0],
["gaming-set","Gaming Set",0],
["musical-instrument","Musical Instrument",0],
["ammunition","Ammunition",0],
["arcane-focus","Arcane Focus",0],
["druidic-focus","Druidic Focus",0],
["holy-symbol","Holy Symbol",0],
["firearms","Firearms",0]
],
"tools":{"102":"Alchemist's supplies","103":"Brewer's supplies","108":"Cook's utensils","113":"Painter's supplies","115":"Smith's tools","118":"Woodcarver's tools","126":"Thieves' tools","127":"Bagpipes","130":"Flute","132":"Horn"},
"langs":["Common","Dwarvish","Elvish","Giant","Gnomish","Goblin","Halfling","Orc","Abyssal","Celestial","Draconic","Deep Speech","Infernal","Primordial","Sylvan","Undercommon","Druidic","Thieves' Cant","Aarakocra","Aquan","Auran","Ignan","Terran","Quori","Gith","Leonin","Loxodon","Minotaur","Vedalken"],
"items":[
[5370,"Adamantine Armor"],
[5407,"Ammunition, +1"],
[5410,"Ammunition, +2"],
[5411,"Ammunition, +3"],
[4568,"Amulet of Health"],
[4569,"Amulet of Proof against Detection and Location"],
[4570,"Amulet of the Planes"],
[4571,"Animated Shield"],
[4572,"Apparatus of the Crab"],
[4574,"Armor of Invulnerability"],
[5371,"Armor of Resistance"],
[5376,"Armor of Vulnerability"],
[5377,"Armor, +1"],
[5378,"Armor, +2"],
[5379,"Armor, +3"],
[4578,"Arrow of Slaying"],
[4577,"Arrow-Catching Shield"],
[56,"Bad News (Exandria)"],
[4579,"Bag of Beans"],
[4580,"Bag of Devouring"],
[4581,"Bag of Holding"],
[4582,"Bag of Tricks"],
[4583,"Bead of Force"],
[4584,"Belt of Dwarvenkind"],
[5372,"Belt of Giant Strength",1],
[5382,"Berserker Axe"],
[535335,"Boomerang, +1"],
[535336,"Boomerang, +2"],
[535339,"Boomerang, +3"],
[4587,"Boots of Elvenkind"],
[4588,"Boots of Levitation"],
[4589,"Boots of Speed"],
[4590,"Boots of Striding and Springing"],
[4591,"Boots of the Winterlands"],
[4592,"Bowl of Commanding Water Elementals"],
[4593,"Bracers of Archery"],
[4594,"Bracers of Defense"],
[4595,"Brazier of Commanding Fire Elementals"],
[4596,"Brooch of Shielding"],
[4597,"Broom of Flying"],
[4598,"Candle of Invocation"],
[4599,"Cape of the Mountebank"],
[5373,"Carpet of Flying"],
[4601,"Censer of Controlling Air Elementals"],
[4602,"Chime of Opening"],
[4603,"Circlet of Blasting"],
[4604,"Cloak of Arachnida"],
[4605,"Cloak of Displacement"],
[4606,"Cloak of Elvenkind"],
[5347,"Cloak of Invisibility"],
[4607,"Cloak of Protection"],
[4608,"Cloak of the Bat"],
[4609,"Cloak of the Manta Ray"],
[4610,"Crystal Ball"],
[4862,"Crystal Ball of Mind Reading"],
[4863,"Crystal Ball of Telepathy"],
[4864,"Crystal Ball of True Seeing"],
[4611,"Cube of Force"],
[4612,"Cubic Gate"],
[4613,"Dagger of Venom"],
[5383,"Dancing Sword"],
[4615,"Decanter of Endless Water"],
[4616,"Deck of Illusions"],
[4617,"Deck of Many Things"],
[5384,"Defender"],
[4619,"Demon Armor"],
[4620,"Dimensional Shackles"],
[5380,"Dragon Scale Mail"],
[5385,"Dragon Slayer"],
[4623,"Dust of Disappearance"],
[4624,"Dust of Dryness"],
[4625,"Dust of Sneezing and Choking"],
[4626,"Dwarven Plate"],
[4627,"Dwarven Thrower"],
[4628,"Efficient Quiver"],
[4629,"Efreeti Bottle"],
[5374,"Elemental Gem"],
[4631,"Elven Chain"],
[4632,"Eversmoking Bottle"],
[4633,"Eyes of Charming"],
[4634,"Eyes of Minute Seeing"],
[4635,"Eyes of the Eagle"],
[5412,"Feather Token"],
[5413,"Figurine of Wondrous Power",1],
[5386,"Flame Tongue"],
[4639,"Folding Boat"],
[5387,"Frost Brand"],
[4641,"Gauntlets of Ogre Power"],
[4642,"Gem of Brightness"],
[4643,"Gem of Seeing"],
[5388,"Giant Slayer"],
[4645,"Glamoured Studded Leather"],
[4646,"Gloves of Missile Snaring"],
[4647,"Gloves of Swimming and Climbing"],
[4648,"Goggles of Night"],
[4649,"Hammer of Thunderbolts"],
[4650,"Handy Haversack"],
[4651,"Hat of Disguise"],
[4652,"Headband of Intellect"],
[4653,"Helm of Brilliance"],
[4654,"Helm of Comprehending Languages"],
[4655,"Helm of Telepathy"],
[4656,"Helm of Teleportation"],
[5389,"Holy Avenger"],
[4658,"Horn of Blasting"],
[5414,"Horn of Valhalla",1],
[4660,"Horseshoes of a Zephyr"],
[4661,"Horseshoes of Speed"],
[4662,"Immovable Rod"],
[4663,"Instant Fortress"],
[5415,"Ioun Stone",1],
[4665,"Iron Bands of Binding"],
[4666,"Iron Flask"],
[4667,"Javelin of Lightning"],
[4668,"Lantern of Revealing"],
[5393,"Luck Blade"],
[4670,"Mace of Disruption"],
[4671,"Mace of Smiting"],
[4672,"Mace of Terror"],
[4673,"Mantle of Spell Resistance"],
[4674,"Manual of Bodily Health"],
[4675,"Manual of Gainful Exercise"],
[5416,"Manual of Golems"],
[4677,"Manual of Quickness of Action"],
[4678,"Marvelous Pigments"],
[81901,"Master's Amulet"],
[4679,"Medallion of Thoughts"],
[4680,"Mirror of Life Trapping"],
[5381,"Mithral Armor"],
[4682,"Necklace of Adaptation"],
[4683,"Necklace of Fireballs"],
[4684,"Necklace of Prayer Beads"],
[5394,"Nine Lives Stealer"],
[4686,"Oathbow"],
[4687,"Oil of Etherealness"],
[4688,"Oil of Sharpness"],
[4689,"Oil of Slipperiness"],
[4690,"Orb of Dragonkind"],
[4691,"Pearl of Power"],
[4692,"Periapt of Health"],
[4693,"Periapt of Proof against Poison"],
[4694,"Periapt of Wound Closure"],
[4695,"Philter of Love"],
[4696,"Pipes of Haunting"],
[4697,"Pipes of the Sewers"],
[4698,"Plate Armor of Etherealness"],
[4699,"Portable Hole"],
[4700,"Potion of Animal Friendship"],
[4701,"Potion of Clairvoyance"],
[4702,"Potion of Climbing"],
[4703,"Potion of Diminution"],
[4704,"Potion of Flying"],
[4705,"Potion of Gaseous Form"],
[5417,"Potion of Giant Strength",1],
[4707,"Potion of Growth"],
[4709,"Potion of Heroism"],
[4710,"Potion of Invisibility"],
[4711,"Potion of Mind Reading"],
[4712,"Potion of Poison"],
[5419,"Potion of Resistance"],
[4714,"Potion of Speed"],
[5360,"Potion of Vitality"],
[4715,"Potion of Water Breathing"],
[4708,"Potions of Healing",1],
[4716,"Restorative Ointment"],
[4719,"Ring of Air Elemental Command"],
[4717,"Ring of Animal Influence"],
[4718,"Ring of Djinni Summoning"],
[5145,"Ring of Earth Elemental Command"],
[5509,"Ring of Elemental Command"],
[4720,"Ring of Evasion"],
[4721,"Ring of Feather Falling"],
[5146,"Ring of Fire Elemental Command"],
[4722,"Ring of Free Action"],
[4723,"Ring of Invisibility"],
[4724,"Ring of Jumping"],
[4725,"Ring of Mind Shielding"],
[4726,"Ring of Protection"],
[4727,"Ring of Regeneration"],
[5420,"Ring of Resistance"],
[4729,"Ring of Shooting Stars"],
[4730,"Ring of Spell Storing"],
[4731,"Ring of Spell Turning"],
[4732,"Ring of Swimming"],
[4733,"Ring of Telekinesis"],
[4734,"Ring of the Ram"],
[4735,"Ring of Three Wishes"],
[4736,"Ring of Warmth"],
[5147,"Ring of Water Elemental Command"],
[4737,"Ring of Water Walking"],
[4738,"Ring of X-ray Vision"],
[4739,"Robe of Eyes"],
[4740,"Robe of Scintillating Colors"],
[4741,"Robe of Stars"],
[4742,"Robe of the Archmagi"],
[4743,"Robe of Useful Items"],
[4744,"Rod of Absorption"],
[4745,"Rod of Alertness"],
[4746,"Rod of Lordly Might"],
[4747,"Rod of Rulership"],
[4748,"Rod of Security"],
[4749,"Rope of Climbing"],
[4750,"Rope of Entanglement"],
[4751,"Scarab of Protection"],
[4752,"Scimitar of Speed"],
[4754,"Shield of Missile Attraction"],
[4753,"Shield, +1"],
[5157,"Shield, +2"],
[5158,"Shield, +3"],
[4755,"Slippers of Spider Climbing"],
[4756,"Sovereign Glue"],
[5418,"Spell Scroll",1],
[4757,"Spellguard Shield"],
[4759,"Sphere of Annihilation"],
[4760,"Staff of Charming"],
[4761,"Staff of Fire"],
[4762,"Staff of Frost"],
[4763,"Staff of Healing"],
[4764,"Staff of Power"],
[4765,"Staff of Striking"],
[4766,"Staff of Swarming Insects"],
[4767,"Staff of the Magi"],
[4768,"Staff of the Python"],
[4769,"Staff of the Woodlands"],
[4770,"Staff of Thunder and Lightning"],
[4771,"Staff of Withering"],
[4772,"Stone of Controlling Earth Elementals"],
[4773,"Stone of Good Luck (Luckstone)"],
[4774,"Sun Blade"],
[5390,"Sword of Life Stealing"],
[5391,"Sword of Sharpness"],
[5392,"Sword of Wounding"],
[4778,"Talisman of Pure Good"],
[4779,"Talisman of the Sphere"],
[4780,"Talisman of Ultimate Evil"],
[4781,"Tome of Clear Thought"],
[4782,"Tome of Leadership and Influence"],
[4783,"Tome of Understanding"],
[4784,"Trident of Fish Command"],
[4785,"Universal Solvent"],
[5399,"Vicious Weapon"],
[5397,"Vorpal Sword"],
[4788,"Wand of Binding"],
[4789,"Wand of Enemy Detection"],
[4790,"Wand of Fear"],
[4791,"Wand of Fireballs"],
[4792,"Wand of Lightning Bolts"],
[4793,"Wand of Magic Detection"],
[4794,"Wand of Magic Missiles"],
[4795,"Wand of Paralysis"],
[4796,"Wand of Polymorph"],
[4797,"Wand of Secrets"],
[34712,"Wand of the War Mage",1],
[4799,"Wand of Web"],
[4800,"Wand of Wonder"],
[5400,"Weapon, +1"],
[5401,"Weapon, +2"],
[5404,"Weapon, +3"],
[4802,"Well of Many Worlds"],
[4803,"Wind Fan"],
[4804,"Winged Boots"],
[4805,"Wings of Flying"],
[5346,"Alchemy Jug"],
[11295689,"Ammunition, +1, +2, or +3",1],
[5344,"Apparatus of Kwalish"],
[5422,"Axe of the Dwarvish Lords"],
[5429,"Blackrazor"],
[5423,"Book of Exalted Deeds"],
[5424,"Book of Vile Darkness"],
[5345,"Cap of Water Breathing"],
[5348,"Daern's Instant Fortress"],
[5349,"Driftglobe"],
[5350,"Efreeti Chain"],
[5351,"Elixir of Health"],
[5425,"Eye and Hand of Vecna"],
[5352,"Gloves of Thievery"],
[5353,"Heward's Handy Haversack"],
[5508,"Instrument of the Bards",1],
[5354,"Iron Bands of Bilarro"],
[5355,"Keoghtom's Ointment"],
[5507,"Mariner's Armor"],
[5430,"Moonblade"],
[5356,"Nolzur's Marvelous Pigments"],
[5357,"Potion of Fire Breath"],
[5358,"Potion of Invulnerability"],
[5359,"Potion of Longevity"],
[13584,"Quaal's Feather Token"],
[5367,"Quiver of Ehlonna"],
[5395,"Rod of Resurrection"],
[11214,"Rod of the Pact Keeper",1],
[5396,"Saddle of the Cavalier"],
[5398,"Scroll of Protection"],
[5402,"Sending Stones"],
[5403,"Sentinel Shield"],
[5406,"Staff of the Adder"],
[5506,"Sword of Answering"],
[5427,"Sword of Kas"],
[5505,"Sword of Vengeance"],
[5408,"Tentacle Rod"],
[5409,"Tome of the Stilled Tongue"],
[27145,"Veteran's Cane"],
[5428,"Wand of Orcus"],
[5431,"Wave"],
[5504,"Weapon of Warning"],
[5432,"Whelm"],
[702253,"Cartographer's Map Case"],
[705889,"Chronolometer"],
[703529,"Coin of Decisionry",1],
[705903,"Dimensional Loop"],
[703626,"Documancy Satchel",1],
[703489,"Elder Cartographer's Glossography"],
[714206,"Failed Experiment Wand"],
[705910,"Far Gear"],
[703697,"Living Loot Satchel",1],
[722094,"Mithral Half Plate, +1"],
[704032,"Obviator's Lenses",1],
[704165,"Occultant Abacus",1],
[705876,"Orrery of the Wanderer"],
[722920,"Piercer"],
[704241,"Portfolio Keeper",1],
[705924,"Rotor of Return"],
[704225,"Sending Stone"],
[702168,"Spyglass of Clairvoyance"],
[705948,"Timepiece of Travel"],
[704043,"Travel Alchemical Kit"],
[722412,"Vicious Rapier, +1"],
[703541,"Voting Kit"],
[705976,"Wheel of Stars"],
[703947,"Whisper Jar",1],
[7526578,"Antimagic Armor"],
[7526586,"Armor of Fungal Spores"],
[7526597,"Armor of the Fallen"],
[7526611,"Armor of Weightlessness"],
[7526614,"Baleful Talon"],
[7526616,"Blasted Goggles"],
[7526617,"Bloodrage Greataxe"],
[7526618,"Bloodseeker Ammunition"],
[7526627,"Boomerang Shield"],
[7526628,"Bow of Conflagration"],
[7526629,"Bow of Melodies"],
[7526630,"Breastplate of Balance"],
[7526631,"Card Sharp's Deck"],
[7526632,"Clockwork Armor"],
[7526637,"Crown of Whirling Comets"],
[7526638,"Deck of Dimensions"],
[7526639,"Deck of Many More Things"],
[7526640,"Deck of Miscellany"],
[7526641,"Deck of Oracles"],
[7526642,"Deck of Wild Cards"],
[7526643,"Deck of Wonder"],
[7526644,"Donjon's Sundering Sphere"],
[7526654,"Dried Leech"],
[7526655,"Euryale's Aegis"],
[7526656,"Fabulist Gem"],
[7526657,"Fate Cutter Shears"],
[7526661,"Fate Dealer's Deck",1],
[7526675,"Feywrought Armor"],
[7526677,"Fool's Blade"],
[7526697,"Forcebreaker Weapon"],
[7526701,"Glimmering Moonbow"],
[7526716,"Gloomwrought Armor"],
[7526717,"Grasping Whip"],
[7526722,"Hammer of Runic Focus"],
[7526727,"House of Cards"],
[7526729,"Jester's Mask"],
[7526744,"Plate of Knight's Fellowship"],
[7526748,"Ring of Puzzler's Wit"],
[7526749,"Rod of Hellish Flames"],
[7526750,"Rogue's Mantle"],
[7526751,"Ruinous Flail"],
[7526758,"Sage's Signet",1],
[7526761,"Shield of the Tortoise"],
[7526767,"Shrieking Greaves"],
[7526768,"Skull Helm"],
[7526769,"Sling of Giant Felling"],
[7526770,"Spindle of Fate"],
[7526771,"Starshot Crossbow"],
[7526775,"Stonemaker War Pick"],
[7526776,"Sun Staff"],
[7526777,"Sword of the Planes"],
[7526778,"Telescopic Transporter"],
[7526779,"Tidecaller Trident"],
[7526781,"Voidwalker Armor"],
[7526784,"Warrior's Passkey"],
[7526785,"Weapon of Throne's Command"],
[7526787,"Winged Ammunition"],
[7526798,"Wraps of Unarmed Prowess",1],
[4047183,"Amethyst Lodestone"],
[4047184,"Crystal Blade"],
[4047199,"Dragon Vessel",1],
[4047200,"Dragon Wing Bow"],
[4047209,"Dragonhide Belt",1],
[4047212,"Dragonlance"],
[4047217,"Dragon's Wrath Weapon",1],
[4047194,"Dragon-Touched Focus",1],
[4047218,"Emerald Pen"],
[4047219,"Flail of Tiamat"],
[4047220,"Gold Canary Figurine of Wondrous Power"],
[4047221,"Platinum Scarf"],
[4047222,"Potion of Dragon's Majesty"],
[4047223,"Ruby Weave Gem"],
[4047224,"Sapphire Buckler"],
[4047229,"Scaled Ornament",1],
[5917281,"Topaz Annihilator"],
[4980837,"Infernal Tack"],
[140321,"Greater Silver Sword"],
[2400459,"Absorbing Tattoo"],
[2400596,"Alchemical Compendium"],
[2400634,"All-Purpose Tool",1],
[2411830,"Amulet of the Devout",1],
[2411893,"Arcane Grimoire",1],
[2374941,"Astral Shard"],
[2400685,"Astromancy Archive"],
[2400706,"Atlas of Endless Horizons"],
[2400730,"Baba Yaga's Mortar and Pestle"],
[2411988,"Barrier Tattoo",1],
[2401130,"Bell Branch"],
[2401145,"Blood Fury Tattoo"],
[2412091,"Bloodwell Vial",1],
[2401168,"Cauldron of Rebirth"],
[2401178,"Coiling Grasp Tattoo"],
[2401219,"Crook of Rao"],
[2407470,"Crystalline Chronicle"],
[2407504,"Demonomicon of Iggwilv"],
[2407478,"Devotee's Censer"],
[2412157,"Duplicitous Manuscript"],
[2412184,"Eldritch Claw Tattoo"],
[2407551,"Elemental Essence Shard"],
[2412226,"Far Realm Shard"],
[2412248,"Feywild Shard"],
[2412256,"Fulminating Treatise"],
[2412269,"Ghost Step Tattoo"],
[2412282,"Guardian Emblem"],
[2412288,"Heart Weaver's Primer"],
[2412346,"Illuminator's Tattoo"],
[2412349,"Libram of Souls and Flesh"],
[2412368,"Lifewell Tattoo"],
[2405238,"Luba's Tarokka of Souls"],
[2405289,"Lyre of Building"],
[2405304,"Masquerade Tattoo"],
[2405333,"Mighty Servant of Leuk-o"],
[2405401,"Moon Sickle",1],
[2405507,"Nature's Mantle"],
[2405522,"Outer Essence Shard"],
[2405636,"Planecaller's Codex"],
[1000601,"Prosthetic Limb"],
[2405662,"Protective Verses"],
[2405691,"Reveler's Concertina"],
[2405713,"Rhythm-Maker's Drum",1],
[2408226,"Shadowfell Brand Tattoo"],
[2408242,"Shadowfell Shard"],
[2408275,"Spellwrought Tattoo",1],
[2408620,"Teeth of Dahlver-Nar"],
[9444949,"Abjurer's Bangle",1],
[9444950,"Aciurgist's Blade"],
[9444951,"Acorn Charm"],
[9444952,"Adventurer's Overcoat"],
[9444953,"Aged Goodberry Wine"],
[9444954,"Air Render"],
[9444955,"Alchemist's Potion Belt"],
[9444956,"Ambitious Medic's Box"],
[9444957,"Amulet of Buoyancy"],
[9444958,"Amulet of Immutability"],
[9444959,"Amulet of the Lycanthrope"],
[9444960,"Amulet of the Sentinel"],
[9444961,"Amulet of the Spirit Naga"],
[9444962,"Angler's Armor"],
[9444963,"Angler's Worldly Fisher"],
[9444964,"Ao Hai's Fang"],
[9444965,"Appraiser's Eye"],
[9444966,"Arborguard Shield"],
[9444967,"Arc of the Alicorn"],
[9444968,"Arcanist Gauntlets"],
[9444969,"Arcanist's Magnificent Magnifier"],
[9444970,"Arcanist's Scribing Wand"],
[9444971,"Archivist's Key"],
[9444972,"Arista, Wand of the Spire"],
[9444973,"Armor of Icarus"],
[9444974,"Arrow of Anchoring"],
[9444975,"Astral Caltrops"],
[9444976,"Astronomer's Boon"],
[9444977,"Aurora Dust"],
[9444978,"Badge of the Savant"],
[9444979,"Badge of the Wayfarer"],
[9444980,"Bag of Bellstones"],
[9444981,"Ball of Wild Earth"],
[9444982,"Ballista Prosthesis"],
[9444983,"Bandolier of the Elements"],
[9444984,"Bane Shield"],
[9444985,"Bartender's Armistice"],
[9444987,"Battlechef Field Dresser"],
[9444988,"Beads of Meditation"],
[9444989,"Beard Cannon"],
[9444990,"Bell of Alarm"],
[9444991,"Bellhop Topper"],
[9444992,"Belt of the Hell Hound"],
[9444993,"Bird's-Eye Bolt"],
[9444994,"Blackthorn Spear of the Moonless Hunter"],
[9444995,"Blood Moon Blade"],
[9444996,"Bloodhound Amulet"],
[9444997,"Bloodmire Phiale"],
[9444998,"Bloodmire Rod of the Witch Doctor"],
[9444999,"Bloodmire Soulflame Lantern"],
[9445000,"Bloodshard Trident"],
[9445001,"Bloodthirster Scimitar"],
[9445002,"Bloodthirsty Bistoury"],
[9445005,"Bloody Marilith",1],
[9445006,"Bonfire Charm"],
[9445007,"Book of Clothier's Croquis"],
[9445008,"Book of Instant Copying"],
[9445009,"Bounder's Ball"],
[9445010,"Bow of the Cobra"],
[9445011,"Bow of the Eldritch Archer"],
[9445012,"Bow of the Spelldrinker"],
[9445013,"Bow of the Twilight Valkyrie"],
[9445014,"Bracers of the Iron Octopus"],
[9445015,"Bramble Buckler"],
[9445016,"Brawler's Ring"],
[9445017,"Brutal Macuahuitl"],
[9445018,"Bulette Bulwark"],
[9445019,"Bulette Torpedo"],
[9445020,"Bullfrog Totem"],
[9445021,"Burrage's Collegiate Case"],
[9445022,"Caduceus Flail"],
[9445023,"Camilla's Quicksilver Mirror"],
[9445024,"Camper's Crutch"],
[9445025,"Camper's Respite"],
[9445026,"Candleflame Bow"],
[9445029,"Candleflame Helm"],
[9445033,"Candy Xorn"],
[9445034,"Canister of Vreyval's Soothing Tea"],
[9445037,"Captain's Pride"],
[9445038,"Carrion Shroud"],
[9445041,"Celestial Sunrise",1],
[9445042,"Chain Devil Gloves"],
[9445043,"Champion's Greatbow"],
[9445044,"Charged Rapier"],
[9445045,"Chi-Balancing Tea"],
[9445046,"Chimeric Collar"],
[9445047,"Chromatic Obsidian Greataxe"],
[9445048,"Chronal Sphere"],
[9445049,"Chronomancer's Eyepiece"],
[9445050,"Circlet of the Sharpened Mind"],
[9445051,"Claymore of the Great Badger"],
[9445052,"Cleaning Cube"],
[9445053,"Cloche of Surprise Treats"],
[9445054,"Clockwork Colony Toolbox"],
[9445055,"Clockwork Earwig"],
[9445056,"Clockwork Mend-A-Pillar"],
[9445057,"Club of Dancing"],
[9445058,"Club of the Forest Drake"],
[9445059,"Club of the Rook"],
[9445061,"Coldfire Anvil"],
[9445062,"Comet Ballista"],
[9445063,"Conspirator's Coat"],
[9445064,"Contingency Band"],
[9445065,"Cottage Chest"],
[9445066,"Courtesan's Fanblade"],
[9445067,"Covolt Dagger"],
[9445068,"Covolt Scythe"],
[9445069,"Crown of Storms"],
[9445070,"Crown of the Mindmaster Matriarch"],
[9445071,"Cube of Teleportation"],
[9445072,"Cuff of Captions"],
[9445073,"Dagger of First Light"],
[9445075,"Dark Mantle"],
[9445076,"Davy Jones's Key"],
[9445079,"Dawn and Dusk"],
[9445080,"Deathloop Watch"],
[9445081,"Deathly Diadem"],
[9445082,"Death's Shadow"],
[9445083,"Detective's Notebook"],
[9445084,"Direstone Dwarven Key"],
[9445085,"Direstone Runic Wand"],
[9445086,"Diviner's Dice"],
[9445089,"Djinn and Tonic",1],
[9445090,"Dominic's Field Guide to Language"],
[9445091,"Doom Bloom"],
[9445092,"Doubloon Diver's Goggles"],
[9445093,"Dragon Horn Pauldron"],
[9445094,"Dragon Turtle Barding"],
[9445095,"Dragonband"],
[9445096,"Dragonbreath Ammunition"],
[9445097,"Dramus's Dancing Shoes"],
[9445098,"Dream Saber"],
[9445099,"Dress of Defense"],
[9445100,"Dress of Many Pockets"],
[9445101,"Drowner's Pearl"],
[9445102,"Dune Cowl"],
[9445103,"Dusk Cleaver"],
[9445107,"Dusk Dagger",1],
[9445108,"Dwarven Boozehound's Backpack"],
[9445109,"Ear Cuff of the Climber"],
[9445110,"Eclipse Spear"],
[9445111,"Egg of Primal Water"],
[9445112,"Ehagan's Moving Ladder"],
[9445113,"Elder Sequoia Scale Mail"],
[9445115,"Eldritch Bident"],
[9445116,"Enzymatic Gastrostaff"],
[9445122,"Eternal Slayer"],
[9445123,"Everglacier Prosthesis"],
[9445124,"Evoker's Exchange"],
[9445125,"Eyedrops of Clarity"],
[9445126,"Eyes of the Beheld"],
[9445127,"Faeflame Torch"],
[9445128,"Failed Purity Spear"],
[9445130,"Felling Greataxe"],
[9445129,"Fell-Rider Chariot"],
[9445131,"Feywatch Shield"],
[9445132,"Feywood Ivy"],
[9445133,"Fists of the Guiding Star"],
[9445135,"Flamebreather Staff"],
[9445136,"Flood Pauldron"],
[9445137,"Focus Breaker"],
[9445138,"Focus Circlet"],
[9445139,"Fool's Lamp"],
[9445140,"Forecaster's Cloak"],
[9445141,"Forgekeeper's Spark"],
[9445142,"Forgework Dragon Shield"],
[9445143,"Fortune's Flower"],
[9445144,"Foxfire Charm"],
[9445145,"Freerunner's Armor"],
[9445149,"Frostburn Spear"],
[9445150,"Furious Flail"],
[9445151,"Fused Chimeric Hide"],
[9445152,"Gateway Ring"],
[9445153,"Gauntlets of Deliverance"],
[9445154,"Gauntlets of Eldritch Ferocity"],
[9445155,"Gelatinous Whip"],
[9445158,"Gentleman's Saber"],
[9445159,"Gi of Shifting Seasons"],
[9445160,"Giantcraft Ambusher"],
[9445161,"Gladius of the Everfighter"],
[9445162,"Glaive of the Revenant King"],
[9445164,"Glass Carver"],
[9445165,"Gloves of Amphibios"],
[9445166,"Gloves of Healing"],
[9445167,"Gloves of Mimicry"],
[9445168,"Gloves of the Great Badger"],
[9445169,"Gnashing Key"],
[9445170,"Godsteel Warplate"],
[9445173,"Godsteel Worldcarver"],
[9445174,"Golem Sapper"],
[9445175,"Gorget of the Holy Soldier"],
[9445176,"Grasping Staff"],
[9445177,"Great Owl's Shroud"],
[9445181,"Green Knight's Vow"],
[9445182,"Griffon Coinpouch"],
[9445183,"Griffon Component Pack"],
[9445184,"Griffon Key Loop"],
[9445185,"Guardian's Reliquary"],
[9445186,"Gusting Blowgun"],
[9445187,"Hadiya's Handy Quill"],
[9445189,"Half Plate of the Blind Martyr"],
[9445194,"Harbinger's Flail"],
[9445195,"Harvest"],
[9445196,"Hat of Osnomnosis"],
[9445197,"Hat of the Sanguine Coven"],
[9445198,"Hatred, the Wrathful Edge"],
[9445199,"Headband of the Sweatless"],
[9445200,"Headdress of the Serpent King"],
[9445201,"Headhunter's Bullseye Lantern"],
[9445202,"Heart of Damned Intervention"],
[9445203,"Heartless Cage Pendant"],
[9445204,"Heavenly Chalice"],
[9445205,"Heaven's Edge"],
[9445206,"Heaven's Gavel"],
[9445210,"Heavy Golem Armor"],
[9445211,"Hedgewitch's Gardening Cane"],
[9445212,"Hedonic Motivator"],
[9445214,"Helm of the Broken Dragon"],
[9445215,"Helm of the Chromatic Dragon"],
[9445216,"Helm of the Justicars"],
[9445217,"Helm of the Platinum Dragon"],
[9445218,"Helm of the Ruby Dragon"],
[9445219,"Hideaway Vase"],
[9445223,"Hoarder's Haul",1],
[9445224,"Homeroot"],
[9445225,"Homeward Boots"],
[9445226,"Horatio's Impossible Ship In A Bottle"],
[9445227,"Horn of the Wild Hunt"],
[9445230,"Hour and Minute"],
[9445231,"Hourglass of Slumber"],
[9445232,"H'rethi Soul Scepter"],
[9445233,"Hushed Ring"],
[9445234,"Hydra Charm"],
[9445235,"Hydra Flail"],
[9445236,"Impact Plate"],
[9445237,"Indigo Stray's Conviction"],
[9445238,"Infernal Chain"],
[9445239,"Inker's Armband"],
[9445240,"Insatiable Tome"],
[9445241,"Inspector's Silverware"],
[9445242,"Instrument of Roses and Thorns"],
[9445245,"Ironleaf Impaler"],
[9445250,"Jo'Catian Denier"],
[9445251,"Jo'Catian Rebuker"],
[9445252,"Kestra's Bent Spoon"],
[9445253,"Ki Blade"],
[9445254,"Kinetic Bowstring"],
[9445255,"Kraken Band"],
[9445256,"Lady Phantasma's Material Anchor"],
[9445257,"Lamian Facestealer"],
[9445259,"Lash of the Spelldrinker"],
[9445260,"Leatherbeard"],
[9445261,"Life Tether Ankh"],
[9445262,"Life Turner"],
[9445263,"Life's Flower Restorative"],
[9445268,"Light Sling"],
[9445269,"Lightning Khopesh"],
[9445270,"Lightscreen Hover Boots"],
[9445271,"Lightseer's Gaze"],
[9445272,"Locket of the Stolen Heart"],
[9445278,"Luckleaf"],
[9445279,"Luna Moth Cape"],
[9445280,"Lupine Mask"],
[9445281,"Mace of the Priest"],
[9445282,"Mace of the Pumpkin King"],
[9445284,"Mage Eater Scythe"],
[9445285,"Magebane Poison"],
[9445288,"Magentan Sun-Saw",1],
[9445289,"Mageplate Ring"],
[9445290,"Magnificent Pocket Vanity"],
[9445291,"Mandible Bident"],
[9445292,"Mantle of Security"],
[9445293,"Marlin Lunger"],
[9445299,"Masks of the Sacred Beasts",1],
[9445296,"Masks of the Sacred Beasts (Jackal)"],
[9445300,"Matron's Mug"],
[9445302,"Medusan Lavalier"],
[9445303,"Medusan Signet"],
[9445304,"Medzo's Crossbow"],
[9445305,"Meta Mantle"],
[9445306,"Meta Medallion"],
[9445307,"Mimicloak"],
[9445308,"Mindmaster's Monocle"],
[9445309,"Mistwalker Armor"],
[9445310,"Monarch Mantle"],
[9445315,"Monster Tamer's Shield"],
[9445317,"Monster Tamer's Sword"],
[9445318,"Moonstone Bracers"],
[9445319,"Morath, Scepter of the Soul Vortex"],
[9445321,"Mosshide Troll Belt"],
[9445322,"Mourningsteel Demi-Gauntlets"],
[9445323,"Mourningsteel Ghost Candle"],
[9445324,"Mourningsteel Half Plate"],
[9445325,"Mourningsteel War Banner"],
[9445326,"Murk Blowgun"],
[9445327,"Myceliaweave Armor"],
[9445331,"Night Owl's Half-Moon Spectacles"],
[9445332,"Nightmare Flask"],
[9445333,"Nightstalker's Armor of the Northeastern Wind"],
[9445334,"Nightstalker's Mask"],
[9445335,"Nimbus, First Staff of the Thunderbirds"],
[9445336,"No-Stones"],
[9445337,"Novanite Armor"],
[9445346,"Oaken Candle"],
[9445347,"Oathkeeper's Resolve"],
[9445348,"Octavius's Saber"],
[9445349,"Ogramau's Graveyard"],
[9445350,"Ol' Stumpy"],
[9445351,"Orb of Remembrance"],
[9445352,"Orelia's Tome of Beast Familiars"],
[9445353,"Orner's Venomous Crossbow"],
[9445356,"Orostead Iced Tea",1],
[9445357,"Overseer's Spade"],
[9445358,"Owlbear Leather Armor"],
[9445359,"Pack of Revisibility Bombs"],
[9445360,"Pegasus Quill"],
[9445361,"Pennypuncher Slingshot"],
[9445362,"Peregrine Spear"],
[9445363,"Performer's Puppet"],
[9445364,"Periscope Rod"],
[9445365,"Phantom Walkers"],
[9445366,"Phasing Bow"],
[9445372,"Phoenix Breastplate"],
[9445373,"Phoenix Rocket Sword"],
[9445374,"Pick and Pocket"],
[9445376,"Pisces Shield"],
[9445377,"Poison Armor of Amphibios"],
[9445384,"Pollinator Carapace"],
[9445385,"Pollinator Pants"],
[9445386,"Pollinator Visor"],
[9445387,"Poltergeist Candle Holder"],
[9445388,"Power Collar"],
[9445389,"Prism Glasses"],
[9445390,"Prototype Thunderberd"],
[9445391,"Prying Mace"],
[9445393,"Quick Change Ring"],
[9445394,"Quiver of Elemental Chaos"],
[9445395,"Radiant War Pick"],
[9445397,"Realmswarden Greataxe"],
[9445398,"Red Queen's Burden"],
[9445399,"Redeemer's Regards"],
[9445400,"Redsmith Crucible Set"],
[9445401,"Redsmith Hammer"],
[9445406,"Rejuvenating Draft",1],
[9445411,"Reliquary of Holy Memories",1],
[9445412,"Riff's Dimensional Ripper"],
[9445415,"Rift Sheath"],
[9445416,"Ring of Changing Shapes"],
[9445417,"Ring of Healer's Heroism"],
[9445418,"Ring of Lunar Might"],
[9445419,"Ring of Misdirection"],
[9445420,"Ring of Rituals"],
[9445421,"Ring of Solar's Sight"],
[9445422,"Ring of Stolen Alacrity"],
[9445423,"Ring of the Arcane Berserker"],
[9445424,"Ring of the Assassin Lord"],
[9445425,"Ring of the Mute Mage"],
[9445426,"Ring of the Split Mind"],
[9445427,"Ring of Volleys"],
[9445428,"Rings of the True Companions"],
[9445429,"Riptide Crossbow"],
[9445430,"Roaring Whip"],
[9445431,"Rod of Endless Light"],
[9445432,"Rod of Refstophobia"],
[9445433,"Rod of Reverberation"],
[9445434,"Rod of Storms"],
[9445435,"Rod of the Magicycle"],
[9445436,"Rod of Thought Projection"],
[9445437,"Rod of Water Absorption"],
[9445438,"Rope Caster"],
[9445439,"Rose Quartz Koi"],
[9445440,"Royal Blade of Amphibios"],
[9445441,"Royal Incinerator"],
[9445442,"Rust Arrow"],
[9445455,"Sagittarian Vestments"],
[9445456,"Salamander Flame Gauntlets"],
[9445457,"Sash of Sorcerous Synergy"],
[9445458,"Satchel of Beast Chow"],
[9445459,"Scarlet Scourge"],
[9445460,"Scepter of Faith"],
[9445462,"Scorned Heart Breastplate"],
[9445463,"Scorpio Armor"],
[9445466,"Scorpion Lasher"],
[9445469,"Scroll of Mapping",1],
[9445470,"Scroll of Nightmares"],
[9445471,"Scroll of the Jester"],
[9445472,"Second Fiddle"],
[9445473,"Seeker's Compass"],
[9445474,"Seer's Starlight Cloak"],
[9445475,"Seraphim's Stiletto"],
[9445476,"Shadow Tag"],
[9445477,"Shadow Weaver's Guise"],
[9445478,"Shadowscale Shroud"],
[9445479,"Shield of the Justicars"],
[9445482,"Shifter's Shine",1],
[9445483,"Shimmering Spectacles"],
[9445484,"Shipwright's Watch"],
[9445485,"Shooting Star"],
[9445492,"Siege Staff"],
[9445493,"Silver Coin of Duvra"],
[9445494,"Silver Eagle Studded Cuirass"],
[9445495,"Silver Star Cane"],
[9445496,"Silverwind, the Cleansing Breeze"],
[9445497,"Sir Varion's Helm"],
[9445498,"Sir Varion's Lance"],
[9445499,"Sir Varion's Mantle"],
[9445500,"Sir Varion's Shield"],
[9445501,"Sky Anchor"],
[9445502,"Skyglider Shield"],
[9445503,"Skylit Greaves"],
[9445504,"Slaying Longbow"],
[9445505,"Sleepytime Sheep Stuffy"],
[9445506,"Snake Charmer's Flute"],
[9445507,"Snow Rider's Sleigh"],
[9445508,"Soul Pendant"],
[9445509,"Soul-Searing Scythe"],
[9445510,"Sovereignseed Satchel"],
[9445512,"Spellfire Bow"],
[9445513,"Spellsword"],
[9445514,"Spellwriter's Brace"],
[9445515,"Spirit Cleaver"],
[9445516,"Spirit Sheath"],
[9445517,"Spiritwalker Breastplate"],
[9445518,"Splinterguard"],
[9445519,"Sream's Stoppered Oasis"],
[9445520,"Staff of Cubic Cultivation"],
[9445521,"Staff of the Dream Shepherd"],
[9445522,"Staff of the Vineyard"],
[9445523,"Stalagmight Geode"],
[9445524,"Stalwart Staff"],
[9445525,"Starmetal Nova Armor"],
[9445528,"Starmetal Shard Spear"],
[9445529,"Starmetal Sliver"],
[9445530,"Status Signets"],
[9445531,"Steam Harpoon"],
[9445532,"Stonemason's Companion"],
[9445533,"Storm Seer Lamp"],
[9445534,"Stormbrewer Bracers"],
[9445535,"Storm's Eye Shield"],
[9445536,"Storyteller's Stein"],
[9445537,"Stuffy Familiar"],
[9445538,"Stylist's Circlet"],
[9445539,"Tarrasque Plate"],
[9445540,"Tea Weird"],
[9445541,"Tempest Griffon Bracers"],
[9445542,"Thalamus Thread"],
[9445543,"The Griffon's Saddlebag"],
[9445544,"Thomas's Dimensional Trousers"],
[9445545,"Tide Turner"],
[9445546,"Titan Cricket Greaves"],
[9445547,"Titan's Tooth Claymore"],
[9445548,"Tome of Advanced Fighting Styles"],
[9445549,"Tome of Lost Knowledge"],
[9445550,"Torrdok's Magnificent Forgery"],
[9445551,"Traitor's Gauntlet"],
[9445552,"Trampling Crossbow"],
[9445553,"Tremor Spike"],
[9445555,"Turtle Brooch"],
[9445556,"Tyrannosaurus Rax"],
[9445557,"Underworld Asphodel Regalia"],
[9445558,"Urnblade"],
[9445559,"Vain Virtuoso's Violin"],
[9445582,"Verax Weapon"],
[9445583,"Violet King's Promise"],
[9445584,"Viper Khopesh"],
[9445585,"Voyage Collar"],
[9445586,"Vyra's Broken Path"],
[9445587,"Wand of Dowsing"],
[9445588,"Wand of Gilding"],
[9445589,"Wand of Merriment"],
[9445590,"Wand of Necrosis"],
[9445591,"Wand of Puppetry"],
[9445592,"Wand of Stars"],
[9445593,"Wand of the Alicorn"],
[9445594,"Wand of the Frostrose"],
[9445596,"Wardancer's Spear"],
[9445597,"Warding Staff"],
[9445598,"Warhammer of Eruptions"],
[9445600,"Warp Anchor"],
[9445601,"War's Wager"],
[9445602,"Waterskin of Voices"],
[9445606,"Wavecutter"],
[9445607,"Wayfinder Sphere"],
[9445608,"Weapon of Verdict"],
[9445609,"Weaving Wasp Needles"],
[9445610,"Webgrip Bow"],
[9445635,"Whirling Weapons"],
[9445637,"Whirlpool Dart"],
[9445638,"Whispergust Mote"],
[9445639,"Widemouth Bucket"],
[9445640,"Widow's Tea"],
[9445641,"Wildfire Ammunition"],
[9445644,"Wildskin Armor"],
[9445645,"Williwig's Time Stopper"],
[9445646,"Wind and Whirl"],
[9445647,"Wind Riders"],
[9445648,"Wind-Up Merchant"],
[9445649,"Wisp Cloak"],
[9445652,"Wispy Sour",1],
[9445653,"Wraps of the Restless"],
[9445654,"Wyrmling Wristlet"],
[9445665,"Wyrmshide Bow"],
[9445666,"Xibalban Blade"],
[9445667,"Xorn-Sole Boots"],
[9445675,"Yellow Harbinger's Path"],
[382874,"Mind Blade"],
[382908,"Mind Carapace Armor"],
[382885,"Mind Lash"],
[382914,"Shield of Far Sight"],
[36571,"Armor of Gleaming"],
[27022,"Bead of Nourishment"],
[27023,"Bead of Refreshment"],
[27025,"Boots of False Tracks"],
[27026,"Candle of the Deep"],
[36589,"Cast-Off Armor"],
[27039,"Charlatan's Die"],
[27040,"Cloak of Billowing"],
[27041,"Cloak of Many Fashions"],
[27042,"Clockwork Amulet"],
[27043,"Clothes of Mending"],
[27044,"Dark Shard Amulet"],
[27045,"Dread Helm"],
[27046,"Ear Horn of Hearing"],
[27047,"Enduring Spellbook"],
[27048,"Ersatz Eye"],
[27049,"Hat of Vermin"],
[27050,"Hat of Wizardry"],
[27063,"Heward's Handy Spice Pouch"],
[27064,"Horn of Silent Alarm"],
[27065,"Instrument of Illusions"],
[27066,"Instrument of Scribing"],
[27068,"Lock of Trickery"],
[36822,"Moon-Touched Sword"],
[27076,"Mystery Key"],
[27077,"Orb of Direction"],
[27078,"Orb of Time"],
[27079,"Perfume of Bewitching"],
[27082,"Pipe of Smoke Monsters"],
[27108,"Pole of Angling"],
[27112,"Pole of Collapsing"],
[27113,"Pot of Awakening"],
[27114,"Rope of Mending"],
[27115,"Ruby of the War Mage"],
[27116,"Shield of Expression"],
[36837,"Smoldering Armor"],
[27136,"Staff of Adornment"],
[27137,"Staff of Birdcalls"],
[27139,"Staff of Flowers"],
[27140,"Talking Doll"],
[27142,"Tankard of Sobriety"],
[36838,"Unbreakable Arrow"],
[36839,"Walloping Ammunition"],
[27146,"Wand of Conducting"],
[27147,"Wand of Pyrotechnics"],
[27148,"Wand of Scowls"],
[27149,"Wand of Smiles"],
[7102405,"Adze of Annam"],
[7102410,"Armor of Safeguarding"],
[7102411,"Bigby's Beneficent Bracelet"],
[7102412,"Bloodshed Blade"],
[7102418,"Crown of the Wrath Bringer"],
[7102419,"Delver's Claws"],
[7102420,"Elven Thrower"],
[7102421,"Glowrune Pigment"],
[7102422,"Harp of Gilded Plenty"],
[7102423,"Helm of Perfect Potential"],
[7102424,"Horizon Puzzle Cube"],
[7102425,"Lash of Immolation"],
[7102426,"Longbow of the Healing Hearth"],
[7102427,"Lucent Destroyer"],
[7102428,"Mistral Mantle"],
[7102429,"Nimbus Coronet"],
[7102430,"Orb of Skoraeus"],
[7102435,"Prehistoric Figurines of Wondrous Power",1],
[7102436,"Reaper's Scream"],
[7102437,"Ring of Amity"],
[7102438,"Sanctum Amulet"],
[7102439,"Shield of the Blazing Dreadnought"],
[7102440,"Staff of the Rooted Hills"],
[7102441,"Stonebreaker's Breastplate"],
[7102442,"Thunderbuss"],
[7102443,"War Horn of Valor"],
[7102444,"Wayfarer's Boots"],
[7102445,"Wyrmreaver Gauntlets"],
[7102449,"Zephyr Armor"],
[5912491,"Flying Citadel Helm"],
[5912492,"Kagonesti Forest Shroud"],
[5912493,"Mirror of Reflected Pasts"],
[976932,"Arcane Propulsion Arm"],
[215692,"Armblade"],
[984096,"Belashyrra's Beholder Crown"],
[215548,"Cleansing Stone"],
[215652,"Docent"],
[1000370,"Dyrrn's Tentacle Whip"],
[1000466,"Earworm"],
[215549,"Everbright Lantern"],
[215554,"Feather Token (Feather Fall)"],
[977633,"Finder's Goggles"],
[215556,"Glamerweave",1],
[215726,"Imbued Wood Focus"],
[215717,"Keycharm"],
[977672,"Kyrzin's Ooze"],
[982693,"Living Armor"],
[1085653,"Living Gloves"],
[215743,"Orb of Shielding"],
[218255,"Revenant Double-Bladed Scimitar"],
[215719,"Scribe's Pen"],
[215557,"Shiftweave"],
[221458,"Speaking Stone"],
[215558,"Spellshard"],
[1093036,"Uncommon Glamerweave"],
[1091623,"Ventilating Lungs"],
[215700,"Wand Sheath"],
[215721,"Wheel of Wind and Water"],
[1434250,"Acheron Blade"],
[1434251,"Amulet of the Drunkard"],
[1434252,"Arcane Cannon"],
[1434253,"Battering Shield"],
[1434257,"Blade of Broken Mirrors"],
[1434258,"Bloodaxe"],
[1434259,"Breathing Bubble"],
[1434260,"Brooch of Living Essence"],
[1434261,"Butcher's Bib"],
[1434262,"Coin of Delving"],
[1434302,"Corpse Slayer"],
[1434306,"Danoth's Visor"],
[1434307,"Dispelling Stone"],
[1434308,"Duskcrusher"],
[1434309,"Dust of Deliciousness"],
[1434310,"Goggles of Object Reading"],
[1434314,"Grimoire Infinitus"],
[1434318,"Grovelthrash"],
[1434322,"Hide of the Feral Guardian"],
[1434323,"Hunter's Coat"],
[1434327,"Infiltrator's Key"],
[1434331,"Lash of Shadows"],
[1434345,"Last Stand Armor"],
[1434346,"Luxon Beacon"],
[1434350,"Mace of the Black Crown"],
[1434351,"Needle of Mending"],
[1434352,"Nightfall Pearl"],
[1434353,"Orb of the Veil"],
[1434354,"Potion of Maximum Power"],
[1434355,"Potion of Possibility"],
[1434356,"Reincarnation Dust"],
[1434357,"Ring of Obscuring"],
[1434358,"Ring of Temporal Salvation"],
[1434359,"Rod of Retribution"],
[1434363,"Ruin's Wake"],
[1434367,"Silken Spite"],
[1434368,"Spell Bottle"],
[1434369,"Staff of Dunamancy"],
[1434370,"Staff of the Ivory Claw"],
[1434374,"Stormgirdle"],
[1434378,"The Bloody End"],
[1434382,"Verminshroud"],
[1434383,"Vox Seeker"],
[1434423,"Weapon of Certain Death"],
[1434427,"Will of the Talon"],
[1434431,"Wreath of the Prism"],
[318841,"Guild Keyrune",1],
[318846,"Guild Signet"],
[315169,"Illusionist's Bracers"],
[315180,"Mizzium Apparatus"],
[316637,"Mizzium Armor"],
[316755,"Mizzium Mortar"],
[316756,"Moodmark Paint"],
[316763,"Pariah's Shield"],
[316764,"Peregrine Mask"],
[316767,"Pyroconverger"],
[316770,"Rakdos Riteknife"],
[316774,"Skyblinder Staff"],
[316783,"Spies' Murmur"],
[316786,"Sunforger"],
[316788,"Sword of the Paruns"],
[316792,"Voyager Staff"],
[1752516,"Akmon, Hammer of Purphoros"],
[1752517,"Dekella, Bident of Thassa"],
[1752518,"Ephixis, Bow of Nylea"],
[1752519,"Flying Chariot"],
[1752520,"Helm of the Gods"],
[1752521,"Khrusor, Spear of Heliod"],
[1752522,"Mastix, Whip of Erebos"],
[1752526,"Molten Bronze Skin"],
[1752527,"Potion of Aqueous Form"],
[1752528,"Pyxis of Pandemonium"],
[1752529,"Siren Song Lyre"],
[1752530,"Sling Bullets of Althemone"],
[1752531,"Two-Birds Sling"],
[5439866,"Fish Suit"],
[5439867,"Spelljamming Helm"],
[5439868,"Talarith"],
[5439869,"Wildspace Orrery"],
[4239816,"Bottle of Boundless Coffee"],
[4239817,"Cuddly Strixhaven Mascot"],
[4239818,"Lorehold Primer"],
[4239819,"Masque Charm"],
[4239820,"Murgaxor's Orb"],
[4239821,"Prismari Primer"],
[4239822,"Quandrix Primer"],
[4239823,"Silverquill Primer"],
[4239824,"Strixhaven Pennant"],
[4239825,"Witherbloom Primer"],
[7170905,"Agony"],
[7170909,"Armor of the Valiant Soul"],
[7170910,"Boots of Haste"],
[7170911,"Boots of the Vigilant"],
[7170915,"Cabal's Ruin"],
[7170916,"Cataclysm Bolts"],
[7170920,"Circlet of Barbed Vision"],
[7170921,"Coat of the Crest"],
[7170925,"Condemner"],
[7170926,"Corecut Dagger"],
[7170927,"Dagger of Denial"],
[7170931,"Deathwalker's Ward"],
[7170932,"Doublet of Dramatic Demise"],
[7170933,"Earthboard"],
[7170934,"Echo Stone"],
[7170938,"Fenthras"],
[7170939,"Flamefriend Lantern"],
[7170940,"Graz'tchar, the Decadent End"],
[7170945,"Honor's Last Stand"],
[7170946,"Inescapable Lash"],
[7170950,"Kiss of the Changebringer"],
[7170951,"Magician's Judge"],
[7170952,"Mirror of Infinite Transpondence"],
[7170956,"Mythcarver"],
[7170991,"Oceanic Weapon"],
[7170996,"Plate of the Dawnmartyr"],
[7171000,"Pyremaul"],
[7171001,"Raven's Slumber"],
[7171002,"Rod of Mercurial Form"],
[7171003,"Skysail"],
[7171007,"Spire of Conflux"],
[7171011,"Star Razor"],
[7171012,"Stormrider Boots"],
[7171013,"Summer's Dance"],
[7171014,"Tinkertop Boltblaster 1000"],
[7171018,"Titanstone Knuckles"],
[7171022,"Whisper"],
[7171026,"Wraps of Dyamak"],
[3305443,"Harkon's Bite"],
[3305444,"Nepenthe"],
[843387,"Battle Standard of Infernal Power"],
[842440,"Blade of Avernus"],
[840019,"Fane-Eater"],
[843430,"Gauntlets of Flaming Fury"],
[842365,"Hellfire Weapon"],
[840057,"Helm of Devil Command"],
[842254,"Infernal Puzzle Box"],
[842273,"Matalotok"],
[842285,"Obsidian Flint Dragon Plate"],
[843176,"Shield of the Hidden Lord"],
[254340,"Smokepowder"],
[842308,"Soul Coin"],
[842321,"Sword of Zariel"],
[3001253,"Alchemy Jug (Blue)"],
[3001254,"Alchemy Jug (Orange)"],
[3001255,"Cracked Driftglobe"],
[3001256,"Gloves of Soul Catching"],
[3001257,"Nether Scroll of Azumar"],
[3001258,"Orcus Figurine"],
[3001259,"Radiance"],
[3001260,"Serpent Scale Armor"],
[3001261,"Serpent's Fang"],
[3001262,"Staff of Fate"],
[3001263,"Stonky's Ring"],
[3001264,"Watchful Helm"],
[4698477,"Earring of Message"],
[4698481,"Jewel of Three Prayers"],
[4698482,"Medal of Muscle"],
[4698483,"Medal of the Conch"],
[4698484,"Medal of the Horizonback"],
[4698485,"Medal of the Maze"],
[4698486,"Medal of the Meat Pie"],
[4698487,"Medal of the Wetlands"],
[4698488,"Medal of Wit"],
[4698489,"Ring of Red Fury"],
[4698490,"Ruidium Armor"],
[4698527,"Ruidium Shield"],
[4698537,"Ruidium Weapon"],
[4698540,"Teleportation Tablet"],
[5527,"Blood Spear"],
[5554570,"Crusader's Shortsword"],
[5528,"Gulthias Staff"],
[5529,"Holy Symbol of Ravenkind"],
[5530,"Icon of Ravenloft"],
[5531,"Saint Markovia's Thighbone"],
[5554585,"Shield of the Silver Dragon"],
[5532,"Sunsword"],
[5554591,"Yester Hill Axe"],
[8225886,"Demon Skin"],
[8225887,"Iggwilv's Horn"],
[8225888,"Potion of Polychromy"],
[8225889,"Tasha's Creeping Keelboat"],
[602337,"Charm of Plant Command"],
[602362,"Cursed Luckstone"],
[602376,"Helm of Underwater Action"],
[606438,"Pipe of Remembrance"],
[606442,"Pressure Capsule"],
[606453,"Sekolahian Worshiping Statuette"],
[2188377,"Abracadabrus"],
[2188378,"Cauldron of Plenty"],
[2188379,"Hook of Fisher's Delight"],
[2188390,"Lantern of Tracking"],
[2188391,"Orc Stone"],
[5534,"Piwafwi (Cloak of Elvenkind)"],
[333435,"Professor Orb"],
[2188392,"Professor Skant"],
[2188397,"Psi Crystal"],
[2188398,"Scroll of Tarrasque Summoning"],
[2188399,"Scroll of the Comet"],
[2188400,"Shield Guardian Amulet"],
[2188449,"The Codicil of White"],
[2188402,"Thermal Cube"],
[2188403,"Ythryn Mythallar"],
[1144990,"Blood of the Lycanthrope Antidote"],
[1145000,"Bridle of Capturing"],
[5580,"Claws of the Umber Hulk"],
[1146257,"Crown of the Forest"],
[5294571,"Hammock of Worlds"],
[1145872,"Ioun Stone of Vitality"],
[1144419,"Mummy Rot Antidote"],
[254337,"Paper Bird"],
[1143978,"Ruinblade"],
[5536,"Spell Gem",1],
[5542,"Spell Gem (Amber)"],
[5541,"Spell Gem (Bloodstone)"],
[5547,"Spell Gem (Diamond)"],
[5543,"Spell Gem (Jade)"],
[5539,"Spell Gem (Lapis Lazuli)"],
[5538,"Spell Gem (Obsidian)"],
[5540,"Spell Gem (Quartz)"],
[5546,"Spell Gem (Ruby)"],
[5545,"Spell Gem (Star Ruby)"],
[5544,"Spell Gem (Topaz)"],
[1147023,"The Infernal Machine of Lum the Mad"],
[1146940,"Thessaltoxin Antidote"],
[6256176,"Book of Vile Darkness (Variant)"],
[6256177,"Constantori's Portrait"],
[6256178,"Shard of Xeluan"],
[6256184,"Shard Solitaire"],
[351877,"Blade of the Medusa"],
[351886,"Deck of Several Things"],
[351892,"Galder's Bubble Pipe"],
[351897,"Gambler's Blade"],
[351902,"Heward's Hireling Armor"],
[354050,"Ioun Stone of Historical Knowledge"],
[354061,"Ioun Stone of Language Knowledge"],
[354054,"Ioun Stone of Natural Knowledge"],
[354058,"Ioun Stone of Religious Knowledge"],
[354066,"Ioun Stone of Self-Preservation"],
[354047,"Ioun Stone of Supreme Intellect"],
[351912,"Leather Golem Armor"],
[351917,"Polymorph Blade"],
[351921,"Powered Armor"],
[5533,"Dawnbringer"],
[5535,"Piwafwi of Fire Resistance"],
[5537,"Stonespeaker Crystal"],
[5548,"Wand of Viscid Globs"],
[7247067,"Bracers of Celerity"],
[7247068,"Cape of Enlargement"],
[7247069,"Dragonguard"],
[7247070,"Flayer Slayer"],
[7247071,"Hew"],
[7247072,"Lightbringer"],
[7247073,"Luminous War Pick"],
[7247081,"Mind Crystal",1],
[7247082,"Mindblasting Cap"],
[7247083,"Mindguard Crown"],
[7247084,"Mudslick Tower"],
[7247085,"Netherese Ring of Protection"],
[7247086,"Potion of Psionic Fortitude"],
[7247087,"Ring of the Orator"],
[7247088,"Spider Staff"],
[7247089,"Staff of Defense"],
[7247090,"Statuette of Augury"],
[7393974,"Mimir"],
[7393975,"Portal Compass"],
[7393976,"Sensory Stone"],
[5578,"Balloon Pack"],
[5579,"Bottled Breath"],
[5581,"Devastation Orb"],
[5590,"Drown"],
[5591,"Ironfang"],
[5588,"Lost Crown of Besilmer"],
[5589,"Orcsplitter"],
[5582,"Seeker Dart"],
[5585,"Storm Boomerang"],
[5592,"Tinderstrike"],
[5584,"Weird Tank"],
[5593,"Windvane"],
[5586,"Wingwear"],
[8707551,"Daoud's Wondrous Lanthorn"],
[8707552,"Heretic"],
[8707553,"Staff of Ruling"],
[883354,"Bonecounter"],
[5510,"Banner of the Krig Rune"],
[5511,"Blod Stone"],
[5512,"Claw of the Wyrm Rune"],
[5513,"Conch of Teleportation"],
[5514,"Gavel of the Venn Rune"],
[5515,"Gurt's Greataxe"],
[5516,"Ingot of the Skold Rune"],
[5517,"Korolnor Scepter"],
[5518,"Navigation Orb"],
[5519,"Opal of the Ild Rune"],
[5520,"Orb of the Stein Rune"],
[5521,"Pennant of the Vind Rune"],
[5522,"Potion of Giant Size"],
[5523,"Robe of Serpents"],
[5524,"Rod of the Vonindod"],
[5525,"Shard of the Ise Rune"],
[5526,"Wyrmskull Throne"],
[9288,"Amulet of Protection from Turning"],
[9290,"Balance of Harmony"],
[9291,"Bracelet of Rock Magic"],
[9294,"Eagle Whistle"],
[9297,"Hell Hound Cloak"],
[9390,"Javelin of Backbiting"],
[9305,"Loadstone"],
[11223,"Mirror of the Past"],
[9316,"Night Caller"],
[9355,"Potion of Mind Control",1],
[9319,"Robe of Summer"],
[9320,"Shatterspike"],
[9379,"Spear of Backbiting"],
[9325,"Stone of Ill Luck"],
[9328,"Wand of Entangle"],
[9349,"Waythe"],
[3895563,"Bobbing Lily Pad"],
[3895564,"Chromatic Rose"],
[3895565,"Dust of Corrosion"],
[3895566,"Eldritch Staff"],
[3895570,"Iggwilv's Cauldron"],
[3895571,"Ornithopter of Flying"],
[3895572,"Pixie Dust"],
[3895573,"Potion of Advantage"],
[3895575,"Scissors of Shadow Snipping"],
[3895576,"Snicker-Snack"],
[3895577,"Steel"],
[3895579,"Witchlight Vane"],
[3895580,"Witchlight Watch"],
[3895581,"Woodcutter's Axe"],
[21712,"Amulet of the Black Skull"],
[21716,"Bookmark"],
[21721,"Ghost Lantern"],
[21724,"Mask of the Beast"],
[21727,"Ring of Winter"],
[21731,"Scorpion Armor"],
[21733,"Staff of the Forgotten One"],
[21941,"Yklwa, +1"],
[21942,"Yklwa, +2"],
[21943,"Yklwa, +3"],
[5601,"Black Dragon Mask"],
[13575,"Blue Dragon Mask"],
[9043,"Draakhorn"],
[5715467,"Dragongleam"],
[9044,"Dragontooth Dagger"],
[13576,"Green Dragon Mask"],
[5602,"Hazirawn"],
[5603,"Insignia of Claws"],
[9046,"Mask of the Dragon Queen"],
[13577,"Red Dragon Mask"],
[1031902,"Tankard of Plenty"],
[5604,"Wand of Winter"],
[13578,"White Dragon Mask"],
[253562,"Azuredge"],
[253567,"Badge of the Watch"],
[253576,"Blackstaff"],
[253604,"Bracer of Flying Daggers"],
[253611,"Dragonstaff of Ahghairon"],
[253617,"Feather of Diatryma Summoning"],
[254335,"Knave's Eye Patch"],
[254336,"Lord's Ensemble"],
[254338,"Ring of Truth Telling"],
[254348,"Stone of Golorr"],
[333407,"Black Crystal Tablet"],
[333395,"Blast Scepter"],
[372030,"Chest of Preserving"],
[351632,"Circlet of Human Perfection"],
[336928,"Dagger of Blindsight"],
[333423,"Dodecahedron of Doom"],
[342879,"Helm of the Scavenger"],
[333415,"Horn of the Endless Maze"],
[333399,"Horned Ring"],
[333428,"Orb of Gonging"],
[954138,"Potion of Comprehension"],
[954156,"Potion of Watchful Rest"],
[528080,"Propeller Helm"],
[342867,"Shield of the Uven Rune"],
[5715530,"Tearulai"],
[215714,"Bag of Bounty"],
[215546,"Band of Loyalty"],
[215715,"Inquisitive's Goggles"],
[215718,"Rings of Shared Suffering"],
[9733443,"Basket of Sandwiches"],
[8164324,"Box of Many Threads"],
[8164456,"Death March Boots"],
[9348101,"Draconic Eyes (Common)"],
[9527750,"Dragon Claw Gloves"],
[7733937,"Frozen Star - Frosty Flake"],
[7733998,"Magnificent Mulled Mead"],
[8669840,"Alchemist's Rig"],
[8164479,"Book of the Damned"],
[8669892,"Contractor's Weapon"],
[11913859,"Diva's Staff"],
[9348125,"Draconic Eyes (Uncommon)"],
[8670076,"Gauntlet of Vines"],
[7733964,"Gingerbread Wall"],
[7734256,"Icicle Lance"],
[8164029,"Looking Glass of the Horizon"],
[8164301,"Ludari's Strand"],
[8670130,"Opal of Elements"],
[8670149,"Potion of Casting"],
[8163975,"Rope of Boarding"],
[9511008,"Scaleshot Bow"],
[8670101,"Secret Identity Mask"],
[11499385,"Bile/Flame/Fume/Rime/Shock Tongue Gem"],
[10462524,"Boots of Grooving"],
[9530543,"Boots of the Dragon's Stride"],
[8159093,"Buccaneer's Magic Cannon"],
[10262325,"Chains of Adaptive Reach"],
[9348150,"Draconic Eyes (Rare)"],
[9510982,"Dragonheart Bowstring"],
[8164342,"Life Bind Candle"],
[11814197,"Potion of the Spectacular Statue"],
[8670197,"Rod of Ricocheting"],
[8164093,"Tri Sight Mirror"],
[10491606,"Zahnt Steel Weapon"],
[11528568,"Deathlight Gauntlets"],
[11822148,"Hexfire Apparatus"],
[11796994,"Prismatic Mirage"],
[11474948,"Sparkmaker Model 5"],
[11822102,"Spellbound Wrappings"],
[11553076,"Trixian Relicshaped Weapon"],
[11693116,"Robe of the Archdruid"],
[12068332,"Crypton Armor"],
[11986820,"Warden's Verdict"],
[11285648,"Bone Charm",1],
[9785097,"Ebon-Touched Ring",1],
[9785008,"Fireheart Band",1],
[9785146,"Glistening Pendant",1],
[9785046,"Warrior's Standard",1]
],
"forms":{"potion of healing":"potions of healing","potion of greater healing":"potions of healing","potion of superior healing":"potions of healing","potion of supreme healing":"potions of healing"}
};
// words that are only needed once a character comes from D&D Beyond. buildsheet.py puts them in import.js and not in the page,
// so nothing may use them before ddb.load() is through
var THEIRSAY = {
  "private": "D&D Beyond won't show this character. Set it to Public there: open it, Edit, then Character Privacy on the Home page. Then try again.",
  gone: "D&D Beyond has no character with this number. Copy the address of your character again, all of it.",
  refused: "D&D Beyond didn't give us this character. It may be private, or the link is wrong. To set it to Public open it there, then Edit, then Character Privacy on the Home page.",
  notchar: "That's a D&D Beyond link, but not one to a character. Open your character there and copy the address.",
  nolink: "That's not a link to a D&D Beyond character. One looks like this: www.dndbeyond.com/characters/12345678",
  ours: "That's a character from this page.",
  link: "That's the link again, so the copy didn't work. " + (APPLE ? "Try it once more." : "Save the page and open the file instead."),
  nodata: "That's not the data. If the page only had a line or two, the character isn't set to Public. If it was full of text, " + (APPLE ? "copy it once more." : "save the page and open the file."),
  empty: "Nothing was pasted.",
  half: "A part of it is missing. Copy it again" + (APPLE ? "." : ", or save the page and open the file."),
  page: "Your browser saved a web page and not the text. Try the copy way, or another browser.",
  other: "That's not a character from D&D Beyond. Nothing was opened.",
  big: "That's too big for a character, so it wasn't opened. Is it the right link or file?",
  busy: "Too many asked just now. Try again later, or bring it over yourself:",
  down: "That didn't work just now. Look if the link is right, or bring it over yourself:",
  broken: "We couldn't read this one, so nothing was opened. D&D Beyond may have changed how it sends characters. If it stays that way let me know."
};
// some go by how it came
function noSay(no) {
  var way = ddb.now.way;
  if (no == "half" && way == "file") return "A part of it is missing. Save the page again when it's loaded to the end.";
  if (no == "empty" && way == "file") return "There's nothing in that file.";
  if (no == "empty" && way == "link" && !ddb.now.steps) return "Paste the link of your character first" + (RELAY ? "." : ", then the steps come up.");
  return THEIRSAY[no];
}

// what went in as something else. x is their name and y is ours, both ready for the page. same: they're called the same. own: ours is Aurora's own
var CHANGED = {
  "2024": function(x){ return x + " is the 2024 one there. Here it's the 2014 one." },
  renamed: function(x, y){ return x + " is from 2024. Here it's " + y + "." },
  name: function(x, y, same, own){ return same && own ? x + " is a homebrew copy there. Here it's Aurora's own from World Anvil, and that's the one that counts. Look if your sheet there does the same." : same ? x + " was matched by its name." : x + " went in as " + y + ", by its name." },
  copy: function(x, y, same){ return x + " is homebrew there with the name of an official one. Look if " + (same ? "ours" : y) + " does the same." },
  form: function(x, y){ return x + " is a form of " + y + "." },
  "short": function(x, y){ return x + " went in as " + y + ", without what stands behind the name." },
  other: function(x, y){ return x + " has the number of " + y + " there. Is that right?" },
  parent: function(x, y){ return x + " is a kind of " + y + " we don't have, so it's " + y + "." }
};
var KINDWORD = {"class": "a class", sub: "a subclass", species: "a species", background: "a background", feat: "a feat", pick: "a pick", raise: "a raise", bonus: "a bonus", spell: "a spell", item: "an item",
  score: "a score", hp: "hit points", coins: "a coin", value: "a changed number", attack: "an attack", training: "training", sense: "a sense", speed: "a speed", defense: "a defense", creature: "a creature",
  optional: "an optional feature", origin: "a changed trait", choice: "a pick", option: "a pick"};
// what couldn't be placed. is: the kind. y: where it hangs, "" when that isn't known. kept: the questions are over
var LEFTSAY = {
  unknown: function(is){ return "We don't know it, so " + (is == "class" ? "only its levels count." : /^(pick|spell|sub|choice|option)$/.test(is) ? "it's not here." : "it's only a name.") },
  several: function(is, y, kept){ return "More than one of ours fits" + (kept ? ", and none was picked." : ". Pick one above.") },
  second: function(){ return "This class has a subclass already." },
  level: function(){ return "Its level can't be right." },
  unnamed: function(){ return "D&amp;D Beyond doesn't say what it is." },
  norow: function(){ return "It's picked there, but what it gives didn't come along." },
  nofeat: function(){ return "It belongs to a feat that isn't there." },
  kind: function(){ return "A kind of pick we haven't seen before." },
  noplace: function(){ return "This page has no place for it yet." },
  where: function(is, y){ return "We couldn't see where it comes from" + (y ? ", so we put it on " + y + ". Look it over." : ".") },
  untrained: function(){ return "Doubled there, but nothing makes them trained in it." },
  unread: function(){ return "We couldn't read it." },
  novalue: function(){ return "It has no number there." },
  broken: function(){ return "It came without a name." },
  range: function(){ return "Left out, because the number can't be right." },
  item: function(){ return "Something they wear gives it. Write it down on the sheet if it counts." },
  sometimes: function(){ return "It only counts sometimes there. Look it up and write it down on the sheet." },
  extra: function(is, y){ return (y ? capital(y) : "Something") + " gives it there and not in our data. We wrote it down." },
  feature: function(is, y){ return (y ? "From " + y + " there, a feature we don't know by that name." : "From an optional feature we can't name.") + " If it's missing in the numbers, write it down on the sheet." },
  always: function(){ return "It's always prepared there. Here it's one of their spells, prepare it like the others." },
  count: function(){ return "We couldn't read how many there are, so it's one." },
  past20: function(){ return "A character stops at level 20. The levels past that are left out." },
  twice: function(){ return "This class stands there twice. We added the levels up." },
  open: function(){ return "Nothing's picked on it there. Pick it there and here." }
};

// the sentences. where they stand is in SAIDAT, and the ones that aren't in it go under Look These Over
var PARTWORD = {inventory: "things in the bag", classSpells: "spells", spells: "spells from traits, feats and features", feats: "feats", choices: "picks", options: "picks from a list", race: "species", background: "background", characterValues: "changed numbers",
  stats: "base scores", bonusStats: "bonuses on scores", overrideStats: "scores typed over", modifiers: "what everything gives", classes: "classes", optionalClassFeatures: "optional features"};
var PARTOF = {race: "the species", "class": "the classes", background: "the background", feat: "feats", choiceDefinitions: "their names"};
function partWord(k) {
  var p = String(k).split(".");
  return word(PARTWORD, p[0], "something else") + (p.length > 1 ? " (" + word(PARTOF, p[1], "a part of it") + ")" : "");
}
var MOST = {item: "1,000 things", option: "1,000 options", spell: "1,000 spells", feat: "100 feats", "class": "40 classes", choice: "1,000 picks", modifier: "some of the bonuses", value: "1,000 changed numbers", optional: "200 optional features", origin: "200 changed traits"};
var SAIDAT = {missing: "top", over: "top", "2024": "top", high: "numbers", broken: "left", ac: "no", speed: "no", infusions: "no", nohp: "no"};
var SAID = {
  missing: function(s){ return "D&amp;D Beyond didn't send these in a way we know: " + esc(listed((s.names || []).map(partWord))) + ". They're not in here." },
  over: function(s){ return "There's too much of something to read all of it. We stopped after " + esc(listed((s.names || []).map(function(k){ return word(MOST, k, "200 of a kind") }))) + "." },
  "2024": function(){ return "This character uses the 2024 rules. Aurora plays 2014, so what we could match went on its 2014 version. Look through the lists before you keep it." },
  order: function(){ return "D&amp;D Beyond doesn't say in which order you took your classes. We put the first one first, then the others. You can change it under Edit once it's kept." },
  backup: function(){ return "The raises are from the background there, the 2024 way. 2014 has them on the species." },
  twice: function(s){ return "You have <b>" + esc(s.name) + "</b> twice. We couldn't see which pick belongs to which." },
  book: function(s){ return "Look over the spellbook: we took " + plural(+s.n, "spell") + " as your book." + (s.sure ? "" : " Are all of them in it?") },
  // counted by name. the same thing can be in the bag twice
  items2024: function(s){ var n = (s.names || []).length || +s.n; return (n == 1 ? "1 thing is" : n + " things are") + " the 2024 version there. Here " + (n == 1 ? "it's the 2014 one" : "they're the 2014 ones") + ": " + esc(some(s.names, 8)) + "." },
  picklevel: function(s){ return "D&amp;D Beyond doesn't say at which level you took each of these: " + esc(listed(s.names || [])) + ". If you take levels back here, all of them stay, so look them over then." },
  spelllevel: function(){ return "D&amp;D Beyond doesn't say at which level you learned each spell. If you take levels back here, all of them stay, so look them over then." },
  high: function(s){ return esc(listed((s.names || []).map(function(a){ return ABN[a] || a }))) + ((s.names || []).length == 1 ? " comes" : " come") + " to more than 20. D&amp;D Beyond may stop at 20, we add everything." },
  notworn: function(s){ return "These aren't worn or attuned there, so they don't count: " + esc(some(s.names, 8)) + "." },
  broken: function(s){ return (s.n == 1 ? "1 row" : +s.n + " rows") + " couldn't be read." },
  ac: function(){ return "Armor class." },
  speed: function(){ return "Speed." },
  infusions: function(){ return "Which infusions you know. They go under Still To Pick." },
  nohp: function(){ return "Hit points. They go under Numbers." }
};
var MAY = {start: "Start Bonus", "prestige:4": "Prestige 4", "prestige:8": "Prestige 8", tome: "A Tome", species: "Species", background: "Background", training: "Training", dm: "The DM"};
var BOOKS = {PA: "Aurora", PHB: "Player's Handbook", DMG: "Dungeon Master's Guide", MPMM: "Monsters of the Multiverse", VGM: "Volo's Guide", MTF: "Mordenkainen's Tome of Foes", ERLW: "Eberron", EGW: "Wildemount", SCAG: "Sword Coast", GGR: "Ravnica",
  MOT: "Theros", AAG: "Astral Adventurer's Guide", FTD: "Fizban's", VRGR: "Van Richten's Guide", TCE: "Tasha's", DSotDQ: "Dragonlance", SCC: "Strixhaven", AI: "Acquisitions Incorporated"};
// what's drawn for a character from D&D Beyond: the steps, What Came In and the list that stays on the sheet. it's in import.js like
// theirs.js, so nothing may call it before late() says yes. every name in here is a stranger's and goes through esc()

// a sentence out of one of the tables, or the plain one when the code is new to us
function word(table, k, plain) { return has(table, k) ? table[k] : plain }
function some(names, n) {
  names = Array.isArray(names) ? names : [];
  return names.length > n + 1 ? names.slice(0, n).join(", ") + " and " + (names.length - n) + " more" : listed(names);
}
function each(o, fn) { return Object.keys(o).map(function(k){ return fn(k, o[k]) }) }

// the steps
// form and file: the box to paste in and the button for a file
function stepsView(form, file) {
  var ua = navigator.userAgent, android = /Android/i.test(ua), k = /Macintosh/.test(ua) ? "Cmd" : "Ctrl", up = /^(busy|down)$/.test(ddb.now.no), copying, saving;
  copying = android || APPLE ? "Press and hold a word there, then Select All, then Copy." : "Press " + k + "+A there, then " + k + "+C." + (/Firefox/.test(ua) ? " In Firefox there's also Copy on top of that page." : "");
  saving = android ? "In Chrome that's the three dots on top, then Download." : "Press " + k + "+S there." + (/Firefox/.test(ua) ? " In Firefox there's also Save on top of that page." : "");
  function li(s) { return "<li>" + s + "</li>" }
  return (up ? "" : "<p>Our page can't read D&amp;D Beyond by itself, so you bring the character over. It takes two steps.</p>") + '<ol class="steps">' +
    li('<a class="btn go" href="' + esc(ddb.address()) + '" target="_blank" rel="noopener noreferrer"' + focusKey("open the data") + ">Open The Data</a><p>It's a page full of text, that's right. If there's only a line or two, the character isn't set to Public yet. Open it on D&amp;D Beyond, press Edit and look for Character Privacy on the Home page.</p>") +
    (android ? li("<p>Save that page. " + saving + " Then come back and open the file here.</p>" + file) + "</ol><p>Or copy all of it and paste it here. " + copying + "</p>" + form :
      li("<p>Select all of it, copy it, come back and paste it here. " + copying + "</p>" + form) + "</ol>" + (APPLE ? "" : "<p>Or save that page and open the file here. " + saving + "</p>" + file)) +
    (APPLE ? "<p class=\"faint\">We haven't tried this on an iPhone or iPad. If it doesn't work, nothing's lost: do it on a computer and send the character over with its link from this page.</p>" : "");
}

// one of ours by its key, or by its number when it's an item
var LISTOF = {feat: "feats", spell: "spells", species: "species", background: "backgrounds", item: "items"};
function ourName(is, to) {
  var rows = has(LISTOF, is) ? NAMES[LISTOF[is]] : [], at = is == "item" ? 0 : 1, i;
  for (i = 0; i < rows.length; i++) if (String(rows[i][at]) === String(to)) return rows[i][at + 1];
  return typeof to == "string" && BY[to] ? BY[to].name : "";
}
// is it Aurora's own? those have no number on D&D Beyond
function auroras(is, to) {
  if (is == "sub") return NAMES.pa.indexOf(to) >= 0;
  return (has(LISTOF, is) && is != "item" ? NAMES[LISTOF[is]] : []).some(function(r){ return r[1] === to && (is == "species" ? r[3] == "PA" : !r[0]) });
}
// where something hangs, in the middle of a sentence. what isn't one of our sources is a name of theirs
var FROMWORD = {species: "the species", background: "the background", "class": "a class", feat: "a feat", typed: ""};
function fromWord(of) {
  if (typeof of != "string") return "";
  return has(FROMWORD, of) ? FROMWORD[of] : BY[of.split(":")[0]] || of.indexOf("prestige:") == 0 ? sourceName(of) : of;
}
function changedRow(r) {
  var y = ourName(r.is, r.to), x = typeof r.name == "string" && r.name ? r.name : "Something", same = x.toLowerCase() == y.toLowerCase(), fn = word(CHANGED, r.why, null);
  if (!fn || !y) return "<b>" + esc(x) + "</b> isn't quite the same here" + (y && !same ? ", it's " + esc(y) : "") + ". Look it over.";
  return fn("<b>" + esc(x) + "</b>", esc(y), same, auroras(r.is, r.to));
}
// kept: it's on the sheet already, so there's no question above it
function leftRow(r, kept) {
  var is = r.is, x = typeof r.name == "string" ? r.name : "", kind = word(KINDWORD, is, "something"), from = fromWord(r.of), why;
  if (is == "value" && r.why == "unread") return "You changed " + (/^\d+$/.test(x) ? plural(+x, "number") : "a number") + " there that we can't read.";
  if (is == "score" || is == "raise") x = ABN[x] || x;
  if (is == "spell") x = ourName(is, x) || x;
  if (is == "hp") { x = word({Base: "Hit points", Bonus: "Bonus hit points", "Typed over": "The hit points you typed"}, x, x); kind = "" }
  why = word(LEFTSAY, r.why, null);
  why = why ? why(is, esc(from), kept) : "We couldn't place it.";
  // where it's from stands in some of the sentences already
  if (/^(extra|feature|where)$/.test(r.why)) from = "";
  return "<b>" + (x ? esc(x) + "</b>" + (kind ? ", " + kind : "") : esc(capital(kind || "Something")) + "</b>") + (from ? (is == "sub" ? " of " : " from ") + esc(from) : "") + ". " + why;
}
function rowsIn(v) { return (Array.isArray(v) ? v : []).filter(check.plainObj) }
function longList(key, rows) {
  var all = isopen["all " + key], n = rows.length;
  if (!n) return "";
  return '<ul class="picked">' + (all || n < 12 ? rows : rows.slice(0, 10)).map(function(x){ return "<li>" + x + "</li>" }).join("") + "</ul>" +
    (n < 12 ? "" : '<div class="acts">' + '<button type="button" class="btn" aria-expanded="' + !!all + '"' + hook(function(){ isopen["all " + key] = !all; draw() }) + focusKey("all " + key) + ">" + (all ? "Show Only 10" : "Show All " + n) + "</button></div>");
}
function group(title, inner) { return inner ? "<h3>" + title + "</h3>" + inner : "" }
function coinWords(o) { return ["pp", "gp", "ep", "sp", "cp"].filter(function(k){ return has(o, k) && o[k] }).map(function(k){ return o[k] + " " + k }).join(", ") }

// the questions

function answered(id, v) {
  var s = ddb.answer(id, v);
  if (s.no) return tell(s.say);
  msg = null; came = [s.got]; showCame(s.got);
  $("say").textContent = "The numbers are worked out again.";
}
// a menu was changed. i is the row in ask
function askPicked(i, v) {
  var a = came && came[0].res.ask[i], k;
  if (!a) return;
  k = "split " + a.id;
  isopen[k] = v == "more";
  if (v == "more") return draw();
  if (v === "") return answered(a.id, null);
  answered(a.id, a.is == "prestige" ? +v : v.charAt(0) == "[" ? JSON.parse(v) : v);
}
function mayWords(may) { return may.map(function(k){ return [k, word(MAY, k, k)] }) }
function raises(up) { return listed(AB.filter(function(a){ return has(up, a) && up[a] }).map(function(a){ return signed(up[a]) + " " + ABN[a] })) }
function sixBoxes(id, vals, min, max) {
  return AB.map(function(a){ return field(a, ABN[a], '<input type="number" inputmode="numeric" name="' + a + '" min="' + min + '" max="' + max + '" value="' + (has(vals, a) && vals[a] ? vals[a] : "") + '"' + focusKey(id + " " + a) + ">") }).join("");
}
function readSix(f, min, max) {
  var o = {}, bad = false;
  AB.forEach(function(a){
    var v = f.elements[a].value.trim(), n = wholeNumber(v, min, max);
    if (f.elements[a].validity.badInput || v && n === null) bad = true; else if (n) o[a] = n;
  });
  return bad ? null : o;
}
function askRow(a, i) {
  var said = has(ddb.now.said, a.id) ? ddb.now.said[a.id] : null, note = "", up = came[0].c.prestige || 0, s;
  function menu(q, rows, on) { return "<label><span>" + esc(q) + '</span> <select data-ask="' + i + '"' + focusKey("ask " + a.id) + ">" + options(rows, on) + "</select></label>" }
  function back() { return said === null ? "" : link("take it back", function(){ answered(a.id, null) }) }
  function pick(rows) { return [["", "pick one"]].concat(rows) }
  if (a.is == "kind") s = menu("What is this character?", a.may.map(function(k){ return [k, word(KINDSAY, k, k)] }), said || a.pick);
  else if (a.is == "prestige") {
    s = menu("What prestige are they at?", pick([0, 1, 2, 3, 4, 5, 6, 7, 8].map(function(n){ return [n, n || "0, none yet"] })), said === null ? "" : said);
    if (up > (said || 0)) note = "At least " + up + ", because of an answer below.";
  }
  else if (a.is == "feat") s = menu(a.name + " was added by hand there. What is it from?", pick(mayWords(a.may)), said || "");
  else if (a.is == "score") s = menu(a.id == "hemocraft" ? "Which score does their hemocraft go by?" : a.id == "maneuver" ? "Which score do their maneuvers go by?" : "Which score does it go by?", pick(a.may.map(function(k){ return [k, ABN[k] || k] })), said || "");
  else if (a.is == "species") s = menu("Which one is " + a.name + "?", pick(a.may.map(function(x){ return [x.key, x.name + (x.book ? ", " + word(BOOKS, x.book, x.book) : "")] })), said || "");
  else if (a.is == "bonus") s = bonusRow();
  else if (a.is == "up") s = '<form class="line small"' + hook(function(f){
    var o = readSix(f, -10, 10);
    if (!o) return tell("Each raise has to be a whole number from -10 to 10.");
    sent = f; answered(a.id, o);
  }) + '><p class="q">' + esc("Their species gives " + (raises(a.up) || "no raises") + " there" + (a.want ? ", and ours gives " + a.want + " in all" : "") + ". Is that right?") + "</p>" + sixBoxes(a.id, said || a.up, -10, 10) + '<button class="btn"' + focusKey("save " + a.id) + ">" + (said ? "Change It" : "That's Right") + "</button>" + back() + "</form>";
  else if (a.is == "base") s = '<form class="line small"' + hook(function(f){
    var o = readSix(f, 1, 2);
    if (!o) return tell("The start bonus is 1 or 2 on a score.");
    if (!Object.keys(o).length) return tell("Say on which score it is, or press It Isn't In There.");
    sent = f; answered(a.id, o);
  }) + '><p class="q">These base scores are none of the ways Aurora makes them: ' + esc(scoreLine(came[0].res.raw.c.scores)) + ". Is the start bonus in there already?</p>" + '<p class="faint">Then say how much of it is on which score.</p>' + sixBoxes(a.id, said || {}, 1, 2) +
    '<button class="btn"' + focusKey("save " + a.id) + ">It's In There</button>" + press("It Isn't In There", function(){ answered(a.id, {}) }, "btn", said && !Object.keys(said).length ? ' aria-pressed="true"' : "") + back() + "</form>";
  else s = "<p>D&amp;D Beyond has something here that this page can't ask about yet" + (a.name ? ": " + esc(a.name) : "") + ".</p>";
  return '<div class="ask">' + s + (note ? '<p class="faint">' + note + "</p>" : "") + "</div>";

  function bonusRow() {
    var n = a.n, big = Math.abs(n) > 1, splits = n == 4 ? [[["start", 2], ["prestige:4", 2]]] : n == 6 ? [[["start", 2], ["prestige:8", 4]]] : [], on = Array.isArray(said) ? JSON.stringify(said) : said || "", open, rows, s;
    rows = splits.map(function(x){ return [JSON.stringify(x), x.map(function(p){ return signed(p[1]) + " " + (p[0] == "start" ? "at the start" : "at prestige " + p[0].slice(9)) }).join(" and ")] });
    // the split is one of the menu's own: it stands there by itself, and any other has its boxes open
    open = big && (isopen["split " + a.id] || Array.isArray(said) && !rows.some(function(r){ return r[0] == on }));
    s = menu("D&D Beyond has " + signed(n) + " " + ABN[a.to] + " typed in by hand. What is it?", pick(rows.concat(n == 4 ? [["prestige:8", "+4 at prestige 8"]] : [], mayWords(a.may).filter(function(m){ return n != 4 || m[0] != "prestige:8" }), big ? [["more", "More than one of these"]] : [])), open ? "more" : on);
    if (open) s += '<form class="line small"' + hook(function(f){
      var parts = [], t = 0, bad = false;
      a.may.forEach(function(k){
        var e = f.elements[k], v = wholeNumber(e.value, -10, 10);
        if (e.validity.badInput || e.value.trim() && v === null || v && v < 0 != n < 0) bad = true; else if (v) { parts.push([k, v]); t += v }
      });
      if (bad || Math.abs(t) > Math.abs(n)) return tell("The parts have to be whole numbers, and together no more than " + signed(n) + ".");
      if (!t) return tell("Put a number at one of them.");
      sent = f; isopen["split " + a.id] = false; answered(a.id, parts);
    }) + ">" + mayWords(a.may).map(function(m){
      var p = Array.isArray(said) ? said.filter(function(x){ return x[0] == m[0] })[0] : null;
      return field(m[0], m[1], '<input type="number" inputmode="numeric" name="' + esc(m[0]) + '" value="' + (p ? p[1] : "") + '"' + focusKey(a.id + " " + m[0]) + ">");
    }).join("") + '<button class="btn"' + focusKey("save " + a.id) + ">Save</button></form>";
    note = said !== null && a.rest ? signed(a.rest) + " of it stays a line by hand." : "";
    return s;
  }
}

// what came in

function scoreLine(s) { return AB.map(function(a){ return capital(a) + " " + (typeof s[a] == "number" ? s[a] : "?") }).join(", ") }
function trainedIn(w, names, front, twice) {
  return names.filter(function(x){ return (w.lines[front + x] || []).some(function(l){ return twice ? l.say == "Proficiency bonus, doubled" : /^Proficiency bonus/.test(l.say) }) });
}
function differRow(d) {
  var x = ABN[d.name] || d.name, un = d.here ? "here and not there" : "there and not here";
  function n(v) { return typeof v == "number" ? v : "not filled in" }
  return esc(d.is == "score" ? x + " is " + n(d.there) + " there and " + n(d.here) + " here." : d.is == "skills" ? x + " is trained " + un + "." : d.is == "expert" ? x + " is doubled " + un + "." : d.is == "saves" ? x + " saves are trained " + un + "." :
    d.is == "hp" ? "Hit points are " + n(d.there) + " there and " + n(d.here) + " here." : d.is == "level" ? "They're level " + n(d.there) + " there and " + n(d.here) + " here." : (x || "Something") + " isn't the same there and here.");
}
function numbersIn(r, says) {
  var x = r.res.numbers, w = r.res.out, two = trainedIn(w, SKILLS, "skill:", true), one = trainedIn(w, SKILLS, "skill:").filter(function(s){ return two.indexOf(s) < 0 }), hp = typedOf(r.c, "hp");
  function line(a, b) { return "<p><b>" + a + ":</b> " + esc(b) + "</p>" }
  return (r.res.differ.length ? "<p>These don't add up the same:</p>" + longList("differ", r.res.differ.map(differRow)) + "<p>Here it comes to this. Hold it against your sheet.</p>" : "<p>What we read adds up to these. Hold them against your sheet once.</p>") +
    line("Scores", scoreLine(x.scores)) + line("Hit points", typeof x.hp == "number" ? x.hp : "not known") +
    (hp && typeof hp.saw == "number" && hp.saw !== hp.n ? "<p>D&amp;D Beyond has " + hp.n + " hit points and we get " + hp.saw + ". Aurora uses the average.</p>" : "") +
    line("Trained", listed(one) || "none") + (two.length ? line("Doubled", listed(two)) : "") + line("Saves", listed(trainedIn(w, AB, "save:").map(function(a){ return ABN[a] })) || "none") + says;
}
function cameView(r) {
  var x = r.res, c = r.c, n = x.came, at = {top: [], look: [], numbers: [], left: [], no: []}, had = {}, rows, old = Math.floor((Date.now() - ddb.now.asOf) / 60000), about = [], subs, how, more = x.raw.left.length - x.left.length, all;
  x.say.forEach(function(s){
    var f = word(SAID, s.say, null), t = f ? f(s) : "Something came along that this page has no words for. Look it over.", place = f ? SAIDAT[s.say] || "look" : "look";
    if (!has(had, t)) at[place].push(t);
    had[t] = 1;
  });
  at.no.push("The level they were made at.");
  subs = n.subs.join(", ");
  about = [classLine(c) + (subs ? ". " + subs : "") + ". Level " + x.numbers.level, [n.species, n.background].filter(Boolean).join(", "),
    [["feat", n.feats], ["pick", n.options], ["spell", n.spells], ["trained skill", n.skills], ["item", n.items]].filter(function(p){ return p[1] }).map(function(p){ return plural(p[1], p[0]) }).join(", ")].filter(Boolean);
  how = c.came && c.came.coins ? coinWords(c.came.coins) : "";
  rows = at.left;
  if (r.out.length) rows.push("Left out, because it couldn't be used or was too long: " + esc(listed(r.out)) + ".");
  if (x.left.length == 300 && more > 0) rows.push("There are " + more + " more that didn't fit in this list.");
  all = x.all && !rows.length;
  // these stand under the list, or nobody sees them behind Show All
  rows = longList("left", x.left.map(function(l){ return leftRow(l) })) + rows.map(function(t){ return "<p>" + t + "</p>" }).join("");
  function buttons() { return '<div class="acts">' + press("Keep It", ddbKeep, "btn go") + press("Don't Keep It", function(){ ddb.leave(); go("", "Not kept. Nothing was saved."); front('[data-f="From D&D Beyond 1"]') }) + "</div>" }
  return '<div id="camein"><h2 tabindex="-1">What Came In</h2><div class="mine wide"><p><b>Not saved yet.</b> This came from D&amp;D Beyond. Keep it before you go to another tab, or it can be gone when you come back.' + (ddb.now.asOf && old > 0 ? " It's how it was there " + plural(old, "minute") + " ago." : "") + "</p>" +
    (r.mine.length ? "<p>You have this character already: " + esc(listed(r.mine.map(titled))) + ". Keep It puts this one beside it, and nothing happens to yours.</p>" : "") + buttons() + "</div>" +
    '<p class="about">' + esc(titled(c)) + "</p>" + about.map(function(t){ return "<p>" + esc(t) + ".</p>" }).join("") + (how ? "<p>" + esc(how) + '. <span class="faint">The page has no place for coins yet, so they stay in a list on the sheet.</span></p>' : "") +
    (at.top.length ? '<div class="mine wide">' + at.top.map(function(t){ return "<p>" + t + "</p>" }).join("") + "</div>" : "") +
    group("Say What These Are", x.ask.length ? "<p>Answer what you know, and the numbers are worked out again each time. What you leave stays the way it is there, but these aren't asked again.</p>" + x.ask.map(askRow).join("") : "") +
    group("Look These Over", longList("look", at.look.concat(x.changed.map(changedRow)))) +
    (all ? "<p>Everything in their data found its place.</p>" : group("Couldn't Be Placed", rows)) +
    group("The Numbers", numbersIn(r, at.numbers.map(function(t){ return "<p>" + t + "</p>" }).join(""))) +
    group("Not In Their Data", "<p>Keep it first, then fill these in under Edit.</p>" + longList("no", at.no)) +
    "<p class=\"faint\">We don't take your notes, backstory, looks, campaign, experience, hit points lost, slots used, or which bag something is in.</p>" +
    (ddb.now.way == "file" ? "<p>You can delete the file you saved. Your notes and account name are in it.</p>" : "") + buttons() + "</div>";
}

// the list that stays on the sheet. it's out of a saved text, so anything in it can be odd
function leftView(c) {
  var o = c.came, left = rowsIn(o.left), look = rowsIn(o.changed), coins = coinWords(check.plainObj(o.coins) || {});
  return (coins ? "<p>Coins: " + esc(coins) + '. <span class="faint">The page has no place for them yet.</span></p>' : "") +
    group("Couldn't Be Placed", longList("left", left.map(function(r){ return leftRow(r, true) }))) + group("Look These Over", longList("look", look.map(changedRow))) +
    (cur.ro || !left.length && !look.length ? "" : '<div class="acts">' + press("Done With This List", function(){ change(function(c){ if (check.plainObj(c.came)) { delete c.came.left; delete c.came.changed } }, function(){
      tell("The list is gone. The character is the same.");
      if (!front("#p-came > summary")) front("#p-mine > summary");
    }) }) + "</div>");
}
var IMPORT = "68ec6cd299e5";
