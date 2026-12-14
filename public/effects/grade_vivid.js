export default {
  id: 'grade_vivid', label: 'Vivid grade',
  grade(ctx, i) { // soft-light with itself boosts contrast and saturation
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.globalAlpha = 0.4 + 0.4 * i.strength;
    ctx.drawImage(i.canvas, 0, 0, i.w, i.h);
    ctx.restore();
  },
};
