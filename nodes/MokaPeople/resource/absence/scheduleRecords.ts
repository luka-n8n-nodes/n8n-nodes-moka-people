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
 * 排班信息数据接口
 * 接口路径：POST /v2/absence/schedule/records
 * 文档：https://people.mokahr.com/docs/api/view/v1.html#-198
 *
 * 请求频率：3次/秒/企业，60次/分钟/企业
 * 数据源：员工排班信息
 */

const PATH = '/v2/absence/schedule/records';
const AUTO_PAGE_SIZE = 200;

const filterFields: INodeProperties[] = [
	{
		displayName: '员工标识类型 (uniqueIdentifierType)',
		name: 'uniqueIdentifierType',
		type: 'options',
		default: '',
		description: '指定下方「员工唯一标识列表」的标识类型；不指定时不传入请求体',
		options: [
			{ name: '0 - 员工 ID', value: 0 },
			{ name: '1 - 公司邮箱', value: 1 },
			{ name: '2 - 员工工号', value: 2 },
			{ name: '3 - 钉钉 UserID', value: 3 },
			{ name: '4 - 飞书 UserID', value: 4 },
			{ name: '5 - 微信 UserID 明文', value: 5 },
			{ name: '不指定', value: '' },
		],
	},
	{
		displayName: '员工唯一标识列表 (employeeUniqueIdentifiers)',
		name: 'employeeUniqueIdentifiers',
		type: 'string',
		default: '',
		placeholder: '28812,28820 或 a@x.com,b@x.com',
		description:
			'Array，员工唯一标识列表（由 uniqueIdentifierType 指定六选一），支持 JSON 数组或逗号分隔',
	},
	{
		displayName: '查询开始日期 (startDate)',
		name: 'startDate',
		type: 'string',
		default: '',
		placeholder: '2024-01-01',
		description: '查询开始日期，格式：yyyy-MM-dd',
	},
	{
		displayName: '查询结束日期 (endDate)',
		name: 'endDate',
		type: 'string',
		default: '',
		placeholder: '2024-01-31',
		description: '查询结束日期，格式：yyyy-MM-dd',
	},
];

const operation: ResourceOperations = {
	name: '排班信息数据',
	value: 'scheduleRecords',
	description: '查询员工排班列表 (POST /v2/absence/schedule/records)',
	action: '查询排班信息数据',
	order: 80,
	options: [
		{
			displayName:
				'员工排班信息查询接口，支持条件查询及游标分页（限频 3 次/秒）。默认仅返回排班记录列表 scheduleRecordList。详细文档请参考：' +
				'<a href="https://people.mokahr.com/docs/api/view/v1.html#-198" target="_blank">' +
				'https://people.mokahr.com/docs/api/view/v1.html#-198</a>',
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
				'在 Moka People 后台「设置」→「对外接口设置」中为「员工排班信息」数据源配置的接口编码',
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

		const uniqueIdentifierType = this.getNodeParameter('uniqueIdentifierType', index, '') as
			| string
			| number;
		const employeeUniqueIdentifiers = parseListField(
			this.getNodeParameter('employeeUniqueIdentifiers', index, ''),
			uniqueIdentifierType === 0,
		);
		const startDate = (this.getNodeParameter('startDate', index, '') as string).trim();
		const endDate = (this.getNodeParameter('endDate', index, '') as string).trim();

		const filterBody: IDataObject = {};
		if (typeof uniqueIdentifierType === 'number') {
			filterBody.uniqueIdentifierType = uniqueIdentifierType;
		}
		if (employeeUniqueIdentifiers && employeeUniqueIdentifiers.length > 0) {
			filterBody.employeeUniqueIdentifiers = employeeUniqueIdentifiers;
		}
		if (startDate) filterBody.startDate = startDate;
		if (endDate) filterBody.endDate = endDate;

		return fetchCursorPaginated<ICursorResponse>({
			returnAll,
			limit,
			autoPageSize: AUTO_PAGE_SIZE,
			listKey: 'scheduleRecordList',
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
