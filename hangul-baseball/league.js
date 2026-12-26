let state='menu',skill=1,only=false,B=0,S=0,halfRuns=0,after,frame,stamp=0,anim=0,paused=false,ac,stats,runline,delayTimer,prevPitch=-1
const field=$('stadium'),orb=$('orb'),shadow=$('trail'),controls=$('controls'),next=$('next')
const config=[{speed:1850,window:270,catch:2200,throw:3000},{speed:1290,window:165,catch:1420,throw:1950},{speed:950,window:108,catch:1010,throw:1320}]
const cfg=()=>config[skill],rnd=(n)=>Math.floor(Math.random()*n),baseName=['','1루','2루','3루','홈']
function tone(f,d=.12,to=f,delay=0){if(!sound||!ac)return;let o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime+delay;o.type='triangle';o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(to,t+d);g.gain.setValueAtTime(.18,t);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g);g.connect(ac.destination);o.start(t);o.stop(t+d)}
function cheer(){[392,523,659,784].forEach((f,i)=>tone(f,.25,f,.1*i))}
function setPick(sel,fn){let list=document.querySelectorAll(sel);list.forEach(b=>b.onclick=()=>{list.forEach(v=>v.classList.toggle('sel',b===v));fn(b)})}
setPick('[data-mode]',b=>{only=b.dataset.mode==='game';$('learn').hidden=only})
setPick('[data-d]',b=>skill=+b.dataset.d)
function popup(title,body,cta,action,setup=false){
 $('homeAgain').hidden=false;$('modalIcon').style.backgroundImage='url('+(defense?'mitt':'bat')+'.png)';$('setup').hidden=!setup;$('modalIcon').hidden=!setup;$('modalKicker').textContent=setup?'이한이의 홈런 리그':inning+'회 '+(defense?'말':'초')+'  ·  '+runs+' 대 '+away
 modal(title,body,cta,action,setup)
}
function start(){lastType=-1;
 try{ac=ac||new AudioContext();ac.resume()}catch{}
 started=true;level=chosen;inning=1;defense=false;turn=runs=away=outs=streak=halfRuns=0;bases=[];deck=[];review=[];stats={hits:0,hr:0,catches:0,k:0};runline=[[0,0],[0,0]];newBatter()
}
function board(){
 $('bags').innerHTML=[1,2,3].map(i=>'<i class="'+(bases.includes(i)?'on':'')+'"></i>').join('')

 $('app').classList.toggle('defense',defense);$('ourScore').textContent=runs;$('theirScore').textContent=away
 $('inning').textContent=inning+'회 '+(defense?'말':'초')+' / 2회';$('phase').textContent=defense?'이한이 수비':'이한이 공격'
 $('progress').textContent=['연습','실전','프로'][skill]+' · '+(turn+1)+'번 타자'
 $('outs').innerHTML='아웃 '+[1,2,3].map(i=>'<i class="dot '+(outs>=i?'on':'')+'"></i>').join(' ')
 $('count').textContent='볼 '+B+'   스트라이크 '+S
 $('bases').innerHTML=[1,2,3].map(i=>'<i class="base b'+i+(bases.includes(i)?' occupied':'')+'"></i>').join('')
 $('near').src=defense?'mitt.png':'bat.png';$('far').src=defense?'redbat.png':'rival.png'
}
function clean(){$('meter').className='';$('radar').textContent='';$('zone').replaceChildren();$('guide').replaceChildren();$('zone').classList.remove('now');cancelAnimationFrame(frame);clearTimeout(delayTimer);anim++;orb.style.display=shadow.style.display='none';next.classList.remove('clock');field.className='stadium';$('near').style.left='';$('toast').classList.remove('show');$('runners').replaceChildren();window.speechSynthesis?.cancel()}
function newBatter(){clean();B=S=0;state='quiz';$('app').classList.toggle('sport',only);$('practice').hidden=only;controls.hidden=true;board();if(only)beginAtBat();else quiz()}
function buttons(items){controls.hidden=false;controls.replaceChildren();for(let [title,hint,fn] of items){let b=document.createElement('button');b.innerHTML=art(title)+'<span>'+title.replace(/^[↙↓↘] /,'')+'</span>';b.setAttribute('aria-label',title+' '+hint);b.onclick=()=>{if(!paused&&b.isConnected)fn()};controls.append(b)}}
function info(title,feedback,cap){$('prompt').textContent=title;$('feedback').textContent=feedback;$('caption').textContent=cap}
function action(label,fn){next.disabled=!fn;next.textContent=label;after=fn}
next.onclick=()=>{if(!paused&&after&&!next.disabled){let f=after;after=null;f()}}
function beginAtBat(){
 clean();$('practice').hidden=true;state='ready';$('app').classList.add('sport');board()
 if(defense){
 info('공을 던져 봐!','타구가 날아오는 쪽을 빠르게 눌러 줘!','왼쪽 · 가운데 · 오른쪽')
 buttons([['직구','빠른 땅볼',()=>aim(0)],['커브','휘는 타구',()=>aim(1)],['체인지업','느린 뜬공',()=>aim(2)]])
 action('던질 공을 골라 줘');say('던질 공을 골라 줘!')
 }else{
 field.classList.add('batting');info('공이 노란 칸에 오면 쳐!', '높거나 낮은 공은 가만히 보내면 볼이야.','공을 끝까지 봐!')
 buttons([['가볍게','맞히기 쉬워',()=>swing(false)],['힘껏','홈런 도전',()=>swing(true)]])
 for(let b of controls.children)b.disabled=true
 action('▶  시작!',pitch);say('시작 버튼을 눌러. 공이 노란 칸에 오면 쳐 봐!')
 }}
