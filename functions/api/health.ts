interface ServiceFetcher {
  fetch(request: Request): Promise<Response>
}

interface Env {
  BACKEND?: ServiceFetcher
  BACKEND_URL?: string
}

export async function onRequest({ request, env }: { request: Request; env: Env }): Promise<Response> {
  if (env.BACKEND) return env.BACKEND.fetch(request)
  if (env.BACKEND_URL) {
    const incoming = new URL(request.url)
    const target = new URL(incoming.pathname + incoming.search, env.BACKEND_URL)
    return fetch(new Request(target.toString(), request))
  }
  return Response.json({
    ok: true,
    service: 'pad-pages',
    dbConfigured: false,
    authConfigured: false,
    r2Configured: false,
    googleOAuthConfigured: false,
    neonAuthConfigured: false,
  })
}
