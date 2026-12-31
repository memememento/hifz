# Hifz

A private Qur'an memorisation and revision app for one person. It runs in the browser, installs to the iPhone Home Screen, and works offline. There is no account and no server: every record stays on the device.

## Run it

```bash
npm install
```
```bash
npm run dev
```

`npm run build` writes the finished site to `dist`. `npm run preview` serves that build at http://127.0.0.1:4173.

## Test it

```bash
npm test
```
```bash
npm run build && npm run test:e2e
```

The first command checks the Qur'an data, revision engine, planner, storage, backup and importer. The second drives the finished build in Chrome at three screen sizes, and needs Google Chrome installed.

## Install on iPhone

The app must first be hosted at an `https` address.

1. Open the address in Safari.
2. Tap Share. On newer iPhones it is inside the ••• menu beside the address.
3. Choose Add to Home Screen, then Add.
4. Open Hifz from its icon and wait a few seconds the first time, so the text is stored for offline use.

Install **before** entering records. iPhone keeps the installed app's storage apart from Safari's.

## Back up and restore

Settings, then Backup and restore, then Save backup file. Choose Save to Files and pick iCloud Drive. Weekly is a good habit, because deleting the app deletes its records.

To restore, choose the file on the same screen. It is checked first. *Replace* swaps everything for the backup. *Merge* adds only what is missing. A copy of the current records is kept either way. The app also keeps its last seven automatic copies, which undo mistakes but do not survive deleting the app.

## Import from Tarteel

Tarteel offers no way for other apps to read your history. Its website can export it: account page, Download your data, Manage, request an export including Quran engagement, then download the ZIP within seven days. In Hifz, open Settings, then Tarteel import, and choose the ZIP.

Tarteel does not publish the file's layout. The reader has been tested only with made-up files and **still needs a real export to confirm it**. If it does not recognise a file it saves nothing and lists what it found. New field names go in `src/lib/tarteel/parse.ts`.

## Deploy

Any static host works, at a domain root or in a sub-folder. `.github/workflows/deploy.yml` publishes to GitHub Pages, only when started by hand. A published site is public, and its code includes the 22 surahs listed as not memorised in `src/lib/baseline.ts`. It contains no name and none of your records.

## How it is built

React, TypeScript and Vite, with IndexedDB storage through Dexie and hand-drawn SVG charts.

The dome behind every screen is `src/ui/dome.ts`, one WebGL shader with no library. Each of the 604 tiles is a page, coloured by its status. `src/ui/Stage.tsx` moves the camera between scenes, links it to scrolling and touch, and draws only while something is moving. Where WebGL is unavailable a plain canvas version is drawn instead, and with Reduce Motion on, the camera jumps rather than flies. After changing the icon, run `CHANNEL=chrome node scripts/build-icons.mjs`.

| Folder | Holds |
| --- | --- |
| `src/lib` | Rules with no interface: Qur'an lookups, revision engine, queue, planner, analytics, Tarteel reader |
| `src/db` | Storage, every write, backup and restore |
| `src/ui`, `src/screens` | Interface |
| `scripts` | Rebuilds the Qur'an data and icons from their sources |
| `tests` | Unit and end-to-end tests |

See [docs/DATA-MODEL.md](docs/DATA-MODEL.md) for what is stored and how.

## Sources

Text: Tanzil Project, Uthmani 1.1, unchanged, CC BY 3.0, https://tanzil.net. Line layout: Quran.com, 604-page Madinah Mushaf. Both are compared ayah by ayah whenever the data is rebuilt. The newer Madinah printing places 56 ayahs on a neighbouring page. Fonts: Amiri Quran and Fustat, SIL Open Font Licence. Four surah names are respelled to the standard hamza; ayah text is never altered.
