# @luka-cat-mimi/n8n-nodes-moka-people

Moka People（HCM 人事系统）的 n8n 社区节点，提供 Moka People 开放平台 API 的集成支持。

## 安装

参考：https://docs.n8n.io/integrations/community-nodes/installation/

节点名称：`@luka-cat-mimi/n8n-nodes-moka-people`

## 功能列表

### 人事接口 (8)

- 员工任职数据
- 待入职员工数据
- 新增员工
- 新增员工(支持批量附件)
- 更新员工
- 更新员工(支持批量附件)
- 通用附件上传
- 员工基本信息回写

### 组织接口 (3)

- 组织部门数据
- 新增组织部门
- 修改组织部门

### BI报表 (1)

- 查询报表结果数据

### 假勤接口 (12)

- 打卡信息数据
- 考勤结果数据
- 加班信息数据
- 出差信息数据
- 外出信息数据
- 请假信息数据
- 班次信息数据
- 排班信息数据
- 员工最新出勤日报数据
- 员工最新出勤月报数据
- 获取员工考勤组信息
- 查询考勤规则信息列表

## BI 报表数据转换

**查询报表结果数据** 接口（`POST /v1/report/getReportData`）返回的原始数据结构如下：

```json
{
  "headers": [
    { "dataIndex": "c_1", "title": "性别", "type": "HEADER" },
    { "dataIndex": "c_2", "title": "民族", "type": "HEADER" }
  ],
  "rows": [{ "c_1": "男性", "c_2": "汉族" }],
  "size": 1
}
```

在接口 `Options` 中可开启 **Transform Data**（默认关闭）：

| 选项 | 说明 |
| ---- | ---- |
| Transform Data | 将 `rows` 按 `headers` 的 `dataIndex → title` 映射，转换为以表头名为 key 的对象数组 |
| Timeout | 请求超时时间（毫秒，`0` 表示不超时） |
| Proxy | HTTP 代理地址，格式 `http://user:pass@host:port`（留空则不使用代理） |

开启后，上例数据会输出为：

```json
[{ "性别": "男性", "民族": "汉族" }]
```

每条记录对应 n8n 的一个 item，便于后续节点直接使用。支持多级表头（`headers.children`）。

> ⚠️ **业务成功码**：与其它接口（`0` / `200` 表示成功）不同，BI 报表「查询报表结果数据」接口以 `code = 1000000` 表示成功，非 `1000000` 一律视为业务错误并在 n8n 中报错。

## ✨ 特别之处

### 🔄 Return All 自动分页

以下接口支持 **Return All** 功能，自动处理分页（兼容页码分页 `pageNum/pageSize` 与游标分页 `nextCursor/hasMore`）获取全部数据：

| 模块     | 接口名称               |
| -------- | ---------------------- |
| 人事接口 | 员工任职数据           |
| 人事接口 | 待入职员工数据         |
| 组织接口 | 组织部门数据           |
| 假勤接口 | 打卡信息数据           |
| 假勤接口 | 考勤结果数据           |
| 假勤接口 | 加班信息数据           |
| 假勤接口 | 出差信息数据           |
| 假勤接口 | 外出信息数据           |
| 假勤接口 | 请假信息数据           |
| 假勤接口 | 班次信息数据           |
| 假勤接口 | 排班信息数据           |
| 假勤接口 | 员工最新出勤日报数据   |
| 假勤接口 | 员工最新出勤月报数据   |

### ⏱️ 超时、代理与批次管理

所有接口均支持在 `Options` 中配置以下高级选项：

- **Timeout（超时时间）**：设置请求超时时间（毫秒，`0` 表示不超时；「通用附件上传」默认 `60000` ms），避免请求长时间挂起
- **Proxy（HTTP 代理）**：配置 HTTP 代理地址（格式 `http://user:pass@host:port`，留空则不使用代理）
- **Transform Data（数据转换）**：BI 报表「查询报表结果数据」专用，将原始 `headers` / `rows` 转为表头 key 的对象数组
- **Batching（批次管理）**：支持 `Return All` 的接口在开启 `Return All` 后可配置：
  - **Batch Size**：每批并发的请求数量（默认 `3`）
  - **Batch Interval**：相邻两批请求之间的等待时间，单位毫秒（默认 `1000` ms），避免触发 API 限流

这些功能可在接口的 `Options` 选项中配置，有效应对 Moka People API 的频率限制与网络环境需求。

## 凭证配置

凭证名称：**Moka People API** (`mokaPeopleApi`)

| 字段                    | 必填 | 说明                                                                                |
| ----------------------- | ---- | ----------------------------------------------------------------------------------- |
| API 基础地址 (baseUrl)  | 是   | 默认 `https://api.mokahr.com/api-platform/hcm/oapi`                                 |
| API Key (apiKey)        | 是   | 由 Moka People 提供，作为 Basic Auth 的 username 使用，password 为空               |
| 企业租户 ID (entCode)   | 是   | 租户唯一 ID，由客户成功经理（CSM）提供                                              |
| RSA 私钥 (privateKey)   | 是   | PKCS#8 编码的 RSA 私钥 Base64 字符串，裸 Base64 或完整 PEM 均可，签名工具会自动适配 |

> 💡 **接口编码 (`apiCode`)**：需在每个节点操作的参数中单独填写（对应 Moka People 后台「设置」→「对外接口设置」中各接口的编码）。

## 鉴权机制说明

Moka People API 的鉴权由两部分组成：

1. **HTTP Header**：`Authorization: Basic Base64(apiKey:)`（冒号必须保留，password 为空）
2. **Query Params**：每个请求都需附带以下公共参数（部分接口如「员工任职数据」还支持可选 `userName`）

| 参数        | 说明                                                 |
| ----------- | ---------------------------------------------------- |
| `entCode`   | 租户唯一 ID                                          |
| `apiCode`   | 当前接口对应的接口编码（在 Moka People 后台配置）    |
| `nonce`     | 随机字符串，长度不超过 8 位，5 分钟内不重复          |
| `timestamp` | 毫秒级时间戳（与服务器时间偏差不超过 3 分钟）        |
| `sign`      | 见下文签名算法                                       |

### 签名算法（md5WithRsa）

1. 将所有 Query Params **不含 `sign`** 按 key 字典序排序
2. 拼接为 `k1=v1&k2=v2&...` 格式（不做 url-encode）
3. 使用 RSA 私钥执行 `MD5withRSA` 签名
4. 对签名结果做 Base64 编码作为 `sign` 值

## 📝 许可证

MIT License

## 🆘 支持

- 📧 邮箱：luka.cat.mimi@gmail.com
- 🐛 [问题反馈](https://github.com/luka-n8n-nodes/n8n-nodes-moka-people/issues)
