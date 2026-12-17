import { NextResponse } from 'next/server';
import { getModelCosts } from '@/lib/pricing';

const CREDIT_PACKS = [
  { id: 'starter', name: 'Starter', price: 10, credits: 100 },
  { id: 'creator', name: 'Creator', price: 25, credits: 300 },
  { id: 'pro', name: 'Pro', price: 49, credits: 700 },
];

export async function GET() {
  return NextResponse.json({
    packs: CREDIT_PACKS,
    modelCosts: await getModelCosts(),
  });
}
