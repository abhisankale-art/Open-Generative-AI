const test = require('node:test');
const assert = require('node:assert/strict');

test('generation pricing uses the wrapped catalog, estimates dynamic video costs, and multiplies batches', async () => {
  const originalFetch = globalThis.fetch;
  let estimateStatus = 200;
  let estimateBody;
  const catalog = {
    models: [
      {
        endpoint: '/api/v1/test-duration-video',
        endpoint_url: 'test-duration-video',
        name: 'Test Duration Video',
        category: 'Text to Video',
        group_of: 'video',
        cost: 0.1,
        dynamic_pricing: true,
        estimate_endpoint: '/api/v1/models/test-duration-video/estimate-cost',
      },
      {
        endpoint: '/api/v1/suno-create-music',
        endpoint_url: 'suno-create-music',
        name: 'Suno Create Music',
        category: 'Text to Audio',
        group_of: 'music',
        cost: 0.09,
      },
      {
        endpoint: '/api/v1/free-image-effect',
        endpoint_url: 'free-image-effect',
        name: 'Free Image Effect',
        category: 'Image to Image',
        group_of: 'image',
        cost: 0,
      },
    ],
  };

  globalThis.fetch = async (input, options) => {
    if (String(input) === 'https://api.muapi.ai/api/v1/models') {
      return Response.json(catalog);
    }
    estimateBody = JSON.parse(options.body);
    return new Response(JSON.stringify({ cost: 0.3 }), { status: estimateStatus });
  };

  try {
    const pricing = await import('../lib/pricing.js?pricing-test');
    const audio = await pricing.getGenerationPricing(['SUNO-CREATE-MUSIC'], {});
    assert.equal(audio.requiredCredits, 2);
    assert.equal(audio.source, 'fixed');

    const freeModel = await pricing.getGenerationPricing(['free-image-effect'], {});
    assert.equal(freeModel.requiredCredits, 0);

    const estimate = await pricing.getGenerationPricing(
      ['TEST-DURATION-VIDEO'],
      { duration: 8 },
    );
    assert.equal(estimate.requiredCredits, 9);
    assert.equal(estimate.costUSD, 0.3);
    assert.equal(estimate.source, 'estimate');
    assert.equal(estimateBody.duration, 8);

    const batch = await pricing.getGenerationPricing(
      ['test-duration-video'],
      { batch_size: 2 },
    );
    assert.equal(batch.requiredCredits, 18);

    estimateStatus = 503;
    const catalogFallback = await pricing.getGenerationPricing(
      ['test-duration-video'],
      {},
    );
    assert.equal(catalogFallback.requiredCredits, 3);
    assert.equal(catalogFallback.source, 'catalog');

    const modelCosts = await pricing.getModelCosts();
    assert.equal(modelCosts['test-duration-video'], 3);
    assert.equal(modelCosts['/api/v1/test-duration-video'], 3);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('unknown model slugs use media-family safety prices', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ models: [] });

  try {
    const pricing = await import('../lib/pricing.js?pricing-fallback-test');
    assert.equal((await pricing.getGenerationPricing(['custom-tts'], {})).requiredCredits, 2);
    assert.equal((await pricing.getGenerationPricing(['custom-kling-model'], {})).requiredCredits, 15);
    assert.equal((await pricing.getGenerationPricing(['custom-lip-sync'], {})).requiredCredits, 5);
    assert.equal((await pricing.getGenerationPricing(['custom-image-model'], {})).requiredCredits, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Kling 3.0 fixed prices scale proportionally with duration', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ models: [] });

  try {
    const pricing = await import('../lib/pricing.js?kling-v3-pricing-test');
    assert.equal((await pricing.getGenerationPricing(['kling-v3.0-standard-text-to-video'], { duration: 5 })).requiredCredits, 5);
    assert.equal((await pricing.getGenerationPricing(['kling-v3.0-standard-text-to-video'], { duration: 10 })).requiredCredits, 10);
    assert.equal((await pricing.getGenerationPricing(['kling-v3.0-omni-standard-text-to-video'], { duration: 5 })).requiredCredits, 7);
    assert.equal((await pricing.getGenerationPricing(['kling-v3.0-omni-pro-text-to-video'], { duration: 5 })).requiredCredits, 9);
    assert.equal((await pricing.getGenerationPricing(['kling-v3.0-omni-4k-text-to-video'], { duration: 10 })).requiredCredits, 34);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
