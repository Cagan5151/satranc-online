const http=require('http'),fs=require('fs'),path=require('path'),{WebSocketServer}=require('ws');
const PORT=process.env.PORT||3000,rooms=new Map(),AL='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const srv=http.createServer((q,r)=>{r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});r.end(fs.readFileSync(path.join(__dirname,'index.html')))});
const wss=new WebSocketServer({server:srv});
const snap=R=>({t:'state',code:R.code,tc:R.tc,moves:R.moves,over:R.over,ready:!!R.b,draw:R.draw,names:R.names});
const bc=R=>{R.t=Date.now();const m=JSON.stringify(snap(R));for(const c of R.socks)if(c.readyState===1)c.send(m)};
const side=(R,cid)=>R.w===cid?'w':R.b===cid?'b':null;
wss.on('connection',ws=>{
  let R=null;
  const err=m=>ws.send(JSON.stringify({t:'err',m}));
  ws.on('message',raw=>{
    let d;try{d=JSON.parse(raw)}catch{return}
    const nm=String(d.nm||'').slice(0,12),cid=String(d.cid||'');
    if(d.t==='create'||d.t==='join'){
      if(d.t==='create'){
        let code;do code=Array.from({length:5},()=>AL[Math.random()*AL.length|0]).join('');while(rooms.has(code));
        R={code,tc:String(d.tc||'5+0'),w:cid,b:null,moves:[],over:null,draw:null,names:{w:nm||'Beyaz',b:'Siyah'},socks:new Set(),t:Date.now()};
        rooms.set(code,R);
      }else{
        R=rooms.get(String(d.code).toUpperCase());
        if(!R)return err('Oyun bulunamadı');
      }
      ws.cid=cid;let me=side(R,cid);
      if(!me&&!R.b){R.b=cid;me='b';R.names.b=nm||'Siyah'}
      ws.me=me;R.socks.add(ws);
      ws.send(JSON.stringify({...snap(R),t:'joined',me}));
      bc(R);return;
    }
    if(!R||!ws.me)return;
    const me=ws.me;
    if(d.t==='move'&&!R.over&&R.b){
      const turn=R.moves.length%2?'b':'w',r=d.r;
      if(turn!==me||!r||!(r.f>=0&&r.f<64&&r.t>=0&&r.t<64))return;
      R.moves.push({f:r.f|0,t:r.t|0,pr:String(r.pr||'').slice(0,1),c:+r.c||0});R.draw=null;bc(R);
    }
    if(d.t==='over'&&!R.over){R.over=String(d.msg).slice(0,80);R.draw=null;bc(R)}
    if(d.t==='draw'&&!R.over&&R.b&&!R.draw){R.draw=me;bc(R)}
    if(d.t==='dy'&&R.draw&&R.draw!==me&&!R.over){R.over='Berabere: anlaşma';R.draw=null;bc(R)}
    if(d.t==='dn'&&R.draw&&R.draw!==me){R.draw=null;bc(R)}
    if(d.t==='rematch'&&R.over){
      [R.w,R.b]=[R.b,R.w];R.names={w:R.names.b,b:R.names.w};R.moves=[];R.over=null;R.draw=null;R.t=Date.now();
      for(const c of R.socks){c.me=side(R,c.cid);c.send(JSON.stringify({...snap(R),t:'joined',me:c.me}))}
    }
  });
  ws.on('close',()=>{if(R)R.socks.delete(ws)});
});
setInterval(()=>{for(const[k,R]of rooms)if(Date.now()-R.t>864e5)rooms.delete(k)},36e5);
srv.listen(PORT,()=>console.log('Satranç sunucusu: http://localhost:'+PORT));
