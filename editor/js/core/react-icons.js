/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* React Icons names ("LuHouse", "FaHome", "MdOutlineWifi") -> the same icon in
 * Iconify, which serves the packs as SVG. React Icons writes the pack's
 * letters first and the icon's own name after them. The two sites do not split
 * numbers the same way, so each name gives a few guesses, best first. No DOM. */

const V = (...sets) => (n) => sets.flatMap((s) => (typeof s === 'string' ? n.map((x) => s + ':' + x) : s(n)));
const cut = (n, re, to = '') => { const o = n.filter((x) => re.test(x)).map((x) => x.replace(re, to)); return o; };
/* outline-home / fill-home / twotone-home -> home-outlined ... */
const ant = (n) => [...cut(n, /^outline-(.+)$/, '$1-outlined'), ...cut(n, /^fill-(.+)$/, '$1-filled'), ...cut(n, /^twotone-(.+)$/, '$1-twotone')].map((x) => 'ant-design:' + x);
const md = (n) => (/^(outline|twotone|round|sharp)-/.test(n[0]) ? n : n.map((x) => 'baseline-' + x)).map((x) => 'ic:' + x);
const hero = (n) => { const o = cut(n, /^outline-/), s = o.length ? o : n; return o.length ? [...s.map((x) => 'heroicons-outline:' + x), ...s.map((x) => 'heroicons:' + x)] : [...s.map((x) => 'heroicons-solid:' + x), ...s.map((x) => 'heroicons:' + x + '-solid')]; };
const hero2 = (n) => { const o = cut(n, /^outline-/), m = cut(n, /^mini-/); return o.length ? o.map((x) => 'heroicons:' + x) : m.length ? m.map((x) => 'heroicons:' + x + '-20-solid') : n.map((x) => 'heroicons:' + x + '-solid'); };
const fa = (v) => (n) => { const r = cut(n, /^reg-/); return r.length ? r.map((x) => `fa${v}-regular:` + x) : [...n.map((x) => `fa${v}-solid:` + x), ...n.map((x) => `fa${v}-brands:` + x)]; };
const oct = (n) => n.flatMap((x) => ['octicon:' + x + '-24', 'octicon:' + x + '-16', 'octicon:' + x]);

/* letters -> [pack's name, how to look it up] */
export const REACT_PACKS = {
	Vsc: ['VS Code', V('codicon')],
	Tfi: ['Themify', null],
	Lia: ['Line Awesome', V('la')],
	Ai: ['Ant Design', ant],
	Bi: ['BoxIcons', (n) => { const s = cut(n, /^solid-/), l = cut(n, /^logo-/); return s.length ? V('bxs')(s) : l.length ? V('bxl')(l) : V('bx')(n); }],
	Bs: ['Bootstrap', (n) => V('bi')([...n, ...cut(n, /^fill-/)])],
	Cg: ['css.gg', V('gg')],
	Ci: ['Circum', V('circum')],
	Di: ['Devicons', V('devicon-plain')],
	Fa: ['Font Awesome', (n) => [...fa('6')(n), ...fa('')(n)]],
	Fc: ['Flat Color', V('flat-color-icons')],
	Fi: ['Feather', V('feather')],
	Gi: ['Game Icons', V('game-icons')],
	Go: ['GitHub Octicons', oct],
	Gr: ['Grommet', V('grommet-icons')],
	Hi: ['Heroicons', (n) => [...hero2(n), ...hero(n)]],
	Im: ['IcoMoon', V('icomoon-free')],
	Io: ['Ionicons', (n) => [...cut(n, /^ios-/, 'ios-'), ...cut(n, /^md-/, 'md-'), ...n].map((x) => 'ion:' + x)],
	Lu: ['Lucide', V('lucide')],
	Md: ['Material Design', md],
	Pi: ['Phosphor', V('ph')],
	Ri: ['Remix', V('ri')],
	Rx: ['Radix', V('radix-icons')],
	Si: ['Simple Icons', V('simple-icons')],
	Sl: ['Simple Line', V('simple-line-icons')],
	Tb: ['Tabler', (n) => { const f = cut(n, /-filled$/), h = n; return [...h, ...f.map((x) => x + '-filled')].map((x) => 'tabler:' + x); }],
	Ti: ['Typicons', V('typcn')],
	Wi: ['Weather', V('wi')],
};
const RE = new RegExp('^(' + Object.keys(REACT_PACKS).join('|') + ')([A-Z0-9][A-Za-z0-9]*)$');

/* "AlarmClock2" -> ["alarm-clock-2", "alarm-clock2", ...] */
export function kebabs(s) {
	const base = s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/([A-Z])([A-Z][a-z])/g, '$1-$2');
	const all = [
		base.replace(/([A-Za-z])(\d)/g, '$1-$2'),
		base,
		base.replace(/([A-Za-z])(\d)/g, '$1-$2').replace(/(\d)-([A-Za-z])(?=-|$)/g, '$1$2'),
		base.replace(/(\d)-([A-Za-z])(?=-|$)/g, '$1$2'),
		base.replace(/([A-Za-z])(\d)/g, '$1-$2').replace(/(\d)(?=\d)/g, '$1-'),
		s,
	].map((x) => x.toLowerCase());
	return [...new Set(all)];
}

/* one name -> { name, pack, tries: ['lucide:house', ...] } or null when it is not a React Icons name */
export function reactIcon(name) {
	const m = RE.exec(String(name).trim());
	if (!m) return null;
	const [title, find] = REACT_PACKS[m[1]];
	return { name: m[0], pack: title, word: kebabs(m[2])[0].replace(/^(outline|fill|reg|solid)-/, '').replace(/-/g, ' '), tries: find ? [...new Set(find(kebabs(m[2])))] : [] };
}

/* every React icon named in a text: "LuHouse, FaGear", or a pasted
 * import { MdWifi } from 'react-icons/md' or <MdWifi size={24} /> */
export function reactIconsIn(text) {
	const out = new Map();
	for (const w of String(text).match(/[A-Za-z][A-Za-z0-9]*/g) || []) { const r = reactIcon(w); if (r) out.set(r.name, r); }
	return [...out.values()];
}
