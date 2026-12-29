(() => {
  const $ = (s) => document.querySelector(s);
  const all = (s) => [...document.querySelectorAll(s)];
  const features = [
    ['01 / TASKS','事情再多，也有先后。','按项目组织任务，关注优先级、截止日期与进度；从列表或看板看清接下来要做什么。','tasks','原生桌面端待办清单和详情编辑面板'],
    ['02 / CALENDAR','让时间安排看得见。','使用日历浏览当天和未来排期。桌面端还可用甘特图查看项目时间线。','calendar','原生桌面端月历排期和选中日期的任务列表'],
    ['03 / CAPTURE','灵感不必等到整理好。','先快速记录客户反馈、临时想法或工作要点，再将收件箱中的内容转为待办或归档。','capture','原生桌面端速记编辑区和待处理收件箱'],
    ['04 / RECORDS','让完成的工作留下痕迹。','整理日常工作记录，并在桌面端汇总阶段性工作内容，形成可回顾的进展。','records','原生桌面端工作记录列表和详情']
  ];
  function selectFeature(i, focus=false) {
    const item = features[i];
    if (!item) return;
    all('[data-feature]').forEach((b,j) => { b.setAttribute('aria-selected', String(j===i)); b.tabIndex = j===i?0:-1; if(focus && j===i) b.focus(); });
    $('#feature-panel').setAttribute('aria-labelledby','feature-tab-'+i);
    $('#feature-kicker').textContent=item[0];$('#feature-title').textContent=item[1];$('#feature-text').textContent=item[2];
    $('#feature-image').src='assets/desktop-'+item[3]+'.webp';$('#feature-image').alt=item[4];
  }
  all('[data-feature]').forEach(b => {
    b.addEventListener('click',()=>selectFeature(Number(b.dataset.feature)));
    b.addEventListener('keydown',e=>{const i=Number(b.dataset.feature);const map={ArrowLeft:(i+3)%4,ArrowUp:(i+3)%4,ArrowRight:(i+1)%4,ArrowDown:(i+1)%4,Home:0,End:3};if(e.key in map){e.preventDefault();selectFeature(map[e.key],true)}});
  });
  const themes = {
    whale:['大肥鱼','温柔海洋','蓝色波浪与熟悉的角色，让忙碌的一天有一点轻松和陪伴。','#e8f1ff'],
    business:['商务','沉静专注','清爽暖白和青绿，精简视觉干扰，让任务与时间成为主角。','#e4efec'],
    anime:['二次元','随身陪伴','柔和紫色和角色小记，给日常工作增加一点可爱的仪式感。','#eeeafb'],
    paper:['纸间手账','纸墨日常','暖色纸张、朱红印章、笔墨插画，把今日安排写进自己的手账。','#f6ecdc'],
    night:['夜幕极简','静谧月夜','深色界面与温暖月色，适合沉浸、少干扰的工作时刻。','#e2e1ee'],
    pixel:['像素冒险','复古像素','鲜活绿色与像素风装饰，用轻松的游戏感打开今天的任务。','#eef0da'],
    garden:['森屿治愈','自然绿意','植物、鸟鸣与柔和色调，给生活和工作留下一点呼吸空间。','#eaf0e1']
  };
  const keys=Object.keys(themes);
  function selectTheme(key){const t=themes[key];if(!t)return;const i=keys.indexOf(key),next=keys[(i+1)%keys.length];all('[data-theme]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.theme===key)));$('#theme-title').textContent=t[0];$('#theme-tag').textContent=t[1];$('#theme-copy').textContent=t[2];$('#theme-index').textContent=String(i+1).padStart(2,'0');$('.theme-stage').style.background=t[3];$('#theme-image').src='assets/mobile-'+key+'-home.webp';$('#theme-image').alt=t[0]+'主题首页实际预览';$('#theme-next-image').src='assets/mobile-'+next+'-home.webp';$('#theme-next-image').alt=themes[next][0]+'主题首页实际预览'}
  all('[data-theme]').forEach(b=>b.addEventListener('click',()=>selectTheme(b.dataset.theme)));
  const desktopThemes={'home':'大肥鱼','business-home':'商务','paper-home':'纸间手账'};
  all('[data-desktop]').forEach(b=>b.addEventListener('click',()=>{const key=b.dataset.desktop;if(!desktopThemes[key])return;all('[data-desktop]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));$('#desktop-theme-image').src='assets/desktop-'+key+'.webp';$('#desktop-theme-image').alt='桌面'+desktopThemes[key]+'主题首页'}));
  function onHash(){if(location.hash==='#ios-guide')$('#ios-guide').open=true}
  window.addEventListener('hashchange',onHash);onHash();
  // 版本清单作为唯一更新来源；仅接受同域 Android APK 路径，保留页面静态回退值。
  fetch('/api/mobile/updates/manifest',{cache:'no-cache',credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error('manifest unavailable');return r.json()}).then(m=>{
    const a=m.android;
    if(m.schema!==1||!a||!Number.isSafeInteger(a.versionCode)||a.versionCode<3||!/^\d+\.\d+\.\d+(?:[-.][\w.]+)?$/.test(a.version)||!Number.isSafeInteger(a.size)||a.size<=0||!/^[a-f0-9]{64}$/i.test(a.sha256)||a.path!=='/api/mobile/updates/android/'+a.versionCode+'.apk')return;
    all('.android-download').forEach(link=>link.href=a.path);
    if(/^\d+\.\d+\.\d+$/.test(a.version))all('.android-mirror').forEach(link=>link.href='https://git.i-nac.shop/administrator/worknote/releases/download/mobile-v'+a.version+'-beta.1/WorkNote-v'+a.version+'-android.apk');
    $('#android-version').textContent='v'+a.version;$('#android-size').textContent=(a.size/1048576).toFixed(1)+' MiB';$('#android-sha').textContent=a.sha256;
    if(typeof a.notes==='string')$('#android-notes').textContent=a.notes;
  }).catch(()=>{});
})();
