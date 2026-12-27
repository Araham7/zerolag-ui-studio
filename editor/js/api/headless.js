/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Studio without a browser window: the same core (model, command bus, event
 * bus, plugin registry) and the built-in plugins, for Node.js (the MCP server,
 * tests, scripts) or a Web Worker. */

import { EventBus } from '../core/events.js';
import { Model } from '../core/model.js';
import { CommandBus } from '../core/commands.js';
import { PluginRegistry, API_VERSION } from '../core/plugins.js';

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
 * Returns render(scene) -> { rgba, w, h } or null. */
export async function loadRenderer(url = new URL('../../wasm/zerolag-ui.wasm', import.meta.url)) {
	let bytes;
	if (url.protocol === 'file:') { const { readFile } = await import('node:fs/promises'); bytes = await readFile(url); }
	else bytes = await (await fetch(url)).arrayBuffer();
	const { instance } = await WebAssembly.instantiate(bytes, {});
	const x = instance.exports;
	x._initialize?.();
	const enc = new TextEncoder();
	return (scene) => {
		const buf = new Uint8Array(x.memory.buffer, x.zs_scene_buf(), x.zs_scene_max() + 1);
		const { written, read } = enc.encodeInto(scene, buf);
		if (read < scene.length) return null;
		if (x.zs_render(written)) return null;
		const w = x.zs_width(), h = x.zs_height();
		return { rgba: new Uint8Array(x.memory.buffer, x.zs_pixels(), w * h * 4).slice(), w, h };
	};
}

/* A core for the Command API (editor/js/api/commands.js) in Node. */
export async function createHeadlessStudio({ design, preview = true } = {}) {
	const core = await createHeadless();
	core.state = { screen: null };
	core.load = (d) => { core.model.set(d); core.cmds.clear(); core.state.screen = d.screens[0].id; };
	if (preview) {
		core.render = await loadRenderer();
		const { deflateSync } = await import('node:zlib');
		core.deflate = async (b) => new Uint8Array(deflateSync(b));
	}
	if (design) core.load(design);
	return core;
}
