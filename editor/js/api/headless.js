/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Studio without a browser window: the same core (model, command bus, event
 * bus, plugin registry) and the built-in plugins, for Node.js (the MCP server,
 * tests, scripts) or a Web Worker. */

import { EventBus } from '../core/events.js';
import { Model } from '../core/model.js';
import { CommandBus } from '../core/commands.js';
import { PluginRegistry, API_VERSION } from '../core/plugins.js';
import { DRAW } from '../image/draw.js';
import { ENGINES, engineDraw } from '../render/wasm.js';

const PLUGINS = new URL('../../plugins/', import.meta.url);

async function readJson(url) {
	if (url.protocol === 'file:') {
		const { readFile } = await import('node:fs/promises');
		return JSON.parse(await readFile(url, 'utf8'));
	}
	return (await fetch(url)).json();
}

/* Load every built-in plugin listed in editor/plugins/index.json. */
export async function loadBuiltins(reg) {
	const index = await readJson(new URL('index.json', PLUGINS));
	for (const folder of index.plugins) {
		const base = new URL(folder + '/', PLUGINS);
		const manifest = await readJson(new URL('manifest.json', base));
		if (manifest.apiVersion !== API_VERSION) throw new Error(folder + ': plugin API ' + manifest.apiVersion);
		const mod = await import(new URL(manifest.entry, base).href);
		await mod.register(reg.api(manifest));
		reg.manifests.push(manifest);
	}
	return reg;
}

/* A whole Studio core with no UI. */
export async function createHeadless() {
	const bus = new EventBus();
	const model = new Model(bus);
	const cmds = new CommandBus(model, bus);
	const reg = await loadBuiltins(new PluginRegistry(bus));
	return { bus, model, cmds, reg };
}

/* The zerolag-ui WebAssembly engine (the preview's), loaded from a file or URL.
 * Returns render(scene, design, plan) -> { rgba, w, h } or null. The engines with
 * more languages are loaded when a design needs them. */
export async function loadRenderer(base = new URL('../../wasm/', import.meta.url)) {
	const got = [];
	const load = async (level) => {
		if (got[level]) return got[level];
		const url = new URL(ENGINES[level] + '.wasm', base);
		let bytes;
		if (url.protocol === 'file:') { const { readFile } = await import('node:fs/promises'); bytes = await readFile(url); }
		else bytes = await (await fetch(url)).arrayBuffer();
		const { instance } = await WebAssembly.instantiate(bytes, {});
		instance.exports._initialize?.();
		return (got[level] = instance.exports);
	};
	await load(0);
	const render = async (scene, design, plan) => engineDraw(await load(plan?.level || 0), scene, design, plan);
	render.fresh = async (level) => { got[level] = null; const x = await load(level); got[level] = null; return x; };   /* one of its own, for playSteps */
	return render;
}

/* A core for the Command API (editor/js/api/commands.js) in Node. */
export async function createHeadlessStudio({ design, preview = true } = {}) {
	const core = await createHeadless();
	core.state = { screen: null };
	core.draw = DRAW;
	core.load = (d) => { core.model.set(d); core.cmds.clear(); core.state.screen = d.screens[0].id; };
	core.bus.on('display:changed', () => { core.state.screen = core.model.design.screens[0].id; });
	if (preview) {
		core.render = await loadRenderer();
		core.engine = core.render.fresh;
		const { deflateSync } = await import('node:zlib');
		core.deflate = async (b) => new Uint8Array(deflateSync(b));
	}
	if (design) core.load(design);
	return core;
}
