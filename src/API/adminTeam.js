import { client } from "./client";

// The administrator team. Every call needs the "Manage the admin team" permission.
export const adminTeamApi = {
  getAll: () => client.get("/admin/team").then((r) => r.data),
  add: (payload) => client.post("/admin/team", payload).then((r) => r.data),
  update: (id, payload) => client.put(`/admin/team/${id}`, payload).then((r) => r.data),
  // Pause or resume (reversible, nothing is lost).
  setStatus: (id, payload) => client.post(`/admin/team/${id}/status`, payload).then((r) => r.data),
  // Remove or restore admin access (the saved role and permissions are kept).
  setAccess: (id, payload) => client.post(`/admin/team/${id}/access`, payload).then((r) => r.data),
  activity: (params = {}) => client.get("/admin/team/activity", { params }).then((r) => r.data),
};
