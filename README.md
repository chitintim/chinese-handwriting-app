# 墨字帖 Mòzìtiè

## Hey guys, it's Tim 👋

I vibe-coded this while spending a lot of time sitting with my mom in hospital.

She was a devoted Buddhist for a very long time (皈依 many years ago), and 抄心經 was something close to her heart. Me? I wouldn't call myself a Buddhist — more someone slowly learning about it. This gave me something calm to do with my hands (and my brain) while I was there.

It started as “I just want a nice way to 抄心經 on my e-ink tablet”. One sutra, simple.

Then my ADHD brain and Claude got involved. A couple of days later there's a full on library, a brush engine that reads pen pressure and tilt, stroke-order animations, 解說, a scroll-style export, a phone mode… 😅 Thanks, Claude.

Add it to the pile of my countless half finished vibe-coding projects — except this one I actually use.

Funny thing about that tablet: the iReader was actually a gift for Mom, back when she could still read. She'd mentioned long reads were getting hard, and I thought an e-ink tablet might help. It became the thing I 抄經 on, sitting next to her.

Mom has since passed. This is for her.

嗨，我是 Tim。這個小工具，是我在醫院陪媽媽的日子裡慢慢做出來的。媽媽是虔誠的佛教徒，很多年前已經皈依；我自己不算是佛教徒，只是在慢慢學習。抄抄經、寫寫字，讓那段時間多了一份安靜。這部 iReader，本來是買給媽媽看書用的；後來，它陪著我在她身邊抄經。本來只想好好抄一篇《心經》，結果一不小心越做越大……（謝謝 Claude 😅）

媽媽已往生，謹以此紀念她。

*In loving memory of Mom.* 🙏

願以此功德，迴向媽媽，往生淨土，花開見佛。

### If this is useful to you 隨喜 🙏

It's free and always will be. If you'd like to give something back, please consider a kind donation to one of these:

