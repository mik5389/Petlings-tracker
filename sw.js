/* Cache public app files and public artwork only. Never cache Supabase API/auth responses. */
const VERSION='petlings-tracker-shell-tiercounts1',ART='petlings-tracker-public-art-v1';
let artWrites=0;
const scope=self.registration.scope;
const files=[
  "assets/01-core.js?v=tabperf1",
  "assets/02-supabase.js?v=companion1",
  "assets/03-recipe-search.js?v=tabperf1",
  "assets/04-bulk-preview.js?v=home1",
  "assets/05-recipe-browser.js?v=tabperf1",
  "assets/06-collection.js?v=home1",
  "assets/07-visitor.js?v=home1",
  "assets/08-animal-edit.js?v=home1",
  "assets/account-header.js?v=home1",
  "assets/admin-ui.js?v=home1",
  "assets/analytics-insights.js?v=audience1",
  "assets/analytics-ui.js?v=audience1",
  "assets/animal-artwork.css?v=home1",
  "assets/animal-artwork.js?v=home1",
  "assets/app-icon-192.png",
  "assets/app-icon-192.png?v=home1",
  "assets/app-icon-512.png",
  "assets/bulk-recipe-manager.js?v=tabperf1",
  "assets/discover-engine.js?v=home1",
  "assets/ranking-engine.js?v=rankfast1",
  "assets/discover-ui.js?v=companion1",
  "assets/farm-ui.js?v=companion1",
  "assets/game-theme.css?v=tiercounts1",
  "assets/guided-engine.js?v=home1",
  "assets/guided-ui.js?v=companion1",
  "assets/home-recommendation-worker.js?v=rankfast1",
  "assets/home-ui.css?v=home1",
  "assets/home-ui.js?v=companion1",
  "assets/inventory-ui.js?v=tiercounts1",
  "assets/personal-sync.js?v=companion1",
  "assets/quick-merge-engine.js?v=home1",
  "assets/quick-merge-ui.js?v=companion1",
  "assets/reverse-engine.js?v=home1",
  "assets/reverse-ui.js?v=tabperf1",
  "assets/site-polish.js?v=home1",
  "assets/spoiler-ui.js?v=home1",
  "assets/visual-recipe-import.js?v=tabperf1",
  "assets/performance-ui.js?v=tabperf1",
  "assets/advanced-analytics.js?v=audience1",
  "assets/advanced-analytics-dashboard.js?v=audience1",
  "assets/companion-ux.css?v=companion1",
  "assets/undo-ui.js?v=companion1",
  "assets/mobile-tutorial.js?v=companion1",
  "index.html",
  "offline.html",
  "manifest.webmanifest"
];
const urls=files.map(p=>new URL(p,scope).href),allowed=new Set(urls);
self.addEventListener('install',event=>event.waitUntil(caches.open(VERSION).then(cache=>cache.addAll(urls))));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('petlings-tracker-shell-')&&key!==VERSION)await caches.delete(key);await self.clients.claim();})()));
self.addEventListener('message',event=>{if(event.data?.type==='SKIP_WAITING')self.skipWaiting();});
self.addEventListener('fetch',event=>{
 const req=event.request;if(req.method!=='GET')return;const url=new URL(req.url);
 if(req.mode==='navigate'&&(url.pathname===new URL(scope).pathname||url.pathname===new URL('index.html',scope).pathname)){
  // Never store navigation responses, which may contain authentication callbacks.
  event.respondWith(fetch(req).catch(async()=>await (await caches.open(VERSION)).match(new URL('offline.html',scope).href)));return;
 }
 if(allowed.has(url.href)){event.respondWith((async()=>{const cache=await caches.open(VERSION);return await cache.match(req)||fetch(req);})());return;}
 if(req.destination==='image'&&url.origin==='https://cgsqwrptzxtvjdhogtzk.supabase.co'&&/^\/storage\/v1\/object\/public\/petlings-animal-artwork\/(main|sea|space|sky)\/[1-9]\d*\/[a-f0-9-]{36}\.png$/.test(url.pathname)&&!url.search){
  event.respondWith((async()=>{const cache=await caches.open(ART),hit=await cache.match(url.href);if(hit)return hit;
   try{const response=await fetch(url.href,{mode:'cors',credentials:'omit'});if(response.ok){await cache.put(url.href,response.clone());if(++artWrites%16===1){const keys=await cache.keys();for(const k of keys.slice(0,Math.max(0,keys.length-600)))await cache.delete(k);}return response;}return response;}catch(_){return fetch(req);}})());
 }
});
