import { IDataObject } from 'n8n-workflow';
import { IBatchConfig } from './sharedOptions';

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * 标准页码分页响应结构（pageNum / pageSize / total / list）
 */
export interface IPageNumResponse {
	pageNum?: number;
	pageSize?: number;
	total?: number;
	list?: IDataObject[];
}

/**
 * 标准游标分页响应结构（hasMore / nextCursor / 自定义列表字段）
 */
export interface ICursorResponse {
	hasMore?: boolean;
	nextCursor?: number | null;
	[key: string]: unknown;
}

/**
 * 通用页码分页拉取器（适用于 pageNum + pageSize 接口）：
 * - returnAll = false：使用 limit 作为 pageSize 请求第 1 页；
 * - returnAll = true：先串行拉取第 1 页，已知 total 时按 batchSize / batchInterval 并发分批抓取剩余页；
 *   total 为 0 且首页满页时按平均节流串行兜底翻页。
 */
export async function fetchPageNumPaginated<T extends IPageNumResponse>(opts: {
	returnAll: boolean;
	limit: number;
	autoPageSize?: number;
	batchConfig: IBatchConfig;
	requestPage: (pageSize: number, pageNum: number) => Promise<T>;
}): Promise<IDataObject[]> {
	const autoPageSize = opts.autoPageSize ?? 200;

	if (!opts.returnAll) {
		const data = await opts.requestPage(opts.limit, 1);
		return Array.isArray(data?.list) ? data.list : [];
	}

	const firstPage = await opts.requestPage(autoPageSize, 1);
	const firstList = Array.isArray(firstPage?.list) ? firstPage.list : [];
	const allRecords: IDataObject[] = [...firstList];
	const total = Number(firstPage?.total ?? 0);

	const totalPages =
		total > 0 ? Math.ceil(total / autoPageSize) : firstList.length === autoPageSize ? -1 : 1;

	if (totalPages > 1) {
		const remainingPages: number[] = [];
		for (let p = 2; p <= totalPages; p++) remainingPages.push(p);

		for (let i = 0; i < remainingPages.length; i += opts.batchConfig.batchSize) {
			if (i > 0 && opts.batchConfig.batchInterval > 0) {
				await sleep(opts.batchConfig.batchInterval);
			}
			const chunk = remainingPages.slice(i, i + opts.batchConfig.batchSize);
			const responses = await Promise.all(chunk.map((p) => opts.requestPage(autoPageSize, p)));
			for (const resp of responses) {
				const list = Array.isArray(resp?.list) ? resp.list : [];
				allRecords.push(...list);
			}
		}
	} else if (totalPages === -1) {
		const perRequestDelay = Math.max(
			1,
			Math.ceil(opts.batchConfig.batchInterval / Math.max(1, opts.batchConfig.batchSize)),
		);
		let pageNum = 2;
		while (true) {
			await sleep(perRequestDelay);
			const data = await opts.requestPage(autoPageSize, pageNum);
			const list = Array.isArray(data?.list) ? data.list : [];
			allRecords.push(...list);
			if (list.length < autoPageSize) break;
			pageNum += 1;
		}
	}

	return allRecords;
}

/**
 * 通用游标分页拉取器（适用于 nextCursor + hasMore 接口）：
 * - returnAll = false：使用 limit 和 initialCursor 请求单页；
 * - returnAll = true：使用 autoPageSize 串行按 hasMore + nextCursor 翻页，受 batchConfig 节流控制。
 */
export async function fetchCursorPaginated<T extends ICursorResponse>(opts: {
	returnAll: boolean;
	limit: number;
	autoPageSize?: number;
	listKey: string;
	initialCursor?: number;
	batchConfig: IBatchConfig;
	requestPage: (pageSize: number, cursor: number | undefined) => Promise<T>;
}): Promise<IDataObject[]> {
	const autoPageSize = opts.autoPageSize ?? 200;

	const extractList = (resp: T | undefined): IDataObject[] => {
		if (!resp || typeof resp !== 'object') return [];
		const list = resp[opts.listKey];
		return Array.isArray(list) ? (list as IDataObject[]) : [];
	};

	if (!opts.returnAll) {
		const data = await opts.requestPage(opts.limit, opts.initialCursor);
		return extractList(data);
	}

	const perRequestDelay =
		opts.batchConfig.batchInterval > 0
			? Math.ceil(opts.batchConfig.batchInterval / Math.max(1, opts.batchConfig.batchSize))
			: 0;

	const allRecords: IDataObject[] = [];
	let cursor: number | undefined = opts.initialCursor;
	let pageIndex = 0;

	while (true) {
		if (pageIndex > 0 && perRequestDelay > 0) {
			await sleep(perRequestDelay);
		}
		const resp = await opts.requestPage(autoPageSize, cursor);
		const list = extractList(resp);
		allRecords.push(...list);

		const hasMore = resp?.hasMore === true;
		const nextCursor = resp?.nextCursor;
		if (!hasMore || nextCursor === undefined || nextCursor === null || nextCursor === cursor) {
			break;
		}
		cursor = nextCursor;
		pageIndex += 1;
	}

	return allRecords;
}
