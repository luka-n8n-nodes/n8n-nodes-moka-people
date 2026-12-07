/**
 * 解析数组类字符串字段：支持 Array<Long> / Array<String>。
 * - 已是数组直接返回（按需转为 number / string）
 * - 字符串支持 JSON 数组写法（'["a","b"]'）或英文/中文逗号、空白、换行分隔
 * - 空字符串 / 未填返回 undefined（不加入请求体）
 */
export function parseListField(raw: unknown, asNumber = false): unknown[] | undefined {
	if (raw === undefined || raw === null) return undefined;
	if (Array.isArray(raw)) {
		return asNumber
			? raw.map((x) => Number(x)).filter((x) => !Number.isNaN(x))
			: raw.map((x) => String(x));
	}
	if (typeof raw === 'string') {
		const trimmed = raw.trim();
		if (!trimmed) return undefined;
		if (trimmed.startsWith('[')) {
			try {
				const parsed = JSON.parse(trimmed);
				if (Array.isArray(parsed)) {
					return asNumber
						? parsed.map((x) => Number(x)).filter((x) => !Number.isNaN(x))
						: parsed.map((x) => String(x));
				}
			} catch {
				// JSON 解析失败，回退到逗号分隔
			}
		}
		const parts = trimmed
			.split(/[，,\s\n]+/)
			.map((s) => s.trim())
			.filter((s) => s.length > 0);
		if (parts.length === 0) return undefined;
		return asNumber ? parts.map((x) => Number(x)).filter((x) => !Number.isNaN(x)) : parts;
	}
	return undefined;
}

/**
 * 解析可选的整数/Long 字段（前端表单中用 string 承载，留空时不传入请求体）。
 * 兼容直接传入 number 或数字字符串；非合法整数时抛出 Error。
 */
export function parseOptionalLong(raw: unknown, fieldName: string): number | undefined {
	if (raw === undefined || raw === null) return undefined;
	if (typeof raw === 'number') {
		if (!Number.isFinite(raw) || !Number.isInteger(raw)) {
			throw new Error(`${fieldName} 必须是有效的整数`);
		}
		return raw;
	}
	if (typeof raw === 'string') {
		const trimmed = raw.trim();
		if (!trimmed) return undefined;
		if (!/^-?\d+$/.test(trimmed)) {
			throw new Error(`${fieldName} 必须是有效的整数，当前值：${trimmed}`);
		}
		const num = Number(trimmed);
		if (!Number.isSafeInteger(num)) {
			throw new Error(`${fieldName} 超出安全整数范围：${trimmed}`);
		}
		return num;
	}
	throw new Error(`${fieldName} 类型无效`);
}

/**
 * 解析秒级时间戳参数：
 * - 留空返回 undefined
 * - 纯整数字符串 / number 视为秒级 Unix 时间戳直接返回
 * - 支持日期字符串（如 "yyyy-MM-dd HH:mm:ss"、"yyyy-MM-dd" 或 ISO 字符串），自动转换为秒级时间戳
 */
export function parseUnixSeconds(raw: unknown, fieldName: string): number | undefined {
	if (raw === undefined || raw === null) return undefined;
	if (typeof raw === 'number') {
		if (!Number.isFinite(raw) || !Number.isInteger(raw) || raw < 0) {
			throw new Error(`${fieldName} 必须是非负整数（秒级时间戳）`);
		}
		return raw;
	}
	if (typeof raw === 'string') {
		const trimmed = raw.trim();
		if (!trimmed) return undefined;
		if (/^\d+$/.test(trimmed)) {
			const num = Number(trimmed);
			if (!Number.isSafeInteger(num)) {
				throw new Error(`${fieldName} 超出安全整数范围：${trimmed}`);
			}
			return num;
		}
		// 兼容 "yyyy-MM-dd HH:mm:ss" 与无时区 ISO 格式（默认按本地时区解析；"yyyy-MM-dd" 补全 00:00:00 避免 UTC 偏移）
		const normalized = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
			? `${trimmed}T00:00:00`
			: trimmed.replace(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}(?::\d{2})?)$/, '$1T$2');
		const ms = Date.parse(normalized);
		if (Number.isNaN(ms)) {
			throw new Error(
				`${fieldName} 格式无效（请填写秒级时间戳或 yyyy-MM-dd HH:mm:ss），当前值：${trimmed}`,
			);
		}
		return Math.floor(ms / 1000);
	}
	throw new Error(`${fieldName} 类型无效`);
}
