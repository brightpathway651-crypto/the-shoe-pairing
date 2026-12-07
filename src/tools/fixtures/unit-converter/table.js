// Lazy fixture file: a small km→miles table, loaded only when the visitor asks for it.
export const table=t=>'<table><thead><tr><th>'+(t.km||'km')+'</th><th>'+(t.miles||'miles')+'</th></tr></thead><tbody>'+[1,5,10,21.1,42.2].map(k=>`<tr><td>${k}</td><td>${(k*0.621371).toFixed(2)}</td></tr>`).join('')+'</tbody></table>';
