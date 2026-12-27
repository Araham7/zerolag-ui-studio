/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Plugin loader. Each plugin is a folder with manifest.json and one JS
 * module (manifest.entry). The module exports register(api). The loader
 * checks apiVersion and keeps every manifest, so the About page can show
 * each plugin's license and credit. */

export const API_VERSION = 1;
export const KINDS = ['toolkit', 'widget-pack', 'board', 'exporter', 'tool', 'importer', 'grid-style', 'display-shape'];

export class PluginRegistry {
	constructor(bus) {
		this.bus = bus;
		this.manifests = [];
		this.toolkits = new Map();
		this.boards = new Map();
		this.exporters = new Map();
		this.tools = new Map();
		this.importers = new Map();
		this.gridStyles = new Map();
		this.shapes = new Map();
		this.failed = [];
	}

	api(manifest) {
		const add = (map, kind) => (def) => {
			if (!def || !def.id) throw new Error(manifest.id + ': ' + kind + ' needs an id');
			map.set(def.id, { ...def, plugin: manifest.id });
		};
		return {
			apiVersion: API_VERSION,
			manifest,
			registerToolkit: add(this.toolkits, 'toolkit'),
			registerBoard: add(this.boards, 'board'),
			registerExporter: add(this.exporters, 'exporter'),
			registerTool: add(this.tools, 'tool'),
			registerImporter: add(this.importers, 'importer'),
			/* an editor grid style (see editor/js/core/grid.js) */
			registerGridStyle: (def) => {
				if (typeof def?.tile !== 'function') throw new Error(manifest.id + ': grid style needs a tile() function');
				add(this.gridStyles, 'grid style')(def);
			},
			/* a display shape (see editor/js/core/shape.js) */
			registerShape: (def) => {
				if (typeof def?.outline !== 'function') throw new Error(manifest.id + ': display shape needs an outline() function');
				add(this.shapes, 'display shape')({ params: [], ...def });
			},
			/* a widget pack adds widgets to a toolkit that is already loaded */
			registerWidgets: (toolkitId, widgets) => {
				const tk = this.toolkits.get(toolkitId);
				if (!tk) throw new Error(manifest.id + ': no toolkit "' + toolkitId + '"');
				tk.widgets.push(...widgets);
			},
		};
	}

	async load(baseUrl, folder) {
		const base = new URL(folder.replace(/\/?$/, '/'), baseUrl);
		const manifest = await (await fetch(new URL('manifest.json', base))).json();
		if (!KINDS.includes(manifest.kind)) throw new Error(folder + ': unknown kind "' + manifest.kind + '"');
		if (manifest.apiVersion !== API_VERSION) throw new Error(folder + ': needs plugin API ' + manifest.apiVersion + ', Studio has ' + API_VERSION);
		const mod = await import(new URL(manifest.entry, base).href);
		await mod.register(this.api(manifest));
		this.manifests.push(manifest);
		this.bus.emit('plugin:loaded', manifest);
		return manifest;
	}

	/* Load all folders listed in plugins/index.json. One broken plugin does
	 * not stop the others. */
	async loadAll(indexUrl) {
		const list = await (await fetch(indexUrl)).json();
		for (const folder of list.plugins) {
			try { await this.load(indexUrl, folder); }
			catch (e) { console.error(e); this.failed.push({ folder, error: String(e.message || e) }); }
		}
	}
}
