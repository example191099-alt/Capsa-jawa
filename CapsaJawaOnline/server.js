'use strict';
const express=require('express');
const http=require('http');
const {Server}=require('socket.io');
const crypto=require('crypto');
const path=require('path');
const Rules=require('./public/rules.js');
const app=express();
const server=http.createServer(app);
const io=new Server(server,{cors:{origin:false},maxHttpBufferSize:32*1024});
const rooms=new Map();
const LETTERS='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
app.use(express.static(path.join(__dirname,'public'),{maxAge: '1h'}));
app.get('/health',(req,res)=>res.json({ok:true,rooms:rooms.size}));
function roomCode(){let s;do{s=Array.from({length:6},()=>LETTERS[crypto.randomInt(LETTERS.length)]).join('');}while(rooms.has(s));return s;}
function cleanName(name){return String(name||'').normalize('NFKC').replace(/[<>\r\n\t]/g,'').trim().slice(0,18)||'Pemain';}
function cleanMsg(msg){return String(msg||'').replace(/[<>\r\n\t]/g,' ').trim().slice(0,170);}
function addLog(room,text){room.log.push({text,at:Date.now()});room.log=room.log.slice(-35);}
function getPlayer(room,token){return room.players.find(p=>p.token===token);}
function send(socket,callback,success,data){if(typeof callback==='function')callback({ok:success,...data});}
function stateFor(room,player){return {code:room.code,phase:room.phase,host:room.host,me:player.token,players:room.players.map(p=>({id:p.token,name:p.name,connected:p.connected,count:p.hand.length,wins:p.wins})),hand:player.hand,turn:room.turn===null?null:room.players[room.turn]?.token,pile:room.pile?{player:room.pile.player,cards:room.pile.cards,combo:room.pile.combo}:null,passed:[...room.passed],firstMove:room.firstMove,champion:room.champion,round:room.round,log:room.log,paused:room.phase==='playing'&&room.players.some(p=>!p.connected)};}
function push(room){room.players.forEach(p=>{if(p.socketId){const sock=io.sockets.sockets.get(p.socketId);if(sock) sock.emit('state',stateFor(room,p));}});}
function shuffledDeck(){const cards=Array.from({length:52},(_,i)=>i);for(let i=51;i>0;i--){const j=crypto.randomInt(i+1);[cards[i],cards[j]]=[cards[j],cards[i]];}return cards;}
function nextSeat(room,idx){return (idx+1)%room.players.length;}
function seated(room,token){return room.players.findIndex(p=>p.token===token);}
function inRoom(socket){return rooms.get(socket.data.room);}
function currentPlayer(socket){const room=inRoom(socket);return room&&getPlayer(room,socket.data.token);}
function cleanupJoin(socket){
  const room=inRoom(socket);if(!room)return;
  const player=currentPlayer(socket);
  if(player&&player.socketId===socket.id){player.socketId=null;player.connected=false;addLog(room,`${player.name} terputus. Menunggu tersambung lagi.`);push(room);}
}
function removePlayer(room,token){
  const idx=seated(room,token);if(idx<0)return;
  const player=room.players[idx];room.players.splice(idx,1);
  if(room.host===token) room.host=room.players[0]?.token||null;
  if(room.phase==='playing'){room.phase='lobby';room.pile=null;room.turn=null;room.passed.clear();room.players.forEach(p=>p.hand=[]);addLog(room,'Permainan dibatalkan karena pemain keluar.');}
  if(!room.players.length){rooms.delete(room.code);return;}
  addLog(room,`${player.name} keluar dari meja.`);push(room);
}
io.on('connection',(socket)=>{
  socket.on('create',({name,token}={},cb)=>{
    if(socket.data.room) return send(socket,cb,false,{message:'Kamu sudah berada di room.'});
    if(!token||!/^[-_a-zA-Z0-9]{16,90}$/.test(token))return send(socket,cb,false,{message:'ID pemain tidak valid.'});
    const code=roomCode();const player={token,name:cleanName(name),socketId:socket.id,connected:true,hand:[],wins:0};
    const room={code,phase:'lobby',host:token,players:[player],round:0,turn:null,pile:null,passed:new Set(),firstMove:true,champion:null,log:[],updated:Date.now()};
    rooms.set(code,room);socket.data.room=code;socket.data.token=token;socket.join(code);addLog(room,`${player.name} membuat meja.`);send(socket,cb,true,{code});push(room);
  });
  socket.on('join',({code,name,token}={},cb)=>{
    code=String(code||'').toUpperCase().trim();
    if(socket.data.room)return send(socket,cb,false,{message:'Kamu sudah berada di room.'});
    if(!token||!/^[-_a-zA-Z0-9]{16,90}$/.test(token))return send(socket,cb,false,{message:'ID pemain tidak valid.'});
    const room=rooms.get(code);if(!room)return send(socket,cb,false,{message:'Room tidak ditemukan. Mungkin server baru restart.'});
    let player=getPlayer(room,token);
    if(!player){
      if(room.phase==='playing')return send(socket,cb,false,{message:'Game sedang berlangsung. Tunggu ronde berikutnya.'});
      if(room.players.length>=4)return send(socket,cb,false,{message:'Room sudah penuh (maks. 4 pemain).'});
      const used=room.players.some(p=>p.name.toLowerCase()===cleanName(name).toLowerCase());
      player={token,name:used?cleanName(name).slice(0,15)+' '+(room.players.length+1):cleanName(name),socketId:null,connected:true,hand:[],wins:0};room.players.push(player);
      addLog(room,`${player.name} masuk ke meja.`);
    }else{
      if(player.socketId && player.socketId!==socket.id){const old=io.sockets.sockets.get(player.socketId);if(old){old.data.room=null;old.data.token=null;old.emit('kicked','Sesi dibuka di perangkat lain.');old.disconnect(true);}}
      player.connected=true;addLog(room,`${player.name} tersambung lagi.`);
    }
    player.socketId=socket.id;socket.data.room=room.code;socket.data.token=token;socket.join(room.code);
    send(socket,cb,true,{code:room.code});push(room);
  });
  socket.on('leave',(_,cb)=>{
    const room=inRoom(socket),token=socket.data.token;
    if(room)removePlayer(room,token);
    socket.leave(room?.code||'');socket.data.room=null;socket.data.token=null;
    send(socket,cb,true,{});
  });
  socket.on('start',(_,cb)=>{
    const room=inRoom(socket),p=currentPlayer(socket);
    if(!room||!p)return send(socket,cb,false,{message:'Belum masuk room.'});
    if(room.host!==p.token)return send(socket,cb,false,{message:'Hanya host yang bisa mulai.'});
    if(room.phase==='playing')return send(socket,cb,false,{message:'Game masih berlangsung.'});
    if(room.players.length<2||room.players.some(p=>!p.connected))return send(socket,cb,false,{message:'Perlu 2–4 pemain online untuk mulai.'});
    // Guarantees 3♦ is in one of the dealt hands, including 2-player matches.
    const size=13*room.players.length;let cards;
    do {cards=shuffledDeck();} while(!cards.slice(0,size).includes(0));
    room.players.forEach((pl,i)=>pl.hand=Rules.sortIds(cards.slice(13*i,13*(i+1))));
    room.turn=room.players.findIndex(pl=>pl.hand.includes(0));room.pile=null;room.passed=new Set();room.firstMove=true;room.champion=null;room.phase='playing';room.round++;
    addLog(room,`Ronde ${room.round} dimulai! Pemegang 3♦ jalan pertama.`);
    send(socket,cb,true,{});push(room);
  });
  socket.on('play',({cards}={},cb)=>{
    const room=inRoom(socket),p=currentPlayer(socket);
    if(!room||!p||room.phase!=='playing')return send(socket,cb,false,{message:'Belum ada game aktif.'});
    if(room.players.some(pl=>!pl.connected))return send(socket,cb,false,{message:'Game dijeda karena ada yang terputus.'});
    if(room.players[room.turn]?.token!==p.token)return send(socket,cb,false,{message:'Belum giliran kamu.'});
    if(room.passed.has(p.token))return send(socket,cb,false,{message:'Kamu sudah pass sampai trik berakhir.'});
    if(!Array.isArray(cards)||cards.length>6||!cards.length||new Set(cards).size!==cards.length||cards.some(id=>!p.hand.includes(id)))return send(socket,cb,false,{message:'Pilihan kartu tidak valid.'});
    const combo=Rules.evaluate(cards);if(!combo)return send(socket,cb,false,{message:'Kombinasi kartu tidak valid.'});
    if(room.firstMove&&!cards.includes(0))return send(socket,cb,false,{message:'Langkah pertama wajib menyertakan 3♦.'});
    if(room.pile&&!Rules.beats(combo,room.pile.combo))return send(socket,cb,false,{message:'Kombinasi harus lebih tinggi dari kartu di tengah.'});
    p.hand=p.hand.filter(c=>!cards.includes(c));room.pile={player:p.token,cards:Rules.sortIds(cards),combo};room.firstMove=false;
    addLog(room,`${p.name} main ${combo.label}: ${cards.map(Rules.face).join(' ')}`);
    if(p.hand.length===0){room.phase='finished';room.champion=p.token;room.turn=null;p.wins++;addLog(room,`🏆 ${p.name} menang ronde ${room.round}!`);}
    else room.turn=nextSeat(room,room.turn);
    send(socket,cb,true,{});push(room);
  });
  socket.on('pass',(_,cb)=>{
    const room=inRoom(socket),p=currentPlayer(socket);
    if(!room||!p||room.phase!=='playing')return send(socket,cb,false,{message:'Belum ada game aktif.'});
    if(room.players.some(pl=>!pl.connected))return send(socket,cb,false,{message:'Game dijeda karena ada yang terputus.'});
    if(room.players[room.turn]?.token!==p.token)return send(socket,cb,false,{message:'Belum giliran kamu.'});
    if(!room.pile)return send(socket,cb,false,{message:'Tidak bisa pass saat memimpin trik.'});
    room.passed.add(p.token);addLog(room,`${p.name} pass.`);
    const others=room.players.filter(pl=>pl.token!==room.pile.player);
    if(others.every(pl=>room.passed.has(pl.token))){
      const owner=room.pile.player;
      room.turn=seated(room,owner);room.pile=null;room.passed.clear();
      addLog(room,`Meja bersih! ${getPlayer(room,owner).name} membuka trik baru.`);
    }else{
      let next=nextSeat(room,room.turn);
      while(room.passed.has(room.players[next].token)||room.players[next].token===room.pile.player){next=nextSeat(room,next);}
      room.turn=next;
    }
    send(socket,cb,true,{});push(room);
  });
  socket.on('reset',(_,cb)=>{
    const room=inRoom(socket),p=currentPlayer(socket);
    if(!room||!p||room.host!==p.token)return send(socket,cb,false,{message:'Hanya host yang bisa reset meja.'});
    room.phase='lobby';room.players.forEach(pl=>pl.hand=[]);room.turn=null;room.pile=null;room.passed.clear();room.champion=null;room.firstMove=true;
    addLog(room,'Host mengembalikan game ke lobby.');send(socket,cb,true,{});push(room);
  });
  socket.on('chat',({message}={},cb)=>{
    const room=inRoom(socket),p=currentPlayer(socket),text=cleanMsg(message);
    if(!room||!p||!text)return send(socket,cb,false,{message:'Chat kosong atau tidak berada di room.'});
    if(Date.now()-(socket.data.lastChat||0)<650)return send(socket,cb,false,{message:'Kirim chat terlalu cepat.'});
    socket.data.lastChat=Date.now();addLog(room,`💬 ${p.name}: ${text}`);send(socket,cb,true,{});push(room);
  });
  socket.on('disconnect',()=>cleanupJoin(socket));
});
setInterval(()=>{
  const now=Date.now();for(const [code,room] of rooms){if(room.players.every(p=>!p.connected)&&now-Math.max(...room.log.map(m=>m.at),0)>30*60*1000)rooms.delete(code);}
},5*60*1000).unref();
const PORT=Number(process.env.PORT)||3000;
if(require.main===module)server.listen(PORT,()=>console.log(`CAPSA JAWA listening on http://localhost:${PORT}`));
module.exports={app,server,io,rooms};
