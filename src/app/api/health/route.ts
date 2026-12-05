export const dynamic = 'force-dynamic';

// Liveness only: no database or config detail is exposed.
export function GET() {
  return Response.json({ status: 'ok' });
}
