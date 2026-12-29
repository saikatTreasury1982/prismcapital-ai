import { NextResponse } from 'next/server';
import { SetupError, loadSnapshot } from '@/server/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    return NextResponse.json(await loadSnapshot(), { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error(error);
    const message = error instanceof SetupError ? error.message : 'The Prism database could not be read.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
