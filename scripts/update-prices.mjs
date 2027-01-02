#!/usr/bin/env node
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const SITE_URL = "https://aipricedb.com";
export const ONEAPI_BASE_USD_PER_MILLION = 2;
export const DEFAULT_RATIO_COMPLETION_MULTIPLIER = 3;
export const HIGH_COMPLETION_RATIO_THRESHOLD = 10;
export const TOP_MODELS_LIMIT = 20;
export const TOP_OFFERS_PER_MODEL = 3;
export const TOP_APPS_LIMIT = 15;
export const TOP_SITE_PRODUCTS_LIMIT = 15;

export const STATS_START_MARKER = "<!-- AIPRICEDB:STATS:START -->";
export const STATS_END_MARKER = "<!-- AIPRICEDB:STATS:END -->";
export const START_MARKER = "<!-- AIPRICEDB:TOP_MODELS:START -->";
export const END_MARKER = "<!-- AIPRICEDB:TOP_MODELS:END -->";
export const APP_START_MARKER = "<!-- AIPRICEDB:APP_PRICES:START -->";
export const APP_END_MARKER = "<!-- AIPRICEDB:APP_PRICES:END -->";
export const SITE_START_MARKER = "<!-- AIPRICEDB:SITE_OFFERS:START -->";
export const SITE_END_MARKER = "<!-- AIPRICEDB:SITE_OFFERS:END -->";

const FLAGSHIP_MODEL_PATTERN =
  /(claude-(?:opus|sonnet|haiku)|gpt-5|gpt-4\.1|gpt-4o|o[34](?:-mini)?|gemini-(?:2\.5|3)|deepseek-(?:r1|v3)|grok-[34]|qwen-?(?:3|2\.5|max))/i;
const OBSCURE_VARIANT_PATTERN =
  /(?:embed|whisper|tts|moderation|babbage|davinci|omni-moderation|realtime|audio|transcribe)/i;
const RESERVED_SLUGS = new Set(["compare"]);

const SITE_FORM_LABELS = {
  recharge: { zh: "代充", en: "Top-up" },
  "ready-account": { zh: "成品号", en: "Account" },
  cdk: { zh: "激活码", en: "CDK" },
  "official-subscription": { zh: "官方订阅", en: "Official" },
  "api-credit": { zh: "API 额度", en: "API Credit" },
  "api-transit": { zh: "API 中转", en: "API Gateway" },
};

const NON_AI_FAMILIES = new Set([
  "sms",
  "email",
  "virtual-card",
  "residential-proxy",
  "gift-card",
  "telegram",
  "other",
]);
const GENERATED_HASH_TIER_PATTERN = /^ai-[0-9a-f]{16,}$/i;
const EN_REGION_NAMES = new Intl.DisplayNames(["en"], { type: "region" });

function formatRegionLabel(regionCode, regionName, isZh) {
  if (!regionCode) return "—";
  const code = String(regionCode).toUpperCase();
  if (isZh) {
    return `${escapeMd(regionName || code)} (${escapeMd(code)})`;
  }
  let enName = code;
  try {
    enName = EN_REGION_NAMES.of(code) || code;
  } catch {
    enName = code;
  }
  return `${escapeMd(enName)} (${escapeMd(code)})`;
}

function formatPlanNameForLocale(planName, isZh) {
  if (!planName) return "—";
  const raw = String(planName);
  return isZh ? raw : raw.replace(/月度计划/g, "Monthly").replace(/年度计划/g, "Yearly");
}

const CORE_PRODUCT_FAMILIES = new Set([
  "chatgpt",
  "claude",
  "gemini",
  "codex",
  "grok",
  "cursor",
  "midjourney",
  "perplexity",
  "poe",
  "notion",
  "github-copilot",
]);

export function modelLandingSlug(modelId) {
  const cleaned = String(modelId ?? "")
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[._-]+|[._-]+$/g, "");
  if (!cleaned) return "";
  return RESERVED_SLUGS.has(cleaned) ? `model-${cleaned}` : cleaned;
}

