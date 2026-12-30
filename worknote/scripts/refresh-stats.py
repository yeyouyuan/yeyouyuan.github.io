#!/usr/bin/env python3
"""Refresh a static, same-origin public download/opt-in activation snapshot.

The Gitea public Release API does not expose CORS to the browser. GitHub Actions
reads it without a token, and Pages deploys the generated JSON with site content.
No click tracking, no inferred installations, no downloads performed by this job.
"""
from __future__ import annotations

import datetime as dt
import json
import os
from pathlib import Path
import re
import sys
import tempfile
import urllib.error
import urllib.parse
import urllib.request

GIT_ORIGIN = "https://git.i-nac.shop"
REPO_PATH = "/administrator/worknote"
RELEASES_URL = f"{GIT_ORIGIN}/api/v1/repos{REPO_PATH}/releases"
GITHUB_ORIGIN = "https://github.com"
GITHUB_REPO_PATH = "/yeyouyuan/yeyouyuan.github.io"
GITHUB_RELEASES_URL = "https://api.github.com/repos" + GITHUB_REPO_PATH + "/releases"
GITEA_SOURCE = "gitea-release-attachments"
GITHUB_SOURCE = "github-release-assets"
PAGE_LIMIT = 50
MAX_PAGES = 20
MAX_RESPONSE_BYTES = 4 * 1024 * 1024
JS_MAX = (1 << 53) - 1
MOBILE_TAG = re.compile(r"^mobile-v(\d+\.\d+\.\d+)(?:-(?:beta|relaunch)\.\d+)?$")
WINDOWS_TAG = re.compile(r"^windows-v(\d+\.\d+\.\d+)-beta\.(\d+)$")
OUTPUT = Path(__file__).resolve().parent.parent / "install-stats.json"
LIVE_SNAPSHOT_URL = "https://yeyouyuan.github.io/worknote/install-stats.json"


def timestamp() -> str:
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def valid_count(value: object) -> bool:
    return type(value) is int and 0 <= value <= JS_MAX


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        # Publish/download statistics must not silently follow third-party hosts.
        return None


def get_json(url: str):
    opener = urllib.request.build_opener(NoRedirect())
    request = urllib.request.Request(url, headers={
        "Accept": "application/json",
        "Cache-Control": "no-cache",
        "User-Agent": "WorkNote-website-statistics/1",
    })
    with opener.open(request, timeout=20) as response:
        if response.status != 200 or response.geturl() != url:
            raise ValueError("Unexpected statistics response")
        body = response.read(MAX_RESPONSE_BYTES + 1)
        if len(body) > MAX_RESPONSE_BYTES:
            raise ValueError("Statistics metadata too large")
        return json.loads(body), response.headers


def fetch_public_releases():
    releases: list[dict] = []
    expected_total: int | None = None
    for page in range(1, MAX_PAGES + 1):
        url = RELEASES_URL + f"?limit={PAGE_LIMIT}&page={page}"
        data, headers = get_json(url)
        if not isinstance(data, list) or len(data) > PAGE_LIMIT or any(not isinstance(x, dict) for x in data):
            raise ValueError("Unexpected release list")
        if expected_total is None:
            total = headers.get("X-Total-Count")
            if total is not None:
                expected_total = int(total)
                if expected_total < 0 or expected_total > PAGE_LIMIT * MAX_PAGES:
                    raise ValueError("Unsupported release count")
        releases.extend(data)
        if expected_total is not None and len(releases) >= expected_total:
            if len(releases) != expected_total:
                raise ValueError("Release list changed while reading")
            return releases
        if len(data) < PAGE_LIMIT:
            if expected_total is not None and len(releases) != expected_total:
                raise ValueError("Incomplete release listing")
            return releases
    raise ValueError("Release pagination limit reached")


