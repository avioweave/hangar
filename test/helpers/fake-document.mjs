// A tiny stand-in for the page's document, so a model's levels can be built in node (no WebGL, no drawing): canvas
// 2D calls do nothing. Import it before building anything that draws a canvas texture.
const noop = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop });
if (typeof globalThis.document === 'undefined') {
  globalThis.document = {
    createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => noop, toDataURL: () => '' }),
  };
}
export {};
