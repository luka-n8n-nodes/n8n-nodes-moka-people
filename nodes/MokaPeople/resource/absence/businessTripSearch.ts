import { IDataObject, INodeProperties, NodeOperationError } from 'n8n-workflow';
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
 * 出差信息数据接口
 * 接口路径：POST /v2/absence/business/page/search
 * 文档：https://people.mokahr.com/docs/api/view/v1.html#-175
 *
 * 请求频率：3次/秒/企业, 60次/分钟/企业
 * 数据源：员工出差信息
 */

const PATH = '/v2/absence/business/page/search';
const AUTO_PAGE_SIZE = 200;

const filterFields: INodeProperties[] = [
	{
		displayName: '查询开始日期 (startDate)',
		name: 'startDate',
		type: 'string',
		default: '',
		required: true,
		placeholder: '2024-01-01',
		description: '查询开始日期（必填），格式：yyyy-MM-dd，时间跨度不超过 180 天',
	},
	{
		displayName: '查询结束日期 (endDate)',
		name: 'endDate',
		type: 'string',
		default: '',
		required: true,
		placeholder: '2024-05-31',
		description: '查询结束日期（必填），格式：yyyy-MM-dd，时间跨度不超过 180 天',
	},
	{
		displayName: '员工 ID 列表 (uuidList)',
		name: 'uuidList',
		type: 'string',
		default: '',
		placeholder: '1001,1002 或 [1001,1002]',
		description: 'Array&lt;Long&gt;，员工 ID 列表，长度不超过 200',
	},
	{
		displayName: '员工工号列表 (employeeNoList)',
		name: 'employeeNoList',
		type: 'string',
		default: '',
		placeholder: 'E001,E002',
		description: 'Array&lt;String&gt;，员工工号列表，支持 JSON 数组或逗号分隔',
	},
	{
		displayName: '手机号列表 (telephoneList)',
		name: 'telephoneList',
		type: 'string',
		default: '',
		placeholder: '13800000000,13900000000',
		description: 'Array&lt;String&gt;，手机号列表，支持 JSON 数组或逗号分隔',
	},
	{
		displayName: '公司邮箱列表 (officeEmailList)',
		name: 'officeEmailList',
		type: 'string',
		default: '',
		placeholder: 'a@x.com,b@x.com',
		description: 'Array&lt;String&gt;，公司邮箱列表，支持 JSON 数组或逗号分隔',
	},
	{
		displayName: '出差记录 ID 列表 (tripIds)',
		name: 'tripIds',
		type: 'string',
		default: '',
		placeholder: 'trip_1,trip_2',
		description: 'Array&lt;String&gt;，推送接口的出差流程数据唯一 ID 列表',
	},
	{
		displayName: '事件类型 (eventType)',
		name: 'eventType',
		type: 'multiOptions',
		default: [],
		description: '事件类型多选，默认查询通过状态；留空时不传入请求体',
		options: [
			{ name: '审批中 (1)', value: 1 },
			{ name: '通过 (2)', value: 2 },
			{ name: '驳回 (3)', value: 3 },
			{ name: '撤回 (4)', value: 4 },
			{ name: '已删除 (5)', value: 5 },
		],
	},
	{
		displayName: '创建开始时间 (createStartTime)',
		name: 'createStartTime',
		type: 'string',
		default: '',
		placeholder: '2024-01-01 00:00:00',
		description: '查询创建开始日期，格式：yyyy-MM-dd HH:mm:ss，时间跨度不超过 180 天',
	},
	{
		displayName: '创建结束时间 (createEndTime)',
		name: 'createEndTime',
		type: 'string',
		default: '',
		placeholder: '2024-05-31 23:59:59',
		description: '查询创建结束日期，格式：yyyy-MM-dd HH:mm:ss，时间跨度不超过 180 天',
	},
	{
		displayName: '修改开始时间 (updateStartTime)',
		name: 'updateStartTime',
		type: 'string',
		default: '',
		placeholder: '2024-01-01 00:00:00',
		description: '查询修改开始日期，格式：yyyy-MM-dd HH:mm:ss，时间跨度不超过 180 天',
	},
	{
		displayName: '修改结束时间 (updateEndTime)',
		name: 'updateEndTime',
		type: 'string',
		default: '',
		placeholder: '2024-05-31 23:59:59',
		description: '查询修改结束日期，格式：yyyy-MM-dd HH:mm:ss，时间跨度不超过 180 天',
	},
];

const operation: ResourceOperations = {
	name: '出差信息数据',
	value: 'businessTripSearch',
	description: '查询员工出差记录信息 (POST /v2/absence/business/page/search)',
	action: '查询出差信息数据',
	order: 40,
	options: [
		{
			displayName:
				'员工出差信息查询接口，查询日期/时间范围跨度均不超过 180 天（限频 3 次/秒）。详细文档请参考：' +
				'<a href="https://people.mokahr.com/docs/api/view/v1.html#-175" target="_blank">' +
				'https://people.mokahr.com/docs/api/view/v1.html#-175</a>',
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
				'在 Moka People 后台「设置」→「对外接口设置」中为「员工出差信息」数据源配置的接口编码',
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

		const startDate = (this.getNodeParameter('startDate', index, '') as string).trim();
		const endDate = (this.getNodeParameter('endDate', index, '') as string).trim();
		if (!startDate || !endDate) {
			throw new NodeOperationError(
				this.getNode(),
				'缺少必填参数：查询开始日期 (startDate) 与结束日期 (endDate)',
				{ itemIndex: index },
			);
		}

		const uuidList = parseListField(this.getNodeParameter('uuidList', index, ''), true);
		const employeeNoList = parseListField(this.getNodeParameter('employeeNoList', index, ''));
		const telephoneList = parseListField(this.getNodeParameter('telephoneList', index, ''));
		const officeEmailList = parseListField(this.getNodeParameter('officeEmailList', index, ''));
		const tripIds = parseListField(this.getNodeParameter('tripIds', index, ''));
		const eventType = this.getNodeParameter('eventType', index, []) as number[];
		const createStartTime = (this.getNodeParameter('createStartTime', index, '') as string).trim();
		const createEndTime = (this.getNodeParameter('createEndTime', index, '') as string).trim();
		const updateStartTime = (this.getNodeParameter('updateStartTime', index, '') as string).trim();
		const updateEndTime = (this.getNodeParameter('updateEndTime', index, '') as string).trim();

		const filterBody: IDataObject = {
			startDate,
			endDate,
		};
		if (uuidList && uuidList.length > 0) filterBody.uuidList = uuidList;
		if (employeeNoList && employeeNoList.length > 0) filterBody.employeeNoList = employeeNoList;
		if (telephoneList && telephoneList.length > 0) filterBody.telephoneList = telephoneList;
		if (officeEmailList && officeEmailList.length > 0) filterBody.officeEmailList = officeEmailList;
		if (tripIds && tripIds.length > 0) filterBody.tripIds = tripIds;
		if (Array.isArray(eventType) && eventType.length > 0) filterBody.eventType = eventType;
		if (createStartTime) filterBody.createStartTime = createStartTime;
		if (createEndTime) filterBody.createEndTime = createEndTime;
		if (updateStartTime) filterBody.updateStartTime = updateStartTime;
		if (updateEndTime) filterBody.updateEndTime = updateEndTime;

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
