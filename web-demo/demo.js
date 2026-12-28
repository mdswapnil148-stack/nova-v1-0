const $ = s => document.querySelector(s);
const names = { ready:'System ready', speaking:'Speaking', thinking:'Processing' };
function coreState(mode = 'ready') {
  document.body.dataset.core = mode;
  $('#coreState').textContent = names[mode];
  $('#hudVoice').textContent = mode === 'speaking' ? 'ACTIVE' : 'READY';
}
const canvas = $('#coreCanvas'), ctx = canvas.getContext('2d');
for (let i=0;i<15;i++) {
  const bar=document.createElement('i');
  bar.style.setProperty('--h',(5+(Math.sin(i*1.8)+1)*10)+'px');
  bar.style.setProperty('--d',(-i*.08)+'s'); $('#hudWave').append(bar);
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let last=0;
function draw(ms) {
  if (!reduced && ms-last<33) { requestAnimationFrame(draw); return; }
  last=ms;
  const size=canvas.clientWidth, dpr=Math.min(devicePixelRatio||1,2);
  if (size && canvas.width!==Math.round(size*dpr)) canvas.width=canvas.height=Math.round(size*dpr);
  ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,size,size);
  const c=size/2,r=size/2,t=reduced?0:ms/1000;
  const arc=(radius,a,b,color,width)=>{ctx.beginPath();ctx.arc(c,c,r*radius,a,b);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();};
  arc(.98,0,Math.PI*2,'#2d799055',1); arc(.91,0,Math.PI*2,'#59dfff44',1);
  for(let i=0;i<120;i++){
    const a=i*Math.PI*2/120+t*.025, major=i%5===0;
    ctx.beginPath();ctx.moveTo(c+Math.cos(a)*r*(major?.87:.90),c+Math.sin(a)*r*(major?.87:.90));
    ctx.lineTo(c+Math.cos(a)*r*.95,c+Math.sin(a)*r*.95);
    ctx.strokeStyle=major?'#70eaffbb':'#2c94b877';ctx.lineWidth=major?1.6:1;ctx.stroke();
  }
  for(let i=0;i<6;i++){const a=i*Math.PI/3+t*.16;arc(.80,a,a+.64,'#35d1ffbb',3);arc(.76,a+.12,a+.50,'#287afaaa',1);}
  for(let i=0;i<3;i++){const a=i*Math.PI*2/3-t*.23;arc(.69,a,a+1.5,'#7df1ffcc',2);arc(.64,a+.3,a+1.2,'#45aaff77',1);}
  for(let i=0;i<48;i++){
    const a=i*Math.PI*2/48, outer=r*(.565+.012*(Math.sin(i*1.7+t*3)+1));
    ctx.beginPath();ctx.moveTo(c+Math.cos(a)*r*.54,c+Math.sin(a)*r*.54);
    ctx.lineTo(c+Math.cos(a)*outer,c+Math.sin(a)*outer);ctx.strokeStyle='#73edffcc';ctx.lineWidth=1.3;ctx.stroke();
  }
  arc(.49,0,Math.PI*2,'#8cefff99',1);
  if(!reduced) requestAnimationFrame(draw);
}
requestAnimationFrame(draw);
let voice=false;
function bubble(role,text) {
  const box=document.createElement('div');box.className='bubble '+(role==='YOU'?'user':'');
  const label=document.createElement('small');label.textContent=role;box.append(label,document.createTextNode(text));
  $('#messages').append(box);$('#messages').scrollTop=$('#messages').scrollHeight;
}
function speak(text) {
  if(!('speechSynthesis' in window)) {bubble('NOVA','Speech synthesis is unavailable in this browser.');return;}
  speechSynthesis.cancel();
  const u=new SpeechSynthesisUtterance(text);u.lang='en-GB';u.rate=.92;
  const v=speechSynthesis.getVoices().find(x=>x.lang==='en-GB');if(v)u.voice=v;
  u.onstart=()=>coreState('speaking');u.onend=u.onerror=()=>coreState();speechSynthesis.speak(u);
}
$('#demoForm').addEventListener('submit',e=>{
  e.preventDefault();const input=e.target.elements.message, text=input.value.trim();if(!text)return;
  bubble('YOU',text);input.value='';
  const q=text.toLowerCase();
  const answer=/time/.test(q)?'The time is '+new Date().toLocaleTimeString()+'.':/date|today/.test(q)?'Today is '+new Date().toLocaleDateString()+'.':/hi|hello|hey/.test(q)?'Hello. NOVA is ready.':/help/.test(q)?'Try asking for the time or date. This is a preset web preview.':'This is the NOVA web preview. Open the desktop project for local commands and optional AI.';
  bubble('NOVA',answer);if(voice)speak(answer);
});
$('#testVoice').onclick=()=>speak('Good evening. NOVA is online and ready to assist.');
$('#toggleVoice').onclick=()=>{voice=!voice;$('#toggleVoice').textContent='Voice: '+(voice?'on':'off');if(!voice&&'speechSynthesis'in window){speechSynthesis.cancel();coreState();}};
function clock(){$('#clock').textContent=new Date().toLocaleTimeString();}
clock();setInterval(clock,1000);coreState();
