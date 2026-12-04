// The newsroom apps' builds for the website's Downloads page: the GitHub Releases of the apps repo (APPS_REPO). Its
// mobile workflows publish every successful main-branch build as a release (.github/scripts/release.sh there), with
// one file named jv-<app>-<platform>.<ext>. Release files download without a GitHub account, so the page links them
// directly. Plain fetch calls, so mongodb stays the only dependency.
//
// GitHub's API allows 60 requests an hour per IP address without a token, and Render's free services share their
// outgoing addresses, so the API often answers 403 there. Then (or when the API fails otherwise) the list comes from
// the public releases feed (github.com/<repo>/releases.atom), which isn't rate limited: the latest 10 releases. The
// feed has no file sizes, so each file is asked for its size (a HEAD request to the release file, which isn't
// rate limited either). A GITHUB_TOKEN (fine-grained, public repositories read-only) gives 5,000 API requests an hour.

const API = 'https://api.github.com';

// Release file name → which app and platform: jv-admin-android.apk, jv-studio-ios-simulator.zip, jv-reporter-ios.ipa
const FILE = /^jv-(admin|reporter|studio)-(android|ios-simulator|ios)\.(apk|zip|ipa)$/;
function kindOf(name) {
  const m = FILE.exec(String(name));
  if (!m) return null;
  const [, app, p] = m;
  return { app, platform: p === 'android' ? 'android' : 'ios', kind: p === 'android' ? 'apk' : p === 'ios-simulator' ? 'simulator' : 'device' };
}

const EXT = { android: 'apk', 'ios-simulator': 'zip', ios: 'ipa' };
// A release tag made by release.sh: <app>-<platform>-<YYYYMMDD>-<run>-<attempt>
const TAG = /^(admin|reporter|studio)-(android|ios-simulator|ios)-\d{8}-\d+-\d+$/;
const unxml = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

// repo: "owner/name"; token: optional (see the top of this file)
function createApps({ repo, token = '', pages = 3, timeoutMs = 30000, fetchImpl = fetch, log = console }) {
  const headers = { accept: 'application/vnd.github+json', 'user-agent': 'jaathiya-vaarthalu-api', 'x-github-api-version': '2022-11-28', ...(token && { authorization: `Bearer ${token}` }) };

  // The builds, newest first: { id, app, platform, kind, name, size, date, url (the file), page (the release) };
  // size is null if it can't be found
  async function list() {
    try { return await fromApi(); } catch (e) {
      log.error(`GitHub releases API: ${e.message}; using the releases feed`);
      return fromFeed();
    }
  }

  async function fromFeed() {
    const r = await fetchImpl(`https://github.com/${repo}/releases.atom`, { headers: { accept: 'application/atom+xml', 'user-agent': headers['user-agent'] }, signal: AbortSignal.timeout(timeoutMs) });
    if (!r.ok) throw new Error(`GitHub releases feed: HTTP ${r.status}`);
    const out = [];
    for (const [, entry] of (await r.text()).matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
      const tag = unxml(((/<id>[^<]*\/([^/<]+)<\/id>/.exec(entry)) || [])[1] || '');
      const m = TAG.exec(tag);
      const date = ((/<updated>([^<]+)<\/updated>/.exec(entry)) || [])[1];
      if (!m || !date) continue;
      const name = `jv-${m[1]}-${m[2]}.${EXT[m[2]]}`;
      out.push({ id: tag, ...kindOf(name), name, size: null, date: new Date(date).toISOString(),
        url: `https://github.com/${repo}/releases/download/${encodeURIComponent(tag)}/${name}`, page: `https://github.com/${repo}/releases/tag/${encodeURIComponent(tag)}` });
    }
    await Promise.all(out.map(async (b) => { b.size = await sizeOf(b.url); }));
    return out.sort((a, b) => (a.date < b.date ? 1 : -1));
  }

  // A release file's size: GitHub redirects the download to its file host, which answers a HEAD with the length
  async function sizeOf(url) {
    try {
      const r = await fetchImpl(url, { method: 'HEAD', redirect: 'follow', headers: { 'user-agent': headers['user-agent'] }, signal: AbortSignal.timeout(timeoutMs) });
      const n = Number(r.ok && r.headers.get('content-length'));
      return n > 0 ? n : null;
    } catch { return null; }
  }

  async function fromApi() {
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
