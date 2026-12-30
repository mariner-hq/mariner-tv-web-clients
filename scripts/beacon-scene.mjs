// Draw a dawn crossing in a 1280 × 720 coordinate system. No external assets.
{
  const canvas = globalThis.document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  const { sin, cos, PI } = Math
  function gradient(y, end, colors) {
    const fill = ctx.createLinearGradient(0, y, 0, end)
    colors.forEach((color, i) => fill.addColorStop(i / (colors.length - 1), color))
    return fill
  }
  function rect(color, x, y, w, h) {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  function polygon(color, points) {
    ctx.beginPath()
    for (const [x, y] of points) ctx.lineTo(x, y)
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
  }
  function glow(x, y, radius, color) {
    const light = ctx.createRadialGradient(x, y, 0, x, y, radius)
    light.addColorStop(0, color)
    light.addColorStop(1, 'rgba(255,157,92,0)')
    rect(light, x - radius, y - radius, radius * 2, radius * 2)
  }
  function sky(t) {
    rect(gradient(0, 414, ['#102441', '#466589', '#c07f89', '#ffc68e']), 0, 0, 1280, 414)
    const y = 410 - t * .88
    glow(710, y, 265, '#ffb561')
    ctx.fillStyle = '#fff2bf'
    ctx.beginPath()
    ctx.arc(710, y, 52, 0, 2 * PI)
    ctx.fill()
    for (let i = 0; i < 3; i++) {
      const ridge = [[0, 420]]
      for (let x = 0; x <= 1280; x += 16) {
        const height = Math.abs(x - 710) * (.28 - i * .06)
        const slope = .8 + .17 * cos(x * .032 + i) + .04 * sin(x * .18)
        ridge.push([x, 405 + 14 * i - height * slope])
      }
      polygon(['#98687b', '#574f70', '#303c5a'][i], [...ridge, [1280, 420]])
    }
  }
  function sea(t) {
    rect(gradient(414, 720, ['#a67882', '#365474', '#102740']), 0, 414, 1280, 306)
    for (let i = 1; i < 900; i++) {
      const depth = (i * 73 % 899) / 899
      const x = (i * 103 % 1280) + 10 * sin(t + i)
      const y = 416 + depth * 308 + 3 * sin(i + t * .7)
      rect('rgba(245,207,181,.13)', x, y, 3 + depth * 42, .6 + depth)
    }
    for (let i = 0; i < 85; i++) {
      const w = 24 + 19 * sin(t * .9 + i * 31) + i * .35
      const x = 710 + sin(i * 73 + t * .5) * (26 + i * .65)
      rect(`rgba(255,198,130,${.8 - i * .009})`, x - w, 414 + i ** 1.24, w * 2, 1 + sin(i + t))
    }
  }
  function tower(t) {
    const dark = '#11253c'
    polygon(dark, [[0, 330], [96, 357], [146, 375], [275, 384], [333, 428], [377, 444], [0, 456]])
    polygon('#dbb6a1', [[188, 377], [203, 224], [235, 224], [250, 384]])
    polygon('#544459', [[188, 377], [203, 224], [223, 224], [218, 384]])
    rect(dark, 191, 216, 56, 10)
    rect(dark, 200, 187, 38, 29)
    rect('#ffce88', 205, 192, 28, 19)
    polygon(dark, [[192, 187], [219, 167], [246, 187]])
    rect(dark, 218, 155, 2, 20)
    for (let i = 0; i < 3; i++) rect(dark, 225, 251 + i * 38, 5, 12)
    glow(219, 201, 60 + 28 * cos(t * 1.1), '#fff3bd')
  }
  function sailing(t) {
    ctx.save()
    ctx.translate(1160 - t * 5.3, 558 + 4 * sin(t * .8))
    ctx.rotate(.035 * sin(t * .65))
    polygon('#102135', [[-87, -5], [76, -5], [61, 14], [-65, 14]])
    rect('#162138', -2, -162, 4, 161)
    polygon('#f9d1a2', [[-6, -149], [-6, -16], [-76, -16]])
    polygon('#c16857', [[5, -134], [8, -15], [65, -15]])
    rect('#95a1ae', -76, 15, 188, 1)
    ctx.restore()
  }
  globalThis.renderScene = (t, poster = false) => {
    canvas.width = poster ? 600 : 1280
    canvas.height = poster ? 900 : 720
    if (poster) ctx.scale(1.25, 1.25)
    sky(t)
    sea(t)
    tower(t)
    if (poster) ctx.translate(0, -50)
    sailing(t)
    if (poster) {
      ctx.translate(0, 50)
      ctx.fillStyle = '#fff3da'
      ctx.font = 'bold 52px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('BEACON', 240, 604)
      ctx.fillText('PASSAGE', 240, 664)
    }
    return canvas.toDataURL('image/jpeg', .94).split(',')[1]
  }
}
