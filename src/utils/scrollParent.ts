/**
 * Ближайшая прокручиваемая область элемента.
 *
 * Экраны прокручиваются внутри своей рамки, а `rootMargin` без явного корня
 * считается от окна и рамку не раздвигает: «догрузить заранее» не срабатывало.
 */
export function scrollParent(element: Element): Element | null {
  for (let node = element.parentElement; node; node = node.parentElement)
    if (/auto|scroll/.test(getComputedStyle(node).overflowY)) return node;
  return null;
}
