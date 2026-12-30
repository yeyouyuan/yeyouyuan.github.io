(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const steps = [...document.querySelectorAll('[data-demo-step]')], panels = [...document.querySelectorAll('[data-demo-panel]')];
  const stages = [
    ['先记下来','收件箱','demo-capture.webp','实际 RN Web 运行截图：速记页面'],
    ['安排一项可执行的事','新建待办','demo-new-task.webp','实际 RN Web 运行截图：新建待办'],
    ['一步一步推进','进行中','demo-tasks.webp','实际 RN Web 运行截图：任务清单'],
    ['工作完成，有据可查','工作记录','demo-record.webp','实际 RN Web 运行截图：收件箱全文与原始反馈']
  ];
  let furthest = 0, stage = 0;
  let note = '', name = '', project = '', due = '', result = '';
  const noteInput=$('demo-note'), taskInput=$('demo-task'), dateInput=$('demo-date'), range=$('demo-range');
  const message = x => { $('demo-status').textContent=x; };
  const today = offset => {const d=new Date();d.setDate(d.getDate()+offset);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
  function progress(number) {
    const n=Math.max(0,Math.min(100,Number(number)||0)); range.value=n;
    $('demo-progress').style.width=n+'%';$('demo-progress-value').value=n+'%';$('demo-progress-value').textContent=n+'%';$('demo-done').checked=n===100;
  }
  function show(index, focus=false) {
    if(index>furthest||index<0)return;
    stage=index; const d=stages[index];
    $('demo-stage-title').textContent=d[0];$('demo-badge').textContent=d[1];
    $('demo-image').src='assets/'+d[2];$('demo-image').alt=d[3];$('demo-caption').textContent=d[3];
    panels.forEach((x,i)=>x.hidden=i!==index);steps.forEach((b,i)=>{b.disabled=i>furthest;b.tabIndex=i===index?0:-1;b.setAttribute('aria-selected',String(i===index));b.dataset.complete=String(i<furthest)});
    if(focus) $('demo-panel').focus({preventScroll:true});
    message('');
  }
  function advance(index) {furthest=Math.max(furthest,index);show(index,true);}
  function reset(){
    furthest=0;note='';name='';project='';due='';result='';
    noteInput.value='客户反馈：新版报表的导出字段需要核对。明天下午与前端确认交付时间。';
    taskInput.value='核对报表导出字段';$('demo-project').selectedIndex=0;dateInput.value=today(1);
    $('demo-result').value='已与前端核对导出字段，确认交付安排。';progress(0);show(0);message('演示已重置。');
  }
  for(const [i,b] of steps.entries()){
    b.addEventListener('click',()=>show(i));
    b.addEventListener('keydown',e=>{let next=i;if(e.key==='ArrowRight'||e.key==='ArrowDown')next=Math.min(furthest,i+1);else if(e.key==='ArrowLeft'||e.key==='ArrowUp')next=Math.max(0,i-1);else if(e.key==='Home')next=0;else if(e.key==='End')next=furthest;else return;e.preventDefault();show(next); steps[next].focus()})
  }
  $('demo-capture').addEventListener('click',()=>{
    if(!noteInput.value.trim()){message('请先填写速记内容。');noteInput.focus();return}
    note=noteInput.value.trim();$('demo-note-preview').textContent=note;furthest=1;advance(1);message('已保存到模拟收件箱。');
  });
  $('demo-create').addEventListener('click',()=>{
    if(!taskInput.value.trim()){message('请输入事项名称。');taskInput.focus();return;}
    name=taskInput.value.trim();project=$('demo-project').value;due=dateInput.value;
    $('demo-task-name').textContent=name;$('demo-task-meta').textContent=project+' · '+(due||'尚未安排日期');progress(0);
    furthest=2;advance(2);message('待办已加入模拟工作台。');
  });
  range.addEventListener('input',()=>progress(range.value));$('demo-done').addEventListener('change',e=>progress(e.target.checked?100:0));
  $('demo-finish').addEventListener('click',()=>{
    progress(100);result=$('demo-result').value.trim()||'完成待办';
    $('demo-log-title').textContent=name;$('demo-log-meta').textContent=project+' · '+today(0)+' · 已完成';
    $('demo-log-content').textContent=result;$('demo-log-source').textContent=note;
    advance(3);message('此事项已完成，模拟工作记录已生成。');
  });
  $('demo-copy').addEventListener('click',async()=>{
    const content=[name,project+' · '+today(0)+' · 已完成',result,'来源：'+note].join('\n');
    try{await navigator.clipboard.writeText(content);message('已复制演示记录。');}
    catch{const t=document.createElement('textarea');t.value=content;t.style.position='fixed';t.style.opacity='0';document.body.append(t);t.select();try{if(!document.execCommand('copy'))throw Error();message('已复制演示记录。');}catch{message('复制权限不可用，请选择记录文字手动复制。')}finally{t.remove()}}
  });
  $('demo-reset').addEventListener('click',reset);
  dateInput.value=today(1);show(0);
  const menu=$('mobile-menu'), nav=$('main-nav');
  function menuOpen(on){menu.setAttribute('aria-expanded',String(on));menu.setAttribute('aria-label',on?'关闭导航':'打开导航');nav.classList.toggle('open',on)}
  menu.addEventListener('click',()=>menuOpen(menu.getAttribute('aria-expanded')!=='true'));
  nav.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>menuOpen(false)));
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&menu.getAttribute('aria-expanded')==='true'){menuOpen(false);menu.focus()}});
  // Chapter navigation owns the single passive, frame-coalesced scroll-progress update.
  if(location.hostname!=='yeyouyuan.github.io'){
    document.querySelectorAll('a[href^="/api/mobile/"]').forEach(a=>a.href='https://yeyouyuan.github.io'+a.getAttribute('href'));
  }
})();
