import { seeded, texture } from '../artwork'

export function porschePoster(variant: 0 | 1) {
  return texture(768, 1024, (ctx, w, h) => {
    const next = seeded(variant === 0 ? 911 : 964)

    // Warm archival silver-cream gallery paper
    const paper = ctx.createLinearGradient(0, 0, 0, h)
    paper.addColorStop(0, '#f4ede0')
    paper.addColorStop(1, '#e6dac5')
    ctx.fillStyle = paper
    ctx.fillRect(0, 0, w, h)

    // Subtle photographic print mat frame
    const px = 64
    const py = 170
    const pw = w - 128
    const ph = 520

    const sky = ctx.createLinearGradient(0, py, 0, py + ph)
    if (variant === 0) {
      sky.addColorStop(0, '#cfc3b0')
      sky.addColorStop(0.62, '#dcd0bc')
      sky.addColorStop(0.63, '#b8a58c')
      sky.addColorStop(1, '#9d876c')
    } else {
      sky.addColorStop(0, '#ded3c1')
      sky.addColorStop(0.65, '#cbbba4')
      sky.addColorStop(0.66, '#a89378')
      sky.addColorStop(1, '#846e56')
    }
    ctx.fillStyle = sky
    ctx.fillRect(px, py, pw, ph)

    // Subtle film grain over photographic plate
    for (let i = 0; i < 650; i++) {
      const gx = px + next() * pw
      const gy = py + next() * ph
      ctx.fillStyle = next() > 0.5 ? 'rgba(245, 240, 230, 0.08)' : 'rgba(33, 28, 24, 0.06)'
      ctx.fillRect(gx, gy, 2, 2)
    }

    if (variant === 0) {
      // Soft architectural studio light strip
      ctx.fillStyle = 'rgba(245, 240, 230, 0.24)'
      ctx.fillRect(px + 30, py + 48, pw - 60, 14)

      // Ground contact shadow
      ctx.fillStyle = 'rgba(24, 20, 17, 0.36)'
      ctx.beginPath()
      ctx.ellipse(w * 0.50, py + 362, 255, 16, 0, 0, Math.PI * 2)
      ctx.fill()

      // Porsche 911 GT3-inspired side silhouette
      ctx.fillStyle = '#251e19'
      ctx.beginPath()
      ctx.moveTo(132, py + 340)
      ctx.lineTo(135, py + 294)
      ctx.quadraticCurveTo(154, py + 266, 244, py + 252)
      ctx.quadraticCurveTo(318, py + 190, 405, py + 186)
      ctx.quadraticCurveTo(492, py + 184, 586, py + 246)
      ctx.lineTo(626, py + 246)
      ctx.lineTo(638, py + 292)
      ctx.lineTo(628, py + 340)
      ctx.closePath()
      ctx.fill()

      // Subtle swan-neck rear wing
      ctx.fillStyle = '#251e19'
      ctx.fillRect(574, py + 204, 58, 9)
      ctx.fillRect(592, py + 213, 8, 34)
      ctx.fillRect(610, py + 213, 8, 34)

      // Highlights on body shoulder line
      ctx.strokeStyle = 'rgba(245, 240, 230, 0.22)'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(160, py + 294)
      ctx.quadraticCurveTo(380, py + 268, 608, py + 276)
      ctx.stroke()

      // Greenhouse glass
      ctx.fillStyle = '#cfc3b0'
      ctx.beginPath()
      ctx.moveTo(276, py + 250)
      ctx.quadraticCurveTo(332, py + 200, 405, py + 197)
      ctx.quadraticCurveTo(476, py + 196, 546, py + 244)
      ctx.closePath()
      ctx.fill()

      ctx.strokeStyle = '#251e19'
      ctx.lineWidth = 7
      ctx.beginPath()
      ctx.moveTo(410, py + 195)
      ctx.lineTo(404, py + 250)
      ctx.stroke()

      // Wheels
      for (const wx of [240, 534]) {
        ctx.fillStyle = '#181411'
        ctx.beginPath()
        ctx.arc(wx, py + 340, 45, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#c8b498'
        ctx.beginPath()
        ctx.arc(wx, py + 340, 27, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#251e19'
        ctx.beginPath()
        ctx.arc(wx, py + 340, 10, 0, Math.PI * 2)
        ctx.fill()
      }

      ctx.fillStyle = '#211c18'
      ctx.font = '700 54px "Helvetica Neue", Arial, sans-serif'
      ctx.fillText('911', px, 118)
      ctx.fillStyle = '#7c654d'
      ctx.font = '500 20px ui-monospace, Menlo, monospace'
      ctx.fillText('STUTTGART · NATURALLY ASPIRATED', px + 2, 148)
      ctx.fillText('PLATE 01 // SIDE PROFILE STUDY', px, 742)
    } else {
      // Vintage automotive rear/front architectural portrait
      ctx.strokeStyle = 'rgba(33, 28, 24, 0.16)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(w / 2, py + 40)
      ctx.lineTo(w / 2, py + ph - 40)
      ctx.moveTo(px + 30, py + 318)
      ctx.lineTo(px + pw - 30, py + 318)
      ctx.stroke()

      ctx.fillStyle = 'rgba(24, 20, 17, 0.30)'
      ctx.beginPath()
      ctx.ellipse(w / 2, py + 382, 210, 16, 0, 0, Math.PI * 2)
      ctx.fill()

      // Wide haunches stance
      ctx.fillStyle = '#3a2f27'
      ctx.beginPath()
      ctx.moveTo(176, py + 362)
      ctx.lineTo(186, py + 278)
      ctx.quadraticCurveTo(212, py + 220, 266, py + 214)
      ctx.quadraticCurveTo(304, py + 144, w / 2, py + 140)
      ctx.quadraticCurveTo(464, py + 144, 502, py + 214)
      ctx.quadraticCurveTo(556, py + 220, 582, py + 278)
      ctx.lineTo(592, py + 362)
      ctx.closePath()
      ctx.fill()

      // Glass
      ctx.fillStyle = '#ded3c1'
      ctx.beginPath()
      ctx.moveTo(282, py + 212)
      ctx.quadraticCurveTo(314, py + 156, w / 2, py + 152)
      ctx.quadraticCurveTo(454, py + 156, 486, py + 212)
      ctx.closePath()
      ctx.fill()

      // Classic twin headlamps
      for (const lx of [234, 534]) {
        ctx.fillStyle = '#f5f0e6'
        ctx.beginPath()
        ctx.arc(lx, py + 258, 29, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = '#211c18'
        ctx.lineWidth = 4
        ctx.stroke()
      }

      // Lower intake grille
      ctx.fillStyle = '#1b1612'
      ctx.fillRect(262, py + 320, 244, 24)

      // Tires
      ctx.fillStyle = '#181411'
      ctx.fillRect(184, py + 362, 54, 24)
      ctx.fillRect(530, py + 362, 54, 24)

      ctx.fillStyle = '#211c18'
      ctx.font = '700 44px "Helvetica Neue", Arial, sans-serif'
      ctx.fillText('PORSCHE 911', px, 112)
      ctx.fillStyle = '#87947d'
      ctx.font = '600 19px ui-monospace, Menlo, monospace'
      ctx.fillText('PLATE 02 // FRONT STANCE · GT3 RS', px, 742)
    }

    ctx.strokeStyle = 'rgba(89, 68, 56, 0.25)'
    ctx.lineWidth = 3
    ctx.strokeRect(28, 28, w - 56, h - 56)
  })
}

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

