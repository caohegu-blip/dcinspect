import { writeFile } from 'node:fs/promises';

const targets = await fetch('http://localhost:9333/json').then((response) => response.json());
const target = targets.find((item) => item.type === 'page');
if (!target) throw new Error('No browser page target');
const socket = new WebSocket(target.webSocketDebuggerUrl);
const pending = new Map();
let id = 0;
socket.onmessage = ({ data }) => {
  const message = JSON.parse(data);
  if (message.id && pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    message.error ? reject(new Error(message.error.message)) : resolve(message.result);
  }
};
await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const callId = ++id;
  pending.set(callId, { resolve, reject });
  socket.send(JSON.stringify({ id: callId, method, params }));
});
const waitForLoad = () => new Promise((resolve) => {
  const listener = ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === 'Page.loadEventFired') { socket.removeEventListener('message', listener); resolve(); }
  };
  socket.addEventListener('message', listener);
});
const width = Number(process.argv[2] ?? 1440);
const height = Number(process.argv[3] ?? 1000);
const output = process.argv[4] ?? 'final-dashboard-preview.png';
await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 700 });
let loaded = waitForLoad();
await send('Page.navigate', { url: 'http://localhost:3000/login' });
await loaded;
loaded = waitForLoad();
await send('Runtime.evaluate', {
  expression: `(async () => {
    const response = await fetch('/api/auth/login', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({username:'admin', password:'Admin123!'}) });
    const data = await response.json();
    localStorage.setItem('dcinspect.accessToken', data.accessToken);
    localStorage.setItem('dcinspect.user', JSON.stringify(data.user));
    location.href = '/tasks';
  })()`,
  awaitPromise: true,
});
await loaded;
await send('Runtime.evaluate', { expression: 'new Promise(resolve => setTimeout(resolve, 800))', awaitPromise: true });
const screenshot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
await writeFile(output, Buffer.from(screenshot.data, 'base64'));
console.log(`Captured ${output}`);
socket.close();
