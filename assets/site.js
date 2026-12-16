document.documentElement.classList.add('js');
const toggle=document.querySelector('[data-menu]');
const nav=document.querySelector('#site-nav');
if(toggle&&nav){
  function close(){nav.classList.remove('open');toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','Open navigation');}
  toggle.addEventListener('click',()=>{const open=nav.classList.toggle('open');toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',open?'Close navigation':'Open navigation');});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&nav.classList.contains('open')){close();toggle.focus();}});
  nav.addEventListener('click',event=>{if(event.target.closest('a'))close();});
  window.matchMedia('(min-width: 761px)').addEventListener('change',event=>{if(event.matches)close();});
}
const service=document.querySelector('#service');
if(service){const selected=new URLSearchParams(location.search).get('service');if(selected&&Array.from(service.options).some(option=>option.value===selected))service.value=selected;}
