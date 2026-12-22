import {logo} from './logos.js';
import {networks,pathFor} from './networks.js';
import workerCode from './search.txt';
const workerURL=URL.createObjectURL(new Blob([workerCode],{type:'text/javascript'}));
import dictionary from '../english.txt';
const $ = id => document.getElementById(id);
const controls = [$('gpu'),$('wallet'),$('suffix'),$('mode'),$('threads')];
controls.push($('minimum'),$('prefix'),$('single'),$('dictionary'));
const evm=Object.keys(networks).filter(name=>networks[name].format==='evm');
const groups=Object.keys(networks).filter(name=>!evm.includes(name)||name==='Ethereum');
const display=name=>name==='Ethereum'?'EVM':name;
const groupOf=kind=>networks[kind]?kind:'TON';
const checks=[];
for(const name of groups){
  const label=document.createElement('label');
  const box=document.createElement('input');
  box.type='checkbox';
  box.value=name;
  box.checked=name==='TON';
  box.onchange=configure;
  checks.push(box);
  label.append(logo(name),display(name),box);
  $('chain').append(label);
}
controls.push(...checks,$('source'),$('file'));
for(const name of evm){
  const item=document.createElement('span');
  item.append(logo(name),name);
  $('members').append(item);
}
const base58='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const base32='qpzry9x8gf2tvdw0s3jn54khce6mua7l';
const alphabets={ton:'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-',evm:'0123456789abcdefABCDEF',sol:base58,base58,taproot:base32,cash:base32};
function optionsFor(c,format){
  return [...alphabets[format]].filter(x=>$('mode').value==='any'?x.toLowerCase()===c.toLowerCase():x===c);
}
const words=dictionary.trim().split(/\s+/);
let kinds=[], engine='', statusKey='', errorKey='';
let language='en';
let gpuStatus='';
const copy={
  all:['All','Усі'],
  choose:['Choose at least one network.','Виберіть хоча б одну мережу.'],
  file:['Choose a TXT file.','Виберіть файл TXT.'],
  badFile:['Use a UTF-8 TXT file with 1–9 character endings (A–Z, 0–9, _ or -), up to 10,000 entries.','Потрібен TXT у UTF-8, до 10 000 закінчень по 1–9 символів (A–Z, 0–9, _ або -).'],
  empty:['No compatible endings. Try 777 or change the filters.','Немає сумісних закінчень. Спробуйте 777 або змініть фільтри.'],
  skipped:['No compatible targets for ','Немає сумісних цілей для '],
  partial:['Only compatible endings are checked in each network.','Для кожної мережі перевіряються тільки сумісні закінчення.'],
  base32:['Lowercase only · qpzry9x8gf2tvdw0s3jn54khce6mua7l','Лише малі · qpzry9x8gf2tvdw0s3jn54khce6mua7l'],
  Ethereum:['1–9 hex characters (0–9, a–f, A–F). Case follows EIP-55.','1–9 символів (0–9, a–f, A–F). Регістр за EIP-55.'],
  Solana:['1–9 Base58 characters. Excludes 0, O, I and lowercase L.','1–9 символів Base58. Виключено 0, O, I та малу L.'],
  warming:['Checking WebGPU… CPU search is running.','Перевірка WebGPU… Пошук на CPU триває.'],
  active:['WebGPU active · matches verified on CPU','WebGPU працює · збіги перевіряє CPU'],
  fallback:['WebGPU unavailable or failed the check. CPU search continues.','WebGPU недоступний або не пройшов перевірку. Пошук на CPU триває.'],
  running:['Searching','Пошук триває'],
  stopped:['Stopped','Зупинено'],
  capped:['500 matches reached','Знайдено 500 гаманців'],
  complete:['All targets found','Усі цілі знайдено'],
  error:['Error','Помилка'],
  failed:['Check HTTPS and Web Crypto support.','Перевірте підтримку Web Crypto та доступ через HTTPS.'],
  invalid:['Use 1–9 valid characters per ending.','Введіть по 1–9 допустимих символів для кожного закінчення.'],
  limit:['Enter up to 10 endings.','Введіть щонайбільше 10 закінчень.'],
  stop:['■　Stop search','■　Зупинити'],
  open:['Open explorer','Відкрити в оглядачі'],
  copy:['Copy seed','Копіювати seed'],
  copied:['✓ Copied','✓ Скопійовано'],
  denied:['Copy failed','Помилка копіювання'],
  show:['Show seed phrase','Показати seed-фразу'],
  hide:['Hide seed phrase','Сховати seed-фразу'],
  threads:['CPU threads','Потоки процесора']
};
const tr=key=>copy[key][language==='uk'?1:0];
$('state').textContent='Ready';
const labels=document.querySelectorAll('[data-uk]');
for(const el of labels) el.dataset.en=el.textContent;
function showStatus(){
  $('gpuStatus').textContent=gpuStatus?tr(gpuStatus):'';
  $('state').textContent=statusKey?tr(statusKey):$('state').dataset[language];
  $('error').textContent=errorKey?tr(errorKey):'';
  $('toggle').textContent=statusKey==='running'?tr('stop'):$('toggle').dataset[language];
  $('engine').textContent=engine?engine+' · '+tr('threads')+' · '+$('threads').value:$('engine').dataset[language];
}
let probability=0;
function updateProbability(){
  const mode=$('mode').value;
  probability=0;
  for(const kind of kinds){
    const chain=groupOf(kind);
    const format=networks[chain].format;
    const pending=new Set(targets[kind].filter(x=>!done[kind].has(x)));
    let chance=0;
    for(const ending of pending){
      // A shorter suffix can already cover every match of this word.
      let covered=false;
      for(let i=1;i<ending.length;i++){
        if(pending.has(ending.slice(i))){covered=true;break}
      }
      if(covered) continue;
      const letters=mode==='any'?(ending.match(/[a-z]/gi)||[]).length:0;
      if(chain==='TON') chance+=2**letters/64**ending.length;
      else if(format==='evm') chance+=1/16**ending.length/(mode==='any'?1:2**ending.replace(/[0-9]/g,'').length);
      else chance+=[...ending].reduce((n,c)=>n*optionsFor(c,format).length/alphabets[format].length,1);
    }
    // Accumulate the union directly to retain precision at nine characters.
    probability+=(1-probability)*chance;
  }
}
function estimate(){
  const rates=historyRates.slice(-10);
  const speed=rates.reduce((sum,n)=>sum+n,0)/rates.length;
  if(!workers.length || !probability || !speed){
    $('eta').textContent='—';
    return;
  }
  const seconds=1/(probability*speed);
  const units=[[31557600,'year'],[86400,'day'],[3600,'hour'],[60,'minute'],[1,'second']];
  const [scale,unit]=units.find(([size])=>seconds>=size)||units.at(-1);
  const format=new Intl.NumberFormat(language,{style:'unit',unit,unitDisplay:'short',maximumFractionDigits:1});
  $('eta').textContent=seconds<1?'< '+format.format(1):'≈ '+format.format(seconds/scale);
}
function translate(){
  language=$('language').value;
  document.documentElement.lang=language;
  for(const el of labels) el.textContent=el.dataset[language];
  for(const opt of $('minimum').options){
    const n=opt.value;
    opt.textContent=language==='uk'?('Від '+n+' літер'):
      (n+'+ letters');
  }
  for(const card of $('list').children) translateCard(card);
  renderTabs();
  showStatus();
  $('count').textContent=fmt(results.length);
  $('total').textContent=fmt(attempts||0);
  $('rate').textContent=fmt(workers.length?historyRates.at(-1)||0:0);
  estimate();
  progress();
}
let useDictionary=false, trackTargets=false, targets={}, done={}, counts={};
let custom=[], fileError='', excluded=[], partial=false, activeTab='all';
for(let n=1;n<=9;n++) $('minimum').add(new Option('',n));
$('minimum').value='3';
$('source').onchange=()=>{
  $('upload').hidden=$('source').value!=='custom';
  $('minimum').value=$('upload').hidden?'3':'1';
  configure();
};
$('file').onchange=async()=>{
  const file=$('file').files[0];
  custom=[];
  fileError='';
  configure();
  if(!file) return;
  try {
    if(file.size>1024*1024) throw Error();
    const entries=(await file.text()).split(/[\s,;]+/).filter(Boolean);
    if(file!==$('file').files[0]) return;
    if(!entries.length || entries.length>10000 || entries.some(x=>!/^[a-zA-Z0-9_-]{1,9}$/.test(x))) throw Error();
    custom=[...new Set(entries)];
  } catch {fileError='badFile'}
  if(!workers.length) configure();
};
function progress(){
  $('progress').replaceChildren();
  $('chainHint').textContent=excluded.length?tr('skipped')+excluded.map(display).join(', '):partial?tr('partial'):'';
  for(const kind of kinds){
    const row=document.createElement('div');
    row.className='tally';
    const name=document.createElement('span');
    name.append(logo(groupOf(kind)),display(kind));
    const value=document.createElement('b');
    value.textContent=fmt(counts[kind]);
    row.append(name,value);
    if(trackTargets){
      const size=targets[kind].length;
      const count=done[kind].size;
      value.textContent=fmt(count)+' / '+fmt(size)+' · '+(count/size).toLocaleString(language,{style:'percent',maximumFractionDigits:2});
      const bar=document.createElement('progress');
      bar.max=size;
      bar.value=count;
      row.append(bar);
    }
    $('progress').append(row);
  }
}
function configure(){
  $('runCount').textContent='0';
  const selected=checks.filter(box=>box.checked).map(box=>box.value);
  const wallet=$('wallet').value;
  $('walletOptions').hidden=!selected.includes('TON');
  $('tabs').hidden=$('suffix').value.trim()!=='taras';
  $('filters').hidden=!useDictionary;
  $('manual').hidden=useDictionary;
  $('single').setAttribute('aria-pressed',String(!useDictionary));
  $('dictionary').setAttribute('aria-pressed',String(useDictionary));
  $('preview').textContent=selected.length===1?(networks[selected[0]].prefix??'0x')+'…':'…';
  const own=useDictionary && $('source').value==='custom';
  const entries=useDictionary?(own?custom:words):$('suffix').value.split(/[\s,;]+/).filter(Boolean);
  const invalid=!entries.length || entries.some(x=>!/^[a-zA-Z0-9_-]{1,9}$/.test(x));
  errorKey=!selected.length?'choose':own&&!entries.length?fileError||'file':
    !useDictionary&&entries.length>10?'limit':invalid?'invalid':'';
  trackTargets=useDictionary || entries.length>1;
  kinds=[];targets={};done={};counts={};excluded=[];partial=false;
  const mode=$('mode').value;
  const prefixes=!useDictionary?['']:$('prefix').value==='both'?['_','-']:[$('prefix').value];
  const filtered=useDictionary?entries.filter(x=>x.replace(/^[_-]/,'').length>=Number($('minimum').value)):entries;
  const unique=new Set();
  if(!errorKey) for(const word of filtered){
    for(const prefix of prefixes){
      const target=prefix?prefix+word.replace(/^[_-]/,''):word;
      if(mode==='exact') unique.add(target);
      if(mode==='lower'||mode==='any'||mode==='uniform') unique.add(target.toLowerCase());
      if(mode==='upper'||mode==='uniform') unique.add(target.toUpperCase());
    }
  }
  if(!errorKey) for(const name of selected){
    const format=networks[name].format;
    const alphabet=new Set([ ...alphabets[format] ].map(c=>mode==='any'?c.toLowerCase():c));
    const valid=[...unique].filter(x=>[...x].every(c=>alphabet.has(c)));
    if(!valid.length){excluded.push(name);continue}
    if(valid.length!==unique.size) partial=true;
    const variants=name!=='TON'?[name]:wallet==='both'?['W5R1','WalletTg']:[wallet];
    for(const kind of variants){
      kinds.push(kind);
      targets[kind]=valid;
      counts[kind]=0;
      done[kind]=new Set();
    }
  }
  if(!errorKey&&!kinds.length) errorKey='empty';
  $('error').textContent=errorKey?tr(errorKey):'';
  progress();
}
$('suffix').oninput=configure;
$('dictionary').onclick=()=>{useDictionary=true;configure()};
$('single').onclick=()=>{useDictionary=false;configure()};
for(const id of ['prefix','minimum','mode','wallet']) $(id).onchange=configure;
const maxThreads = Math.min(32,navigator.hardwareConcurrency || 4);
for(let i=1;i<=maxThreads;i++) $('threads').add(new Option(i,i));
$('threads').value = Math.ceil(maxThreads/2);
const matchLimit = 500;
let runMatches = 0;
const results = [], workers = [], historyRates = [];
let start, timer, attempts, previous, last, page=0, pending=false;
const fmt = n => n.toLocaleString(language);
try {if(localStorage.getItem('ton.language')==='uk') $('language').value='uk'} catch {}
$('language').onchange=()=>{
  translate();
  try {localStorage.setItem('ton.language',language)} catch {}
};
configure();
translate();
$('toggle').disabled=false;
const ctx = document.querySelector('canvas').getContext('2d');
function plot() {
  ctx.clearRect(0,0,840,154);
  ctx.fillStyle='#243547';
  for(let y=10;y<154;y+=46) ctx.fillRect(0,y,840,1);
  const peak=Math.max(1,...historyRates);
  ctx.beginPath();
  ctx.moveTo(0,148);
  for(let i=0;i<60;i++) ctx.lineTo((i+1)*14,148-134*(historyRates[i+historyRates.length-60]||0)/peak);
  ctx.strokeStyle='#55ebca';
  ctx.lineWidth=4;
  ctx.stroke();
  ctx.lineTo(840,154);
  ctx.lineTo(0,154);
  ctx.fillStyle='#52eacb20';
  ctx.fill();
}
plot();
function translateCard(card){
  const reveal=card.querySelector('.reveal');
  const copyButton=card.querySelector('.copy');
  const label=tr(reveal.getAttribute('aria-expanded')==='true'?'hide':'show');
  reveal.title=label;
  reveal.setAttribute('aria-label',label);
  copyButton.textContent=tr(copyButton.dataset.state);
  if(card.querySelector('a').hasAttribute('href')) card.querySelector('a').title=tr('open');
}
function renderTabs(){
  const totals=new Map([['all',results.length]]);
  for(const hit of results){
    const name=groupOf(hit.wallet);
    totals.set(name,(totals.get(name)||0)+1);
  }
  $('resultTabs').replaceChildren();
  for(const name of ['all',...groups]){
    if(!totals.has(name)) continue;
    const count=totals.get(name);
    const button=document.createElement('button');
    button.setAttribute('aria-pressed',String(name===activeTab));
    if(name!=='all') button.append(logo(name));
    button.append((name==='all'?tr('all'):display(name))+' · '+fmt(count));
    button.onclick=()=>{activeTab=name;page=0;render()};
    $('resultTabs').append(button);
  }
}
function render() {
  renderTabs();
  const visible=results.map((hit,i)=>i).filter(i=>activeTab==='all'||groupOf(results[i].wallet)===activeTab);
  pending=false;
  $('count').textContent=fmt(results.length);
  $('save').disabled=!results.length;
  $('list').replaceChildren();
  const end=visible.length-page*10;
  for(let index=end-1;index>=Math.max(0,end-10);index--){
    const hit=results[visible[index]];
    const card=document.createElement('article');
    card.innerHTML=`<div class="match-head">
      <b></b><span><svg class="wallet-icon" aria-hidden="true"><use/></svg></span>
      <button class="reveal" aria-expanded="false"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/></svg></button>
      <button class="copy" data-state="copy" aria-live="polite"></button>
    </div>
    <a target="_blank" rel="noopener noreferrer"><span></span><strong></strong></a>
    <div class="phrase" hidden></div>`;
    card.querySelector('b').textContent='#'+String(visible[index]+1).padStart(3,'0');
    card.querySelector('.wallet-icon use').setAttribute('href','#logo-'+hit.wallet);
    if(networks[hit.wallet]){
      card.querySelector('.wallet-icon').replaceWith(logo(hit.wallet));
      card.querySelector('.match-head span').dataset.network=hit.wallet;
    }
    card.querySelector('.match-head span').append(display(hit.wallet));
    const link=card.querySelector('a');
    const explorer=(networks[hit.wallet]||networks.TON).explorer;
    if(explorer) link.href=explorer+hit.address;
    link.firstChild.textContent=hit.address.slice(0,-hit.ending.length);
    link.lastChild.textContent=hit.ending;
    const reveal=card.querySelector('.reveal');
    const phrase=card.querySelector('.phrase');
    reveal.onclick=()=>{
      phrase.hidden=!phrase.hidden;
      reveal.setAttribute('aria-expanded',String(!phrase.hidden));
      phrase.replaceChildren();
      if(!phrase.hidden) for(const line of hit.phrase.match(/(?:\S+\s*){12}/g)){
        const row=document.createElement('code');
        row.textContent=line.trim();
        phrase.append(row);
      }
      translateCard(card);
    };
    const copyButton=card.querySelector('.copy');
    copyButton.onclick=async()=>{
      if(copyButton.dataset.state!=='copy') return;
      copyButton.disabled=true;
      try {
        await navigator.clipboard.writeText(hit.phrase);
        copyButton.dataset.state='copied';
      } catch {
        copyButton.dataset.state='denied';
        if(phrase.hidden) reveal.click();
      }
      translateCard(card);
      setTimeout(()=>{
        copyButton.disabled=false;
        copyButton.dataset.state='copy';
        translateCard(card);
      },1800);
    };
    translateCard(card);
    $('list').append(card);
  }
  $('pages').hidden=visible.length<=10;
  $('page').textContent=(page+1)+' / '+Math.ceil(visible.length/10);
  $('prev').disabled=!page;
  $('next').disabled=end<=10;
}
$('prev').onclick=()=>{page--;render()};
$('next').onclick=()=>{page++;render()};
$('save').onclick=()=>{
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob(results.map(r=>JSON.stringify(r)+'\n'),{type:'application/x-ndjson'}));
  link.download='wallets_browser_'+Date.now()+'.jsonl';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),60000);
};
function update() {
  const now=performance.now();
  const seconds=Math.floor((now-start)/1000);
  $('clock').textContent=[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
  $('total').textContent=fmt(attempts);
  const rate=Math.round((attempts-previous)*1000/Math.max(1,now-last));
  $('rate').textContent=fmt(rate);
  previous=attempts;
  last=now;
  historyRates.push(rate);
  if(historyRates.length>60) historyRates.shift();
  plot();
  estimate();
  if(pending && page) renderTabs();
  if(pending && !page && !$('list').querySelector('[aria-expanded="true"],button:disabled')) render();
}
function stop(error='') {
  for(const w of workers.splice(0)) w.terminate();
  clearInterval(timer);
  estimate();
  for(const c of controls) c.disabled=false;

  gpuStatus='';
  statusKey=error?'error':'stopped';
  errorKey=error;
  showStatus();
  $('total').textContent=fmt(attempts);
  $('rate').textContent='0';
  $('toggle').className='';

  render();
}
function failed(){stop('failed')}
$('toggle').onclick=()=>{
  if(workers.length) return stop();
  configure();
  if(errorKey) return;
  const mode=$('mode').value;
  $('eta').textContent='—';
  engine='';
  updateProbability();
  for(const c of controls) c.disabled=true;
  gpuStatus=$('gpu').checked?'warming':'';
  statusKey='running';
  showStatus();
  $('toggle').className='stop';

  for(const id of ['runCount','rate','total']) $(id).textContent='0';
  $('clock').textContent='00:00:00';
  activeTab='all';
  runMatches=0;
  attempts=previous=page=historyRates.length=0;
  start=last=performance.now();
  render();
  plot();
  timer=setInterval(update,1000);
  try {
    if(!crypto.subtle) return failed();
    const threads=Number($('threads').value);
    for(let i=0;i<threads+Number($('gpu').checked);i++){
      const gpu=i===threads;
      const w=new Worker(workerURL);
      workers.push(w);
      function workerFailed(){
        if(!workers.includes(w)) return;
        if(!gpu) return failed();
        workers.splice(workers.indexOf(w),1);
        w.terminate();
        gpuStatus='fallback';
        showStatus();
      }
      w.onerror=workerFailed;
      w.onmessage=({data})=>{
        if(!workers.includes(w)) return;
        if(data.error) return workerFailed();
        if(data.engine){
          if(gpu) gpuStatus='active';
          else engine=data.engine;
          showStatus();
          return;
        }
        attempts+=data.attempts;
        for(const hit of data.hits){
          if(trackTargets){
            const seen=done[hit.wallet];
            if(hit.matches.every(x=>seen.has(x))) continue;
            hit.matches.forEach(x=>seen.add(x));
          }
          results.push(hit);
          runMatches++;
          counts[hit.wallet]++;
          $('runCount').textContent=fmt(runMatches);
          $('count').textContent=fmt(results.length);
          $('save').disabled=false;
          pending=true;
          if(runMatches===matchLimit) break;
        }
        if(data.hits.length){
          if(trackTargets) updateProbability();
          progress();
        }
        const complete=trackTargets && kinds.every(kind=>done[kind].size===targets[kind].length);
        if(runMatches===matchLimit || complete){
          stop();
          statusKey=runMatches===matchLimit?'capped':'complete';
          showStatus();
        }
      };
      w.postMessage({gpu,kinds,mode,targets,trackTargets});
    }
  } catch {failed()}
};
const hints={
  chain:['Check multiple networks to test the same phrase on each. EVM counts once.','Виберіть кілька мереж для перевірки однієї фрази. EVM рахується один раз.'],
  wallet:['Telegram uses WalletTg with 12 + 12 words and separate activation. W5R1 uses 12 words. Both checks both formats for each phrase.', 'Telegram використовує WalletTg з 12 + 12 словами й окремою активацією. W5R1 використовує 12 слів. «Обидва» перевіряє два формати для кожної фрази.'],
  suffix:['Enter one ending for continuous search, or up to ten for one match per target.', 'Одне закінчення запускає безперервний пошук, список до десяти дає по збігу на ціль.'],
  mode:['As entered matches exactly. Any case includes mixed letters. Lowercase or uppercase accepts both solid variants.','Точний режим враховує регістр. Будь-який допускає змішані літери. Малі або великі приймає обидва однорідні варіанти.'],
  source:['Use the built-in list or read your own TXT locally. Duplicate entries count once.', 'Вбудований словник або власний TXT з пристрою. Повтори рахуються один раз.'],
  minimum:['Counts letters only, excluding the prefix.', 'Рахує лише літери без префікса.'],
  prefix:['Add _ or - directly before each dictionary word.', 'Додає _ або - перед словом зі словника.'],
  threads:['More threads may speed up search and increase battery use.', 'Більше потоків може прискорити пошук і збільшити витрати батареї.'],
  gpu:['Optional GPU acceleration. Startup takes a few seconds and speed depends on your device.', 'Додаткове прискорення на відеокарті. Запуск триває кілька секунд, швидкість залежить від пристрою.'],
  toggle:['Start locally or stop and keep matches in this tab.', 'Запускає пошук на пристрої або зупиняє зі збереженням збігів у вкладці.'],
  tabs:['Search your own list or the English word list.','Шукайте за власним списком або англійським словником.'],
  save:['Download all matches in this tab, including plaintext recovery phrases.', 'Завантажує всі збіги вкладки разом із відкритими фразами відновлення.']
};
const tip=document.createElement('div');
tip.className='tip';
tip.id='hint-popup';
tip.role='tooltip';
tip.hidden=true;
document.body.append(tip);
let currentHint;
function hideHint(){
  currentHint?.removeAttribute('aria-describedby');
  currentHint=null;
  tip.hidden=true;
}
function showHint(button,id){
  hideHint();
  currentHint=button;
  button.setAttribute('aria-describedby',tip.id);
  tip.textContent=hints[id][language==='uk'?1:0];
  tip.hidden=false;
  const rect=button.getBoundingClientRect();
  tip.style.left=Math.max(10,Math.min(rect.left,innerWidth-tip.offsetWidth-10))+'px';
  tip.style.top=(rect.bottom+tip.offsetHeight+10<innerHeight?rect.bottom+6:rect.top-tip.offsetHeight-6)+'px';
}
for(const id of Object.keys(hints)){
  const target=document.querySelector('label[for="'+id+'"]') || (id==='gpu'?$('gpu').parentNode:$(id));
  const wrap=document.createElement('div');
  wrap.className='hint-wrap';
  if(id==='tabs') wrap.classList.add('tab-help');
  target.before(wrap);
  const button=document.createElement('button');
  button.className='info';
  button.textContent='i';
  button.setAttribute('aria-label','Info');
  wrap.append(target,button);
  button.onpointerenter=e=>{if(e.pointerType==='mouse')showHint(button,id)};
  button.onpointerleave=e=>{if(e.pointerType==='mouse')hideHint()};
  button.onfocus=()=>{if(button.matches(':focus-visible'))showHint(button,id)};
  button.onblur=hideHint;
  button.onclick=()=>showHint(button,id);
}
document.addEventListener('pointerdown',e=>{if(e.target!==currentHint)hideHint()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')hideHint()});
window.addEventListener('scroll',hideHint);
window.addEventListener('resize',hideHint);
