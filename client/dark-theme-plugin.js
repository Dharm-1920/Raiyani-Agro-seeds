// PostCSS plugin: builds the dark theme automatically from the light styles.
// Every rule that touches a colour gets a copy under :root[data-theme="dark"]. Colours are mapped by role:
//   backgrounds -> a calm charcoal-green surface scale     text   -> soft off-white / grey
//   borders     -> subtle dark lines                         shadows stay dark
//   brand colours (deep green buttons, gold accents) keep their colour, and so does the text on them.
// New CSS gets a dark version on the next build with no extra work.
const PROPS = /^(color|background|background-color|background-image|border|border-(top|right|bottom|left)(-color)?|border-color|outline|outline-color|fill|stroke|box-shadow|text-shadow|caret-color|text-decoration|text-decoration-color|accent-color|column-rule|--[\w-]+)$/;
const COLOR = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|\b(white|black)\b/g;
const HAS_COLOR = new RegExp(COLOR.source);
const DARK = ':root[data-theme="dark"]';
const SURFACE_HUE = 145, SURFACE_SAT = 0.09;
const ALREADY_DARK = /\.(auth-|customer-auth|admin-login|cover-|welcome-cover)/;
// Within those pages only the photo areas are dark. These cream panels need a dark version like any other page:
// the admin sign-in form, and the welcome page's app banner, "heart of RAS" section and footer.
const DARK_PHOTO_AREA = /\.(cover-(scene|header|copy|actions|bottom|enter|eyebrow|family-note|landscape)|admin-login-perks|auth-|customer-auth|welcome-cover)\b|\.admin-login\s*>?\s*aside/;
const LIGHT_PANEL = /\.(admin-login-form|cover-(page|app-banner|discover|discover-heading|footer|main))\b/;
const skipDark = selector => selector.split(',').every(part => DARK_PHOTO_AREA.test(part) || (ALREADY_DARK.test(part) && !LIGHT_PANEL.test(part)));
// Brand green used as a fill in dark mode (buttons, selected chips): deep enough for white text, bright enough to see.
// Harvest-gold fills (var(--gold)) keep their gold and their dark text.
const BRAND_VAR = /var\(--(gd|gold|g)\)/g, HAS_BRAND_VAR = /var\(--(gd|gold|g)\)/, DARK_FILLS = { g: '#2f6b48', gd: '#285c3e', gold: '#e3a336' };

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
const out = (h, s, l, a) => { const [r, g, b] = toRgb(h, Math.max(0, Math.min(1, s)), Math.max(0, Math.min(1, l))); return a >= 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${+a.toFixed(3)})`; };
// A brand colour: clearly coloured and not near white/black (deep greens, gold, red warnings…).
const isBrand = (s, l) => s >= 0.3 && l >= 0.16 && l <= 0.62;

function mapColor(token, role) {
  const c = parse(token);
  if (!c) return token;
  const [r, g, b, a] = c;
  const [h, s, l] = toHsl(r, g, b);
  if (role === 'shadow') return out(0, 0, 0, Math.min(0.6, a * 1.8));
  if (role === 'keep') return token;
  if (a < 0.95 && l < 0.35) return token;               // see-through dark shading (photo overlays) stays as it is
  if (role === 'background') {
    if (isBrand(s, l)) return out(h, Math.min(s, 0.55), Math.max(0.2, Math.min(l, 0.34)), a); // brand fills stay brand
    if (a < 0.5 && l > 0.85) return out(SURFACE_HUE, SURFACE_SAT, 0.85, a * 0.55);           // faint white glass tints stay faint light tints
    // Light surfaces -> dark surfaces: white -> #121814, cream panels a little lighter, so cards still stand out.
    const level = l > 0.6 ? 0.075 + (1 - l) * 0.55 : 0.14 + (1 - l) * 0.25;
    return out(s > 0.35 && l > 0.6 ? h : SURFACE_HUE, s > 0.35 && l > 0.6 ? 0.22 : SURFACE_SAT, level, a);
  }
  if (role === 'border') {
    if (isBrand(s, l)) return out(h, Math.min(s, 0.45), Math.max(0.35, l), a);
    return out(SURFACE_HUE, SURFACE_SAT, l > 0.5 ? 0.17 + (1 - l) * 0.5 : 0.3, a);
  }
  // Text, icons and other foreground colours.
  if (isBrand(s, l) && l > 0.4) return out(h, Math.min(s, 0.6), Math.max(l, 0.62), a);       // gold/green accents brighten a little
  const light = l < 0.6 ? 0.93 - l * 0.55 : 0.93 - (1 - l) * 0.25;
  return out(s > 0.3 ? h : SURFACE_HUE, s > 0.3 ? Math.min(s, 0.42) : 0.06, light, a);
}
function roleOf(prop, value) {
  if (/shadow/.test(prop) || /drop-shadow/.test(value)) return 'shadow';
  if (/^background/.test(prop)) return 'background';
  if (/^(border|outline|column-rule)/.test(prop)) return 'border';
  if (/^--/.test(prop)) return /(^--(bg|card|surface|paper|panel|line|border))|(-bg|-surface|-card|-soft|-line|-border)$/.test(prop) ? (/line|border/.test(prop) ? 'border' : 'background') : 'text';
  return 'text';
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
        // The sign-in pages and the welcome cover are already dark designs; they stay exactly as they are.
        if (skipDark(rule.selector)) return;
        const decls = rule.nodes.filter(node => node.type === 'decl' && PROPS.test(node.prop));
        // Every rule touching a colour-related property gets a dark copy (even "background:none" or "border:0"),
        // so the dark copies override each other in exactly the same order as the light rules do.
        if (!decls.length) return;
        // The brand green variables (--g, --gd) are light in dark mode because text uses them. When a rule paints a
        // BACKGROUND with them (most buttons), use a fixed dark-mode brand green instead, or the light button text
        // on a light-mint fill becomes invisible.
        const isBg = decl => /^background(-color)?$/.test(decl.prop);
        const brandVar = decl => isBg(decl) && HAS_BRAND_VAR.test(decl.value);
        // A rule that paints a solid brand background (e.g. a deep green button) keeps its own text colour.
        const brandFill = decls.some(brandVar) || decls.some(decl => isBg(decl) && (decl.value.match(COLOR) || []).some(token => {
          const c = parse(token); if (!c || c[3] < 0.95) return false; const [, s, l] = toHsl(c[0], c[1], c[2]); return isBrand(s, l);
        }));
        const copy = rule.clone({ selector: darkSelector(rule.selector), nodes: [] });
        for (const decl of decls) {
          let role = roleOf(decl.prop, decl.value);
          if (brandFill && role === 'text') role = 'keep';
          const value = brandVar(decl) ? decl.value.replace(BRAND_VAR, (_, name) => DARK_FILLS[name]) : decl.value;
          copy.append(decl.clone({ value: HAS_COLOR.test(value) && !brandVar(decl) ? value.replace(COLOR, token => mapColor(token, role)) : value }));
        }
        rule.after(copy);
      });
    },
  };
}
darkTheme.postcss = true;