function ball(x,y,size=1,ground=y+6){orb.style.display=shadow.style.display='block';orb.style.left=x+'%';orb.style.top=y+'%';orb.style.transform='translate(-50%,-50%) scale('+size+') rotate('+Math.round(y*8)+'deg)';shadow.style.left=x+'%';shadow.style.top=ground+'%'}
function clock(duration,draw,end){let token=++anim;stamp=performance.now();function tick(t){if(token!==anim)return;let dt=Math.max(0,t-stamp);draw(Math.min(dt/duration,1),dt);if(dt>=duration){end();return}frame=requestAnimationFrame(tick)}frame=requestAnimationFrame(tick)}
function flash(t){$('toast').textContent=t;$('toast').classList.remove('show');void field.offsetWidth;$('toast').classList.add('show')}
let flight
function pitch(){
 clean();state='pitch';field.classList.add('batting');for(let b of controls.children)b.disabled=false
 let kind=rnd(3);if(kind===prevPitch)kind=(kind+1+rnd(2))%3;prevPitch=kind
 let strike=Math.random()>.27,dy=strike?rnd(7)-3:(Math.random()<.5?-20:19),dx=strike?rnd(9)-4:(Math.random()<.5?-19:19)
 let time=cfg().speed*[.87,1,1.24][kind]*(.95+Math.random()*.1),wind=410+rnd(400)
 flight={time,wind,strike,kind,dy,dx};info('노란 칸을 잘 봐!','공이 밖으로 빠지면 누르지 마.','투수 준비 중')
 action('투구 중  ·  한 번만 휘두를 수 있어')
 $('far').animate([{transform:'rotate(0)'},{transform:'rotate(-18deg) translateY(-10%)'},{transform:'rotate(12deg)'},{transform:'none'}],{duration:wind+180})
 $('zone').innerHTML='<i class="ring"></i>'
 let ring=$('zone').firstElementChild
 let released=false
 clock(wind+time+cfg().window,(p,dt)=>{
 if(dt<wind)return
 if(!released){released=true;$('radar').textContent=['직구','커브','체인지업'][kind]+'\n'+Math.round(129*cfg().speed/time)+' km/h';tone(480,.15,130);$('caption').textContent='지금은 '+['직구','커브','체인지업'][kind]+'!'}
 $('zone').classList.toggle('now',strike&&Math.abs(dt-wind-time)<cfg().window);let u=(dt-wind)/time,t=Math.min(1,u),bend=kind===1?Math.sin(t*Math.PI)*20:0
 ring.style.transform='scale('+(1+1.6*(1-t))+')'
 ball(50+dx*t+bend,49+24*u*u+dy*t*t-5*Math.sin(t*Math.PI),.32+.95*t,60+32*t)
 },()=>countPitch(strike?'스트라이크':'볼'))
}
function swing(power){
 if(state!=='pitch')return
 let {wind,time,strike,kind}=flight,delta=performance.now()-stamp-wind-time,dist=Math.abs(delta),limit=cfg().window*(power?.69:1)
 field.classList.add('swing');tone(380,.12,75)
 if(!strike||dist>limit*1.6)return countPitch('헛스윙',!strike?'바깥 공은 기다려 봐':delta<0?'조금 더 늦게!':'조금 더 빨리!')
 if(dist>limit)return countPitch('파울',delta<0?'살짝 빨랐어':'살짝 늦었어')
 let grade=dist/limit,n=power?(grade<.4?4:grade<.7?3:2):(grade<.34?2:1)
 finishPlay(n,['','안타!','2루타!','3루타!','홈런!'][n],delta<0?-1:1)
}
function countPitch(type,hint=''){$('zone').replaceChildren();$('zone').classList.remove('now');
 cancelAnimationFrame(frame);anim++;state='result';orb.style.display=shadow.style.display='none'
 if(type==='볼')B++;else if(type!=='파울'||S<2)S++
 if(B===4)return finishPlay(-1,'볼넷!')
 if(S===3){stats.k++;return finishPlay(0,'삼진 아웃!')}
 board();flash(type);tone(type==='볼'?500:240,.18,135);controls.hidden=true
 info(type+' · '+B+'볼 '+S+'스트라이크',hint||'같은 타자가 한 번 더 도전해!',type==='파울'&&S===2?'파울은 삼진이 아니야':type)
 say(type+'. '+hint+' 다음 공!');action('다음 공  ▶',()=>{beginAtBat();pitch()})
}
let lane,air,receive,force
let lastType=-1,aimStart=0
function aim(type){
 if(state!=='ready')return
 state='aim';aimStart=performance.now()
 $('meter').className='live'
 info('초록색에서 눌러!','가운데를 노려 봐!','투구')
 say('초록색에서 던져!')
 function position(){return .5-.5*Math.cos((performance.now()-aimStart)*Math.PI/[1700,1170,820][skill])}
 function move(){if(state!=='aim')return;$('meter').firstElementChild.style.left='calc('+position()*100+'% - 3px)';frame=requestAnimationFrame(move)}
 move()
 buttons([['⚾ 던져!','',()=>{if(state!=='aim')return;cancelAnimationFrame(frame);$('meter').className='';state='ready';launch(type,Math.abs(position()-.5))}]])
}
function duel(type,error){
 let repeated=type===lastType;lastType=type
 let roll=Math.random(),strike=error<.17,wide=error>.36
 if(wide&&roll<.84){B++;if(B===4)finishPlay(-1,'볼넷!');else again('볼');return true}
 if(roll<(strike?(repeated?.32:.68):.15)){
 S++;if(S===3)finishPlay(0,'삼진 아웃!');else again(strike?'스트라이크!':'헛스윙!');return true
 }
 if(!strike&&!wide&&roll>.87){finishPlay(4,'상대 홈런!');return true}
 return false
}
function again(label){
 state='result';orb.style.display=shadow.style.display='none';board();flash(label)
 info(label,'다른 공도 던져 봐!','다음 공');say(label+' 다음 공!');action('다음 공 ▶',beginAtBat)
}
function launch(type,error){
 if(state!=='ready')return
 state='wind';controls.hidden=true;action('투구 중');tone(510,.19,150)
 info('타구 방향을 잘 봐!','공이 날아오는 쪽을 눌러 줘.','곰돌이 타석')
 $('radar').textContent=['직구','커브','체인지업'][type]+'\n'+([146,121,111][type]+rnd(6))+' km/h'
 clock([610,810,950][type],t=>ball(43+7*t+error*24*t+(type===1?13*Math.sin(t*Math.PI):0),80-30*t-Math.sin(Math.PI*t)*12,.9-t*.45),()=>{
 if(duel(type,error))return
 tone(800,.1,95);$('far').animate([{transform:'rotate(-15deg)'},{transform:'rotate(25deg)'},{transform:'none'}],{duration:340})
 lane=rnd(3);air=type===2?Math.random()<.7:Math.random()<.18;state='catch';let duration=cfg().catch*(type===0?.9:type===2?1.08:1)
 info(air?'뜬공을 잡아!':'땅볼을 막아!','공이 어디로 올까? 한 번만 골라 봐. ',air?'뜬공':'땅볼')
 buttons(['↙ 왼쪽','↓ 가운데','↘ 오른쪽'].map((title,i)=>[title,'잡기',()=>catchAt(i)]))
 say("공이 오는 쪽을 눌러!");markers();receive=duration;action('포구 시간');next.classList.add('clock')
 clock(duration,t=>{let x=50+(lane-1)*33*t+(type===1?Math.sin(t*Math.PI)*13:0),y=49+35*t
 ball(x,y-(air?39*Math.sin(t*Math.PI):Math.abs(Math.sin(t*8))*6),.43+.82*t,y+5);next.style.setProperty('--left',100*(1-t)+'%')},()=>finishPlay(2,'타구가 빠졌어! 2루타'))
 })
}
function catchAt(i){
 if(state!=='catch')return
 cancelAnimationFrame(frame);anim++;$('near').style.left=[5,36.5,68][i]+'%';next.classList.remove('clock')
 if(i!==lane)return finishPlay(2,'반대쪽이야! 2루타')
 tone(250,.09,75);stats.catches++;orb.style.display=shadow.style.display='none'
 if(air)return finishPlay(0,'뜬공 아웃!')
 state='throw';force=1;while(bases.includes(force))force++
 let items=[3,2,1];if(force===4)items=[3,4,1]
 info('어디로 던질까?',force>1&&outs<2?'앞 주자를 빨리 잡으면 병살 찬스!':'타자를 잡으려면 1루로 던져!',skill===0?baseName[force]+'로 던져!':'땅볼을 잡았어!')
 buttons(items.map(i=>[baseName[i],i===4?'⌂':i===3?'←':i===2?'↑':'→',()=>send(i)]))
 markers();tone(640,.13);action('송구 시간');next.classList.add('clock')
 clock(cfg().throw,t=>next.style.setProperty('--left',100*(1-t)+'%'),()=>finishPlay(1,'송구가 늦었어! 안타'))
}
function send(i){
 if(state!=='throw')return
 let fastThrow=performance.now()-stamp<cfg().throw*.58;cancelAnimationFrame(frame);state='sending';controls.hidden=true;next.classList.remove('clock')
 let from=[18,50,82][lane],x=[0,83,60,13,50][i],y=[0,64,44,63,92][i]
 clock(370,t=>ball(from+(x-from)*t,78+(y-78)*t-12*Math.sin(t*Math.PI),.85-.4*t),()=>{
 if(i===force&&force>1&&outs<2&&fastThrow){bases=bases.filter(v=>v!==force-1).map(v=>v<force-1?v+1:v);outs++;finishPlay(0,'더블 플레이! 2아웃 추가')}
 else if(i===force){let advanced=bases.map(x=>x<force?x+1:x).filter(x=>x!==force);if(force>1)advanced.push(1);bases=advanced;finishPlay(0,baseName[i]+'에서 아웃!')}
 else if(i===1) {if(outs<2)advanceRunners(1,false);finishPlay(0,'1루 아웃!')}
 else finishPlay(1,'세이프! '+baseName[force]+'로 던져 봐')
 })
}
function advanceRunners(n,add=true){
 let list=add?[0,...bases]:bases.slice(),out=[],points=0,first=1
 while(bases.includes(first))first++
 for(let x of list){
 let dest=n===-1?(x<first?x+1:x):x+n
 if(dest>=4)points++;else out.push(dest)
 if(dest!==x){let dot=document.createElement('span');$('runners').append(dot)
 let path=[];for(let j=x;j<=Math.min(4,dest);j++)path.push({left:[48,81,58,11,48][j]+'%',top:[89,62,42,61,89][j]+'%'})
 dot.animate(path,{duration:500+150*path.length,easing:'ease-in-out'}).onfinish=()=>dot.remove()}
 }
 bases=out;halfRuns+=points;runline[defense?1:0][inning-1]+=points;if(defense)away+=points;else runs+=points;return points
}
function gameOver(){return inning===2&&((defense&&(away>runs||outs===3||halfRuns>=5))||(!defense&&(outs===3||halfRuns>=5)&&away>runs))}
function finishPlay(n,label,dir=1){$('zone').classList.remove('now');$('guide').replaceChildren();
 cancelAnimationFrame(frame);anim++;state='result';locked=true;turn++;next.classList.remove('clock');controls.hidden=true;orb.style.display=shadow.style.display='none'
 let points=0;if(n===0)outs++;else{points=advanceRunners(n);if(!defense&&n>0){stats.hits++;if(n===4)stats.hr++}}
 if(points)label+=' +'+points+'점'
 if(!defense&&n>0){
 field.classList.remove('batting')
 $('radar').textContent=(n===4?'홈런  ':'타구  ')+([0,54,82,101,119][n]+rnd(12))+' m'
 field.querySelector('svg').animate([{transform:'scale(1.38)',transformOrigin:'50% 75%'},{transform:'scale(1)'}],{duration:740})
 tone(980,.115,95);let h=n===4?78:45;clock(810,t=>ball(50+dir*t*36,73-h*t-18*Math.sin(t*Math.PI),1.1-.85*t,89-55*t),()=>{orb.style.display=shadow.style.display='none'})}
 if(points)cheer();else tone(n?515:210,.17,n?820:100)
 if(!only&&streak>=3&&level<2){level++;streak=0}
 board();$('progress').textContent=turn+'번 타자';flash(label);let change=outs>=3||halfRuns>=5
 info(label,change?(outs===3?'3아웃!':'이번 공격에서 5점 이상 득점!'):('이한이 '+runs+' 대 '+away+' 곰돌이'),outs+'아웃 · '+halfRuns+'득점');say(label)
 action(gameOver()?'경기 결과 🏆':change?'공수교대 ↔':'다음 타자 →',()=>{if(gameOver())return endGame();if(!change)return newBatter()
 if(defense)inning++;defense=!defense;halfRuns=outs=turn=0;bases=[];board();popup(defense?'이번에는 수비야!':'이제 공격이야!',defense?'↙　↓　↘<br>공이 오는 쪽을 눌러!':'⚾<br>노란 칸에 오면 쳐 봐!',defense?'수비 시작  ▶':'공격 시작  ▶',newBatter);$('modalIcon').hidden=false})
}
function endGame(){
 clean();state='menu';let title=runs===away?'무승부!':runs>away?'이한이 팀 승리!':'곰돌이 팀 승리!'
 popup(title,'<span class="summary">이한이 '+runs+'  대  '+away+' 곰돌이</span>안타 '+stats.hits+'개 · 홈런 '+stats.hr+'개 · 포구 '+stats.catches+'개'+(review.length?'<br>다시 볼 단어 · '+review.slice(0,3).join(' '):''),'한 경기 더!  ▶',start,false);$('modalIcon').hidden=false
}
$('help').onclick=()=>{
 paused=true;let restart=['aim','pitch','wind','catch','throw','sending'].includes(state)
 if(restart)clean()
 popup('잠깐 쉬자!','⚾　'+runs+' 대 '+away+'　🧤','▶  계속하기',()=>{paused=false;if(restart||state==='quiz'&&ready)beginAtBat()})
}
$('sound').onclick=()=>{sound=!sound;$('sound').textContent=sound?'🔊':'🔇';$('sound').setAttribute('aria-label',sound?'소리 끄기':'소리 켜기');if(!sound)window.speechSynthesis?.cancel();else if(state==='quiz')speakPrompt();else tone(500)}
$('replay').onclick=()=>{speakPrompt();$('feedback').textContent='단어 힌트 · '+current.name}
const pen=$('practice').onclick;$('practice').onclick=()=>{if(!only&&state==='quiz'&&!ready)pen()}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!paused&&['aim','pitch','wind','catch','throw','sending'].includes(state))$('help').click()})
const home=$('overlay'),guide=$('guide')
const defaultSet={l:0,d:1,mode:'mix'}
function savePrefs(){try{localStorage.setItem('ihanPrefs',JSON.stringify({l:chosen,d:skill,mode:only?'game':'mix'}))}catch{}}
function prefs(){let p=defaultSet;try{p=JSON.parse(localStorage.getItem('ihanPrefs'))||defaultSet}catch{}
 chosen=+p.l;skill=+p.d;only=p.mode==='game';$('learn').hidden=only
 for(let [key,v] of Object.entries(p))document.querySelectorAll('[data-'+key+']').forEach(b=>b.classList.toggle('sel',b.dataset[key]===String(v)))}
