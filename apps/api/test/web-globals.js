// Jest 29's node environment runs tests in a vm context that lacks some WHATWG globals Node 22 has
// natively. The Vercel AI SDK needs them (stream classes at import time in eventsource-parser;
// AbortController/AbortSignal and the fetch classes in generateText), so copy Node's own ones from the main context.
const { runInThisContext } = require('node:vm');
const NAMES = ['ReadableStream', 'WritableStream', 'TransformStream', 'TextEncoderStream', 'TextDecoderStream', 'AbortController', 'AbortSignal',
  'Headers', 'Request', 'Response', 'fetch', 'FormData', 'Blob', 'DOMException'];
for (const name of NAMES) {
  if (globalThis[name] === undefined) globalThis[name] = runInThisContext(name);
}
