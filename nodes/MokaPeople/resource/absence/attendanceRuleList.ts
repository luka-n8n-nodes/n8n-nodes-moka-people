import { IDataObject, INodeProperties, NodeOperationError } from 'n8n-workflow';
import { ResourceOperations } from '../../../help/type/IResource';
import { mokaRequest } from '../../../help/utils/MokaRequest';
import { parseListField } from '../../../help/utils/fieldParsers';
import { proxyOption, readRequestOptions, timeoutOption } from '../../../help/utils/sharedOptions';

/**
 * 查询考勤规则信息列表接口
 * 接口路径：POST /v2/absence/attendance/ruleInfoList
 * 文档：https://people.mokahr.com/docs/api/view/v1.html#-232
 *
 * 请求频率：30次/秒/企业，1200次/分钟/企业
 * 数据源：考勤组信息查询
 * 响应：data 直接为考勤规则信息数组（无分页）
 */

const PATH = '/v2/absence/attendance/ruleInfoList';

const filterFields: INodeProperties[] = [
	{
		displayName: '考勤规则 ID 列表 (ruleList)',
		name: 'ruleList',
		type: 'string',
		default: '',
		required: true,
		placeholder: '101,102,103 或 [101,102,103]',
		description: 'Array（必填），考勤规则 ID 列表，支持 JSON 数组或逗号分隔',
	},
	{
		displayName: '返回员工标识类型 (uniqueIdentifierType)',
		name: 'uniqueIdentifierType',
		type: 'options',
		default: '',
		description: '返回员工时需要的员工唯一标识类型；不指定时默认按员工 ID 返回',
		options: [
			{ name: '0 - 员工 ID', value: 0 },
			{ name: '1 - 员工邮箱', value: 1 },
			{ name: '2 - 员工编号', value: 2 },
			{ name: '3 - 钉钉员工 ID', value: 3 },
			{ name: '4 - 飞书员工 ID', value: 4 },
			{ name: '5 - 微信员工 ID', value: 5 },
			{ name: '不指定 (默认员工 ID)', value: '' },
		],
	},
];

const operation: ResourceOperations = {
	name: '查询考勤规则信息列表',
	value: 'attendanceRuleList',
	description:
		'根据考勤规则 ID 列表查询考勤规则详细信息 (POST /v2/absence/attendance/ruleInfoList)',
	action: '查询考勤规则信息列表',
	order: 120,
	options: [
		{
			displayName:
				'考勤规则信息列表查询接口，根据考勤规则 ID 列表查询考勤规则详情（无分页，限频 30 次/秒）。详细文档请参考：' +
				'<a href="https://people.mokahr.com/docs/api/view/v1.html#-232" target="_blank">' +
				'https://people.mokahr.com/docs/api/view/v1.html#-232</a>',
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
				'在 Moka People 后台「设置」→「对外接口设置」中为「考勤组信息查询」数据源配置的接口编码',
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

		const ruleList = parseListField(this.getNodeParameter('ruleList', index, ''), true);
		const uniqueIdentifierType = this.getNodeParameter('uniqueIdentifierType', index, '') as
			| string
			| number;

		if (!ruleList || ruleList.length === 0) {
			throw new NodeOperationError(this.getNode(), '缺少必填参数：考勤规则 ID 列表 (ruleList)', {
				itemIndex: index,
			});
		}

		const body: IDataObject = {
			ruleList,
		};
		if (typeof uniqueIdentifierType === 'number') {
			body.uniqueIdentifierType = uniqueIdentifierType;
		}

		const data = await mokaRequest(this, {
			method: 'POST',
			path: PATH,
			body,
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