def fetch_github_releases():
    releases: list[dict] = []
    for page in range(1, MAX_PAGES + 1):
        url = GITHUB_RELEASES_URL + f"?per_page={PAGE_LIMIT}&page={page}"
        data, _ = get_json(url)
        if (not isinstance(data, list) or len(data) > PAGE_LIMIT
                or any(not isinstance(x, dict) for x in data)):
            raise ValueError("Unexpected GitHub release list")
        releases.extend(data)
        if len(data) < PAGE_LIMIT:
            return releases
    raise ValueError("GitHub release pagination limit reached")


def count_public_assets(releases: list[dict], as_of: str, source: str = GITEA_SOURCE) -> dict:
    if source not in (GITEA_SOURCE, GITHUB_SOURCE):
        raise ValueError("Unsupported statistics source")
    origin, repo_path = (GIT_ORIGIN, REPO_PATH) if source == GITEA_SOURCE else (GITHUB_ORIGIN, GITHUB_REPO_PATH)
    android: list[dict] = []
    windows: list[dict] = []
    seen_ids: set[int] = set()
    seen_tags: set[str] = set()
    for release in releases:
        if release.get("draft") is not False:
            continue
        tag = release.get("tag_name")
        if not isinstance(tag, str):
            continue
        mobile = MOBILE_TAG.fullmatch(tag)
        desktop = WINDOWS_TAG.fullmatch(tag)
        if not mobile and not desktop:
            continue
        if tag in seen_tags:
            raise ValueError("Duplicate release tag")
        seen_tags.add(tag)
        if mobile:
            version = mobile.group(1)
            names = [f"WorkNote-v{version}-android.apk"]
            if "-beta." in tag:
                names.append(f"WorkNote-v{version}-android-beta.{tag.rsplit('.', 1)[-1]}.apk")
            dest = android
        else:
            version = desktop.group(1)  # type: ignore[union-attr]
            beta_no = desktop.group(2)  # type: ignore[union-attr]
            names = [f"WorkNote-Windows-x64-beta.{beta_no}.zip",
                     f"WorkNote-Windows-x64-Setup-v{version}-beta.{beta_no}.exe"]
            dest = windows
        assets = release.get("assets")
        if not isinstance(assets, list):
            raise ValueError("Missing assets metadata")
        for name in names:
            matches = [asset for asset in assets if isinstance(asset, dict) and asset.get("name") == name]
            if not matches:
                # An unrelated Release may use these tag names without publishing a package.
                continue
            if len(matches) != 1:
                raise ValueError("Duplicate package attachment")
            asset = matches[0]
            download_url = f"{origin}{repo_path}/releases/download/{tag}/{name}"
            asset_id, count = asset.get("id"), asset.get("download_count")
            if asset.get("browser_download_url") != download_url or not valid_count(asset_id) or not asset_id or not valid_count(count):
                raise ValueError("Invalid attachment metadata")
            if asset_id in seen_ids:
                raise ValueError("Duplicate attachment ID")
            seen_ids.add(asset_id)
            dest.append({"tag": tag, "version": version, "downloadRequests": count, "assetUrl": download_url})
    if not android and source == GITEA_SOURCE:
        # This repository has published mobile APKs. Do not replace real counts
        # with zero if the API unexpectedly returns an empty/incomplete listing.
        raise ValueError("No recognised Android release packages")
    def by_version(row):
        return tuple(map(int, row["version"].split("."))), row["tag"]
    android.sort(key=by_version, reverse=True)
    windows.sort(key=by_version, reverse=True)
    android_total = sum(row["downloadRequests"] for row in android)
    windows_total = sum(row["downloadRequests"] for row in windows)
    if not valid_count(android_total) or not valid_count(windows_total):
        raise ValueError("Download totals are outside the supported range")
    return {
        "status": "available",
        "source": source,
        "asOf": as_of,
        "androidRequests": android_total,
        "windowsRequests": windows_total,
        "androidReleases": android,
        "windowsReleases": windows,
    }


def blank_download(source: str) -> dict:
    return {
        "status": "unavailable",
        "source": source,
        "asOf": None,
        "androidRequests": None,
        "windowsRequests": None,
        "androidReleases": [],
        "windowsReleases": [],
    }


