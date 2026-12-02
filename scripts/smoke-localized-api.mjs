import assert from 'node:assert/strict';

const baseUrl = process.env.SMOKE_BASE_URL ?? 'http://127.0.0.1:3100';
let assertions = 0;

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, options);
  const contentType = response.headers.get('content-type') ?? '';
  const body = contentType.includes('application/json') ? await response.json() : await response.text();
  return { response, body, contentType };
}

function check(condition, message) {
  assert.ok(condition, message);
  assertions += 1;
}

async function login(username, password, language) {
  const result = await request('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept-Language': language },
    body: JSON.stringify({ username, password }),
  });
  check(result.response.status === 201, `${username} login should return 201`);
  check(typeof result.body.accessToken === 'string' && result.body.accessToken.length > 20, `${username} token missing`);
  check(typeof result.body.user.nameTh === 'string' && result.body.user.nameTh.length > 0, `${username} Thai name missing`);
  return result;
}

const thaiFailure = await request('/api/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'Accept-Language': 'th-TH' },
  body: JSON.stringify({ username: 'admin', password: 'wrong' }),
});
check(thaiFailure.response.status === 401, 'Thai invalid login should return 401');
check(/[ก-๙]/u.test(thaiFailure.body.error.message), 'Thai invalid login message is not Thai');

const fallbackFailure = await request('/api/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'Accept-Language': 'en-US' },
  body: JSON.stringify({ username: 'admin', password: 'wrong' }),
});
check(fallbackFailure.response.status === 401, 'Unsupported-language invalid login should return 401');
check(/[一-鿿]/u.test(fallbackFailure.body.error.message), 'Unsupported language should fall back to Chinese');

const admin = await login('admin', 'Admin123!', 'zh-CN');
const inspector = await login('inspector', 'Inspector123!', 'th-TH');

const rooms = await request('/api/rooms', {
  headers: { Authorization: `Bearer ${admin.body.accessToken}`, 'Accept-Language': 'th' },
});
check(rooms.response.status === 200, 'Admin room list should return 200');
check(Array.isArray(rooms.body.items) && rooms.body.items.length > 0, 'Seeded room list is empty');
check(typeof rooms.body.items[0].nameTh === 'string' && rooms.body.items[0].nameTh.length > 0, 'Room Thai field missing');

const tasks = await request('/api/tasks?page=1&pageSize=10', {
  headers: { Authorization: `Bearer ${inspector.body.accessToken}`, 'Accept-Language': 'th' },
});
check(tasks.response.status === 200, 'Inspector task list should return 200');
check(Array.isArray(tasks.body.items), 'Task response items should be an array');

const forbidden = await request('/api/rooms', {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${inspector.body.accessToken}`,
    'Content-Type': 'application/json',
    'Accept-Language': 'th-TH',
  },
  body: JSON.stringify({ code: 'FORBIDDEN-SMOKE', name: '禁止创建', nameTh: 'ห้ามสร้าง' }),
});
check(forbidden.response.status === 403, 'Inspector room creation should return 403');
check(/[ก-๙]/u.test(forbidden.body.error.message), 'Inspector 403 message is not Thai');

const roomCode = `SMOKE-${Date.now()}`;
const created = await request('/api/rooms', {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${admin.body.accessToken}`,
    'Content-Type': 'application/json',
    'Accept-Language': 'th',
  },
  body: JSON.stringify({ code: roomCode, name: '冒烟机房', nameTh: 'ห้องทดสอบ' }),
});
check(created.response.status === 201, 'Admin room creation should return 201');
check(created.body.name === '冒烟机房' && created.body.nameTh === 'ห้องทดสอบ', 'Created room lost bilingual fields');

const removed = await request(`/api/rooms/${created.body.id}`, {
  method: 'DELETE',
  headers: { Authorization: `Bearer ${admin.body.accessToken}`, 'Accept-Language': 'zh' },
});
check(removed.response.status === 200, 'Admin room cleanup should return 200');

const root = await request('/');
check(root.response.status === 200 && root.contentType.includes('text/html'), 'Root HTML is not served');
const assetPath = root.body.match(/src="([^"]+\.js)"/)?.[1];
check(Boolean(assetPath), 'Built JavaScript asset path missing from HTML');
const asset = await request(assetPath);
check(asset.response.status === 200 && /javascript/.test(asset.contentType), 'Built JavaScript asset has wrong status or MIME type');

console.log(`Localized API smoke passed: ${assertions} assertions against ${baseUrl}`);
