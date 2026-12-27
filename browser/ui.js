import {logo} from './logos.js';
import {networks,pathFor} from './networks.js';
import {adapt,problems} from './fit.js';
import {parseAddress} from './ton.js';
import {maxSigners} from './multisig.js';
import {activatable,prepare} from './activate.js';
import workerCode from './search.txt';
const workerURL=URL.createObjectURL(new Blob([workerCode],{type:'text/javascript'}));
import dictionary from '../english.txt';
import large from '../english-large.txt';
import ukrainian from '../ukrainian.txt';
const $ = id => document.getElementById(id);
const radios=[...document.querySelectorAll('.seg input')];
const walletBoxes=radios.filter(x=>x.name==='wallet');
const walletTypes=()=>walletBoxes.filter(x=>x.checked).map(x=>x.value);
const choice=name=>radios.find(x=>x.name===name&&x.checked).value;
const controls = [$('gpu'),$('suffix'),$('threads'),...radios];
controls.push($('minimum'),$('single'),$('dictionary'),$('signers'),$('threshold'));
const evm=Object.keys(networks).filter(name=>networks[name].format==='evm');
const groups=Object.keys(networks).filter(name=>!evm.includes(name)||name==='Ethereum');
const display=name=>name==='Ethereum'?'EVM':name==='Multisig'?tr('multisig'):name;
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
  const title=document.createElement('span');
  title.textContent=display(name);
  label.append(box,logo(name),title);
  $('chain').append(label);
}
const chainButton=$('chainButton');
function openChains(open){
  $('chain').hidden=!open;
  chainButton.setAttribute('aria-expanded',String(open));
}
chainButton.onclick=()=>openChains($('chain').hidden);
document.addEventListener('pointerdown',e=>{if(!$('chainMenu').contains(e.target)) openChains(false)});
$('chainMenu').addEventListener('focusout',e=>{if(e.relatedTarget&&!$('chainMenu').contains(e.relatedTarget)) openChains(false)});
$('chainMenu').addEventListener('keydown',e=>{
  if(e.key!=='Escape'||$('chain').hidden) return;
  openChains(false);
  chainButton.focus();
});
controls.push(chainButton,...checks,$('source'),$('file'),$('fix'));
$('group').querySelector('summary').append(logo('Ethereum'));
for(const name of evm){
  const item=document.createElement('span');
  item.append(logo(name),name);
  $('members').append(item);
}
const base58='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const base32='qpzry9x8gf2tvdw0s3jn54khce6mua7l';
const alphabets={ton:'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-',evm:'0123456789abcdefABCDEF',sol:base58,base58,taproot:base32,cash:base32};
// Endings to suggest. Only those that fit every selected network are shown.
const examples={TON:['_OK','BOT','-TON'],Bitcoin:['sats','777','ace'],Ethereum:['C0FFEE','cafe','888'],Solana:['Sun','moon','777'],
  TRON:['TRX','USDT','888'],Zcash:['ZEC','zk','777'],Dogecoin:['Doge','wow','777'],Litecoin:['ltc','777','ace'],'Bitcoin Cash':['cash','777','ace']};
