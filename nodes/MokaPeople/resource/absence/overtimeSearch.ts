import { IDataObject, INodeProperties } from 'n8n-workflow';
import { ResourceOperations } from '../../../help/type/IResource';
import { mokaRequest } from '../../../help/utils/MokaRequest';
import { parseListField } from '../../../help/utils/fieldParsers';
import { fetchPageNumPaginated, IPageNumResponse } from '../../../help/utils/pagination';
import {
	batchingOption,
	paginationOptions,
	proxyOption,
	readBatchConfig,
	readRequestOptions,
	timeoutOption,
} from '../../../help/utils/sharedOptions';

/**
 * 加班信息数据接口
 * 接口路径：POST /v1/absence/work/overtime/search
 * 文档：https://people.mokahr.com/docs/api/view/v1.html#-173
 *
 * 请求频率：3次/秒/企业, 60次/分钟/企业
 * 数据源：员工加班信息
 */

const PATH = '/v1/absence/work/overtime/search';
const AUTO_PAGE_SIZE = 200;

const filterFields: INodeProperties[] = [
	{
		displayName: '员工 ID 列表 (employeeIdList)',
		name: 'employeeIdList',
		type: 'string',
		default: '',
		placeholder: '1001,1002 或 [1001,1002]',
		description: 'Array&lt;Long&gt;，员工 ID 列表，支持 JSON 数组或逗号分隔',
	},
	{
		displayName: '加班开始日期 (startTime)',
		name: 'startTime',
		type: 'string',
		default: '',
		placeholder: '2024-01-01',
		description: '加班时间查询开始时间，格式：yyyy-MM-dd',
	},
	{
		displayName: '加班结束日期 (endTime)',
		name: 'endTime',
		type: 'string',
		default: '',
		placeholder: '2024-01-31',
		description: '加班时间查询结束时间，格式：yyyy-MM-dd',
	},
	{
		displayName: '补偿方式 (compensateType)',
		name: 'compensateType',
		type: 'options',
		default: '',
		description: '加班补偿方式过滤；不指定时不传入请求体',
		options: [
			{ name: '不指定 (返回全部)', value: '' },
			{ name: '加班费 (1)', value: 1 },
			{ name: '调休假 (2)', value: 2 },
		],
	},
	{
		displayName: '加班类型 (overtimeType)',
		name: 'overtimeType',
		type: 'options',
		default: '',
		description: '加班类型过滤；不指定时不传入请求体',
		options: [
			{ name: '不指定 (返回全部)', value: '' },
			{ name: '工作日加班 (1)', value: 1 },
			{ name: '公休日加班 (2)', value: 2 },
			{ name: '节假日加班 (3)', value: 3 },
		],
	},
	{
		displayName: '审核状态 (flowStatus)',
		name: 'flowStatus',
		type: 'multiOptions',
		default: [],
		description: '审核状态多选；留空时不传入请求体',
		options: [
			{ name: '审批中 (1)', value: 1 },
			{ name: '通过 (2)', value: 2 },
			{ name: '驳回 (3)', value: 3 },
			{ name: '撤回 (4)', value: 4 },
		],
	},
];

const operation: ResourceOperations = {
	name: '加班信息数据',
	value: 'overtimeSearch',
	description: '查询员工加班记录信息 (POST /v1/absence/work/overtime/search)',
	action: '查询加班信息数据',
	order: 30,
	options: [
		{
			displayName:
				'员工加班信息查询接口，支持条件查询及分页（限频 3 次/秒）。详细文档请参考：' +
				'<a href="https://people.mokahr.com/docs/api/view/v1.html#-173" target="_blank">' +
				'https://people.mokahr.com/docs/api/view/v1.html#-173</a>',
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
				'在 Moka People 后台「设置」→「对外接口设置」中为「员工加班信息」数据源配置的接口编码',
		},
		paginationOptions.returnAll,
		paginationOptions.limit(200),
		...filterFields,
		{
			displayName: 'Options',
			name: 'options',
			type: 'collection',
			placeholder: 'Add Option',
			default: {},
			options: [
				timeoutOption(),
				proxyOption,
				batchingOption({ showWhen: { '/returnAll': [true] } }),
			],
		},
	],
	call: async function (index) {
		const returnAll = this.getNodeParameter('returnAll', index, false) as boolean;
		const limit = this.getNodeParameter('limit', index, 50) as number;
		const apiCode = (this.getNodeParameter('apiCode', index, '') as string).trim();
		const { timeout, proxy } = readRequestOptions.call(this, index);
		const batchConfig = readBatchConfig.call(this, index);

		const employeeIdList = parseListField(this.getNodeParameter('employeeIdList', index, ''), true);
		const startTime = (this.getNodeParameter('startTime', index, '') as string).trim();
		const endTime = (this.getNodeParameter('endTime', index, '') as string).trim();
		const compensateType = this.getNodeParameter('compensateType', index, '') as string | number;
		const overtimeType = this.getNodeParameter('overtimeType', index, '') as string | number;
		const flowStatus = this.getNodeParameter('flowStatus', index, []) as number[];

		const filterBody: IDataObject = {};
		if (employeeIdList && employeeIdList.length > 0) filterBody.employeeIdList = employeeIdList;
		if (startTime) filterBody.startTime = startTime;
		if (endTime) filterBody.endTime = endTime;
		if (typeof compensateType === 'number') filterBody.compensateType = compensateType;
		if (typeof overtimeType === 'number') filterBody.overtimeType = overtimeType;
		if (Array.isArray(flowStatus) && flowStatus.length > 0) filterBody.flowStatus = flowStatus;

		return fetchPageNumPaginated<IPageNumResponse>({
			returnAll,
			limit,
			autoPageSize: AUTO_PAGE_SIZE,
			batchConfig,
			requestPage: async (pageSize, pageNum) => {
				const data = await mokaRequest(this, {
					method: 'POST',
					path: PATH,
					body: { ...filterBody, pageSize, pageNum },
					apiCode,
					itemIndex: index,
					timeout,
					proxy,
				});
				return data as unknown as IPageNumResponse;
			},
		});
	},
};

export default operation;