def activation_snapshot(origin: str) -> dict:
    empty = {
        "status": "unconfigured",
        "scope": "anonymous-opt-in-first-launch-reports",
        "asOf": None,
        "android": None,
        "ios": None,
    }
    if not origin:
        return empty
    try:
        url = urllib.parse.urlsplit(origin)
        if url.scheme != "https" or not url.hostname or url.username or url.password or url.path not in ("", "/") or url.query or url.fragment:
            raise ValueError("The optional collector must be an HTTPS root")
        endpoint = urllib.parse.urlunsplit((url.scheme, url.netloc, "/api/mobile/install-stats/summary", "", ""))
        data, _ = get_json(endpoint)
        if not isinstance(data, dict) or data.get("schema") != 1 or data.get("scope") != empty["scope"] or not valid_count(data.get("android")) or not valid_count(data.get("ios")):
            raise ValueError("Unexpected activation summary")
        return {
            "status": "available",
            "scope": empty["scope"],
            "asOf": timestamp(),
            "android": data["android"],
            "ios": data["ios"],
        }
    except Exception as exc:
        print("Optional activation collector unavailable:", type(exc).__name__, file=sys.stderr)
        return {**empty, "status": "unavailable"}


def previous_download(path: Path, field: str, source: str, hosted: dict | None = None) -> dict:
    """Choose the newest verified cache (committed or most recently deployed).
    Scheduled deployments do not commit data back to Git, so the currently
    served snapshot can be newer than the one checked out by Actions.
    """
    candidates = [hosted]
    try:
        candidates.append(json.loads(path.read_text(encoding="utf-8")))
    except Exception:
        pass
    valid = []
    for data in candidates:
        try:
            download = data[field]
            if (data["schema"] == 1 and download["status"] in ("available", "stale")
                    and download["source"] == source
                    and valid_count(download["androidRequests"]) and valid_count(download["windowsRequests"])):
                as_of = dt.datetime.fromisoformat(download["asOf"].replace("Z", "+00:00"))
                if as_of.tzinfo is not None and as_of <= dt.datetime.now(dt.timezone.utc) + dt.timedelta(minutes=5):
                    valid.append((as_of, download))
        except Exception:
            pass
    if valid:
        return {**max(valid, key=lambda item: item[0])[1], "status": "stale"}
    return blank_download(source)


def refresh(output: Path = OUTPUT, activation_origin: str = "") -> dict:
    hosted = None
    checked_hosted = False
    def read_downloads(fetcher, field, source):
        nonlocal hosted, checked_hosted
        try:
            return count_public_assets(fetcher(), timestamp(), source)
        except Exception as exc:
            # A failed API call never means zero downloads; preserve original time.
            print(source + " unavailable; retaining last known snapshot:", type(exc).__name__, file=sys.stderr)
            if not checked_hosted:
                checked_hosted = True
                try:
                    hosted, _ = get_json(LIVE_SNAPSHOT_URL)
                except Exception:
                    pass
            return previous_download(output, field, source, hosted)
    downloads = read_downloads(fetch_public_releases, "downloads", GITEA_SOURCE)
    github = read_downloads(fetch_github_releases, "githubDownloads", GITHUB_SOURCE)
    data = {"schema": 1, "downloads": downloads, "githubDownloads": github, "installations": activation_snapshot(activation_origin)}
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=output.parent, delete=False) as handle:
        tmp = Path(handle.name)
        json.dump(data, handle, ensure_ascii=False, indent=2)
        handle.write("\n")
    os.replace(tmp, output)
    for item in (downloads, github):
        if item["status"] == "available":
            print(f"{item['source']} requests as of {item['asOf']}: Android={item['androidRequests']}, Windows={item['windowsRequests']}")
        else:
            print(item["source"] + " no fresh statistics; website marks last snapshot or unavailable.")
    return data


if __name__ == "__main__":
    refresh(OUTPUT, os.environ.get("WORKNOTE_INSTALL_STATS_ORIGIN", "").strip())
