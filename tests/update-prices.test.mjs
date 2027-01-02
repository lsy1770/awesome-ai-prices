import assert from "node:assert/strict";
import test from "node:test";
import {
  buildRegionalAppPricesSnapshot,
  buildSiteLowestOffersSnapshot,
  buildTopModelsSnapshot,
  deriveEffectiveCnyCost,
  END_MARKER,
  modelLandingSlug,
  renderMarkdownTable,
  renderRegionalAppPricesTable,
  renderSiteLowestOffersTable,
  renderStatsDashboard,
  replaceMarkerBlock,
  START_MARKER,
} from "../scripts/update-prices.mjs";

test("buildTopModelsSnapshot caps Top 20 flagship models and Top 3 lowest-cost available gateways without leaking unavailable quotes", () => {
  const quotes = [
    // Flagship model with 4 available channels + 1 unavailable cheaper channel + 1 high-completion trap
    {
      channelId: "ch-1",
      channelName: "Alpha Relay",
      channelSlug: "alpha-relay",
      canonicalModelId: "claude-sonnet-4-5",
      advertisedModel: "claude-sonnet-4-5",
      modelVendor: "Anthropic",
      groupId: "default",
      pricingMode: "token_price",
      currency: "USD",
      inputPerMillion: 2.0,
      outputPerMillion: 10.0,
      compositeMultiplier: 0.5,
      completionRatio: null,
      availability: "available",
      observedAt: "2026-12-08T01:00:00.000Z",
    },
    {
      channelId: "ch-2",
      channelName: "Beta CNY",
      channelSlug: "beta-cny",
      canonicalModelId: "claude-sonnet-4-5",
      advertisedModel: "claude-sonnet-4-5",
      modelVendor: "Anthropic",
      groupId: "default",
      pricingMode: "token_price",
      currency: "CNY",
      inputPerMillion: 10.0,
      outputPerMillion: 40.0,
      compositeMultiplier: null,
      completionRatio: null,
      availability: "available",
      observedAt: "2026-12-08T01:05:00.000Z",
    },
    {
      channelId: "ch-3",
      channelName: "Gamma Ratio",
      channelSlug: "gamma-ratio",
      canonicalModelId: "claude-sonnet-4-5",
      advertisedModel: "claude-sonnet-4-5",
      modelVendor: "Anthropic",
      groupId: "default",
      pricingMode: "ratio",
      currency: null,
      inputPerMillion: null,
      outputPerMillion: null,
      compositeMultiplier: 0.8,
      completionRatio: 15,
      availability: "available",
      observedAt: "2026-12-08T01:00:00.000Z",
    },
    {
      channelId: "ch-4",
      channelName: "Delta Expensive",
      channelSlug: "delta-expensive",
      canonicalModelId: "claude-sonnet-4-5",
      advertisedModel: "claude-sonnet-4-5",
      modelVendor: "Anthropic",
      groupId: "default",
      pricingMode: "token_price",
      currency: "USD",
      inputPerMillion: 5.0,
      outputPerMillion: 25.0,
      compositeMultiplier: 1.0,
      completionRatio: null,
      availability: "available",
      observedAt: "2026-12-08T01:00:00.000Z",
    },
    {
      channelId: "ch-dead",
      channelName: "Dead Cheap",
      channelSlug: "dead-cheap",
      canonicalModelId: "claude-sonnet-4-5",
      advertisedModel: "claude-sonnet-4-5",
      modelVendor: "Anthropic",
      groupId: "default",
      pricingMode: "token_price",
      currency: "CNY",
      inputPerMillion: 0.1,
      outputPerMillion: 0.1,
      compositeMultiplier: 0.01,
      completionRatio: null,
      availability: "unavailable",
      observedAt: "2026-12-08T01:00:00.000Z",
    },
    // Obscure embedding model should be excluded
    {
      channelId: "ch-1",
      channelName: "Alpha Relay",
      channelSlug: "alpha-relay",
      canonicalModelId: "text-embedding-3-small",
      advertisedModel: "text-embedding-3-small",
      modelVendor: "OpenAI",
      groupId: "default",
      pricingMode: "token_price",
      currency: "USD",
      inputPerMillion: 0.02,
      outputPerMillion: null,
      compositeMultiplier: 0.1,
      completionRatio: null,
      availability: "available",
      observedAt: "2026-12-08T01:00:00.000Z",
    },
    // 25 extra models to verify Top 20 cap
    ...Array.from({ length: 25 }, (_, idx) => ({
      channelId: "ch-1",
      channelName: "Alpha Relay",
      channelSlug: "alpha-relay",
      canonicalModelId: `custom-llm-${idx}`,
      advertisedModel: `custom-llm-${idx}`,
      modelVendor: "Other",
      groupId: "default",
      pricingMode: "token_price",
      currency: "USD",
      inputPerMillion: 1 + idx * 0.1,
      outputPerMillion: 4 + idx * 0.1,
      compositeMultiplier: 0.5,
      completionRatio: null,
      availability: "available",
      observedAt: "2026-12-08T01:00:00.000Z",
    })),
  ];

  const snapshot = buildTopModelsSnapshot(quotes, {
    usdToCnyRate: 7.2,
    generatedAt: "2026-12-08T01:10:00.000Z",
  });

  assert.equal(snapshot.models.length, 20);
  const sonnet = snapshot.models[0];
  assert.equal(sonnet.slug, "claude-sonnet-4-5");
  assert.equal(sonnet.channelCount, 4);
  assert.equal(sonnet.topOffers.length, 3);
  assert.deepEqual(
    sonnet.topOffers.map((o) => o.channelSlug),
    ["beta-cny", "alpha-relay", "gamma-ratio"],
  );
  assert.equal(sonnet.topOffers[2].highCompletionRatio, true);
  assert.equal(snapshot.models.some((m) => m.slug.includes("embedding")), false);

  const zhTable = renderMarkdownTable(snapshot, "zh-CN");
  assert.match(zhTable, /https:\/\/aipricedb\.com\/model-prices\/claude-sonnet-4-5\?utm_source=github/);
  assert.match(zhTable, /https:\/\/aipricedb\.com\/calculator\?model=claude-sonnet-4-5&utm_source=github/);
  assert.match(zhTable, /全部 4 家/);
  assert.match(zhTable, /⚠️/);

  const enTable = renderMarkdownTable(snapshot, "en");
  assert.match(enTable, /https:\/\/aipricedb\.com\/en\/model-prices\/claude-sonnet-4-5\?utm_source=github/);
  assert.match(enTable, /All 4/);

  const replaced = replaceMarkerBlock(`Header\n${START_MARKER}\nold\n${END_MARKER}\nFooter`, "NEW_TABLE");
  assert.equal(replaced, `Header\n${START_MARKER}\nNEW_TABLE\n${END_MARKER}\nFooter`);
});

