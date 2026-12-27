/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* Live link: this Studio tab connects to the MCP server on the user's own
 * computer (tools/mcp/server.mjs --live), so an AI's commands run HERE,
 * through this tab's command bus: you see every change at once and undo
 * works. Off until you start it from the ⋯ menu with the server's code. */
import { StudioAPI } from './commands.js';

export class LiveLink {
	constructor(core, onState) { this.api = new StudioAPI(core); this.ws = null; this.onState = onState; this.count = 0; }
	get linked() { return !!this.ws && this.ok; }
	connect(port, code) {
		this.close();
		return new Promise((res, rej) => {
			const ws = new WebSocket(`ws://127.0.0.1:${port}`);
			this.ws = ws; this.ok = false;
			const t = setTimeout(() => { ws.close(); rej(new Error('No MCP server answered on port ' + port + '.')); }, 5000);
			ws.onopen = () => ws.send(JSON.stringify({ hello: 'zerolag-ui-studio', code: String(code).trim() }));
			ws.onerror = () => { clearTimeout(t); rej(new Error('Could not reach the MCP server on port ' + port + '. Is it running with --live, or did the AI start it with liveLink?')); };
			ws.onclose = () => { clearTimeout(t); const was = this.ok; this.ok = false; if (this.ws === ws) this.ws = null; if (was) this.onState?.(false); };
			ws.onmessage = async (ev) => {
				let m;
				try { m = JSON.parse(ev.data); } catch { return; }
				if (!this.ok) {
					clearTimeout(t);
					if (m.ok) { this.ok = true; this.onState?.(true); res(); } else { rej(new Error('The server refused the code.')); ws.close(); }
					return;
				}
				let r;
				try { r = { id: m.id, result: await this.api.call(m.name, m.args || {}) }; this.count++; }
				catch (e) { r = { id: m.id, error: e.message }; }
				ws.send(JSON.stringify(r));
			};
		});
	}
	close() { if (this.ws) { this.ws.close(); this.ws = null; } this.ok = false; }
}
