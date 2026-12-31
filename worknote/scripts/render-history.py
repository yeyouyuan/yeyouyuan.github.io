"""Render static public release history from verified, curated release-history.json."""
from pathlib import Path
from html import escape
from datetime import datetime, timezone, timedelta
import json
root=Path(__file__).resolve().parent.parent
data=json.loads((root/'release-history.json').read_text())
data['releases'].sort(key=lambda r:datetime.fromisoformat(r['publishedAt']),reverse=True)
latest={}
previews={}
for r in data['releases']:
    if r.get('channel') in ('archive','beta'):
        r['latest']=False
        continue
    if r.get('channel')=='preview':
        r['latest']=False
        previews.setdefault(r['platform'],r)
        continue
    r['latest']=r['platform'] not in latest
    if r['latest']: latest[r['platform']]=r
def e(v): return escape(str(v),quote=True)
def card(r):
    p=r['platform']; name='Android' if p=='android' else 'Windows x64'
    date=datetime.fromisoformat(r['publishedAt']).astimezone(timezone(timedelta(hours=8))).strftime('%Y-%m-%d %H:%M')
    preview=r.get('channel')=='preview'
    beta=r.get('channel')=='beta'
    archived=r.get('channel')=='archive'
    beta_number=r['tag'].rsplit('-beta.',1)[-1] if '-beta.' in r['tag'] else '1'
    if not beta_number.isdigit(): beta_number='1'
    relaunch=r.get('channel')=='relaunch'
    badge='测试版 · 自愿试用' if beta else '旧发行线 · 停止维护' if archived else '最新共存预览' if preview else ('当前正式更新版' if r['latest'] and p=='android' else ('当前平台最新版' if r['latest'] else '历史版本'))
    checksum=(f'<a class="checksum-link" href="{e(r['checksumUrl'])}">SHA-256 校验文件</a>' if r.get('checksumUrl') else f'<details><summary>SHA-256 校验值</summary><code style="overflow-wrap:anywhere">{e(r['sha256'])}</code></details>' if r.get('sha256') else '')
    size=f"{r['size']/1048576:.1f} MiB"
    build=f" · build {r['build']}" if r['build'] else ''
    links=''.join(f'<a class="button {"primary" if i==0 and (r["latest"] or preview) else "secondary"}" href="{e(d["url"])}">{e(d["label"])} <span aria-hidden="true">↓</span></a>' for i,d in enumerate(r['downloads']))
    notes=''.join('<li>'+e(n)+'</li>' for n in r['notes'])
    return f'''<article class="history-card" data-release-platform="{e(p)}" id="{e(r['tag'])}">
  <div class="history-card-meta"><span class="history-platform">{e(name)}</span><span class="pill {'history-current' if (r['latest'] or preview) else 'muted'}">{badge}</span><h2>v{e(r['version'])}<small>{"新发行线 · 签名版" if relaunch else "旧发行线 · 归档" if archived else "共存预览 · Beta 1" if preview else f"测试版 · Beta {beta_number}" if beta else "Beta 1"}</small></h2><time datetime="{e(r['publishedAt'])}">{date}</time><p class="history-size">{size}{build}</p><p class="history-requirements">{e(r['requirements'])}</p></div>
  <div class="history-card-body"><div class="history-card-heading"><div><p class="kicker">CHANGELOG / 功能更新</p><h3>{e(r['title'])}</h3></div><a class="history-release-link" href="{e(r['releaseUrl'])}">完整发布说明 ↗</a></div><ul>{notes}</ul><div class="history-actions">{links}{checksum}</div><p class="history-file">{e(r['filename'])}</p></div>
 </article>'''
