'use strict';
const $=(id)=>document.getElementById(id);
const R=window.CapsaRules;
const socket=io({reconnection:true,reconnectionDelay:700,reconnectionDelayMax:4000});
const savedToken=sessionStorage.getItem('capsaToken');
const randomId=(typeof crypto!=='undefined'&&typeof crypto.randomUUID==='function') ? crypto.randomUUID() : Math.random().toString(36).slice(2)+Date.now().toString(36);
const token=savedToken||('player_'+randomId.replace(/-/g,''));
sessionStorage.setItem('capsaToken',token);
let state=null,selected=new Set(),sortBy='rank',currentRoom=sessionStorage.getItem('capsaRoom')||'',lastRenderLog=0;
const qs=new URLSearchParams(window.location.search);
if(qs.get('room'))$('roomInput').value=String(qs.get('room')).toUpperCase().slice(0,6);
$('nameInput').value=localStorage.getItem('capsaName')||'';
function toast(message){let e=$('toast');e.textContent=message;e.classList.add('visible');clearTimeout(window._toastTimer);window._toastTimer=setTimeout(()=>e.classList.remove('visible'),3400);}
function cleanName(){const name=$('nameInput').value.trim().slice(0,18);if(!name){toast('Isi nama panggilan dulu, bro 😁');$('nameInput').focus();return null;}localStorage.setItem('capsaName',name);return name;}
function sendAction(event,payload={}){socket.emit(event,payload,(result)=>{if(!result?.ok)toast(result?.message||'Aksi gagal. Coba lagi.');else if(event==='create'||event==='join'){currentRoom=result.code;sessionStorage.setItem('capsaRoom',currentRoom);history.replaceState({},'',`/?room=${currentRoom}`);}});}
$('createBtn').onclick=()=>{const name=cleanName();if(!name)return;sendAction('create',{name,token});};
$('joinBtn').onclick=()=>{const name=cleanName();if(!name)return;const code=$('roomInput').value.replace(/[^A-Za-z0-9]/g,'').toUpperCase();if(code.length!==6){toast('Kode room harus 6 karakter.');return;}sendAction('join',{name,code,token});};
$('roomInput').onkeydown=(e)=>{if(e.key==='Enter')$('joinBtn').click();};
$('nameInput').onkeydown=(e)=>{if(e.key==='Enter')$('createBtn').click();};
$('leaveBtn').onclick=()=>{if(state?.phase==='playing'&&!window.confirm('Keluar akan membatalkan game untuk semua pemain. Yakin?'))return;socket.emit('leave',{},()=>{state=null;currentRoom='';sessionStorage.removeItem('capsaRoom');history.replaceState({},'','/');render();});};
$('startBtn').onclick=()=>sendAction('start');
$('againBtn').onclick=()=>sendAction('start');
$('resetBtn').onclick=()=>sendAction('reset');
$('playBtn').onclick=()=>{if(!selected.size)return;sendAction('play',{cards:[...selected]});};
$('passBtn').onclick=()=>sendAction('pass');
$('clearBtn').onclick=()=>{selected.clear();renderHand();renderActions();};
$('sortRankBtn').onclick=()=>{sortBy='rank';renderHand();renderActions();};
$('sortSuitBtn').onclick=()=>{sortBy='suit';renderHand();renderActions();};
$('hintBtn').onclick=()=>{
  if(!state||state.turn!==state.me||state.paused)return toast('Belum giliranmu, bro.');
  const hint=R.chooseHint(state.hand,state.pile,state.firstMove);
  if(!hint)return toast('Nggak ada kombinasi yang bisa melawan. PASS aja 😅');
  selected=new Set(hint.cards);renderHand();renderActions();toast('Ini salah satu opsi kartu yang bisa dimainkan 💡');
};
function inviteUrl(){return `${location.origin}/?room=${state?.code||currentRoom}`;}
async function copyInvite(){
  if(!state)return;
  try{await navigator.clipboard.writeText(inviteUrl());toast('Link room disalin! Share ke gengmu 🔥');}
  catch(err){window.prompt('Salin link room ini:',inviteUrl());}
}
$('copyBtn').onclick=copyInvite;$('inviteBtn').onclick=copyInvite;
$('rulesBtn').onclick=()=>{$('rulesDialog').showModal();};
$('closeRulesBtn').onclick=()=>{$('rulesDialog').close();};
$('dialogPlayBtn').onclick=()=>{$('rulesDialog').close();};
$('chatForm').onsubmit=(e)=>{e.preventDefault();const input=$('chatInput'),message=input.value.trim();if(!message)return;socket.emit('chat',{message},(r)=>{if(r?.ok)input.value='';else toast(r?.message||'Chat gagal.');});};
socket.on('connect',()=>{
  $('statusDot').classList.add('online');$('statusText').textContent='Online';
  if(currentRoom){const name=localStorage.getItem('capsaName')||'Pemain';socket.emit('join',{code:currentRoom,name,token},(res)=>{if(!res?.ok){toast(res?.message||'Room tidak tersedia');currentRoom='';state=null;sessionStorage.removeItem('capsaRoom');history.replaceState({},'','/');render();}});}
});
socket.on('disconnect',()=>{$('statusDot').classList.remove('online');$('statusText').textContent='Menghubungkan ulang…';toast('Koneksi terputus, sedang mencoba tersambung lagi…');});
socket.on('kicked',msg=>{state=null;currentRoom='';sessionStorage.removeItem('capsaRoom');toast(msg);render();});
socket.on('state',s=>{state=s;selected=new Set([...selected].filter(id=>s.hand.includes(id)));currentRoom=s.code;sessionStorage.setItem('capsaRoom',s.code);render();});
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
function cardEl(id,clickable=false){
  const c=R.cardOf(id),n=el(clickable?'button':'div','playing-card'+(c.suit===0||c.suit===2?' red':''));
  if(clickable){n.type='button';n.setAttribute('aria-label',`Pilih ${R.face(id)}`);n.classList.toggle('selected',selected.has(id));n.setAttribute('aria-pressed',String(selected.has(id)));n.onclick=()=>{if(!state||state.turn!==state.me||state.paused)return;selected.has(id)?selected.delete(id):selected.add(id);renderHand();renderActions();};}
  n.appendChild(el('span','c-rank',R.RANKS[c.rank]));n.appendChild(el('span','c-suit',R.SUITS[c.suit]));n.appendChild(el('span','c-foot',R.RANKS[c.rank]));return n;
}
function render(){
  const active=!!state;
  $('homeView').classList.toggle('hidden',active);$('roomView').classList.toggle('hidden',!active);
  if(!active)return;
  $('roomCodeLabel').textContent=state.code;
  $('roundText').textContent=state.phase==='lobby'?'ROOM LOBBY':`ROUND ${state.round}`;
  $('lobbyView').classList.toggle('hidden',state.phase!=='lobby');
  $('gameView').classList.toggle('hidden',state.phase!=='playing');
  $('finishedView').classList.toggle('hidden',state.phase!=='finished');
  if(state.phase==='lobby')renderLobby();
  if(state.phase==='playing'){renderGame();}
  if(state.phase==='finished')renderFinished();
}
function renderLobby(){
  const seats=$('lobbySeats');seats.replaceChildren();
  for(let i=0;i<4;i++){
    const p=state.players[i],item=el('div','seat'+(!p?' empty':'')),avatar=el('div','seat-icon',p?p.name.trim().charAt(0).toUpperCase():'+');item.appendChild(avatar);
    item.appendChild(el('div','seat-name',p?.name||'Kursi kosong'));
    item.appendChild(el('div','seat-status',p?(p.id===state.host?'★ Host · ':'')+(p.connected?'Siap main':'Terputus'):'Menunggu teman…'));
    seats.appendChild(item);
  }
  $('startBtn').style.display=state.host===state.me?'':'none';
  $('startBtn').disabled=state.players.length<2||state.players.some(p=>!p.connected);
  $('lobbyNotice').textContent=state.host===state.me?(state.players.length<2?'Undang minimal 1 teman sebelum mulai.':'Semua siap? Klik Mulai Main!'):'Tunggu host memulai permainan.';
}
function renderGame(){
  const row=$('playersRow');row.replaceChildren();
  for(const p of state.players){
    const active=state.turn===p.id,chip=el('div','player-chip'+(active?' active':'')+(p.connected?'':' disconnected')+(state.passed.includes(p.id)?' passed':'')),avatar=el('div','player-avatar',p.name.charAt(0).toUpperCase());
    const body=el('div');body.appendChild(el('span','player-name',p.name+(p.id===state.me?' (kamu)':'')));
    body.appendChild(el('span','player-count',`${p.count} kartu${state.passed.includes(p.id)?' · PASS':''}`));chip.append(avatar,body);
    if(active)chip.appendChild(el('span','player-tag','GILIRAN'));
    row.appendChild(chip);
  }
  $('pileCards').replaceChildren();
  if(!state.pile){$('pileCards').appendChild(el('span','pile-empty','Kartu pertama siap dibanting…'));$('pileCaption').textContent='MEJA KOSONG';$('pileInfo').textContent='';}
  else{
    for(const id of state.pile.cards)$('pileCards').appendChild(cardEl(id));
    $('pileCaption').textContent=state.pile.combo.label.toUpperCase();
    $('pileInfo').textContent=`Dari ${state.players.find(p=>p.id===state.pile.player)?.name||'Pemain'}`;
  }
  const mine=state.turn===state.me;
  $('turnAlert').classList.toggle('my-turn',mine&&!state.paused);
  $('turnAlert').textContent=state.paused?'⏸ Game dijeda. Menunggu teman tersambung…':mine?(state.firstMove?'🔥 Giliranmu! Keluarkan 3♦ terlebih dulu':'🔥 Giliranmu! Pilih kartu & BANTING!'):`Menunggu ${state.players.find(p=>p.id===state.turn)?.name||'pemain lain'}…`;
  renderHand();renderActions();renderLog();
}
function renderHand(){
  if(!state||state.phase!=='playing')return;
  const list=$('handCards');list.replaceChildren();
  for(const id of R.sortIds(state.hand,sortBy))list.appendChild(cardEl(id,true));
  $('handCount').textContent=`(${state.hand.length})`;
  $('sortRankBtn').classList.toggle('selected',sortBy==='rank');$('sortSuitBtn').classList.toggle('selected',sortBy==='suit');
}
function renderActions(){
  if(!state||state.phase!=='playing')return;
  const mine=state.turn===state.me&&!state.paused;
  const cards=[...selected],combo=R.evaluate(cards);
  const firstOkay=!state.firstMove||cards.includes(0);
  const canPlay=mine&&!!combo&&firstOkay&&R.beats(combo,state.pile?.combo||null);
  $('playBtn').disabled=!canPlay;
  $('passBtn').disabled=!mine||!state.pile;
  $('clearBtn').disabled=!selected.size;
  $('hintBtn').disabled=!mine;
  let text='Pilih kartu untuk dimainkan',invalid=false;
  if(cards.length){
    if(!combo){text=`${cards.length} kartu terpilih · Kombinasi tidak valid`;invalid=true;}
    else if(!firstOkay){text='Langkah pertama wajib pakai 3♦';invalid=true;}
    else if(!R.beats(combo,state.pile?.combo||null)){text=`${combo.label} · Belum cukup tinggi buat banting`;invalid=true;}
    else{text=`✓ ${combo.label} · ${cards.map(R.face).join('  ')}`;}
  }
  $('selectionInfo').classList.toggle('invalid',invalid);$('selectionInfo').textContent=text;
}
function renderLog(){
  if(!state)return;
  const node=$('activityLog');
  const latest=state.log[state.log.length-1]?.at||0;
  if(latest===lastRenderLog&&node.children.length)return;
  lastRenderLog=latest;node.replaceChildren();
  for(const item of state.log){const line=el('div','log-line'),time=el('time','',new Date(item.at).toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'}));line.append(time,document.createTextNode(item.text));node.appendChild(line);}
  node.scrollTop=node.scrollHeight;
}
function renderFinished(){
  const winner=state.players.find(p=>p.id===state.champion),mine=state.champion===state.me;
  $('winnerHeadline').textContent=mine?'LU MENANG, BROOO! 🔥':'Kita punya pemenang!';
  $('winnerText').textContent=`${winner?.name||'Pemain'} berhasil menghabiskan seluruh kartu paling dulu. GG!`;
  const board=$('scoreboard');board.replaceChildren();
  const ranked=[...state.players].sort((a,b)=>b.wins-a.wins);
  for(let i=0;i<ranked.length;i++){const p=ranked[i],r=el('div','score-row');r.appendChild(el('span','',`${i===0?'👑':'♣'} ${p.name}`));r.appendChild(el('b','',`${p.wins} menang`));board.appendChild(r);}
  const host=state.host===state.me;
  $('againBtn').style.display=host?'':'none';$('resetBtn').style.display=host?'':'none';
  if(!host)board.after(el('div','muted-center','Menunggu host mulai ronde berikutnya…'));
}
render();
