// Endereço do código do sorteio (Apps Script da planilha). Usado pelo site e pelo painel.
const SORTEIO_URL='https://script.google.com/macros/s/AKfycbz6JVeBdqXqy2bBegB6tmQ870NZpOpE0q-0g01GqaBIzrU01DBRsvYoRFAqxLdVR360/exec';
const sorteioLimpo=e=>({modo:['inscricoes','vencedores'].includes(e?.modo)?e.modo:'normal',mes:String(e?.mes||''),frase:String(e?.frase||''),nomes:Array.isArray(e?.nomes)?e.nomes.map(String):[]});
async function sorteioApi(corpo){
  if(!SORTEIO_URL)throw new Error('O sorteio ainda não foi ligado à planilha.');
  // text/plain evita a verificação prévia do navegador, que o Google não responde.
  let r;try{r=await fetch(SORTEIO_URL,corpo?{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(corpo)}:{})}catch{throw new Error('Não consegui falar com a planilha. Confira sua internet e tente de novo.')}
  let d;try{d=await r.json()}catch{throw new Error('A planilha não respondeu direito. Tente de novo em instantes.')}
  if(d.erro)throw new Error(d.erro);return d}
// Monta a faixa do site. O botão de inscrição existe sempre; só o visual muda.
function sorteioFaixa(e,abrir){
  const el=(t,c,x)=>{const n=document.createElement(t);if(c)n.className=c;if(x!=null)n.textContent=x;return n};
  if(e.modo!=='vencedores'){const destaque=e.modo==='inscricoes',b=el('button','sorteio '+(destaque?'aberto':'normal'));b.type='button';b.onclick=abrir;
    const t=el('span','st');const h=el('strong','','Sorteio mensal ');h.append(el('em','','(3 sorteios de 100 TCC)'));
    t.append(h,el('span','',destaque?e.frase:'E às vezes tem algo a mais. Acompanhe no Discord!'));b.append(t,el('span','cta','Quero participar'));return b}
  const d=el('section','sorteio fim');
  d.append(el('h2','','Vencedores do sorteio de '+e.mes));const u=el('ul');for(const n of e.nomes)u.append(el('li','',n));
  const b=el('button','cta','Participar do próximo');b.type='button';b.onclick=abrir;
  d.append(u,el('p','','Parabéns!'),b);return d}
