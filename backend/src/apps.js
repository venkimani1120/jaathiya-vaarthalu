// The newsroom apps' builds for the website's Downloads page: the GitHub Releases of the apps repo (APPS_REPO). Its
// mobile workflows publish every successful main-branch build as a release (.github/scripts/release.sh there), with
// one file named jv-<app>-<platform>.<ext>. Release files download without a GitHub account, so the page links them
// directly. Plain fetch calls to the public GitHub API (no token needed), so mongodb stays the only dependency.

const API = 'https://api.github.com';

// Release file name → which app and platform: jv-admin-android.apk, jv-studio-ios-simulator.zip, jv-reporter-ios.ipa
const FILE = /^jv-(admin|reporter|studio)-(android|ios-simulator|ios)\.(apk|zip|ipa)$/;
function kindOf(name) {
  const m = FILE.exec(String(name));
  if (!m) return null;
  const [, app, p] = m;
  return { app, platform: p === 'android' ? 'android' : 'ios', kind: p === 'android' ? 'apk' : p === 'ios-simulator' ? 'simulator' : 'device' };
}

// repo: "owner/name"
function createApps({ repo, pages = 3, timeoutMs = 30000, fetchImpl = fetch }) {
  const headers = { accept: 'application/vnd.github+json', 'user-agent': 'jaathiya-vaarthalu-api', 'x-github-api-version': '2022-11-28' };

  // The builds, newest first: { id, app, platform, kind, name, size, date, url (the file), page (the release) }
  async function list() {
    const out = [];
    for (let page = 1; page <= pages; page++) {
      const r = await fetchImpl(`${API}/repos/${repo}/releases?per_page=100&page=${page}`, { headers, signal: AbortSignal.timeout(timeoutMs) });
      if (!r.ok) throw new Error(`GitHub releases: HTTP ${r.status}`);
      const rels = await r.json();
      for (const rel of rels) {
        if (rel.draft) continue;
        for (const f of rel.assets || []) {
          const k = f.state === 'uploaded' && kindOf(f.name);
          if (k) out.push({ id: f.id, ...k, name: f.name, size: f.size, date: rel.published_at || f.created_at, url: f.browser_download_url, page: rel.html_url });
        }
      }
      if (rels.length < 100) break;
    }
    return out.sort((a, b) => (a.date < b.date ? 1 : -1));
  }

  return { list };
}

module.exports = { createApps, kindOf };