export function deriveEffectiveCnyCost(quote, usdToCnyRate = 7.2) {
  const rate = Number.isFinite(usdToCnyRate) && usdToCnyRate > 0 ? usdToCnyRate : 7.2;

  if (quote.pricingMode === "token_price" && (quote.currency === "CNY" || quote.currency === "USD")) {
    const fx = quote.currency === "CNY" ? 1 : rate;
    const inputCny = quote.inputPerMillion === null || quote.inputPerMillion === undefined
      ? null
      : Number(quote.inputPerMillion) * fx;
    const outputCny = quote.outputPerMillion === null || quote.outputPerMillion === undefined
      ? null
      : Number(quote.outputPerMillion) * fx;
    if (inputCny === null || !Number.isFinite(inputCny)) return null;
    const outForBlend = outputCny !== null && Number.isFinite(outputCny) ? outputCny : inputCny;
    const ratio = inputCny > 0 && outputCny !== null ? outputCny / inputCny : quote.completionRatio ?? null;
    return {
      basis: quote.currency === "CNY" ? "cny_direct" : "usd_fx",
      inputCnyPerMillion: inputCny,
      outputCnyPerMillion: outputCny,
      blendedCnyPerMillion: 0.7 * inputCny + 0.3 * outForBlend,
      highCompletionRatio: ratio !== null && ratio > HIGH_COMPLETION_RATIO_THRESHOLD,
    };
  }

  if (quote.pricingMode === "ratio" && quote.compositeMultiplier !== null && quote.compositeMultiplier !== undefined) {
    const mult = Number(quote.compositeMultiplier);
    if (!Number.isFinite(mult) || mult <= 0) return null;
    const inputCny = mult * ONEAPI_BASE_USD_PER_MILLION * rate;
    const explicitCompletion =
      quote.completionRatio !== null && quote.completionRatio !== undefined && Number(quote.completionRatio) > 0
        ? Number(quote.completionRatio)
        : null;
    const outputCny = explicitCompletion !== null ? inputCny * explicitCompletion : null;
    const blendCompletion = explicitCompletion ?? DEFAULT_RATIO_COMPLETION_MULTIPLIER;
    return {
      basis: "oneapi_ratio",
      inputCnyPerMillion: inputCny,
      outputCnyPerMillion: outputCny,
      blendedCnyPerMillion: 0.7 * inputCny + 0.3 * (inputCny * blendCompletion),
      highCompletionRatio: explicitCompletion !== null && explicitCompletion > HIGH_COMPLETION_RATIO_THRESHOLD,
    };
  }

  return null;
}

function flagshipPriorityScore(slug, channelCount, availableCount, hasTokenPrice) {
  let score = channelCount * 100 + Math.min(availableCount, 20) * 3;
  if (FLAGSHIP_MODEL_PATTERN.test(slug)) score += 200;
  if (OBSCURE_VARIANT_PATTERN.test(slug)) score -= 300;
  if (hasTokenPrice) score += 25;
  return score;
}

/**
 * 1) Bounded Top 20 flagship LLM API models x Top 3 lowest-cost available gateways snapshot.
 */
export function buildTopModelsSnapshot(
  quotes,
  {
    usdToCnyRate = 7.2,
    topModels = TOP_MODELS_LIMIT,
    topOffersPerModel = TOP_OFFERS_PER_MODEL,
    generatedAt = new Date().toISOString(),
  } = {},
) {
  const byModel = new Map();

  for (const quote of quotes) {
    if (!quote || quote.availability === "unavailable") continue;
    const displayModel = String(quote.canonicalModelId || quote.advertisedModel || "").trim();
    const slug = modelLandingSlug(displayModel);
    if (!slug || OBSCURE_VARIANT_PATTERN.test(slug)) continue;

    const cost = deriveEffectiveCnyCost(quote, usdToCnyRate);
    if (!cost) continue;

    let entry = byModel.get(slug);
    if (!entry) {
      entry = {
        slug,
        displayModel,
        vendor: quote.modelVendor || null,
        channels: new Map(),
        availableChannels: new Set(),
        hasTokenPrice: false,
        latestObservedAt: null,
      };
      byModel.set(slug, entry);
    }

    if (!entry.vendor && quote.modelVendor) entry.vendor = quote.modelVendor;
    if (quote.pricingMode === "token_price") entry.hasTokenPrice = true;
    if (quote.availability === "available") entry.availableChannels.add(quote.channelId);
    if (quote.observedAt && (!entry.latestObservedAt || quote.observedAt > entry.latestObservedAt)) {
      entry.latestObservedAt = quote.observedAt;
    }

    const existing = entry.channels.get(quote.channelId);
    const candidate = {
      channelName: String(quote.channelName || "").trim(),
      channelSlug: String(quote.channelSlug || "").trim(),
      groupId: String(quote.groupId || "default"),
      pricingMode: quote.pricingMode,
      availability: quote.availability,
      compositeMultiplier:
        quote.compositeMultiplier === null || quote.compositeMultiplier === undefined
          ? null
          : Number(quote.compositeMultiplier),
      inputCnyPerMillion: Number(cost.inputCnyPerMillion.toFixed(4)),
      outputCnyPerMillion: cost.outputCnyPerMillion === null ? null : Number(cost.outputCnyPerMillion.toFixed(4)),
      blendedCnyPerMillion: Number(cost.blendedCnyPerMillion.toFixed(4)),
      basis: cost.basis,
      highCompletionRatio: cost.highCompletionRatio,
      observedAt: quote.observedAt || null,
    };

    const candidateRank = candidate.availability === "available" ? 0 : 1;
    const existingRank = existing ? (existing.availability === "available" ? 0 : 1) : 2;
    if (
      !existing ||
      candidateRank < existingRank ||
      (candidateRank === existingRank && candidate.blendedCnyPerMillion < existing.blendedCnyPerMillion)
    ) {
      entry.channels.set(quote.channelId, candidate);
    }
  }

  const rankedModels = [...byModel.values()]
    .filter((item) => item.channels.size > 0)
    .sort((left, right) => {
      const scoreDiff =
        flagshipPriorityScore(right.slug, right.channels.size, right.availableChannels.size, right.hasTokenPrice) -
        flagshipPriorityScore(left.slug, left.channels.size, left.availableChannels.size, left.hasTokenPrice);
      if (scoreDiff !== 0) return scoreDiff;
      return left.displayModel.localeCompare(right.displayModel);
    })
    .slice(0, topModels)
    .map((item) => {
      const sortedOffers = [...item.channels.values()]
        .sort((a, b) => {
          const avDiff = (a.availability === "available" ? 0 : 1) - (b.availability === "available" ? 0 : 1);
          if (avDiff !== 0) return avDiff;
          return a.blendedCnyPerMillion - b.blendedCnyPerMillion || a.channelName.localeCompare(b.channelName);
        })
        .slice(0, topOffersPerModel);

      return {
        slug: item.slug,
        displayModel: item.displayModel,
        vendor: item.vendor,
        channelCount: item.channels.size,
        availableChannelCount: item.availableChannels.size,
        latestObservedAt: item.latestObservedAt,
        topOffers: sortedOffers,
      };
    });

  return {
    generatedAt,
    usdToCnyRate,
    source: SITE_URL,
    modelLimit: topModels,
    offersPerModelLimit: topOffersPerModel,
    models: rankedModels,
  };
}

