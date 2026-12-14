// Canvas captions inside the TikTok safe zone (clear of the bottom ~20% and right edge).
export const FONT = '"AdFont", "Noto Sans Myanmar", "Padauk", sans-serif';

let loading;
export function loadFonts() {
  loading ||= (async () => {
    const faces = [
      new FontFace('AdFont', `url(${new URL('../fonts/nsm-my-800.woff2', import.meta.url)})`, { weight: '800', unicodeRange: 'U+1000-109F, U+200C-200D, U+25CC, U+A9E0-A9FE, U+AA60-AA7F' }),
      new FontFace('AdFont', `url(${new URL('../fonts/nsm-latin-800.woff2', import.meta.url)})`, { weight: '800', unicodeRange: 'U+0000-00FF, U+2000-206F, U+20AC, U+2122' }),
    ];
    for (const face of faces) document.fonts.add(await face.load());
  })();
  return loading;
}

const isBurmese = (s) => /[က-႟]/.test(s);

// Wrap words into lines; layout is cached on the caption so it is measured once.
function layout(ctx, cap, w) {
  if (cap._layout?.w === w && cap._layout.text === cap.text) return cap._layout;
  const max = w * 0.74;
  let size = Math.round(w * (isBurmese(cap.text) ? 0.064 : 0.076));
  const words = cap.words.length ? cap.words.map((x) => x.w) : [cap.text];
  let lines;
  for (;;) {
    ctx.font = `800 ${size}px ${FONT}`;
    const space = ctx.measureText(' ').width;
    lines = [];
    let line = null;
    words.forEach((word, index) => {
      const width = ctx.measureText(word).width;
      // Burmese words join without a space unless the original text had one.
      const gap = !isBurmese(word) ? space : cap.text.includes(`${words[index - 1]} ${word}`) ? space : 0;
      if (!line || line.width + gap + width > max) {
        line = { items: [], width: 0 };
        lines.push(line);
      }
      const x = line.items.length ? line.width + gap : 0;
      line.items.push({ word, index, x, width });
      line.width = x + width;
    });
    if ((lines.length <= 3 && lines.every((l) => l.width <= max)) || size < w * 0.035) break;
    size -= 3;
  }
  cap._layout = { w, text: cap.text, lines, size, lineHeight: size * (isBurmese(cap.text) ? 1.75 : 1.3) };
  return cap._layout;
}

function outlined(ctx, text, x, y, size, color, stroke = '#000') {
  ctx.lineWidth = size * 0.18;
  ctx.strokeStyle = stroke;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

const pop = (t) => (t >= 0.22 ? 1 : 1 + 2.2 * Math.pow(t / 0.22 - 1, 3) + 1.2 * Math.pow(t / 0.22 - 1, 2)); // overshoot

// active: index of the word being spoken; age: seconds since the caption appeared
export function drawCaption(ctx, cap, w, h, active, age) {
  ctx.save();
  const { lines, size, lineHeight } = layout(ctx, cap, w);
  ctx.font = `800 ${size}px ${FONT}`;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const cx = w * 0.46;
  const bottom = h * 0.74;
  const height = lines.length * lineHeight;
  ctx.translate(cx, bottom - height / 2);
  if (cap.style === 'pop') { const s = 0.5 + 0.5 * pop(age); ctx.scale(s, s); }

  let gradient;
  if (cap.style === 'gradient') {
    gradient = ctx.createLinearGradient(-w * 0.35, 0, w * 0.35, 0);
    gradient.addColorStop(0, '#ffe259');
    gradient.addColorStop(0.5, '#ff5f9e');
    gradient.addColorStop(1, '#57d9ff');
  }
  lines.forEach((line, row) => {
    const y = -height / 2 + row * lineHeight + lineHeight / 2;
    const left = -line.width / 2;
    if (cap.style === 'boxed') {
      ctx.fillStyle = 'rgba(0,0,0,0.72)';
      ctx.fillRect(left - size * 0.3, y - lineHeight / 2, line.width + size * 0.6, lineHeight);
    }
    for (const it of line.items) {
      const x = left + it.x;
      const on = it.index === active;
      if (cap.style === 'boxed') {
        if (on) { ctx.fillStyle = '#fe2c55'; ctx.fillRect(x - size * 0.1, y - lineHeight * 0.45, it.width + size * 0.2, lineHeight * 0.9); }
        ctx.fillStyle = '#fff';
        ctx.fillText(it.word, x, y);
      } else if (cap.style === 'karaoke') {
        outlined(ctx, it.word, x, y, size, on ? '#25f4ee' : it.index < active ? '#ffe600' : '#fff');
      } else {
        const color = cap.style === 'bold_yellow' ? '#ffe600' : gradient || '#fff';
        outlined(ctx, it.word, x, y, size, color);
      }
    }
  });
  ctx.restore();
}
