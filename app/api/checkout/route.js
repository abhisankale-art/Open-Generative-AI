import { NextResponse } from 'next/server';

export async function POST() {
  return NextResponse.json({
    status: 'coming_soon',
    message: 'Dodo Payments checkout is being connected.',
  });
}
