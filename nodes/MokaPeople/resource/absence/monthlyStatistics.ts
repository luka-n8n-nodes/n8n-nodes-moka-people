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
 * 员工最新出勤月报数据接口
 * 接口路径：POST /v2/absence/statistics/report/month/page
 * 文档：https://people.mokahr.com/docs/api/view/v1.html#-204
 *
 * 请求频率：20次/秒/企业，1200次/分钟/企业
 * 数据源：员工最新出勤月报接口
 */

const PATH = '/v2/absence/statistics/report/month/page';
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
		displayName: '年份 (Year)',
		name: 'year',
		type: 'number',
		default: 2024,
		required: true,
		typeOptions: { minValue: 1970, maxValue: 2100 },
		description: '查询的年份（必填）',
	},
	{
		displayName: '月份 (Month)',
		name: 'month',
		type: 'number',
		default: 1,
		required: true,
		typeOptions: { minValue: 1, maxValue: 12 },
		description: '查询的月份（必填，1-12）',
	},
	{
		displayName: '封存状态 (freezeStatus)',
		name: 'freezeStatus',
		type: 'options',
		default: 0,
		description: '月报封存状态过滤',
		options: [
			{ name: '未封存的最新月报数据 (0)', value: 0 },
			{ name: '仅已封存的月报快照数据 (1)', value: 1 },
			{ name: '封存优先 (2，已封存返回快照/未封存返回最新)', value: 2 },
			{ name: '不传 (默认返回未封存数据)', value: '' },
		],
	},
];

const operation: ResourceOperations = {
	name: '员工最新出勤月报数据',
	value: 'monthlyStatistics',
	description: '查询员工最新出勤月报 (POST /v2/absence/statistics/report/month/page)',
	action: '查询员工最新出勤月报数据',
	order: 100,
	options: [
		{
			displayName:
				'员工最新出勤月报查询接口（单页上限 50，限频 20 次/秒）。自定义字段会一并透出。详细文档请参考：' +
				'<a href="https://people.mokahr.com/docs/api/view/v1.html#-204" target="_blank">' +
				'https://people.mokahr.com/docs/api/view/v1.html#-204</a>',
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
				'在 Moka People 后台「设置」→「对外接口设置」中为「员工最新出勤月报接口」数据源配置的接口编码',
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
		const year = Number(this.getNodeParameter('year', index, 0));
		const month = Number(this.getNodeParameter('month', index, 0));
		const freezeStatus = this.getNodeParameter('freezeStatus', index, 0) as string | number;

		if (!employeeIds || employeeIds.length === 0) {
			throw new NodeOperationError(this.getNode(), '缺少必填参数：员工 ID 列表 (employeeIds)', {
				itemIndex: index,
			});
		}
		if (!Number.isInteger(year) || year < 1970) {
			throw new NodeOperationError(this.getNode(), '年份 (year) 必须是有效整数', {
				itemIndex: index,
			});
		}
		if (!Number.isInteger(month) || month < 1 || month > 12) {
			throw new NodeOperationError(this.getNode(), '月份 (month) 必须是 1 到 12 之间的整数', {
				itemIndex: index,
			});
		}

		const filterBody: IDataObject = {
			employeeIds,
			year,
			month,
		};
		if (typeof freezeStatus === 'number') {
			filterBody.freezeStatus = freezeStatus;
		}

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
