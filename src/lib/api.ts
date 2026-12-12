let customerBearerToken: string | null = null;
let adminBearerToken: string | null = null;

export function setCustomerToken(token: string | null): void {
  customerBearerToken = token;
}

export function setAdminToken(token: string | null): void {
  adminBearerToken = token;
}

export async function apiRequest<T = unknown>(
  path: string,
  options: RequestInit & { isAdmin?: boolean } = {}
): Promise<T> {
  const { isAdmin, headers, ...rest } = options;
  const reqHeaders = new Headers(headers || {});
  reqHeaders.set('X-Requested-With', 'GadgetKart');

  if (!(rest.body instanceof FormData) && !reqHeaders.has('Content-Type')) {
    reqHeaders.set('Content-Type', 'application/json');
  }

  const token = isAdmin ? adminBearerToken : customerBearerToken;
  if (token && !reqHeaders.has('Authorization')) {
    reqHeaders.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(path, {
    ...rest,
    headers: reqHeaders,
    credentials: 'include',
  });

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : await response.text();

  if (!response.ok) {
    const message = typeof data === 'object' && data && 'error' in data ? String((data as { error: string }).error) : `Request failed (${response.status})`;
    throw new Error(message);
  }

  return data as T;
}
