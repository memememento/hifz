/** The dome's tile as a small mark, one drawing per status. Shape differs as well as colour: full, ringed, part-filled or outlined. */
const T = 'M50 3C60 3 97 40 97 50S60 97 50 97 3 60 3 50 40 3 50 3Z'
const svg = (body: string) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none">${body}</svg>`)}")`
const grad = (a: string, b: string) => `<defs><linearGradient id="g" x1=".2" y1="0" x2=".7" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>`
const gloss = '<path d="M50 9C57 9 82 33 88 43 70 34 30 34 12 43 18 33 43 9 50 9Z" fill="#fff" opacity=".22"/>'
const full = (a: string, b: string, extra = '') => svg(`${grad(a, b)}<path d="${T}" fill="url(#g)"/>${gloss}${extra}`)
const part = (bg: string, a: string, b: string, from: number) => svg(`${grad(a, b)}<clipPath id="c"><path d="${T}"/></clipPath><path d="${T}" fill="${bg}"/><g clip-path="url(#c)"><path d="M0 ${from + 9}L50 ${from - 9} 100 ${from + 9}V100H0Z" fill="url(#g)"/></g>`)
const line = (c: string, w: number, extra = '') => svg(`<path d="${T}" fill="none" stroke="${c}" stroke-width="${w}"${extra}/>`)
const set = (dark: boolean) => ({
  secure: full('#25A578', '#0B6446'), self: full(dark ? '#2C7A5C' : '#5FA88A', dark ? '#1C5842' : '#35805F', `<path d="M50 34C54 34 66 46 66 50S54 66 50 66 34 54 34 50 46 34 50 34Z" fill="${dark ? '#0D2219' : '#F6EEDC'}"/>`),
  gold: full('#F4D27F', '#A87420', '<path d="M50 36C53 36 64 47 64 50S53 64 50 64 36 53 36 50 47 36 50 36Z" fill="#4A2F08"/>'),
  learning: part(dark ? '#523A14' : '#F3D9A6', '#F2A33A', '#C86F0C', 44), forgotten: part(dark ? '#55211A' : '#EBB8A8', '#DB4A2F', '#A32514', 66),
  none: svg(`<path d="${T}" fill="${dark ? '#6F6D5C' : '#A89E84'}"/>`), new: line(dark ? '#5F7A6B' : '#9A8C68', 7), sel: line(dark ? '#F3E7CD' : '#11271C', 9), mask: svg(`<path d="${T}"/>`),
})
const css = (sel: string, t: Record<string, string>) => `${sel}{${Object.entries(t).map(([k, v]) => `--t-${k}:${v}`).join(';')}}`
const el = document.createElement('style'); el.textContent = css(':root,.vellum', set(false)) + css('[data-theme=dark],.night,[data-theme=dark] .vellum', set(true)); document.head.append(el)