function goHome(){clean();paused=false;started=false;state='menu';home.classList.remove('hidden');home.classList.add('home');$('homeAgain').hidden=true;guide.replaceChildren();prefs()}
$('playNow').onclick=()=>{home.classList.remove('home');home.classList.add('hidden');start()}
$('settings').onclick=()=>{home.classList.remove('home');popup('보호자 설정','야구 속도와 한글 단계를 고르세요.','저장하고 돌아가기',()=>{savePrefs();goHome()},true);$('modalKicker').textContent='이한이의 한글 야구장';$('homeAgain').hidden=true}
$('homeAgain').onclick=goHome
function art(title){if(title.includes('던져'))return '';
 let bat='<g transform="rotate(40 40 40)"><path d="M40 69V12" stroke="#893e16" stroke-width="12" stroke-linecap="round"/><path d="M40 65V10" stroke="#ffbc59" stroke-width="8" stroke-linecap="round"/><path d="M40 39V10" stroke="#ffdf94" stroke-width="15" stroke-linecap="round"/><path d="M34 69H46" stroke="#703614" stroke-width="5" stroke-linecap="round"/></g>'
 let ball='<circle cx="52" cy="43" r="17" fill="#fff" stroke="#bccbe0" stroke-width="2"/><path d="M42 30q10 13 0 26m20-26q-10 13 0 26" stroke="#e95045" stroke-width="2.5" stroke-dasharray="3 2" fill="none"/>'
 let i=['직구','커브','체인지업'].indexOf(title),d=['↙ 왼쪽','↓ 가운데','↘ 오른쪽'].indexOf(title)
 let shape=i>=0?'<path d="'+['M7 9L54 45','M8 12Q82 0 52 44','M6 42H50'][i]+'" fill="none" stroke="white" stroke-width="6" stroke-linecap="round" stroke-dasharray="'+(i===2?'4 10':'none')+'"/>'+ball:d>=0?'<path transform="rotate('+[45,0,-45][d]+' 40 40)" d="M31 8H49V42H68L40 72 12 42H31Z" fill="'+(d===1?'#734319':'white')+'"/>':title==='가볍게'?bat+ball:title==='힘껏'?'<path d="M8 37L23 33 14 12 38 22 48 3 53 23 77 16 63 39 76 56 49 52 40 76 30 53 5 61 16 44Z" fill="#ff642f"/>'+bat:'<path d="M40 5L76 40 40 75 4 40Z" fill="white" stroke="#bdd0e2" stroke-width="3"/><text x="40" y="52" text-anchor="middle" fill="#163664" font-size="34" font-weight="900">'+(title==='홈'?'⌂':title[0])+'</text>'
 return '<svg aria-hidden="true" viewBox="0 0 80 80">'+shape+'</svg>'
}
function markers(){
 guide.innerHTML=state==='catch'?[18,50,82].map((a,i)=>'<span class="laneGuide" style="left:'+a+'%">'+['↙','↓','↘'][i]+'</span>').join(''):state==='throw'?[1,2,3,4].filter(i=>i!== (force===4?2:4)).map(i=>'<span class="baseGuide '+(skill===0&&i===force?'best':'')+'" style="left:'+ [0,83,61,12,50][i]+'%;top:'+ [0,63,44,62,87][i]+'%">'+baseName[i]+'</span>').join(''):''
}
prefs()

quiz()
