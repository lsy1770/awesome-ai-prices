# Awesome AI API Prices

<p align="center">
  <strong>Daily updated Top 20 flagship LLM API prices & Top 3 lowest-cost available gateways</strong><br>
  Unified CNY/USD per-million-token comparison powered by <a href="https://aipricedb.com/en/model-prices?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices">AIPricedb</a>.
</p>

<p align="center">
  <a href="https://aipricedb.com/en/model-prices?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices"><img alt="Live Database" src="https://img.shields.io/badge/Live-aipricedb.com-0f766e"></a>
  <a href="https://aipricedb.com/en/calculator?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices"><img alt="Token Cost Calculator" src="https://img.shields.io/badge/Tool-Cost%20Calculator-176bff"></a>
  <a href="https://aipricedb.com/en/model-verification?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices"><img alt="Model Authenticity Check" src="https://img.shields.io/badge/Tool-Model%20Verification-0ea5e9"></a>
  <a href="README_ZH.md"><img alt="简体中文" src="https://img.shields.io/badge/README-%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-234e70"></a>
</p>

## Top 20 Flagship LLM API Prices (Top 3 Available Gateways)

Only the top 3 lowest-cost available gateways per flagship model are shown here. Click any model to view **all gateways, 7-day uptime telemetry, cache pricing, and live availability** on AIPricedb.

<!-- AIPRICEDB:TOP_MODELS:START -->
> No synced quotes yet. Configure `AIPRICEDB_API_KEY` and run `npm run update`, or view live prices on [AIPricedb Model Price Matrix](https://aipricedb.com/en/model-prices?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices).
<!-- AIPRICEDB:TOP_MODELS:END -->

## Useful Tools on AIPricedb

| Tool | Description |
| --- | --- |
| [Full Model Price Matrix](https://aipricedb.com/en/model-prices?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices) | Compare every tracked LLM API across CNY, USD, and multiplier gateways. |
| [Token Cost Calculator](https://aipricedb.com/en/calculator?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices) | Paste a prompt or set input/output/cache tokens to rank monthly bills across gateways. |
| [Gateway Uptime & Latency](https://aipricedb.com/en/transit?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices) | Review 7-day endpoint availability, response latency, and supported model lists. |
| [AI Model Verification](https://aipricedb.com/en/model-verification?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices) | Test your API key with 1–355 numerical distribution fingerprinting and protocol checks. |
| [AI Subscription Prices](https://aipricedb.com/prices?utm_source=github&utm_medium=readme&utm_campaign=awesome_ai_api_prices) | Compare ChatGPT Plus, Claude Pro, Gemini Pro, and regional App Store pricing. |

## How Daily Auto-Sync Works

1. Add a read-only Bearer token from AIPricedb (`PUBLIC_READ_API_KEYS`) as the GitHub repository secret `AIPRICEDB_API_KEY`.
2. GitHub Actions ([update-prices.yml](.github/workflows/update-prices.yml)) runs daily at `01:00 UTC` (`09:00 Asia/Shanghai`) and on manual dispatch.
3. `scripts/update-prices.mjs` fetches currently available quotes, converts USD/CNY/multiplier pricing onto one unified CNY scale, exports only the Top 20 flagship models × Top 3 lowest-cost gateways to `data/top-models.json`, and updates `README.md` and `README_ZH.md`.

### Run Locally

```bash
AIPRICEDB_API_KEY="your-readonly-key" npm run update
npm test
```

## License

[Apache-2.0](LICENSE)
