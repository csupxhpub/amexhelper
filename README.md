# Amex Helper

Amex Helper 用于导出 American Express 卡片余额、Membership Rewards 积分、Benefits 使用状态及交易明细，输出 CSV 文件。默认 `all` 仅包含前三类；独立 `transactions` 模式默认年度全量，也支持指定日期区间。

本仓库直接使用 `dist/` 下的文件：

- `dist/amex-helper.user.js`：油猴脚本，适合单个已登录 Amex 浏览器会话。
  导出面板只在 Overview 和 Dashboard 显示。主会话保活默认开启，支持已登录的 Amex HTTPS 顶层页面，包括虚拟卡管理页。点击面板“Keep Alive ON”或油猴菜单“Toggle Amex Keep Alive”可关闭，刷新和新开标签会保留选择。每轮间隔约 1～3 分钟。主标签关闭后其他适用标签可接管。开启后会自动确认各标签的官方空闲续期提示，不延长虚拟卡二次授权。离开设备前请停止并退出账户。
- `dist/amex-data-fetcher.mjs`：批量导出脚本，支持 HubStudio 和 AdsPower；一个浏览器 Profile 对应一个 Amex 账号。
- `dist/amex-profile-cleanup.mjs`：在导出和授权均已完成后，将已打开的目标 Profile 清理为一个 Amex Overview 标签页。

## 先选一种用法

只想在当前登录的页面下载 CSV，按下方「油猴脚本」安装浏览器扩展和脚本即可。想一次处理多个账号，下载完整的 `dist/` 目录，并安装 Node.js。**AdsPower 和 HubStudio 二选一**，只按已有 Profile 所在平台的章节安装和配置。

