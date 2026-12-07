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
 * 打卡信息数据接口
 * 接口路径：POST /v1/absence/clock/search
 * 文档：https://people.mokahr.com/docs/api/view/v1.html#-163
 *
 * 请求频率：3次/秒/企业, 60次/分钟/企业
 * 数据源：员工打卡信息
 */

const PATH = '/v1/absence/clock/search';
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
		displayName: '打卡开始时间 (startDate)',
		name: 'startDate',
		type: 'string',
		default: '',
		placeholder: '2024-01-01 00:00:00',
		description: '打卡时间的查询开始时间，格式：yyyy-MM-dd HH:mm:ss',
	},
	{
		displayName: '打卡结束时间 (endDate)',
		name: 'endDate',
		type: 'string',
		default: '',
		placeholder: '2024-01-31 23:59:59',
		description: '打卡时间的查询结束时间，格式：yyyy-MM-dd HH:mm:ss',
	},
];

const operation: ResourceOperations = {
	name: '打卡信息数据',
	value: 'clockSearch',
	description: '查询员工打卡信息 (POST /v1/absence/clock/search)',
	action: '查询打卡信息数据',
	order: 10,
	options: [
		{
			displayName:
				'员工打卡信息查询接口，支持条件查询及分页（限频 3 次/秒）。详细文档请参考：' +
				'<a href="https://people.mokahr.com/docs/api/view/v1.html#-163" target="_blank">' +
				'https://people.mokahr.com/docs/api/view/v1.html#-163</a>',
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
				'在 Moka People 后台「设置」→「对外接口设置」中为「员工打卡信息」数据源配置的接口编码',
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
		const startDate = (this.getNodeParameter('startDate', index, '') as string).trim();
		const endDate = (this.getNodeParameter('endDate', index, '') as string).trim();

		const filterBody: IDataObject = {};
		if (employeeIdList && employeeIdList.length > 0) filterBody.employeeIdList = employeeIdList;
		if (startDate) filterBody.startDate = startDate;
		if (endDate) filterBody.endDate = endDate;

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
