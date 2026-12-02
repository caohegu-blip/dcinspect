import { randomUUID } from 'node:crypto';
import {
  HttpStatus,
  Inject,
  Injectable,
  OnModuleInit,
} from '@nestjs/common';
import { LocalizedHttpException } from '../../common/interfaces/localized-exception';
import { JwtService } from '@nestjs/jwt';
import { compare, hash } from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { LOCAL_DATABASE, type LocalDatabase } from '../../database/database';
import { checkItems, checkPlans, checkTemplates, rooms, seedRepairMarkers, users } from '../../database/schema';

export type LocalRole = 'admin' | 'inspector';

export interface LocalUser {
  id: string;
  username: string;
  name: string;
  nameTh?: string | null;
  employeeId: string;
  role: LocalRole;
}

export interface LoginResult {
  accessToken: string;
  user: LocalUser;
}

@Injectable()
export class AuthService implements OnModuleInit {
  constructor(
    @Inject(LOCAL_DATABASE) private readonly db: LocalDatabase,
    private readonly jwtService: JwtService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.ensureDefaultAccounts();
  }

  async createUser(input: LocalUser & { password: string }): Promise<LocalUser> {
    const existing = this.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.username, input.username))
      .get();
    if (existing) throw new LocalizedHttpException('errors.usernameExists', {}, HttpStatus.CONFLICT);

    this.db.insert(users).values({
      id: input.id,
      username: input.username,
      passwordHash: await hash(input.password, 12),
      name: input.name,
      nameTh: input.nameTh ?? null,
      employeeId: input.employeeId,
      role: input.role,
      enabled: true,
    }).run();
    return this.toLocalUser(input);
  }

  async ensureDefaultAccounts(): Promise<void> {
    // Backfill legacy nulls once; later nulls are intentional clears and must survive restarts.
    const repairId = 'bilingual-default-seeds-v2';
    const repairLegacy = !this.db.select().from(seedRepairMarkers).where(eq(seedRepairMarkers.id, repairId)).get();
    const defaults: Array<LocalUser & { password: string }> = [
      {
        id: '00000000-0000-4000-8000-000000000001',
        username: 'admin',
        password: 'Admin123!',
        name: '本地管理员',
        nameTh: 'ผู้ดูแลระบบท้องถิ่น',
        employeeId: 'LOCAL-ADMIN',
        role: 'admin',
      },
      {
        id: '00000000-0000-4000-8000-000000000002',
        username: 'inspector',
        password: 'Inspector123!',
        name: '本地巡检员',
        nameTh: 'ผู้ตรวจสอบท้องถิ่น',
        employeeId: 'LOCAL-INSPECTOR',
        role: 'inspector',
      },
    ];
    for (const user of defaults) {
      const existing = this.db.select({ id: users.id, nameTh: users.nameTh, createdAt: users.createdAt, updatedAt: users.updatedAt }).from(users).where(eq(users.username, user.username)).get();
      if (!existing) await this.createUser(user);
      else if (repairLegacy && existing.id === user.id && existing.createdAt === existing.updatedAt && !existing.nameTh) this.db.update(users).set({ nameTh: user.nameTh ?? null }).where(eq(users.id, existing.id)).run();
    }
    this.seedPatrolData(repairLegacy);
    this.db.insert(seedRepairMarkers).values({ id: repairId }).onConflictDoNothing().run();
  }

  private seedPatrolData(repairLegacy: boolean): void {
    const now = new Date().toISOString();
    const definitions = [
      ['ENV-01', '机房温湿度', '环境', '温度 18–27℃，湿度 40–60%', '观察仪表', 'อุณหภูมิและความชื้นห้องเซิร์ฟเวอร์'],
      ['ENV-02', '空调运行状态', '环境', '空调运行正常、无告警', '观察面板', 'สถานะการทำงานของเครื่องปรับอากาศ'],
      ['ENV-03', '漏水检测', '环境', '无漏水告警', '检查探头', 'ระบบตรวจจับน้ำรั่ว'],
      ['PWR-01', 'UPS 运行状态', '供配电', 'UPS 无告警，旁路正常', '观察面板', 'สถานะการทำงานของ UPS'],
      ['PWR-02', '配电柜状态', '供配电', '指示灯正常、无异味', '巡视检查', 'สถานะตู้จ่ายไฟฟ้า'],
      ['PWR-03', '电池组状态', '供配电', '电压正常、无鼓包', '巡视检查', 'สถานะแบตเตอรี่'],
      ['SEC-01', '门禁系统', '安防', '门禁可正常开闭', '测试门禁', 'ระบบควบคุมการเข้าออก'],
      ['SEC-02', '视频监控', '安防', '摄像头在线、画面清晰', '查看监控', 'กล้องวงจรปิด'],
      ['SEC-03', '消防设备', '安防', '无消防告警', '检查面板', 'อุปกรณ์ดับเพลิง'],
      ['NET-01', '核心交换机状态', '网络', '设备在线、无红灯', '观察面板', 'สถานะสวิตช์หลัก'],
      ['NET-02', '链路指示灯', '网络', '链路指示正常', '巡视检查', 'ไฟแสดงสถานะลิงก์'],
      ['NET-03', '机柜走线', '网络', '走线整齐，无松脱', '巡视检查', 'การจัดสายภายในตู้แร็ก'],
      ['SRV-01', '服务器运行状态', '服务器', '无硬件告警', '观察面板', 'สถานะเซิร์ฟเวอร์'],
      ['SRV-02', '存储设备状态', '服务器', '无硬件告警', '观察面板', 'สถานะอุปกรณ์จัดเก็บข้อมูล'],
      ['SRV-03', '机柜门锁', '服务器', '柜门关闭且上锁', '巡视检查', 'ล็อกประตูตู้แร็ก'],
      ['OPS-01', '巡检记录完整性', '运维', '上一轮记录完整', '检查记录', 'ความครบถ้วนของบันทึกตรวจสอบ'],
      ['OPS-02', '告警信息处理', '运维', '无未处理紧急告警', '检查系统', 'การจัดการแจ้งเตือน'],
      ['OPS-03', '卫生与障碍物', '运维', '通道畅通、环境整洁', '巡视检查', 'ความสะอาดและสิ่งกีดขวาง'],
      ['SAFE-01', '接地与静电防护', '安全', '接地标识完整', '巡视检查', 'ระบบต่อลงดินและป้องกันไฟฟ้าสถิต'],
      ['SAFE-02', '应急照明', '安全', '应急照明正常', '现场测试', 'ไฟฉุกเฉิน'],
    ];
    const categoryTh: Record<string, string> = { '环境': 'สภาพแวดล้อม', '供配电': 'ระบบจ่ายไฟ', '安防': 'ความปลอดภัย', '网络': 'เครือข่าย', '服务器': 'เซิร์ฟเวอร์', '运维': 'ปฏิบัติการ', '安全': 'ความปลอดภัย' };
    const instructionsTh: Record<string, [string, string]> = {
      'ENV-01': ['อุณหภูมิ 18–27℃ ความชื้น 40–60%', 'อ่านค่าจากเครื่องวัด'],
      'ENV-02': ['เครื่องปรับอากาศทำงานปกติ ไม่มีสัญญาณเตือน', 'ตรวจสอบแผงควบคุม'],
      'ENV-03': ['ไม่มีสัญญาณเตือนน้ำรั่ว', 'ตรวจสอบหัวตรวจจับน้ำรั่ว'],
      'PWR-01': ['UPS ไม่มีสัญญาณเตือน ระบบบายพาสทำงานปกติ', 'ตรวจสอบแผงแสดงผล UPS'],
      'PWR-02': ['ไฟแสดงสถานะปกติ ไม่มีกลิ่นผิดปกติ', 'เดินตรวจตู้จ่ายไฟ'],
      'PWR-03': ['แรงดันไฟฟ้าปกติ แบตเตอรี่ไม่บวม', 'เดินตรวจชุดแบตเตอรี่'],
      'SEC-01': ['ระบบควบคุมการเข้าออกเปิดและปิดได้ตามปกติ', 'ทดสอบการเปิดและปิดประตู'],
      'SEC-02': ['กล้องออนไลน์ ภาพคมชัด', 'ตรวจสอบภาพจากระบบกล้องวงจรปิด'],
      'SEC-03': ['ไม่มีสัญญาณเตือนอัคคีภัย', 'ตรวจสอบแผงควบคุมอัคคีภัย'],
      'NET-01': ['อุปกรณ์ออนไลน์ ไม่มีไฟเตือนสีแดง', 'ตรวจสอบแผงแสดงผลสวิตช์'],
      'NET-02': ['ไฟแสดงสถานะลิงก์ทำงานปกติ', 'เดินตรวจไฟแสดงสถานะลิงก์'],
      'NET-03': ['สายเคเบิลจัดเรียงเป็นระเบียบ ไม่มีสายหลุด', 'เดินตรวจสายภายในตู้แร็ก'],
      'SRV-01': ['ไม่มีสัญญาณเตือนฮาร์ดแวร์', 'ตรวจสอบแผงแสดงผลเซิร์ฟเวอร์'],
      'SRV-02': ['ไม่มีสัญญาณเตือนฮาร์ดแวร์', 'ตรวจสอบแผงแสดงผลอุปกรณ์จัดเก็บข้อมูล'],
      'SRV-03': ['ประตูตู้ปิดและล็อก', 'เดินตรวจประตูตู้แร็ก'],
      'OPS-01': ['บันทึกการตรวจสอบรอบก่อนครบถ้วน', 'ตรวจสอบบันทึกการตรวจสอบ'],
      'OPS-02': ['ไม่มีสัญญาณเตือนเร่งด่วนที่ยังไม่ได้จัดการ', 'ตรวจสอบระบบแจ้งเตือน'],
      'OPS-03': ['ทางเดินโล่ง สภาพแวดล้อมสะอาด', 'เดินตรวจพื้นที่'],
      'SAFE-01': ['ป้ายระบุจุดต่อลงดินครบถ้วน', 'เดินตรวจป้ายจุดต่อลงดิน'],
      'SAFE-02': ['ไฟฉุกเฉินทำงานปกติ', 'ทดสอบไฟฉุกเฉิน ณ จุดติดตั้ง'],
    };
    const itemIds = definitions.map((definition) => `10000000-0000-4000-8000-${String(definitions.indexOf(definition) + 1).padStart(12, '0')}`);
    definitions.forEach(([code, name, category, standard, method, nameTh], index) => {
      const existing = this.db.select().from(checkItems).where(eq(checkItems.id, itemIds[index])).get();
      const [standardTh, methodTh] = instructionsTh[code];
      const values = { nameTh, categoryTh: categoryTh[category], standardTh, methodTh };
      if (!existing) this.db.insert(checkItems).values({ id: itemIds[index], code, name, nameTh, category, categoryTh: values.categoryTh, standard, standardTh: values.standardTh, method, methodTh: values.methodTh, resultType: 'normal_abnormal', required: true, photoMode: index === 0 ? 'required' : 'none', photoCount: 1, exceptionLevel: index < 3 ? 'important' : 'normal', sort: index + 1, enabled: true, createdAt: now, updatedAt: now }).run();
      else if (repairLegacy) {
        const untouched = existing.createdAt === existing.updatedAt;
        this.db.update(checkItems).set({
          nameTh: existing.nameTh ?? (untouched ? values.nameTh : null),
          categoryTh: existing.categoryTh ?? (untouched ? values.categoryTh : null),
          standardTh: existing.standardTh === 'ตรวจสอบตามมาตรฐานที่กำหนด'
            ? (existing.standard === standard ? standardTh : null)
            : existing.standardTh ?? (untouched && existing.standard === standard ? values.standardTh : null),
          methodTh: existing.methodTh === 'ตรวจสอบหน้างาน'
            ? (existing.method === method ? methodTh : null)
            : existing.methodTh ?? (untouched && existing.method === method ? values.methodTh : null),
        }).where(eq(checkItems.id, existing.id)).run();
      }
    });
    const roomId = '20000000-0000-4000-8000-000000000001';
    const templateId = '30000000-0000-4000-8000-000000000001';
    const planId = '40000000-0000-4000-8000-000000000001';
    const room = this.db.select().from(rooms).where(eq(rooms.id, roomId)).get();
    if (!room) this.db.insert(rooms).values({ id: roomId, code: 'TH-DC-01', name: '泰国主机房', nameTh: 'ห้องเซิร์ฟเวอร์หลักประเทศไทย', address: '泰国曼谷', addressTh: 'กรุงเทพมหานคร ประเทศไทย', enabled: true, createdAt: now, updatedAt: now }).run();
    else if (repairLegacy && room.createdAt === room.updatedAt) this.db.update(rooms).set({ nameTh: room.nameTh ?? 'ห้องเซิร์ฟเวอร์หลักประเทศไทย', addressTh: room.addressTh ?? 'กรุงเทพมหานคร ประเทศไทย' }).where(eq(rooms.id, roomId)).run();
    const template = this.db.select().from(checkTemplates).where(eq(checkTemplates.id, templateId)).get();
    if (!template) this.db.insert(checkTemplates).values({ id: templateId, name: '标准机房日常巡检', nameTh: 'แบบตรวจสอบห้องเซิร์ฟเวอร์ประจำวันมาตรฐาน', description: '本地初始化模板', descriptionTh: 'เทมเพลตเริ่มต้นสำหรับการตรวจสอบประจำวัน', itemIds, enabled: true, createdAt: now, updatedAt: now }).run();
    else if (repairLegacy && template.createdAt === template.updatedAt) this.db.update(checkTemplates).set({ nameTh: template.nameTh ?? 'แบบตรวจสอบห้องเซิร์ฟเวอร์ประจำวันมาตรฐาน', descriptionTh: template.descriptionTh ?? 'เทมเพลตเริ่มต้นสำหรับการตรวจสอบประจำวัน' }).where(eq(checkTemplates.id, templateId)).run();
    const plan = this.db.select().from(checkPlans).where(eq(checkPlans.id, planId)).get();
    if (!plan) this.db.insert(checkPlans).values({ id: planId, name: '每日机房巡检', nameTh: 'การตรวจสอบห้องเซิร์ฟเวอร์ประจำวัน', templateId, executorId: '00000000-0000-4000-8000-000000000002', executorName: '本地巡检员', executorNameTh: 'ผู้ตรวจสอบท้องถิ่น', deadlineHours: 2, enabled: true, roomIds: [roomId], cronExpression: '0 9 * * *', createdAt: now, updatedAt: now }).run();
    else if (repairLegacy && plan.createdAt === plan.updatedAt) this.db.update(checkPlans).set({ nameTh: plan.nameTh ?? 'การตรวจสอบห้องเซิร์ฟเวอร์ประจำวัน', executorNameTh: plan.executorNameTh ?? 'ผู้ตรวจสอบท้องถิ่น' }).where(eq(checkPlans.id, planId)).run();
  }

  async login(username: string, password: string): Promise<LoginResult> {
    const record = this.db
      .select()
      .from(users)
      .where(eq(users.username, username.trim()))
      .get();
    if (!record || !record.enabled || !(await compare(password, record.passwordHash))) {
      throw new LocalizedHttpException('errors.authFailed', {}, HttpStatus.UNAUTHORIZED);
    }

    const user = this.toLocalUser(record);
    return {
      user,
      accessToken: await this.jwtService.signAsync({
        sub: user.id,
        username: user.username,
        name: user.name,
        nameTh: user.nameTh,
        employeeId: user.employeeId,
        role: user.role,
      }),
    };
  }

  async getCurrentUser(id: string): Promise<LocalUser> {
    const record = this.db.select().from(users).where(eq(users.id, id)).get();
    if (!record || !record.enabled) throw new LocalizedHttpException('errors.authInactive', {}, HttpStatus.UNAUTHORIZED);
    return this.toLocalUser(record);
  }

  async listUsers(): Promise<LocalUser[]> {
    return this.db.select().from(users).where(eq(users.enabled, true)).all().map((user) => this.toLocalUser(user));
  }

  private toLocalUser(user: Omit<Pick<typeof users.$inferSelect, 'id' | 'username' | 'name' | 'nameTh' | 'employeeId' | 'role'>, 'nameTh'> & { nameTh?: string | null }): LocalUser {
    return {
      id: user.id,
      username: user.username,
      name: user.name,
      nameTh: user.nameTh,
      employeeId: user.employeeId,
      role: user.role as LocalRole,
    };
  }
}
