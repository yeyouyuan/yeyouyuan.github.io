#!/usr/bin/env python3
import datetime as dt
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("refresh", Path(__file__).with_name("refresh-stats.py"))
refresh = importlib.util.module_from_spec(spec)
spec.loader.exec_module(refresh)
TS = "2025-03-01T01:02:03Z"


def release(origin, repo, tag, name, count, asset_id, extra=None, draft=False):
    return {"tag_name": tag, "draft": draft, "assets": [
        {"id": asset_id, "name": name, "download_count": count,
         "browser_download_url": f"{origin}{repo}/releases/download/{tag}/{name}"},
        {"name": "manifest.json", "download_count": 999},
        {"name": "SHA256SUMS.txt", "download_count": 999},
    ] + (extra or [])}


def android(source, version, n, asset_id):
    origin, repo = ((refresh.GIT_ORIGIN, refresh.REPO_PATH) if source == refresh.GITEA_SOURCE
                    else (refresh.GITHUB_ORIGIN, refresh.GITHUB_REPO_PATH))
    return release(origin, repo, f"mobile-v{version}-beta.1", f"WorkNote-v{version}-android.apk", n, asset_id)


class RefreshTests(unittest.TestCase):
    def test_platform_scope_and_draft_filter(self):
        rows = [android(refresh.GITEA_SOURCE, "1.2.3", 8, 2),
                release(refresh.GIT_ORIGIN, refresh.REPO_PATH, "windows-v1.0.0-beta.1", "WorkNote-Windows-x64-beta.1.zip", 4, 3),
                release(refresh.GIT_ORIGIN, refresh.REPO_PATH, "mobile-v1.0.0-beta.1", "WorkNote-v1.0.0-android.apk", 200, 4, draft=True)]
        result = refresh.count_public_assets(rows, TS)
        self.assertEqual(result["androidRequests"], 8)
        self.assertEqual(result["windowsRequests"], 4)
        gh = refresh.count_public_assets([android(refresh.GITHUB_SOURCE, "1.2.3", 2, 1)], TS, refresh.GITHUB_SOURCE)
        self.assertEqual(gh["androidRequests"], 2)
        self.assertEqual(gh["windowsRequests"], 0)
        self.assertEqual(refresh.count_public_assets([], TS, refresh.GITHUB_SOURCE)["androidRequests"], 0)
        with self.assertRaises(ValueError):
            refresh.count_public_assets([], TS)

    def test_exact_suffixed_android_beta_counts(self):
        row = release(refresh.GITHUB_ORIGIN, refresh.GITHUB_REPO_PATH, "mobile-v1.0.3-beta.1", "WorkNote-v1.0.3-android-beta.1.apk", 6, 93)
        self.assertEqual(refresh.count_public_assets([row], TS, refresh.GITHUB_SOURCE)["androidRequests"], 6)

    def test_windows_setup_and_portable_are_independent_downloads(self):
        tag = "windows-v1.2.0-beta.1"
        name = "WorkNote-Windows-x64-Setup-v1.2.0-beta.1.exe"
        setup = {"id": 9, "name": name, "download_count": 7,
                 "browser_download_url": f"{refresh.GITHUB_ORIGIN}{refresh.GITHUB_REPO_PATH}/releases/download/{tag}/{name}"}
        row = release(refresh.GITHUB_ORIGIN, refresh.GITHUB_REPO_PATH, tag,
                      "WorkNote-Windows-x64-beta.1.zip", 5, 8, extra=[setup])
        result = refresh.count_public_assets([row], TS, refresh.GITHUB_SOURCE)
        self.assertEqual(result["windowsRequests"], 12)
        self.assertEqual(len(result["windowsReleases"]), 2)
        invalid = json.loads(json.dumps(row))
        invalid["assets"][-1]["browser_download_url"] = "https://evil.example/setup.exe"
        with self.assertRaises(ValueError):
            refresh.count_public_assets([invalid], TS, refresh.GITHUB_SOURCE)

    def test_relaunch_counts_separately_from_legacy_same_version(self):
        rows = [android(refresh.GITHUB_SOURCE, "1.0.0", 5, 1),
                release(refresh.GITHUB_ORIGIN, refresh.GITHUB_REPO_PATH, "mobile-v1.0.0-relaunch.1", "WorkNote-v1.0.0-android.apk", 8, 2)]
        result = refresh.count_public_assets(rows, TS, refresh.GITHUB_SOURCE)
        self.assertEqual(result["androidRequests"], 13)

    def test_invalid_assets_are_not_zero(self):
        record = android(refresh.GITEA_SOURCE, "1.2.3", 9, 2)
        for change in [{"download_count": True}, {"download_count": "-2"}, {"download_count": -1},
                       {"browser_download_url": "https://evil.example/apk"}]:
            broken = json.loads(json.dumps(record))
            broken["assets"][0].update(change)
            with self.assertRaises(ValueError):
                refresh.count_public_assets([broken], TS)
        with self.assertRaises(ValueError):
            refresh.count_public_assets([record, record], TS)

    def test_refresh_independent_sources_and_fallback(self):
        with tempfile.TemporaryDirectory() as temp:
            out = Path(temp) / "stats.json"
            old = {"schema": 1,
                   "downloads": refresh.count_public_assets([android(refresh.GITEA_SOURCE, "1.2.3", 5, 2)], TS),
                   "githubDownloads": refresh.count_public_assets([], TS, refresh.GITHUB_SOURCE)}
            out.write_text(json.dumps(old))
            hosted = {**old, "downloads": {**old["downloads"], "asOf": "2025-03-02T01:02:03Z", "androidRequests": 7}}
            with patch.object(refresh, "fetch_public_releases", side_effect=TimeoutError), \
                 patch.object(refresh, "fetch_github_releases", return_value=[android(refresh.GITHUB_SOURCE, "1.2.3", 3, 1)]), \
                 patch.object(refresh, "get_json", return_value=(hosted, {})):
                x = refresh.refresh(out)
            self.assertEqual(x["downloads"]["status"], "stale")
            self.assertEqual(x["downloads"]["androidRequests"], 7)
            self.assertEqual(x["downloads"]["asOf"], "2025-03-02T01:02:03Z")
            self.assertEqual(x["githubDownloads"]["androidRequests"], 3)
            self.assertEqual(x["installations"]["status"], "unconfigured")
            self.assertIsNone(x["installations"]["android"])
            self.assertEqual(json.loads(out.read_text()), x)

    def test_activation_unconfigured_and_verified_summary(self):
        self.assertEqual(refresh.activation_snapshot("")["status"], "unconfigured")
        self.assertIsNone(refresh.activation_snapshot("")["android"])
        with patch.object(refresh, "get_json", return_value=({"schema": 1, "scope": "anonymous-opt-in-first-launch-reports", "android": 2, "ios": 0}, {})) as get:
            x = refresh.activation_snapshot("https://stats.example")
            get.assert_called_once_with("https://stats.example/api/mobile/install-stats/summary")
            self.assertEqual(x["android"], 2)
        with patch.object(refresh, "get_json") as get:
            self.assertEqual(refresh.activation_snapshot("http://stats.example")["status"], "unavailable")
            get.assert_not_called()

if __name__ == "__main__":
    unittest.main()
