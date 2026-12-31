import { texture } from '../props/artwork'

export function brunoJerseyPoster() {
  return texture(768, 960, (ctx, w, h) => {
    // Deep matte shadowbox interior so the framed kit pops against warm cream mat
    const bg = ctx.createLinearGradient(0, 0, 0, h)
    bg.addColorStop(0, '#2a221d')
    bg.addColorStop(1, '#1c1613')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, w, h)

    // Subtle soft museum mat inner pinstripe
    ctx.strokeStyle = 'rgba(216, 195, 165, 0.22)'
    ctx.lineWidth = 4
    ctx.strokeRect(26, 26, w - 52, h - 52)

    // Soft ambient shadow cast by jersey onto shadowbox backing
    ctx.fillStyle = 'rgba(10, 8, 6, 0.48)'
    ctx.beginPath()
    ctx.moveTo(222, 134)
    ctx.lineTo(562, 134)
    ctx.lineTo(682, 274)
    ctx.lineTo(612, 396)
    ctx.lineTo(548, 360)
    ctx.lineTo(552, 796)
    ctx.lineTo(232, 796)
    ctx.lineTo(236, 360)
    ctx.lineTo(172, 396)
    ctx.lineTo(102, 274)
    ctx.closePath()
    ctx.fill()

    // Jersey body silhouette (Manchester United crimson tuned gently to warm lighting)
    const kitGrad = ctx.createLinearGradient(180, 120, 588, 790)
    kitGrad.addColorStop(0, '#962826')
    kitGrad.addColorStop(0.5, '#862221')
    kitGrad.addColorStop(1, '#6f1a19')

    ctx.fillStyle = kitGrad
    ctx.beginPath()
    ctx.moveTo(298, 126)
    ctx.quadraticCurveTo(384, 158, 470, 126) // neck dip
    ctx.lineTo(544, 140)
    ctx.lineTo(664, 264) // right sleeve top
    ctx.lineTo(596, 386) // right cuff
    ctx.lineTo(532, 344) // right underarm
    ctx.lineTo(536, 778) // right hem
    ctx.quadraticCurveTo(384, 794, 232, 778) // bottom hem
    ctx.lineTo(236, 344) // left underarm
    ctx.lineTo(172, 386) // left cuff
    ctx.lineTo(104, 264) // left sleeve top
    ctx.lineTo(224, 140)
    ctx.closePath()
    ctx.fill()

    // Subtle fabric fold shading lines
    ctx.strokeStyle = 'rgba(24, 14, 12, 0.24)'
    ctx.lineWidth = 4
    for (const fx of [266, 312, 456, 502]) {
      ctx.beginPath()
      ctx.moveTo(fx, 190)
      ctx.quadraticCurveTo(fx + (fx < 384 ? 10 : -10), 470, fx, 765)
      ctx.stroke()
    }

    // Matte black & sand-gold sleeve cuffs + collar rib
    ctx.strokeStyle = '#1b1613'
    ctx.lineWidth = 18
    ctx.beginPath()
    ctx.moveTo(664, 264)
    ctx.lineTo(596, 386)
    ctx.moveTo(104, 264)
    ctx.lineTo(172, 386)
    ctx.stroke()

    ctx.strokeStyle = '#d8c3a5'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(651, 258)
    ctx.lineTo(585, 378)
    ctx.moveTo(117, 258)
    ctx.lineTo(183, 378)
    ctx.stroke()

    // Collar rib & subtle devil badge motif at back collar
    ctx.strokeStyle = '#1b1613'
    ctx.lineWidth = 20
    ctx.beginPath()
    ctx.moveTo(290, 127)
    ctx.quadraticCurveTo(384, 174, 478, 127)
    ctx.stroke()
    ctx.strokeStyle = '#d8c3a5'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(292, 134)
    ctx.quadraticCurveTo(384, 180, 476, 134)
    ctx.stroke()

    // Subtle matte fabric dot grain
    ctx.fillStyle = 'rgba(245, 240, 230, 0.045)'
    for (let gy = 180; gy < 750; gy += 16) {
      for (let gx = 250; gx < 520; gx += 16) {
        ctx.fillRect(gx, gy, 2, 2)
      }
    }

    // Player surname across upper back: B. FERNANDES
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    ctx.font = '800 50px "Helvetica Neue", Arial, sans-serif'
    ctx.lineWidth = 7
    ctx.strokeStyle = 'rgba(24, 16, 14, 0.52)'
    ctx.strokeText('B. FERNANDES', w / 2, 266)
    ctx.fillStyle = '#f5f0e6'
    ctx.fillText('B. FERNANDES', w / 2, 266)

    // Iconic #8 jersey number
    ctx.font = '800 328px "Helvetica Neue", Arial, sans-serif'
    ctx.lineWidth = 12
    ctx.strokeStyle = 'rgba(24, 16, 14, 0.56)'
    ctx.strokeText('8', w / 2, 514)
    ctx.fillStyle = '#f5f0e6'
    ctx.fillText('8', w / 2, 514)

    // Tiny subtle crest badge inside bottom of number 8
    ctx.fillStyle = '#a68a64'
    ctx.beginPath()
    ctx.arc(w / 2, 650, 14, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#211c18'
    ctx.font = '700 11px ui-monospace, Menlo, monospace'
    ctx.fillText('MU', w / 2, 651)

    // Collector nameplate plaque at bottom of shadowbox
    ctx.fillStyle = '#d8c3a5'
    ctx.fillRect(194, 838, 380, 52)
    ctx.strokeStyle = '#6e5443'
    ctx.lineWidth = 3
    ctx.strokeRect(194, 838, 380, 52)
    ctx.fillStyle = '#211c18'
    ctx.font = '700 19px ui-monospace, Menlo, monospace'
    ctx.fillText('MANCHESTER UNITED · BRUNO #8', w / 2, 865)
  })
}

