const MUAPI_CATALOG_URL = 'https://api.muapi.ai/api/v1/models';
const CATALOG_CACHE_TTL_MS = 60 * 60 * 1000;
const ESTIMATE_TIMEOUT_MS = 2000;

export const FIXED_MODEL_COSTS = Object.freeze({
  'nano-banana': 1,
  'flux-dev-image': 1,
  'flux-schnell-image': 1,
  'hidream_i1_fast_image': 1,
  'bytedance-seedream-image': 1,
  'suno-create-music': 2,
  'suno-remix-music': 2,
  'suno-extend-music': 2,
  'suno-voice-clone': 2,
  'suno-speech': 2,
  'minimax-voice-clone': 2,
  'minimax-speech-2.6-hd': 2,
  'minimax-speech-2.6-turbo': 2,
  'minimax-music-3.0': 2,
  'gemini-3-1-flash-tts': 2,
  'gemini-2-5-pro-tts': 2,
  'gemini-3-8-flash-tts': 2,
  'gemini-3-8-flash-lite-tts': 2,
  'elevenlabs-tts-turbo-2-5': 2,
  'mmaudio-v2/text-to-audio': 2,
  'nano-banana-pro': 3,
  'gpt-image-2-text-to-image': 3,
  'seedream-5.0-pro': 3,
  'bytedance-seedream-5.0-pro': 3,
  'gpt-image-2.6-flare-text-to-image': 3,
  'seedance-lite-t2v': 5,
  'kling-v2.1-standard-t2v': 5,
  'kling-v3.0-standard-text-to-video': 5,
  'kling-v3.0-standard-image-to-video': 5,
  'kling-v3.0-omni-standard-text-to-video': 7,
  'kling-v3.0-omni-standard-image-to-video': 7,
  'kling-v3.0-pro-text-to-video': 9,
  'kling-v3.0-pro-image-to-video': 9,
  'kling-v3.0-omni-pro-text-to-video': 9,
  'kling-v3.0-omni-pro-image-to-video': 9,
  'kling-v3.0-4k-text-to-video': 17,
  'kling-v3.0-4k-image-to-video': 17,
  'kling-v3.0-omni-4k-text-to-video': 17,
  'kling-v3.0-omni-4k-image-to-video': 17,
  'kling-v3.0-std-motion-control': 5,
  'kling-v3.0-pro-motion-control': 9,
  'kling-v3.0-pro-recast': 9,
  'seedance-v2.0-t2v': 15,
  'seedance-pro-t2v': 15,
  'seedance-v1.5-pro-t2v': 15,
  'kling-v2.1-master-t2v': 15,
  'kling-v2.5-turbo-pro-t2v': 15,
  'kling-v2.6-pro-t2v': 15,
  'veo3.1-4k-video': 15,
  'ltx-2.3-text-to-video': 5,
  'pixverse-v6-t2v': 5,
  'wan2.7-text-to-video': 5,
  'motion-graphics': 5,
  'motion-graphics-edit': 5,
});

let catalogCache = null;
let catalogFetchedAt = 0;

function normalizeModelKey(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/[^/]+/, '')
    .replace(/^\/?api\/v1\//, '')
    .replace(/^\/+|\/+$/g, '');
}

function getCatalogModelKeys(model) {
  return [
    model?.endpoint,
    model?.endpoint_url,
    model?.slug,
    model?.model_slug,
    model?.id,
    model?.name,
  ].map(normalizeModelKey).filter(Boolean);
}

function getCatalogModelRawKeys(model) {
  return [
    model?.endpoint,
    model?.endpoint_url,
    model?.slug,
    model?.model_slug,
    model?.id,
    model?.name,
  ].map((key) => String(key || '').trim().toLowerCase()).filter(Boolean);
}

function getBatchCount(requestBody = {}) {
  for (const key of ['num_images', 'n', 'batch_size']) {
    const value = Number(requestBody?.[key]);
    if (Number.isFinite(value) && value > 0) return Math.max(1, Math.floor(value));
  }
  return 1;
}

function getCatalogCost(model) {
  if (model?.cost === null || model?.cost === undefined || model?.cost === '') return null;
  const cost = Number(model?.cost);
  return Number.isFinite(cost) && cost >= 0 ? cost : null;
}

function getFixedCost(slug, model) {
  for (const key of getCatalogModelKeys(model).concat(normalizeModelKey(slug))) {
    if (Object.hasOwn(FIXED_MODEL_COSTS, key)) return FIXED_MODEL_COSTS[key];
  }

  const normalizedSlug = normalizeModelKey(slug);
  const group = String(model?.group_of || '').toLowerCase();
  const category = String(model?.category || '').toLowerCase();
  const isVideo = group === 'video' || /\bvideo\b/.test(category);
  const isAudio = group === 'audio' || group === 'music'
    || (!isVideo && /\baudio\b|\bmusic\b/.test(category));
  if (isAudio) return 2;
  if (isVideo && /seedance.*(?:lite|mini)|kling.*(?:standard|std)/i.test(normalizedSlug)) return 5;
  if (isVideo && /(?:^|[-_])(?:kling|veo|sora|hailuo|minimax-hailuo|seedance)(?:[-_.]|$)/i.test(normalizedSlug)) {
    return 15;
  }
  if (isVideo && /(?:^|[-_])(?:motion-graphics)(?:[-_]|$)/i.test(normalizedSlug)) return 5;
  return null;
}

function getFixedCostForDuration(modelSlug, requestBody, fixedCost) {
  if (!/^kling-v3\.0(?:-|$)/.test(normalizeModelKey(modelSlug))) return fixedCost;
  const duration = Number(requestBody?.duration);
  if (!Number.isFinite(duration) || duration <= 0) return fixedCost;
  return Math.ceil(fixedCost * duration / 5);
}

