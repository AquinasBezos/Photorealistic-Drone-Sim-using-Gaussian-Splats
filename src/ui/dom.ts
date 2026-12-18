type Child = Node | string | null | false;
type Attrs = Record<string, string | number | boolean | EventListener | null | undefined>;
/** h('div.a.b', { title: 'x', onclick: f }, ...children). Text is always set as text, never as HTML. */
export function h<T extends HTMLElement = HTMLElement>(spec: string, attrs: Attrs = {}, ...kids: Child[]): T { const [tag, ...cls] = spec.split('.'), e = document.createElement(tag || 'div') as unknown as T; if (cls.length) e.className = cls.join(' '); fill(e, attrs, kids); return e; }
export function s<T extends SVGElement = SVGElement>(tag: string, attrs: Attrs = {}, ...kids: Child[]): T { const e = document.createElementNS('http://www.w3.org/2000/svg', tag) as T; fill(e, attrs, kids); return e; }
function fill(e: Element, attrs: Attrs, kids: Child[]): void { for (const [k, v] of Object.entries(attrs)) { if (v === null || v === undefined || v === false) continue; if (typeof v === 'function') e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : String(v)); } for (const c of kids) if (c) e.append(c); }
/** Change text only when it differs, so screen readers are not spammed. */
export const say = (e: Element, t: string): void => { if (e.textContent !== t) e.textContent = t; };
