import { apiRequest } from "./api";

function buildQuery(filters = {}) {
  const params = new URLSearchParams();

  Object.entries(filters).forEach(([key, value]) => {
    if (
      value !== undefined &&
      value !== null &&
      value !== ""
    ) {
      params.set(key, String(value));
    }
  });

  const query = params.toString();

  return query ? `?${query}` : "";
}

export const adminService = {
  dashboard(token) {
    return apiRequest("/admin/dashboard", {
      method: "GET",
      token,
    });
  },

  listUsers(token, filters = {}) {
    return apiRequest(
      `/admin/users${buildQuery(filters)}`,
      {
        method: "GET",
        token,
      }
    );
  },

  getUser(token, userId) {
    return apiRequest(
      `/admin/users/${encodeURIComponent(userId)}`,
      {
        method: "GET",
        token,
      }
    );
  },

  updateUserStatus(token, userId, isActive, reason) {
    return apiRequest(
      `/admin/users/${encodeURIComponent(userId)}/status`,
      {
        method: "PATCH",
        token,
        body: JSON.stringify({
          is_active: isActive,
          reason: reason.trim(),
        }),
      }
    );
  },

  listClothing(token, filters = {}) {
    return apiRequest(
      `/admin/clothing${buildQuery(filters)}`,
      {
        method: "GET",
        token,
      }
    );
  },

  listExchanges(token, filters = {}) {
    return apiRequest(
      `/admin/exchanges${buildQuery(filters)}`,
      {
        method: "GET",
        token,
      }
    );
  },

  moderateExchange(token, exchangeId, reason) {
    return apiRequest(
      `/admin/exchanges/${encodeURIComponent(exchangeId)}/moderate`,
      {
        method: "POST",
        token,
        body: JSON.stringify({
          reason: reason.trim(),
        }),
      }
    );
  },

  listRequests(token, filters = {}) {
    return apiRequest(
      `/admin/requests${buildQuery(filters)}`,
      {
        method: "GET",
        token,
      }
    );
  },

  listAuditLogs(token, filters = {}) {
    return apiRequest(
      `/admin/audit${buildQuery(filters)}`,
      {
        method: "GET",
        token,
      }
    );
  },
};