批量导出使用 **Node.js 22.4 或更新的 LTS 版本**。先在 PowerShell 或终端运行 `node --version`。缺少时，Windows 可执行 `winget install --id OpenJS.NodeJS.LTS --exact`；其他系统使用 [Node.js 官方安装包](https://nodejs.org/en/download)。安装后重新打开终端，在包含 `dist/` 的目录执行 `node dist/amex-data-fetcher.mjs --help`，看到用法即表示命令可以启动。已有构建产物可直接使用。此处导出本地 CSV 无需 `gws` 或 Google 授权。

使用助手时，可以请它安装缺少的 Node.js、检查 `dist/` 是否完整，并按所选后端创建一个示例配置。打开 Profile 后，在 Amex 页面完成登录。

多账号数据导出（含普通数据与交易明细）使用同一个命令传入所有目标 Profile，默认最多并发 4 个。脚本依次等待需要恢复登录的 Profile，并依次写入汇总文件；需要串行时可传 `--serial`。

### 每个 Profile 完成后的标签页清理

确认当前 Profile 的导出、验证及对应汇总全部完成后，运行以下命令收尾。串行导出时，在开始下一户前收尾。

```bash
node dist/amex-profile-cleanup.mjs --config amex-login.local.ini --profile 03
```

命令按配置里的账号短编号选择已经打开的 Profile，验证 Amex Overview 地址与登录会话并保留既有标签页。重复传入 `--profile` 可清理多个已完成的 Profile。

## 油猴脚本

油猴脚本在已登录的 Amex 页面中导出 CSV，无需 AdsPower Local API。

### 安装

1. Chrome 安装 Tampermonkey 扩展：`https://chromewebstore.google.com/detail/tampermonkey/dhdgffkkebhmkfjojejmpbldmpobfkfo`。
2. 打开 `chrome://extensions/`，进入 Tampermonkey 详情页，开启 `Allow User Scripts`。
3. 新建用户脚本，粘贴 `dist/amex-helper.user.js` 的全部内容。
4. 保存并启用脚本。

### 使用

1. 打开 `https://global.americanexpress.com/overview`。
2. 登录 Amex 账号。
3. 展开右下角 `Amex Helper` 悬浮按钮，输入 `Amex Account Index`，例如 `00`；每个 Amex 账号使用一个独立 Index。
4. 点击对应按钮导出 CSV。

### 说明

输出文件：

- `{index}_balance_{yyyymmdd}.csv`
- `{index}_mr_{yyyymmdd}.csv`
- `{index}_benefits_{yyyymmdd}.csv`
- `{index}_transactions_{YYYYMMDD}_{YYYYMMDD}.csv` 保存指定区间的普通流水。
- `{index}_virtual_transactions_{YYYYMMDD}_{YYYYMMDD}.csv` 保存同一区间的虚拟卡结算，含所属主卡、别名和尾号。

在面板选好 From 和 To 后，点击 **Transactions CSV** 旁的 **Export**，浏览器会下载两份文件。读取不完整的文件会加上 `_partial`。Amex 要求二次授权时，导出面板会显示管理页链接、步骤和五分钟倒计时。在已有虚拟卡上点击 **View Card details**，按 Amex 提示完成验证，导出会自动继续。同一批次再次要求验证时会重新计时。

## AdsPower 批量导出

**AdsPower Local API 至少需要 Professional 付费套餐，免费版不支持。** [AdsPower 官方套餐对比](https://www.adspower.com/pricing)

从 [AdsPower 官网](https://www.adspower.com/download)安装客户端，并在其中启动 Local API、创建或选定 Profile。可选用[官方 AdsPower CLI](https://github.com/AdsPower/adspower-browser)，运行 `npm install -g adspower-browser` 安装，在已配置 `ADS_API_KEY` 的终端执行 `ads start`、`ads get-browser-list`。CLI 默认环境与桌面端独立，使用前确认能找到需要的 Profile。

在包含 `dist/` 的目录新建 `amex-login.local.ini`，复制以下内容并替换 Profile ID。API 开启安全验证时，在启动导出的终端配置 `ADS_API_KEY`。

```ini
[general]
browser_provider = adspower
base_url = http://127.0.0.1:50325
keep_open = true

[profile.00]
adspower_profile_id = replace-with-adspower-profile-id
account_index = 00
```

```bash
node dist/amex-data-fetcher.mjs --config amex-login.local.ini --mode all --out ./exports
```

使用本机 Chrome 内核 Profile。若脚本提示会话已过期，在对应窗口登录后继续导出。
导出结果在 `exports/`。需要交易明细时，使用 `--mode transactions`。

## HubStudio 批量导出

### 安装

1. 安装 HubStudio Desktop：`https://www.hubstudio.cn/download/`。
2. 在 HubStudio 中创建或导入 Profile，一个 Amex 账号对应一个 Profile；在 Profile / 环境列表中查看或复制每个 Profile 的 `containerCode`。
3. 运行脚本前保持 HubStudio Desktop 打开。

### 使用

HubStudio Desktop 本地 API 默认为 `http://127.0.0.1:6873`。
每个 Amex 账号传入一个 `--profile <containerCode>=<index>`；多个账号重复传入多个 `--profile`。

示例：

```bash
node dist/amex-data-fetcher.mjs \
  --profile 1474900026=00 \
  --profile 1474900027=01 \
  --mode all \
  --out ./exports
```

只导出 Benefits：

```bash
node dist/amex-data-fetcher.mjs \
  --base-url http://127.0.0.1:6873 \
  --profile 1474900026=00 \
  --profile 1474900027=01 \
  --mode benefits \
  --out ./exports \
  --keep-open
```

### 说明

参数说明：

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `--base-url <url>` | 随后端选择 | 本地 API 地址。AdsPower 默认本机 50325，HubStudio 默认本机 6873。仅 HubStudio 支持 `HUBSTUDIO_BASE_URL`。 |
| `--profile <containerCode>=<index>` | 无 | Profile 与 Amex Account Index 的映射；多个 Profile 重复传入。 |
| `--config <file>` | 无 | 从共享 INI 或原有 JSON 配置读取 Profile 列表；可替代 `--profile`。 |
| `--out <dir>` | `./amex_export_{yyyymmdd}` | CSV 输出目录。 |
| `--mode <mode>` | `all` | 可选 `all`、`balance`、`mr`、`benefits`、`transactions`；`all` 不含交易明细。 |
| `--parallel` / `--serial` / `--concurrency N` | 默认并发 4 | 用 `--serial` 强制串行，用 `--concurrency N` 设置并发上限。 |
| `--year YYYY` | 当前自然年 | 交易模式默认年度全量；与显式日期区间互斥。 |
| `--from` / `--to` | 无 | 可选的 `YYYY-MM-DD` 闭区间，必须成对提供，不能与 `--year` 混用。 |
| `--merchant <name>` | 无 | 可重复的虚拟卡对账提示，不过滤交易明细。 |
| `--virtual-alias-evidence <file>` | 无 | 可选的本地 JSON，用已核实的别名补充普通流水。 |
| `--login-timeout-ms <ms>` | `600000` | 等待手工登录或验证的最长时间。 |
| `--keep-open` | 关闭 | 导出完成后保留所选 Profile 的浏览器窗口。 |
| `--close-on-complete` | 关闭 | 覆盖配置中的 `keep_open = true`，导出后关闭窗口。 |
| `--help` / `-h` | 无 | 显示帮助。 |

推荐直接复用 `amex-login.local.ini`。脚本会读取 `[general]` 中的 `base_url`、`login_timeout_ms`、`keep_open`，并处理所有已启用的 `[profile.xx]`。其中的账号密码不会被读取用于数据导出。

CLI 交易模式把年度普通流水和虚拟卡结算分别写入 `<out>/transactions/{year}/{index}_transactions_{year}.csv` 和 `<out>/transactions/{year}/{index}_virtual_transactions_{year}.csv`。显式日期区间的两份文件写入 `<out>/transactions/ranges/`，文件名包含起止日期。仅当存在登录失败、主卡流水拉取/分页失败、`CDP_CONNECTION_CLOSED`、网络异常、非 403 的接口故障或账户级异常时，对应文件才标记 `_partial`、保留已有完整文件与汇总并以非零退出码结束；若仅出现虚拟卡接口 HTTP 403 或非致命虚拟卡对账/别名告警（如 `ambiguous alias`、`unmatched settlement`），会继续打印 warning，同时正常写出各账户正式文件与汇总并以退出码 0 结束。

原有 JSON `--config` 仍然兼容，例如：

```json
{
  "profiles": [
    { "containerCode": "1474900026", "index": "00", "label": "amex-00" },
    { "containerCode": "1474900027", "index": "01", "label": "amex-01" }
  ]
}
```

## CSV 字段说明

### 虚拟卡明细

使用虚拟卡创建与导出 Skill 时，两种操作都生成同一种 CSV，每张虚拟卡一行，包含所属主卡、持卡人名和姓、别名、卡号、到期月、到期年和 CVV。创建时只收录本次新建的卡；导出已有卡时可以选择全部或指定别名范围。例如，导出别名 10 至 19 的已有卡，可用 `--out ./exports/01_bg_67890_10-19.csv` 指定文件名。

### 账户数据

余额和 Benefits 都只导出 Basic 卡。

单个 Profile：

- `{index}_balance_{yyyymmdd}.csv`
- `{index}_mr_{yyyymmdd}.csv`
- `{index}_benefits_{yyyymmdd}.csv`

汇总文件：

- `all_balance_{yyyymmdd}.csv`
- `all_mr_{yyyymmdd}.csv`
- `all_benefits_{yyyymmdd}.csv`

Balance CSV：

```csv
card,open date,limit,available,st day,st date,st balance,remaining,total balance,pending,final balance,is due,min due amount,due date,next st date,next due amount,next due date,yr spend,1_spend,2_spend,3_spend,4_spend,5_spend,6_spend,7_spend,8_spend,9_spend,10_spend,11_spend,12_spend,,card ending,description,account_token,account_key,embossed_name
```

字段说明：

| 字段 | 说明 |
| --- | --- |
| `card` | 卡片名称，格式为 `{index}_{product_prefix}_{card_ending}`。 |
| `open date` | 开卡日期。 |
| `limit` | 信用额度；No Preset Spending Limit 卡显示 `unlimited`。 |
| `available` | 可用额度；No Preset Spending Limit 卡显示 `unlimited`。 |
| `st day` | 最近账单日的日期数字，例如 `15.`。 |
| `st date` | 最近账单日期。 |
| `st balance` | 最近一期 statement balance。 |
| `remaining` | 最近一期账单剩余未还金额。 |
| `total balance` | 当前账单余额。 |
| `pending` | 尚未计入 `total balance` 的 Pending Debit 消费之和。Pending Credit 还款通常已反映在 `total balance` 中，不重复扣减。 |
| `final balance` | `total balance + pending`，用于估算待入账消费全部入账后的余额。 |
| `is due` | 当前是否有到期付款要求。 |
| `min due amount` | 最低应还金额。 |
| `due date` | 当前付款到期日。 |
| `next st date` | 下一账单日。 |
| `next due amount` | `final balance - remaining`，用于估算下一期应还金额。 |
| `next due date` | 下一账单日后 25 天。 |
| `yr spend` | 当年 Account Activity 汇总中的 `standard.newCharges`。 |
| `1_spend` 至 `12_spend` | 当年 1～12 月按入账月份归集的已入账消费。逐笔交易无法与 `yr spend` 对上时，整组月度数据留空。 |
| 空字段 | 分隔列，便于把余额字段和卡片元数据分开。 |
| `card ending` | 卡片尾号。 |
| `description` | 卡片产品名称。 |
| `account_token` | Amex account token。 |
| `account_key` | Amex account key。 |
| `embossed_name` | 卡面姓名。 |

Balance CSV 最后一行为 `total`。金额字段保留 2 位小数；如果任一卡片为 `unlimited`，`limit` 和 `available` 汇总显示为非 `unlimited` 数值之和加 `+unlimited`。

MR CSV：

```csv
acc no,cards,mr account,earned,all redeemed,airlines redeemed,35% redeem left,pending,est pending,balance,account default card,mr default card
```

MR 的 `account default card` 沿用 Travel GraphQL 的 `data.membership[].demographics.isTopCard`，仅标记登录账号默认卡所属池。每池的 `mr default card` 取 ReadCardAccountVitals.v1 的 `loyaltyAccounts[].relationships[]` 中唯一的 `primary=true` 信用卡关系（Primary Card）。按 `loyaltyAccountIdentifier` 分池，用关系的 `accountToken` 关联 Member 的 `account_token`，同池各卡证据必须一致。两列均写原始卡片 Key，可能不同，不能用首卡、角色、当前选择或另一列代填。缺失、冲突或无法唯一映射时留空。小计和总计两列均空。历史 CSV 的 `default card` 只对应 `account default card`。

字段说明：

| 字段 | 说明 |
| --- | --- |
| `acc no` | MR 账户编号，格式为 `{index}_{序号}`，序号从 `00` 开始。 |
| `cards` | 该 MR 账户下的 Business Platinum 卡，格式为 `{card}_{airline code}_{额度}`；额度为 Vitals 的信用额度、`unlimited` 或 `unknown`，多张卡用换行分隔。 |
| `mr account` | MR 账号。 |
| `earned` | 已获得积分。 |
| `all redeemed` | Dashboard 的 `loyaltyBalances.used`。 |
| `est pending` | 已出账单待到账积分 + BG、BP 未出账单重算积分；从原 pending 中替换已包含的 QUALIFIED 部分，避免重复累计，并以原 pending 为下限。BG 年度 $150,000 上限按 4x／1x，BP 年度 $2,000,000 上限按 2x／1x。拆分、分类或退款证据不足时使用 Dashboard 的原始 pending。 |
| `airlines redeemed` | `all redeemed - 当年已入账航司转点净额`；名称保留当前 CSV 接口，差额不是精确的合资格机票兑换额。 |
| `35% redeem left` | `max(0, round(1000000 / 0.35 - airlines redeemed))` 的估计值；转点明细或 token 不可用、分类未知或总额不一致时留空。 |
| `pending` | Pending 积分。 |
| `balance` | 当前可用积分。 |

MR CSV 最后一行为 `total`，汇总 `earned`、`pending`、`est pending` 和 `balance`；任一组成行的 `est pending` 不可用时，其估值合计留空，不把未知当作 0。没有 Business Platinum 卡时，`cards` 显示 `NA`；Business Platinum 未登记航司时，`airline code` 显示 `NULL`。航司转点从 `ReadLoyaltyTransactions.v3` 分页读取，只累计当年已入账且属于已知航司的净转点，去重并抵减冲回；详细口径见 [Data Fetcher](skills/amex-data-fetcher/README.md)。

命令行和油猴以核对过的 BG 逐笔 `QUALIFIED` 积分为基线。v3 返回 1X 时，结合本期商户类别排名和年度剩余额度判断能否上调，历史同商户的 4X 可佐证分类。本期 Pay With Points 贷记计入 v3 核实的积分调整，无法核实时保留 Dashboard pending。缺少倍率或分类时仅补读当前账期，年度额度证据不足时才补读全年。日志区分重算结果等于原值和估值回退，MR CSV 照常导出。

Benefits CSV：

```csv
acc no,card,card ending,product,benefit id,benefit name,category,period,status,used amount,total amount,remaining amount,currency,unit,enrollment status,airline code,period start,period end,last updated
```

字段说明：

| 字段 | 说明 |
| --- | --- |
| `acc no` | Amex Account Index。 |
| `card` | 卡片名称，格式为 `{index}_{product_prefix}_{card_ending}`。 |
| `card ending` | 卡片尾号。 |
| `product` | 卡片产品名称。 |
| `benefit id` | Benefit 标识。 |
| `benefit name` | Benefit 名称。 |
| `category` | Benefit 分类，由 benefit 名称归类，例如 airline、hotel、dell、wireless、generic。 |
| `period` | Benefit 周期；`CalenderYear` 输出 `Annual`，`Monthly` 输出 `Monthly`，`QuarterYear` 输出 `Quarterly`，`HalfYear` 输出 `Semi-Annual`。 |
| `status` | 使用状态，统一输出为 `Completed`、`In Progress`、`Not Started` 或 `Unknown`。 |
| `used amount` | 已使用金额或数量。 |
| `total amount` | 总额度。 |
| `remaining amount` | 剩余额度。 |
| `currency` | 金额币种。 |
| `unit` | 额度单位。 |
| `enrollment status` | 登记状态；不需要登记时显示 `NOT_REQUIRED`。 |
| `airline code` | 仅 Business Platinum 的航司报销权益行输出航司代码，未登记时为 `NULL`；其他权益行留空。 |
| `period start` | Benefit 当前周期开始日期。 |
| `period end` | Benefit 当前周期结束日期。 |
| `last updated` | 更新时间；没有数据时为空。 |

## 交易读取耗时与并发

`--serial` 让账号依次运行。需要单账号按原有上限并行读取虚拟卡历史时，可加 `--virtual-concurrency 4`，允许 1 到 4，未设置时沿用账号并发值。遇到限流保留原退避策略。指定日期区间仍会按年分页读取，之后筛选日期和核对虚拟卡历史，短日期区间也可能耗时数分钟。

`AMEX_TIMING` 行仅显示阶段及数值。`activity_ms` 为主卡读取，`virtual_ms` 含资格、列表与历史，`reconcile_ms` 为本地核对。逐卡的 `inventory_ms`、`pending_count` 和 `history_ms` 用于定位瓶颈。检查成功、跳过和警告数量，遇到 403 要报告覆盖缺口。
