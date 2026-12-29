(()=>{
 const buttons=[...document.querySelectorAll('[data-history-filter]')],cards=[...document.querySelectorAll('[data-release-platform]')],count=document.querySelector('#history-count');
 function filter(platform){let n=0;cards.forEach(card=>{const visible=platform==='all'||card.dataset.releasePlatform===platform;card.hidden=!visible;if(visible)n++});buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.historyFilter===platform)));count.textContent=n+' 个已发布版本 · 时间为 UTC+8'}
 buttons.forEach(b=>b.addEventListener('click',()=>filter(b.dataset.historyFilter)))
})();
