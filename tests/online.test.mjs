// © 2026 Araham Abeddin. Licensed under the Apache License 2.0.
// The icon and font tools of the MCP server against the REAL Iconify and
// Google Fonts (tests/api.test.mjs uses a stand-in internet). Needs internet,
// so it has its own workflow and never blocks the site.
// Run: node tests/online.test.mjs [picture.png]
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const srv = spawn('node', [new URL('../tools/mcp/server.mjs', import.meta.url).pathname], { stdio: ['pipe', 'pipe', 'inherit'] });
let buf = '', id = 0;
const waits = new Map();
srv.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); waits.get(m.id)?.(m); } });
const rpc = (method, params) => new Promise((r) => { const k = ++id; waits.set(k, r); srv.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: k, method, params }) + '\n'); });
const raw = async (name, args = {}) => (await rpc('tools/call', { name, arguments: args })).result;
const tool = async (name, args) => { const r = await raw(name, args); if (r.isError) throw new Error(`${name} ${JSON.stringify(args)}: ${r.content[0].text}`); return r.content[0].text ? JSON.parse(r.content[0].text) : r.content[0]; };

await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'online', version: '1' } });
await tool('newDesign', { name: 'Online', board: 'esp32-ili9341-240x320' });
const word = await tool('findIcons', { query: 'pump' });
assert.ok(word.icons.length > 5, 'a word finds icons');
console.log(`ok findIcons "pump": ${word.icons.length} icons, first ${word.icons[0].icon} (${word.icons[0].license})`);

/* one name from each big pack of React Icons */
const names = ['LuHouse', 'FaGear', 'FaHome', 'FaRegHeart', 'MdWifi', 'MdOutlineSettings', 'TbRobot', 'BsBatteryFull', 'HiOutlineHome', 'IoIosArrowBack', 'AiFillHome', 'PiAlarm', 'RiHome2Line', 'BiHome', 'FiActivity', 'GiGears', 'SiArduino', 'VscSettingsGear', 'WiDaySunny'];
let y = 4, x = 4;
for (const n of names) {
	const r = await tool('addIcon', { icon: n });
	assert.ok(!/see iconify/.test(r.license), n + ' has its license');
	await tool('addWidget', { type: 'icon', x, y, w: 32, h: 32, props: { symbol: r.icon } });
	if ((x += 38) > 200) { x = 4; y += 38; }
}
console.log(`ok addIcon: ${names.length} React Icons names from ${new Set(names.map((n) => /^[A-Z][a-z]+/.exec(n)[0])).size} packs`);
assert.ok((await raw('addIcon', { icon: 'LuNoSuchIcon' })).isError);

y = 164;
for (const [family, weight] of [['Poppins', 400], ['Orbitron', 700], ['Bebas Neue', 400], ['Roboto', 500], ['Pacifico', 400]]) {
	const f = await tool('addFont', { family, weight, app: false });
	await tool('addWidget', { type: 'label', x: 4, y, w: 232, h: 28, props: { text: family + ' Ag 0123 ₹', font: f.font } });
	y += 30;
	console.log(`ok addFont ${family} ${weight} -> ${f.font}`);
}
await tool('addFont', { family: 'Poppins' });
/* Orbitron has no rupee sign: Studio draws it */
const d = await tool('getDesign');
assert.ok(d.assets.fonts.some((f) => f.id === 'orbitron_700'));
const code = (await tool('exportCode', { files: ['ui_gen.c'] })).files['ui_gen.c'];
assert.match(code, /zl_ui_font_add/);
const pic = (await raw('renderPreview', { scale: 2 })).content[0];
assert.ok(pic.data.length > 5000, 'the engine draws them');
if (process.argv[2]) writeFileSync(process.argv[2], Buffer.from(pic.data, 'base64'));
console.log('ok export and preview with the real icons and fonts');
srv.stdin.end();
