import { ResourceOptions } from '../../help/type/IResource';

/**
 * 假勤接口资源定义
 *
 * 对应 Moka People API → HCM 假勤相关接口（打卡、考勤、加班、出差、外出、请假、班次、排班、日报、月报、考勤组与规则）。
 */
const resource: ResourceOptions = {
	name: '假勤接口',
	value: 'absence',
	description: 'Moka People 假勤相关接口',
	order: 40,
};

export default resource;
