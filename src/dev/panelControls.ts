export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag); if (className) node.className = className; if (text) node.textContent = text; return node;
}
export function button(text: string, action: () => void): HTMLButtonElement {
  const node = el('button', '', text); node.type = 'button'; node.onclick = action; return node;
}
export function input(type: string, value: string, placeholder = ''): HTMLInputElement {
  const node = el('input'); node.type = type; node.value = value; if (placeholder) { node.placeholder = placeholder; node.setAttribute('aria-label', placeholder); } return node;
}
export function labelled(text: string, control: HTMLElement): HTMLElement {
  const label = el('label', 'developer-field'); label.append(el('span', '', text), control); return label;
}
