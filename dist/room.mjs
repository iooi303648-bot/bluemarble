import {createGame,TILES,CARDS,roll,buy,build,travel,endTurn,log,owned,value} from './engine.mjs';
import {VERSION,PROTOCOL} from './version.mjs';
export const MAX_PLAYERS=4;
export const TURN_OPTIONS=[0,60000,120000];
export function cleanChat(text){const plain=String(text??'').normalize('NFKC').replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F<>]/g,'').trim().slice(0,100);const compact=plain.replace(/[^\p{L}\p{N}]/gu,'').toLowerCase();return ['시발','씨발','씨팔','병신','개새끼','좆','지랄','ㅅㅂ','ㅆㅂ','ㅂㅅ','fuck','bitch','shit'].some(w=>compact.includes(w))?'••• 가려진 표현':plain;}
export function cleanName(name){return cleanChat(name).replace(/[^\p{L}\p{N} _-]/gu,'').trim().slice(0,10)||'여행자';}
export const fail=message=>{throw Error(message);};
export function createRoom(code,id,name,now,practice=false){return {protocol:PROTOCOL,version:VERSION,code,phase:'lobby',hostId:id,createdAt:now,updatedAt:now,revision:0,match:0,turnNo:0,deadline:0,settings:{turnMs:0},members:[{id,name:cleanName(name),joinedAt:now,robot:false}],game:null,order:[],chat:[],banned:[],applied:[],practice};}
export function shuffle(ids,random=Math.random){const a=[...ids];for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function finish(room){const alive=room.game.players.map((p,i)=>p.bankrupt?-1:i).filter(i=>i>=0);if(alive.length<=1){room.game.phase='over';room.game.winner=alive[0]??null;}if(room.game.phase==='over'){room.phase='finished';room.deadline=0;}}
function withdraw(room,id){const seat=room.game?.players.findIndex(p=>p.id===id)??-1;if(seat<0)return;const p=room.game.players[seat];for(const i of owned(room.game,seat))delete room.game.properties[i];p.bankrupt=true;p.left=true;p.cash=0;log(room.game,`${p.name} 퇴장 · 보유 도시를 은행으로 돌려보냈습니다.`);finish(room);if(room.phase==='playing'&&seat===room.game.current){room.game.phase='end';endTurn(room.game);}}
function rng(input){if(!Array.isArray(input.dice)||input.dice.length!==2||!input.dice.every(n=>Number.isInteger(n)&&n>=1&&n<=6)||!Number.isInteger(input.card)||input.card<0||input.card>=CARDS.length)fail('주사위 정보가 올바르지 않습니다.');}
export function applyCommand(current,command,now){
 if(!current)fail('방을 찾을 수 없어요.');
 const room=structuredClone(current),{type,actor}=command;
 if(room.protocol!==PROTOCOL||room.version!==VERSION)fail('이 방은 다른 버전입니다. 홈에서 새로고침해 주세요.');
 room.applied??=[];room.banned??=[];room.chat??=[];
 if(room.applied.includes(command.id))return room;
 if(typeof actor!=='string'||!actor||typeof command.id!=='string'||!command.id)fail('참가 정보가 올바르지 않습니다.');
 const member=room.members.find(p=>p.id===actor),isHost=room.hostId===actor;
 const oldSeat=room.game?.current,oldTurn=room.turnNo;
 if(type==='join'){
  if(room.banned.includes(actor))fail('이 방에서 내보내졌어요.');
  if(!member){if(room.phase!=='lobby')fail('이미 시작한 방이에요.');if(room.members.length>=MAX_PLAYERS)fail('방이 가득 찼어요.');room.members.push({id:actor,name:cleanName(command.name),joinedAt:now,robot:false});}
 }else{
  if(!member)fail('먼저 방에 참가해 주세요.');
  if(type==='settings'){if(!isHost||room.phase!=='lobby')fail('방장만 대기실에서 바꿀 수 있어요.');if(!TURN_OPTIONS.includes(command.turnMs))fail('차례 시간을 다시 골라주세요.');room.settings.turnMs=command.turnMs;}
  else if(type==='addRobot'){if(!room.practice||!isHost||room.phase!=='lobby'||room.members.length>=MAX_PLAYERS)fail('로봇을 추가할 수 없어요.');room.members.push({id:command.robotId,name:cleanName(command.name),robot:true,joinedAt:now});}
  else if(type==='start'){
   if(!isHost||room.phase!=='lobby'||room.members.length<2)fail('방장이 2명 이상 모였을 때 시작할 수 있어요.');
   const ids=room.members.map(p=>p.id);if(!Array.isArray(command.order)||command.order.length!==ids.length||new Set(command.order).size!==ids.length||command.order.some(id=>!ids.includes(id)))fail('시작 순서를 다시 정해주세요.');
   room.order=command.order.map(id=>({id,name:room.members.find(p=>p.id===id).name}));
   room.game=createGame(room.order.map(p=>p.name));room.game.players.forEach((p,i)=>{const m=room.members.find(m=>m.id===room.order[i].id);p.id=m.id;p.robot=m.robot;});
   room.phase='playing';room.match++;room.turnNo++;room.deadline=room.settings.turnMs?now+room.settings.turnMs:0;
   log(room.game,`시작 순서: ${room.order.map((p,i)=>`${i+1}번째 ${p.name}`).join(' · ')}`);
  }else if(type==='chat'){
   const text=cleanChat(command.text);if(!text)fail('내용을 적어주세요.');const last=[...room.chat].reverse().find(m=>m.actor===actor);
   if(last&&now-last.at<2000)fail('2초 뒤에 다시 보내주세요.');if(last&&last.text===text&&now-last.at<15000)fail('같은 말은 잠시 뒤에 보내주세요.');
   room.chat.push({id:command.id,actor,name:member.name,text,at:now});room.chat=room.chat.slice(-40);
  }else if(type==='leave'||type==='kick'){
   const target=type==='leave'?actor:command.target;if(type==='kick'&&(!isHost||target===actor))fail('방장만 다른 친구를 내보낼 수 있어요.');
   if(!room.members.some(p=>p.id===target))fail('이미 나간 친구예요.');
   if(type==='kick')room.banned.push(target);if(room.game)withdraw(room,target);room.members=room.members.filter(p=>p.id!==target);
   if(room.hostId===target)room.hostId=room.members.find(p=>!p.robot)?.id??room.members[0]?.id??'';
   if(!room.members.some(p=>!p.robot))room.phase='closed';
  }else if(type==='takeHost'){
   if(command.expectedHost!==room.hostId||command.offlineSince>now-45000||command.offlineSince<room.createdAt||member.robot)fail('아직 방장을 바꿀 수 없어요.');room.hostId=actor;
  }else if(type==='rematch'){
   if(!isHost||room.phase!=='finished')fail('게임이 끝난 뒤 방장이 다시 시작할 수 있어요.');room.game=null;room.order=[];room.phase='lobby';room.deadline=0;
  }else{
   if(room.phase!=='playing')fail('게임을 시작해 주세요.');const g=room.game,active=g.players[g.current];
   if(command.turnNo!==room.turnNo)fail('이미 차례가 바뀌었어요.');
   if(type==='timeout'){
    if(!room.deadline||now<room.deadline+1500)fail('아직 차례 시간이 남았어요.');rng(command);
    if(g.phase==='ready')roll(g,command.dice,command.card);
    if(g.phase==='travel'){travel(g,1,command.card);log(g,'시간 초과 · 세계여행 목적지를 타이베이로 정했습니다.');}
    if(g.phase!=='over'){log(g,`${active.name} 시간 초과 · 매입·건설 없이 차례를 마칩니다.`);endTurn(g);}
   }else{
    if(active.id!==actor)fail('지금은 다른 친구 차례예요.');
    if(type==='roll'){if(g.phase!=='ready')fail('이미 주사위를 굴렸어요.');rng(command);roll(g,command.dice,command.card);}
    else if(type==='buy'){if(!buy(g))fail('지금 이 도시를 살 수 없어요.');}
    else if(type==='build'){if(!Number.isInteger(command.tile)||!build(g,command.tile))fail('지금 건설할 수 없어요.');}
    else if(type==='travel'){rng(command);if(!travel(g,command.tile,command.card))fail('목적지를 다시 골라주세요.');}
    else if(type==='end'){if(!['buy','build','end'].includes(g.phase))fail('먼저 주사위를 굴리거나 목적지를 골라주세요.');endTurn(g);}
    else fail('알 수 없는 행동입니다.');
   }
   finish(room);
  }
 }
 if(room.game&&room.phase==='playing'&&(room.game.current!==oldSeat||['end','timeout'].includes(type)||room.turnNo!==oldTurn)){
  if(room.turnNo===oldTurn)room.turnNo++;room.deadline=room.settings.turnMs?now+room.settings.turnMs:0;
 }
 room.updatedAt=now;room.revision++;room.applied.push(command.id);room.applied=room.applied.slice(-80);
 room.lastAction={id:command.id,type,actor,at:now};return room;
}
export function lobbyEntry(room){return {code:room.code,host:room.members.find(p=>p.id===room.hostId)?.name??'여행자',count:room.members.length,max:MAX_PLAYERS,createdAt:room.createdAt,updatedAt:room.updatedAt,version:room.version,phase:room.phase};}
export function publicSnapshot(room){return structuredClone(room);}
