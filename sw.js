// keeps a copy of the index on the device so it still opens with no connection.
// it always tries the real page first, the copy is only for when that fails or takes too long
var CACHE = "index-1";

self.addEventListener("install", function(e){
  // grab the page right away, so one visit is enough
  e.waitUntil(caches.open(CACHE).then(function(c){ return c.add("./") }).catch(function(){}));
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
    if (!hit) return net;
    return new Promise(function(done){
      var t = setTimeout(function(){ done(hit) }, 4000);
      net.then(function(res){ clearTimeout(t); done(res.ok ? res : hit) }, function(){ clearTimeout(t); done(hit) });
    });
  }, function(){ return net }));
});
