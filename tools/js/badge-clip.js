async () => {
  const figs = [...document.querySelectorAll('figure.fig')];
  const out = [];
  for (const fig of figs) {
    fig.scrollIntoView({block:'center'});
    await new Promise(r => setTimeout(r, 300));
    const shot = fig.querySelector('.shot');
    const sr = shot.getBoundingClientRect();
    const bad = [];
    for (const b of fig.querySelectorAll('.bx')) {
      const r = b.getBoundingClientRect();
      const i = b.querySelector('i');
      const ir = i ? i.getBoundingClientRect() : null;
      const clip = [];
      if (r.top < sr.top - 0.6) clip.push('box-top');
      if (r.left < sr.left - 0.6) clip.push('box-left');
      if (r.right > sr.right + 0.6) clip.push('box-right');
      if (r.bottom > sr.bottom + 0.6) clip.push('box-bottom');
      if (ir) {
        if (ir.top < sr.top - 0.6) clip.push('badge-top');
        if (ir.left < sr.left - 0.6) clip.push('badge-left');
        if (ir.right > sr.right + 0.6) clip.push('badge-right');
        if (ir.bottom > sr.bottom + 0.6) clip.push('badge-bottom');
      }
      if (clip.length) bad.push({ n: i ? i.textContent.trim() : '?', clip, dt: Math.round(r.top - sr.top), dr: Math.round(r.right - sr.right) });
    }
    out.push({ id: fig.id, w: Math.round(sr.width), bad });
  }
  return out;
}
