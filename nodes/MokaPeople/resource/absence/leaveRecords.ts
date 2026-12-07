import { IDataObject, INodeProperties, NodeOperationError } from 'n8n-workflow';
import { ResourceOperations } from '../../../help/type/IResource';
import { mokaRequest } from '../../../help/utils/MokaRequest';
import {
	parseListField,
	parseOptionalLong,
	parseUnixSeconds,
} from '../../../help/utils/fieldParsers';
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
 * 请假信息数据接口
 * 接口路径：POST /v2/absence/attendance/leave/records
 * 文档：https://people.mokahr.com/docs/api/view/v1.html#-194
 *
 * 请求频率：3次/秒/企业, 60次/分钟/企业
 * 数据源：员工请假信息
 */

const PATH = '/v2/absence/attendance/leave/records';
const AUTO_PAGE_SIZE = 200;

const filterFields: INodeProperties[] = [
	{
		displayName: '请假记录 ID',
		name: 'id',
		type: 'string',
		default: '',
		placeholder: '85449',
		description: 'Long，请假记录实例 ID，对应主动推送中的 dataId',
	},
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
		placeholder: '1001,1002 或 a@x.com,b@x.com',
		description:
			'Array，员工唯一标识列表（由 uniqueIdentifierType 指定六选一），支持 JSON 数组或逗号分隔',
	},
	{
		displayName: '请假开始日期 (startDate)',
		name: 'startDate',
		type: 'string',
		default: '',
		placeholder: '2024-01-01',
		description: '请假时间查询开始日期，格式：yyyy-MM-dd',
	},
	{
		displayName: '请假结束日期 (endDate)',
		name: 'endDate',
		type: 'string',
		default: '',
		placeholder: '2024-12-31',
		description: '请假时间查询结束日期，格式：yyyy-MM-dd',
	},
	{
		displayName: '审核状态 (flowStatus)',
		name: 'flowStatus',
		type: 'multiOptions',
		default: [],
		description: '审核状态多选；留空时不传入请求体',
		options: [
			{ name: '已删除 (0)', value: 0 },
			{ name: '审批中 (1)', value: 1 },
			{ name: '通过 (2)', value: 2 },
			{ name: '驳回 (3)', value: 3 },
			{ name: '撤回 (4)', value: 4 },
		],
	},
	{
		displayName: '请假审批单 ID (workFlowId)',
		name: 'workFlowId',
		type: 'string',
		default: '',
		placeholder: '16770025',
		description: 'Long，Moka 请假审批单 ID',
	},
	{
		displayName: '创建开始时间 (createStartTime)',
		name: 'createStartTime',
		type: 'string',
		default: '',
		placeholder: '1704038400 或 2024-01-01 00:00:00',
		description: '记录创建时间查询起点，支持秒级时间戳或 yyyy-MM-dd HH:mm:ss（自动转秒级时间戳）',
	},
	{
		displayName: '创建结束时间 (createEndTime)',
		name: 'createEndTime',
		type: 'string',
		default: '',
		placeholder: '1735660799 或 2024-12-31 23:59:59',
		description: '记录创建时间查询终点，支持秒级时间戳或 yyyy-MM-dd HH:mm:ss（自动转秒级时间戳）',
	},
	{
		displayName: '更新开始时间 (updateStartTime)',
		name: 'updateStartTime',
		type: 'string',
		default: '',
		placeholder: '1704038400 或 2024-01-01 00:00:00',
		description: '记录更新时间查询起点，支持秒级时间戳或 yyyy-MM-dd HH:mm:ss（自动转秒级时间戳）',
	},
	{
		displayName: '更新结束时间 (updateEndTime)',
		name: 'updateEndTime',
		type: 'string',
		default: '',
		placeholder: '1735660799 或 2024-12-31 23:59:59',
		description: '记录更新时间查询终点，支持秒级时间戳或 yyyy-MM-dd HH:mm:ss（自动转秒级时间戳）',
	},
];

const operation: ResourceOperations = {
	name: '请假信息数据',
	value: 'leaveRecords',
	description: '查询员工请假记录信息 (POST /v2/absence/attendance/leave/records)',
	action: '查询请假信息数据',
	order: 60,
	options: [
		{
			displayName:
				'员工请假记录查询接口，支持条件查询及游标分页（限频 3 次/秒）。详细文档请参考：' +
				'<a href="https://people.mokahr.com/docs/api/view/v1.html#-194" target="_blank">' +
				'https://people.mokahr.com/docs/api/view/v1.html#-194</a>',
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
				'在 Moka People 后台「设置」→「对外接口设置」中为「员工请假信息」数据源配置的接口编码',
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
		const flowStatus = this.getNodeParameter('flowStatus', index, []) as number[];

		let id: number | undefined;
		let workFlowId: number | undefined;
		let createStartTime: number | undefined;
		let createEndTime: number | undefined;
		let updateStartTime: number | undefined;
		let updateEndTime: number | undefined;
		try {
			id = parseOptionalLong(this.getNodeParameter('id', index, ''), '请假记录 ID (id)');
			workFlowId = parseOptionalLong(
				this.getNodeParameter('workFlowId', index, ''),
				'请假审批单 ID (workFlowId)',
			);
			createStartTime = parseUnixSeconds(
				this.getNodeParameter('createStartTime', index, ''),
				'创建开始时间 (createStartTime)',
			);
			createEndTime = parseUnixSeconds(
				this.getNodeParameter('createEndTime', index, ''),
				'创建结束时间 (createEndTime)',
			);
			updateStartTime = parseUnixSeconds(
				this.getNodeParameter('updateStartTime', index, ''),
				'更新开始时间 (updateStartTime)',
			);
			updateEndTime = parseUnixSeconds(
				this.getNodeParameter('updateEndTime', index, ''),
				'更新结束时间 (updateEndTime)',
			);
		} catch (error) {
			throw new NodeOperationError(
				this.getNode(),
				error instanceof Error ? error.message : String(error),
				{ itemIndex: index },
			);
		}

		const filterBody: IDataObject = {};
		if (id !== undefined) filterBody.id = id;
		if (typeof uniqueIdentifierType === 'number') {
			filterBody.uniqueIdentifierType = uniqueIdentifierType;
		}
		if (employeeUniqueIdentifiers && employeeUniqueIdentifiers.length > 0) {
			filterBody.employeeUniqueIdentifiers = employeeUniqueIdentifiers;
		}
		if (startDate) filterBody.startDate = startDate;
		if (endDate) filterBody.endDate = endDate;
		if (Array.isArray(flowStatus) && flowStatus.length > 0) filterBody.flowStatus = flowStatus;
		if (workFlowId !== undefined) filterBody.workFlowId = workFlowId;
		if (createStartTime !== undefined) filterBody.createStartTime = createStartTime;
		if (createEndTime !== undefined) filterBody.createEndTime = createEndTime;
		if (updateStartTime !== undefined) filterBody.updateStartTime = updateStartTime;
		if (updateEndTime !== undefined) filterBody.updateEndTime = updateEndTime;

		return fetchCursorPaginated<ICursorResponse>({
			returnAll,
			limit,
			autoPageSize: AUTO_PAGE_SIZE,
			listKey: 'listWorkFlowRecordApi',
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
