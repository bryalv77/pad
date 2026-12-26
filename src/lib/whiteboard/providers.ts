export interface ResolvedEmbed {
  provider: string
  title: string
  canonicalUrl: string
  embedUrl: string | null
  canEmbed: boolean
}

const BLOCKED_EMBED_HOSTS = [
  'slack.com',
  'teams.microsoft.com',
  'notion.so',
  'linear.app',
  'discord.com',
  'github.com',
  'monday.com',
]

function isPrivateHost(host: string): boolean {
  const h = host.toLowerCase()
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) return true
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) return true
  if (h.startsWith('[') && h.endsWith(']')) return true
  return false
}

/** Validates and normalizes an external HTTPS link or embeddable service URL. */
export function resolveUrlEmbed(raw: string): ResolvedEmbed | null {
  let trimmed = raw.trim()
  if (!trimmed) return null
  if (!/^https?:\/\//i.test(trimmed)) trimmed = `https://${trimmed}`

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return null
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null
  if (parsed.username || parsed.password) return null
  if (isPrivateHost(parsed.hostname)) return null

  const host = parsed.hostname.replace(/^www\./, '').toLowerCase()
  const canonicalUrl = parsed.toString()

  // YouTube -> privacy-enhanced embed
  if (host === 'youtube.com' || host === 'youtu.be' || host === 'm.youtube.com') {
    let vid = ''
    if (host === 'youtu.be') vid = parsed.pathname.slice(1).split('/')[0] ?? ''
    else if (parsed.pathname.startsWith('/embed/')) vid = parsed.pathname.split('/')[2] ?? ''
    else if (parsed.pathname.startsWith('/shorts/')) vid = parsed.pathname.split('/')[2] ?? ''
    else vid = parsed.searchParams.get('v') ?? ''
    if (/^[a-zA-Z0-9_-]{6,20}$/.test(vid)) {
      return {
        provider: 'YouTube',
        title: `YouTube video (${vid})`,
        canonicalUrl,
        embedUrl: `https://www.youtube-nocookie.com/embed/${vid}`,
        canEmbed: true,
      }
    }
  }

  // Vimeo
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const match = parsed.pathname.match(/\/(?:video\/|manage\/videos\/)?(\d{5,15})/)
    if (match?.[1]) {
      return {
        provider: 'Vimeo',
        title: `Vimeo video #${match[1]}`,
        canonicalUrl,
        embedUrl: `https://player.vimeo.com/video/${match[1]}`,
        canEmbed: true,
      }
    }
  }

  // Google Docs / Sheets / Slides / Forms
  if (host === 'docs.google.com') {
    const docMatch = parsed.pathname.match(/^\/(document|spreadsheets|presentation|forms)\/d\/([a-zA-Z0-9_-]+)/)
    if (docMatch) {
      const kind = docMatch[1]
      const docId = docMatch[2]
      const labels: Record<string, string> = {
        document: 'Google Docs',
        spreadsheets: 'Google Sheets',
        presentation: 'Google Slides',
        forms: 'Google Forms',
      }
      const embedUrl =
        kind === 'forms'
          ? `https://docs.google.com/forms/d/${docId}/viewform?embedded=true`
          : kind === 'presentation'
            ? `https://docs.google.com/presentation/d/${docId}/embed`
            : `https://docs.google.com/${kind}/d/${docId}/preview`
      return {
        provider: labels[kind] ?? 'Google Workspace',
        title: labels[kind] ?? 'Google Workspace file',
        canonicalUrl,
        embedUrl,
        canEmbed: true,
      }
    }
  }

  // Figma
  if (host === 'figma.com') {
    return {
      provider: 'Figma',
      title: 'Figma file',
      canonicalUrl,
      embedUrl: `https://www.figma.com/embed?embed_host=pad&url=${encodeURIComponent(canonicalUrl)}`,
      canEmbed: true,
    }
  }

  // Loom
  if (host === 'loom.com') {
    const match = parsed.pathname.match(/\/(?:share|embed)\/([a-zA-Z0-9]+)/)
    if (match?.[1]) {
      return {
        provider: 'Loom',
        title: 'Loom recording',
        canonicalUrl,
        embedUrl: `https://www.loom.com/embed/${match[1]}`,
        canEmbed: true,
      }
    }
  }

  // Miro
  if (host === 'miro.com') {
    const match = parsed.pathname.match(/\/app\/(?:board|live-embed)\/([^/]+)/)
    if (match?.[1]) {
      return {
        provider: 'Miro',
        title: 'Miro board',
        canonicalUrl,
        embedUrl: `https://miro.com/app/live-embed/${match[1]}/`,
        canEmbed: true,
      }
    }
  }

  // Friendly link card titles for common services
  if (host === 'github.com') {
    const pr = parsed.pathname.match(/\/pull\/(\d+)/)
    const issue = parsed.pathname.match(/\/issues\/(\d+)/)
    const title = pr ? `GitHub PR #${pr[1]}` : issue ? `GitHub Issue #${issue[1]}` : `GitHub · ${parsed.pathname.slice(1, 40) || host}`
    return { provider: 'GitHub', title, canonicalUrl, embedUrl: null, canEmbed: false }
  }

  const blocked = BLOCKED_EMBED_HOSTS.some((b) => host === b || host.endsWith(`.${b}`))
  return {
    provider: host,
    title: host,
    canonicalUrl,
    embedUrl: blocked || parsed.protocol !== 'https:' ? null : canonicalUrl,
    canEmbed: !blocked && parsed.protocol === 'https:',
  }
}
