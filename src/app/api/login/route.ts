import { NextResponse } from 'next/server';
import { SESSION_COOKIE, SESSION_DAYS, newSession, passwordMatches } from '@/server/auth';

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  if (!passwordMatches(String(body.password ?? ''))) {
    await new Promise((done) => setTimeout(done, 1000)); // slows down guessing
    return NextResponse.json({ error: 'That password is not right.' }, { status: 401 });
  }
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, newSession(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: SESSION_DAYS * 86_400,
  });
  return response;
}
