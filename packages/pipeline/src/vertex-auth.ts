import { GoogleAuth } from 'google-auth-library'

let _auth: GoogleAuth | null = null

export function getAuth(): GoogleAuth {
  if (!_auth) {
    _auth = new GoogleAuth({
      scopes: ['https://www.googleapis.com/auth/cloud-platform'],
      // Automatically uses GOOGLE_APPLICATION_CREDENTIALS env var
    })
  }
  return _auth
}

export async function getAccessToken(): Promise<string> {
  const auth = getAuth()
  const client = await auth.getClient()
  const token = await client.getAccessToken()
  if (!token.token) throw new Error('Failed to get access token from service account')
  return token.token
}

export function getProjectId(): string {
  return process.env.GOOGLE_CLOUD_PROJECT || ''
}

export function getLocation(): string {
  return process.env.GOOGLE_CLOUD_LOCATION || 'us-central1'
}

/**
 * Makes an authenticated request to a Vertex AI endpoint.
 */
export async function vertexFetch(url: string, body: unknown): Promise<Response> {
  const token = await getAccessToken()
  return fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  })
}

export async function vertexGet(url: string): Promise<Response> {
  const token = await getAccessToken()
  return fetch(url, {
    headers: { 'Authorization': `Bearer ${token}` },
  })
}