- **[Dana-Farber Cancer Institute](https://danafarber.jimmyfund.org/site/Donation2?df_id=10522&mfc_pref=T&10522.donation=form1)** (Boston) — Mom was treated for ovarian cancer, and we spent a couple of months at Dana-Farber. The people there are incredible. On that form you can direct your gift to the **Gynecologic Oncology Program** (which covers ovarian cancer).
- **[西方寺 Western Monastery](https://www.wm.org.hk/)** (荃灣, Hong Kong) — where Mom spent so much of her time 禮佛. If you're ever in Hong Kong, it's a beautiful, peaceful place to visit — 隨喜 there in person if you like.

---

## What is this?

**Tracing practice for Chinese calligraphy and sutra copying (抄經, 臨帖), built for e-ink tablets like the iReader Smart 6C Pro.** It also runs on phones, iPad + Apple Pencil and any modern browser.

A light-grey kai glyph sits in every cell, like tracing paper, and you ink over it with a pen or your finger. No accounts, no ads, nothing uploaded.

**Contents:**
[Get it](#get-it) ·
[Features](#features) ·
[Library](#library) ·
[Privacy](#privacy) ·
[Device notes & FAQ](#device-notes--faq) ·
[Nerdy bits](#nerdy-bits) ·
[Licenses & credits](#licenses--credits) ·
[Changelog](#changelog)

---

## Get it

| Device | How |
|---|---|
| Android / e-ink tablet | Install the APK (below) |
| iPhone / iPad | Open the web version in Safari and **Add to Home Screen** |
| Computer / any browser | Open the web version |

### Android APK

1. Download **<https://github.com/chitintim/chinese-handwriting-app/releases/latest/download/moxie.apk>** (all versions: [Releases](https://github.com/chitintim/chinese-handwriting-app/releases); install page: <https://chitintim.github.io/chinese-handwriting-app/download/>).
2. Open the file. If asked, allow your browser or file manager to install from unknown sources (未知來源), then tap Install.
3. Updates: the app checks GitHub for a newer release (at most once a day, or via 設定 → 檢查更新) and can download and install it itself. The new APK installs over the old one and keeps all your data.

Needs Android 7.0+ (API 24) with Android System WebView. Works fully offline.

### Web version

**<https://chitintim.github.io/chinese-handwriting-app/>**

Works offline after the first visit. When a new version is out, an "update available" card (有新版本) appears on the home screen. Nothing reloads by itself, so you never lose ink.

### iPhone / iPad

- No App Store app, so use the web version in **Safari**.
- **Add to Home Screen** (Share button → 加入主畫面) and open it from the icon. Safari can wipe a plain tab's site data, ink included, after about 7 days without a visit. A Home Screen web app is exempt. The app reminds you once.
- Still back up now and then: 我的作品 → 備份全部.
- iPad + Apple Pencil gets the tablet layout with pressure and tilt. 螢幕類型 starts as 一般螢幕 (light-grey solid grid) there; it is under 設定 → 進階選項.

### Phones

When the screen's short side is under 520 px, the app switches to a one-character-at-a-time layout (or force it via 設定 → 進階選項 → 版面 → 手機): big cell, a strip showing the 3 characters before and after, section title and progress, buttons for 上一字, 下一字, 撤銷 and 筆順, and 更多 for everything else (清除此字, 解說, 儲存／分享 and this copy's options). Write with a finger or stylus; finger stroke width follows speed (slower = thicker). When you finish a character, it moves on after a short pause.

Ink is stored exactly as on the tablet layout, so you can start on a tablet and continue on a phone (move data with 設定 → 資料 → 備份全部 / 從備份還原).

### Data stays separate

The web app and the APK keep separate storage (設定 → 資料 says so too). To move between them, make a backup in one (設定 → 資料 → 備份全部) and restore it in the other (從備份還原 → 合併).

---

## Features

### Interface language
- **繁 | 简 | EN** in the top bar (on a phone: on the home screen and 設定; also 設定 → 語言) switches the language of the *controls*: traditional Chinese (default), simplified Chinese, or English. A new device picks it from the browser language. The texts, the characters you trace and the 落款 stay Chinese, and so do the file names of exports and backups. In English, the library shows **both languages**: every category, title, author, dynasty, description and chapter name has the English under the Chinese (search finds either), and the 解說 notes are shown in English (key lines and terms keep their Chinese, with an English rendering) with an English | 中文 switch; the writing sheet itself, exports and prints stay Chinese. This is separate from the traditional / simplified choice for the text you write (繁簡).

### Templates and fonts
- **Modes:** 描 (trace the grey template, default), 臨 (copy from a small reference), 默 (write from memory, with a hint button).
- **Template fonts** (字型, on 調整選項 and under 設定 → 字帖): 楷書 AR PL UKai (default; covers the whole library plus GB2312 / Big5, so custom texts work too), 正楷 TW-Kai, 行楷 Ma Shan Zheng, 硬筆 LXGW WenKai. A character missing from one font falls back to the next, per character.
- **Sizes:** six cell sizes.
- **Grids:** 米字格, 田字格 or none, with the outer frame toggled separately. Tracing style: grey, halftone or outline.
- **E-ink mode** draws guides as black dots by default, because fast refresh modes (極速 / 快刷) drop light greys. 設定 → 進階選項 → 筆測與調校 → 對比測試 shows what your refresh mode actually displays.

### Brush engine
- **Brushes:** 毛筆 (default, fine), 經典, 秀麗筆, 硬筆, 鋼筆, custom.
- Reads pressure and tilt. Line width is for your normal pressure; 筆壓幅度 (small / medium / large) sets how much heavier a hard press gets.
- 3-step pressure calibration (筆測 → 校準): light, normal, hard. A tuning panel lets you build a custom preset and copy its parameters.
- The 筆測 page shows what your pen really reports (pressure, tilt, event rate) and has an edge test.

### Layout
- 直書 (right to left) or 橫書. Optional title page, 迴向偈, date and name line (落款). Punctuation sits small in the cell corner.
- Title, date and signature are traceable too, and your name can become a **seal** (印章).
- Undo, pen-end eraser (if your pen has one), clear page (you can restore it afterwards), **refresh** (a full-screen flash to clear ghosting) and **auto page turn** (1 to 3 s after the last character of the page has all its strokes, default 2). A copy is finished only when you press 完成; a 圓滿完成 screen then offers the next chapter, saving an image and a dedication.
- **Edge margins** avoid the screen edges where pens lose signal (default 3.5 % bottom, 1 % sides and top).

### Bookshelf
Home is a bookshelf: **continue writing** (jumps to your first empty cell), **favourites** (☆ / ★, whole texts or single sections) and the **library** (categories and search). 開始 takes you straight to writing; tap a title for its page, with the options (調整選項), 誦讀, 解說 and printing. Each section tracks progress and completion count. Starting a section you have already finished begins a **new writing** (再抄一遍) and keeps the finished one; 再抄一遍 on an unfinished copy asks first, then puts it away the same way. **My works 我的作品** lists every writing (in progress, finished, archived), newest first, with a small preview, a filter by status and text, 備份全部 at the top, and on each row 繼續 or 儲存／分享, 檢視 and 更多 (回去修改, 備份這份, 刪除). **Custom** takes your own pasted text (the title is optional, and is not written unless you switch 標題 on), kept on your device and included in backups.

### Section notes 解說
82 of the 85 texts have per-section notes: summary, plain-language translation, key lines, glossary, background. The 圓滿完成 screen offers them when you finish a section. **旁邊顯示** puts the plain-language text, or the summary and glossary, beside the writing area. The notes are AI-assisted, for study only.

### Chanting 誦經 · 念佛
For reading aloud, no writing: the black 誦經 button on the home screen, or 誦讀 on a sutra's page. Tap and go; 繼續 on top goes back to where you were.
- **What there is:** 經: 心經, 金剛經, 阿彌陀經, 普門品, 地藏菩薩本願經. 咒: 大悲咒, 往生咒, 滅定業真言, 七佛滅罪真言, 藥師灌頂真言. 讚偈: 爐香讚, 開經偈, 三皈依, 迴向偈, 四弘誓願, 普賢十大願, 地藏讚 and others. 念佛: nine names.
- **法會與功課:** 三時繫念 (中峰國師), a 誦經 session (地藏經 and 金剛經), 燄口跟念, 靈前念誦 and 每日念佛, run step by step without going back to the list; 目錄 reaches every step and 品. The officiant's part (法師) is set smaller and can be folded away; short cues are in brackets. The wording follows published editions: a temple's own book may differ, so follow it and whoever leads there.
- **Easy to read:** large type (24 to 120 px, A− / A+ always on screen), vertical or horizontal, 繁 or 简. A phrase is never cut by the end of a line or page unless it is longer than one.
- **Easy to flip:** tap, swipe, volume keys or big buttons; the footer shows the first phrase of the next page, so your voice can go on while the screen turns. Optional automatic page turning at your own pace.
- **Readings:** 粵拼 or 拼音 beside the difficult characters (般若, 南無 …), all of them, or none. They were compiled with AI help and compared with published texts where we found any; the Cantonese of the mantras and much of the Mandarin of the lesser-used ones have no such source. Please report mistakes.
- **Rounds** (1 to 108, or unlimited), optional opening and closing verses (開經偈, 回向偈 …), your place and your tally per sutra.
- **Dedicate it to someone (迴向給):** optional. With a name, the last page is the 迴向偈 and 「迴向○○○，往生淨土」, and the 念佛 counter shows it too. Chanting keeps its own name: it starts as the one in 設定, and changing it here does not change what your sutra copies are signed with.
- **念佛 counter:** a Buddha's or bodhisattva's name in very large type; tap anywhere to count, 108 to a round, or for 10, 20 or 30 minutes by the clock.

### Stroke order 筆順
Double-tap a cell with a finger (tablet, pen mode only, with palm rejection; 設定 → 進階選項 → 雙擊看筆順), or press the 筆順 button. A popup shows a coarse, e-ink-friendly 4-step animation with stroke numbers and direction arrows; replay, step and speed controls included. Data comes from hanzi-writer-data and follows the **mainland standard**, so some Traditional characters may differ from the Taiwan standard. A few rare characters (mostly 詩經 and 楚辭 variants) have no data and show 「找不到筆順資料」.

### Export
Export re-flows the whole text into a finished piece instead of stitching screen pages together.
- **Formats:** single sheet, **handscroll** (long vertical banner), or paged (PNG per page or one **PDF**), optionally merged into a long image (right to left for 直書, top to bottom for 橫書).
- **Options:** rice paper or white; 朱絲欄 / 烏絲欄 / 米字格 / none; title, 落款 (干支 or Gregorian date + 敬書 / 恭錄 / 沐手敬書), 迴向, seal.
- Works from the current or any archived copy. Max 8192 px per side, about 16 MP.

### Also
- **Offline:** the APK, and the web version after its first load.
- **Backup:** 設定 → 資料 shows the space used, whether the browser promised to keep your data (申請長期保存) and the date of the last backup, and saves a full backup as one compressed `墨字帖-備份-YYYYMMDD.moxie` file (copies, ink, favourites, custom texts, settings; plain `.json` where the browser cannot compress). A single writing, or all writings of one text, can be backed up from 我的作品. Restoring first shows what is in the file, then **merges** (adds and updates, never deletes; a writing that differs on both sides is kept twice) or replaces everything on that device. Older plain `.json` backups still import. A small card on the home screen suggests a backup after 3 finished writings or 14 days.
- **Corrected texts:** every writing remembers a fingerprint of the text it was written against; if the library text is later corrected, opening the writing says so (your strokes are never moved or deleted).
- Settings auto-save.
- Every text has Traditional and Simplified forms you can switch between. The controls are in 繁, 简 or English (see Interface language).

---

## Library

**85 texts, 14 categories, 751 sections, 109,349 characters** (`library/index.json`, version 4). All public domain, split by section, with progress tracked per section. The 心經 is in there, of course.

| Category | Texts | Chars | Examples |
|---|---:|---:|---|
| Buddhist 佛經 | 6 | 9,834 | 心經、金剛經、阿彌陀經、普門品、大悲咒 |
| Daoist 道家 | 2 | 5,883 | 道德經、常清靜經 |
| Primers 蒙學 | 3 | 3,142 | 千字文、三字經、弟子規 |
| Confucian 儒典 | 3 | 21,240 | 大學、中庸、論語 |
| Prose 古文 | 42 | 20,712 | 蘭亭集序、陋室銘、愛蓮說、前後赤壁賦、岳陽樓記、出師表 |
| Poetry 詩 | 5 | 10,605 | 唐詩精選、千家詩精選、古詩十九首、漢魏樂府古詩選 |
| Ci 詞 | 1 | 2,454 | 宋詞精選 |
| Stele rubbings 碑帖名篇 | 4 | 3,871 | 九成宮醴泉銘、玄秘塔碑、大唐三藏聖教序、曹全碑 |
| Calligraphy classics 法帖書論 | 4 | 4,233 | 書譜、祭姪文稿、黃州寒食詩帖、蜀素帖（節選） |
| Small kai 小楷 | 4 | 3,455 | 樂毅論、孝經、東方朔畫贊、曹娥碑 |
| Shijing & Chuci 詩經楚辭 | 2 | 13,063 | 詩經精選、楚辭精選 |
| Qu 曲 | 1 | 550 | 元曲小令 |
| Family maxims 家訓格言 | 3 | 9,007 | 朱子家訓、增廣賢文、菜根譚（前集選） |
| Basics 基礎練習 | 5 | 1,300 | 永字八法、基本筆畫例字、常用字前 500、偏旁部首例字、基礎詞語 |

- **Source:** transcribed from [zh.wikisource.org](https://zh.wikisource.org); each text file's `source` field records the page.
- **Scripts:** Traditional is the script of record. Simplified is derived with OpenCC `t2s` and checked character by character.
- **Editorial rules:** no prefaces, commentary, footnotes or headers; variant glyphs normalised to standard forms; texts that couldn't be verified (some stele rubbings, for instance) are left out.
- **Basics** are character lists, not source texts. The common-character list follows the 《通用規範漢字表》 tier-1 numbering (stroke-count order), not frequency.

### Invariants

1. `body.trad` and `body.simp` match one-to-one in length, CJK character count and punctuation positions (the app aligns cells by character index).
2. Body text has only CJK characters and full-width punctuation `，。、；：？！「」『』《》` (plus a few `（）—·`). No line breaks, annotations, page numbers or wiki markup, no characters outside the BMP, and it ends on sentence-final punctuation.
3. Section `id`s are **never renamed** once published (saved progress is keyed on them).
4. `index.json`'s `version` is an integer and **goes up on every content change**. `chars` / `sections` must match reality.

### Format

`library/index.json`: `{ version, categories: [{id, title:{trad,simp,en}}], texts: [{id, category, title, author, dynasty, file, chars, sections, description}] }`

`library/texts/<id>.json`:

```json
{
  "id": "example-text",
  "title":   {"trad": "題", "simp": "题", "en": "Title"},
  "author":  {"trad": "作者", "simp": "作者", "en": "Author"},
  "dynasty": {"trad": "唐", "simp": "唐", "en": "Tang"},
  "source":  "https://zh.wikisource.org/wiki/...",
  "license": "Public domain (text); transcription from <source>",
  "notes":   "edition, what was left out, editorial choices",
  "sections": [
    {"id": "main", "title": {"trad": "題", "simp": "题", "en": "Title"},
     "body": {"trad": "…。", "simp": "…。"}}
  ]
}
```

Single-section works use the section id `main`; longer ones use stable short ids (`ch01`, `pian01`, pinyin slugs for poems). Every `{trad, simp}` name that the app shows (category `title`; text `title`, `author`, `dynasty`, `description`; section `title` and `author`) also needs an `"en"` string: **printable ASCII**, short, pinyin without tone marks (authors: `Wang Xizhi`; dynasties: `Tang`; section titles like `1 · The assembly`, `Chapter 1`). The English interface shows it under the Chinese name; the build refuses a library text without it. Optional notes live in `library/notes/<textId>.json`: `{id, version, disclaimer, sections: {<sectionId>: {summary, translation, keyLines, glossary, background}}}`, every field as `{trad, simp}`. English notes go in `library/notes/en/<textId>.json` (plain English strings, quoted lines and terms stay Chinese with an English rendering; format in [`docs/NOTES-EN.md`](docs/NOTES-EN.md), checked by the build). For examples, see [`library/index.json`](library/index.json) and [`library/texts/heart-sutra.json`](library/texts/heart-sutra.json).

### Propose a new text

Open an Issue or a Pull Request with the title, author and dynasty (an English title, pinyin author and English dynasty too, if you can), a link to the public-domain source page (zh.wikisource or similar) and the category you'd like. For a PR, a Traditional body is enough; Simplified can be derived with OpenCC. Please check it against the invariants above.

This repo is generated from a private source repository, so accepted PRs are merged into the source by hand and republished. You'll be credited in the commit log or acknowledgements, though this repo's history may not preserve your commit verbatim.

---

## Privacy

- What you write **stays on your device** (IndexedDB, with localStorage as fallback). No accounts, ads, tracking or backend.
- One anonymous **visit count** per app start via [GoatCounter](https://www.goatcounter.com/) (no cookies, nothing personal), just so I know whether it's worth putting effort into keeping this maintained. Skipped with Do Not Track.
- The network is used only to: (1) load the web app and fonts, plus the visit count above; (2) check for APK updates (GitHub Releases API, at most once a day or on demand); (3) check for library updates (reads `library/index.json` and shows 「字帖庫有更新」; you choose whether to download).
- A name you enter under **迴向給** stays on your device too. It is part of images and backup files you export yourself, and nothing else.
- Backups are your job: 我的作品 → 備份全部.

---

## Device notes & FAQ

### iReader Smart 6C Pro (measured)
- 10.3" Kaleido 3, EMR pen; WebView Chrome 113, Android 14. Pen reports pressure 0.094 to 1 and tilt about ±38°; no eraser button.
- Fast refresh modes (極速 / 快刷) binarise light greys, so keep the default **e-ink** screen type (black dotted grid).
- Ghosting: press **refresh** in the toolbar.
- The bottom ~1/10 cell of the screen sometimes loses the pen. **Edge margins** (default 3.5 % bottom) work around it; tune in 設定 → 進階選項 → 邊緣留白, or measure your device with 筆測 → 邊緣測試.
- Run **筆測 → 校準** on first use.

### FAQ

**"App not installed" during install?** An APK signed with a different key (a test build, say) is already there. Uninstall it first, but uninstalling erases its data, so back up before.

**Update button does nothing?** On first use, allow "install unknown apps" for the app: it jumps to the settings page, then come back and tap 更新 again. Or tap 「用瀏覽器下載」 to install by hand.

**White screen or "can't start WebView"?** Android System WebView is disabled or missing. Enable or update it in system settings.

**Where do saved images and backups go?** APK: `Download/墨/` (Android 9 and below need storage permission first). Web: your browser's downloads.

**Web and app progress differ?** They store data separately. Move it with 設定 → 資料 → 備份全部 / 從備份還原 (合併).

**Ink vanished on iPhone?** Safari probably cleared a plain tab's site data. Add to Home Screen and back up regularly.

**No stroke order for a character?** It isn't in hanzi-writer-data (usually a rare variant).

**Template shows in a different font?** The selected font lacks that character, so it fell back to the next one.

---

## Nerdy bits

This is the **publishing repo**: the built app, the open library and the Android packaging source. Development happens in a private repo (my messy workspace :) ) and this one is generated from it wholesale, so don't expect uncompiled dev source.

```
/                    GitHub Pages root = web version: index.html, css/, js/ (plain ES2017, no framework),
                     sw.js, manifest.webmanifest, icon*.png / icon.svg
download/            download page (install steps, licenses and credits)
library/             open library: index.json, texts/, notes/ (+ manifest), strokes/ (+ LICENSE),
                     fonts/ (subsets + licence texts)
apk-www/             same code as the web version (no service worker), copied into the WebView shell at build time
android/             Android WebView shell source (Gradle, Java; package com.chitintim.moxie) + ci/ scripts
.github/workflows/   build-apk.yml: builds and signs the APK on tag push
.nojekyll
```

**Releasing:** push an annotated `vMAJOR.MINOR.PATCH` tag (its message becomes the release notes). GitHub Actions runs `assembleRelease`, signs with the fixed key, verifies with `apksigner`, then creates or updates that tag's Release with **`moxie.apk`** (marked latest). `versionCode = major×10000 + minor×100 + patch`, so a new version always installs over an old one. The signing key lives in no repository. Details in [`android/README.md`](android/README.md).

---

## Licenses & credits

| Item | License |
|---|---|
| **App code** | All rights reserved for now; license to be decided by the author. |
| **Texts** | Classical originals are public domain, transcribed from zh.wikisource (whose site content has its own CC BY-SA terms, see [zh.wikisource.org](https://zh.wikisource.org)). Each text file's `source` and `license` fields record provenance. |
| **Chanted texts** (`library/chant/`) | Classical originals are public domain; transcribed from zh.wikisource and checked against [CBETA](https://www.cbeta.org) electronic texts (used non-commercially, under CBETA's terms). Modern wording written for the app is marked so in its `source` field. |
| **Notes** (`library/notes/`, English: `library/notes/en/`) | AI-assisted, drawing on standard commentaries, for study only (stated in the files). The English translations were checked against the public-domain versions of James Legge, Herbert A. Giles, William Gemmell and Samuel Beal. License: **TBD by the author**. |
| **文鼎 PL 中楷** AR PL UKai | Arphic Public License, (c) 1999 Arphic Technology Co., Ltd. Modified (reduced subset, renamed MoUKai). Source: [freedesktop.org CJKUnifonts](http://www.freedesktop.org/wiki/Software/CJKUnifonts). License text: `library/fonts/ARPHICPL.txt` |
| **全字庫正楷體** TW-Kai | Taiwan Ministry of Digital Affairs; dual-licensed (Open Government Data License v1 / SIL OFL 1.1). Used here under **SIL OFL 1.1**: `library/fonts/OFL-TWKai.txt` |
| **馬善政** Ma Shan Zheng | SIL OFL 1.1, (c) 2018 The Ma Shan Zheng Project Authors: `library/fonts/OFL-MaShanZheng.txt` |
| **霞鶩文楷** LXGW WenKai | SIL OFL 1.1, (c) the LXGW WenKai Project Authors. Renamed MoKai TC / MoKai SC as OFL requires: `library/fonts/OFL.txt` |
| **Stroke data** | [hanzi-writer-data](https://github.com/chanind/hanzi-writer-data) 2.0.1, from [Make Me a Hanzi](https://github.com/skishore/makemeahanzi); outlines come from an Arphic font (AR PL KaitiM) and are distributed under the **Arphic Public License**. Modified (only `strokes` and `medians` kept, repacked in chunks): `library/strokes/LICENSE` |

Fonts are subsets with only the needed characters, renamed MoUKai / MoTWKai / MoMaShan / MoKai, with their license texts shipped in `library/fonts/`.

---

## Changelog

From the [Releases](https://github.com/chitintim/chinese-handwriting-app/releases) tags.

- **v0.17.0** **More to chant**: 地藏菩薩本願經 (13 品) and the 三時繫念 service; ready-made sessions (法會與功課) that run step by step; praises, verses and mantras by themselves; the officiant's part shown apart and foldable; 念佛 by the clock (10, 20 or 30 minutes). The wording follows published editions; a temple's own book may differ, so follow it and whoever leads there.
- **v0.16.0** **Larger interface text**: 設定 has a new 介面字大小 (標準 / 大 / 特大) for menus, buttons, lists and notes, for readers who need them bigger; the writing page, your ink and saved pictures stay exactly as they were.
- **v0.15.0** **A simpler app**: far fewer options in view; 開始 goes straight to writing; a copy is finished only when you press 完成, then offers the next chapter, saving an image and a dedication; one button bar with everything else under 更多; cleared writing can be brought back; an update that cannot finish leaves the old version working; your settings survive a slow start and restoring a backup keeps this device's screen settings; finger writing is never removed by itself; the Back button closes what is open; finished work keeps its own signature and brush whatever you change later; chanting has its own dedication name and larger type on phones; backups are now 備份全部 / 從備份還原; and the app opens with much less to download.
- **v0.14.0** **迴向給**: enter a name and the merit is dedicated in one line, 「迴向○○○往生淨土」 (or 福慧增長): in the 落款 of a sutra you copy, and after the 迴向偈 when you finish chanting. Each copy keeps its own; the name stays on your device. The home card can be folded to one line (收起 / 展開), and stays that way.
- **v0.13.1** The words on the home card, in 關於與隨喜 and at the top of this page, in memory of Mom.
- **v0.13.0** **誦經 · 念佛, a chanting mode**: read six sutras and mantras aloud in large type, with lines and pages that keep phrases whole, easy page flips with a preview of the next phrase, 粵拼 / 拼音 for the difficult characters, rounds, opening and closing verses, automatic page turning, and a 念佛 counter with 108 to a round. Your place and tallies stay on the device.
- **v0.12.1** **白話 band, clearer and smaller**: a small number in the top-right corner of the first character of each sentence on the page matches the numbered entries in the band (the sentence being written is shown inverted; a sentence carried over from the previous page reads "…n"), so it is plain which line of the grid each 白話 line explains. The band takes less of the writing area (about 14–18% of the height in portrait, 20–24% of the width in landscape), so most layouts keep one more line of cells; the title page now marks the first sentence. The numbers are on screen only, never in exports.
- **v0.12.0** **白話 beside the text while copying**: switch on 抄寫時並列白話 in 解說 (or the practice settings) and a reading band beside the page shows the plain modern Chinese of each sentence on that page, with the sentence being written marked (English when the notes are in English, 简 for a 简 copy). The band sits on top in portrait and on the left in landscape; the cells keep their size (the page gives up a row or column). All 82 texts with notes are cut into sentences, each with its 白話 and English, reviewed line by line. Never in exports or prints.
- **v0.11.0** English mode shows the library bilingually: categories, titles, authors and every section title in Chinese with English beside them, and English search. **English 解說 notes** for all 82 texts with notes: summaries, a translation of every section, key lines and glossary terms in Chinese with their English, background; checked against the public-domain translations of Legge, Giles, Gemmell and Beal. An English | 中文 switch in the notes.
- **v0.10.0** Interface language **繁 | 简 | EN** in the top bar (and 設定 → 顯示): every button, setting, menu and message in traditional Chinese, simplified Chinese or English. The texts, the characters you trace and the 解說 notes stay Chinese, and calligraphy terms keep their Chinese name next to the English (描 Trace, 臨 Copy, 默 Memory, 落款 Signature …). The download page and the Android app follow the choice too.
- **v0.9.0** **My works 我的作品**: every writing in one place with previews and filters. 再抄一遍 keeps the finished writing and starts a fresh one. Storage you can see (設定 → 資料) and a 建議備份 reminder. Smaller `.moxie` backups (about 4–5× smaller), backups of one text or one writing, and imports that merge instead of overwriting (nothing on the device is deleted). A notice when a text was corrected after you wrote it. Backup import now works in the Android app.
- **v0.8.0** Simpler settings with live samples (書寫方式 / 字帖外觀 / 筆觸 / 書寫工具 …), 繁體 / 简体 on the start page. Full-resolution exports of any length (螢幕 / 列印 / 高清; long scrolls stay sharp, numbered strips when huge). Print-ready PDF (A4 / A3 / Letter, 150–600 dpi) and blank 描紅 practice sheets. Export names with 第N遍 and the finishing date. Anonymous visit count (GoatCounter, no cookies).
- **v0.7.3** 書寫工具 (自動 / 觸控筆 / 手指) on every new writing and in its own settings group. Trackpad mode removed. One app name, 墨字帖, everywhere.
- **v0.7.2** Writings saved before a text had chapters no longer show under 繼續書寫; they open the chapter list instead of an error.
- **v0.7.1** Texts with chapters open with a quick-start panel (next chapter, one big 開始 / 繼續). Writing choices remembered per text, plus 新字帖預設 for new texts. Pages never load blank (loading state with 重試).
- **v0.7.0** ⌘Z / Ctrl+Z undo. (A trackpad writing mode, withdrawn in v0.7.3.)
- **v0.6.9** Clear space between the 書庫 tiles and the 安裝 App card.
- **v0.6.8** The home intro card on wide screens is one single-column box.
- **v0.6.7** The home intro card stays near the top on narrow screens too.
- **v0.6.6** Simpler start page (big 開始抄寫 / 繼續上次, essentials only, 進階選項 collapsed). 匯出 from the writing page, shelf cards, section list and completion screen. 關於 merged into the intro pop-up.
- **v0.6.5** Intro wording; 西方寺 is now an invitation to visit.
- **v0.6.4** Welcome pop-up (shows once; 關於 → 重看介紹). Sturdier downloads (render, then tap 儲存; share sheet on mobile; APK link fallback). 低延遲筆跡（實驗） toggle.
- **v0.6.3** Fix: the writing area no longer turns solid black on some Android tablets and phones.
- **v0.6.2** Phone screen redesign (自動 with delay chooser, thumb-friendly bars, tappable context strip, landscape). Laptop / wide layout with mouse ink. Home intro card and 關於 page. 筆順 pop-up starts at the next unwritten character, with 上一字 / 下一字.
- **v0.6.1** Phone layout (one character at a time, finger width by speed, context strip, auto-advance). iPad + Apple Pencil support (hover ignored, palm rejection, Safari gestures blocked, Add to Home Screen prompt, 一般螢幕 display mode). PWA icons.
- **v0.6.0** Bookshelf home (continue / favourites / library, search, sort). Library grows to 85 texts in 14 categories (new: 法帖書論, 小楷, 碑帖, 詩經楚辭, 元曲, 家訓格言, 基礎練習). Per-section notes and side-by-side mode. Animated stroke order via finger double-tap or button. Grouped, auto-saving settings. Brush back to the 0.5.1 feel (毛筆 fine as default, 經典 preset), unified width / pressure range, 3-step calibration. UI font fix.
- **v0.5.3** Fix release: reverts to the v0.5.1 brush (removes the thin tail added in 0.5.2).
- **v0.5.2** More realistic 毛筆 (S-curve pressure, 頓筆, trailing tail, speed thinning). New tuning panel, custom presets and parameter copy.
- **v0.5.1** 秀麗筆 (soft tip, the default then) and medium-fine line width. Adaptive wider pressure range and calibration. Signature in settings. Traceable title and 落款 (date + signature).
- **v0.5.0** 33-text library (佛經 / 道家 / 蒙學 / 儒典 / 古文 / 詩 / 詞 / 碑帖) split into sections. Custom texts. 毛筆 ink engine (pressure curve, tilted tip, finishing stroke, smoothing, lower latency). In-app update check and install. Merged long-image export. Larger default glyphs.
- **v0.1.0 – v0.4.0** Early releases: web version and Android APK, download page, font choice, grid and e-ink fast-refresh fixes (v0.3.1), edge margins (v0.4.0).
