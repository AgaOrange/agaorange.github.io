// 2027-01-01
// that date changes with every upload. it makes this a new file, and then a browser gets all the pages again
// keeps a copy of the index on the device so it still opens with no connection.
// it always tries the real page first, the copy is only for when that fails or takes too long
var CACHE = "index-1", PAGES = ["/", "/feats/", "/spells/", "/classes/", "/sheet/"];
// what reads a character from D&D Beyond isn't in that list. it's big and most people never need it, so it's saved once somebody used it.
// it only works with the page of the same build, and that one asks for it with its stamp behind the ?. so it's saved with the stamp too
var PART = "/sheet/import.js";
var NOPE = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>PA Index</title><link rel="icon" href="data:,">' +
  '<style>:root{color-scheme:light dark}body{font:18px/1.5 Georgia,serif;margin:30px}</style><p>This page isn\'t saved on this device yet. <a href="/">Go to the items</a>.</p>';

function pathOf(r) { return new URL(r.url).pathname }
// only when it is the one that was asked for. just after an upload the site can still have the old one
function savePart(c, key, res) {
  return res.text().then(function(t){
    if (t.indexOf('var IMPORT = "' + key.split("?")[1] + '"') < 0) return;
    return c.put(key, new Response(t, {headers: {"Content-Type": "text/javascript; charset=utf-8"}})).then(function(){ return c.keys() }).then(function(all){
      return Promise.all(all.map(function(k){ return pathOf(k) == PART && PART + new URL(k.url).search != key && c.delete(k) }));
    });
  });
}
// who used it before gets the new one along with the new page, or it'd be gone without a connection after an upload
function renew(c) {
  return Promise.all([c.keys(), c.match("/sheet/").then(function(r){ return r ? r.text() : "" })]).then(function(x){
    var m = /var STAMP = "(\w+)"/.exec(x[1]), key = m && PART + "?" + m[1], old = x[0].filter(function(k){ return pathOf(k) == PART });
    if (!m || !old.length || old.some(function(k){ return PART + new URL(k.url).search == key })) return;
    return fetch(new Request(key, {cache: "reload"})).then(function(res){ return res.ok ? savePart(c, key, res) : null });
  }).catch(function(){});
}

self.addEventListener("install", function(e){
  // grab all the pages right away, so one visit to any of them is enough. one that's missing doesn't stop the others
  e.waitUntil(caches.open(CACHE).then(function(c){
    return Promise.all(PAGES.map(function(p){ return c.add(new Request(p, {cache: "reload"})).catch(function(){}) })).then(function(){ return renew(c) });
  }).catch(function(){}));
  self.skipWaiting();
});
self.addEventListener("activate", function(e){ e.waitUntil(self.clients.claim()) });

self.addEventListener("fetch", function(e){
  var r = e.request, u;
  try { u = new URL(r.url) } catch (x) { return }
  if (r.method != "GET" || u.origin != location.origin) return;
  // two builds never have the same stamp, so the saved one is as good as the site's
  if (u.pathname == PART) return e.respondWith(caches.match(PART + u.search).catch(function(){}).then(function(hit){
    return hit || fetch(r).then(function(res){
      var copy = res.clone();
      if (res.ok) e.waitUntil(caches.open(CACHE).then(function(c){ return savePart(c, PART + u.search, copy) }).catch(function(){}));
      return res;
    });
  }));
  var net = fetch(r).then(function(res){
    var copy;
    if (res.ok && res.type == "basic") {
      copy = res.clone();
      caches.open(CACHE).then(function(c){ return c.put(u.pathname, copy) }).catch(function(){});
    }
    return res;
  });
  e.waitUntil(net.catch(function(){}));
  e.respondWith(caches.match(u.pathname).then(function(hit){
    if (!hit) return r.mode != "navigate" ? net : net.catch(function(){
      // "/feats" is saved as "/feats/". with a connection the site sends it there
      return (u.pathname.slice(-1) == "/" ? Promise.resolve() : caches.match(u.pathname + "/")).then(function(x){ return x ? Response.redirect(u.pathname + "/", 302) : new Response(NOPE, {status: 503, headers: {"Content-Type": "text/html; charset=utf-8"}}) });
    });
    return new Promise(function(done){
      var t = setTimeout(function(){ done(hit) }, 4000);
      net.then(function(res){ clearTimeout(t); done(res.ok ? res : hit) }, function(){ clearTimeout(t); done(hit) });
    });
  }, function(){ return net }));
});
