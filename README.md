# Awesome AI API & Subscription Prices

<p align="center">
  <strong>Daily updated LLM API prices (Top 20 × Top 3), global regional AI subscription lows, and live marketplace lows</strong><br>
  Unified CNY/USD comparison powered by <a href="https://aipricedb.com/en/model-prices?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices">AIPricedb</a>.
</p>

<p align="center">
  <a href="https://aipricedb.com/en/model-prices?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices"><img alt="Live Database" src="https://img.shields.io/badge/Live-aipricedb.com-0f766e"></a>
  <a href="https://aipricedb.com/en/app-prices?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices"><img alt="Regional Subscriptions" src="https://img.shields.io/badge/Global-Regional%20Prices-2563eb"></a>
  <a href="https://aipricedb.com/en/calculator?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices"><img alt="Token Cost Calculator" src="https://img.shields.io/badge/Tool-Cost%20Calculator-176bff"></a>
  <a href="README_ZH.md"><img alt="简体中文" src="https://img.shields.io/badge/README-%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-234e70"></a>
</p>

## 1. Top 20 Flagship LLM API Prices (Top 3 Available Gateways)

Only the top 3 lowest-cost available gateways per flagship model are shown here. Click any model to view **all gateways, 7-day uptime telemetry, cache pricing, and live availability** on AIPricedb.

<!-- AIPRICEDB:TOP_MODELS:START -->
> No synced quotes yet. Configure `AIPRICEDB_API_KEY` and run `npm run update`, or view live prices on [AIPricedb Model Price Matrix](https://aipricedb.com/en/model-prices?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices).
<!-- AIPRICEDB:TOP_MODELS:END -->

## 2. Global Regional AI Subscription Lows (App Store Regions vs US)

Compare which App Store country offers the lowest official subscription rate for ChatGPT, Claude, Gemini, Grok, and other AI apps. Click any app to inspect all regions and billing cycles.

<!-- AIPRICEDB:APP_PRICES:START -->
> No synced regional subscription data yet. View live global pricing on [AIPricedb Regional App Prices](https://aipricedb.com/en/app-prices?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices).
<!-- AIPRICEDB:APP_PRICES:END -->

## 3. Site-Wide Lowest In-Stock AI Subscriptions, Top-Ups & Accounts

Summary of the lowest currently in-stock offers tracked on AIPricedb across official subscriptions, top-ups, redeem codes, and accounts.

<!-- AIPRICEDB:SITE_OFFERS:START -->
> No synced marketplace offers yet. View live offers and stock on [AIPricedb AI Price Index](https://aipricedb.com/prices?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices).
<!-- AIPRICEDB:SITE_OFFERS:END -->

## Useful Tools on AIPricedb

| Tool | Description |
| --- | --- |
| [Full Model Price Matrix](https://aipricedb.com/en/model-prices?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices) | Compare every tracked LLM API across CNY, USD, and multiplier gateways. |
| [Regional App Store Prices](https://aipricedb.com/en/app-prices?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices) | Compare official AI subscription pricing across global App Store regions. |
| [Token Cost Calculator](https://aipricedb.com/en/calculator?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices) | Paste a prompt or set input/output/cache tokens to rank monthly bills across gateways. |
| [Gateway Uptime & Latency](https://aipricedb.com/en/transit?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices) | Review 7-day endpoint availability, response latency, and supported model lists. |
| [AI Model Verification](https://aipricedb.com/en/model-verification?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices) | Test your API key with 1–355 numerical distribution fingerprinting and protocol checks. |

## How Daily Auto-Sync Works

1. Add a read-only Bearer token from AIPricedb (`PUBLIC_READ_API_KEYS`) as the GitHub repository secret `AIPRICEDB_API_KEY`.
2. GitHub Actions ([update-prices.yml](.github/workflows/update-prices.yml)) runs daily at `01:00 UTC` (`09:00 Asia/Shanghai`) and on manual dispatch.
3. `scripts/update-prices.mjs` fetches bounded summaries from `/api/v1/transit-model-prices`, `/api/v1/app-prices`, and `/api/v1/offers`, updates `data/*.json`, and refreshes `README.md` and `README_ZH.md`.

### Run Locally

```bash
AIPRICEDB_API_KEY="your-readonly-key" npm run update
npm test
```

## License

[Apache-2.0](LICENSE)
