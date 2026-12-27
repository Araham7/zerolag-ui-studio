// © 2026 Araham Abeddin. Licensed under the Apache License 2.0.
// A worked example of an AI driving Studio through the MCP server: the same
// tools/call messages that Claude (or any MCP client) sends, in order.
// The ask was: "Make a fan controller screen for my ESP32 with a 2.8 inch
// ILI9341: speed knob, on/off, mode, temperature, and a settings page."
//   node tools/mcp/examples/ai-fan.mjs out-folder
// Writes the design, a PNG of each screen and the ESP-IDF project.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2] || 'build/ai-fan';
mkdirSync(out, { recursive: true });
const srv = spawn('node', [new URL('../server.mjs', import.meta.url).pathname, '--allow-write', out], { stdio: ['pipe', 'pipe', 'inherit'] });
let buf = '', id = 0;
const waits = new Map();
srv.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); waits.get(m.id)?.(m); } });
const rpc = (method, params) => new Promise((r) => { const k = ++id; waits.set(k, r); srv.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: k, method, params }) + '\n'); });
async function tool(name, args = {}) {
	const r = (await rpc('tools/call', { name, arguments: args })).result;
	const t = r.content.find((c) => c.type === 'text')?.text;
	console.log(`${r.isError ? '✗' : '✓'} ${name} ${JSON.stringify(args)}${r.isError ? '\n    ' + t : ''}`);
	return r;
}

await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'example', version: '1' } });
await tool('listBoards');
await tool('newDesign', { name: 'Fan controller', board: 'esp32-ili9341-240x320' });
await tool('listWidgetTypes');
await tool('setTheme', { theme: 'zerolag' });
await tool('addWidget', { id: 'status', type: 'statusbar', x: 0, y: 0, w: 240, h: 24, props: { time: '18:30', wifi: 4, battery: 90 } });
await tool('addWidget', { id: 'title', type: 'label', x: 16, y: 30, w: 150, h: 30, props: { text: 'Fan', size: 'title' } });
await tool('addWidget', { id: 'temp', type: 'label', x: 150, y: 34, w: 74, h: 24, props: { text: '27.5 °C', size: 'large', align: 'right' } });
await tool('addWidget', { id: 'speed', type: 'knob', x: 50, y: 70, w: 140, h: 140, props: { value: 60 } });
await tool('addWidget', { id: 'power', type: 'switch', x: 16, y: 220, w: 60, h: 32 });
await tool('addWidget', { id: 'mode', type: 'segment', x: 84, y: 220, w: 140, h: 32 });   /* a wrong name: the error says what to use */
await tool('addWidget', { id: 'mode', type: 'segmented', x: 84, y: 220, w: 140, h: 32, props: { items: 'Low\nMid\nHigh', selected: 1 } });
await tool('addWidget', { id: 'go_settings', type: 'button', x: 16, y: 270, w: 208, h: 36, props: { text: 'Settings', kind: 'outline' } });
const p1 = await tool('renderPreview', {});
writeFileSync(join(out, 'main.png'), Buffer.from(p1.content[0].data, 'base64'));
/* the AI looks at the picture: the knob is a bit big for the gap, so it moves things */
await tool('resize', { id: 'speed', w: 130, h: 130 });
await tool('move', { id: 'speed', x: 55, y: 74 });
await tool('addScreen', { id: 'settings', name: 'Settings' });
await tool('addWidget', { id: 'set_title', type: 'label', x: 16, y: 12, w: 208, h: 30, props: { text: 'Settings', size: 'title' } });
await tool('addWidget', { id: 'auto_off', type: 'checkbox', x: 16, y: 56, w: 208, h: 28, props: { text: 'Turn off at night', checked: true } });
await tool('addWidget', { id: 'max_speed', type: 'slider', x: 16, y: 104, w: 208, h: 24, props: { value: 80 } });
await tool('addWidget', { id: 'timer', type: 'roller', x: 70, y: 140, w: 100, h: 100, props: { items: '15 min\n30 min\n1 h\n2 h\nOff', selected: 1 } });
await tool('addWidget', { id: 'back', type: 'button', x: 16, y: 270, w: 208, h: 36, props: { text: 'Back' } });
await tool('openScreen', { screen: 'main' });
const p2 = await tool('renderPreview', { screen: 'main' });
writeFileSync(join(out, 'main-after.png'), Buffer.from(p2.content[0].data, 'base64'));
const p3 = await tool('renderPreview', { screen: 'settings' });
writeFileSync(join(out, 'settings.png'), Buffer.from(p3.content[0].data, 'base64'));
await tool('estimate');
await tool('saveDesign', { path: 'fan-controller.design.json' });
await tool('exportToFolder', { target: 'esp-idf', folder: 'esp-idf' });
srv.stdin.end();
