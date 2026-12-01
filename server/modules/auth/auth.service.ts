import { randomUUID } from 'node:crypto';
import {
  ConflictException,
  Inject,
  Injectable,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { compare, hash } from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { LOCAL_DATABASE, type LocalDatabase } from '../../database/database';
import { checkItems, checkPlans, checkTemplates, rooms, users } from '../../database/schema';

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
    if (existing) throw new ConflictException('用户名已存在');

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
      const existing = this.db.select({ id: users.id, nameTh: users.nameTh }).from(users).where(eq(users.username, user.username)).get();
      if (!existing) await this.createUser(user);
      else if (!existing.nameTh) this.db.update(users).set({ nameTh: user.nameTh ?? null }).where(eq(users.id, existing.id)).run();
    }
    this.seedPatrolData();
  }

  private seedPatrolData(): void {
    const existing = this.db.select({ id: checkItems.id }).from(checkItems).limit(1).get();
    if (existing) {
      const names = ['อุณหภูมิและความชื้นห้องเซิร์ฟเวอร์', 'สถานะการทำงานของเครื่องปรับอากาศ', 'ระบบตรวจจับน้ำรั่ว', 'สถานะการทำงานของ UPS', 'สถานะตู้จ่ายไฟฟ้า', 'สถานะแบตเตอรี่', 'ระบบควบคุมการเข้าออก', 'กล้องวงจรปิด', 'อุปกรณ์ดับเพลิง', 'สถานะสวิตช์หลัก', 'ไฟแสดงสถานะลิงก์', 'การจัดสายภายในตู้แร็ก', 'สถานะเซิร์ฟเวอร์', 'สถานะอุปกรณ์จัดเก็บข้อมูล', 'ล็อกประตูตู้แร็ก', 'ความครบถ้วนของบันทึกตรวจสอบ', 'การจัดการแจ้งเตือน', 'ความสะอาดและสิ่งกีดขวาง', 'ระบบต่อลงดินและป้องกันไฟฟ้าสถิต', 'ไฟฉุกเฉิน'];
      this.db.select().from(checkItems).all().filter((item) => item.id.startsWith('10000000-0000-4000-8000-')).slice(0, names.length).forEach((item, index) => { if (!item.nameTh) this.db.update(checkItems).set({ nameTh: names[index] }).where(eq(checkItems.id, item.id)).run(); });
      return;
    }
    const now = new Date().toISOString();
    const definitions = [
      ['ENV-01', '机房温湿度', '环境', '温度 18–27℃，湿度 40–60%', '观察仪表'],
      ['ENV-02', '空调运行状态', '环境', '空调运行正常、无告警', '观察面板'],
      ['ENV-03', '漏水检测', '环境', '无漏水告警', '检查探头'],
      ['PWR-01', 'UPS 运行状态', '供配电', 'UPS 无告警，旁路正常', '观察面板'],
      ['PWR-02', '配电柜状态', '供配电', '指示灯正常、无异味', '巡视检查'],
      ['PWR-03', '电池组状态', '供配电', '电压正常、无鼓包', '巡视检查'],
      ['SEC-01', '门禁系统', '安防', '门禁可正常开闭', '测试门禁'],
      ['SEC-02', '视频监控', '安防', '摄像头在线、画面清晰', '查看监控'],
      ['SEC-03', '消防设备', '安防', '无消防告警', '检查面板'],
      ['NET-01', '核心交换机状态', '网络', '设备在线、无红灯', '观察面板'],
      ['NET-02', '链路指示灯', '网络', '链路指示正常', '巡视检查'],
      ['NET-03', '机柜走线', '网络', '走线整齐，无松脱', '巡视检查'],
      ['SRV-01', '服务器运行状态', '服务器', '无硬件告警', '观察面板'],
      ['SRV-02', '存储设备状态', '服务器', '无硬件告警', '观察面板'],
      ['SRV-03', '机柜门锁', '服务器', '柜门关闭且上锁', '巡视检查'],
      ['OPS-01', '巡检记录完整性', '运维', '上一轮记录完整', '检查记录'],
      ['OPS-02', '告警信息处理', '运维', '无未处理紧急告警', '检查系统'],
      ['OPS-03', '卫生与障碍物', '运维', '通道畅通、环境整洁', '巡视检查'],
      ['SAFE-01', '接地与静电防护', '安全', '接地标识完整', '巡视检查'],
      ['SAFE-02', '应急照明', '安全', '应急照明正常', '现场测试'],
    ];
    const itemIds = definitions.map((_, index) => `10000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`);
    const thaiNames = ['อุณหภูมิและความชื้นห้องเซิร์ฟเวอร์', 'สถานะการทำงานของเครื่องปรับอากาศ', 'ระบบตรวจจับน้ำรั่ว', 'สถานะการทำงานของ UPS', 'สถานะตู้จ่ายไฟฟ้า', 'สถานะแบตเตอรี่', 'ระบบควบคุมการเข้าออก', 'กล้องวงจรปิด', 'อุปกรณ์ดับเพลิง', 'สถานะสวิตช์หลัก', 'ไฟแสดงสถานะลิงก์', 'การจัดสายภายในตู้แร็ก', 'สถานะเซิร์ฟเวอร์', 'สถานะอุปกรณ์จัดเก็บข้อมูล', 'ล็อกประตูตู้แร็ก', 'ความครบถ้วนของบันทึกตรวจสอบ', 'การจัดการแจ้งเตือน', 'ความสะอาดและสิ่งกีดขวาง', 'ระบบต่อลงดินและป้องกันไฟฟ้าสถิต', 'ไฟฉุกเฉิน'];
    const thaiCategories: Record<string, string> = { '环境': 'สภาพแวดล้อม', '供配电': 'ระบบจ่ายไฟ', '安防': 'ความปลอดภัย', '网络': 'เครือข่าย', '服务器': 'เซิร์ฟเวอร์', '运维': 'ปฏิบัติการ', '安全': 'ความปลอดภัย' };
    this.db.insert(checkItems).values(definitions.map(([code, name, category, standard, method], index) => ({
      id: itemIds[index], code, name, nameTh: thaiNames[index], category, categoryTh: thaiCategories[category], standard, standardTh: 'ตรวจสอบตามมาตรฐานที่กำหนด', method, methodTh: 'ตรวจสอบหน้างาน', resultType: 'normal_abnormal', required: true,
      photoMode: index === 0 ? 'required' : 'none', photoCount: 1, exceptionLevel: index < 3 ? 'important' : 'normal', sort: index + 1, enabled: true, createdAt: now, updatedAt: now,
    }))).run();
    const roomId = '20000000-0000-4000-8000-000000000001';
    const templateId = '30000000-0000-4000-8000-000000000001';
    this.db.insert(rooms).values({ id: roomId, code: 'TH-DC-01', name: '泰国主机房', nameTh: 'ห้องเซิร์ฟเวอร์หลักประเทศไทย', address: '泰国曼谷', addressTh: 'กรุงเทพมหานคร ประเทศไทย', enabled: true, createdAt: now, updatedAt: now }).run();
    this.db.insert(checkTemplates).values({ id: templateId, name: '标准机房日常巡检', nameTh: 'แบบตรวจสอบห้องเซิร์ฟเวอร์ประจำวันมาตรฐาน', description: '本地初始化模板', descriptionTh: 'เทมเพลตเริ่มต้นสำหรับการตรวจสอบประจำวัน', itemIds, enabled: true, createdAt: now, updatedAt: now }).run();
    this.db.insert(checkPlans).values({ id: '40000000-0000-4000-8000-000000000001', name: '每日机房巡检', nameTh: 'การตรวจสอบห้องเซิร์ฟเวอร์ประจำวัน', templateId, executorId: '00000000-0000-4000-8000-000000000002', executorName: '本地巡检员', executorNameTh: 'ผู้ตรวจสอบท้องถิ่น', deadlineHours: 2, enabled: true, roomIds: [roomId], cronExpression: '0 9 * * *', createdAt: now, updatedAt: now }).run();
  }

  async login(username: string, password: string): Promise<LoginResult> {
    const record = this.db
      .select()
      .from(users)
      .where(eq(users.username, username.trim()))
      .get();
    if (!record || !record.enabled || !(await compare(password, record.passwordHash))) {
      throw new UnauthorizedException('用户名或密码错误');
    }

    const user = this.toLocalUser(record);
    return {
      user,
      accessToken: await this.jwtService.signAsync({
        sub: user.id,
        username: user.username,
        name: user.name,
        employeeId: user.employeeId,
        role: user.role,
      }),
    };
  }

  async getCurrentUser(id: string): Promise<LocalUser> {
    const record = this.db.select().from(users).where(eq(users.id, id)).get();
    if (!record || !record.enabled) throw new UnauthorizedException('登录状态已失效');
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
