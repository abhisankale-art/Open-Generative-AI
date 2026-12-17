import { NextResponse } from 'next/server';
import {
  deductCredits,
  isNewGenerationRequest,
  requireCredits,
} from '@/lib/credits';
import { getGenerationPricing } from '@/lib/pricing';

const MUAPI_BASE = 'https://api.muapi.ai';

function getApiKey(request) {
  const headerKey = request.headers.get('x-api-key');
  if (headerKey && headerKey !== '__SERVER_CONFIGURED__') return headerKey.trim();
  return process.env.MUAPI_API_KEY?.trim() || null;
}

function cleanHeaders(request) {
  const headers = new Headers(request.headers);
  headers.delete('host');
  headers.delete('connection');
  headers.delete('cookie');
  headers.delete('x-api-key');
  return headers;
}

async function proxy(request, pathSegments, method) {
  const path = (pathSegments || []).join('/');
  const { search } = new URL(request.url);
  const targetUrl = `${MUAPI_BASE}/api/v1/${path}${search}`;
  const headers = cleanHeaders(request);
  const apiKey = getApiKey(request);
  if (apiKey) headers.set('x-api-key', apiKey);

  const body = method === 'POST' ? await request.arrayBuffer() : undefined;
  const generationRequest = isNewGenerationRequest(
    new URL(request.url).pathname,
    method,
  );
  const requestBody = body
    ? (() => {
        try {
          return JSON.parse(new TextDecoder().decode(body));
        } catch {
          return {};
        }
      })()
    : {};

  let creditCheck = null;
  let requiredCredits = 0;
  let modelSlug = '';
  let source = 'not-generation';
  let costUSD = null;
  if (generationRequest) {
    const pricing = await getGenerationPricing(pathSegments, requestBody);
    ({ modelSlug, source, costUSD, requiredCredits } = pricing);
    creditCheck = await requireCredits(requiredCredits);
    const remaining = creditCheck.ok
      ? creditCheck.profile.credits ?? 0
      : creditCheck.body?.remaining ?? null;
    console.log('[Credits]', {
      path: pathSegments?.join('/'),
      modelSlug,
      source,
      costUSD,
      requiredCredits,
      remaining,
    });
    if (!creditCheck.ok) {
      return NextResponse.json(creditCheck.body, { status: creditCheck.status });
    }
  }

  try {
    const response = await fetch(targetUrl, {
      method,
      headers,
      body,
    });
    const data = await response.json();
    const responseHeaders = {};
    if (creditCheck && response.ok) {
      const deduction = requiredCredits > 0
        ? await deductCredits(creditCheck.user.id, requiredCredits)
        : { ok: true, remaining: creditCheck.profile.credits ?? 0 };
      if (!deduction.ok) {
        return NextResponse.json(
          { error: 'Generation accepted, but credits could not be deducted. Please contact support.' },
          { status: 500 },
        );
      }
      responseHeaders['X-Credits-Cost'] = String(requiredCredits);
      responseHeaders['X-Credits-Remaining'] = String(deduction.remaining);
    }
    return NextResponse.json(data, { status: response.status, headers: responseHeaders });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function GET(request, context) {
  const { path } = await context.params;
  return proxy(request, path, 'GET');
}

export async function POST(request, context) {
  const { path } = await context.params;
  return proxy(request, path, 'POST');
}
