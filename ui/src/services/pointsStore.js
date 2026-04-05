/**
 * Tiny module-level royalty points store.
 * Avoids circular imports between Community.jsx ↔ TopNavbar.jsx.
 */
let _points = 0;
const _listeners = new Set();

export function getGlobalPoints() { return _points; }

export function setGlobalPoints(val) {
  _points = val;
  _listeners.forEach(fn => fn(val));
}

export function subscribePoints(fn) {
  _listeners.add(fn);
  return () => _listeners.delete(fn);
}