/**
 * 2) Bounded Regional App Store AI Subscription Lowest-Price Snapshot (Top 15 apps).
 */
export function buildRegionalAppPricesSnapshot(
  apps,
  { limit = TOP_APPS_LIMIT, generatedAt = new Date().toISOString() } = {},
) {
  const items = (Array.isArray(apps) ? apps : [])
    .filter(
      (app) =>
        app &&
        !app.demo &&
        app.status !== "paused" &&
        Number(app.planCount ?? 0) > 0 &&
        app.lowestMonthlyCnyMinor !== null &&
        app.lowestMonthlyCnyMinor !== undefined,
    )
    .sort((a, b) => {
      const sa = Number(a.sortOrder ?? 999);
      const sb = Number(b.sortOrder ?? 999);
      if (sa !== sb) return sa - sb;
      return Number(b.maxSavingsPercent ?? 0) - Number(a.maxSavingsPercent ?? 0) || String(a.name).localeCompare(String(b.name));
    })
    .slice(0, limit)
    .map((app) => ({
      appStoreId: String(app.appStoreId),
      slug: String(app.slug || app.appStoreId),
      name: String(app.name),
      developer: String(app.developer || ""),
      planCount: Number(app.planCount ?? 0),
      regionCount: Number(app.regionCount ?? 0),
      lowestMonthlyPlanName: app.lowestMonthlyPlanName || null,
      lowestMonthlyCny: Number((Number(app.lowestMonthlyCnyMinor) / 100).toFixed(2)),
      lowestMonthlyUsd:
        app.lowestMonthlyUsdMinor !== null && app.lowestMonthlyUsdMinor !== undefined
          ? Number((Number(app.lowestMonthlyUsdMinor) / 100).toFixed(2))
          : null,
      lowestMonthlyRegionCode: app.lowestMonthlyRegionCode || null,
      lowestMonthlyRegionName: app.lowestMonthlyRegionName || null,
      usMonthlyCny:
        app.usMonthlyCnyMinor !== null && app.usMonthlyCnyMinor !== undefined
          ? Number((Number(app.usMonthlyCnyMinor) / 100).toFixed(2))
          : null,
      maxSavingsPercent:
        app.maxSavingsPercent !== null && app.maxSavingsPercent !== undefined
          ? Number(app.maxSavingsPercent)
          : null,
      lastCollectedAt: app.lastCollectedAt || app.updatedAt || null,
    }));

  return {
    generatedAt,
    source: SITE_URL,
    limit,
    apps: items,
  };
}

function prettySlugLabel(slug) {
  return String(slug || "")
    .split("-")
    .map((part) => {
      if (part === "chatgpt") return "ChatGPT";
      if (part === "gpt") return "GPT";
      if (part === "api") return "API";
      if (part === "cdk") return "CDK";
      if (part === "pro" || part === "plus" || part === "max" || part === "team" || part === "ultra") {
        return part[0].toUpperCase() + part.slice(1);
      }
      return part ? part[0].toUpperCase() + part.slice(1) : "";
    })
    .join(" ");
}

/**
 * 3) Bounded Site-Wide Lowest Available AI Subscription / Top-up / Account Offers Snapshot (Top 15 products).
 */
