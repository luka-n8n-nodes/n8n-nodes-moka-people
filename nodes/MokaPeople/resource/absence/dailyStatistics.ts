import { IDataObject, INodeProperties, NodeOperationError } from 'n8n-workflow';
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
 * 员工最新出勤日报数据接口
 * 接口路径：POST /v2/absence/statistics/daily/page
 * 文档：https://people.mokahr.com/docs/api/view/v1.html#-202
 *
 * 请求频率：20次/秒/企业，1200次/分钟/企业
 * 数据源：员工最新出勤日报接口
 */

const PATH = '/v2/absence/statistics/daily/page';
const AUTO_PAGE_SIZE = 50;

const filterFields: INodeProperties[] = [
	{
		displayName: '员工 ID 列表 (employeeIds)',
		name: 'employeeIds',
		type: 'string',
		default: '',
		required: true,
		placeholder: '75765012,75733433 或 [75765012,75733433]',
		description: 'Array（必填），员工 ID 集合，支持 JSON 数组或逗号分隔',
	},
	{
		displayName: '查询开始日期 (startDate)',
		name: 'startDate',
		type: 'string',
		default: '',
		required: true,
		placeholder: '2024-01-01',
		description: '查询开始日期（必填），格式：yyyy-MM-dd',
	},
	{
		displayName: '查询结束日期 (endDate)',
		name: 'endDate',
		type: 'string',
		default: '',
		required: true,
		placeholder: '2024-01-31',
		description: '查询结束日期（必填），格式：yyyy-MM-dd',
	},
];

const operation: ResourceOperations = {
	name: '员工最新出勤日报数据',
	value: 'dailyStatistics',
	description: '查询员工最新出勤日报 (POST /v2/absence/statistics/daily/page)',
	action: '查询员工最新出勤日报数据',
	order: 90,
	options: [
		{
			displayName:
				'员工最新出勤日报查询接口（单页上限 50，限频 20 次/秒）。自定义字段及多段出勤规则字段（如 workHour_1）会一并透出。详细文档请参考：' +
				'<a href="https://people.mokahr.com/docs/api/view/v1.html#-202" target="_blank">' +
				'https://people.mokahr.com/docs/api/view/v1.html#-202</a>',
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
				'在 Moka People 后台「设置」→「对外接口设置」中为「员工最新出勤日报接口」数据源配置的接口编码',
		},
		paginationOptions.returnAll,
		paginationOptions.limit(50),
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

		const employeeIds = parseListField(this.getNodeParameter('employeeIds', index, ''), true);
		const startDate = (this.getNodeParameter('startDate', index, '') as string).trim();
		const endDate = (this.getNodeParameter('endDate', index, '') as string).trim();

		if (!employeeIds || employeeIds.length === 0) {
			throw new NodeOperationError(this.getNode(), '缺少必填参数：员工 ID 列表 (employeeIds)', {
				itemIndex: index,
			});
		}
		if (!startDate || !endDate) {
			throw new NodeOperationError(
				this.getNode(),
				'缺少必填参数：查询开始日期 (startDate) 与结束日期 (endDate)',
				{ itemIndex: index },
			);
		}

		const filterBody: IDataObject = {
			employeeIds,
			startDate,
			endDate,
		};

		return fetchCursorPaginated<ICursorResponse>({
			returnAll,
			limit,
			autoPageSize: AUTO_PAGE_SIZE,
			listKey: 'list',
			initialCursor: 1,
			batchConfig,
			requestPage: async (pageSize, cursor) => {
				const data = await mokaRequest(this, {
					method: 'POST',
					path: PATH,
					body: {
						...filterBody,
						nextCursor: cursor ?? 1,
						pageSize,
					},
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
