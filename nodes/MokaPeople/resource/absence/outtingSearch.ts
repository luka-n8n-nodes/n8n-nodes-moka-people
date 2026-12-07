import { IDataObject, INodeProperties, NodeOperationError } from 'n8n-workflow';
import { ResourceOperations } from '../../../help/type/IResource';
import { mokaRequest } from '../../../help/utils/MokaRequest';
import { parseListField, parseOptionalLong } from '../../../help/utils/fieldParsers';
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
 * 外出信息数据接口
 * 接口路径：POST /v1/absence/outting/search
 * 文档：https://people.mokahr.com/docs/api/view/v1.html#-186
 *
 * 请求频率：3次/秒/企业, 60次/分钟/企业
 * 数据源：员工外出信息
 */

const PATH = '/v1/absence/outting/search';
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
		displayName: '外出记录 ID (outtingId)',
		name: 'outtingId',
		type: 'string',
		default: '',
		placeholder: '123456789',
		description: 'Long，外出记录唯一标识',
	},
	{
		displayName: '审批编号 (flowInstanceId)',
		name: 'flowInstanceId',
		type: 'string',
		default: '',
		placeholder: '987654321',
		description: 'Long，审批编号（通过审批创建的外出记录有审批编号）',
	},
	{
		displayName: '查询开始时间 (startTime)',
		name: 'startTime',
		type: 'string',
		default: '',
		placeholder: '2024-01-01T00:00:00.000+0800',
		description: "查询开始时间，格式：yyyy-MM-dd'T'HH:mm:ss.SSSZ",
	},
	{
		displayName: '查询结束时间 (endTime)',
		name: 'endTime',
		type: 'string',
		default: '',
		placeholder: '2024-01-31T23:59:59.999+0800',
		description: "查询结束时间，格式：yyyy-MM-dd'T'HH:mm:ss.SSSZ",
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
	name: '外出信息数据',
	value: 'outtingSearch',
	description: '查询员工外出记录信息 (POST /v1/absence/outting/search)',
	action: '查询外出信息数据',
	order: 50,
	options: [
		{
			displayName:
				'员工外出信息查询接口，支持条件查询及分页（限频 3 次/秒）。详细文档请参考：' +
				'<a href="https://people.mokahr.com/docs/api/view/v1.html#-186" target="_blank">' +
				'https://people.mokahr.com/docs/api/view/v1.html#-186</a>',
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
				'在 Moka People 后台「设置」→「对外接口设置」中为「员工外出信息」数据源配置的接口编码',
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
		let outtingId: number | undefined;
		let flowInstanceId: number | undefined;
		try {
			outtingId = parseOptionalLong(
				this.getNodeParameter('outtingId', index, ''),
				'外出记录 ID (outtingId)',
			);
			flowInstanceId = parseOptionalLong(
				this.getNodeParameter('flowInstanceId', index, ''),
				'审批编号 (flowInstanceId)',
			);
		} catch (error) {
			throw new NodeOperationError(
				this.getNode(),
				error instanceof Error ? error.message : String(error),
				{ itemIndex: index },
			);
		}

		const startTime = (this.getNodeParameter('startTime', index, '') as string).trim();
		const endTime = (this.getNodeParameter('endTime', index, '') as string).trim();
		const flowStatus = this.getNodeParameter('flowStatus', index, []) as number[];

		const filterBody: IDataObject = {};
		if (employeeIdList && employeeIdList.length > 0) filterBody.employeeIdList = employeeIdList;
		if (outtingId !== undefined) filterBody.outtingId = outtingId;
		if (flowInstanceId !== undefined) filterBody.flowInstanceId = flowInstanceId;
		if (startTime) filterBody.startTime = startTime;
		if (endTime) filterBody.endTime = endTime;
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
