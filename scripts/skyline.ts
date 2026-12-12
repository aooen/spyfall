/** Reproducible skyline, rendered once when building the client. */
export function skyline() {
  let seed = 712
  const rand = (limit: number) => {
    seed = (seed * 16807) % 2147483647
    return Math.floor((limit * seed) / 2147483647)
  }
  let svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 520" preserveAspectRatio="none">'
  svg +=
    '<defs><linearGradient id="ray" x2="0" y2="1"><stop stop-color="#849acf" stop-opacity="0"/><stop offset="1" stop-color="#8399d9" stop-opacity=".24"/></linearGradient></defs>'
  svg +=
    '<path fill="url(#ray)" d="M148 301 353 0H525ZM1337 350 1060 0H890ZM1450 310 1400 0H1300ZM328 345 112 0H0Z"/>'
  const rect = (x: number, y: number, w: number, h: number, fill: string, opacity = 1) =>
    '<rect x="' +
    x +
    '" y="' +
    y +
    '" width="' +
    w +
    '" height="' +
    h +
    '" fill="' +
    fill +
    '" opacity="' +
    opacity +
    '"/>'
  for (const [i, paint] of ['#253459', '#192444', '#101932', '#090f22'].entries()) {
    for (let x = -8; x < 1600;) {
      const w = 31 + rand(46) + 6 * i
      const fall = Math.pow(Math.abs(800 - x) / 800, 1.65)
      const h = Math.round((165 + 167 * fall + rand(124) - i * 65) * (i === 0 ? 1 : 0.98))
      const y = 520 - h
      const cx = x + Math.round(w / 2)
      if (rand(4) === 0) {
        const height = 18 + rand(42)
        svg += rect(cx, y - height, 2, height, paint) + rect(cx - 1, y - height - 1, 4, 3, '#ffe196', 0.72)
        svg += rect(cx - 4, y - 16, 10, 16, paint)
      }
      if (rand(2)) svg += rect(x + 8, y - 9, w - 15, 10, paint)
      if (rand(4) === 0) svg += rect(x + 15, y - 19, w - 28, 20, paint)
      svg += rect(x, y, w, h, paint)
      const line = rand(6) === 0
      const step = line ? w : 10 + rand(6)
      for (let b = y + 11; b < Math.min(y + 145, 520); b += 13 + rand(6)) {
        for (let a = x + 7; a < x + w - 10; a += step) {
          if (rand(3)) continue
          const lit = rand(5) === 0
          svg += rect(
            a,
            b,
            line ? w - 14 : 4 + rand(3),
            line ? 3 : 5 + rand(4),
            lit ? '#ffca68' : '#849ed2',
            lit ? 0.57 : 0.18,
          )
        }
      }
      x += w + rand(5)
    }
  }
  return svg + '</svg>'
}
