(() => {
  const lum = (c) => {
    const m = c.match(/[\d.]+/g);
    if (!m) return null;
    const [r, g, b, a] = m.map(Number);
    if (a === 0) return null;
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const bgOf = (el) => {
    let n = el;
    while (n && n !== document.documentElement) {
      const s = getComputedStyle(n);
      const l = lum(s.backgroundColor);
      if (s.backgroundColor && !/rgba\(0, 0, 0, 0\)/.test(s.backgroundColor) && l !== null) return { l, c: s.backgroundColor };
      n = n.parentElement;
    }
    return { l: 1, c: 'white' };
  };
  const out = { small: [], lowContrast: [], notKeepAll: [], count: 0 };
  const seen = new Set();
  for (const el of document.querySelectorAll('p,li,dd,dt,h1,h2,h3,h4,button,a,label,td,th,figcaption,span')) {
    if (el.children.length) continue;
    const t = (el.textContent || '').trim();
    if (t.length < 8) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    const s = getComputedStyle(el);
    if (s.visibility === 'hidden' || s.display === 'none' || parseFloat(s.opacity) < 0.5) continue;
    const key = t.slice(0, 24) + '|' + s.fontSize + '|' + s.color;
    if (seen.has(key)) continue;
    seen.add(key);
    out.count++;
    const fs = parseFloat(s.fontSize);
    const touch = s.textTransform === 'uppercase' || /MEMBER CODE|PRACTICE BOOK|ADMIN/.test(t);
    if (fs < 12 && !touch) out.small.push({ fs, t: t.slice(0, 34) });
    const fl = lum(s.color), bl = bgOf(el).l;
    if (fl !== null && bl !== null) {
      const cr = (Math.max(fl, bl) + 0.05) / (Math.min(fl, bl) + 0.05);
      if (cr < 4.5) out.lowContrast.push({ cr: +cr.toFixed(2), fs, t: t.slice(0, 34), color: s.color, bg: bgOf(el).c });
    }
    const wb = s.wordBreak;
    if (fs >= 12 && wb === 'normal' && !/^[\x00-\x7F]+$/.test(t)) out.notKeepAll.push({ wb, t: t.slice(0, 30) });
  }
  out.docOverflowX = document.documentElement.scrollWidth - document.documentElement.clientWidth;
  out.bodyFont = getComputedStyle(document.body).fontSize;
  out.bodyLineHeight = getComputedStyle(document.body).lineHeight;
  return out;
})()
