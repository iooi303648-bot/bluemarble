import {firebaseConfig} from './firebase-config.mjs';
export const ROOM_PREFIX='bm-v1-';
export const LOBBY_PATH='rooms/bm-v1-lobby';
const decode=raw=>raw?.s?JSON.parse(raw.s):null;
export async function firebaseBackend(){
 const base='https://www.gstatic.com/firebasejs/10.12.2';
 const [{initializeApp},D]=await Promise.all([import(`${base}/firebase-app.js`),import(`${base}/firebase-database.js`)]);
 const {getDatabase,ref,onValue,get,runTransaction,set,remove,onDisconnect,serverTimestamp}=D;
 const db=getDatabase(initializeApp(firebaseConfig,'blue-marble-v1'));
 let offset=0,connected=false;const connectionListeners=new Set();
 onValue(ref(db,'.info/serverTimeOffset'),snap=>{offset=Number(snap.val())||0;});
 onValue(ref(db,'.info/connected'),snap=>{connected=!!snap.val();for(const fn of connectionListeners)fn(connected);});
 const roomRef=code=>ref(db,`rooms/${ROOM_PREFIX}${code}`);
 const backend={mode:'online',now:()=>Date.now()+offset,get connected(){return connected;},
  onConnection(fn){connectionListeners.add(fn);fn(connected);return()=>connectionListeners.delete(fn);},
  async transact(code,fn){
   if(!connected)throw Error('연결이 끊겼어요. 다시 연결된 뒤 눌러주세요.');
   const initial=(await get(roomRef(code))).val();let caught,first=true;
   const result=await runTransaction(roomRef(code),raw=>{try{caught=null;const observed=first&&raw===null&&initial!==null?initial:raw;first=false;const next=fn(decode(observed));if(next===undefined)return;return next===null?null:{s:JSON.stringify(next),t:serverTimestamp()};}catch(error){caught=error;return;}},{applyLocally:false});
   if(caught)throw caught;if(!result.committed)throw Error('행동을 저장하지 못했어요. 다시 눌러주세요.');return decode(result.snapshot.val());
  },
  watchRoom(code,fn,onError){return onValue(roomRef(code),snap=>{try{fn(decode(snap.val()));}catch(e){onError?.(e);} },onError);},
  watchLobby(fn,onError){return onValue(ref(db,LOBBY_PATH),snap=>fn(snap.val()||{}),onError);},
  async publish(room){const target=ref(db,`${LOBBY_PATH}/${room.code}`);if(room.phase==='lobby')await set(target,room);else await remove(target);},
  watchPresence(code,id,fn){
   const path=`rooms/bm-v1-presence/${code}`,connection=crypto.randomUUID(),self=ref(db,`${path}/${id}/${connection}`);let stopped=false;
   const pulse=async()=>{if(!connected||stopped)return;try{await onDisconnect(self).remove();await set(self,{at:serverTimestamp()});}catch{}};
   const unsubConnection=backend.onConnection(ok=>{if(ok)pulse();});const timer=setInterval(pulse,20000);
   const unsubscribe=onValue(ref(db,path),snap=>{const all=snap.val()||{},latest={};for(const [who,connections] of Object.entries(all))latest[who]=Math.max(0,...Object.values(connections||{}).map(c=>Number(c.at)||0));fn(latest);});
   return()=>{stopped=true;clearInterval(timer);unsubscribe();unsubConnection();onDisconnect(self).cancel().catch(()=>{});remove(self).catch(()=>{});};
  }
 };
 await new Promise((resolve,reject)=>{const t=setTimeout(()=>{off();reject(Error('Firebase 연결 시간이 지났어요. 학교 와이파이 연결을 확인해 주세요.'));},10000);const off=backend.onConnection(ok=>{if(ok){clearTimeout(t);queueMicrotask(()=>{off();resolve();});}});});
 await get(ref(db,LOBBY_PATH));return backend;
}
export function memoryBackend(){
 const rooms=new Map(),listeners=new Map();
 const notify=code=>queueMicrotask(()=>listeners.get(code)?.forEach(fn=>fn(structuredClone(rooms.get(code)??null))));
 return {mode:'practice',connected:true,now:()=>Date.now(),onConnection(fn){fn(true);return()=>{};},
  async transact(code,fn){const next=fn(structuredClone(rooms.get(code)??null));if(next===undefined)throw Error('행동을 저장할 수 없어요.');rooms.set(code,structuredClone(next));notify(code);return structuredClone(next);},
  watchRoom(code,fn){if(!listeners.has(code))listeners.set(code,new Set());listeners.get(code).add(fn);queueMicrotask(()=>fn(structuredClone(rooms.get(code)??null)));return()=>listeners.get(code)?.delete(fn);},
  watchLobby(fn){fn({});return()=>{};},async publish(){},watchPresence(code,id,fn){fn({[id]:Date.now()});return()=>{};}
 };
}
