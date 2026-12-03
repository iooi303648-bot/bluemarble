import assert from 'node:assert/strict';
import {createRoom,applyCommand,shuffle} from '../dist/room.mjs';
import {owned,cost,TILES} from '../dist/engine.mjs';
const count=Number(process.argv[2]||5000);let actions=0,timeouts=0,departures=0;
for(let seed=1;seed<=count;seed++){
 let state=seed,sequence=0,time=1000000;const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};const int=n=>Math.floor(random()*n);
 const command=(actor,type,data={})=>({id:`${seed}-${++sequence}`,actor,type,...data});
 const playerCount=2+seed%3;let r=createRoom('999999','p0','친구0',time);
 for(let i=1;i<playerCount;i++)r=applyCommand(r,command(`p${i}`,'join',{name:`친구${i}`}),++time);
 r=applyCommand(r,command('p0','settings',{turnMs:seed%2?60000:0}),++time);
 r=applyCommand(r,command('p0','start',{order:shuffle(r.members.map(m=>m.id),random)}),++time);
 for(let n=0;n<1800&&r.phase==='playing';n++){
  const p=r.game.players[r.game.current],turnNo=r.turnNo,dice=[1+int(6),1+int(6)],card=int(7);let type,data={turnNo,dice,card},actor=p.id;
  if(seed%11===0&&n===15&&r.members.length>2){type='leave';departures++;}
  else if(r.deadline&&random()<.08){type='timeout';actor=r.members.find(m=>m.id!==p.id)?.id??p.id;time=r.deadline+1600;timeouts++;}
  else if(r.game.phase==='ready')type='roll';
  else if(r.game.phase==='buy'&&random()<.8)type='buy';
  else if(r.game.phase==='build'&&random()<.7){type='build';data.tile=p.pos;}
  else if(r.game.phase==='travel'){type='travel';const candidates=TILES.map((t,i)=>t.type==='city'?i:-1).filter(i=>i>=0);data.tile=candidates[int(candidates.length)];}
  else if(['buy','build','end'].includes(r.game.phase))type='end';else throw Error(`Unexpected phase ${r.game.phase}`);
  const oldCash=r.game.players.map(p=>p.cash),oldMoney=r.game.moneySequence;r=applyCommand(r,command(actor,type,data),++time);actions++;
  const events=r.game.moneyEvents.filter(e=>e.id>oldMoney);
  if(type!=='leave')for(let i=0;i<r.game.players.length;i++){const change=events.reduce((sum,e)=>sum+(e.to===i?e.amount:0)-(e.from===i?e.amount:0),0);assert.equal(r.game.players[i].cash,oldCash[i]+change);}
  for(const [i,p] of r.game.players.entries()){assert(p.cash>=0&&Number.isFinite(p.cash));assert(p.pos>=0&&p.pos<32);if(p.bankrupt)assert.equal(owned(r.game,i).length,0);}
  for(const [i,p] of Object.entries(r.game.properties)){assert.equal(TILES[i].type,'city');assert(p.level>=0&&p.level<=3);assert(!r.game.players[p.owner].bankrupt);}
 }
 assert.equal(r.phase,'finished',`Game ${seed} did not finish`);assert(r.game.winner!==null);
}
console.log(JSON.stringify({games:count,actions,timeouts,departures,status:'passed'}));
