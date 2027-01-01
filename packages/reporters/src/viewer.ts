export const controls = `
const all=s=>Array.from(document.querySelectorAll(s));
const rows=all('.row'), panels=all('article'), filters=all('[data-filter]');
const search=document.querySelector('input');
let status='', current=0;
function show(index){
  current=index;
  rows.forEach((row,i)=>row.setAttribute('aria-pressed',String(i===index)));
  panels.forEach((panel,i)=>panel.hidden=i!==index);
  document.querySelector('#empty').hidden=index!==-1;
}
function refresh(){
  const term=search.value.trim().toLowerCase();
  const exact=!!term&&rows.some(b=>(b.dataset.id||'').toLowerCase()===term);
  filters.forEach(b=>b.setAttribute('aria-pressed',String(status===b.dataset.filter)));
  rows.forEach((b,i)=>{
    const text=(b.textContent||'').toLowerCase(), id=(b.dataset.id||'').toLowerCase();
    const matched=exact?id===term:text.includes(term)||id.includes(term);
    b.hidden=!!(status && b.dataset.status!==status)||!matched;
    // A panel can be hidden on screen just because another matching row is selected.
    panels[i].dataset.matches=String(!b.hidden);
  });
  const visible=rows.filter(b=>!b.hidden);
  document.querySelector('#matches').textContent=visible.length+' of '+rows.length+' targets';
  show(rows[current]&&!rows[current].hidden?current:rows.indexOf(visible[0]));
}
rows.forEach((b,i)=>b.onclick=()=>{
  show(i);
  if(matchMedia('(max-width: 760px)').matches) panels[i].scrollIntoView({block:'start'});
});
filters.forEach(b=>b.onclick=()=>{status=status===b.dataset.filter?'':b.dataset.filter;refresh()});
search.oninput=refresh;
document.querySelector('#reset').onclick=()=>{status='';search.value='';current=0;refresh()};
document.querySelector('#print').onclick=()=>window.print();
refresh();
`;

