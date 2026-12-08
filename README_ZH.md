# Awesome AI API & Subscription Prices（大模型 API 与 AI 订阅每日低价榜）

<p align="center">
  <strong>每日自动更新：Top 20 旗舰 API 最低价 Top 3、全球各区 AI 订阅最低价、站内会员/代充/成品号最低价摘要</strong><br>
  统一折算人民币成本，实时数据来自 <a href="https://aipricedb.com/model-prices?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices_zh">AIPricedb（AI 价格库）</a>。
</p>

<p align="center">
  <a href="https://aipricedb.com/model-prices?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices_zh"><img alt="API 比价" src="https://img.shields.io/badge/API%20%E6%AF%94%E4%BB%B7-aipricedb.com-0f766e"></a>
  <a href="https://aipricedb.com/app-prices?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices_zh"><img alt="各区订阅" src="https://img.shields.io/badge/%E5%85%A8%E7%90%83-%E5%90%84%E5%8C%BA%E8%AE%A2%E9%98%85-2563eb"></a>
  <a href="https://aipricedb.com/calculator?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices_zh"><img alt="Token 成本计算器" src="https://img.shields.io/badge/%E5%B7%A5%E5%85%B7-Token%20%E8%AE%A1%E7%AE%97%E5%99%A8-176bff"></a>
  <a href="README.md"><img alt="English" src="https://img.shields.io/badge/README-English-234e70"></a>
</p>

## 1. Top 20 旗舰 LLM API 最低价摘要（每模型 Top 3 可用渠道）

本表仅保留每个旗舰模型折算人民币成本最低的前 3 家可用渠道摘要；点击任意模型可查看**全部渠道报价、近 7 天端点可用率、缓存价与实时检测状态**。

<!-- AIPRICEDB:TOP_MODELS:START -->
> 暂无已同步报价，请配置 `AIPRICEDB_API_KEY` 后运行 `npm run update`，或直接访问 [AIPricedb 模型比价矩阵](https://aipricedb.com/model-prices?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices_zh)。
<!-- AIPRICEDB:TOP_MODELS:END -->

## 2. 全球各地区 AI 订阅最低价摘要（App Store 各区 vs 美区）

汇总主流 AI 应用在苹果全球各区的官方内购最低月付价、对应低价区与相对美区的省钱比例；点击应用名可查看全部国家/地区与年付套餐。

<!-- AIPRICEDB:APP_PRICES:START -->
> 暂无已同步地区订阅数据，查看实时全球各区价格请访问 [AIPricedb 各区订阅比价](https://aipricedb.com/app-prices?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices_zh)。
<!-- AIPRICEDB:APP_PRICES:END -->

## 3. 站内热门 AI 会员 / 代充 / 成品号最低价摘要

汇总 AIPricedb 站内当前显示**有货**的热门 AI 商品最低价、形态与收录来源数；点击商品名查看完整渠道列表、库存与风险标记。

<!-- AIPRICEDB:SITE_OFFERS:START -->
> 暂无已同步站内商品数据，查看实时报价与库存请访问 [AIPricedb AI 会员与账号价格大全](https://aipricedb.com/prices?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices_zh)。
<!-- AIPRICEDB:SITE_OFFERS:END -->

## 站内实用工具

| 工具 | 用途 |
| --- | --- |
| [API 模型全量比价矩阵](https://aipricedb.com/model-prices?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices_zh) | 统一对比美元、人民币与 New API/One API 倍率渠道的真实成本。 |
| [全球各区订阅价格对比](https://aipricedb.com/app-prices?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices_zh) | 对比 ChatGPT、Claude、Gemini、Grok 等在苹果各区的官方低价。 |
| [Prompt / Token 成本计算器](https://aipricedb.com/calculator?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices_zh) | 粘贴 Prompt 或输入预期用量，一键算出各渠道单次与月度账单。 |
| [中转站稳定性与延迟排行](https://aipricedb.com/transit?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices_zh) | 查看近 7 天端点成功率、延迟波形、充值倍率与模型列表。 |
| [AI 模型指纹与一致性检测](https://aipricedb.com/model-verification?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices_zh) | 填写临时 Key 在线检测 API 响应速度、协议一致性与模型真实身份。 |

## 每日自动同步配置说明

1. 在 AIPricedb 服务端 `PUBLIC_READ_API_KEYS` 中分配一个专用的只读 Bearer Key（例如 `github-awesome:<random-key>`）。
2. 在本 GitHub 仓库的 **Settings → Secrets and variables → Actions** 中添加 Secret：`AIPRICEDB_API_KEY`。
3. 工作流 [update-prices.yml](.github/workflows/update-prices.yml) 每天北京时间 `09:00`（`01:00 UTC`）自动同步三张摘要表到 `data/*.json` 与中英文 README，有变化时自动提交推送。

### 本地运行与测试

```bash
AIPRICEDB_API_KEY="your-readonly-key" npm run update
npm test
```

## 许可证

[Apache-2.0](LICENSE)
