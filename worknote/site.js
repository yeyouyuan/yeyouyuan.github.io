(() => {
  const $ = (s) => document.querySelector(s);
  const all = (s) => [...document.querySelectorAll(s)];
  const features = [
    ['待办与项目','事情再多，也有先后。','按项目组织任务，关注优先级、截止日期与进度；从列表或看板看清接下来要做什么。','tasks','原生桌面端待办清单和详情编辑面板'],
    ['日期与日历','让时间安排看得见。','使用日历浏览当天和未来排期。桌面端还可用甘特图查看项目时间线。','calendar','原生桌面端月历排期和选中日期的任务列表'],
    ['速记与收件箱','灵感不必等到整理好。','先快速记录客户反馈、临时想法或工作要点，再将收件箱中的内容转为待办或归档。','capture','原生桌面端速记编辑区和待处理收件箱'],
    ['工作记录与汇报','让完成的工作留下痕迹。','整理日常工作记录，并在桌面端汇总阶段性工作内容，形成可回顾的进展。','records','原生桌面端工作记录列表和详情']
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
  function selectTheme(key){const t=themes[key];if(!t)return;const i=keys.indexOf(key),next=keys[(i+1)%keys.length];all('[data-theme]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.theme===key)));$('#theme-title').textContent=t[0];$('#theme-tag').textContent=t[1];$('#theme-copy').textContent=t[2];$('#theme-index').textContent=String(i+1).padStart(2,'0');$('#theme-image').src='assets/mobile-'+key+'-home.webp';$('#theme-image').alt=t[0]+'主题首页实际预览';$('#theme-next-image').src='assets/mobile-'+next+'-home.webp';$('#theme-next-image').alt=themes[next][0]+'主题首页实际预览'}
  all('[data-theme]').forEach(b=>b.addEventListener('click',()=>selectTheme(b.dataset.theme)));
  const desktopThemes={'home':'大肥鱼','business-home':'商务','paper-home':'纸间手账'};
  all('[data-desktop]').forEach(b=>b.addEventListener('click',()=>{const key=b.dataset.desktop;if(!desktopThemes[key])return;all('[data-desktop]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));$('#desktop-theme-image').src='assets/desktop-'+key+'.webp';$('#desktop-theme-image').alt='桌面'+desktopThemes[key]+'主题首页'}));

  // Uses ordinary browser metadata locally; does not request high-entropy identifiers or send device data.
  const platformSent = () => {
    const ua=navigator.userAgent||'',platform=navigator.platform||'',hint=navigator.userAgentData?.platform||'';
    const combined=ua+' '+platform+' '+hint;
    if(/Android/i.test(combined)) return 'android';
    if(/iPhone|iPad|iPod|iOS/i.test(combined)||(/Mac/i.test(platform+' '+ua)&&navigator.maxTouchPoints>1)) return 'ios';
    if(/Windows|Win32|Win64/i.test(combined)) return 'windows';
    if(/Macintosh|MacIntel|macOS|Mac OS X/i.test(combined)) return 'macos';
    if(/Linux|X11|Chrome OS|CrOS/i.test(combined)) return 'linux';
    return 'unknown';
  };
  const device=platformSent();
  const windowsZip='https://github.com/yeyouyuan/yeyouyuan.github.io/releases/download/windows-v1.0.0-beta.1/WorkNote-Windows-x64-beta.1.zip';
  const officialManualRelease={version:'1.2.2',path:'https://github.com/yeyouyuan/yeyouyuan.github.io/releases/download/mobile-v1.2.2-beta.1/WorkNote-v1.2.2-android.apk'};
  let currentAndroid={...officialManualRelease};
  function applyRecommendation() {
    const rec={
      android:['检测到 Android','推荐 Android '+currentAndroid.version+'（签名 Beta），一个 APK 包含全部七套主题。','下载 Android APK',currentAndroid.path,'download'],
      windows:['检测到 Windows','官网推荐 Windows x64 1.0.0 便携 Beta。最新公开 1.0.1 可在版本记录查看；未签名，可能触发 SmartScreen。','下载 Windows x64',windowsZip,'download'],
      ios:['检测到 iPhone / iPad','目前暂无公开签名 IPA；iOS 源码可通过 macOS、Xcode 与 Apple 签名运行。','查看 iOS 运行指南','#ios-guide','guide'],
      macos:['检测到 macOS','目前尚未发布 macOS 桌面安装包。可以查看 Android、Windows 的下载，或 iOS 开发运行指南。','查看可用平台','#download','guide'],
      linux:['检测到 Linux / ChromeOS','目前尚未发布 Linux 或 ChromeOS 安装包；桌面运行预览不等同于发行版。','查看可用平台','#download','guide'],
      unknown:['未能准确识别系统','请选择你要安装 WorkNote 的设备。','选择设备','#download','guide']
    }[device];
    document.documentElement.dataset.device=device;
    $('#device-title').textContent=rec[0];$('#device-description').textContent=rec[1];
    const hero=$('#hero-download'),cta=$('#device-download');
    hero.href=rec[3];hero.dataset.kind=rec[4];$('#hero-download-label').textContent=rec[2];
    cta.href=rec[3];cta.textContent=rec[2];
    all('[data-platform-card]').forEach(card=>{const match=card.dataset.platformCard===device;card.classList.toggle('device-match-card',match);const badge=card.querySelector('.device-match');if(badge)badge.hidden=!match});
    if($('#hero-version'))$('#hero-version').textContent=device==='windows'?'Windows 1.0.0 · 官网推荐':'Android '+currentAndroid.version;
    if($('#android-known-issue'))$('#android-known-issue').hidden=currentAndroid.version!=='1.1.3';
  }
  applyRecommendation();
  function onHash(){if(location.hash==='#ios-guide')$('#ios-guide').open=true}
  window.addEventListener('hashchange',onHash);onHash();
  // 版本清单作为唯一更新来源；仅接受同域 Android APK 路径，保留页面静态回退值。
  const origin = location.hostname === 'yeyouyuan.github.io' ? '' : 'https://yeyouyuan.github.io';
  fetch(origin+'/api/mobile/updates/manifest',{cache:'no-cache',credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error('manifest unavailable');return r.json()}).then(m=>{
    const a=m.android;
    if(m.schema!==1||!a||!Number.isSafeInteger(a.versionCode)||a.versionCode<3||!/^\d+\.\d+\.\d+(?:[-.][\w.]+)?$/.test(a.version)||!Number.isSafeInteger(a.size)||a.size<=0||!/^[a-f0-9]{64}$/i.test(a.sha256)||a.path!=='/api/mobile/updates/android/'+a.versionCode+'.apk')return;
    const manual=a.version===officialManualRelease.version?officialManualRelease.path:origin+a.path;
    all('.android-download').forEach(link=>link.href=manual);currentAndroid={version:a.version,path:manual};applyRecommendation();
    all('.android-mirror').forEach(link=>link.href=origin+a.path);
    $('#android-version').textContent='v'+a.version;$('#android-size').textContent=(a.size/1048576).toFixed(1)+' MiB';$('#android-sha').textContent=a.sha256;
    if(typeof a.notes==='string')$('#android-notes').textContent=a.notes;
  }).catch(()=>{});
})();