export const style = `
*{box-sizing:border-box} [hidden]{display:none!important}
:root{--ink:#152e2e;--muted:#536865;--line:#d8e2dd;--paper:#f4f7f5;--tone:#39536b;--wash:#e9edf4}
body{margin:0;color:var(--ink);background:var(--paper);font:15px/1.5 system-ui,sans-serif}
.wrap{max-width:1230px;width:92%;margin:auto}
header{background:#102e2c;color:white}
.bar,.brand,.heading,.context,.meta,.tools,.filters button{display:flex;align-items:center;gap:12px}
.bar{height:72px;font-size:13px;color:#c1d6d2}
.brand{font-size:22px;letter-spacing:-1px;color:white;margin-right:8px}
button,input{font:inherit;color:inherit;border:1px solid var(--line);border-radius:9px;background:white;padding:10px 14px;cursor:pointer}
button:focus-visible,input:focus-visible,summary:focus-visible{outline:3px solid #0085c1;outline-offset:2px}
.bar button{margin-left:auto;background:transparent;border-color:#567470;color:white;padding:7px 14px}
.context{margin-top:34px;font-weight:550;color:var(--muted);font-size:14px;flex-wrap:wrap}
.context span{color:var(--ink)}.context code{margin-left:auto}
code,pre{font:13px/1.55 ui-monospace,Consolas,monospace;color:var(--muted)}
h1,h2,h3,h4,p{margin:0}
h1{font-size:clamp(29px,4vw,46px);letter-spacing:-.055em;line-height:1.15;margin:10px 0}
h2{font-size:26px;letter-spacing:-.035em;line-height:1.25;margin:12px 0 5px}
.heading{flex-wrap:wrap;gap:18px}
p{color:var(--muted)}
.badge,.row span{color:var(--tone);font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase}
.badge{padding:5px 11px;border-radius:6px;background:var(--wash)}
.proven,.healthy{--tone:#116247;--wash:#ddf5e7}
.not_proven{--tone:#875009;--wash:#fff0cf}
.still_failing,.regression{--tone:#a42c39;--wash:#ffe4e5}
.inconclusive{--tone:#5c4595;--wash:#ede8ff}
.filters,.pair,.workspace{display:grid;gap:14px;grid-template-columns:repeat(4,minmax(0,1fr));margin:24px 0 14px}
.filters button{padding:14px 18px;font-weight:600;text-align:left}
.filters b{margin-left:auto;font-size:24px;font-variant-numeric:tabular-nums}
i{display:inline-block;width:10px;height:10px;flex-shrink:0;background:var(--tone);border-radius:50%}
.filters button[aria-pressed=true],.filters button:hover{background:var(--wash);border-color:var(--tone)}
.workspace{grid-template-columns:minmax(0,2fr) minmax(0,3.6fr);margin-top:18px;align-items:start}
aside,.detail,.suite{background:white;border:1px solid var(--line);border-radius:14px;overflow:hidden}
.tools{padding:18px 18px 10px;gap:6px}
input{cursor:text;background:var(--paper);width:100%;min-width:0}
.tools button{border:none;font-weight:600;color:#166854}
.meta{justify-content:space-between;text-transform:uppercase;letter-spacing:.08em;font-size:12px;font-weight:650;color:var(--muted)}
aside .meta{padding:2px 20px 12px}
.rows{max-height:530px;overflow:auto}
.row{text-align:left;border:none;border-top:1px solid var(--line);width:100%;border-radius:0;padding:15px 20px;display:grid;gap:3px;overflow-wrap:anywhere}
.row i{margin-right:7px;width:8px;height:8px}.row:hover,.tools button:hover,summary:hover{background:var(--paper)}
.row[aria-pressed=true]{background:#eff7f3;box-shadow:inset 4px 0 #14745e}
.row:focus-visible{outline-offset:-4px}
.detail{padding:28px;overflow-wrap:anywhere}
.advice{margin:20px 0;color:var(--ink);font-size:16px}
.pair{grid-template-columns:repeat(2,minmax(0,1fr));margin:20px 0}
.run{background:var(--paper);padding:18px;border-radius:10px}
.run .verdict{display:block;font-size:17px;color:var(--tone);margin:6px 0 12px}
.run code,small{display:block}small{margin-top:10px;color:var(--muted)}
details{border-top:1px solid var(--line);overflow-wrap:anywhere}
summary{padding:14px 0;cursor:pointer;font-weight:600}
.suite{padding:0 20px}.suite b{float:right;font-size:14px}
details p,.notice{margin:0 0 14px}
.notice{border-left:3px solid #ab753a;padding:8px 12px;background:#fff8ea;font-size:14px}
pre{overflow:auto;white-space:pre-wrap;max-height:265px;background:#142e2d;color:#e7fff2;padding:14px;border-radius:8px}
footer{font-size:13px;color:var(--muted);padding:12px 0 34px}
@media(max-width:950px){.filters{grid-template-columns:1fr 1fr}.workspace{grid-template-columns: minmax(0,2fr) minmax(0,3fr)}}
@media(max-width:760px){.bar{height:auto;flex-wrap:wrap;gap:5px;padding:10px 0}.bar span{order:3;width:100%}.workspace{display:block}.detail{margin-top:14px;padding:18px}.rows{max-height:235px}.context{margin-top:18px}.context code{width:100%}.filters{gap:6px;margin-top:14px}.filters button{padding:9px;gap:6px;font-size:13px}.filters b{font-size:17px}.heading{gap:5px;margin-bottom:9px}.run{padding:12px}.pair{gap:8px}.run .meta{display:block}.run .meta span{display:block}.run .verdict{font-size:15px}article{scroll-margin:15px}}
.print-id{display:none}
@media print{
  body,header,.bar,.brand,.badge,.run,.run .verdict,.notice{color:#111;background:white}
  .bar button,.filters,.tools,.rows{display:none}
  .wrap{width:100%;max-width:none;overflow-wrap:anywhere}
  .bar{height:auto;padding:6px 0;border-bottom:1px solid #555}
  .workspace,article[hidden]:not([data-matches=false]){display:block!important}
  aside,.detail,.suite{overflow:visible;border:none;padding:0}
  aside .meta{padding:0;color:#111}
  #matches::before{content:"Included in print · "}
  article{break-inside:avoid;margin:16px 0;padding-top:12px;border-top:1px solid #555}
  article:has(details[open]){break-inside:auto}
  h2,summary{break-after:avoid}
  .pair{break-inside:avoid}
  .badge,.run{border:1px solid #777}
  .print-id{display:block;margin-top:4px}
  details:not([open])>summary::after{content:" (collapsed)"}
  pre{max-height:none;overflow:visible;overflow-wrap:anywhere;color:#111;background:white;border:1px solid #777}
}
`;
