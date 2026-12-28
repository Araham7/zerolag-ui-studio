/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Colours: reads and writes every colour code of HTML and CSS, and the ones
 * of displays. Used by the colour wheel, the Command API and the MCP server.
 *   parseColor('tomato') / ('#f80') / ('hsl(32 100% 50%)') -> { r, g, b, a }
 * r, g, b: 0..255 whole numbers, a: 0..1. Colours a screen (sRGB) can not
 * show are brought to the closest edge. */

/* the 148 names of CSS, each with its code */
const NAMES = 'alicebluef0f8ff antiquewhitefaebd7 aqua00ffff aquamarine7fffd4 azuref0ffff beigef5f5dc bisqueffe4c4 black000000 blanchedalmondffebcd blue0000ff blueviolet8a2be2 browna52a2a burlywooddeb887 cadetblue5f9ea0 chartreuse7fff00 chocolated2691e coralff7f50 cornflowerblue6495ed cornsilkfff8dc crimsondc143c cyan00ffff darkblue00008b darkcyan008b8b darkgoldenrodb8860b darkgraya9a9a9 darkgreen006400 darkgreya9a9a9 darkkhakibdb76b darkmagenta8b008b darkolivegreen556b2f darkorangeff8c00 darkorchid9932cc darkred8b0000 darksalmone9967a darkseagreen8fbc8f darkslateblue483d8b darkslategray2f4f4f darkslategrey2f4f4f darkturquoise00ced1 darkviolet9400d3 deeppinkff1493 deepskyblue00bfff dimgray696969 dimgrey696969 dodgerblue1e90ff firebrickb22222 floralwhitefffaf0 forestgreen228b22 fuchsiaff00ff gainsborodcdcdc ghostwhitef8f8ff goldffd700 goldenroddaa520 gray808080 green008000 greenyellowadff2f grey808080 honeydewf0fff0 hotpinkff69b4 indianredcd5c5c indigo4b0082 ivoryfffff0 khakif0e68c lavendere6e6fa lavenderblushfff0f5 lawngreen7cfc00 lemonchiffonfffacd lightblueadd8e6 lightcoralf08080 lightcyane0ffff lightgoldenrodyellowfafad2 lightgrayd3d3d3 lightgreen90ee90 lightgreyd3d3d3 lightpinkffb6c1 lightsalmonffa07a lightseagreen20b2aa lightskyblue87cefa lightslategray778899 lightslategrey778899 lightsteelblueb0c4de lightyellowffffe0 lime00ff00 limegreen32cd32 linenfaf0e6 magentaff00ff maroon800000 mediumaquamarine66cdaa mediumblue0000cd mediumorchidba55d3 mediumpurple9370db mediumseagreen3cb371 mediumslateblue7b68ee mediumspringgreen00fa9a mediumturquoise48d1cc mediumvioletredc71585 midnightblue191970 mintcreamf5fffa mistyroseffe4e1 moccasinffe4b5 navajowhiteffdead navy000080 oldlacefdf5e6 olive808000 olivedrab6b8e23 orangeffa500 orangeredff4500 orchidda70d6 palegoldenrodeee8aa palegreen98fb98 paleturquoiseafeeee palevioletreddb7093 papayawhipffefd5 peachpuffffdab9 perucd853f pinkffc0cb plumdda0dd powderblueb0e0e6 purple800080 rebeccapurple663399 redff0000 rosybrownbc8f8f royalblue4169e1 saddlebrown8b4513 salmonfa8072 sandybrownf4a460 seagreen2e8b57 seashellfff5ee siennaa0522d silverc0c0c0 skyblue87ceeb slateblue6a5acd slategray708090 slategrey708090 snowfffafa springgreen00ff7f steelblue4682b4 tand2b48c teal008080 thistled8bfd8 tomatoff6347 turquoise40e0d0 violetee82ee wheatf5deb3 whiteffffff whitesmokef5f5f5 yellowffff00 yellowgreen9acd32';
export const COLOR_NAMES = new Map(NAMES.split(' ').map((x) => [x.slice(0, -6), '#' + x.slice(-6)]));
const BY_CODE = new Map([...COLOR_NAMES].reverse().map(([n, c]) => [c, n]));

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), byte = (v) => Math.round(clamp(v) * 255);
const lin = (v) => { const s = Math.abs(v); return Math.sign(v) * (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4); }, gam = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const mul = (m, [x, y, z]) => [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z];
const make = (r, g, b, a = 1) => ({ r: byte(r), g: byte(g), b: byte(b), a: Math.round(clamp(a) * 1000) / 1000 });
const fromLin = (v, a) => make(...v.map(gam), a);
/* D50 is the white of lab() and lch() */
const XYZ50 = [0.4360747, 0.3850649, 0.1430804, 0.2225045, 0.7168786, 0.0606169, 0.0139322, 0.0971045, 0.7141733], RGB50 = [3.1338561, -1.6168667, -0.4906146, -0.9787684, 1.9161415, 0.033454, 0.0719453, -0.2289914, 1.4052427], W50 = [0.9642956, 1, 0.8251046];
const rad = (h) => (h * Math.PI) / 180, polar = (c, h) => [c * Math.cos(rad(h)), c * Math.sin(rad(h))];