test("modelLandingSlug and deriveEffectiveCnyCost handle reserved slugs and ratio math", () => {
  assert.equal(modelLandingSlug("openai/GPT-5"), "openai-gpt-5");
  assert.equal(modelLandingSlug("compare"), "model-compare");
  const ratioCost = deriveEffectiveCnyCost(
    { pricingMode: "ratio", compositeMultiplier: 0.5, completionRatio: 5 },
    7.2,
  );
  assert.equal(Number(ratioCost.inputCnyPerMillion.toFixed(2)), 7.2);
  assert.equal(Number(ratioCost.outputCnyPerMillion.toFixed(2)), 36);
  assert.equal(ratioCost.highCompletionRatio, false);
});

test("buildRegionalAppPricesSnapshot and buildSiteLowestOffersSnapshot aggregate lows and render UTM links", () => {
  const appsSnap = buildRegionalAppPricesSnapshot([
    {
      appStoreId: "6448311069",
      slug: "chatgpt",
      name: "ChatGPT",
      developer: "OpenAI",
      status: "active",
      demo: false,
      sortOrder: 1,
      planCount: 4,
      regionCount: 15,
      lowestMonthlyPlanName: "ChatGPT Plus",
      lowestMonthlyCnyMinor: 9800,
      lowestMonthlyUsdMinor: 1360,
      lowestMonthlyRegionCode: "NG",
      lowestMonthlyRegionName: "尼日利亚",
      usMonthlyCnyMinor: 14400,
      maxSavingsPercent: 32,
      lastCollectedAt: "2026-12-08T00:00:00.000Z",
    },
    {
      appStoreId: "demo-1",
      slug: "demo",
      name: "Demo App",
      status: "active",
      demo: true,
      planCount: 2,
      lowestMonthlyCnyMinor: 100,
    },
  ]);

  assert.equal(appsSnap.apps.length, 1);
  assert.equal(appsSnap.apps[0].lowestMonthlyCny, 98);
  const appsZh = renderRegionalAppPricesTable(appsSnap, "zh-CN");
  assert.match(appsZh, /https:\/\/aipricedb\.com\/app-prices\/6448311069\?utm_source=github/);
  assert.match(appsZh, /-32%/);
  assert.match(appsZh, /¥98\.00/);
  const appsEn = renderRegionalAppPricesTable(appsSnap, "en");
  assert.match(appsEn, /Nigeria \(NG\)/);
  assert.doesNotMatch(appsEn, /尼日利亚/);

  const offersSnap = buildSiteLowestOffersSnapshot([
    {
      productFamily: "chatgpt",
      productTier: "chatgpt-plus",
      productForm: "recharge",
      provider: "Shop A",
      availability: "available",
      demo: false,
      price: { amountMinor: 11800, currency: "CNY", period: "month" },
      observedAt: "2026-12-08T00:00:00.000Z",
    },
    {
      productFamily: "chatgpt",
      productTier: "chatgpt-plus",
      productForm: "ready-account",
      provider: "Shop B",
      availability: "available",
      demo: false,
      price: { amountMinor: 8900, currency: "CNY", period: "month" },
      observedAt: "2026-12-08T00:10:00.000Z",
    },
    {
      productFamily: "chatgpt",
      productTier: "chatgpt-plus",
      productForm: "ready-account",
      provider: "OutOfStock Shop",
      availability: "unavailable",
      demo: false,
      price: { amountMinor: 100, currency: "CNY", period: "month" },
      observedAt: "2026-12-08T00:10:00.000Z",
    },
    {
      productFamily: "sms",
      productTier: null,
      productForm: "ready-account",
      provider: "SMS Shop",
      availability: "available",
      demo: false,
      price: { amountMinor: 150, currency: "CNY", period: "once" },
      observedAt: "2026-12-08T00:10:00.000Z",
    },
    {
      productFamily: "chatgpt",
      productTier: "ai-e218a58756e4f44b972052184bde2298358967ea",
      productForm: "cdk",
      provider: "Hash Tier Shop",
      availability: "available",
      demo: false,
      price: { amountMinor: 300, currency: "CNY", period: "once" },
      observedAt: "2026-12-08T00:10:00.000Z",
    },
    {
      productFamily: "chatgpt",
      productTier: "chatgpt-plus",
      productForm: "cdk",
      provider: "SubYuan Noise",
      availability: "available",
      demo: false,
      price: { amountMinor: 50, currency: "CNY", period: "once" },
      observedAt: "2026-12-08T00:10:00.000Z",
    },
  ]);

  assert.equal(offersSnap.products.length, 1);
  assert.equal(offersSnap.products[0].slug, "chatgpt-plus");
  assert.equal(offersSnap.products[0].lowestCny, 89);
  assert.equal(offersSnap.products[0].sourceCount, 2);
  const offersZh = renderSiteLowestOffersTable(offersSnap, "zh-CN");
  assert.match(offersZh, /https:\/\/aipricedb\.com\/prices\/chatgpt-plus\?utm_source=github/);
  assert.match(offersZh, /¥89\.00/);
  assert.match(offersZh, /成品号 · Shop B/);

  const statsZh = renderStatsDashboard({ generatedAt: "2026-12-08T01:00:00.000Z", usdToCnyRate: 7.2, models: [] }, appsSnap, offersSnap, "zh-CN");
  assert.match(statsZh, /img\.shields\.io\/badge/);
  assert.match(statsZh, /-32%/);
  assert.match(statsZh, /¥89\.00/);
});
