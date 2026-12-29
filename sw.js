// 2026-12-28, evening
// that date changes with every upload. it makes this a new file, and then a browser gets all the pages again
// keeps a copy of the index on the device so it still opens with no connection.
// it always tries the real page first, the copy is only for when that fails or takes too long
var CACHE = "index-1", PAGES = ["/", "/feats/", "/spells/", "/classes/"];
var NOPE = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>PA Index</title><link rel="icon" href="data:,">' +
  '<style>:root{color-scheme:light dark}body{font:18px/1.5 Georgia,serif;margin:30px}</style><p>This page isn\'t saved on this device yet. <a href="/">Go to the items</a>.</p>';

self.addEventListener("install", function(e){
  // grab all the pages right away, so one visit to any of them is enough. one that's missing doesn't stop the others
  e.waitUntil(caches.open(CACHE).then(function(c){
    return Promise.all(PAGES.map(function(p){ return c.add(new Request(p, {cache: "reload"})).catch(function(){}) }));
  }).catch(function(){}));
  self.skipWaiting();
});
self.addEventListener("activate", function(e){ e.waitUntil(self.clients.claim()) });

self.addEventListener("fetch", function(e){
  var r = e.request, u;
  try { u = new URL(r.url) } catch (x) { return }
  if (r.method != "GET" || u.origin != location.origin) return;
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