cards='\n'.join(card(r) for r in data['releases'] if r.get('channel')!='beta')
beta_cards='\n'.join(card(r) for r in data['releases'] if r.get('channel')=='beta')
beta_disclosure=(f'<details id="test-versions" class="beta-history-disclosure"><summary>参与测试（可选）</summary><p class="beta-note">测试版本仅供自愿体验，不是正式推荐版。建议备份本地资料。</p><div class="history-list">{beta_cards}</div></details>' if beta_cards else '')
android_preview=previews.get('android')
preview_summary=(f'<strong>Android <span>{e(android_preview['version'])}</span></strong><small>最新共存预览 · <a href="#{e(android_preview['tag'])}">查看并下载 ↗</a></small>' if android_preview else '')
page=f'''<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>WorkNote · 版本历史与更新日志</title><meta name="description" content="WorkNote 已发布版本、功能更新说明、兼容要求、安装包和校验文件"><meta name="theme-color" content="#f6f8fb"><link rel="icon" href="assets/icon.svg"><link rel="stylesheet" href="style.css"><script defer src="history.js"></script><script defer src="stats.js"></script></head>
<body><a class="skip" href="#main">跳转至正文</a><header class="site-header"><div class="shell nav"><a class="brand" href="./" aria-label="WorkNote 首页"><img src="assets/icon.svg" width="38" height="38" alt=""><span>WorkNote<small>工作笔记</small></span></a><nav aria-label="主要导航"><a href="./#features">功能</a><a href="./#themes">主题</a><a href="./#desktop">桌面端</a><a href="releases.html" aria-current="page">版本记录</a></nav><a href="./#download" class="button nav-cta">查看推荐下载 ↗</a></div></header>
<main id="main" class="history-page"><section class="shell history-hero"><div><p class="kicker">WORKNOTE / RELEASE NOTES</p><h1>版本历史，<br>每一次进步。</h1><p>从首次独立客户端发布到如今的七主题与 GitHub 官方更新。这里保留每个已发布版本的功能变化、兼容条件和安装包。</p></div><div class="history-latest"><p class="kicker">CURRENT RELEASES</p>{preview_summary}<strong>Android <span>{e(latest['android']['version'])}</span></strong><small>新发行线 · 独立安装 · 旧版停止维护</small><strong>Windows <span>{e(latest['windows']['version'])}</span></strong><small>最新公开 Beta · 官网推荐下载 1.0.0</small><a href="./#download" class="button primary">按设备查看推荐下载 ↗</a></div></section>
<section class="shell history-list-section"><section class="download-stats" aria-label="WorkNote 下载和匿名启用统计">
<div class="stats-header"><p class="kicker">COMMUNITY / 使用统计</p><small data-worknote-stats-asof>正在获取下载统计…</small></div>
<div class="stats-grid">
<div><small>Android 下载请求</small><strong data-worknote-download-count>—</strong><span>GitHub <b data-worknote-github-download-count>—</b> · 历史 Git <b data-worknote-gitea-download-count>—</b></span></div>
<div><small>Windows 下载请求</small><strong data-worknote-windows-count>—</strong><span>GitHub <b data-worknote-github-windows-count>—</b> · 历史 Git <b data-worknote-gitea-windows-count>—</b></span></div>
<div><small>自愿匿名首次启用</small><strong class="install-count" data-worknote-install-count>未启用</strong><span data-worknote-install-asof></span></div>
</div>
<p class="stats-scope">下载请求为公开 Releases 附件计数，含重复下载、重试及部分更新/测速请求，不含 GitHub Pages 静态下载；并非独立用户数。首次启用仅在自愿开启匿名统计且服务已部署时计入，不收集工作内容。</p><p class="stats-scope" data-worknote-stats-state></p>
</section>
<div class="history-callout"><b>关于旧版下载</b><p>历史版本用于兼容性核对及回归测试，日常使用建议正式推荐版。Android 1.0.0 新发行线（shop.inac.worknote.app）与此前 1.0.0 Beta–1.2.x 为不同应用；独立安装，旧版数据不自动迁移。历史 Android 版本停止维护，仅保留下载。请勿卸载旧应用，以免丢失本地记录。新发行线后续更新采用独立 GitHub Pages v2 清单，Windows 最新 Beta 提供安装版及便携版，未完成真机验收，官网原推荐保持不变。iOS 尚无公开签名 IPA；真实设备安装仍需验证。</p></div>
<div class="history-controls"><div class="history-filters" aria-label="按平台筛选"><button aria-pressed="true" data-history-filter="all">全部版本</button><button aria-pressed="false" data-history-filter="android">Android</button><button aria-pressed="false" data-history-filter="windows">Windows</button></div><p id="history-count" role="status" aria-live="polite">{len(data['releases'])} 个已发布版本 · 时间为 UTC+8</p></div>
<div class="history-list">{cards}</div>{beta_disclosure}</section></main>
<footer><div class="shell footer-inner"><div><a class="brand" href="./"><img src="assets/icon.svg" alt="" width="30" height="30"><span>WorkNote</span></a><p>把忙碌，写成进展。</p></div><div class="footer-links"><a href="./#features">产品功能</a><a href="./#download">下载推荐</a><a href="./#faq">常见问题</a><a href="releases.html">版本历史</a></div><small>真实 Git Release 记录 · 时间 UTC+8</small></div></footer></body></html>'''
(root/'releases.html').write_text(page+'\n')
