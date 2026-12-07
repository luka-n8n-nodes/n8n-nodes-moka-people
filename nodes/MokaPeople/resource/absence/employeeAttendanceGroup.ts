import { IDataObject, INodeProperties, NodeOperationError } from 'n8n-workflow';
import { ResourceOperations } from '../../../help/type/IResource';
import { mokaRequest } from '../../../help/utils/MokaRequest';
import { parseListField } from '../../../help/utils/fieldParsers';
import { proxyOption, readRequestOptions, timeoutOption } from '../../../help/utils/sharedOptions';

/**
 * 获取员工考勤组信息接口
 * 接口路径：POST /v2/absence/attendance/employeeSimpleRuleInfoList
 * 文档：https://people.mokahr.com/docs/api/view/v1.html#-234
 *
 * 请求频率：30次/秒/企业，1200次/分钟/企业
 * 数据源：员工考勤组信息查询
 * 响应：data 直接为员工考勤组信息数组（无分页）
 */

const PATH = '/v2/absence/attendance/employeeSimpleRuleInfoList';

const filterFields: INodeProperties[] = [
	{
		displayName: '开始日期 (startDate)',
		name: 'startDate',
		type: 'string',
		default: '',
		required: true,
		placeholder: '2024-01-01',
		description: '开始日期（必填），格式：yyyy-MM-dd',
	},
	{
		displayName: '结束日期 (endDate)',
		name: 'endDate',
		type: 'string',
		default: '',
		required: true,
		placeholder: '2024-01-31',
		description: '结束日期（必填），格式：yyyy-MM-dd',
	},
	{
		displayName: '员工标识类型 (uniqueIdentifierType)',
		name: 'uniqueIdentifierType',
		type: 'options',
		default: 0,
		required: true,
		description: '员工唯一标识类型（必填，默认 0：员工 ID）',
		options: [
			{ name: '员工 ID (0)', value: 0 },
			{ name: '公司邮箱 (1)', value: 1 },
			{ name: '员工工号 (2)', value: 2 },
			{ name: '钉钉 UserID (3)', value: 3 },
			{ name: '飞书 UserID (4)', value: 4 },
			{ name: '微信 UserID 明文 (5)', value: 5 },
		],
	},
	{
		displayName: '员工唯一标识列表 (employeeUniqueIdentifierList)',
		name: 'employeeUniqueIdentifierList',
		type: 'string',
		default: '',
		required: true,
		placeholder: '123456,test@company.com,EMP001 或 ["123456","EMP001"]',
		description: 'Array（必填），员工唯一标识列表，支持 JSON 数组或逗号分隔',
	},
];

const operation: ResourceOperations = {
	name: '获取员工考勤组信息',
	value: 'employeeAttendanceGroup',
	description: '查询员工所在考勤组信息 (POST /v2/absence/attendance/employeeSimpleRuleInfoList)',
	action: '获取员工考勤组信息',
	order: 110,
	options: [
		{
			displayName:
				'员工考勤组信息查询接口，可查询最近半年的员工所属考勤组信息（无分页，限频 30 次/秒）。详细文档请参考：' +
				'<a href="https://people.mokahr.com/docs/api/view/v1.html#-234" target="_blank">' +
				'https://people.mokahr.com/docs/api/view/v1.html#-234</a>',
			name: 'noticeDoc',
			type: 'notice',
			default: '',
		},
		{
			displayName: '接口编码 (apiCode)',
			name: 'apiCode',
			type: 'string',
			default: '',
			required: true,
			description:
				'在 Moka People 后台「设置」→「对外接口设置」中为「员工考勤组信息查询」数据源配置的接口编码',
		},
		...filterFields,
		{
			displayName: 'Options',
			name: 'options',
			type: 'collection',
			placeholder: 'Add Option',
			default: {},
			options: [timeoutOption(), proxyOption],
		},
	],
	call: async function (index) {
		const apiCode = (this.getNodeParameter('apiCode', index, '') as string).trim();
		const { timeout, proxy } = readRequestOptions.call(this, index);

		const startDate = (this.getNodeParameter('startDate', index, '') as string).trim();
		const endDate = (this.getNodeParameter('endDate', index, '') as string).trim();
		const uniqueIdentifierType = Number(this.getNodeParameter('uniqueIdentifierType', index, 0));
		const employeeUniqueIdentifierList = parseListField(
			this.getNodeParameter('employeeUniqueIdentifierList', index, ''),
			false,
		);

		if (!startDate || !endDate) {
			throw new NodeOperationError(
				this.getNode(),
				'缺少必填参数：开始日期 (startDate) 与结束日期 (endDate)',
				{ itemIndex: index },
			);
		}
		if (!employeeUniqueIdentifierList || employeeUniqueIdentifierList.length === 0) {
			throw new NodeOperationError(
				this.getNode(),
				'缺少必填参数：员工唯一标识列表 (employeeUniqueIdentifierList)',
				{ itemIndex: index },
			);
		}

		const data = await mokaRequest(this, {
			method: 'POST',
			path: PATH,
			body: {
				startDate,
				endDate,
				employeeUniqueIdentifierList,
				uniqueIdentifierType,
			},
			apiCode,
			itemIndex: index,
			timeout,
			proxy,
		});

		if (Array.isArray(data)) {
			return data as IDataObject[];
		}
		if (data && typeof data === 'object') {
			return data as IDataObject;
		}
		return { data } as IDataObject;
	},
};

export default operation;
