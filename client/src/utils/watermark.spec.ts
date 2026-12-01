import { describe, expect, it } from 'vitest';
import { buildWatermarkLines } from './watermark';

describe('watermark labels', () => {
  const at = new Date('2026-12-01T03:04:05.000Z');

  it('builds Chinese labels and weekday', () => {
    expect(buildWatermarkLines({ inspector: '张三-E001', coords: null }, 'zh', at)).toEqual([
      '点检人：张三-E001',
      '时间：2026-12-01 10:04:05 星期二',
      '位置：未获取定位',
    ]);
  });

  it('builds Thai labels and Thai weekday', () => {
    expect(buildWatermarkLines({ inspector: 'สมชาย-E001', coords: '13.7, 100.5' }, 'th', at)).toEqual([
      'ผู้ตรวจสอบ: สมชาย-E001',
      'เวลา: 01/12/2569 10:04:05 วันอังคาร',
      'ตำแหน่ง: 13.7, 100.5',
    ]);
  });
});
