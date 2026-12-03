const participant=(s,p)=>p===null?'은행':s.players[p].name;
export function moneyReceipt(s,e){
 const from=participant(s,e.from),to=participant(s,e.to);
 return `<div class="receipt-reason">${e.reason}</div><div class="receipt-flow">${e.from!==null?`<span class="cash-out">${from} <b>−${e.amount}만원</b></span>`:'<span class="cash-bank">은행 지급</span>'}<span class="cash-flow-divider">${e.from!==null&&e.to!==null?'전달':'·'}</span>${e.to!==null?`<span class="cash-in">${to} <b>+${e.amount}만원</b></span>`:'<span class="cash-bank">은행 납부</span>'}</div>`;
}
export function moneyHistory(s){return (s.moneyEvents||[]).length?s.moneyEvents.slice(0,40).map(e=>`<div class="money-history-row">${moneyReceipt(s,e)}</div>`).join(''):'<div class="empty-state">아직 입출금 내역이 없어요.<br>월급, 통행료, 매입·건설비가 기록됩니다.</div>';}
export function createMoneyUI(getState){
 let stateRef=getState(),seen=stateRef.moneySequence||0,stateIdentity=stateRef.sessionKey??stateRef,pops=[],timer;
 function paint(){
  document.querySelectorAll('.cash-pop-stack').forEach(el=>el.remove());
  for(let i=0;i<getState().players.length;i++){
   const changes=pops.filter(e=>e.from===i||e.to===i).slice(-2);if(!changes.length)continue;
   const stack=document.createElement('div');stack.className='cash-pop-stack';stack.setAttribute('aria-hidden','true');
   stack.innerHTML=changes.map(e=>`<span class="cash-pop ${e.to===i?'cash-in':'cash-out'}"><b>${e.to===i?'+':'−'}${e.amount}만원</b><small>${e.reason}</small></span>`).join('');
   document.querySelector(`.player-card[data-player="${i}"]`)?.append(stack);
  }
 }
 return {update(){
  const s=getState();const identity=s.sessionKey??s;if(identity!==stateIdentity){stateIdentity=identity;seen=s.moneySequence||0;pops=[];clearTimeout(timer);}stateRef=s;
  const fresh=(s.moneyEvents||[]).filter(e=>e.id>seen).reverse();
  if(fresh.length){seen=s.moneySequence;pops=fresh;clearTimeout(timer);timer=setTimeout(()=>{pops=[];paint();},3800);}
  paint();const last=s.moneyEvents?.[0],notice=document.getElementById('money-notice');
  if(notice){const key=last?`${s.moneySequence}`:'empty';if(notice.dataset.event!==key){notice.dataset.event=key;notice.innerHTML=last?moneyReceipt(s,last):'<span class="cash-placeholder">수입은 <b class="cash-in">+초록</b>, 지출은 <b class="cash-out">−빨강</b>으로 표시됩니다.</span>';}}
 }};
}
