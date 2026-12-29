const CACHE='fuoye-micro-hub-v2';
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{const cache=await caches.open(CACHE);await cache.addAll(['/','/index.html']);await self.skipWaiting()})());
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{const keys=await caches.keys();await Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key)));await self.clients.claim()})());
});
self.addEventListener('fetch',event=>{
 if(event.request.method==='GET'&&new URL(event.request.url).origin===self.location.origin){
  event.respondWith(caches.match(event.request).then(cached=>cached||fetch(event.request)));
 }
});
self.addEventListener('push',event=>{
 const data=event.data?event.data.json():{};
 const title=data.title||'FUOYE Micro Hub';
 const options={body:data.body||'A new departmental announcement is available.',tag:data.tag||'fuoye-announcement',data:{url:data.url||'/'}};
 event.waitUntil(self.registration.showNotification(title,options));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 const target=new URL(event.notification.data?.url||'/',self.location.origin).href;
 event.waitUntil((async()=>{
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  for(const client of windows){if('focus' in client){await client.focus();if('navigate' in client)await client.navigate(target);return;}}
  if(self.clients.openWindow)await self.clients.openWindow(target);
 })());
});
