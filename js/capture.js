// Shutter sound + "contact print" framing for captured frames.

let ctx = null;
export function shutterSound(seconds = 1 / 125) {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    const now = ctx.currentTime;
    const click = (t, gain, freq) => {
      const len = 0.035;
      const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * len), ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 6);
      const src = ctx.createBufferSource(); src.buffer = buf;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.9;
      const g = ctx.createGain(); g.gain.value = gain;
      src.connect(f).connect(g).connect(ctx.destination);
      src.start(t);
    };
    const gap = Math.min(0.45, Math.max(0.04, seconds));
    click(now, 0.9, 2600);         // first curtain
    click(now + gap, 0.7, 1900);   // second curtain
    click(now + gap + 0.06, 0.25, 900); // mirror return
  } catch (e) { /* audio blocked */ }
}

// Frame the capture like a strip of 35mm negative (or a 120 frame) with edge printing.
export function makePrint(sourceCanvas, info) {
  const W = sourceCanvas.width, H = sourceCanvas.height;
  const scale = Math.max(1, 1800 / Math.max(W, H));
  const pw = Math.round(W * scale), ph = Math.round(H * scale);
  const is35 = info.format === '35mm';
  const bx = Math.round(pw * 0.035), by = Math.round(ph * (is35 ? 0.13 : 0.07));
  const c = document.createElement('canvas');
  c.width = pw + bx * 2; c.height = ph + by * 2;
  const g = c.getContext('2d');
  g.fillStyle = '#0d0b09'; g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = 'high';
  g.drawImage(sourceCanvas, bx, by, pw, ph);

  if (is35) {
    // sprocket holes
    g.fillStyle = '#e9e2d4';
    const hw = by * 0.22, hh = by * 0.32, step = hw * 2.6;
    for (let x = step * 0.5; x < c.width; x += step) {
      for (const y of [by * 0.18, c.height - by * 0.18 - hh]) {
        g.beginPath(); g.roundRect(x, y, hw, hh, hw * 0.2); g.fill();
      }
    }
  }
  // edge printing
  const fs = Math.max(11, Math.round(by * (is35 ? 0.17 : 0.28)));
  g.font = `600 ${fs}px ui-monospace, Menlo, Consolas, monospace`;
  g.fillStyle = '#f0a040';
  g.textBaseline = 'middle';
  const yTop = is35 ? by * 0.72 : by * 0.5, yBot = c.height - (is35 ? by * 0.72 : by * 0.5);
  g.textAlign = 'left';
  g.fillText(`DRMC FILM & PHOTOGRAPHY CLUB   ${info.stock}`, bx, yTop);
  g.textAlign = 'right';
  g.fillText(`▸ ${info.frame}   ${info.frame}A`, c.width - bx, yTop);
  g.textAlign = 'left';
  g.fillText(`ƒ${info.N}  ·  ${info.shutter}  ·  ISO ${info.iso}  ·  ${info.focal}mm  ·  ${info.focus}`, bx, yBot);
  g.textAlign = 'right';
  g.fillText(info.date, c.width - bx, yBot);
  return c;
}
