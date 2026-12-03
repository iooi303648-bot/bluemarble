export const GROUPS = ['#e4ac3b','#e77956','#82a850','#49a798','#589bd1','#c680b2'];
export const FLAGS={'대만':'tw','홍콩':'hk','필리핀':'ph','싱가포르':'sg','태국':'th','이집트':'eg','튀르키예':'tr','그리스':'gr','이탈리아':'it','독일':'de','스페인':'es','포르투갈':'pt','프랑스':'fr','영국':'gb','미국':'us','호주':'au','브라질':'br','아랍에미리트':'ae','러시아':'ru','중국':'cn','일본':'jp','대한민국':'kr'};
const city=(name,en,country,price,group,icon)=>({type:'city',name,en,country,price,group,icon,flag:FLAGS[country]});
export const TILES=[
 {type:'start',name:'출발',en:'BON VOYAGE',icon:'flag'},
 city('타이베이','TAIPEI','대만',12,0,'tower'),{type:'chance',name:'황금열쇠',en:'GOLDEN KEY',icon:'key'},
 city('홍콩','HONG KONG','홍콩',16,0,'city'),city('마닐라','MANILA','필리핀',18,0,'palm'),city('싱가포르','SINGAPORE','싱가포르',22,0,'city'),
 {type:'tax',name:'여행자 세금',en:'TRAVEL TAX',icon:'coin'},city('방콕','BANGKOK','태국',20,0,'temple'),
 {type:'island',name:'무인도',en:'TAKE A BREAK',icon:'palm'},city('카이로','CAIRO','이집트',24,1,'pyramid'),city('이스탄불','ISTANBUL','튀르키예',26,1,'temple'),
 {type:'chance',name:'황금열쇠',en:'GOLDEN KEY',icon:'key'},city('아테네','ATHENS','그리스',28,1,'temple'),city('로마','ROME','이탈리아',30,1,'temple'),city('베를린','BERLIN','독일',32,2,'city'),city('마드리드','MADRID','스페인',34,2,'tower'),
 {type:'fund',name:'사회복지기금',en:'GOOD FORTUNE',icon:'heart'},city('리스본','LISBON','포르투갈',34,2,'city'),city('파리','PARIS','프랑스',38,2,'tower'),
 {type:'chance',name:'황금열쇠',en:'GOLDEN KEY',icon:'key'},city('런던','LONDON','영국',40,3,'tower'),city('뉴욕','NEW YORK','미국',44,3,'city'),city('시드니','SYDNEY','호주',42,3,'sail'),city('리우','RIO','브라질',38,3,'palm'),
 {type:'travel',name:'세계여행',en:'FLY ANYWHERE',icon:'plane'},city('두바이','DUBAI','아랍에미리트',46,4,'tower'),city('모스크바','MOSCOW','러시아',48,4,'temple'),
 {type:'chance',name:'황금열쇠',en:'GOLDEN KEY',icon:'key'},city('베이징','BEIJING','중국',50,4,'temple'),city('도쿄','TOKYO','일본',54,5,'tower'),city('부산','BUSAN','대한민국',56,5,'sail'),city('서울','SEOUL','대한민국',60,5,'tower')
];
export const CARDS=[
 {title:'뜻밖의 보너스',text:'여행 사진 공모전 당선! 상금 30만원을 받습니다.',money:30},
 {title:'행운의 배당금',text:'투자한 회사에서 배당금 20만원을 받습니다.',money:20},
 {title:'가벼워진 지갑',text:'여행 가방 수리비 20만원을 지불합니다.',money:-20},
 {title:'집으로 가는 길',text:'출발지로 이동하고 월급 40만원을 받습니다.',start:true},
 {title:'여행 보험금',text:'여행 보험 만기! 50만원을 받습니다.',money:50},
 {title:'잠깐, 쉬어가기',text:'다음 내 차례를 한 번 쉽니다.',skip:true},
 {title:'도시 정비',text:'도시 정비 기금으로 25만원을 지불합니다.',money:-25}
];
export const cost=t=>Math.ceil(t.price*0.6);
export const value=(s,i)=>TILES[i].price+s.properties[i].level*cost(TILES[i]);
export const assets=(s,p)=>s.players[p].cash+TILES.reduce((a,t,i)=>a+(s.properties[i]?.owner===p?value(s,i):0),0);
export const owned=(s,p)=>TILES.map((t,i)=>i).filter(i=>s.properties[i]?.owner===p);
export const rent=(s,i)=>{const t=TILES[i],p=s.properties[i];if(!p)return 0;const monopoly=TILES.every((x,n)=>x.type!=='city'||x.group!==t.group||s.properties[n]?.owner===p.owner);return Math.ceil(t.price*0.22)*[1,3,6,10][p.level]*(monopoly?2:1);};
export function createGame(names=['나','루나','레오']){if(!Array.isArray(names)||names.length<2||names.length>4)throw Error('2~4명으로 시작해 주세요.');return {version:2,players:names.map(name=>({name,cash:300,pos:0,skip:0,bankrupt:false})),properties:{},current:0,round:1,maxRounds:20,phase:'ready',dice:[1,1],fund:20,card:null,event:'첫 번째 여행을 시작해 볼까요?',logs:[{text:'각자 300만원을 가지고 세계여행을 시작합니다.',kind:'info'}],winner:null,moneyEvents:[],moneySequence:0};}
export function log(s,text,kind='info'){s.logs.unshift({text,kind});s.logs=s.logs.slice(0,50);s.event=text;}
function money(s,from,to,amount,reason){if(amount<=0)return;s.moneyEvents??=[];s.moneySequence=(s.moneySequence||0)+1;s.moneyEvents.unshift({id:s.moneySequence,from,to,amount,reason});s.moneyEvents=s.moneyEvents.slice(0,60);}
function check(s){const alive=s.players.map((p,i)=>p.bankrupt?-1:i).filter(i=>i>=0);if(alive.length<=1){s.phase='over';s.winner=alive[0]??null;}}
export function charge(s,p,amount,to=null,reason='지출'){const player=s.players[p];while(player.cash<amount&&owned(s,p).length){const i=owned(s,p).sort((a,b)=>value(s,a)-value(s,b))[0];const refund=Math.floor(value(s,i)*0.6);player.cash+=refund;money(s,null,p,refund,`${TILES[i].name} 자동 매각`);delete s.properties[i];log(s,`${player.name}: ${TILES[i].name} 자동 매각 · +${refund}만원`,'sale');}const paid=Math.min(amount,player.cash);player.cash-=paid;if(to!==null)s.players[to].cash+=paid;money(s,p,to,paid,reason);if(paid<amount){player.bankrupt=true;log(s,`${player.name}의 여행이 끝났습니다. 파산!`,'danger');check(s);}return paid;}
function land(s,cardIndex){const p=s.current,t=TILES[s.players[p].pos],i=s.players[p].pos; s.phase='end';
 if(t.type==='city') {const property=s.properties[i];if(!property){s.phase=s.players[p].cash>=t.price?'buy':'end';log(s,`${s.players[p].name}, ${t.name}에 도착했습니다.`);}else if(property.owner===p){s.phase=property.level<3&&s.players[p].cash>=cost(t)?'build':'end';log(s,`${s.players[p].name}의 도시, ${t.name}에 도착했습니다.`);}else{const fee=rent(s,i);const paid=charge(s,p,fee,property.owner,`${t.name} 통행료`);if(s.phase!=='over')s.phase='end';log(s,`${s.players[p].name} → ${s.players[property.owner].name} · ${t.name} 통행료 ${paid}만원`,'rent');}}
 else if(t.type==='chance'){s.card=CARDS[cardIndex%CARDS.length];log(s,`황금열쇠 · ${s.card.title}`,'chance');if(s.card.money>0){s.players[p].cash+=s.card.money;money(s,null,p,s.card.money,s.card.title);}if(s.card.money<0)charge(s,p,-s.card.money,null,s.card.title);if(s.card.start){s.players[p].pos=0;s.players[p].cash+=40;money(s,null,p,40,'출발 월급');}if(s.card.skip)s.players[p].skip=1;}
 else if(t.type==='tax'){s.fund+=charge(s,p,20,null,'여행자 세금');log(s,`${s.players[p].name}, 여행자 세금 20만원을 냈습니다.`);}
 else if(t.type==='fund'){s.players[p].cash+=s.fund;money(s,null,p,s.fund,'사회복지기금');log(s,`${s.players[p].name}, 사회복지기금 ${s.fund}만원을 받았습니다.`,'bonus');s.fund=0;}
 else if(t.type==='island'){s.players[p].skip=1;log(s,`${s.players[p].name}, 무인도에서 한 차례 쉬어 갑니다.`);}
 else if(t.type==='travel'){s.phase='travel';log(s,`${s.players[p].name}, 다음 목적지를 자유롭게 선택하세요.`);}
 else log(s,`${s.players[p].name}, 출발지에 도착했습니다.`);
 check(s);return s;
}
export function roll(s,dice,cardIndex=0){if(s.phase!=='ready')return s;s.card=null;s.dice=dice;const p=s.players[s.current];if(p.skip){p.skip--;s.phase='end';log(s,`${p.name}, 잠시 쉬어 가는 차례입니다.`);return s;}const next=p.pos+dice[0]+dice[1];if(next>=32){p.cash+=40;money(s,null,s.current,40,'출발 월급');log(s,`${p.name}, 출발 통과! 월급 40만원을 받았습니다.`,'bonus');}p.pos=next%32;return land(s,cardIndex);}
export function buy(s){const i=s.players[s.current].pos,t=TILES[i];if(s.phase!=='buy'||s.properties[i]||s.players[s.current].cash<t.price)return false;s.players[s.current].cash-=t.price;money(s,s.current,null,t.price,`${t.name} 매입`);s.properties[i]={owner:s.current,level:0};s.phase='end';log(s,`${s.players[s.current].name}, ${t.name} 매입 · ${t.price}만원`,'buy');return true;}
export function build(s,i){const p=s.properties[i];if(!['ready','build','buy','end'].includes(s.phase)||!p||p.owner!==s.current||p.level>=3||s.players[s.current].cash<cost(TILES[i]))return false;s.players[s.current].cash-=cost(TILES[i]);p.level++;money(s,s.current,null,cost(TILES[i]),`${TILES[i].name} ${['','별장','빌딩','호텔'][p.level]} 건설`);if(s.phase==='build')s.phase='end';log(s,`${s.players[s.current].name}, ${TILES[i].name} ${['','별장','빌딩','호텔'][p.level]} 건설`,'build');return true;}
export function travel(s,i,cardIndex=0){if(s.phase!=='travel'||TILES[i]?.type!=='city')return false;s.players[s.current].pos=i;land(s,cardIndex);return true;}
export function endTurn(s){if(!['buy','build','end'].includes(s.phase))return s;let n=s.current;do{n=(n+1)%s.players.length;if(n===0)s.round++;}while(s.players[n].bankrupt);if(s.round>s.maxRounds){s.phase='over';s.winner=s.players.map((p,i)=>({i,a:p.bankrupt?-1:assets(s,i)})).sort((a,b)=>b.a-a.a)[0].i;log(s,`20라운드 종료! ${s.players[s.winner].name}의 승리입니다.`);return s;}s.current=n;s.phase='ready';s.card=null;return s;}
