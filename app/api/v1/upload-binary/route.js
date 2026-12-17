import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

const MUAPI_UPLOAD_URL = 'https://api.muapi.ai/api/v1/upload_file';
const SANDBOX_UPLOAD_ERROR = "Reference uploads require a funded live MuAPI key. Switch the mode to 'From prompt' to test in Sandbox mode.";

function getApiKey(request) {
    const requestKey = request.headers.get('x-api-key')?.trim();
    if (requestKey && requestKey !== '__SERVER_CONFIGURED__') return requestKey;
    return process.env.MUAPI_API_KEY?.trim() || null;
}

export async function POST(request) {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const apiKey = getApiKey(request);
    if (!apiKey) {
        return NextResponse.json({ error: 'Unauthorized: Missing API key' }, { status: 401 });
    }

    const contentType = request.headers.get('content-type') || '';
    if (!contentType.toLowerCase().startsWith('multipart/form-data;') || !contentType.includes('boundary=')) {
        return NextResponse.json({ error: 'Expected multipart/form-data with a boundary' }, { status: 400 });
    }

    try {
        const upstream = await fetch(MUAPI_UPLOAD_URL, {
            method: 'POST',
            headers: {
                'content-type': contentType,
                'x-api-key': apiKey,
            },
            body: request.body,
            duplex: 'half',
        });

        if (upstream.status === 403) {
            return NextResponse.json({ error: SANDBOX_UPLOAD_ERROR }, { status: 403 });
        }

        const responseText = await upstream.text();
        if (!upstream.ok) {
            let errorMessage = responseText || `MuAPI upload failed with status ${upstream.status}`;
            try {
                const errorData = JSON.parse(responseText);
                errorMessage = errorData.error || errorData.detail || errorMessage;
            } catch {
                // Keep the upstream's plain-text error.
            }
            return NextResponse.json({ error: String(errorMessage) }, { status: upstream.status });
        }

        const result = JSON.parse(responseText);
        const url = result.url || result.file_url || result.data?.url;
        if (!url) {
            return NextResponse.json({ error: 'MuAPI upload response did not include a file URL' }, { status: 502 });
        }
        return NextResponse.json({ url });
    } catch (error) {
        return NextResponse.json({ error: error.message || 'Upload request failed' }, { status: 502 });
    }
}

