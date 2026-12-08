#!/usr/bin/env node
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const SITE_URL = "https://aipricedb.com";
export const ONEAPI_BASE_USD_PER_MILLION = 2;
export const DEFAULT_RATIO_COMPLETION_MULTIPLIER = 3;
export const HIGH_COMPLETION_RATIO_THRESHOLD = 10;
export const TOP_MODELS_LIMIT = 20;
export const TOP_OFFERS_PER_MODEL = 3;
export const START_MARKER = "<!-- AIPRICEDB:TOP_MODELS:START -->";
export const END_MARKER = "<!-- AIPRICEDB:TOP_MODELS:END -->";

const FLAGSHIP_MODEL_PATTERN =
  /(claude-(?:opus|sonnet|haiku)|gpt-5|gpt-4\.1|gpt-4o|o[34](?:-mini)?|gemini-(?:2\.5|3)|deepseek-(?:r1|v3)|grok-[34]|qwen-?(?:3|2\.5|max))/i;
const OBSCURE_VARIANT_PATTERN =
  /(?:embed|whisper|tts|moderation|babbage|davinci|omni-moderation|realtime|audio|transcribe)/i;
const RESERVED_SLUGS = new Set(["compare"]);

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
 * Aggregates raw AIPricedb quotes into a bounded Top 20 flagship models x Top 3 lowest-cost gateways snapshot.
 * Deliberately excludes full catalog rows and direct merchant URLs; links point to AIPricedb model/gateway pages.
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

function escapeMd(value) {
  return String(value ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

function formatCny(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `¥${value.toFixed(value < 1 ? 3 : 2)}`;
}

function formatOfferCell(offer, locale, utmCampaign) {
  if (!offer) return "—";
  const prefix = locale === "en" ? "/en" : "";
  const url = `${SITE_URL}${prefix}/transit/${encodeURIComponent(offer.channelSlug)}?utm_source=github&utm_medium=readme&utm_campaign=${utmCampaign}`;
  const inStr = formatCny(offer.inputCnyPerMillion);
  const outStr = offer.outputCnyPerMillion !== null ? `/${formatCny(offer.outputCnyPerMillion)}` : "";
  const multStr = offer.compositeMultiplier !== null ? ` (${offer.compositeMultiplier.toFixed(2)}x)` : "";
  const warn = offer.highCompletionRatio ? " ⚠️" : "";
  return `[${escapeMd(offer.channelName)}](${url})<br>**${inStr}${outStr}**${multStr}${warn}`;
}

export function renderMarkdownTable(snapshot, locale = "en") {
  const isZh = locale === "zh-CN";
  const utmCampaign = isZh ? "awesome_ai_api_prices_zh" : "awesome_ai_api_prices";
  const prefix = isZh ? "" : "/en";

  if (!snapshot.models || snapshot.models.length === 0) {
    return isZh
      ? `> 暂无已同步报价，请配置 \`AIPRICEDB_API_KEY\` 后运行 \`npm run update\`，或直接访问 [AIPricedb 模型比价矩阵](${SITE_URL}/model-prices?utm_source=github&utm_medium=readme&utm_campaign=${utmCampaign})。`
      : `> No synced quotes yet. Configure \`AIPRICEDB_API_KEY\` and run \`npm run update\`, or view live prices on [AIPricedb Model Price Matrix](${SITE_URL}/en/model-prices?utm_source=github&utm_medium=readme&utm_campaign=${utmCampaign}).`;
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

    return `| [**${escapeMd(model.displayModel)}**](${modelUrl}) | ${escapeMd(model.vendor || "—")} | ${formatOfferCell(o1, locale, utmCampaign)} | ${formatOfferCell(o2, locale, utmCampaign)} | ${formatOfferCell(o3, locale, utmCampaign)} | ${moreText} |`;
  });

  return `${headerNote}${columns}\n${rows.join("\n")}`;
}

export function replaceMarkerBlock(content, rendered) {
  const startIdx = content.indexOf(START_MARKER);
  const endIdx = content.indexOf(END_MARKER);
  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    throw new Error(`Missing marker block (${START_MARKER} ... ${END_MARKER})`);
  }
  const before = content.slice(0, startIdx + START_MARKER.length);
  const after = content.slice(endIdx);
  return `${before}\n${rendered}\n${after}`;
}

async function fetchLiveQuotes({ apiBaseUrl, apiKey, maxPages = 8 }) {
  const base = apiBaseUrl.replace(/\/+$/, "");
  const allQuotes = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const url = `${base}/api/v1/transit-model-prices?availability=available&sort=cny&pageSize=100&page=${page}`;
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${apiKey}`,
        "User-Agent": "awesome-ai-api-prices-sync/1.0",
      },
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) {
      throw new Error(`AIPRICEDB_API_HTTP_${response.status} on page ${page}`);
    }
    const payload = await response.json();
    const pageData = payload?.data;
    const items = Array.isArray(pageData?.items) ? pageData.items : [];
    allQuotes.push(...items);
    const total = Number(pageData?.total ?? items.length);
    if (items.length < 100 || allQuotes.length >= total) break;
  }
  return allQuotes;
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const renderOnly = args.has("--render-only");
  const dryRun = args.has("--dry-run");

  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const dataPath = path.join(repoRoot, "data", "top-models.json");
  const readmeEnPath = path.join(repoRoot, "README.md");
  const readmeZhPath = path.join(repoRoot, "README_ZH.md");

  let snapshot;
  if (renderOnly) {
    snapshot = JSON.parse(readFileSync(dataPath, "utf8"));
  } else {
    const apiBaseUrl = process.env.AIPRICEDB_API_URL || SITE_URL;
    const apiKey = (process.env.AIPRICEDB_API_KEY || "").trim();
    const usdToCnyRate = Number(process.env.MODEL_PRICE_USD_TO_CNY_RATE || "7.2");
    if (!apiKey) {
      throw new Error("AIPRICEDB_API_KEY is required (set a read-only PUBLIC_READ_API_KEYS bearer token, or pass --render-only).");
    }
    const quotes = await fetchLiveQuotes({ apiBaseUrl, apiKey });
    snapshot = buildTopModelsSnapshot(quotes, { usdToCnyRate });
    if (!dryRun) {
      mkdirSync(path.dirname(dataPath), { recursive: true });
      writeFileSync(dataPath, `${JSON.stringify(snapshot, null, 2)}\n`, "utf8");
    }
  }

  const nextEn = replaceMarkerBlock(readFileSync(readmeEnPath, "utf8"), renderMarkdownTable(snapshot, "en"));
  const nextZh = replaceMarkerBlock(readFileSync(readmeZhPath, "utf8"), renderMarkdownTable(snapshot, "zh-CN"));

  if (!dryRun) {
    writeFileSync(readmeEnPath, nextEn, "utf8");
    writeFileSync(readmeZhPath, nextZh, "utf8");
  }

  process.stdout.write(
    `Synced ${snapshot.models.length} flagship models (max ${snapshot.offersPerModelLimit} offers/model)${dryRun ? " [dry-run]" : ""}.\n`,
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
