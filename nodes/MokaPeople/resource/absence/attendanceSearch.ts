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
 * 考勤结果数据接口
 * 接口路径：POST /v1/absence/attendance/search
 * 文档：https://people.mokahr.com/docs/api/view/v1.html#-171
 *
 * 请求频率：3次/秒/企业, 60次/分钟/企业
 * 数据源：员工考勤结果
 */

const PATH = '/v1/absence/attendance/search';
const AUTO_PAGE_SIZE = 200;

const filterFields: INodeProperties[] = [
	{
		displayName: '员工 ID 列表 (employeeIds)',
		name: 'employeeIds',
		type: 'string',
		default: '',
		required: true,
		placeholder: '75767506,75767507 或 [75767506,75767507]',
		description: 'Array&lt;Long&gt;（必填），员工 ID 列表，支持 JSON 数组或逗号分隔',
	},
	{
		displayName: '考勤开始日期 (startDate)',
		name: 'startDate',
		type: 'string',
		default: '',
		required: true,
		placeholder: '2024-01-01',
		description: '考勤日期查询开始日期（必填），格式：yyyy-MM-dd',
	},
	{
		displayName: '考勤结束日期 (endDate)',
		name: 'endDate',
		type: 'string',
		default: '',
		required: true,
		placeholder: '2024-01-31',
		description: '考勤日期查询结束日期（必填），格式：yyyy-MM-dd',
	},
];

const operation: ResourceOperations = {
	name: '考勤结果数据',
	value: 'attendanceSearch',
	description: '查询员工每日考勤结果信息 (POST /v1/absence/attendance/search)',
	action: '查询考勤结果数据',
	order: 20,
	options: [
		{
			displayName:
				'员工每日考勤结果查询接口（迟到、早退、旷工等），限频 3 次/秒。详细文档请参考：' +
				'<a href="https://people.mokahr.com/docs/api/view/v1.html#-171" target="_blank">' +
				'https://people.mokahr.com/docs/api/view/v1.html#-171</a>',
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
				'在 Moka People 后台「设置」→「对外接口设置」中为「员工考勤结果」数据源配置的接口编码',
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
				'缺少必填参数：考勤开始日期 (startDate) 与结束日期 (endDate)',
				{ itemIndex: index },
			);
		}

		const filterBody: IDataObject = {
			employeeIds,
			startDate,
			endDate,
		};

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
