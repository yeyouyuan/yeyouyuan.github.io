(() => {
  'use strict';
  const $=s=>document.querySelector(s), all=s=>Array.from(document.querySelectorAll(s));
  const chapters=all('main > [data-chapter]'),links=all('[data-chapter-target]');
  const rail=$('#chapter-rail'),stage=$('#product-stage'),canvas=$('#product-scene'),status=$('#scene-status');
  document.documentElement.dataset.chapters='true';
  rail.hidden=false;
  const progress=$('#reading-progress'), currentLabel=$('#chapter-current');
  let current=-1,scrollFrame=0,measureFrame=0;
  let chapterTops=[],bounds=[],extent=0,entryLine=180,headerHeight=72;
  let turn=null,turnCheck=0,turnCount=0,touch=null,touchQuiet=0;
  // Measure layout only on size/content changes, not during scroll.
  function measure(){
    measureFrame=0;
    const y=window.scrollY;
    chapterTops=chapters.map(c=>c.getBoundingClientRect().top+y);
    extent=Math.max(0,(document.scrollingElement||document.documentElement).scrollHeight-innerHeight);
    headerHeight=$('.site-header').getBoundingClientRect().height;
    bounds=chapterTops.map((top,i)=>{
      const start=Math.min(extent,Math.max(0,Math.round(top-headerHeight)));
      // Entire visible chapter belongs to its page. A tall page has a real native
      // scroll range, including its expanded sections. Last page includes FAQ/footer.
      const end=i===chapterTops.length-1?extent:Math.max(start,Math.min(extent,Math.round(chapterTops[i+1]-innerHeight)));
      return {start,end};
    });
    entryLine=Math.max(105,Math.min(265,innerHeight*.34));
    queueScroll();
  }
  function updateActive(index){
    if(index===current)return;
    if(current>=0){chapters[current].classList.remove('chapter-current');links[current].removeAttribute('aria-current')}
    current=index;currentLabel.textContent=String(index+1).padStart(2,'0');
    chapters[index].classList.add('chapter-current');links[index].setAttribute('aria-current','location');
  }
  function scrollState(){
    scrollFrame=0;
    const y=Math.max(0,window.scrollY),line=y+entryLine;
    monitorTouchScroll(y);
    // During a page transition the rail shows the intended destination, not the
    // intermediate sections crossed by browser smooth scrolling.
    if(!turn){
      let index=0;for(let i=1;i<chapterTops.length;i++){if(line>=chapterTops[i])index=i;else break}
      if(current>=0&&index===current+1&&line<chapterTops[index]+14)index=current;
      if(current>0&&index===current-1&&line>chapterTops[current]-14)index=current;
      updateActive(index);
    }
    progress.style.transform='scaleX('+(extent?Math.max(0,Math.min(1,y/extent)):0)+')';
  }
  function queueScroll(){if(!scrollFrame)scrollFrame=requestAnimationFrame(scrollState)}
  function queueMeasure(){if(!measureFrame)measureFrame=requestAnimationFrame(measure)}
  window.addEventListener('scroll',queueScroll,{passive:true});
  window.addEventListener('resize',queueMeasure,{passive:true});
  // Content can expand (FAQ, full update log, workflow panels) without a viewport resize.
  if('ResizeObserver' in window){const geometry=new ResizeObserver(queueMeasure);geometry.observe(document.body);chapters.forEach(c=>geometry.observe(c))}
  document.addEventListener('toggle',queueMeasure,true);
  document.fonts?.ready.then(queueMeasure);
  chapters.forEach((chapter,i)=>{if(i===0||i===chapters.length-1)return;const next=chapters[i+1],holder=document.createElement('div'),a=document.createElement('a');holder.className='chapter-next-holder';a.className='chapter-next';a.href='#'+next.id;a.textContent='下一章 · '+next.dataset.chapter;const mark=document.createElementNS('http://www.w3.org/2000/svg','svg');mark.setAttribute('viewBox','0 0 24 24');mark.setAttribute('fill','none');mark.setAttribute('stroke','currentColor');mark.setAttribute('stroke-width','1.8');const path=document.createElementNS(mark.namespaceURI,'path');path.setAttribute('d','M12 4v15m-5-5 5 5 5-5');mark.append(path);a.append(mark);holder.append(a);(chapter.querySelector(':scope > .shell.section')||chapter).append(holder)});
  measure();
  // Page turns are a gesture transaction, not CSS snap. A gesture can turn once;
  // remaining inertial wheel events are consumed until the gesture has gone quiet.
  const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const EPS=3,WHEEL_THRESHOLD=82,QUIET_MS=280,TOUCH_THRESHOLD=66,TOUCH_EDGE_GUARD=140;
  let wheel={dir:0,sum:0,reverse:0,last:0,locked:false,timer:0};
  document.documentElement.dataset.pageTurning='true';
  document.documentElement.dataset.turnCount='0';
  document.documentElement.dataset.turnState='idle';
  function locate(y=window.scrollY){
    if(!bounds.length)return 0;
    for(let i=0;i<bounds.length-1;i++){
      if(y<=bounds[i].end+EPS)return i;
      if(y<bounds[i+1].start-EPS)return y-bounds[i].end<bounds[i+1].start-y?i:i+1;
    }
    return bounds.length-1;
  }
  function resetWheel(){
    clearTimeout(wheel.timer);
    wheel={dir:0,sum:0,reverse:0,last:0,locked:false,timer:0};
  }
  function quietWheel(){
    clearTimeout(wheel.timer);
    wheel.timer=setTimeout(()=>{
      if(performance.now()-wheel.last>=QUIET_MS&&!turn)resetWheel();
      else if(wheel.locked)quietWheel();
    },QUIET_MS+16);
  }
  function clearTouch(){
    clearTimeout(touchQuiet);touchQuiet=0;touch=null;
  }
  function touchQuietWait(){
    clearTimeout(touchQuiet);
    // If the browser owns a long-page pan, wait out its real kinetic tail
    // before entering the next page; an in-flight smooth scroll must not fight
    // the finger or the inertia. Claimed short-page swipes turn immediately.
    touchQuiet=setTimeout(()=>{
      if(!touch||touch.active||turn)return;
      if(touch.pending&&!touch.turned){touch.turned=true;outward(touch.index,touch.dir,'touch')}
      else clearTouch();
    },165);
  }
  function markIdle(){
    document.documentElement.dataset.turnState='idle';
    if(wheel.locked&&performance.now()-wheel.last>=QUIET_MS)resetWheel();
    if(touch&&!touch.active)touchQuietWait();
  }
  function finishTurn(){
    if(!turn)return;
    const item=turn;turn=null;cancelAnimationFrame(turnCheck);turnCheck=0;
    markIdle();queueScroll();
    if(item.focus){const el=chapters[item.index];el.setAttribute('tabindex','-1');el.focus({preventScroll:true});}
  }
  function waitTurn(t){
    if(!turn)return;
    if(Math.abs(window.scrollY-turn.target)<=2)turn.stable++;
    else turn.stable=0;
    if(turn.stable>=2||t-turn.began>1800){finishTurn();return}
    turnCheck=requestAnimationFrame(waitTurn);
  }
  function goTo(index,edge='start',{focus=false,source='gesture'}={}){
    if(index<0||index>=bounds.length)return false;
    if(turn){if(source==='wheel'||source==='touch')return false;finishTurn()}
    const target=Math.max(0,Math.min(extent,bounds[index][edge]));
    if(Math.abs(target-window.scrollY)<=2){updateActive(index);markIdle();return false}
    turnCount++;document.documentElement.dataset.turnCount=String(turnCount);
    document.documentElement.dataset.turnState='turning';
    turn={index,target,focus,began:performance.now(),stable:0};
    updateActive(index);
    window.scrollTo({top:target,behavior:reduceMotion.matches?'instant':'smooth'});
    turnCheck=requestAnimationFrame(waitTurn);return true;
  }
  function outward(index,dir,source){
    // Previous tall page is entered at its bottom, so nothing is skipped.
    const next=index+dir;
    if(next<0||next>=bounds.length)return false;
    return goTo(next,dir>0?'start':'end',{source});
  }
  function fieldOf(node){return node instanceof Element?node.closest('textarea,input,select,[contenteditable="true"],[role="slider"],[role="spinbutton"]'):null}
  function editable(node){return !!fieldOf(node)}
  function protectedField(node){
    const field=fieldOf(node);
    return !!field&&(field===document.activeElement||!!field.matches('select,input[type="range"],input[type="number"],input[type="date"],[role="slider"],[role="spinbutton"],[contenteditable="true"]'));
  }
  function nestedCanScroll(node,dir){
    if(!(node instanceof Element))return false;
    // Read a nested scroll container only if the event actually started within
    // one. Ordinary document wheel events use cached chapter geometry.
    const scroller=node.closest('textarea,[data-native-scroll],.native-scroll');
    if(!scroller)return false;
    return dir>0?scroller.scrollTop+scroller.clientHeight<scroller.scrollHeight-2:scroller.scrollTop>2;
  }
  function wheelDelta(e){
    const multiplier=e.deltaMode===1?16:e.deltaMode===2?Math.max(100,innerHeight-headerHeight):1;
    return e.deltaY*multiplier;
  }
  function onWheel(e){
    if(e.ctrlKey||e.metaKey||e.shiftKey||Math.abs(e.deltaX)>Math.abs(e.deltaY)*1.15)return;
    const delta=wheelDelta(e),dir=Math.sign(delta);
    if(!dir||nestedCanScroll(e.target,dir)||protectedField(e.target))return;
    if(!bounds.length)return;
    const now=performance.now();
    if(!turn&&now-wheel.last>QUIET_MS)resetWheel();
    if(wheel.locked||turn){
      // Inertia can last hundreds of milliseconds. Never launch a second turn
      // from the same physical gesture. A deliberate opposite swipe after a
      // completed turn may begin a reversal even before the silence timeout.
      const previousDir=wheel.dir;
      if(!turn&&wheel.locked&&previousDir&&dir!==previousDir){
        wheel.reverse+=Math.abs(delta);
        if(wheel.reverse>=WHEEL_THRESHOLD){const credit=Math.max(0,wheel.reverse-Math.abs(delta));resetWheel();wheel.dir=dir;wheel.sum=credit}
        else{wheel.last=now;quietWheel();if(e.cancelable)e.preventDefault();return}
      }else{wheel.reverse=0;wheel.last=now;quietWheel();if(e.cancelable)e.preventDefault();return}
    }
    if(wheel.dir!==dir){wheel.dir=dir;wheel.sum=0}
    wheel.last=now;quietWheel();clearTouch();
    const y=Math.max(0,window.scrollY),index=locate(y),page=bounds[index];
    if(!page)return;
    const canTurn=dir>0?index<bounds.length-1:index>0;
    if(!canTurn){wheel.sum=0;return}
    const edge=dir>0?page.end:page.start;
    const remaining=dir>0?edge-y:y-edge;
    if(remaining>EPS&&Math.abs(delta)<=remaining){
      // All input stays native inside genuinely taller pages.
      wheel.sum=0;return;
    }
    if(!e.cancelable)return;
    e.preventDefault();
    // At the edge, only consume the excess, not the part that belongs to the
    // tall page. Clamp just once to a reachable boundary, never snap backwards.
    if(remaining>EPS)window.scrollTo({top:edge,behavior:'instant'});
    wheel.sum+=Math.max(0,Math.abs(delta)-Math.max(0,remaining));
    if(wheel.sum>=WHEEL_THRESHOLD){
      wheel.locked=true;wheel.sum=0;wheel.dir=dir;outward(index,dir,'wheel');quietWheel();
    }
  }
  // Cancellation is deliberately limited to outward chapter gestures; there is
  // no wheel simulation or forced repositioning inside taller content.
  window.addEventListener('wheel',onWheel,{passive:false,capture:true});
  function onTouchStart(e){
    if(e.touches.length!==1||protectedField(e.target)){clearTouch();return}
    const p=e.touches[0],y=Math.max(0,window.scrollY),index=locate(y);
    clearTouch();resetWheel();
    touch={id:p.identifier,index,startX:p.clientX,startY:p.clientY,startScroll:y,lastY:p.clientY,total:0,dir:0,claimed:false,nativePath:editable(e.target),ignored:false,turned:false,pending:false,active:true,blocked:!!turn};
  }
  function onTouchMove(e){
    const g=touch;if(!g||e.touches.length!==1)return;
    const p=Array.from(e.touches).find(x=>x.identifier===g.id);if(!p)return;
    const delta=g.startY-p.clientY,dx=Math.abs(g.startX-p.clientX);
    g.lastY=p.clientY;g.total=delta;
    if(!g.dir&&Math.abs(delta)>=4){
      if(dx>Math.abs(delta)*1.15){g.ignored=true;return}
      g.dir=Math.sign(delta);
    }
    if(g.ignored||!g.dir)return;
    if(g.blocked||g.turned){if(e.cancelable)e.preventDefault();return}
    const page=bounds[g.index],y=window.scrollY;
    if(!page)return;
    const canTurn=g.dir>0?g.index<bounds.length-1:g.index>0;
    if(!canTurn)return;
    const edge=g.dir>0?page.end:page.start;
    if(!g.claimed&&!g.nativePath){
      const remaining=g.dir>0?edge-g.startScroll:g.startScroll-edge;
      // Claim an outward swipe while it is still cancelable and within a small
      // edge region. Any remaining tall-page content moves with the finger
      // before the extra outward travel is counted towards a turn.
      if(remaining<=TOUCH_EDGE_GUARD&&e.cancelable&&!nestedCanScroll(e.target,g.dir)){
        g.claimed=true;
        g.interior=Math.max(0,remaining);
      }else g.nativePath=true;
    }
    if(!g.claimed)return;
    if(e.cancelable)e.preventDefault();
    const travel=Math.max(0,delta*g.dir);
    const desired=g.startScroll+g.dir*Math.min(travel,g.interior);
    if(Math.abs(y-desired)>1&&!turn)window.scrollTo({top:desired,behavior:'instant'});
    if(travel-g.interior>=TOUCH_THRESHOLD){g.turned=true;outward(g.index,g.dir,'touch')}
  }
  function monitorTouchScroll(y){
    const g=touch;if(!g||g.ignored||g.blocked||g.turned||turn||!g.dir||g.claimed)return;
    const page=bounds[g.index];if(!page)return;
    const exceeded=g.dir>0?y>page.end+EPS:y<page.start-EPS;
    const canTurn=g.dir>0?g.index<bounds.length-1:g.index>0;
    // Let an interior native pan and its inertia finish, then enter exactly
    // one next/previous chapter. Do not start a smooth turn under the finger.
    if(exceeded&&canTurn&&Math.abs(g.total)>=22)g.pending=true;
    if(!g.active)touchQuietWait();
  }
  function onTouchEnd(e){
    if(!touch)return;touch.active=false;
    if(touch.ignored||(!touch.dir&&!touch.turned)){clearTouch();return;}
    touchQuietWait();
  }
  document.addEventListener('touchstart',onTouchStart,{passive:true,capture:true});
  document.addEventListener('touchmove',onTouchMove,{passive:false,capture:true});
  document.addEventListener('touchend',onTouchEnd,{passive:true,capture:true});
  document.addEventListener('touchcancel',onTouchEnd,{passive:true,capture:true});
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||editable(e.target))return;
    if(e.key===' '&&e.target instanceof Element&&e.target.closest('button,a,select,summary,[role="tab"]'))return;
    const dir=e.key==='PageDown'||e.key===' '?1:e.key==='PageUp'?-1:0;
    if(!dir||!bounds.length)return;
    e.preventDefault();if(turn||e.repeat)return;
    const y=window.scrollY,index=locate(y),page=bounds[index],edge=dir>0?page.end:page.start,remaining=dir>0?edge-y:y-edge;
    resetWheel();clearTouch();
    if(remaining>EPS){const target=dir>0?Math.min(edge,y+Math.max(100,innerHeight-headerHeight-45)):Math.max(edge,y-Math.max(100,innerHeight-headerHeight-45));window.scrollTo({top:target,behavior:reduceMotion.matches?'instant':'smooth'})}
    else outward(index,dir,'keyboard');
  });
  document.addEventListener('click',e=>{
    const a=e.target instanceof Element?e.target.closest('a[href^="#"]'):null;
    if(!a||e.defaultPrevented||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
    const id=a.getAttribute('href').slice(1),index=chapters.findIndex(c=>c.id===id);
    if(index<0)return;
    e.preventDefault();resetWheel();clearTouch();
    if(location.hash!=='#'+id)history.pushState(null,'','#'+id);
    goTo(index,'start',{source:'link',focus:e.detail===0});
  });
  const previewTabs=all('[data-device-preview]');
  function showDevice(name){
    if(!['desktop','tablet'].includes(name))return;
    previewTabs.forEach(b=>{const active=b.dataset.devicePreview===name;b.setAttribute('aria-selected',String(active));b.tabIndex=active?0:-1;$('#'+b.dataset.devicePreview).hidden=!active});queueMeasure();
  }
  for(const [i,b] of previewTabs.entries()){
    b.addEventListener('click',()=>showDevice(b.dataset.devicePreview));
    b.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key))return;e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?1:1-i;showDevice(previewTabs[next].dataset.devicePreview);previewTabs[next].focus()})
  }
  function showLegacyHash(){
    const name=location.hash==='#tablet'?'tablet':location.hash==='#desktop'?'desktop':null;
    if(!name)return;
    const hidden=$('#'+name).hidden;showDevice(name);
    // A hidden legacy target cannot be scrolled to by the browser. Align once, without
    // launching a second smooth animation that would compete with native hash navigation.
    if(hidden)requestAnimationFrame(()=>$('#devices').scrollIntoView({block:'start',behavior:'instant'}));
  }
  window.addEventListener('hashchange',showLegacyHash);showLegacyHash();
  if(!['#tablet','#desktop'].includes(location.hash))showDevice('desktop');
  const modes={both:'双端视图',mobile:'手机视图',desktop:'桌面视图'};
  let mode='both', scene=null, loading=false, motionEnabled=true, started=false;
  const modeButtons=all('[data-scene-mode]');
  const toggle=document.createElement('button');toggle.id='scene-toggle';toggle.type='button';toggle.hidden=true;toggle.textContent='3D';toggle.setAttribute('aria-pressed','false');toggle.setAttribute('aria-label','开启或关闭 3D 展示');status.before(toggle);
  function chooseMode(name){
    if(!modes[name])return;
    mode=name;stage.dataset.mode=name;$('#scene-mode-label').textContent=modes[name];
    modeButtons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.sceneMode===name)));
    scene?.setMode(name);
  }
  modeButtons.forEach(b=>b.addEventListener('click',()=>chooseMode(b.dataset.sceneMode)));
  chooseMode('both');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)'), narrow=matchMedia('(max-width: 700px)');
  function eligible(){return !reduced.matches&&!narrow.matches&&!navigator.connection?.saveData&&(!navigator.deviceMemory||navigator.deviceMemory>=2)}
  function fallback(reason='实图预览'){
    stage.classList.remove('scene-ready');stage.dataset.renderer='static';canvas.hidden=true;status.textContent=reason;toggle.setAttribute('aria-pressed','false');
  }
  function stopScene(){scene?.dispose();scene=null;fallback('实图预览');}
  async function startScene(){
    if(loading||scene||!eligible()||!motionEnabled)return;
    loading=true;status.textContent='加载 3D…';toggle.hidden=false;
    try{
      const {createProductScene}=await import('./scene3d.js');
      if(!eligible()||!motionEnabled){fallback();return}
      scene=await createProductScene({stage,canvas,mode,onContextLost:()=>{scene?.dispose();scene=null;motionEnabled=false;fallback('实图预览 · 3D 不可用');}});
      if(!eligible()||!motionEnabled){stopScene();return}
      scene.setMode(mode);stage.classList.add('scene-ready');canvas.hidden=false;stage.dataset.renderer='webgl';status.textContent='Three.js 实时 3D';toggle.setAttribute('aria-pressed','true');
      scene.refresh();
    }catch(e){scene?.dispose();scene=null;motionEnabled=false;fallback('实图预览 · 3D 不可用')}
    finally{loading=false}
  }
  function syncEligibility(){
    toggle.hidden=!eligible();
    if(!eligible()){stopScene();fallback('实图预览 · 轻量模式');return}
    if(motionEnabled)startScene();
  }
  toggle.addEventListener('click',()=>{if(scene||loading){motionEnabled=false;stopScene()}else{motionEnabled=true;startScene()}});
  if(eligible()){
    toggle.hidden=false;
    // Defer GPU and module loading until the initial real screenshots have painted.
    requestAnimationFrame(()=>{if('requestIdleCallback' in window)requestIdleCallback(()=>{started=true;syncEligibility()},{timeout:700});else setTimeout(()=>{started=true;syncEligibility()},80)});
  }else fallback('实图预览 · 轻量模式');
  [reduced,narrow].forEach(q=>q.addEventListener?.('change',()=>{if(started||eligible()){started=true;syncEligibility()}}));
  window.addEventListener('pagehide',e=>{if(!e.persisted)stopScene()});
})();