function getFallbackCost(slug) {
  const normalizedSlug = normalizeModelKey(slug);
  if (/audio|music|suno|tts|speech/.test(normalizedSlug)) return 2;
  if (/kling|veo|sora|hailuo|seedance|luma|runway/.test(normalizedSlug)) return 15;
  if (/video|t2v|i2v|v2v|motion|vibe|wan|omni|lip|swap|clip/.test(normalizedSlug)) return 5;
  return 1;
}

function creditsFromCost(costUSD) {
  if (costUSD === 0) return 0;
  return Math.max(1, Math.ceil(Number((costUSD * 30).toFixed(10))));
}

async function getMuapiCatalog() {
  if (catalogCache && Date.now() - catalogFetchedAt < CATALOG_CACHE_TTL_MS) {
    return catalogCache;
  }

  try {
    const response = await fetch(MUAPI_CATALOG_URL, { cache: 'no-store' });
    if (!response.ok) throw new Error(`MuAPI model catalog returned ${response.status}`);
    const data = await response.json();
    if (!Array.isArray(data?.models)) {
      throw new Error('MuAPI model catalog has an invalid shape');
    }
    catalogCache = data.models;
    catalogFetchedAt = Date.now();
    return catalogCache;
  } catch (error) {
    console.error('Unable to fetch MuAPI model catalog:', error);
    return catalogCache;
  }
}

function findCatalogModel(catalog, modelSlug, bodyModel) {
  const wanted = [bodyModel, modelSlug].map(normalizeModelKey).filter(Boolean);
  return catalog?.find((model) => {
    const keys = getCatalogModelKeys(model);
    return wanted.some((key) => keys.includes(key));
  }) || null;
}

async function estimateCost(model, requestBody) {
  const isVideo = /video/i.test(`${model?.group_of || ''} ${model?.category || ''}`);
  if (!isVideo || !model?.dynamic_pricing || !model?.estimate_endpoint) return null;

  const endpoint = String(model.estimate_endpoint).startsWith('/api/v1/')
    ? model.estimate_endpoint
    : `/api/v1/models/${normalizeModelKey(model.endpoint || model.name)}/estimate-cost`;

  try {
    const response = await fetch(`https://api.muapi.ai${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(ESTIMATE_TIMEOUT_MS),
    });
    if (!response.ok) {
      console.warn(`MuAPI estimate-cost returned ${response.status} for ${model.endpoint_url}`);
      return null;
    }
    const data = await response.json();
    const cost = Number(data?.cost);
    if (!Number.isFinite(cost) || cost < 0) {
      console.warn(`MuAPI estimate-cost returned an invalid cost for ${model.endpoint_url}`);
      return null;
    }
    return cost;
  } catch (error) {
    console.warn(`MuAPI estimate-cost failed for ${model.endpoint_url}; using catalog price:`, error);
    return null;
  }
}

export function getModelSlug(path, requestBody = {}, catalog = []) {
  const routeSlug = normalizeModelKey(Array.isArray(path) ? path.join('/') : path);
  const bodyModel = normalizeModelKey(requestBody?.model);
  const matchedModel = findCatalogModel(catalog, routeSlug, bodyModel);
  return normalizeModelKey(matchedModel?.endpoint_url || matchedModel?.endpoint || matchedModel?.name)
    || bodyModel
    || routeSlug;
}

export async function getGenerationPricing(path, requestBody = {}) {
  const catalog = await getMuapiCatalog();
  const routeSlug = normalizeModelKey(Array.isArray(path) ? path.join('/') : path);
  const bodyModel = normalizeModelKey(requestBody?.model);
  const model = findCatalogModel(catalog, routeSlug, bodyModel);
  const modelSlug = getModelSlug(path, requestBody, catalog || []);
  const batchCount = getBatchCount(requestBody);
  const fixedCost = getFixedCost(modelSlug, model);
  const catalogCost = getCatalogCost(model);

  if (fixedCost !== null) {
    return {
      modelSlug,
      source: 'fixed',
      costUSD: catalogCost,
      requiredCredits: getFixedCostForDuration(modelSlug, requestBody, fixedCost) * batchCount,
    };
  }

  const estimate = await estimateCost(model, requestBody);
  if (estimate !== null) {
    return {
      modelSlug,
      source: 'estimate',
      costUSD: estimate,
      requiredCredits: creditsFromCost(estimate) * batchCount,
    };
  }

  if (catalogCost !== null) {
    return {
      modelSlug,
      source: 'catalog',
      costUSD: catalogCost,
      requiredCredits: creditsFromCost(catalogCost) * batchCount,
    };
  }

  return {
    modelSlug,
    source: 'fallback',
    costUSD: null,
    requiredCredits: getFallbackCost(modelSlug) * batchCount,
  };
}

export async function getModelCosts() {
  const catalog = await getMuapiCatalog();
  const modelCosts = {};

  for (const model of catalog || []) {
    const slug = normalizeModelKey(model.endpoint_url || model.endpoint || model.name);
    const fixedCost = getFixedCost(slug, model);
    const catalogCost = getCatalogCost(model);
    const cost = fixedCost !== null
      ? fixedCost
      : catalogCost !== null
        ? creditsFromCost(catalogCost)
        : getFallbackCost(slug);

    for (const key of [...getCatalogModelKeys(model), ...getCatalogModelRawKeys(model)]) {
      modelCosts[key] = cost;
    }
    if (slug) modelCosts[slug] = cost;
  }

  for (const [slug, cost] of Object.entries(FIXED_MODEL_COSTS)) {
    modelCosts[normalizeModelKey(slug)] = cost;
    modelCosts[`/api/v1/${normalizeModelKey(slug)}`] = cost;
  }

  return modelCosts;
}