function hsl(h, s, l) { const f = (n) => { const k = (((n + h / 30) % 12) + 12) % 12; return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; return [f(0), f(8), f(4)]; }
function lab(L, a, b) {
	const y = (L + 16) / 116, f = (t) => (t ** 3 > 216 / 24389 ? t ** 3 : (116 * t - 16) / (24389 / 27));
	return mul(RGB50, [f(y + a / 500) * W50[0], (L > 8 ? y ** 3 : L / (24389 / 27)), f(y - b / 200) * W50[2]]);
}
function oklab(L, a, b) { const c = [L + 0.3963377774 * a + 0.2158037573 * b, L - 0.1055613458 * a - 0.0638541728 * b, L - 0.0894841775 * a - 1.291485548 * b].map((v) => v ** 3); return mul([4.0767416621, -3.3077115913, 0.2309699292, -1.2684380046, 2.6097574011, -0.3413193965, -0.0041960863, -0.7034186147, 1.7076147010], c); }

/* a colour code -> { r, g, b, a } or null */
export function parseColor(text) {
	const t = String(text ?? '').trim().toLowerCase().replace(/;$/, '');
	if (COLOR_NAMES.has(t)) return parseColor(COLOR_NAMES.get(t));
	if (t === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
	let m = /^#?([0-9a-f]{3,8})$/.exec(t);
	if (m && [3, 4, 6, 8].includes(m[1].length) && (t[0] === '#' || m[1].length >= 6 || /[a-f]/.test(m[1]))) {
		const h = m[1].length < 6 ? [...m[1]].map((c) => c + c).join('') : m[1], v = [0, 2, 4, 6].map((i) => parseInt(h.slice(i, i + 2) || 'ff', 16));
		return { r: v[0], g: v[1], b: v[2], a: Math.round((v[3] / 255) * 1000) / 1000 };
	}
	/* numbers of C code: 0xFC40 = RGB565, 0xFF8800 = RGB888, 0xAARRGGBB */
	if ((m = /^0x([0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(t))) {
		const n = parseInt(m[1], 16);
		if (m[1].length === 4) { const r = n >> 11, g = n >> 5 & 63, b = n & 31; return { r: r << 3 | r >> 2, g: g << 2 | g >> 4, b: b << 3 | b >> 2, a: 1 }; }
		return { r: n >>> 16 & 255, g: n >>> 8 & 255, b: n & 255, a: m[1].length === 8 ? Math.round(((n >>> 24) / 255) * 1000) / 1000 : 1 };
	}
	if (!(m = /^(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(\s*(.*?)\s*\)$/.exec(t))) return null;
	let fn = m[1], p = m[2].replace(/\s*[/,]\s*/g, ' ').split(/\s+/), scale = null;
	if (fn === 'color') { scale = p.shift(); if (!['srgb', 'srgb-linear', 'display-p3'].includes(scale)) return null; }
	if (p.length < 3 || p.length > 4) return null;
	let bad = false;
	/* one: what 1 (without %) counts as, full: what 100% is */
	const num = (s, full, plain = 1) => { if (s === 'none') return 0; const q = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(%?)$/.exec(s); if (!q) { bad = true; return 0; } return q[2] ? (Number(q[1]) / 100) * full : Number(q[1]) * plain; };
	const deg = (s) => { if (s === 'none') return 0; const q = /^([+-]?(?:\d+\.?\d*|\.\d+))(deg|grad|rad|turn)?$/.exec(s); if (!q) { bad = true; return 0; } return Number(q[1]) * ({ grad: 0.9, rad: 180 / Math.PI, turn: 360 }[q[2]] || 1); };
	const pc = (s) => clamp(num(s, 1, 0.01)), a = p.length > 3 ? num(p[3], 1) : 1; let c;
	if (fn.startsWith('rgb')) c = make(...p.slice(0, 3).map((s) => num(s, 1, 1 / 255)), a);
	else if (fn.startsWith('hsl')) c = make(...hsl(deg(p[0]), pc(p[1]), pc(p[2])), a);
	else if (fn === 'hwb') { let w = pc(p[1]), b = pc(p[2]); if (w + b > 1) { const k = w + b; w /= k; b /= k; } c = make(...hsl(deg(p[0]), 1, 0.5).map((v) => v * (1 - w - b) + w), a); }
	else if (fn === 'lab') c = fromLin(lab(clamp(num(p[0], 100), 0, 100), num(p[1], 125), num(p[2], 125)), a);
	else if (fn === 'lch') c = fromLin(lab(clamp(num(p[0], 100), 0, 100), ...polar(num(p[1], 150), deg(p[2]))), a);
	else if (fn === 'oklab') c = fromLin(oklab(clamp(num(p[0], 1)), num(p[1], 0.4), num(p[2], 0.4)), a);
	else if (fn === 'oklch') c = fromLin(oklab(clamp(num(p[0], 1)), ...polar(num(p[1], 0.4), deg(p[2]))), a);
	else { const v = p.slice(0, 3).map((s) => num(s, 1)); c = scale === 'srgb' ? make(...v, a) : scale === 'srgb-linear' ? fromLin(v, a) : fromLin(mul([1.2249401, -0.2249401, 0, -0.0420569, 1.0420569, 0, -0.0196376, -0.0786361, 1.0982735], v.map(lin)), a); }
	return bad ? null : c;
}

const h2 = (v) => v.toString(16).padStart(2, '0'), rnd = (v, n = 1) => { const k = 10 ** n, r = Math.round(v * k) / k; return r === 0 ? 0 : r; };
export const toHex = (c) => '#' + h2(c.r) + h2(c.g) + h2(c.b) + (c.a < 1 ? h2(Math.round(c.a * 255)) : '');
/* h 0..360, s and v 0..1 */
export function toHSV({ r, g, b }) { const M = Math.max(r, g, b), d = M - Math.min(r, g, b); const h = !d ? 0 : M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; return { h: h * 60, s: M ? d / M : 0, v: M / 255 }; }
export function fromHSV(h, s, v, a = 1) { const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return make(f(5), f(3), f(1), a); }
export const to565 = ({ r, g, b }) => (r >> 3) << 11 | (g >> 2) << 5 | b >> 3;
/* what a display with this pixel format shows */
export function onDisplay(c, format) {
	if (format === 'mono') { const on = 0.299 * c.r + 0.587 * c.g + 0.114 * c.b > 127; return { r: on * 255, g: on * 255, b: on * 255, a: 1 }; }
	if (format !== 'rgb565') return { ...c, a: 1 };
	return parseColor('0x' + to565(c).toString(16).padStart(4, '0'));
}
/* for messages: what can be written */
export const COLOR_HELP = 'Write it like #f80, #ff8800, rgb(255 136 0), hsl(32 100% 50%), oklch(0.75 0.18 60), an HTML name (tomato) or 0xFC40 (RGB565).';
/* every way to write this colour */
export function colorCodes(c) {
	const { h, s, v } = toHSV(c), l = v * (1 - s / 2), sl = l && l < 1 ? (v - l) / Math.min(l, 1 - l) : 0, w = Math.min(c.r, c.g, c.b) / 255, al = c.a < 1 ? ` / ${rnd(c.a, 3)}` : '', L = [c.r, c.g, c.b].map((x) => lin(x / 255));
	const f = mul(XYZ50, L).map((x, i) => { const t = x / W50[i]; return t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116; }), A = [116 * f[1] - 16, 500 * (f[0] - f[1]), 200 * (f[1] - f[2])];
	const q = mul([0.4122214708, 0.5363325363, 0.0514459929, 0.2119034982, 0.6806995451, 0.1073969566, 0.0883024619, 0.2817188376, 0.6299787005], L).map(Math.cbrt), O = [0.2104542553 * q[0] + 0.793617785 * q[1] - 0.0040720468 * q[2], 1.9779984951 * q[0] - 2.428592205 * q[1] + 0.4505937099 * q[2], 0.0259040371 * q[0] + 0.7827717662 * q[1] - 0.808675766 * q[2]];
	const ch = (x, y, n) => { const C = Math.hypot(x, y); return `${rnd(C, n)} ${C < 10 ** -n * 4 ? 0 : rnd((Math.atan2(y, x) * 180 / Math.PI + 360) % 360)}`; }, n565 = to565(c);
	return {
		hex: toHex(c), rgb: `rgb(${c.r} ${c.g} ${c.b}${al})`, hsl: `hsl(${rnd(h)} ${rnd(sl * 100)}% ${rnd(l * 100)}%${al})`, hwb: `hwb(${rnd(h)} ${rnd(w * 100)}% ${rnd(100 - v * 100)}%${al})`,
		lab: `lab(${rnd(A[0], 2)} ${rnd(A[1], 2)} ${rnd(A[2], 2)}${al})`, lch: `lch(${rnd(A[0], 2)} ${ch(A[1], A[2], 2)}${al})`, oklab: `oklab(${rnd(O[0], 4)} ${rnd(O[1], 4)} ${rnd(O[2], 4)}${al})`, oklch: `oklch(${rnd(O[0], 4)} ${ch(O[1], O[2], 4)}${al})`,
		name: c.a === 1 ? BY_CODE.get(toHex(c)) || null : null, rgb565: '0x' + n565.toString(16).toUpperCase().padStart(4, '0'), rgb888: '0x' + toHex({ ...c, a: 1 }).slice(1).toUpperCase(),
	};
}
/* the name with the closest colour */
export function nearestName(c) { let best = null, d = Infinity; for (const [n, h] of COLOR_NAMES) { const q = parseColor(h), e = 2 * (q.r - c.r) ** 2 + 4 * (q.g - c.g) ** 2 + 3 * (q.b - c.b) ** 2; if (e < d) { d = e; best = n; } } return best; }