export function buildSiteLowestOffersSnapshot(
  offers,
  { usdToCnyRate = 7.2, limit = TOP_SITE_PRODUCTS_LIMIT, generatedAt = new Date().toISOString() } = {},
) {
  const rate = Number.isFinite(usdToCnyRate) && usdToCnyRate > 0 ? usdToCnyRate : 7.2;
  const byProduct = new Map();

  for (const offer of Array.isArray(offers) ? offers : []) {
    if (!offer || offer.demo || offer.availability !== "available") continue;
    const family = String(offer.productFamily || "").trim().toLowerCase();
    const tier = offer.productTier ? String(offer.productTier).trim().toLowerCase() : null;
    const form = String(offer.productForm || "").trim().toLowerCase();
    if (!family || NON_AI_FAMILIES.has(family) || (tier && (tier.endsWith("-other") || GENERATED_HASH_TIER_PATTERN.test(tier)))) continue;
    if (!SITE_FORM_LABELS[form]) continue;

    const amountMinor = Number(offer.price?.amountMinor);
    const currency = offer.price?.currency;
    if (!Number.isFinite(amountMinor) || amountMinor <= 0 || (currency !== "CNY" && currency !== "USD")) continue;

    const cnyPrice = currency === "CNY" ? amountMinor / 100 : (amountMinor / 100) * rate;
    if (cnyPrice < 1) continue;
    const productSlug = tier || family;

    let entry = byProduct.get(productSlug);
    if (!entry) {
      entry = {
        slug: productSlug,
        family,
        productName: prettySlugLabel(productSlug),
        offerCount: 0,
        sources: new Set(),
        lowestCny: null,
        lowestOriginalAmount: null,
        lowestOriginalCurrency: null,
        lowestForm: null,
        lowestProvider: null,
        latestObservedAt: null,
      };
      byProduct.set(productSlug, entry);
    }

    entry.offerCount += 1;
    if (offer.provider) entry.sources.add(String(offer.provider));
    if (offer.observedAt && (!entry.latestObservedAt || offer.observedAt > entry.latestObservedAt)) {
      entry.latestObservedAt = offer.observedAt;
    }

    if (entry.lowestCny === null || cnyPrice < entry.lowestCny) {
      entry.lowestCny = Number(cnyPrice.toFixed(2));
      entry.lowestOriginalAmount = Number((amountMinor / 100).toFixed(2));
      entry.lowestOriginalCurrency = currency;
      entry.lowestForm = form;
      entry.lowestProvider = String(offer.provider || "");
    }
  }

  const products = [...byProduct.values()]
    .sort((a, b) => {
      const coreDiff = (CORE_PRODUCT_FAMILIES.has(b.family) ? 1 : 0) - (CORE_PRODUCT_FAMILIES.has(a.family) ? 1 : 0);
      if (coreDiff !== 0) return coreDiff;
      if (b.offerCount !== a.offerCount) return b.offerCount - a.offerCount;
      return a.productName.localeCompare(b.productName);
    })
    .slice(0, limit)
    .map((item) => ({
      slug: item.slug,
      family: item.family,
      productName: item.productName,
      offerCount: item.offerCount,
      sourceCount: item.sources.size,
      lowestCny: item.lowestCny,
      lowestOriginalAmount: item.lowestOriginalAmount,
      lowestOriginalCurrency: item.lowestOriginalCurrency,
      lowestForm: item.lowestForm,
      lowestProvider: item.lowestProvider,
      latestObservedAt: item.latestObservedAt,
    }));

  return {
    generatedAt,
    usdToCnyRate: rate,
    source: SITE_URL,
    limit,
    products,
  };
}

