import {firebaseBackend,memoryBackend} from './net.mjs';
import {createRoom,applyCommand,lobbyEntry,shuffle,cleanName,MAX_PLAYERS} from './room.mjs';
import {TILES,cost} from './engine.mjs';
import {VERSION} from './version.mjs';
const $=id=>document.getElementById(id);
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const load=(key,fallback=null)=>{try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}};
const save=(key,value)=>{try{if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,JSON.stringify(value));}catch{}};
function randomInt(max){const a=new Uint32Array(1),bound=Math.floor(4294967296/max)*max;do{crypto.getRandomValues(a);}while(a[0]>=bound);return a[0]%max;}
const randomRoll=()=>({dice:[1+randomInt(6),1+randomInt(6)],card:randomInt(7)});
const newCode=()=>String(100000+randomInt(900000));
export function createClassroom(callbacks){
 let id=load('bm-id-v1');if(!id){id=crypto.randomUUID();save('bm-id-v1',id);}
 let backend=null,online=null,room=null,code=null,connected=false,view='home',unsubRoom,unsubPresence,unsubLobby,onlinePromise;
 let presence={},offlineSince={},announcedMatch='',requestBusy=false,lastPublish='',publishedAt=0,timeoutBusy=false,botTimer,lastBotKey='',chatDraft='',lastChatAt=0;
 const roomNodes=new Map(),chatNodes=new Map();let cachedLobby={};
 $('player-name').value=load('bm-name-v1','');
 document.querySelectorAll('[data-version]').forEach(el=>el.textContent=`v${VERSION}`);
 function setView(next){if(view===next)return;view=next;document.body.dataset.view=next;for(const name of ['home','lobby','game'])$(`${name}-view`).hidden=name!==next;callbacks.onView?.(next);}
 function remember(){save('bm-session-v1',room?{mode:backend.mode,code}:null);if(backend?.mode==='practice')save('bm-practice-v1',room);}
 function name(){const raw=$('player-name').value.trim();if(!raw){$('player-name').focus();throw Error('이름을 먼저 적어주세요.');}const clean=cleanName(raw);save('bm-name-v1',clean);return clean;}
 function error(e){callbacks.onNotice(e?.message||'연결을 확인한 뒤 다시 시도해 주세요.');}
 function onlineStatus(ok){connected=ok;$('network-status').textContent=backend?.mode==='practice'?'로봇과 연습 중':ok?'실시간 연결됨':'다시 연결하는 중…';document.body.classList.toggle('network-offline',!ok&&!!room);if(room?.game)callbacks.onGame(room);}
 async function connect(){
  if(online)return online;if(onlinePromise)return onlinePromise;
  $('home-connection').textContent='열린 방을 불러오는 중…';$('create-room').disabled=true;
  onlinePromise=Promise.race([firebaseBackend(),new Promise((_,reject)=>setTimeout(()=>reject(Error('온라인 연결 시간이 지났어요. 다시 연결을 눌러주세요.')),16000))]).then(net=>{
   online=net;if(!backend)backend=net;connected=net.connected;net.onConnection(ok=>{if(backend===net)onlineStatus(ok);});
   unsubLobby?.();unsubLobby=net.watchLobby(renderRooms,e=>{$('home-connection').textContent='열린 방을 불러오지 못했어요.';error(e);});
   $('create-room').disabled=false;$('retry-online').hidden=true;return net;
  }).catch(e=>{onlinePromise=null;$('home-connection').textContent='인터넷 연결을 확인해 주세요.';$('retry-online').hidden=false;throw e;});
  return onlinePromise;
 }
 function renderRooms(entries){cachedLobby=entries;
  const list=$('room-list'),now=online?.now()??Date.now();
  const items=Object.entries(entries).filter(([key,r])=>/^\d{6}$/.test(key)&&r?.phase==='lobby'&&now-r.updatedAt<100000&&r.count<MAX_PLAYERS).sort((a,b)=>a[1].createdAt-b[1].createdAt||a[0].localeCompare(b[0]));
  $('home-connection').textContent=items.length?`${items.length}개의 열린 방`:'아직 열린 방이 없어요.';
  const keep=new Set(items.map(([key])=>key));for(const [key,node] of roomNodes)if(!keep.has(key)){node.remove();roomNodes.delete(key);}
  items.forEach(([key,r],index)=>{
   let node=roomNodes.get(key);if(!node){node=document.createElement('li');node.className='room-row';node.dataset.code=key;node.innerHTML='<span class="room-host"></span><span class="room-count"></span><button type="button">들어가기</button>';node.querySelector('button').onclick=()=>join(key).catch(error);roomNodes.set(key,node);}
   const host=node.querySelector('.room-host'),count=node.querySelector('.room-count'),button=node.querySelector('button');
   if(host.textContent!==`${r.host}의 방`)host.textContent=`${r.host}의 방`;count.textContent=`${r.count} / 4명`;button.disabled=r.version!==VERSION;button.textContent=r.version===VERSION?'들어가기':'다른 버전';
   if(list.children[index]!==node)list.insertBefore(node,list.children[index]||null);
  });
 }
 async function create(){
  const nick=name(),net=await connect();if(requestBusy)return;requestBusy=true;
  try{for(let n=0;n<6;n++){const nextCode=newCode();try{await net.transact(nextCode,existing=>{if(existing&&existing.phase!=='closed'&&net.now()-existing.updatedAt<86400000)throw Error('방 번호가 겹쳤어요.');return createRoom(nextCode,id,nick,net.now());});await attach(net,nextCode);return;}catch(e){if(!e.message.includes('겹쳤'))throw e;}}throw Error('방을 만들지 못했어요. 다시 눌러주세요.');}finally{requestBusy=false;}
 }
 async function join(nextCode){
  name();const net=await connect();if(requestBusy)return;requestBusy=true;
  try{await net.transact(nextCode,current=>applyCommand(current,{id:crypto.randomUUID(),actor:id,type:'join',name:name()},net.now()));await attach(net,nextCode);}finally{requestBusy=false;}
 }
 async function attach(net,nextCode){
  unsubRoom?.();unsubPresence?.();clearTimeout(botTimer);backend=net;connected=net.connected;code=nextCode;presence={};offlineSince={};lastPublish='';publishedAt=0;announcedMatch='';
  unsubPresence=net.watchPresence(code,id,latest=>{presence=latest;updatePresence();});
  unsubRoom=net.watchRoom(code,receive,error);
 }
 function receive(next){
  if(!next){error(Error('방이 닫혔어요.'));returnHome(false);return;}
  if(!next.members.some(m=>m.id===id)){if(next.banned.includes(id))callbacks.onNotice('방장이 나를 내보냈어요.');returnHome(false);return;}
  room=next;remember();$('room-label').textContent=`${backend.mode==='practice'?'연습':'방 '+code}`;onlineStatusText();renderLobby();publish();
  if(room.phase==='closed'){returnHome(false);return;}
  if(room.phase==='lobby'){setView('lobby');}
  else{setView('game');callbacks.onGame(room);if(announcedMatch!==`${room.code}:${room.match}`){announcedMatch=`${room.code}:${room.match}`;callbacks.onOrder?.(room.order);}}
  updatePresence();planBot();
 }
 function onlineStatusText(){$('network-status').textContent=backend?.mode==='practice'?'로봇과 연습 중':connected?'실시간 연결됨':'다시 연결하는 중…';document.body.classList.toggle('network-offline',!connected&&!!room);}
 function renderLobby(){
  if(!room)return;$('lobby-code').textContent=code;$('lobby-title').textContent=`${room.members.find(m=>m.id===room.hostId)?.name??'친구'}의 방`;
  const list=$('waiting-players');const signature=room.members.map(m=>`${m.id}:${m.name}:${m.id===room.hostId}`).join('|');
  if(list.dataset.signature!==signature){list.dataset.signature=signature;list.replaceChildren();for(const m of room.members){const li=document.createElement('li');li.dataset.member=m.id;li.innerHTML=`<span class="waiting-avatar">${escape(m.name[0])}</span><span class="waiting-name">${escape(m.name)} ${m.id===id?'<b>나</b>':''}<small>${m.id===room.hostId?'방장':m.robot?'로봇':'친구'}</small></span><span class="presence-label"></span>`;if(room.hostId===id&&m.id!==id){const button=document.createElement('button');button.className='kick-button';button.textContent='내보내기';button.onclick=()=>confirmKick(m.id,m.name);li.append(button);}list.append(li);}}
  $('turn-setting').disabled=room.hostId!==id;$('turn-setting').value=String(room.settings.turnMs);
  $('start-game').disabled=room.hostId!==id||room.members.length<2||!connected;$('start-game').textContent=room.hostId!==id?'방장이 시작할 때까지 기다려요':room.members.length<2?'친구가 들어오면 시작할 수 있어요':'게임 시작';
  $('waiting-count').textContent=`${room.members.length} / 4명`;$('lobby-version').textContent=`v${VERSION}`;
 }
 function updatePresence(){
  if(!room)return;const now=backend.now();
  for(const m of room.members){const alive=m.robot||backend.mode==='practice'||now-(presence[m.id]||0)<60000;if(alive)delete offlineSince[m.id];else offlineSince[m.id]??=now;const label=document.querySelector(`[data-member="${m.id}"] .presence-label`);if(label)label.textContent=alive?'접속 중':'잠시 연결 끊김';}
  if(view==='game')renderManage();
 }
 function renderManage(){
  const box=$('room-tools');if(!room)return;const key=room.hostId+':'+room.settings.turnMs+':'+room.members.map(m=>m.id).join(',');if(box.dataset.signature===key){updateClock();return;}box.dataset.signature=key;box.replaceChildren();
  if(room.settings.turnMs){const time=document.createElement('span');time.id='turn-clock';box.append(time);updateClock();}
  if(room.hostId===id){const button=document.createElement('button');button.className='small-link';button.textContent='방장 관리';button.onclick=()=>{
   callbacks.onModal(`<button class="dialog-close" data-close aria-label="닫기">×</button><h2>친구 관리</h2><p>나간 친구 때문에 멈췄다면 내보낼 수 있어요.<br>그 친구의 도시는 은행으로 돌아갑니다.</p><div id="manage-players"></div><button class="secondary-button" data-close>닫기</button>`);
   const list=$('manage-players');for(const m of room.members.filter(m=>m.id!==id)){const row=document.createElement('div');row.className='manage-row';const label=document.createElement('span');label.textContent=m.name;const kick=document.createElement('button');kick.textContent='내보내기';kick.onclick=()=>confirmKick(m.id,m.name);row.append(label,kick);list.append(row);}
  };box.append(button);}
 }
 function updateClock(){const clock=$('turn-clock');if(!clock||!room)return;const left=room.deadline?Math.max(0,Math.ceil((room.deadline-backend.now())/1000)):0;clock.textContent=`남은 시간 ${Math.floor(left/60)}:${String(left%60).padStart(2,'0')}`;clock.classList.toggle('clock-urgent',left<=10);}
 async function send(type,data={},actor=id){
  if(!room||!backend)throw Error('먼저 방에 들어가 주세요.');if(!connected)throw Error('연결이 돌아오면 다시 눌러주세요.');
  const command={...data,id:crypto.randomUUID(),actor,type,turnNo:room.turnNo};if(['roll','timeout','travel'].includes(type))Object.assign(command,randomRoll());
  const next=await backend.transact(code,current=>applyCommand(current,command,backend.now()));if(backend.mode==='online'&&['leave','kick','start','rematch','takeHost','settings'].includes(type))await backend.publish({...lobbyEntry(next),updatedAt:backend.now()});return next;
 }
 function publish(){
  if(!room||backend.mode==='practice')return;const entry=lobbyEntry(room),signature=JSON.stringify({...entry,updatedAt:0});
  if(signature===lastPublish&&backend.now()-publishedAt<25000)return;
  const leader=room.members.filter(m=>!m.robot).find(m=>m.id===room.hostId||backend.now()-(presence[m.id]||0)<60000);
  if(leader?.id!==id&&room.hostId!==id)return;lastPublish=signature;publishedAt=backend.now();backend.publish({...entry,updatedAt:backend.now()}).catch(()=>{});
 }
 function planBot(){
  if(!room?.practice||room.phase!=='playing')return;const p=room.game.players[room.game.current];if(!p.robot)return;const key=`${room.turnNo}:${room.game.phase}:${p.id}`;if(key===lastBotKey)return;lastBotKey=key;clearTimeout(botTimer);
  botTimer=setTimeout(async()=>{if(!room?.practice||room.game.players[room.game.current].id!==p.id)return;try{const g=room.game;let type,data={};if(g.phase==='ready')type='roll';else if(g.phase==='travel'){type='travel';data.tile=TILES.findIndex((t,i)=>t.type==='city'&&!g.properties[i]&&p.cash>t.price+30);if(data.tile<0)data.tile=1;}else if(g.phase==='buy'&&p.cash>TILES[p.pos].price+35)type='buy';else if(g.phase==='build'&&p.cash>cost(TILES[p.pos])+70){type='build';data.tile=p.pos;}else type='end';await send(type,data,p.id);}catch(e){error(e);}},850);
 }
 async function practice(){
  const nick=$('player-name').value.trim()?name():'나',net=memoryBackend(),nextCode='연습';let next=createRoom(nextCode,id,nick,net.now(),true);
  for(const [i,nick] of ['루나','레오','미오'].entries())next=applyCommand(next,{id:crypto.randomUUID(),actor:id,type:'addRobot',robotId:`robot-${i}`,name:nick},net.now());
  await net.transact(nextCode,()=>next);await attach(net,nextCode);
 }
 function confirmKick(target,nick){callbacks.onModal(`<button class="dialog-close" data-close aria-label="닫기">×</button><h2>${escape(nick)}을 내보낼까요?</h2><p>게임은 남은 친구들과 계속합니다.<br>이 친구는 이번 방에 다시 들어올 수 없어요.</p><button class="action-button" id="confirm-kick">내보내기</button><button class="secondary-button" data-close>취소</button>`);$('confirm-kick').onclick=async()=>{try{await send('kick',{target});$('modal').close();}catch(e){error(e);}};}
 function returnHome(leave=true){
  if(leave&&room){callbacks.onModal('<button class="dialog-close" data-close aria-label="닫기">×</button><h2>처음으로 돌아갈까요?</h2><p>진행 중이라면 내 도시는 은행으로 돌아가고,<br>남은 친구들은 계속 게임합니다.</p><button class="action-button" id="confirm-home">나가고 처음으로</button><button class="secondary-button" data-close>계속하기</button>');$('confirm-home').onclick=async()=>{try{await send('leave');returnHome(false);}catch(e){error(e);}};return;}
  unsubRoom?.();unsubRoom=null;unsubPresence?.();unsubPresence=null;clearTimeout(botTimer);room=null;code=null;save('bm-session-v1',null);save('bm-practice-v1',null);backend=online;connected=!!online?.connected;setView('home');$('modal').close();callbacks.onExit?.();onlineStatusText();
 }
 function renderChat(container){
  if(!container.querySelector('#chat-form')){container.innerHTML='<div class="chat-messages" id="chat-messages" role="log" aria-live="polite"></div><form id="chat-form" class="chat-form"><input id="chat-input" aria-label="채팅 내용" maxlength="100" placeholder="친구에게 한마디" autocomplete="off"><button type="submit">보내기</button></form>';chatNodes.clear();$('chat-input').value=chatDraft;$('chat-input').oninput=e=>{chatDraft=e.target.value;};$('chat-form').onsubmit=async e=>{e.preventDefault();if(Date.now()-lastChatAt<2000)return error(Error('2초 뒤에 다시 보내주세요.'));try{await send('chat',{text:chatDraft});chatDraft='';$('chat-input').value='';lastChatAt=Date.now();callbacks.onSound?.();}catch(e){error(e);}};}
  const list=$('chat-messages'),messages=room?.chat||[],keep=new Set(messages.map(m=>m.id));let added=false;
  for(const [key,node] of chatNodes)if(!keep.has(key)){node.remove();chatNodes.delete(key);}
  for(const m of messages)if(!chatNodes.has(m.id)){const row=document.createElement('div');row.className=`chat-message ${m.actor===id?'mine':''}`;const label=document.createElement('b'),text=document.createElement('span');label.textContent=m.name;text.textContent=m.text;row.append(label,text);list.append(row);chatNodes.set(m.id,row);added=true;}
  if(added)list.scrollTop=list.scrollHeight;
 }
 async function tick(){
  if(!room)return;updateClock();updatePresence();publish();if(!connected)return;
  if(room.phase==='playing'&&room.deadline&&backend.now()>room.deadline+1700&&!timeoutBusy){timeoutBusy=true;try{await send('timeout');}catch{}finally{timeoutBusy=false;}}
  const hostOffline=offlineSince[room.hostId],leader=room.members.find(m=>!m.robot&&backend.now()-(presence[m.id]||0)<60000);
  if(backend.mode==='online'&&hostOffline&&backend.now()-hostOffline>45000&&leader?.id===id){try{await send('takeHost',{expectedHost:room.hostId,offlineSince:hostOffline});}catch{}}
 }
 $('name-form').onsubmit=e=>{e.preventDefault();create().catch(error);};$('practice').onclick=()=>practice().catch(error);$('retry-online').onclick=()=>connect().catch(error);
 $('join-code').onclick=()=>{callbacks.onModal('<button class="dialog-close" data-close aria-label="닫기">×</button><h2>방 번호로 들어가기</h2><form id="join-form"><label for="room-code-input">방 번호 6자리</label><input id="room-code-input" class="entry-input" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required autocomplete="off"><button class="action-button" type="submit">들어가기</button></form>');$('join-form').onsubmit=e=>{e.preventDefault();join($('room-code-input').value).then(()=>$('modal').close()).catch(error);};};
 $('turn-setting').onchange=async e=>{const value=Number(e.target.value);$('start-game').disabled=true;$('turn-setting').disabled=true;try{await send('settings',{turnMs:value});}catch(err){error(err);}finally{renderLobby();}};
 $('start-game').onclick=()=>send('start',{order:shuffle(room.members.map(m=>m.id),()=>randomInt(16777216)/16777216)}).catch(error);
 $('copy-room').onclick=async()=>{try{await navigator.clipboard.writeText(code);callbacks.onNotice('방 번호를 복사했어요.');}catch{callbacks.onNotice(`방 번호는 ${code}입니다.`);}};
 $('home-button').onclick=()=>returnHome();document.querySelector('.brand').onclick=e=>{e.preventDefault();returnHome();};
 setInterval(()=>tick().catch(()=>{}),1000);setInterval(()=>{if(view==='home'&&online)renderRooms(cachedLobby);},15000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick().catch(()=>{});});window.addEventListener('online',()=>tick().catch(()=>{}));
 const api={get room(){return room;},get connected(){return connected;},get id(){return id;},get view(){return view;},seat:()=>room?.game?.players.findIndex(p=>p.id===id)??0,isMine:()=>!!room&&room.phase==='playing'&&room.game.players[room.game.current]?.id===id&&connected,send,renderChat,home:()=>returnHome(),rematch:()=>send('rematch'),isHost:()=>room?.hostId===id};
 api.init=async()=>{
  setView('home');const saved=load('bm-session-v1');
  if(saved?.mode==='practice'){const previous=load('bm-practice-v1');if(previous?.members.some(m=>m.id===id)&&previous.version===VERSION){const net=memoryBackend();await net.transact(previous.code,()=>previous);await attach(net,previous.code);return;}}
  try{const net=await connect();if(saved?.code){await net.transact(saved.code,current=>applyCommand(current,{id:crypto.randomUUID(),actor:id,type:'join',name:load('bm-name-v1','여행자')},net.now()));await attach(net,saved.code);}}catch(e){error(e);}
 };
 return api;
}
