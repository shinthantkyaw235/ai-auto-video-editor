export default function fade(ctx, a, b, p, w, h) {
  ctx.drawImage(a, 0, 0);
  ctx.globalAlpha = p;
  ctx.drawImage(b, 0, 0);
  ctx.globalAlpha = 1;
}
