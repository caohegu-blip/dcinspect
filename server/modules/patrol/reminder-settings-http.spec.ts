import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { AppModule } from '../../app.module';
import { validationExceptionFactory } from '../../common/validation';
import { AuthService } from '../auth/auth.service';
import { LOCAL_DATABASE, type LocalDatabase } from '../../database/database';
import { FeishuTaskReminderService } from './task-reminders.service';

const hook = 'https://open.feishu.cn/open-apis/bot/v2/hook/00000000-0000-0000-0000-000000000000';
const url = 'https://inspection.example.invalid';

describe('admin reminder settings HTTP API', () => {
  let app: INestApplication;
  let db: LocalDatabase;
  let directory: string;
  let admin: string;
  let inspector: string;
  const oldData = process.env.DCINSPECT_DATA_DIR;
  const oldHook = process.env.FEISHU_TASK_WEBHOOK_URL;
  const oldUrl = process.env.DCINSPECT_PUBLIC_URL;

  beforeAll(async () => {
    directory = mkdtempSync(join(tmpdir(), 'dcinspect-reminder-settings-'));
    process.env.DCINSPECT_DATA_DIR = directory;
    delete process.env.FEISHU_TASK_WEBHOOK_URL;
    delete process.env.DCINSPECT_PUBLIC_URL;
    app = await NestFactory.create(AppModule, { logger: false });
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, exceptionFactory: validationExceptionFactory }));
    await app.init();
    db = app.get(LOCAL_DATABASE);
    const auth = app.get(AuthService);
    await auth.createUser({ id: randomUUID(), username: 'config-admin', password: 'AdminConfig#2026', name: '管理员', nameTh: null, employeeId: 'ADMIN-1', role: 'admin' });
    await auth.createUser({ id: randomUUID(), username: 'config-inspector', password: 'InspectorConfig#2026', name: '巡检员', nameTh: null, employeeId: 'INS-1', role: 'inspector' });
    admin = (await request(app.getHttpServer()).post('/api/auth/login').send({ username: 'config-admin', password: 'AdminConfig#2026' })).body.accessToken as string;
    inspector = (await request(app.getHttpServer()).post('/api/auth/login').send({ username: 'config-inspector', password: 'InspectorConfig#2026' })).body.accessToken as string;
  });
  afterAll(async () => {
    vi.unstubAllGlobals();
    if (app) await app.close();
    if (db) db.$client.close();
    if (directory) rmSync(directory, { recursive: true, force: true });
    if (oldData === undefined) delete process.env.DCINSPECT_DATA_DIR; else process.env.DCINSPECT_DATA_DIR = oldData;
    if (oldHook === undefined) delete process.env.FEISHU_TASK_WEBHOOK_URL; else process.env.FEISHU_TASK_WEBHOOK_URL = oldHook;
    if (oldUrl === undefined) delete process.env.DCINSPECT_PUBLIC_URL; else process.env.DCINSPECT_PUBLIC_URL = oldUrl;
  });

  it('denies inspectors and unauthenticated callers for every settings operation', async () => {
    for (const [method, endpoint] of [['get', '/api/reminder-settings'], ['put', '/api/reminder-settings'], ['post', '/api/reminder-settings/test']] as const) {
      expect((await request(app.getHttpServer())[method](endpoint).set('Authorization', `Bearer ${inspector}`)).status).toBe(403);
      expect((await request(app.getHttpServer())[method](endpoint)).status).toBe(401);
    }
  });

  it('saves settings without returning the webhook and persists disable across restart', async () => {
    const save = await request(app.getHttpServer()).put('/api/reminder-settings').set('Authorization', `Bearer ${admin}`).send({ enabled: true, webhook: hook, publicUrl: url });
    expect(save.status).toBe(200);
    expect(save.body).toMatchObject({ enabled: true, configured: true, webhookConfigured: true, source: 'page', publicUrl: url });
    expect(JSON.stringify(save.body)).not.toContain(hook);
    const read = await request(app.getHttpServer()).get('/api/reminder-settings').set('Authorization', `Bearer ${admin}`);
    expect(JSON.stringify(read.body)).not.toContain(hook);
    expect(read.body.source).toBe('page');
    const worker = app.get(FeishuTaskReminderService);
    expect(worker.enabled).toBe(true);
    const disabled = await request(app.getHttpServer()).put('/api/reminder-settings').set('Authorization', `Bearer ${admin}`).send({ enabled: false, publicUrl: url });
    expect(disabled.body).toMatchObject({ enabled: false, configured: true, source: 'page' });
    expect(worker.enabled).toBe(false);
    expect(new FeishuTaskReminderService(db).enabled).toBe(false);
    const sendWhileDisabled = vi.fn().mockResolvedValue(new Response('{"code":0}', { status: 200 }));
    vi.stubGlobal('fetch', sendWhileDisabled);
    const test = await request(app.getHttpServer()).post('/api/reminder-settings/test').set('Authorization', `Bearer ${admin}`);
    expect(test.status).toBe(201);
    expect(sendWhileDisabled).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it('replaces the secret only when a new webhook is supplied and never leaks it on errors', async () => {
    const bad = await request(app.getHttpServer()).put('/api/reminder-settings').set('Authorization', `Bearer ${admin}`).send({ enabled: true, webhook: 'https://evil.invalid/secret', publicUrl: url });
    expect(bad.status).toBe(400);
    expect(JSON.stringify(bad.body)).not.toContain('evil.invalid');
    const saved = await request(app.getHttpServer()).put('/api/reminder-settings').set('Authorization', `Bearer ${admin}`).send({ enabled: true, publicUrl: 'https://new.example.invalid', webhook: '' });
    expect(saved.body).toMatchObject({ enabled: true, publicUrl: 'https://new.example.invalid', webhookConfigured: true });
    expect(JSON.stringify(saved.body)).not.toContain(hook);
  });

  it('sends only an admin-initiated test card with no user mention or task', async () => {
    const send = vi.fn().mockResolvedValue(new Response('{"code":0,"msg":"success"}', { status: 200 }));
    vi.stubGlobal('fetch', send);
    const response = await request(app.getHttpServer()).post('/api/reminder-settings/test').set('Authorization', `Bearer ${admin}`);
    expect(response.status).toBe(201);
    expect(response.body).toEqual({ sent: true });
    const [destination, options] = send.mock.calls[0] as [string, RequestInit];
    expect(destination).toBe(hook);
    expect(options.method).toBe('POST');
    expect(options.redirect).toBe('error');
    expect(String(options.body)).toContain('测试');
    expect(String(options.body)).not.toContain('<at id=');
    expect(String(options.body)).not.toContain('/tasks/');
    send.mockResolvedValueOnce(new Response('{"code":19001,"msg":"upstream secret"}', { status: 200 }));
    const failure = await request(app.getHttpServer()).post('/api/reminder-settings/test').set('Authorization', `Bearer ${admin}`);
    expect(failure.status).toBe(502);
    expect(JSON.stringify(failure.body)).not.toContain('upstream secret');
    expect(JSON.stringify(failure.body)).not.toContain(hook);
  });
});
