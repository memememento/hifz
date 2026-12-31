// Renders the app icons and the iPhone launch images from icon.svg. Run after changing the icon.
import { chromium } from 'playwright'
import { readFileSync, writeFileSync } from 'node:fs'
const svg = readFileSync('public/icons/icon.svg', 'utf8'), channel = process.env.CHANNEL
const b = await chromium.launch(channel ? { channel } : {}), p = await b.newPage()
const shot = async (w, h, html, path) => { await p.setViewportSize({ width: w, height: h }); await p.setContent(`<style>*{margin:0}body{width:${w}px;height:${h}px;overflow:hidden}svg{display:block}</style>${html}`); await p.screenshot({ path }) }
const at = s => svg.replace('<svg ', `<svg width="${s}" height="${s}" `)
await shot(180, 180, at(180), 'public/icons/apple-touch-icon.png'); await shot(192, 192, at(192), 'public/icons/icon-192.png'); await shot(512, 512, at(512), 'public/icons/icon-512.png')
await shot(512, 512, `<div style="background:#1C4F3A;padding:51px;width:410px;height:410px">${at(410)}</div>`, 'public/icons/maskable-512.png')
const mark = readFileSync('index.html', 'utf8').match(/<div id="boot"[^>]*>(<svg.*?<\/svg>)/s)[1]
const sizes = [[320, 568, 2], [375, 667, 2], [414, 896, 2], [375, 812, 3], [390, 844, 3], [393, 852, 3], [402, 874, 3], [414, 736, 3], [414, 896, 3], [420, 912, 3], [428, 926, 3], [430, 932, 3], [440, 956, 3], [744, 1133, 2], [820, 1180, 2], [834, 1194, 2], [1024, 1366, 2]]
const c = b.contexts()[0]; const tags = []
for (const [w, h, r] of sizes) { const name = `${w * r}x${h * r}.png`; await shot(w * r, h * r, `<div style="background:#F6F2E9;width:100%;height:100%;display:grid;place-items:center">${mark.replace('<svg ', `<svg width="${64 * r}" height="${64 * r}" `)}</div>`, `public/splash/${name}`); tags.push(`<link rel="apple-touch-startup-image" media="(device-width:${w}px) and (device-height:${h}px) and (-webkit-device-pixel-ratio:${r}) and (orientation:portrait)" href="./splash/${name}" />`) }
void c; writeFileSync('scripts/splash.html', tags.join('\n    ')); await b.close()
