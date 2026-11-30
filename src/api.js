class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function request(path, { method = 'GET', body } = {}) {
  const headers = {};
  if (method !== 'GET') headers['X-FixFlow-Request'] = '1';
  if (body && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }
  const response = await fetch(`/api${path}`, { method, headers, body });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new ApiError(data?.error || `Request failed (${response.status}).`, response.status);
  }
  return response.status === 204 ? null : response.json();
}

const id = (value) => encodeURIComponent(value);
export const api = {
  async session() {
    try {
      return await request('/auth/session');
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }
  },
  signIn: (email, password) => request('/auth/sign-in', { method: 'POST', body: { email, password } }),
  signUp: (email, password) => request('/auth/sign-up', { method: 'POST', body: { email, password } }),
  reset: (email) => request('/auth/reset', { method: 'POST', body: { email } }),
  callback: (accessToken, refreshToken) =>
    request('/auth/callback', { method: 'POST', body: { accessToken, refreshToken } }),
  signOut: () => request('/auth/sign-out', { method: 'POST' }),
  updatePassword: (password) => request('/auth/password', { method: 'POST', body: { password } }),
  memberships: () => request('/memberships'),
  workspaceData: (workspaceId) => request(`/workspaces/${id(workspaceId)}/data`),
  equipment: (equipmentId) => request(`/equipment/${id(equipmentId)}`),
  createWorkspace: (name) => request('/workspaces', { method: 'POST', body: { name } }),
  addMember: (workspaceId, email, role) =>
    request(`/workspaces/${id(workspaceId)}/members`, { method: 'POST', body: { email, role } }),
  create: (table, values) => request(`/${table}`, { method: 'POST', body: values }),
  update: (table, itemId, values) => request(`/${table}/${id(itemId)}`, { method: 'PATCH', body: values }),
  convertReport: (reportId) => request(`/reports/${id(reportId)}/convert`, { method: 'POST' }),
  updateAssignedOrder: (orderId, values) =>
    request(`/work-orders/${id(orderId)}/assigned-update`, { method: 'POST', body: values }),
  async attachment(attachmentId) {
    const response = await fetch(`/api/attachments/${id(attachmentId)}/file`);
    if (!response.ok) {
      const data = await response.json().catch(() => null);
      throw new ApiError(data?.error || `Request failed (${response.status}).`, response.status);
    }
    return response.blob();
  },
  upload(workspaceId, target, targetId, file) {
    const body = new FormData();
    body.append('workspaceId', workspaceId);
    body.append('target', target);
    body.append('id', targetId);
    body.append('file', file);
    return request('/attachments', { method: 'POST', body });
  },
  events: (workspaceId) => new EventSource(`/api/workspaces/${id(workspaceId)}/events`)
};