function escapeMd(value) {
  return String(value ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

function formatCny(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `¥${value.toFixed(value < 1 ? 3 : 2)}`;
}

function formatOfferCell(offer, locale, utmCampaign, rank = 0) {
  if (!offer) return "—";
  const prefix = locale === "en" ? "/en" : "";
  const url = `${SITE_URL}${prefix}/transit/${encodeURIComponent(offer.channelSlug)}?utm_source=github&utm_medium=readme&utm_campaign=${utmCampaign}`;
  const medal = rank === 1 ? "🥇 " : rank === 2 ? "🥈 " : rank === 3 ? "🥉 " : "";
  const inStr = formatCny(offer.inputCnyPerMillion);
  const outStr = offer.outputCnyPerMillion !== null ? ` / ${formatCny(offer.outputCnyPerMillion)}` : "";
  const multStr = offer.compositeMultiplier !== null ? ` \`${offer.compositeMultiplier.toFixed(2)}x\`` : "";
  const warn = offer.highCompletionRatio ? " ⚠️" : "";
  return `${medal}[${escapeMd(offer.channelName)}](${url})<br>**${inStr}${outStr}**${multStr}${warn}`;
}

export function renderStatsDashboard(modelsSnap, appsSnap, offersSnap, locale = "en") {
  const isZh = locale === "zh-CN";
  const models = modelsSnap?.models ?? [];
  const apps = appsSnap?.apps ?? [];
  const products = offersSnap?.products ?? [];

  const uniqueGateways = new Set();
  for (const m of models) {
    for (const o of m.topOffers ?? []) {
      if (o.channelSlug) uniqueGateways.add(o.channelSlug);
    }
  }

  const bestApp = [...apps]
    .filter((a) => a.maxSavingsPercent !== null && a.maxSavingsPercent > 0)
    .sort((a, b) => (b.maxSavingsPercent ?? 0) - (a.maxSavingsPercent ?? 0))[0] ?? null;

  const topModel = models[0] ?? null;
  const topOffer = topModel?.topOffers?.[0] ?? null;
  const topProduct = products[0] ?? null;
  const fx = Number(modelsSnap?.usdToCnyRate ?? 7.2).toFixed(2);
  const rawTime = modelsSnap?.generatedAt || appsSnap?.generatedAt || offersSnap?.generatedAt || null;
  const syncLabel = rawTime ? `${rawTime.slice(0, 16).replace("T", " ")} UTC` : (isZh ? "等待首次同步" : "Pending first sync");

  const badges = [
    `<img alt="Models" src="https://img.shields.io/badge/${encodeURIComponent(isZh ? "旗舰模型" : "Flagship Models")}-${models.length}-0f766e?style=flat-square">`,
    `<img alt="Apps" src="https://img.shields.io/badge/${encodeURIComponent(isZh ? "各区订阅" : "Regional Apps")}-${apps.length}-2563eb?style=flat-square">`,
    `<img alt="Products" src="https://img.shields.io/badge/${encodeURIComponent(isZh ? "站内商品" : "Marketplace SKUs")}-${products.length}-7c3aed?style=flat-square">`,
    `<img alt="FX" src="https://img.shields.io/badge/${encodeURIComponent("FX Rate")}-${encodeURIComponent(`1 USD ≈ ¥${fx}`)}-334155?style=flat-square">`,
    `<img alt="Synced" src="https://img.shields.io/badge/${encodeURIComponent(isZh ? "同步时间" : "Last Sync")}-${encodeURIComponent(syncLabel)}-0284c7?style=flat-square">`,
  ].join(" ");

  if (isZh) {
    const modelStat = topModel && topOffer
      ? `**${escapeMd(topModel.displayModel)}**<br>最低 **${formatCny(topOffer.inputCnyPerMillion)}/1M**（${topModel.channelCount} 家比价）`
      : "运行首次同步后更新";
    const appStat = bestApp
      ? `**${escapeMd(bestApp.name)}**<br>最低 **${formatCny(bestApp.lowestMonthlyCny)}/月**（省 **-${bestApp.maxSavingsPercent}%**）`
      : "运行首次同步后更新";
    const siteStat = topProduct
      ? `**${escapeMd(topProduct.productName)}**<br>有货最低 **${formatCny(topProduct.lowestCny)}**（${topProduct.sourceCount} 家来源）`
      : "运行首次同步后更新";

    return [
      `<p align="center">${badges}</p>`,
      "",
      "| 🚀 旗舰 API 榜单 | 🌍 全球低价订阅 | 🛒 站内有货底价 | 📡 同步概览 |",
      "| :---: | :---: | :---: | :---: |",
      `| ${modelStat} | ${appStat} | ${siteStat} | **${models.length}** 模型 · **${apps.length}** 应用<br>**${uniqueGateways.size}** 活跃低价中转 · **${products.length}** 热门商品 |`,
    ].join("\n");
  }

  const modelStat = topModel && topOffer
    ? `**${escapeMd(topModel.displayModel)}**<br>From **${formatCny(topOffer.inputCnyPerMillion)}/1M** (${topModel.channelCount} ${topModel.channelCount === 1 ? "gateway" : "gateways"})`
    : "Updates after first sync";
  const appStat = bestApp
    ? `**${escapeMd(bestApp.name)}**<br>From **${formatCny(bestApp.lowestMonthlyCny)}/mo** (**-${bestApp.maxSavingsPercent}%** vs US)`
    : "Updates after first sync";
  const siteStat = topProduct
    ? `**${escapeMd(topProduct.productName)}**<br>In-stock **${formatCny(topProduct.lowestCny)}** (${topProduct.sourceCount} sources)`
    : "Updates after first sync";

  return [
    `<p align="center">${badges}</p>`,
    "",
    "| 🚀 Top API Highlight | 🌍 Best Regional Saving | 🛒 Marketplace Low | 📡 Sync Coverage |",
    "| :---: | :---: | :---: | :---: |",
    `| ${modelStat} | ${appStat} | ${siteStat} | **${models.length}** models · **${apps.length}** apps<br>**${uniqueGateways.size}** top gateways · **${products.length}** products |`,
  ].join("\n");
}

export function renderMarkdownTable(snapshot, locale = "en") {
  const isZh = locale === "zh-CN";
  const utmCampaign = isZh ? "awesome_ai_prices_zh" : "awesome_ai_prices";
  const prefix = isZh ? "" : "/en";

  if (!snapshot.models || snapshot.models.length === 0) {
    return isZh
      ? `> 今日榜单同步中，实时报价请访问 [AIPricedb 模型比价矩阵](${SITE_URL}/model-prices?utm_source=github&utm_medium=readme&utm_campaign=${utmCampaign})。`
      : `> Daily snapshot is syncing. View live prices on [AIPricedb Model Price Matrix](${SITE_URL}/en/model-prices?utm_source=github&utm_medium=readme&utm_campaign=${utmCampaign}).`;
  }

  const updatedDate = snapshot.generatedAt ? snapshot.generatedAt.slice(0, 16).replace("T", " ") + " UTC" : "—";
  const headerNote = isZh
    ? `> 最后同步：**${updatedDate}** · 参考汇率 ` + "`1 USD ≈ ¥" + snapshot.usdToCnyRate.toFixed(2) + "`" + ` · 倍率渠道按 ` + "`1x = $2.00 / 1M`" + ` 输入折算（⚠️ 表示输出倍率 > 10x）\n\n`
    : `> Last synced: **${updatedDate}** · Reference FX ` + "`1 USD ≈ ¥" + snapshot.usdToCnyRate.toFixed(2) + "`" + ` · Multiplier gateways converted at ` + "`1x = $2.00 / 1M`" + ` input (⚠️ marks output ratio > 10x)\n\n`;

  const columns = isZh
    ? "| 模型 | 厂商 | Top 1 最低价 (¥/1M) | Top 2 (¥/1M) | Top 3 (¥/1M) | 更多渠道与测算 |\n| --- | --- | --- | --- | --- | --- |"
    : "| Model | Vendor | #1 Lowest (CNY/1M) | #2 (CNY/1M) | #3 (CNY/1M) | Live & Calculator |\n| --- | --- | --- | --- | --- | --- |";

  const rows = snapshot.models.map((model) => {
    const modelUrl = `${SITE_URL}${prefix}/model-prices/${encodeURIComponent(model.slug)}?utm_source=github&utm_medium=readme&utm_campaign=${utmCampaign}`;
    const calcUrl = `${SITE_URL}${prefix}/calculator?model=${encodeURIComponent(model.slug)}&utm_source=github&utm_medium=readme&utm_campaign=${utmCampaign}`;
    const [o1, o2, o3] = model.topOffers;
    const moreText = isZh
      ? `[全部 ${model.channelCount} 家](${modelUrl}) · [算账单](${calcUrl})`
      : `[All ${model.channelCount}](${modelUrl}) · [Calc](${calcUrl})`;

    return `| [**${escapeMd(model.displayModel)}**](${modelUrl}) | ${escapeMd(model.vendor || "—")} | ${formatOfferCell(o1, locale, utmCampaign, 1)} | ${formatOfferCell(o2, locale, utmCampaign, 2)} | ${formatOfferCell(o3, locale, utmCampaign, 3)} | ${moreText} |`;
  });

  return `${headerNote}${columns}\n${rows.join("\n")}`;
}

export function renderRegionalAppPricesTable(snapshot, locale = "en") {
  const isZh = locale === "zh-CN";
  const utmCampaign = isZh ? "awesome_ai_prices_zh" : "awesome_ai_prices";
  const prefix = isZh ? "" : "/en";

  if (!snapshot?.apps || snapshot.apps.length === 0) {
    return isZh
      ? `> 暂无已同步地区订阅数据，查看实时全球各区价格请访问 [AIPricedb 各区订阅比价](${SITE_URL}/app-prices?utm_source=github&utm_medium=readme&utm_campaign=${utmCampaign})。`
      : `> No synced regional subscription data yet. View live global pricing on [AIPricedb Regional App Prices](${SITE_URL}/en/app-prices?utm_source=github&utm_medium=readme&utm_campaign=${utmCampaign}).`;
  }

  const columns = isZh
    ? "| 应用 | 最低月付套餐 | 全球最低价区 | 最低价 (折算) | 美区参考价 | 最高可省 | 各区详情 |\n| --- | --- | --- | --- | --- | --- | --- |"
    : "| App | Lowest Monthly Plan | Cheapest Region | Lowest Price | US Price | Max Savings | All Regions |\n| --- | --- | --- | --- | --- | --- | --- |";

  const rows = snapshot.apps.map((app) => {
    const appUrl = `${SITE_URL}${prefix}/app-prices/${encodeURIComponent(app.appStoreId)}?utm_source=github&utm_medium=readme&utm_campaign=${utmCampaign}`;
    const regionLabel = formatRegionLabel(app.lowestMonthlyRegionCode, app.lowestMonthlyRegionName, isZh);
    const planLabel = escapeMd(formatPlanNameForLocale(app.lowestMonthlyPlanName, isZh));
    const lowStr =
      app.lowestMonthlyUsd !== null
        ? `**${formatCny(app.lowestMonthlyCny)}** ($${app.lowestMonthlyUsd.toFixed(2)})`
        : `**${formatCny(app.lowestMonthlyCny)}**`;
    const usStr = formatCny(app.usMonthlyCny);
    const saveStr = app.maxSavingsPercent !== null && app.maxSavingsPercent > 0 ? `🔥 **-${app.maxSavingsPercent}%**` : "—";
    const more = isZh ? `[对比 ${app.regionCount} 个地区](${appUrl})` : `[Compare ${app.regionCount} regions](${appUrl})`;

    return `| [**${escapeMd(app.name)}**](${appUrl}) | ${planLabel} | ${regionLabel} | ${lowStr} | ${usStr} | ${saveStr} | ${more} |`;
  });

  return `${columns}\n${rows.join("\n")}`;
}

export function renderSiteLowestOffersTable(snapshot, locale = "en") {
  const isZh = locale === "zh-CN";
  const utmCampaign = isZh ? "awesome_ai_prices_zh" : "awesome_ai_prices";

  if (!snapshot?.products || snapshot.products.length === 0) {
    return isZh
      ? `> 暂无已同步站内商品数据，查看实时报价与库存请访问 [AIPricedb AI 会员与账号价格大全](${SITE_URL}/prices?utm_source=github&utm_medium=readme&utm_campaign=${utmCampaign})。`
      : `> No synced marketplace offers yet. View live offers and stock on [AIPricedb AI Price Index](${SITE_URL}/prices?utm_source=github&utm_medium=readme&utm_campaign=${utmCampaign}).`;
  }

  const columns = isZh
    ? "| 商品 | 当前有货最低价 | 最低价形态 / 来源 | 有货报价数 | 全渠道比价 |\n| --- | --- | --- | --- | --- |"
    : "| Product | Lowest In-Stock Price | Lowest Form / Source | In-Stock Offers | All Channels |\n| --- | --- | --- | --- | --- |";

  const rows = snapshot.products.map((item) => {
    const landingUrl = `${SITE_URL}/prices/${encodeURIComponent(item.slug)}?utm_source=github&utm_medium=readme&utm_campaign=${utmCampaign}`;
    const formMeta = SITE_FORM_LABELS[item.lowestForm] || { zh: item.lowestForm || "—", en: item.lowestForm || "—" };
    const formText = isZh ? formMeta.zh : formMeta.en;
    const priceText =
      item.lowestOriginalCurrency === "USD" && item.lowestOriginalAmount !== null
        ? `**${formatCny(item.lowestCny)}** ($${item.lowestOriginalAmount.toFixed(2)})`
        : `**${formatCny(item.lowestCny)}**`;
    const sourceText = item.lowestProvider ? `${formText} · ${escapeMd(item.lowestProvider)}` : formText;
    const more = isZh
      ? `[对比 ${item.sourceCount} 家渠道](${landingUrl})`
      : `[Compare ${item.sourceCount} sources](${landingUrl})`;

    return `| [**${escapeMd(item.productName)}**](${landingUrl}) | ${priceText} | ${sourceText} | ${item.offerCount} | ${more} |`;
  });

  return `${columns}\n${rows.join("\n")}`;
}

export function replaceMarkerBlock(content, rendered, startMarker = START_MARKER, endMarker = END_MARKER) {
  const startIdx = content.indexOf(startMarker);
  const endIdx = content.indexOf(endMarker);
  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    throw new Error(`Missing marker block (${startMarker} ... ${endMarker})`);
  }
  const before = content.slice(0, startIdx + startMarker.length);
  const after = content.slice(endIdx);
  return `${before}\n${rendered}\n${after}`;
}

async function fetchJson(url, apiKey) {
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${apiKey}`,
      "User-Agent": "awesome-ai-prices-sync/1.1",
    },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    let detail = "";
    try {
      detail = (await response.text()).replace(/\s+/g, " ").trim().slice(0, 200);
    } catch {
      // ignore body read errors
    }
    throw new Error(`AIPRICEDB_API_HTTP_${response.status}:${url}${detail ? ` — ${detail}` : ""}`);
  }
  return response.json();
}

async function fetchLiveQuotes({ apiBaseUrl, apiKey, maxPages = 8 }) {
  const base = apiBaseUrl.replace(/\/+$/, "");
  const allQuotes = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const payload = await fetchJson(
      `${base}/api/v1/transit-model-prices?availability=available&sort=cny&pageSize=100&page=${page}`,
      apiKey,
    );
    const pageData = payload?.data;
    const items = Array.isArray(pageData?.items) ? pageData.items : [];
    allQuotes.push(...items);
    const total = Number(pageData?.total ?? items.length);
    if (items.length < 100 || allQuotes.length >= total) break;
  }
  return allQuotes;
}

async function fetchRegionalApps({ apiBaseUrl, apiKey }) {
  const base = apiBaseUrl.replace(/\/+$/, "");
  const payload = await fetchJson(`${base}/api/v1/app-prices`, apiKey);
  return Array.isArray(payload?.data?.items) ? payload.data.items : [];
}

async function fetchSiteOffers({ apiBaseUrl, apiKey, maxPages = 10 }) {
  const base = apiBaseUrl.replace(/\/+$/, "");
  const pageSize = 50;
  const allOffers = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const payload = await fetchJson(
      `${base}/api/v1/offers?pagination=1&stock=available&sort=recommended&age=72&pageSize=${pageSize}&page=${page}`,
      apiKey,
    );
    const pageData = payload?.data;
    const items = Array.isArray(pageData?.items) ? pageData.items : [];
    allOffers.push(...items);
    const total = Number(pageData?.total ?? items.length);
    if (items.length < pageSize || allOffers.length >= total) break;
  }
  return allOffers;
}

function readJsonOrFallback(filePath, fallback) {
  return existsSync(filePath) ? JSON.parse(readFileSync(filePath, "utf8")) : fallback;
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const renderOnly = args.has("--render-only");
  const dryRun = args.has("--dry-run");

  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const modelsPath = path.join(repoRoot, "data", "top-models.json");
  const appsPath = path.join(repoRoot, "data", "regional-subscriptions.json");
  const offersPath = path.join(repoRoot, "data", "site-lowest-offers.json");
  const readmeEnPath = path.join(repoRoot, "README.md");
  const readmeZhPath = path.join(repoRoot, "README_ZH.md");

  let modelsSnapshot;
  let appsSnapshot;
  let offersSnapshot;

  if (renderOnly) {
    modelsSnapshot = readJsonOrFallback(modelsPath, { generatedAt: null, usdToCnyRate: 7.2, models: [] });
    appsSnapshot = readJsonOrFallback(appsPath, { generatedAt: null, apps: [] });
    offersSnapshot = readJsonOrFallback(offersPath, { generatedAt: null, usdToCnyRate: 7.2, products: [] });
  } else {
    const apiBaseUrl = process.env.AIPRICEDB_API_URL || SITE_URL;
    const apiKey = (process.env.AIPRICEDB_API_KEY || "").trim();
    const usdToCnyRate = Number(process.env.MODEL_PRICE_USD_TO_CNY_RATE || "7.2");
    if (!apiKey) {
      throw new Error("AIPRICEDB_API_KEY is required (set a read-only PUBLIC_READ_API_KEYS bearer token, or pass --render-only).");
    }

    const nowIso = new Date().toISOString();
    const [quotes, apps, offers] = await Promise.all([
      fetchLiveQuotes({ apiBaseUrl, apiKey }),
      fetchRegionalApps({ apiBaseUrl, apiKey }),
      fetchSiteOffers({ apiBaseUrl, apiKey }),
    ]);

    modelsSnapshot = buildTopModelsSnapshot(quotes, { usdToCnyRate, generatedAt: nowIso });
    appsSnapshot = buildRegionalAppPricesSnapshot(apps, { generatedAt: nowIso });
    offersSnapshot = buildSiteLowestOffersSnapshot(offers, { usdToCnyRate, generatedAt: nowIso });

    if (!dryRun) {
      mkdirSync(path.join(repoRoot, "data"), { recursive: true });
      writeFileSync(modelsPath, `${JSON.stringify(modelsSnapshot, null, 2)}\n`, "utf8");
      writeFileSync(appsPath, `${JSON.stringify(appsSnapshot, null, 2)}\n`, "utf8");
      writeFileSync(offersPath, `${JSON.stringify(offersSnapshot, null, 2)}\n`, "utf8");
    }
  }

  let nextEn = readFileSync(readmeEnPath, "utf8");
  nextEn = replaceMarkerBlock(nextEn, renderStatsDashboard(modelsSnapshot, appsSnapshot, offersSnapshot, "en"), STATS_START_MARKER, STATS_END_MARKER);
  nextEn = replaceMarkerBlock(nextEn, renderMarkdownTable(modelsSnapshot, "en"), START_MARKER, END_MARKER);
  nextEn = replaceMarkerBlock(nextEn, renderRegionalAppPricesTable(appsSnapshot, "en"), APP_START_MARKER, APP_END_MARKER);
  nextEn = replaceMarkerBlock(nextEn, renderSiteLowestOffersTable(offersSnapshot, "en"), SITE_START_MARKER, SITE_END_MARKER);

  let nextZh = readFileSync(readmeZhPath, "utf8");
  nextZh = replaceMarkerBlock(nextZh, renderStatsDashboard(modelsSnapshot, appsSnapshot, offersSnapshot, "zh-CN"), STATS_START_MARKER, STATS_END_MARKER);
  nextZh = replaceMarkerBlock(nextZh, renderMarkdownTable(modelsSnapshot, "zh-CN"), START_MARKER, END_MARKER);
  nextZh = replaceMarkerBlock(nextZh, renderRegionalAppPricesTable(appsSnapshot, "zh-CN"), APP_START_MARKER, APP_END_MARKER);
  nextZh = replaceMarkerBlock(nextZh, renderSiteLowestOffersTable(offersSnapshot, "zh-CN"), SITE_START_MARKER, SITE_END_MARKER);

  if (!dryRun) {
    writeFileSync(readmeEnPath, nextEn, "utf8");
    writeFileSync(readmeZhPath, nextZh, "utf8");
  }

  process.stdout.write(
    `Synced ${modelsSnapshot.models.length} flagship models, ${appsSnapshot.apps.length} regional apps, ${offersSnapshot.products.length} site products${dryRun ? " [dry-run]" : ""}.\n`,
  );
}

const isDirectRun =
  process.argv[1] && path.resolve(fileURLToPath(import.meta.url)) === path.resolve(process.argv[1]);
if (isDirectRun) {
  main().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
