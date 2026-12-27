// © 2026 Araham Abeddin. Licensed under the Apache License 2.0.
// A small WebSocket server (RFC 6455, text messages only) for the live link
// between the MCP server and an open Studio tab. Listens on 127.0.0.1 only.
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';

export function wsServer({ port, allowOrigin, onConnect }) {
	const http = createServer((req, res) => { res.writeHead(426, { 'content-type': 'text/plain' }); res.end('zerolag-ui Studio live link: WebSocket only\n'); });
	http.on('upgrade', (req, sock) => {
		const origin = req.headers.origin || '';
		if (!allowOrigin(origin) || req.headers.upgrade?.toLowerCase() !== 'websocket' || !req.headers['sec-websocket-key']) {
			sock.end('HTTP/1.1 403 Forbidden\r\n\r\n'); return;
		}
		const accept = createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
		sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
		sock.setNoDelay(true);
		const peer = { origin, onMessage: () => {}, onClose: () => {}, send: (t) => send(sock, t), close: () => sock.end() };
		let buf = Buffer.alloc(0), parts = [];
		sock.on('data', (d) => {
			buf = Buffer.concat([buf, d]);
			for (;;) {
				if (buf.length < 2) return;
				const fin = buf[0] & 0x80, op = buf[0] & 15, masked = buf[1] & 0x80;
				let len = buf[1] & 127, o = 2;
				if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); o = 4; }
				else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); o = 10; }
				if (!masked || len > 16 * 1024 * 1024) { sock.destroy(); return; }   /* clients must mask; 16 MB at most */
				if (buf.length < o + 4 + len) return;
				const mask = buf.subarray(o, o + 4), data = Buffer.from(buf.subarray(o + 4, o + 4 + len));
				for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
				buf = buf.subarray(o + 4 + len);
				if (op === 8) { sock.end(Buffer.from([0x88, 0])); return; }
				if (op === 9) { sock.write(Buffer.concat([Buffer.from([0x8a, data.length]), data.subarray(0, 125)])); continue; }
				if (op === 1 || op === 0) { parts.push(data); if (fin) { const t = Buffer.concat(parts).toString('utf8'); parts = []; peer.onMessage(t); } }
			}
		});
		sock.on('end', () => sock.end());
		sock.on('close', () => peer.onClose());
		sock.on('error', () => {});
		onConnect(peer);
	});
	return new Promise((res, rej) => { http.once('error', rej); http.listen(port, '127.0.0.1', () => res(http)); });
}

function send(sock, text) {
	const p = Buffer.from(text, 'utf8');
	const h = p.length < 126 ? Buffer.from([0x81, p.length]) : p.length < 65536 ? Buffer.from([0x81, 126, p.length >> 8, p.length & 255]) : (() => { const b = Buffer.alloc(10); b[0] = 0x81; b[1] = 127; b.writeBigUInt64BE(BigInt(p.length), 2); return b; })();
	sock.write(Buffer.concat([h, p]));
}
