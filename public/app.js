const $ = s => document.querySelector(s);
const view = $('#view');
let state = { messages: [], notes: [], reminders: [], folder: '', model: '' };
let current = 'chat', voiceOn = true, pending = false, lastAudio, alerted = new Set();
function coreState(mode = 'ready') {
  document.body.dataset.core = mode;
  $('#coreState').textContent = ({ready:'System ready', speaking:'Speaking', listening:'Listening', thinking:'Processing'})[mode] || 'System ready';
  $('#hudVoice').textContent = ({ready:'READY', speaking:'ACTIVE', listening:'INPUT', thinking:'BUSY'})[mode] || 'READY';
}
function initializeCore() {
  const canvas = $('#coreCanvas'), ctx = canvas.getContext('2d');
  const wave = $('#hudWave');
  for (let i = 0; i < 15; i++) {
    const bar = document.createElement('i');
    bar.style.setProperty('--h', (5 + (Math.sin(i * 1.8) + 1) * 10) + 'px');
    bar.style.setProperty('--d', (-i * .08) + 's'); wave.append(bar);
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let last = 0;
  function draw(ms) {
    if (ms - last < 33 && !reduced) { requestAnimationFrame(draw); return; }
    last = ms;
    const size = canvas.clientWidth;
    if (!size) { if (!reduced) requestAnimationFrame(draw); return; }
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(size*dpr)) { canvas.width = canvas.height = Math.round(size*dpr); }
    ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,size,size);
    const c=size/2, r=size/2, t=reduced?0:ms/1000;
    const active = document.body.dataset.core !== 'ready';
    const arc = (radius, start, end, color, width) => {
      ctx.beginPath(); ctx.arc(c,c,r*radius,start,end); ctx.strokeStyle=color; ctx.lineWidth=width; ctx.stroke();
    };
    arc(.98,0,Math.PI*2,'#2d799055',1);
    arc(.91,0,Math.PI*2,'#59dfff44',1);
    for (let i=0;i<120;i++) {
      const a=i*Math.PI*2/120+t*.025, major=i%5===0;
      const inner=r*(major?.87:.90), outer=r*.95;
      ctx.beginPath(); ctx.moveTo(c+Math.cos(a)*inner,c+Math.sin(a)*inner);
      ctx.lineTo(c+Math.cos(a)*outer,c+Math.sin(a)*outer);
      ctx.strokeStyle=major?'#70eaffbb':'#2c94b877'; ctx.lineWidth=major?1.6:1; ctx.stroke();
    }
    for (let i=0;i<6;i++) {
      const a=i*Math.PI/3+t*.16;
      arc(.80,a,a+.64,'#35d1ffbb',3);
      arc(.76,a+.12,a+.50,'#287afaaa',1);
    }
    for (let i=0;i<3;i++) {
      const a=i*Math.PI*2/3-t*.23;
      arc(.69,a,a+1.5,'#7df1ffcc',2);
      arc(.64,a+.3,a+1.2,'#45aaff77',1);
    }
    for (let i=0;i<48;i++) {
      const a=i*Math.PI*2/48, wave=Math.sin(i*1.7+t*3);
      const inner=r*.54, outer=r*(.565+(active?.035:.012)*(wave+1));
      ctx.beginPath(); ctx.moveTo(c+Math.cos(a)*inner,c+Math.sin(a)*inner);
      ctx.lineTo(c+Math.cos(a)*outer,c+Math.sin(a)*outer);
      ctx.strokeStyle='#73edffcc'; ctx.lineWidth=1.3; ctx.stroke();
    }
    arc(.49,0,Math.PI*2,'#8cefff99',1);
    if (!reduced) requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
}
initializeCore(); coreState();
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function api(path, data) {
  const r = await fetch('/api/' + path, data === undefined ? {} : { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data) });
  const json = await r.json();
  if (!r.ok) throw Error(json.error || 'Request failed');
  return json;
}
function notice(text) {
  const n = $('#notice'); n.textContent = text; n.style.display = 'block';
  clearTimeout(notice.timer); notice.timer = setTimeout(() => n.style.display = 'none', 4500);
}
async function refresh() {
  state = await api('state');
  $('#mode').textContent = state.model ? '· Local model: ' + state.model : '· Offline commands';
}
async function speak(text) {
  try {
    coreState('thinking');
    const r = await fetch('/api/speak', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({text:text.slice(0,1500)}) });
    if (!r.ok) throw Error('Piper unavailable');
    const blob = await r.blob();
    if (lastAudio) { lastAudio.audio.pause(); URL.revokeObjectURL(lastAudio.url); }
    const url = URL.createObjectURL(blob), audio = new Audio(url);
    lastAudio = {url,audio};
    audio.onplay = () => coreState('speaking');
    audio.onended = () => { URL.revokeObjectURL(url); if (lastAudio?.audio === audio) lastAudio = null; coreState(); };
    audio.onerror = () => coreState();
    await audio.play();
  } catch { coreState(); notice('Voice playback unavailable. Check the local Piper runtime.'); }
}
function go(name) {
  current = name;
  document.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('selected', b.dataset.view === name));
  $('#crumb').textContent = name.toUpperCase();
  render();
}
function render() {
  if (current === 'chat') {
    view.innerHTML = '<div class="eyebrow">CONVERSATION</div><h2>Talk to NOVA</h2><p class="hint">Local commands work offline. Enable a local model in Settings for open-ended chat.</p>' +
      '<div class="messages" aria-live="polite">' + (state.messages.length ? state.messages.map(m => '<div class="bubble '+esc(m.role)+'"><small>'+ (m.role === 'user' ? 'YOU' : 'NOVA') +'</small>'+esc(m.text)+'</div>').join('') : '<div class="bubble"><small>NOVA</small>Hello. How can I help you today?</div>') + '</div>' +
      '<form id="chatForm" class="stack"><label>Message<input name="message" maxlength="3000" placeholder="Ask NOVA…" required autocomplete="off"></label><div class="row"><button class="primary" type="submit">Send</button><button type="button" id="mic">🎙 Speak</button><button type="button" id="voice">Voice: '+(voiceOn?'on':'off')+'</button><button type="button" id="testVoice">Test voice</button></div></form>';
    const messages = $('.messages'); messages.scrollTop = messages.scrollHeight;
  } else if (current === 'actions') {
    view.innerHTML = '<div class="eyebrow">DESKTOP</div><h2>Quick actions</h2><p class="hint">Open a Windows application.</p><div class="row">'+
      [['notepad','Notepad'],['calculator','Calculator'],['explorer','File Explorer']].map(([id,name])=>'<button data-action="'+id+'">'+name+'</button>').join('')+'</div>';
  } else if (current === 'files') {
    view.innerHTML = '<div class="eyebrow">LOCAL FILES</div><h2>File manager</h2><p class="hint">Searching '+esc(state.folder)+' · change the folder in Settings. Search covers up to four levels.</p><form id="filesForm" class="stack"><label>File name<input name="query" required maxlength="100"></label><button class="primary">Find files</button></form><div id="results" class="stack"></div>';
  } else if (current === 'memory') {
    view.innerHTML = '<div class="eyebrow">SAVED CONTEXT</div><h2>Memory</h2><p class="hint">Notes are stored locally and included in local model prompts.</p><form id="noteForm" class="stack"><label>Note<textarea name="text" maxlength="1000" required></textarea></label><button class="primary">Save note</button></form><div class="stack">'+state.notes.map(n=>'<div class="item">'+esc(n.text)+'</div>').join('')+'</div>';
  } else if (current === 'reminders') {
    view.innerHTML = '<div class="eyebrow">SCHEDULE</div><h2>Reminders</h2><p class="hint">Due reminders appear while NOVA is open.</p><form id="reminderForm" class="stack"><label>Reminder<input name="text" required maxlength="200"></label><label>Due<input type="datetime-local" name="due" required></label><button class="primary">Add reminder</button></form><div class="stack">'+state.reminders.map(n=>'<div class="item"><div class="row"><strong>'+esc(n.text)+'</strong>'+(n.done?'Done':'<button data-done="'+n.id+'">Complete</button>')+'</div><div class="hint">'+esc(new Date(n.due).toLocaleString())+'</div></div>').join('')+'</div>';
  } else if (current === 'search') {
    view.innerHTML = '<div class="eyebrow">ONLINE</div><h2>Web search</h2><p class="hint">Opens a search in your browser.</p><form id="searchForm" class="stack"><label>Search terms<input name="query" required></label><button class="primary">Search web ↗</button></form>';
  } else {
    view.innerHTML = '<div class="eyebrow">PREFERENCES</div><h2>Settings</h2><form id="settingsForm" class="stack"><label>File search folder<input name="folder" value="'+esc(state.folder)+'" required></label><label>Local Ollama model<select name="model"><option value="">Offline commands</option></select></label><button class="primary">Save settings</button></form><p class="hint">Ollama is optional and must be installed and running separately. Voice uses the bundled Piper model.</p>';
    api('models').then(models => {
      const select = $('[name=model]'); if (!select) return;
      models.forEach(m => { const opt = document.createElement('option'); opt.value=m; opt.textContent=m; select.append(opt); });
      select.value = state.model || '';
    }).catch(()=>{});
  }
}
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  try {
    if (b.dataset.view) go(b.dataset.view);
    else if (b.id === 'testVoice') { await speak('Good evening. NOVA is online and ready to assist.'); }
    else if (b.id === 'voice') { voiceOn = !voiceOn; render(); if (!voiceOn && lastAudio) { lastAudio.audio.pause(); coreState(); } }
    else if (b.id === 'mic') {
      const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!Speech) return notice('Speech input is unavailable in this browser.');
      const rec = new Speech(); rec.lang = 'en-GB'; rec.interimResults = false;
      rec.onresult = ev => { const input = $('[name=message]'); if (input) input.value = ev.results[0][0].transcript; };
      rec.onerror = () => { coreState(); notice('Voice input failed. Check microphone permission and browser support.'); };
      rec.onend = () => coreState();
      rec.onstart = () => { coreState('listening'); notice('Listening…'); }; rec.start();
    } else if (b.dataset.action) { await api('action',{action:b.dataset.action}); notice('Opening application'); }
    else if (b.dataset.done) { await api('reminders/done',{id:b.dataset.done}); await refresh(); render(); }
    else if (b.dataset.file) { await api('open-file',{path:b.dataset.file}); notice('Opening file'); }
  } catch (err) { notice(err.message); }
});
document.addEventListener('submit', async e => {
  const form = e.target; e.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  try {
    if (form.id === 'chatForm') {
      if (pending) return; pending = true; coreState('thinking');
      const button = form.querySelector('button[type=submit]'); button.disabled = true;
      try {
        const result = await api('chat',data); await refresh(); render();
        if (voiceOn) await speak(result.answer);
      } finally { pending = false; if (!lastAudio || lastAudio.audio.paused) coreState(); if (button.isConnected) button.disabled = false; }
    } else if (form.id === 'noteForm') { await api('notes',data); await refresh(); render(); notice('Memory saved'); }
    else if (form.id === 'reminderForm') { await api('reminders',data); await refresh(); render(); notice('Reminder saved'); }
    else if (form.id === 'settingsForm') { await api('settings',data); await refresh(); render(); notice('Settings saved'); }
    else if (form.id === 'searchForm') window.open('https://www.google.com/search?q='+encodeURIComponent(data.query),'_blank','noopener');
    else if (form.id === 'filesForm') {
      const files = await api('files',data);
      $('#results').innerHTML = files.length ? files.map(f=>'<div class="item"><strong>'+esc(f.name)+'</strong><div class="hint">'+esc(f.path)+'</div><button data-file="'+esc(f.path)+'">Open</button></div>').join('') : '<p class="hint">No matching files found.</p>';
    }
  } catch (err) { notice(err.message); }
});
async function tick() {
  $('#clock').textContent = new Date().toLocaleTimeString();
  try {
    const m = await api('monitor');
    $('#cpu').textContent = m.cpu+'%'; $('#cpuBar').style.width=m.cpu+'%';
    $('#ram').textContent=m.memory+'% / '+m.memoryTotal+' GB'; $('#ramBar').style.width=m.memory+'%';
    $('#disk').textContent=m.diskFree == null ? 'Unavailable' : m.diskFree+' GB';
    const fresh = await api('state'); state.reminders = fresh.reminders;
    state.reminders.filter(r=>!r.done && Date.parse(r.due)<=Date.now() && !alerted.has(r.id)).forEach(r=>{ alerted.add(r.id); notice('Reminder: '+r.text); });
  } catch { /* Server may be restarting. */ }
}
try { await refresh(); render(); await tick(); setInterval(tick,5000); } catch (err) { notice(err.message); }
