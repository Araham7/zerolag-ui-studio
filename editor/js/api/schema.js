/* © 2026 Araham Abeddin. Licensed under the Apache License 2.0. */
/* A small JSON Schema checker for the Command API: type, enum, required,
 * properties, additionalProperties: false, items, minimum, maximum,
 * minLength, pattern. Errors say where and what was expected, so an AI (or
 * a person) can fix the call. */

const typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v);

export function check(schema, v, path = 'arguments') {
	const err = [];
	const t = typeOf(v);
	if (schema.type) {
		const want = [].concat(schema.type);
		const ok = want.some((w) => w === t || (w === 'number' && t === 'integer'));
		if (!ok) return [`${path} must be ${want.join(' or ')}, not ${t}.`];
	}
	if (schema.enum && !schema.enum.includes(v)) err.push(`${path} must be one of: ${schema.enum.map((e) => JSON.stringify(e)).join(', ')}.`);
	if ((t === 'number' || t === 'integer') && schema.minimum !== undefined && v < schema.minimum) err.push(`${path} must be at least ${schema.minimum}.`);
	if ((t === 'number' || t === 'integer') && schema.maximum !== undefined && v > schema.maximum) err.push(`${path} must be at most ${schema.maximum}.`);
	if (t === 'string' && schema.minLength !== undefined && v.length < schema.minLength) err.push(`${path} must not be empty.`);
	if (t === 'string' && schema.pattern && !new RegExp(schema.pattern).test(v)) err.push(`${path} ("${v}") must match ${schema.pattern}.`);
	if (t === 'object') {
		for (const k of schema.required || []) if (!(k in v)) err.push(`${path}.${k} is missing.`);
		for (const [k, val] of Object.entries(v)) {
			const s = schema.properties?.[k];
			if (s) err.push(...check(s, val, `${path}.${k}`));
			else if (schema.additionalProperties === false) err.push(`${path}.${k} is not a known field (known: ${Object.keys(schema.properties || {}).join(', ') || 'none'}).`);
			else if (typeof schema.additionalProperties === 'object') err.push(...check(schema.additionalProperties, val, `${path}.${k}`));
		}
	}
	if (t === 'array' && schema.items) v.forEach((x, i) => err.push(...check(schema.items, x, `${path}[${i}]`)));
	return err;
}
