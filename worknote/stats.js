(() => {
  "use strict";
  const qs = (name) => Array.from(document.querySelectorAll("[data-worknote-" + name + "]"));
  const set = (name, text) => qs(name).forEach((element) => { element.textContent = text; });
  if (!qs("download-count").length && !qs("windows-count").length && !qs("install-count").length) return;

  const count = (value) => Number.isSafeInteger(value) && value >= 0;
  const human = new Intl.NumberFormat("zh-CN");
  const display = (value) => count(value) ? human.format(value) : "—";
  const date = (value) => {
    if (typeof value !== "string") return null;
    const d = new Date(value);
    return Number.isFinite(d.getTime()) && d.getTime() <= Date.now() + 5 * 60 * 1000 ? d : null;
  };
  const format = (value) => new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).format(value) + "（UTC+8）";
  const unavailable = () => {
    set("download-count", "—");
    set("windows-count", "—");
    for (const source of ["gitea", "github"]) {set(source+"-download-count", "—");set(source+"-windows-count", "—");}
    set("install-count", "未启用或暂不可用");
    set("stats-asof", "下载统计暂不可用");
    set("install-asof", "");
    set("stats-state", "暂未获取统计，不代表下载量为零。");
  };

  fetch("/worknote/install-stats.json", { cache: "no-cache", credentials: "omit", redirect: "error" })
    .then((response) => { if (!response.ok) throw Error("statistics unavailable"); return response.json(); })
    .then((raw) => {
      if (!raw || raw.schema !== 1) throw Error("invalid statistics");
      const valid = (row, source) => {
        const updated = row && date(row.asOf);
        if (row && row.source === source && ["available", "stale"].includes(row.status)
            && updated && count(row.androidRequests) && count(row.windowsRequests)) {
          return { row, updated, stale: row.status === "stale" || Date.now() - updated.getTime() > 12 * 3600_000 };
        }
        return null;
      };
      const historic = valid(raw.downloads, "gitea-release-attachments");
      const github = valid(raw.githubDownloads, "github-release-assets");
      set("gitea-download-count", display(historic?.row.androidRequests));
      set("gitea-windows-count", display(historic?.row.windowsRequests));
      set("github-download-count", display(github?.row.androidRequests));
      set("github-windows-count", display(github?.row.windowsRequests));
      if (historic && github) {
        set("download-count", display(historic.row.androidRequests + github.row.androidRequests));
        set("windows-count", display(historic.row.windowsRequests + github.row.windowsRequests));
        const oldest = historic.updated < github.updated ? historic.updated : github.updated;
        set("stats-asof", "下载统计截至 " + format(oldest));
        set("stats-state", historic.stale || github.stale ? "部分来源为上次已核实的数据，刷新可能延迟。" : "");
      } else {
        // One missing source cannot be treated as zero or silently hidden in a total.
        set("download-count", "—"); set("windows-count", "—");
        set("stats-asof", historic || github ? "仅部分来源可用" : "下载统计暂不可用");
        set("stats-state", historic || github ? "缺少一个发布源的数据，暂不显示合计。" : "暂未获取统计，不代表下载量为零。");
      }
      const i = raw.installations;
      const activated = i && date(i.asOf);
      if (i && i.status === "available" && i.scope === "anonymous-opt-in-first-launch-reports" && activated && count(i.android)) {
        set("install-count", display(i.android));
        set("install-asof", "首次启用统计于 " + format(activated) + (Date.now() - activated.getTime() > 12 * 3600_000 ? " · 刷新可能延迟" : ""));
      } else {
        // Never present an unavailable collector as 0 installations.
        set("install-count", i?.status === "unconfigured" ? "未启用" : "暂不可用");
        set("install-asof", i?.status === "unconfigured" ? "尚未配置正式统计服务" : "");
      }
    }).catch(unavailable);
})();
