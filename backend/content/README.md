# Content guide

Everything on the website comes from the files in this folder. To change the site, edit a file here (on GitHub: open the file, click the pencil, then **Commit changes**). The site updates by itself in about five minutes.

If a file has a mistake, the deploy stops and the live site stays as it was. To see what went wrong, open the `jaathiya-vaarthalu-api` service in the Render dashboard, click the failed deploy, and read the list of problems in its log.

Times are India time, written as `2026-10-10 09:30`. Dates are written as `2026-10-10`.

## News from the news desk app

The website reads the desk app's database every 2 minutes (the API service reads it, and the website reads the API), so changes show up within about 4 minutes. It shows:

- **Approved news** (reporter, desk and e-paper news, once an editor approves it). A story is on the site within about 4 minutes of approval, at `/article/<its id>/`. The lists, search and sitemaps show the last 90 days (`NEWS_DAYS` on the API service); older stories still open from their link.
- **Published e-papers**: each edition links to the desk app's reader (`/e/<link>`).

Edit or delete these stories in the desk app, not here. A story changed or taken back in the desk app changes or leaves the site within about 4 minutes. Stories here and editions in `epaper.json` are still shown next to them. The desk sections map to these website sections: State → `state`, District and Constituency → `district`, Sports → `sports`, Business → `business`.

Changes to the files in this folder go live when Render redeploys the API service after the commit, in about 2 to 3 minutes, and the website picks them up within 2 more minutes. Scheduled stories (`published_at` in the future) and ad dates take effect within about 4 minutes of their time.

## Add a story: `articles/<web-address>.json`

The file name becomes the story's web address, so `articles/guntur-rain-alert.json` is published at `/article/guntur-rain-alert/`. Use lowercase English letters, numbers and dashes. Don't change the name after the story is published, or old links will break.

```json
{
  "title": "గుంటూరులో భారీ వర్షం",
  "summary": "One or two sentences shown under the headline and in search results.",
  "body": "<p>First paragraph.</p><p>Second paragraph.</p>",
  "image": "images/2026/10/guntur-rain.jpg",
  "section": "state",
  "author": "Reporter name",
  "published_at": "2026-10-10 09:30",
  "breaking": false
}
```

- **Required:** `title`, `body` and `published_at`. Everything else is optional.
- **`body`:** HTML. Wrap each paragraph in `<p>…</p>`. Use `<h2>` for subheadings and `<a href="…">` for links.
- **`section`:** a `slug` from `categories.json`, such as `politics`, `state`, `national`, `sports`, `cinema` or `business`.
- **`image`:** first upload the photo to `images/` (JPG or WebP, ideally 1280 px wide and under 300 KB), then put its path here. A full `https://` link also works.
- **`published_at` in the future:** the story stays hidden and goes live within about 4 minutes of that time.
- **`"draft": true`:** keeps the story off the site.
- **`"breaking": true`:** shows the story in the red ticker. Set it back to `false` when the news is no longer breaking.
- **`"updated_at": "2026-10-10 14:00"`:** optional. Tells Google when you corrected a story.

## E-paper: `epaper.json`

PDFs are too big to keep in the repo, so each edition goes on a GitHub Release:

1. In the repo, go to **Releases** → **Draft a new release**.
2. In **Choose a tag**, type `epaper-2026-10-10` and click **Create new tag**. Use the same text as the title.
3. Drag the PDF into the attachments box and click **Publish release**.
4. Right-click the PDF under **Assets**, choose **Copy link address**, and add an entry to the **top** of `epaper.json`:

```json
[
  { "date": "2026-10-10", "pdf": "https://github.com/venkimani1120/jaathiya-vaarthalu/releases/download/epaper-2026-10-10/2026-10-10.pdf", "thumb": "images/epaper/2026-10-10.jpg" }
]
```

- **`thumb`** (optional): a picture of the front page, uploaded to `images/epaper/`.
- **`name`** (optional): for days with more than one edition, for example `"Guntur"`.

The repo must be **public** for readers to open Release files. If it is private, put the PDFs on Google Drive (share as "Anyone with the link") and paste that link as `pdf` instead.

## Ads: `ads.json`

```json
[
  { "slot": "inline", "image": "images/ads/shop.jpg", "link": "https://shop.example", "start": "2026-10-01", "end": "2026-10-31" }
]
```

The ad is shown under every story between `start` and `end`, which are both optional. Only the `inline` slot is used. If several ads are live, one is picked at each rebuild.

## Sections: `categories.json`

Each section has a `slug` (its web address: lowercase letters, numbers and dashes), a `name_en` and, optionally, a `name_te`. The order in the file is the order in the menu. Don't change a slug once the section has stories.

## Paper details: `site.json`

This file holds the newspaper's name, tagline, editor, RNI number, address, phone and `whatsapp` number, where advertising and subscription enquiries are sent. It also holds the ad sizes and subscription plans with their prices. A `price` of `null` shows "Contact us for the price".

### The news bulletin presenter: `presenter` in `site.json`

The News Bulletin player can show a staff member as its AI news reader. A studio picture of them at the news desk (the paper's header and logo behind them) fills the player, and while the AI voice reads the news, the website switches between pictures with the mouth closed, half open and open, so they seem to speak. It's labelled **AI news reader / AI న్యూస్ రీడర్**, because the voice and the movement are made by the computer. Without a presenter the player shows the logo.

**Get written consent first.** The person must agree in writing to their face being used this way, and can withdraw. To remove the presenter, delete the `presenter` block.

**Make the pictures.** Every picture is the same studio scene, 1280 × 720 pixels (16:9), and only the mouth changes:

| Picture | Mouth | Eyes | Needed |
|---|---|---|---|
| `closed.jpg` | closed | open | yes |
| `half.jpg` | half open, as in the middle of a word | open | recommended |
| `open.jpg` | open, as when saying "ఆ" | open | yes |
| `blink.jpg` | closed | shut | optional (for blinking) |

Keep the person in the left half and the top-right corner plain: the player puts its labels there, and on wider screens the headline covers the bottom quarter. Photos taken on a stand with the same light, or one photo with the mouth changed in an editor, both work.

**Add them.** Put the pictures in `images/presenter/` and add this to `site.json`, at the same level as `"phone"`:

```json
"presenter": {
  "name_te": "రాజేష్",
  "name_en": "Rajesh",
  "closed": "images/presenter/closed.jpg",
  "half": "images/presenter/half.jpg",
  "open": "images/presenter/open.jpg",
  "blink": "images/presenter/blink.jpg"
}
```

Leave out `half` or `blink` if you don't have them. A missing picture or name stops the deploy with a message saying which.
