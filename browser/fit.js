// Compatibility of an ending with an address alphabet, and the closest ending that fits.
const lookalikes={0:'o',1:'li',b:'8',g:'9',i:'1l',l:'1',o:'0',s:'5',t:'7',z:'2'};
const swap=c=>c===c.toLowerCase()?c.toUpperCase():c.toLowerCase();
const fits=(text,alphabet)=>[...text].every(c=>alphabet.has(c));

// Returns the ending itself when it already fits, or '' when nothing close does.
export function adapt(text,alphabet){
  if(fits(text,alphabet)) return text;
  const plain=text.replace(/[_-]/g,c=>alphabet.has(c)?c:'');
  for(const whole of [plain,plain.toLowerCase(),plain.toUpperCase()]){
    if(whole && fits(whole,alphabet)) return whole;
  }
  let result='';
  for(const c of plain){
    const next=[c,swap(c),...(lookalikes[c.toLowerCase()]||'')].find(x=>alphabet.has(x));
    if(!next) return '';
    result+=next;
  }
  return result;
}

// Sorts the characters that do not fit: symbols, wrong letter case, or absent in any case.
export function problems(text,alphabet,found={symbol:new Set(),letterCase:new Set(),absent:new Set()}){
  for(const c of text){
    if(alphabet.has(c)) continue;
    if(c==='_'||c==='-') found.symbol.add(c);
    else if(alphabet.has(swap(c))) found.letterCase.add(c);
    else found.absent.add(c);
  }
  return found;
}
