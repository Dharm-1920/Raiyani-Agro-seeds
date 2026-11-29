// PostCSS plugin: builds the dark theme automatically from the light styles.
// For every rule that sets a colour, it adds a copy under :root[data-theme="dark"] with the colour's
// lightness flipped (light surfaces become dark, dark text becomes light, hues are kept).
// Shadows stay dark. New CSS gets a dark version on the next build with no extra work.
const PROPS = /^(color|background|background-color|background-image|border|border-(top|right|bottom|left)(-color)?|border-color|outline|outline-color|fill|stroke|box-shadow|text-shadow|caret-color|text-decoration|text-decoration-color|accent-color|column-rule|--[\w-]+)$/;
const SHADOW = /^(box-shadow|text-shadow)$/;
const COLOR = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|\b(white|black)\b/g;
const HAS_COLOR = new RegExp(COLOR.source);
const DARK = ':root[data-theme="dark"]';

function parse(token) {
  if (token === 'white') return [255, 255, 255, 1];
  if (token === 'black') return [0, 0, 0, 1];
  if (token[0] === '#') {
    let hex = token.slice(1);
    if (hex.length <= 4) hex = [...hex].map(c => c + c).join('');
    if (![6, 8].includes(hex.length)) return null;
    const n = i => parseInt(hex.slice(i, i + 2), 16);
    return [n(0), n(2), n(4), hex.length === 8 ? n(6) / 255 : 1];
  }
  const parts = token.replace(/rgba?\(|\)/g, '').split(/[\s,/]+/).filter(Boolean);
  if (parts.length < 3 || parts.slice(0, 3).some(p => !/^\d+(\.\d+)?$/.test(p))) return null;
  const alpha = parts[3] === undefined ? 1 : parts[3].endsWith('%') ? parseFloat(parts[3]) / 100 : parseFloat(parts[3]);
  return [+parts[0], +parts[1], +parts[2], alpha];
}
function toHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}
function toRgb(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [r, g, b].map(v => Math.round((v + m) * 255));
}
const out = (r, g, b, a) => a >= 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${+a.toFixed(3)})`;
function darken(token, shadow) {
  const c = parse(token);
  if (!c) return token;
  const [r, g, b, a] = c;
  if (shadow) return out(0, 0, 0, Math.min(1, a * 1.6));
  let [h, s, l] = toHsl(r, g, b);
  if (a < 0.95 && l < 0.35) return token;            // see-through dark shading (photo overlays) stays dark
  if (s < 0.06) { h = 110; s = 0.08; }              // greys and white get the shop's soft green tint
  l = 0.1 + (1 - l) * 0.8;                           // flip lightness into a comfortable 10%–90% range
  if (l < 0.3) s = Math.min(s, 0.3);                 // dark surfaces stay calm, not neon
  return out(...toRgb(h, s, l), a);
}
function darkSelector(selector) {
  return selector.split(',').map(part => {
    const s = part.trim();
    // Each form adds the same weight (one pseudo-class + one attribute) so rules keep their relative priority.
    if (/^:root\b/.test(s)) return s.replace(/^:root/, ':root' + DARK);
    if (/^html\b/.test(s)) return s.replace(/^html/, 'html' + DARK);
    return `${DARK} ${s}`;
  }).join(',');
}

export default function darkTheme() {
  return {
    postcssPlugin: 'ras-dark-theme',
    Once(root) {
      root.walkRules(rule => {
        if (rule.parent?.type === 'atrule' && /keyframes$/i.test(rule.parent.name)) return;
        if (rule.selector.includes('data-theme')) return;
        const decls = rule.nodes.filter(node => node.type === 'decl' && PROPS.test(node.prop));
        // Every rule touching a colour-related property gets a dark copy (even "background:none" or "border:0"),
        // so the dark copies override each other in exactly the same order as the light rules do.
        if (!decls.length) return;
        const copy = rule.clone({ selector: darkSelector(rule.selector), nodes: [] });
        for (const decl of decls) {
          const shadow = SHADOW.test(decl.prop) || /shadow/.test(decl.prop) || /drop-shadow/.test(decl.value);
          copy.append(decl.clone({ value: decl.value.replace(COLOR, token => darken(token, shadow)) }));
        }
        rule.after(copy);
      });
    },
  };
}
darkTheme.postcss = true;
