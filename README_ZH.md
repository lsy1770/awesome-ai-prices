# Awesome AI API Prices（主流大模型 API 每日低价榜）

<p align="center">
  <strong>每日自动更新 Top 20 旗舰大模型 API 价格与每模型 Top 3 最低价可用中转渠道</strong><br>
  统一折算每百万 Token 人民币成本，数据来自 <a href="https://aipricedb.com/model-prices?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices_zh">AIPricedb（AI 价格库）</a>。
</p>

<p align="center">
  <a href="https://aipricedb.com/model-prices?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices_zh"><img alt="在线比价" src="https://img.shields.io/badge/%E5%9C%A8%E7%BA%BF%E6%AF%94%E4%BB%B7-aipricedb.com-0f766e"></a>
  <a href="https://aipricedb.com/calculator?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices_zh"><img alt="Token 成本计算器" src="https://img.shields.io/badge/%E5%B7%A5%E5%85%B7-Token%20%E8%AE%A1%E7%AE%97%E5%99%A8-176bff"></a>
  <a href="https://aipricedb.com/model-verification?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices_zh"><img alt="模型真假检测" src="https://img.shields.io/badge/%E5%B7%A5%E5%85%B7-%E6%A8%A1%E5%9E%8B%E9%AA%8C%E7%9C%9F-0ea5e9"></a>
  <a href="README.md"><img alt="English" src="https://img.shields.io/badge/README-English-234e70"></a>
</p>

## Top 20 旗舰模型最低价摘要（每模型展示 Top 3 可用渠道）

本表仅保留每个旗舰模型折算人民币成本最低的前 3 家可用渠道摘要；点击任意模型可查看**全部渠道报价、近 7 天端点可用率、缓存价与实时检测状态**。

<!-- AIPRICEDB:TOP_MODELS:START -->
> 暂无已同步报价，请配置 `AIPRICEDB_API_KEY` 后运行 `npm run update`，或直接访问 [AIPricedb 模型比价矩阵](https://aipricedb.com/model-prices?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices_zh)。
<!-- AIPRICEDB:TOP_MODELS:END -->

## 站内实用工具

| 工具 | 用途 |
| --- | --- |
| [API 模型全量比价矩阵](https://aipricedb.com/model-prices?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices_zh) | 统一对比美元、人民币与 New API/One API 倍率渠道的真实成本。 |
| [Prompt / Token 成本计算器](https://aipricedb.com/calculator?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices_zh) | 粘贴 Prompt 或输入预期用量，一键算出各渠道单次与月度账单。 |
| [中转站稳定性与延迟排行](https://aipricedb.com/transit?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices_zh) | 查看近 7 天端点成功率、延迟波形、充值倍率与模型列表。 |
| [AI 模型指纹与一致性检测](https://aipricedb.com/model-verification?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices_zh) | 填写临时 Key 在线检测 API 响应速度、协议一致性与模型真实身份。 |
| [AI 会员与代充价格大全](https://aipricedb.com/prices?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices_zh) | 对比 ChatGPT Plus、Claude Pro、Gemini Pro 等官方订阅与第三方渠道报价。 |

## 每日自动同步配置说明

1. 在 AIPricedb 服务端 `PUBLIC_READ_API_KEYS` 中分配一个专用的只读 Bearer Key（例如 `github-awesome:<random-key>`）。
2. 在本 GitHub 仓库的 **Settings → Secrets and variables → Actions** 中添加 Secret：`AIPRICEDB_API_KEY`。
3. 工作流 [update-prices.yml](.github/workflows/update-prices.yml) 每天北京时间 `09:00`（`01:00 UTC`）自动拉取最新报价，仅导出 Top 20 模型 × Top 3 低价渠道写入 `data/top-models.json` 并更新中英文 README，有变化时自动提交推送。

### 本地运行与测试

```bash
AIPRICEDB_API_KEY="your-readonly-key" npm run update
npm test
```

## 许可证

[Apache-2.0](LICENSE)
