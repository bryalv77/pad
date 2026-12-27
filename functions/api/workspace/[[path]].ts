interface ServiceFetcher {
  fetch(request: Request): Promise<Response>
}

interface Env {
  BACKEND?: ServiceFetcher
  BACKEND_URL?: string
}

export async function onRequest({ request, env }: { request: Request; env: Env }): Promise<Response> {
  if (env.BACKEND) {
    return env.BACKEND.fetch(request)
  }
  if (env.BACKEND_URL) {
    const incoming = new URL(request.url)
    const target = new URL(incoming.pathname + incoming.search, env.BACKEND_URL)
    const proxied = new Request(target.toString(), request)
    return fetch(proxied)
  }
  return Response.json(
    {
      error: 'backend-not-configured',
      message: 'Configure BACKEND service binding or BACKEND_URL in Cloudflare Pages to enable workspace sync.',
    },
    { status: 503, headers: { 'Cache-Control': 'no-store' } },
  )
}
