// The app builds for the Downloads page (src/apps.js) against a stand-in GitHub releases API: which release files
// count, their shape and order. Run: npm test
const assert = require('node:assert');
const { createApps, kindOf } = require('../src/apps');

assert.deepStrictEqual(kindOf('jv-admin-android.apk'), { app: 'admin', platform: 'android', kind: 'apk' });
assert.deepStrictEqual(kindOf('jv-studio-ios-simulator.zip'), { app: 'studio', platform: 'ios', kind: 'simulator' });
assert.deepStrictEqual(kindOf('jv-reporter-ios.ipa'), { app: 'reporter', platform: 'ios', kind: 'device' });
assert(kindOf('app-release.apk') === null && kindOf('jv-web.zip') === null && kindOf('jv-admin-android.apk.sha256') === null, 'only the release files');

const file = (id, name, o = {}) => ({ id, name, size: 1000, state: 'uploaded', created_at: '2026-01-01T00:00:00Z', browser_download_url: `https://github.com/o/r/releases/download/t${id}/${name}`, ...o });
const rel = (tag, date, assets, o = {}) => ({ tag_name: tag, published_at: date, draft: false, html_url: `https://github.com/o/r/releases/tag/${tag}`, assets, ...o });
const RELEASES = [
  rel('admin-android-20261119-5-1', '2026-11-19T10:00:00Z', [file(1, 'jv-admin-android.apk')]),
  rel('studio-android-20261127-9-1', '2026-11-27T11:36:36Z', [file(2, 'jv-studio-android.apk'), file(3, 'notes.txt')]),
  rel('reporter-android-20261128-2-1', '2026-11-28T10:00:00Z', [file(4, 'jv-reporter-android.apk')], { draft: true }),
  rel('admin-ios-20261129-3-1', '2026-11-29T10:00:00Z', [file(5, 'jv-admin-ios.ipa'), file(6, 'jv-admin-ios-simulator.zip', { state: 'starter' })]),
];
const FEED = `<?xml version="1.0" encoding="UTF-8"?><feed xmlns="http://www.w3.org/2005/Atom">
<entry><id>tag:github.com,2008:Repository/1/studio-android-20261127-9-1</id><updated>2026-11-27T11:36:36Z</updated><title>Studio</title></entry>
<entry><id>tag:github.com,2008:Repository/1/admin-ios-20261129-3-1</id><updated>2026-11-29T10:00:00Z</updated><title>Admin</title></entry>
<entry><id>tag:github.com,2008:Repository/1/v1.0</id><updated>2026-11-30T10:00:00Z</updated><title>Not an app build</title></entry></feed>`;
const calls = [];
let apiDown = false;
const fetchImpl = async (url, o) => {
  calls.push({ url, auth: o.headers.authorization });
  if (url.endsWith('/releases.atom')) return { ok: true, status: 200, text: async () => FEED };
  // A release file: its size from a HEAD request (the Admin iPhone file has none)
  if (o.method === 'HEAD') return { ok: true, status: 200, headers: new Map([['content-length', url.endsWith('.apk') ? '81804144' : '0']]) };
  if (apiDown) return { ok: false, status: 403 };
  return { ok: true, status: 200, json: async () => RELEASES };
};

(async () => {
  const l = await createApps({ repo: 'o/r', fetchImpl }).list();
  assert.deepStrictEqual(l.map((a) => a.id), [5, 2, 1], 'released app files only (no drafts, unfinished uploads or other files), newest first');
  assert.deepStrictEqual(l[1], { id: 2, app: 'studio', platform: 'android', kind: 'apk', name: 'jv-studio-android.apk', size: 1000, date: '2026-11-27T11:36:36Z',
    url: 'https://github.com/o/r/releases/download/t2/jv-studio-android.apk', page: 'https://github.com/o/r/releases/tag/studio-android-20261127-9-1' });
  assert(calls[0].url === 'https://api.github.com/repos/o/r/releases?per_page=100&page=1' && !calls[0].auth, 'public API, no token');

  // With a token, it is sent to the API
  await createApps({ repo: 'o/r', token: 'tok', fetchImpl }).list();
  assert.strictEqual(calls[calls.length - 1].auth, 'Bearer tok');

  // When the API refuses (e.g. Render's shared address used up the hourly limit), the releases feed is read instead
  apiDown = true;
  const errors = [];
  const f = await createApps({ repo: 'o/r', fetchImpl, log: { error: (m) => errors.push(m) } }).list();
  assert.deepStrictEqual(f.map((a) => a.id), ['admin-ios-20261129-3-1', 'studio-android-20261127-9-1'], 'app releases from the feed, newest first');
  assert.deepStrictEqual(f[1], { id: 'studio-android-20261127-9-1', app: 'studio', platform: 'android', kind: 'apk', name: 'jv-studio-android.apk', size: 81804144, date: '2026-11-27T11:36:36.000Z',
    url: 'https://github.com/o/r/releases/download/studio-android-20261127-9-1/jv-studio-android.apk', page: 'https://github.com/o/r/releases/tag/studio-android-20261127-9-1' });
  assert(f[0].name === 'jv-admin-ios.ipa' && f[0].kind === 'device' && f[0].size === null && /HTTP 403/.test(errors[0]), 'no size rather than 0');
  console.log('all app build checks passed');
})().catch((e) => { console.error(e); process.exitCode = 1; });
