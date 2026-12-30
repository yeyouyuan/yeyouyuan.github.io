(()=>{
 const buttons=[...document.querySelectorAll('[data-history-filter]')],cards=[...document.querySelectorAll('[data-release-platform]')],count=document.querySelector('#history-count');
 const beta=document.querySelector('#test-versions');
 function filter(platform){if(beta)beta.hidden=platform==='windows';let n=0;cards.forEach(card=>{const visible=platform==='all'||card.dataset.releasePlatform===platform;card.hidden=!visible;if(visible)n++});buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.historyFilter===platform)));count.textContent=n+' 个已发布版本 · 时间为 UTC+8'}
 buttons.forEach(b=>b.addEventListener('click',()=>filter(b.dataset.historyFilter)));
 function revealHash(){const id=location.hash.slice(1);const target=document.getElementById(id);if(beta&&target&&beta.contains(target)){filter('all');beta.open=true;requestAnimationFrame(()=>target.scrollIntoView({block:'start'}))}}
 window.addEventListener('hashchange',revealHash);revealHash();
})();
