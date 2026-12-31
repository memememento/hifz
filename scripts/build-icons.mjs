// Draws the app icon and launch mark from the dome's own geometry, then renders every size. Run after changing either.
import { chromium } from 'playwright'
import { readFileSync, writeFileSync } from 'node:fs'
const channel = process.env.CHANNEL
/** A small dome: interlocking tiles in log-polar space, growing outward. */
const dome = (cx, cy, R, n = 24, rings = 6, r0 = 0.2) => { const w = Math.PI / n, h = w * 2.1, g = ['#F7DB91', '#C98F33'], e = ['#2DB886', '#0C6B4B'], d = ['#1C7A5A', '#0B4A36']; let out = ''
  for (let ring = 0; ring < rings; ring++) for (let i = 0; i < n; i++) { const a = (i * 2 + (ring % 2)) * w, r = r0 * Math.exp(ring * h * 0.5 * 1.02) * R, u = w * r * 0.86, v = (h * r * 0.86) / 2, x = cx + Math.sin(a) * r, y = cy - Math.cos(a) * r, k = (i * 5 + ring * 7) % 11, c = k < 5 ? g : k < 9 ? e : d
    out += `<g transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${((a * 180) / Math.PI).toFixed(2)})"><path d="M0 ${-v}C${u * 0.22} ${-v} ${u} ${-v * 0.22} ${u} 0S${u * 0.22} ${v} 0 ${v} ${-u} ${v * 0.22} ${-u} 0 ${-u * 0.22} ${-v} 0 ${-v}Z" fill="${c[1]}"/><path d="M0 ${-v}C${u * 0.22} ${-v} ${u} ${-v * 0.22} ${u} 0L0 ${v * 0.1} ${-u} 0C${-u} ${-v * 0.22} ${-u * 0.22} ${-v} 0 ${-v}Z" fill="${c[0]}"/></g>`.replace(/(\d+\.\d{2})\d+/g, '$1') }
  return out }
const lamp = '<radialGradient id="l"><stop stop-color="#FFF3CF"/><stop offset=".5" stop-color="#F3CE7C" stop-opacity=".7"/><stop offset="1" stop-color="#F3CE7C" stop-opacity="0"/></radialGradient>'
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>${lamp}<radialGradient id="b" cx=".5" cy=".42" r=".8"><stop stop-color="#0E5A42"/><stop offset="1" stop-color="#04211A"/></radialGradient></defs><rect width="512" height="512" fill="url(#b)"/>${dome(256, 256, 256, 14, 6, 0.235)}<circle cx="256" cy="256" r="58" fill="url(#l)"/></svg>`
const mark = `<svg viewBox="0 0 200 200" aria-hidden="true"><defs>${lamp}</defs>${dome(100, 100, 100, 14, 5, 0.27)}<circle cx="100" cy="100" r="25" fill="url(#l)"/></svg>`
writeFileSync('public/icons/icon.svg', icon)
writeFileSync('index.html', readFileSync('index.html', 'utf8').replace(/(<div id="boot"[^>]*>)<svg.*?<\/svg>/s, (_, a) => a + mark))
const b = await chromium.launch(channel ? { channel } : {}), p = await b.newPage()
const shot = async (w, h, html, path) => { await p.setViewportSize({ width: w, height: h }); await p.setContent(`<style>*{margin:0}body{width:${w}px;height:${h}px;overflow:hidden}svg{display:block}</style>${html}`); await p.screenshot({ path }) }
const at = s => icon.replace('<svg ', `<svg width="${s}" height="${s}" `)
await shot(180, 180, at(180), 'public/icons/apple-touch-icon.png'); await shot(192, 192, at(192), 'public/icons/icon-192.png'); await shot(512, 512, at(512), 'public/icons/icon-512.png')
await shot(512, 512, `<div style="background:#062A20;padding:51px;width:410px;height:410px">${at(410)}</div>`, 'public/icons/maskable-512.png')
const sizes = [[320, 568, 2], [375, 667, 2], [414, 896, 2], [375, 812, 3], [390, 844, 3], [393, 852, 3], [402, 874, 3], [414, 736, 3], [414, 896, 3], [420, 912, 3], [428, 926, 3], [430, 932, 3], [440, 956, 3], [744, 1133, 2], [820, 1180, 2], [834, 1194, 2], [1024, 1366, 2]]
const tags = []
for (const [w, h, r] of sizes) { const name = `${w * r}x${h * r}.png`; await shot(w * r, h * r, `<div style="background:#05221A;width:100%;height:100%;display:grid;place-items:center">${mark.replace('<svg ', `<svg width="${112 * r}" height="${112 * r}" `)}</div>`, `public/splash/${name}`); tags.push(`<link rel="apple-touch-startup-image" media="(device-width:${w}px) and (device-height:${h}px) and (-webkit-device-pixel-ratio:${r}) and (orientation:portrait)" href="./splash/${name}" />`) }
writeFileSync('scripts/splash.html', tags.join('\n    ')); await b.close()
