import { IDataObject, INodeProperties } from 'n8n-workflow';
import { ResourceOperations } from '../../../help/type/IResource';
import { mokaRequest } from '../../../help/utils/MokaRequest';
import { parseListField } from '../../../help/utils/fieldParsers';
import { fetchCursorPaginated, ICursorResponse } from '../../../help/utils/pagination';
import {
	batchingOption,
	paginationOptions,
	proxyOption,
	readBatchConfig,
	readRequestOptions,
	timeoutOption,
} from '../../../help/utils/sharedOptions';

/**
 * 班次信息数据接口
 * 接口路径：POST /v2/absence/shift/records
 * 文档：https://people.mokahr.com/docs/api/view/v1.html#-196
 *
 * 请求频率：3次/秒/企业，60次/分钟/企业
 * 数据源：班次信息
 */

const PATH = '/v2/absence/shift/records';
const AUTO_PAGE_SIZE = 200;

const filterFields: INodeProperties[] = [
	{
		displayName: '班次 ID 列表 (shiftIdList)',
		name: 'shiftIdList',
		type: 'string',
		default: '',
		placeholder: '101,102 或 [101,102]',
		description: 'Array，班次 ID 列表，支持 JSON 数组或逗号分隔',
	},
	{
		displayName: '班次名称 (shiftName)',
		name: 'shiftName',
		type: 'string',
		default: '',
		placeholder: '测试班次',
		description: '班次名称过滤',
	},
	{
		displayName: '更新开始时间 (updateStartTime)',
		name: 'updateStartTime',
		type: 'string',
		default: '',
		placeholder: '2024-01-01 00:00:00',
		description: '更新时间查询开始时间，格式：yyyy-MM-dd HH:mm:ss，时间跨度不超过 180 天',
	},
	{
		displayName: '更新结束时间 (updateEndTime)',
		name: 'updateEndTime',
		type: 'string',
		default: '',
		placeholder: '2024-05-31 23:59:59',
		description: '更新时间查询结束时间，格式：yyyy-MM-dd HH:mm:ss，时间跨度不超过 180 天',
	},
];

const operation: ResourceOperations = {
	name: '班次信息数据',
	value: 'shiftRecords',
	description: '分页查询班次列表 (POST /v2/absence/shift/records)',
	action: '查询班次信息数据',
	order: 70,
	options: [
		{
			displayName:
				'班次信息查询接口，支持条件查询及游标分页（限频 3 次/秒，更新时间跨度不超过 180 天）。详细文档请参考：' +
				'<a href="https://people.mokahr.com/docs/api/view/v1.html#-196" target="_blank">' +
				'https://people.mokahr.com/docs/api/view/v1.html#-196</a>',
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
				'在 Moka People 后台「设置」→「对外接口设置」中为「班次信息」数据源配置的接口编码',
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

		const shiftIdList = parseListField(this.getNodeParameter('shiftIdList', index, ''), true);
		const shiftName = (this.getNodeParameter('shiftName', index, '') as string).trim();
		const updateStartTime = (this.getNodeParameter('updateStartTime', index, '') as string).trim();
		const updateEndTime = (this.getNodeParameter('updateEndTime', index, '') as string).trim();

		const filterBody: IDataObject = {};
		if (shiftIdList && shiftIdList.length > 0) filterBody.shiftIdList = shiftIdList;
		if (shiftName) filterBody.shiftName = shiftName;
		if (updateStartTime) filterBody.updateStartTime = updateStartTime;
		if (updateEndTime) filterBody.updateEndTime = updateEndTime;

		return fetchCursorPaginated<ICursorResponse>({
			returnAll,
			limit,
			autoPageSize: AUTO_PAGE_SIZE,
			listKey: 'shiftRecordApiList',
			batchConfig,
			requestPage: async (pageSize, cursor) => {
				const body: IDataObject = {
					...filterBody,
					pageSize,
					...(cursor !== undefined ? { nextCursor: cursor } : {}),
				};
				const data = await mokaRequest(this, {
					method: 'POST',
					path: PATH,
					body,
					apiCode,
					itemIndex: index,
					timeout,
					proxy,
				});
				return data as unknown as ICursorResponse;
			},
		});
	},
};

export default operation;