const commonExamples=['777','ace','cafe'];
const selection=()=>checks.filter(box=>box.checked).map(box=>box.value);
const multisigChosen=()=>selection().includes('TON')&&walletTypes().includes('multisig');
const signerList=()=>$('signers').value.split(/[\s,;]+/).filter(Boolean);
// The reason the multisig cannot be searched yet, or ''.
let badSigner='';
function multisigProblem(){
  const list=signerList(),parsed=list.map(parseAddress);
  badSigner='';
  if(selection().length>1) return 'alone';
  if(!list.length) return 'noSigners';
  const wrong=parsed.indexOf('');
  if(wrong>=0){badSigner=list[wrong];return 'badSigner'}
  const repeated=parsed.findIndex((x,i)=>parsed.indexOf(x)!==i);
  if(repeated>=0){badSigner=list[repeated];return 'sameSigner'}
  if(list.length>maxSigners) return 'manySigners';
  const threshold=Number($('threshold').value);
  return Number.isInteger(threshold)&&threshold>=1&&threshold<=list.length?'':'threshold';
}
const lettersOf=name=>alphabets[networks[name].format];
// Addresses in these formats have no uppercase letters, so letter case is not a choice.
const lowerOnly=names=>names.length>0&&names.every(name=>lettersOf(name)===base32);
const caseMode=()=>lowerOnly(selection())?'any':choice('mode');
const shared=names=>[...alphabets.ton].filter(c=>names.every(name=>lettersOf(name).includes(c)));
function suggest(names){
  const allowed=shared(names);
  const pool=[];
  for(let i=0;i<3;i++) for(const name of names) pool.push(examples[name][i]);
  return [...new Set([...pool,...commonExamples])].filter(x=>[...x].every(c=>allowed.includes(c))).slice(0,3);
}
// Compact ranges such as 1–9 A–H J–N, plus the symbols TON allows.
function ranges(names){
  const allowed=new Set(shared(names)),parts=[];
  for(const line of ['0123456789','ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz']){
    for(const run of [...line].map(c=>allowed.has(c)?c:' ').join('').split(/ +/)){
      if(run) parts.push(run.length<3?[...run].join(' '):run[0]+'–'+run.at(-1));
    }
  }
  for(const c of '_-') if(allowed.has(c)) parts.push(c);
  return parts.join(' ');
}
// Fields that concern only some networks carry their logos. Fields for every selected network carry none.
function showIcons(names){
  const cased=names.filter(name=>lettersOf(name)!==base32);
  const owners={wallet:['TON'],prefix:['TON'],mode:cased.length<names.length?cased:[]};
  for(const coins of document.querySelectorAll('.coins')){
    const own=owners[coins.dataset.field]||[];
    coins.hidden=!own.length;
    coins.replaceChildren(...own.map(logo));
    coins.title=own.map(display).join(', ');
    coins.setAttribute('aria-label',coins.title);
  }
}
// Alternating case that differs from the text itself whenever it has letters.
const mixed=text=>{
  const [a,b]=[0,1].map(odd=>[...text.toLowerCase()].map((c,i)=>i%2===odd?c:c.toUpperCase()).join(''));
  return a===text?b:a;
};
// The suggestions, allowed characters and case samples follow the selected networks.
function showGuidance(names,entries){
  const known=names.length?names:['TON'];
  const suggested=[...new Set(suggest(known).map(x=>choice('prefix')?x.replace(/^[_-]/,''):x))];
  $('suffix').placeholder=suggested.join(', ');
  $('hint').textContent=tr('allowed')+' '+ranges(known);
  $('caseOptions').hidden=lowerOnly(names);
  $('prefixOptions').hidden=!names.includes('TON');
  showIcons(names);
  const letters=x=>/[a-z]/i.test(x);
  const text=(useDictionary?'':entries.find(letters)||suggested.find(letters))||'Word';
  const samples={exact:text,any:mixed(text),lower:text.toLowerCase(),upper:text.toUpperCase(),uniform:text.toLowerCase()+' / '+text.toUpperCase()};
  for(const input of radios) if(input.name==='mode') input.nextElementSibling.textContent=samples[input.value];
}
// How many characters of the alphabet satisfy c in the current case mode.
function optionCount(c,format){
  if(caseMode()!=='any') return 1;
  const low=c.toLowerCase(),up=c.toUpperCase();
  return Number(alphabets[format].includes(low))+Number(up!==low&&alphabets[format].includes(up));
}
const lists={builtin:dictionary.trim().split(/\s+/),large:large.trim().split(/\s+/)};
let kinds=[], engine='', statusKey='', errorKey='';
let language='en';
let gpuActive=false;
const copy={
  all:['All','Усі'],
  multisig:['Multisig','Мультисиг'],
  alone:['Multisig is searched on its own. Leave only TON selected.','Мультисиг шукається окремо. Залиште вибраною лише TON.'],
  noSigners:['Enter the signer addresses.','Введіть адреси підписантів.'],
  badSigner:['Not a valid mainnet TON address','Це не адреса основної мережі TON'],
  sameSigner:['This signer is entered twice','Цього підписанта введено двічі'],
  manySigners:['Enter up to 32 signers.','Введіть щонайбільше 32 підписанти.'],
  threshold:['Required signatures must be between 1 and the number of signers.','Кількість підписів має бути від 1 до кількості підписантів.'],
  signerCount:['of','з'],
  signers:['Signers','Підписанти'],
  signatures:['Required signatures','Потрібно підписів'],
  firstOrder:['First Order ID','Номер першої заявки (Order ID)'],
  activate:['Activate','Активувати'],
  copyActivation:['Copy link','Копіювати посилання'],
  noWallets:['No TON matches yet','Збігів TON ще немає'],
  chooseWallet:['Choose a wallet','Виберіть гаманець'],
  pickChain:['Choose a blockchain','Виберіть блокчейн'],
  checking:['Checking the address…','Звіряю адресу…'],
  verified:['✓ The address matches this wallet’s data','✓ Адреса відповідає даним цього гаманця'],
  mismatch:['The data does not produce this address. Do not send funds to it.','Дані не відповідають цій адресі. Не надсилайте на неї кошти.'],
  badDeposit:['Enter an amount from 0.05 to 1000 TON.','Введіть суму від 0,05 до 1000 TON.'],
  infoW5R1:['Creates the wallet on the network. The 12 words stay the same. A W5R1 wallet can also activate itself with its first outgoing transfer.',
    'Створює гаманець у мережі. 12 слів лишаються тими самими. W5R1 може активуватися й сам під час першого вихідного переказу.'],
  infoWalletTg:['Creates the wallet and switches its key to the second 12 words in one transfer. Save the JSONL with all 24 words first: after this, the first 12 words alone no longer control the wallet. The link works for 24 hours, reopen this wallet here for a new one.',
    'Одним переказом створює гаманець і змінює його ключ на другі 12 слів. Спершу збережіть JSONL з усіма 24 словами: після активації самих перших 12 слів уже не вистачить. Посилання діє 24 години, нове можна отримати тут само.'],
  step1:['Activate: choose your wallet below and approve the transfer.','Активуйте: виберіть свій гаманець нижче й підтвердьте переказ.'],
  step2:['Open multisig.ton.org and connect the wallet of one signer.','Відкрийте multisig.ton.org і підключіть гаманець одного з підписантів.'],
  step3:['Import the address above. Check the signers and the threshold (#).','Імпортуйте адресу, показану вище. Звірте підписантів і поріг (#).'],
  step4:['Press “Create new order” and set Order ID #, not the pre-filled 1. Try a small amount first.','Натисніть «Create new order» і впишіть Order ID #, а не підставлену 1. Спершу пробна мала сума.'],
  step5:['Other signers press Approve until the threshold is reached.','Інші підписанти тиснуть «Approve», доки не набереться поріг.'],
  copyLink:['Copy deploy link','Копіювати посилання'],
  showState:['Show signers and deployment','Показати підписантів і розгортання'],
  hideState:['Hide signers and deployment','Сховати підписантів і розгортання'],
  keep:['Keep (cookie)','Зберігати (cookie)'],
  keepOn:['✓ Kept (cookie)','✓ Зберігається (cookie)'],
  keepNote:['Seed phrases are not encrypted, keep a JSONL copy','Seed-фрази не зашифровані, тримайте копію в JSONL'],
  savedCount:['Saved:','Збережено:'],
  tabNote:['Matches disappear on reload','Збіги зникнуть після оновлення сторінки'],
  keepFailed:['The browser could not save all wallets: its storage is full or blocked. Save the JSONL now.','Браузер не зміг зберегти всі гаманці: сховище заповнене або заблоковане. Збережіть JSONL зараз.'],
  forgetAsk:['Delete all wallets saved in this browser (#)? This cannot be undone. Without a JSONL copy you lose their recovery phrases. Matches on this page stay until you reload it.',
    'Видалити всі гаманці, збережені в цьому браузері (#)? Скасувати це неможливо. Без копії JSONL ви втратите їхні фрази. Збіги на сторінці залишаться до її оновлення.'],
  findCount:['Matches found:','Знайдено збігів:'],
  findOpen:['Search by ending','Пошук за закінченням'],
  findClose:['Close search','Закрити пошук'],
  findHint:['Ending','Закінчення'],
  chooseType:['Choose at least one wallet type.','Виберіть хоча б один тип гаманця.'],
  choose:['Choose at least one network.','Виберіть хоча б одну мережу.'],
  file:['Choose a TXT file.','Виберіть файл TXT.'],
  badFile:['Use a UTF-8 TXT file with 1–9 character endings (A–Z, 0–9, _ or -), up to 10,000 entries.','Потрібен TXT у UTF-8, до 10 000 закінчень по 1–9 символів (A–Z, 0–9, _ або -).'],
  empty:['No compatible endings. Try 777 or change the filters.','Немає сумісних закінчень. Спробуйте 777 або змініть фільтри.'],
  skipped:['skipped','пропущено'],
  of:['of','з'],
  symbol:['no symbol','немає символу'],
  letterCase:['wrong letter case','не той регістр'],
  absent:['not in this address format','немає в адресах'],
  changed:['changed','замінено'],
  fix:['Fix automatically','Виправити автоматично'],
  unfix:['Undo automatic fixes','Скасувати виправлення'],
  base32:['Lowercase only · qpzry9x8gf2tvdw0s3jn54khce6mua7l','Лише малі · qpzry9x8gf2tvdw0s3jn54khce6mua7l'],
  Ethereum:['1–9 hex characters (0–9, a–f, A–F). Case follows EIP-55.','1–9 символів (0–9, a–f, A–F). Регістр за EIP-55.'],
  Solana:['1–9 Base58 characters. Excludes 0, O, I and lowercase L.','1–9 символів Base58. Виключено 0, O, I та малу L.'],
  running:['Searching','Пошук триває'],
  stopped:['Stopped','Зупинено'],
  otherTab:['Stopped: search started in another tab','Зупинено: пошук запущено в іншій вкладці'],
  capped:['500 matches reached','Знайдено 500 гаманців'],
  complete:['All targets found','Усі цілі знайдено'],
  error:['Error','Помилка'],
  failed:['Check HTTPS and Web Crypto support.','Перевірте підтримку Web Crypto та доступ через HTTPS.'],
  allowed:['Up to 9 characters:','До 9 символів:'],
  blank:['Enter an ending for the address.','Введіть закінчення адреси.'],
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
function showError(){
  const detail=errorKey==='badFile'?badEntry.slice(0,24):['badSigner','sameSigner'].includes(errorKey)?badSigner.slice(0,48):'';
  const quiet=['blank','noSigners','threshold'].includes(errorKey)&&!asked;
  $('error').textContent=errorKey&&!quiet?tr(errorKey)+(detail?' → '+detail:''):'';
}
function showStatus(){
  $('state').textContent=statusKey?tr(statusKey):$('state').dataset[language];
  showError();
  $('toggle').textContent=statusKey==='running'?tr('stop'):$('toggle').dataset[language];
  $('engine').textContent=engine?engine+' · '+tr('threads')+' · '+$('threads').value+(gpuActive?' · WebGPU':''):'';
}
let probability=0;
// Chance per attempt for each network, split by ending length to keep precision.
let chances={};
function chanceOf(ending,kind){
  const chain=groupOf(kind);
  const format=networks[chain].format;
  const any=caseMode()==='any';
  if(chain==='TON') return (any?2**ending.replace(/[^a-z]/gi,'').length:1)/64**ending.length;
  if(format==='evm') return 1/16**ending.length/(any?1:2**ending.replace(/[0-9]/g,'').length);
  let chance=1;
  for(const c of ending) chance*=optionCount(c,format)/alphabets[format].length;
  return chance;
}
// A shorter pending ending already covers every match of a longer one.
function covered(ending,all,found){
  for(let i=1;i<ending.length;i++){
    const tail=ending.slice(i);
    if(all.has(tail) && !found?.has(tail)) return true;
  }
  return false;
}
function startProbability(){
  const free=new Map();
  chances={};
  for(const kind of kinds){
    const list=targets[kind];
    if(!free.has(list)){
      const all=new Set(list);
      free.set(list,{all,open:list.filter(x=>!covered(x,all))});
    }
    const {all,open}=free.get(list);
    const sums=Array.from({length:11},()=>({count:0,chance:0}));
    for(const x of open){
      sums[x.length].count++;
      sums[x.length].chance+=chanceOf(x,kind);
    }
    chances[kind]={all,sums};
  }
  sumProbability();
}
// Call before the ending is marked as found.
function dropTarget(kind,ending){
  const {all,sums}=chances[kind];
  if(covered(ending,all,done[kind])) return;
  const change=(x,sign)=>{
    const sum=sums[x.length];
    sum.count+=sign;
    sum.chance=sum.count?sum.chance+sign*chanceOf(x,kind):0;
  };
  change(ending,-1);
  const found=new Set(done[kind]).add(ending);
  for(const x of targets[kind]){
    if(x.length>ending.length && x.endsWith(ending) && !found.has(x) && !covered(x,all,found)) change(x,1);
  }
}
function sumProbability(){
  probability=0;
  // Accumulate the union directly to retain precision at nine characters.
  for(const kind of kinds) probability+=(1-probability)*chances[kind].sums.reduce((sum,x)=>sum+x.chance,0);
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
  showGuidance(selection(),endings());
  for(const card of $('list').children) translateCard(card);
  renderTabs();
  if($('find').value) render();
  nameFind();
  renderActivation();
  showStore();
  showStatus();
  $('count').textContent=fmt(results.length);
  $('total').textContent=fmt(attempts||0);
  $('rate').textContent=fmt(workers.length?historyRates.at(-1)||0:0);
  estimate();
  progress();
}
const endings=()=>[...new Set($('suffix').value.split(/[\s,;]+/).filter(Boolean))];
// An empty field is only reported once a search is requested.
let asked=false;
let useDictionary=false, trackTargets=false, targets={}, done={}, counts={};
let custom=[], fileError='', badEntry='', notes=[], autoFix=false, activeTab='all';
for(let n=1;n<=9;n++) $('minimum').add(new Option('',n));
$('minimum').value='3';
$('source').onchange=()=>{
  $('upload').hidden=$('source').value!=='custom';
  $('minimum').value={builtin:'3',large:'5',custom:'1'}[$('source').value];
  configure();
};
$('file').onchange=async()=>{
  const file=$('file').files[0];
  custom=[];
  fileError=badEntry='';
  configure();
  if(!file) return;
  try {
    if(file.size>1024*1024) throw Error();
    const entries=(await file.text()).split(/[\s,;]+/).filter(Boolean);
    if(file!==$('file').files[0]) return;
    badEntry=entries.find(x=>!/^[a-zA-Z0-9_-]{1,9}$/.test(x))||'';
    if(!entries.length || entries.length>10000 || badEntry) throw Error();
    custom=[...new Set(entries)];
  } catch {fileError='badFile'}
  if(!workers.length) configure();
};
function showNotes(){
  $('chainHint').replaceChildren(...notes.map(note=>{
    const row=document.createElement('span');
    const parts=[];
    if(note.changed.length) parts.push(tr('changed')+' '+fmt(note.changed.length)+' ('+note.changed.slice(0,3).map(x=>x.join(' → ')).join(', ')+')');
    if(note.skipped.length){
      const reasons=['symbol','letterCase','absent'].filter(key=>note.reasons[key].size)
        .map(key=>tr(key)+' '+[...note.reasons[key]].sort().join(' '));
      parts.push(tr('skipped')+' '+fmt(note.skipped.length)+' '+tr('of')+' '+fmt(note.total)+
        ' ('+note.skipped.slice(0,3).join(', ')+(note.skipped.length>3?'…':'')+') · '+reasons.join(' · '));
    }
    const name=document.createElement('b');
    name.textContent=note.names.map(display).join(', ');
    const coins=document.createElement('span');
    coins.className='note-coins';
    coins.append(...note.names.map(logo));
    row.append(coins,name,' — '+parts.join('; '));
    return row;
  }));
  $('fix').hidden=!autoFix && !notes.some(note=>note.fixable);
  $('fix').textContent=tr(autoFix?'unfix':'fix');
  $('fix').setAttribute('aria-pressed',String(autoFix));
}
function progress(){
  $('progress').replaceChildren();
  showNotes();
  // With one network and no list, the row above already shows the same count.
  if(kinds.length<2&&!trackTargets) return;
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
// Keep the endings an address alphabet allows. With automatic fixes on, use the closest one that fits.
function fit(unique,letters,mode){
  const alphabet=new Set(mode==='any'?letters.toLowerCase():letters);
  const valid=new Set();
  const note={names:[],total:unique.size,changed:[],skipped:[],fixable:false,reasons:problems('',alphabet)};
  for(const x of unique){
    const near=adapt(x,alphabet);
    if(near===x || near&&autoFix) valid.add(near);
    if(near===x) continue;
    if(near) note.fixable=true;
    if(near&&autoFix){note.changed.push([x,near]);continue}
    note.skipped.push(x);
    problems(x,alphabet,note.reasons);
  }
  return {valid:[...valid],note};
}
function configure(){
  $('runCount').textContent='0';
  const selected=selection();
  $('chainNames').replaceChildren(...selected.flatMap((name,i)=>{
    const item=document.createElement('span');
    item.append(logo(name),display(name)+(i<selected.length-1?',':''));
    return i?[' ',item]:[item];
  }));
  if(!selected.length) $('chainNames').textContent=tr('pickChain');
  const wallet=walletTypes();
  $('group').hidden=!selected.includes('Ethereum');
  $('walletOptions').hidden=!selected.includes('TON');
  const multisig=multisigChosen();
  $('multisigOptions').hidden=!multisig;
  $('signerCount').textContent=tr('signerCount')+' '+fmt(signerList().length);
  $('gpuOption').hidden=multisig;
  $('tabs').hidden=$('suffix').value.trim()!=='taras';
  $('filters').hidden=!useDictionary;
  $('manual').hidden=useDictionary;
  $('single').setAttribute('aria-pressed',String(!useDictionary));
  $('dictionary').setAttribute('aria-pressed',String(useDictionary));
  const symbol=choice('prefix');
  $('preview').textContent=selected.length===1?(multisig?choice('form'):networks[selected[0]].prefix??'0x')+'…'+(selected[0]==='TON'&&symbol!=='both'?symbol:''):'…';
  const own=useDictionary && $('source').value==='custom';
  const entries=useDictionary?(own?custom:lists[$('source').value]):endings();
  showGuidance(selected,entries);
  const invalid=!entries.length || entries.some(x=>!/^[a-zA-Z0-9_-]{1,9}$/.test(x));
  errorKey=!selected.length?'choose':selected.includes('TON')&&!wallet.length?'chooseType':own&&!entries.length?fileError||'file':
    !useDictionary&&!entries.length?'blank':!useDictionary&&entries.length>10?'limit':invalid?'invalid':'';
  if(!errorKey&&multisig) errorKey=multisigProblem();
  trackTargets=useDictionary || entries.length>1;
  kinds=[];targets={};done={};counts={};notes=[];
  const mode=caseMode();
  const filtered=useDictionary?entries.filter(x=>Math.max(1,x.replace(/^[_-]/,'').length)>=Number($('minimum').value)):entries;
  const variantsOf=prefixes=>{
    const unique=new Set();
    for(const word of filtered){
      for(const prefix of prefixes){
        const target=prefix?prefix+word.replace(/^[_-]/,''):word;
        if(mode==='exact') unique.add(target);
        if(mode==='lower'||mode==='any'||mode==='uniform') unique.add(target.toLowerCase());
        if(mode==='upper'||mode==='uniform') unique.add(target.toUpperCase());
      }
    }
    return unique;
  };
  // Only TON addresses contain _ and -, so other networks search for the plain word.
  const plain=errorKey?null:variantsOf(['']);
  const symbols=symbol==='both'?['_','-']:[symbol];
  const fitted=new Map();
  if(!errorKey) for(const name of selected){
    const letters=alphabets[networks[name].format];
    if(!fitted.has(letters)) fitted.set(letters,fit(name==='TON'&&symbol?variantsOf(symbols):plain,letters,mode));
    const {valid,note}=fitted.get(letters);
    note.names.push(name);
    if(note.names.length===1 && (note.skipped.length||note.changed.length)) notes.push(note);
    if(!valid.length) continue;
    const variants=name!=='TON'?[name]:multisig?['Multisig']:wallet;
    for(const kind of variants){
      kinds.push(kind);
      targets[kind]=valid;
      counts[kind]=0;
      done[kind]=new Set();
    }
  }
  if(!errorKey&&!kinds.length) errorKey='empty';
  saveSettings();
  showError();
  progress();
}
for(const id of ['suffix','signers','threshold']) $(id).oninput=()=>{asked=false;configure()};
$('fix').onclick=()=>{autoFix=!autoFix;configure()};
$('dictionary').onclick=()=>{useDictionary=true;configure()};
$('single').onclick=()=>{useDictionary=false;configure()};
for(const input of [$('minimum'),...radios]) input.onchange=configure;
// A multisig is searched by its own method, without phrases, so it cannot run together with the other types.
for(const box of walletBoxes) box.onchange=()=>{
  if(box.checked) for(const other of walletBoxes) if((other.value==='multisig')!==(box.value==='multisig')) other.checked=false;
  configure();
};
const maxThreads = Math.min(32,navigator.hardwareConcurrency || 4);
$('threads').max = maxThreads;
$('threads').value = Math.ceil(maxThreads/2);
$('threads').oninput=()=>{$('threadCount').textContent=$('threads').value+' / '+maxThreads};
$('threads').oninput();
const matchLimit = 500;
let runMatches = 0;
let lastMultisig = {key:'',next:1};
const results = [], workers = [], historyRates = [];
let start, timer, attempts, previous, last, page=0, pending=false;
const fmt = n => n.toLocaleString(language);
// The search form comes back as it was last used. It holds no phrases or keys.
const settingsKey='ton.settings';
const boxes=()=>[...checks,...radios];
function saveSettings(){
  try {localStorage.setItem(settingsKey,JSON.stringify({
    on:boxes().filter(x=>x.checked).map(x=>x.name+':'+x.value),
    text:Object.fromEntries(['suffix','signers','threshold','threads','minimum','source'].map(id=>[id,$(id).value])),
    gpu:$('gpu').checked,useDictionary,autoFix}))} catch {}
}
function restoreSettings(){
  try {
    const saved=JSON.parse(localStorage.getItem(settingsKey));
    if(!saved) return;
    for(const box of boxes()) box.checked=saved.on.includes(box.name+':'+box.value);
    // A radio group with nothing checked would break the form, so fall back to its default.
    for(const box of radios) if(box.type==='radio'&&!radios.some(x=>x.name===box.name&&x.checked)) radios.find(x=>x.name===box.name&&x.defaultChecked).checked=true;
    // A custom word file cannot be read again, so its choice is not restored.
    if(saved.text.source==='custom') saved.text.source='builtin';
    for(const [id,value] of Object.entries(saved.text)) if(typeof value==='string') $(id).value=value;
    if(!$('source').value) $('source').value='builtin';
    if(!$('minimum').value) $('minimum').value='3';
    $('gpu').checked=saved.gpu!==false;
    useDictionary=saved.useDictionary===true;
    autoFix=saved.autoFix===true;
    $('threads').oninput();
  } catch {}
}
// English unless the visitor saved a choice of Ukrainian.
$('language').value='en';
try {if(localStorage.getItem('ton.language')==='uk') $('language').value='uk'} catch {}
$('language').onchange=()=>{
  translate();
  try {localStorage.setItem('ton.language',language)} catch {}
};
restoreSettings();
$('threads').addEventListener('input',saveSettings);
$('gpu').addEventListener('change',saveSettings);
configure();
$('toggle').disabled=false;
// Offer the GPU only where a hardware adapter exists. Elsewhere the search runs on the CPU.
(async()=>{
  let adapter;
  try {adapter=await navigator.gpu?.requestAdapter()} catch {}
  if(adapter && !adapter.info?.isFallbackAdapter) return;
  $('gpu').checked=false;
  $('gpuOption').parentNode.hidden=true;
})();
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
// Ukrainian meanings of the words found at the end of an address.
let meanings;
let known;
// The word itself, then the forms it may come from: plurals, -ed and -ing.
function* baseForms(word){
  yield word;
  if(/[^su]s$/.test(word)) yield word.slice(0,-1);
  if(/ies$/.test(word)) yield word.slice(0,-3)+'y';
  if(/es$/.test(word)) yield word.slice(0,-2);
  const stem=word.match(/^(.{2,})(?:ed|ing)$/)?.[1];
  if(!stem) return;
  if(/([^aeiou])\1$/.test(stem)){yield stem;yield stem.slice(0,-1);return}
  yield stem+'e';
  yield stem;
  if(/ied$/.test(word)) yield word.slice(0,-3)+'y';
}
function meaningOf(ending){
  meanings??=new Map(ukrainian.trim().split('\n').map(line=>line.split('\t')));
  const word=ending.replace(/^[_-]+|[_-]+$/g,'').toLowerCase();
  for(const form of baseForms(word)) if(form.length>1&&meanings.has(form)) return meanings.get(form);
  // Say so for a dictionary word without a translation. Other endings are not words.
  known??=new Set([...lists.builtin,...lists.large].map(x=>x.toLowerCase()));
  return known.has(word)?'без перекладу':'';
}
function translateCard(card){
  const meaning=language==='uk'?meaningOf(card.dataset.ending):'';
  const note=card.querySelector('.meaning');
  note.textContent=meaning&&'('+meaning+')';
  note.title=meaning;
  const reveal=card.querySelector('.reveal');
  const copyButton=card.querySelector('.copy');
  const multisig='multisig' in card.dataset;
  const label=tr((reveal.getAttribute('aria-expanded')==='true'?'hide':'show')+(multisig?'State':''));
  reveal.title=label;
  reveal.setAttribute('aria-label',label);
  copyButton.textContent=tr(multisig&&copyButton.dataset.state==='copy'?'copyLink':copyButton.dataset.state);
  for(const part of card.querySelectorAll('[data-text]')) part.textContent=tr(part.dataset.text);
  const activate=card.querySelector('.activate');
  if(activate){activate.title=tr('activate');activate.setAttribute('aria-label',tr('activate'))}
  if(card.querySelector('a').hasAttribute('href')) card.querySelector('a').title=tr('open');
}
function renderTabs(){
  $('emptyNote').hidden=results.length>0;
  showStore();
  $('resultTabs').hidden=!results.length;
  const totals=new Map([['all',results.length]]);
  for(const hit of results){
    const name=groupOf(hit.wallet);
    totals.set(name,(totals.get(name)||0)+1);
  }
  const names=['all',...groups].filter(name=>totals.has(name));
  // Reuse the buttons so live updates keep keyboard focus and pending clicks.
  if([...$('resultTabs').children].map(b=>b.dataset.name).join()!==names.join()){
    $('resultTabs').replaceChildren(...names.map(name=>{
      const button=document.createElement('button');
      button.dataset.name=name;
      if(name!=='all') button.append(logo(name));
      button.append('');
      button.onclick=()=>{activeTab=name;page=0;render()};
      return button;
    }));
  }
  for(const button of $('resultTabs').children){
    const name=button.dataset.name;
    button.setAttribute('aria-pressed',String(name===activeTab));
    button.lastChild.textContent=(name==='all'?tr('all'):display(name))+' · '+fmt(totals.get(name));
  }
}
function showWords(){
  const words=[...new Set(results.map(hit=>hit.ending.replace(/^[_-]+|[_-]+$/g,'').toLowerCase()).filter(Boolean))].sort();
  $('wordCount').textContent=fmt(words.length);
  const text=words.join(', ');
  // Writing the same text again would drop the reader's selection.
  if($('wordList').value!==text) $('wordList').value=text;
}
function multisigDetails(hit){
  const row=(key,...values)=>{
    const line=document.createElement('div'),name=document.createElement('small');
    name.dataset.text=key;
    line.append(name,...values.map(value=>{
      const code=document.createElement('code');
      code.textContent=value;
      return code;
    }));
    return line;
  };
  return [row('signatures',hit.threshold+' / '+hit.signers.length),row('signers',...hit.signers),row('firstOrder',hit.firstOrderId)];
}
function render() {
  renderTabs();
  showWords();
  // The ending without its leading _ or -, in either case.
  const bare=text=>text.trim().replace(/^[_-]+/,'').toLowerCase();
  const query=bare($('find').value);
  const visible=results.map((hit,i)=>i).filter(i=>(activeTab==='all'||groupOf(results[i].wallet)===activeTab)&&bare(results[i].ending).includes(query));
  page=Math.max(0,Math.min(page,Math.ceil(visible.length/10)-1));
  $('findBox').hidden=!results.length;
  $('findCount').textContent=query?fmt(visible.length):'';
  $('findCount').title=query?tr('findCount')+' '+fmt(visible.length):'';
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
    <a target="_blank" rel="noopener noreferrer"><span></span><strong></strong><em class="meaning"></em></a>
    <div class="phrase" hidden></div>`;
    card.querySelector('b').textContent='#'+String(visible[index]+1).padStart(3,'0');
    card.querySelector('.wallet-icon use').setAttribute('href','#logo-'+hit.wallet);
    const multisig=hit.wallet==='Multisig';
    if(multisig) card.dataset.multisig='';
    if(networks[hit.wallet]||multisig){
      card.querySelector('.wallet-icon').replaceWith(logo(multisig?'TON':hit.wallet));
      card.querySelector('.match-head span').dataset.network=hit.wallet;
    }
    const name=document.createElement('span');
    name.textContent=display(hit.wallet);
    if(multisig) name.dataset.text='multisig';
    card.querySelector('.match-head span').append(name);
    const link=card.querySelector('a');
    const explorer=(networks[hit.wallet]||networks.TON).explorer;
    if(explorer) link.href=explorer+hit.address;
    link.firstChild.textContent=hit.address.slice(0,-hit.ending.length);
    link.querySelector('strong').textContent=hit.ending;
    card.dataset.ending=hit.ending;
    const reveal=card.querySelector('.reveal');
    const phrase=card.querySelector('.phrase');
    reveal.onclick=()=>{
      phrase.hidden=!phrase.hidden;
      reveal.setAttribute('aria-expanded',String(!phrase.hidden));
      phrase.replaceChildren();
      if(!phrase.hidden&&multisig) phrase.append(...multisigDetails(hit));
      else if(!phrase.hidden) for(const line of hit.phrase.match(/(?:\S+\s*){12}/g)){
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
        await navigator.clipboard.writeText(multisig?hit.deployLink:hit.phrase);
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
    if(activatable.includes(hit.wallet)){
      const button=document.createElement('button');
      button.className='activate';
      button.innerHTML='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>';
      button.onclick=()=>{showView('activator');chooseWallet(hit)};
      card.querySelector('.copy').before(button);
    }
    translateCard(card);
    $('list').append(card);
  }
  $('pages').hidden=visible.length<=10;
  $('page').textContent=(page+1)+' / '+Math.ceil(visible.length/10);
  $('prev').disabled=!page;
  $('next').disabled=end<=10;
}
$('find').oninput=()=>{page=0;render()};
// The field opens from the magnifier. Closing it also removes the filter.
function openFind(open){
  $('find').hidden=!open;
  $('findBox').classList.toggle('open',open);
  $('findButton').setAttribute('aria-expanded',String(open));
  nameFind();
  if(open) return $('find').focus();
  if($('find').value){$('find').value='';page=0;render()}
}
function nameFind(){
  const label=tr($('find').hidden?'findOpen':'findClose');
  $('findButton').title=label;
  $('findButton').setAttribute('aria-label',label);
  $('find').placeholder=tr('findHint');
  $('find').setAttribute('aria-label',tr('findOpen'));
}
$('findButton').onclick=()=>openFind($('find').hidden);
$('find').onkeydown=e=>{
  if(e.key!=='Escape') return;
  openFind(false);
  $('findButton').focus();
};
$('prev').onclick=()=>{page--;render()};
$('next').onclick=()=>{page++;render()};
// Saving in the browser is off until the button is pressed. Wallets go to localStorage, which is
// never sent with requests, unlike cookies. Each has its own entry, so tabs cannot overwrite each other's.
const walletKey='ton.wallet.',keepKey='ton.keep';
let keeping=false,storeError=false,storedCount=0,storedUpTo=0;
const storedKeys=()=>Object.keys(localStorage).filter(key=>key.startsWith(walletKey));
function readStore(){
  const saved=[];
  for(const key of storedKeys()) try {
    const {time,row}=JSON.parse(localStorage.getItem(key));
    if([row.address,row.ending,row.wallet].every(x=>typeof x==='string')&&row.address.endsWith(row.ending)
      &&(row.wallet==='Multisig'?Array.isArray(row.signers)&&typeof row.deployLink==='string':typeof row.phrase==='string')) saved.push({time,row});
  } catch {}
  return saved.sort((a,b)=>a.time-b.time).map(x=>x.row);
}
function showStore(){
  try {storedCount=storedKeys().length} catch {}
  $('keep').textContent=tr(keeping?'keepOn':'keep');
  $('keep').disabled=keeping;
  $('forget').hidden=!keeping&&!storedCount;
  const saved=keeping||storedCount;
  $('keepNote').hidden=!saved&&!storeError&&!results.length;
  $('keepNote').textContent=storeError?tr('keepFailed'):saved?tr('savedCount')+' '+fmt(storedCount)+' · '+tr('keepNote'):tr('tabNote');
  $('keepNote').classList.toggle('failed',storeError);
}
function store(){
  if(!keeping||storedUpTo===results.length) return;
  try {
    if(localStorage.getItem(keepKey)!=='1') return forgotten();
    for(;storedUpTo<results.length;storedUpTo++){
      const row=results[storedUpTo],key=walletKey+row.address;
      if(localStorage.getItem(key)===null) localStorage.setItem(key,JSON.stringify({time:Date.now()+storedUpTo/1e6,row}));
    }
    storeError=false;
  } catch {storeError=true}
  showStore();
}
function startKeeping(){
  keeping=true;
  storedUpTo=0;
  store();
  showStore();
}
$('keep').onclick=()=>{
  try {localStorage.setItem(keepKey,'1')} catch {storeError=true;return showStore()}
  startKeeping();
};
$('forget').onclick=()=>{
  if(!confirm(tr('forgetAsk').replace('#',fmt(storedCount)))) return;
  try {
    localStorage.removeItem(keepKey);
    for(const key of storedKeys()) localStorage.removeItem(key);
  } catch {}
  forgotten();
};
function forgotten(){
  keeping=storeError=false;
  showStore();
}
let recount;
addEventListener('storage',e=>{
  if(e.key===null||e.key===keepKey&&e.newValue===null) forgotten();
  else if(e.key===keepKey) startKeeping();
  else if(e.key.startsWith(walletKey)){clearTimeout(recount);recount=setTimeout(showStore,100)}
});
addEventListener('pagehide',store);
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
  if(!pending) return;
  showWords();
  if(page || $('list').querySelector('[aria-expanded="true"],button:disabled')) renderTabs();
  else render();
}
function stop(error='') {
  for(const w of workers.splice(0)) w.terminate();
  clearInterval(timer);
  estimate();
  for(const c of controls) c.disabled=false;

  statusKey=error?'error':'stopped';
  errorKey=error;
  showStatus();
  $('total').textContent=fmt(attempts);
  $('rate').textContent='0';
  $('toggle').className='';

  render();
}
function failed(){stop('failed')}
// The thread limit covers the whole browser: a search started in one tab stops the others.
// Their matches stay in place.
const tabs=typeof BroadcastChannel==='function'?new BroadcastChannel('ton.search'):null;
if(tabs) tabs.onmessage=()=>{
  if(!workers.length) return;
  stop();
  statusKey='otherTab';
  showStatus();
};
// After a reload, continue past the saved matches of the same multisig.
function firstFree({signers,threshold}){
  const same=results.filter(x=>x.wallet==='Multisig'&&x.threshold===threshold&&x.signers.map(parseAddress).join()===signers.join());
  return same.reduce((max,x)=>Math.max(max,Number(x.firstOrderId)||0),0)+1;
}
$('toggle').onclick=()=>{
  if(workers.length) return stop();
  asked=true;
  configure();
  if(errorKey==='blank') $('suffix').focus();
  if(['noSigners','badSigner','sameSigner','manySigners'].includes(errorKey)) $('signers').focus();
  if(errorKey==='threshold') $('threshold').focus();
  if(errorKey) return;
  const mode=caseMode();
  $('eta').textContent='—';
  engine='';
  startProbability();
  for(const c of controls) c.disabled=true;
  gpuActive=false;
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
  tabs?.postMessage('start');
  try {
    if(!crypto.subtle) return failed();
    const threads=Number($('threads').value);
    const multisig=multisigChosen()&&{config:{signers:signerList().map(parseAddress),threshold:Number($('threshold').value)},
      bounceable:choice('form')==='EQ',step:threads};
    if(multisig){
      // The same search always goes over the same numbers, so a repeat run continues after the last one.
      const key=JSON.stringify([multisig.config,multisig.bounceable,mode,targets]);
      if(key!==lastMultisig.key) lastMultisig={key,next:firstFree(multisig.config)};
      multisig.start=lastMultisig.next;
    }
    // The GPU worker checks addresses on a processor core, so it takes one of the chosen threads.
    const useGpu=!multisig&&$('gpu').checked;
    const launch=(i,gpu)=>{
      const w=new Worker(workerURL);
      workers.push(w);
      function workerFailed(){
        if(!workers.includes(w)) return;
        if(!gpu) return failed();
        workers.splice(workers.indexOf(w),1);
        w.terminate();
        gpuActive=false;
        launch(i,false);
        showStatus();
      }
      w.onerror=workerFailed;
      w.onmessage=({data})=>{
        if(!workers.includes(w)) return;
        if(data.error) return workerFailed();
        if(data.engine){
          if(gpu&&threads>1) gpuActive=true;
          else engine=data.engine;
          showStatus();
          return;
        }
        attempts+=data.attempts;
        if(data.next>lastMultisig.next) lastMultisig.next=data.next;
        for(const hit of data.hits){
          if(trackTargets){
            const seen=done[hit.wallet];
            if(hit.matches.every(x=>seen.has(x))) continue;
            for(const x of hit.matches){
              if(seen.has(x)) continue;
              dropTarget(hit.wallet,x);
              seen.add(x);
            }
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
          store();
          if(trackTargets) sumProbability();
          progress();
        }
        const complete=trackTargets && kinds.every(kind=>done[kind].size===targets[kind].length);
        if(runMatches===matchLimit || complete){
          stop();
          statusKey=runMatches===matchLimit?'capped':'complete';
          showStatus();
        }
      };
      w.postMessage({gpu,kinds,mode,targets,trackTargets,multisig:multisig&&{...multisig,index:i}});
    };
    for(let i=0;i<threads;i++) launch(i,useGpu&&i===threads-1);
  } catch {failed()}
};
// Activator: takes matches from this tab or a saved export and builds the activating transfer.
let chosen=null,prepared=null,activationState='',copyState='copyActivation';
function showView(view){
  for(const part of document.querySelectorAll('[data-view]')) part.hidden=part.dataset.view!==view;
  $('searchTab').setAttribute('aria-selected',String(view==='search'));
  $('activatorTab').setAttribute('aria-selected',String(view==='activator'));
  $('wordsTab').setAttribute('aria-selected',String(view==='words'));
  if(view==='words') showWords();
  if(view==='activator') renderActivation();
}
const activationRows=()=>[...results.filter(x=>activatable.includes(x.wallet))];
let offered=[];
function deposit(){
  const text=$('deposit').value.trim().replace(',','.');
  if(!/^\d{1,4}(\.\d{1,9})?$/.test(text)) return 0;
  const [whole,part='']=text.split('.');
  const nanotons=Number(whole)*1e9+Number(part.padEnd(9,'0'));
  return nanotons>=5e7&&nanotons<=1e12?nanotons:0;
}
const senderKey='ton.sender';
try {$('sender').value=localStorage.getItem(senderKey)??'ton://'} catch {}
if(!$('sender').value) $('sender').value='ton://';
$('sender').onchange=()=>{
  try {localStorage.setItem(senderKey,$('sender').value)} catch {}
  renderActivation();
};
const activationLink=()=>prepared.link(deposit()).replace('ton://',$('sender').value);
// Numbered steps for a multisig, one sentence for the other types.
function showActivationInfo(){
  const multisig=chosen.wallet==='Multisig';
  $('activationInfo').hidden=multisig;
  $('activationSteps').hidden=!multisig;
  $('activationInfo').textContent=multisig?'':tr('info'+chosen.wallet);
  if(!multisig) return $('activationSteps').replaceChildren();
  $('activationSteps').replaceChildren(...[1,2,3,4,5].map(n=>{
    const item=document.createElement('li');
    item.textContent=tr('step'+n).replace('#',n===3?chosen.threshold+' / '+chosen.signers?.length:chosen.firstOrderId);
    const [before,after]=item.textContent.split('multisig.ton.org');
    if(after!==undefined){
      const link=Object.assign(document.createElement('a'),{href:'https://multisig.ton.org/',target:'_blank',rel:'noopener noreferrer',textContent:'multisig.ton.org'});
      item.replaceChildren(before,link,after);
    }
    return item;
  }));
}
function renderActivation(){
  offered=activationRows();
  const known=new Set();
  offered=offered.filter(x=>!known.has(x.address)&&known.add(x.address));
  const first=new Option(tr(offered.length?'chooseWallet':'noWallets'),'');
  $('wallets').replaceChildren(first,...offered.map((x,i)=>new Option(display(x.wallet)+' · '+x.address.slice(0,6)+'…'+x.address.slice(-10),i)));
  $('wallets').disabled=!offered.length;
  const index=offered.findIndex(x=>x.address===chosen?.address);
  $('wallets').value=index<0?'':index;
  $('activation').hidden=!chosen;
  if(!chosen) return;
  $('activationAddress').textContent=chosen.address;
  $('activationCheck').textContent=tr(activationState);
  $('activationCheck').dataset.state=activationState;
  $('activationReady').hidden=!prepared;
  if(!prepared) return;
  showActivationInfo();
  $('activationExplorer').href=networks.TON.explorer+chosen.address;
  $('copyActivation').textContent=tr(copyState);
  const ready=deposit()>0;
  $('depositError').textContent=ready?'':tr('badDeposit');
  $('copyActivation').disabled=!ready;
  if(ready) $('activate').href=activationLink();
  else $('activate').removeAttribute('href');
}
async function chooseWallet(row){
  chosen=row;
  prepared=null;
  activationState='checking';
  renderActivation();
  let next=null;
  try {next=await prepare(row)} catch {}
  if(chosen!==row) return;
  prepared=next;
  activationState=next?'verified':'mismatch';
  renderActivation();
}
$('searchTab').onclick=()=>showView('search');
$('activatorTab').onclick=()=>showView('activator');
$('wordsTab').onclick=()=>showView('words');
$('wallets').onchange=()=>{
  const row=offered[$('wallets').value];
  if(row) chooseWallet(row);
  else {chosen=prepared=null;renderActivation()}
};
$('deposit').oninput=renderActivation;
// The WalletTg request expires, so the link is rebuilt at the moment of use.
$('activate').onclick=()=>{if(prepared&&deposit()) $('activate').href=activationLink()};
$('copyActivation').onclick=async()=>{
  try {
    await navigator.clipboard.writeText(activationLink());
    copyState='copied';
  } catch {copyState='denied'}
  $('copyActivation').textContent=tr(copyState);
  setTimeout(()=>{copyState='copyActivation';$('copyActivation').textContent=tr(copyState)},1800);
};
const hints={
  chain:['Check multiple networks to test the same phrase on each. EVM counts once.','Виберіть кілька мереж для перевірки однієї фрази. EVM рахується один раз.'],
  wallet:['Telegram: 12 + 12 words, activated in the Activator tab. W5R1: 12 words. Multisig: several people approve each transfer, searched on its own.','Телеграм: 12 + 12 слів, активація у вкладці «Активатор». W5R1: 12 слів. Мультисиг: переказ підтверджують кілька людей, шукається окремо.'],
  form:['Two spellings of one account with different endings. Explorers and multisig.ton.org show contracts as EQ.','Два записи одного рахунку з різними закінченнями. Оглядачі та multisig.ton.org показують контракти як EQ.'],
  suffix:['Enter one ending for continuous search, or up to ten for one match per target. Separate them with commas, spaces or new lines.', 'Одне закінчення запускає безперервний пошук, список до десяти дає по збігу на ціль. Розділяйте їх комами, пробілами або новими рядками.'],
  mode:['As entered matches exactly. Any case includes mixed letters. Lowercase or uppercase accepts both solid variants.','Точний режим враховує регістр. Будь-який допускає змішані літери. Малі або великі приймає обидва однорідні варіанти.'],
  source:['english.txt holds common words. ENABLE is a large dictionary with rarer words. Your own TXT is read locally and duplicates count once.', 'english.txt містить поширені слова. ENABLE — великий словник із рідкісними словами. Власний TXT читається на пристрої, повтори рахуються один раз.'],
  minimum:['Minimum length of an entry, excluding a leading _ or -.', 'Найменша довжина запису без початкового _ або -.'],
  prefix:['Puts _ or - before the word in TON addresses only. Other networks search for the word itself.', 'Ставить _ або - перед словом лише в адресах TON. Інші мережі шукають саме слово.'],
  threads:['How many processor threads the search takes, including the one that serves the GPU. Starting a search stops one running in another tab of this site.', 'Скільки потоків процесора займе пошук, разом із тим, що обслуговує відеокарту. Новий пошук зупиняє пошук в іншій вкладці цього сайту.'],
  gpu:['Speeds up search with your graphics card. Turn it off if the device heats up or the screen lags. If the GPU fails, search continues on the CPU.', 'Прискорює пошук відеокартою. Вимкніть, якщо пристрій гріється або екран гальмує. Якщо відеокарта не спрацює, пошук триватиме на процесорі.'],
  eta:['Based on your current speed. A match may come sooner or later.','Оцінка за поточною швидкістю. Збіг може з’явитися раніше або пізніше.'],
  run:['Search stops after 500 matches per run or when all list targets are found.','Пошук зупиниться після 500 збігів за запуск або коли знайдено всі цілі списку.'],
  tabs:['Search your own list or the English word list.','Шукайте за власним списком або англійським словником.'],
  save:['Save JSONL downloads all matches with plaintext recovery phrases. Keeping them in the browser also stores the phrases as plain text: do not use it on a shared computer, and keep a JSONL copy because browser data can be cleared. Addresses marked ↗ open in a public explorer, which receives the address. History may be empty before activation.', '«Зберегти JSONL» завантажує всі збіги разом із відкритими фразами. Збереження в браузері теж тримає фрази відкритим текстом: не вмикайте його на спільному комп’ютері й майте копію JSONL, бо дані браузера можуть бути стерті. Адреси зі стрілкою ↗ відкриваються в оглядачі, і він отримує адресу. До активації історія може бути порожньою.']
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
translate();
for(const id of Object.keys(hints)){
  const target=document.querySelector('[data-hint="'+id+'"],label[for="'+id+'"]') || (id==='gpu'?$('gpu').parentNode:$(id));
  const wrap=document.createElement('div');
  wrap.className='hint-wrap';
  if(id==='tabs') wrap.classList.add('tab-help');
  target.before(wrap);
  const button=document.createElement('button');
  button.className='info';
  button.textContent='i';
  button.setAttribute('aria-label','Info');
  wrap.append(target,button);
  if(['wallet','prefix','mode'].includes(id)){
    const coins=document.createElement('span');
    coins.className='coins';
    coins.dataset.field=id;
    coins.setAttribute('role','img');
    button.before(coins);
  }
  button.onpointerenter=e=>{if(e.pointerType==='mouse')showHint(button,id)};
  button.onpointerleave=e=>{if(e.pointerType==='mouse')hideHint()};
  button.onfocus=()=>{if(button.matches(':focus-visible'))showHint(button,id)};
  button.onblur=hideHint;
  button.onclick=()=>showHint(button,id);
}
showIcons(selection());
document.addEventListener('pointerdown',e=>{if(e.target!==currentHint)hideHint()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')hideHint()});
window.addEventListener('scroll',hideHint);
window.addEventListener('resize',hideHint);
try {
  results.push(...readStore());
  storedUpTo=results.length;
  keeping=localStorage.getItem(keepKey)==='1';
} catch {}
showStore();
if(results.length) render();
