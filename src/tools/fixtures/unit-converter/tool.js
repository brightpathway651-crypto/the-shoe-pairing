// Fixture module tool: converts kilometres to miles; the table helper is a lazy file loaded only on click.
const root=document.querySelector('[data-tool="unit-converter"]');
if(root){
  const t=JSON.parse(root.dataset.strings||'{}');
  const km=root.querySelector('#km'),mi=root.querySelector('#mi'),out=root.querySelector('[data-table]');
  root.querySelector('[data-label="input"]').textContent=t.input||'Kilometres';
  root.querySelector('[data-tool-form]').addEventListener('submit',e=>e.preventDefault());
  const run=()=>{const v=parseFloat(km.value);mi.textContent=Number.isFinite(v)?`${(v*0.621371).toFixed(2)} ${t.miles||'miles'}`:(t.invalid||'Enter a number')};
  km.addEventListener('input',run);run();
  root.querySelector('[data-action="table"]').addEventListener('click',async()=>{
    const {table}=await import(new URL('./table.js',import.meta.url));
    out.innerHTML=table(t);out.hidden=false;
  });
}
