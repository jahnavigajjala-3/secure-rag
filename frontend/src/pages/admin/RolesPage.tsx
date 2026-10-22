import React, { useEffect, useState } from 'react';
import PageHeader from '../../components/layout/PageHeader';
import { Card, CardContent } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { Alert } from '../../components/ui/alert';
import { api } from '../../api/client';
import {
  Users,
  UserPlus,
  Plus,
  Search,
  RefreshCw,
  Copy,
  Check,
  X,
  Trash2,
  Lock,
  Eye,
  EyeOff,
  Sparkles,
  Shield,
  CheckCircle2,
} from 'lucide-react';

export interface Role {
  id: string;
  name: string;
}

export interface UserItem {
  id: string;
  username: string;
  full_name: string | null;
  email: string | null;
  is_active: boolean;
  created_at: string | null;
  roles: Role[];
}

function roleBadgeColor(name: string): string {
  const lower = name.toLowerCase();
  if (lower === 'admin') return 'bg-purple-100 text-purple-700 border-purple-200';
  if (lower === 'employee') return 'bg-blue-100 text-blue-700 border-blue-200';
  if (lower === 'hr') return 'bg-emerald-100 text-emerald-700 border-emerald-200';
  if (lower === 'finance') return 'bg-amber-100 text-amber-700 border-amber-200';
  if (lower === 'engineering') return 'bg-cyan-100 text-cyan-700 border-cyan-200';
  return 'bg-slate-100 text-slate-700 border-slate-200';
}

function generateRandomPassword(length = 10): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
  let pass = '';
  for (let i = 0; i < length; i++) {
    pass += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return pass;
}

export default function RolesPage() {
  const [roles, setRoles] = useState<Role[]>([]);
  const [users, setUsers] = useState<UserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  // Modals state
  const [isAddUserOpen, setIsAddUserOpen] = useState(false);
  const [isAddRoleOpen, setIsAddRoleOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserItem | null>(null);
  const [credentialsModal, setCredentialsModal] = useState<{
    name: string;
    email: string;
    username: string;
    password: string;
    roles: string[];
  } | null>(null);

  // Add User Form state
  const [newUserForm, setNewUserForm] = useState({
    fullName: '',
    email: '',
    username: '',
    password: '',
    roleIds: [] as string[],
  });
  const [showPassword, setShowPassword] = useState(false);
  const [userFormSubmitting, setUserFormSubmitting] = useState(false);
  const [userFormError, setUserFormError] = useState<string | null>(null);

  // Edit Roles state
  const [editRoleIds, setEditRoleIds] = useState<string[]>([]);
  const [editRolesSubmitting, setEditRolesSubmitting] = useState(false);
  const [editRolesError, setEditRolesError] = useState<string | null>(null);

  // Add Role Form state
  const [newRoleName, setNewRoleName] = useState('');
  const [roleFormSubmitting, setRoleFormSubmitting] = useState(false);
  const [roleFormError, setRoleFormError] = useState<string | null>(null);

  // Copy feedback
  const [copied, setCopied] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [fetchedRoles, fetchedUsers] = await Promise.all([
        api.get<Role[]>('/api/roles'),
        api.get<UserItem[]>('/api/users'),
      ]);
      setRoles(fetchedRoles);
      setUsers(fetchedUsers);
    } catch (err: any) {
      setError(err.message || 'Failed to load roles and users.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchData();
  }, []);

  // Open Add Employee Modal
  const openAddEmployeeModal = () => {
    const employeeRole = roles.find((r) => r.name.toLowerCase() === 'employee');
    setNewUserForm({
      fullName: '',
      email: '',
      username: '',
      password: generateRandomPassword(10),
      roleIds: employeeRole ? [employeeRole.id] : [],
    });
    setShowPassword(false);
    setUserFormError(null);
    setIsAddUserOpen(true);
  };

  // Handle Add Employee submit
  const handleAddEmployeeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserFormError(null);

    if (!newUserForm.fullName.trim() || !newUserForm.email.trim()) {
      setUserFormError('Full name and email are required.');
      return;
    }

    if (!newUserForm.password || newUserForm.password.length < 6) {
      setUserFormError('Password must be at least 6 characters long.');
      return;
    }

    setUserFormSubmitting(true);
    try {
      const payload = {
        full_name: newUserForm.fullName.trim(),
        email: newUserForm.email.trim().toLowerCase(),
        username: newUserForm.username.trim() || undefined,
        password: newUserForm.password.trim(),
        role_ids: newUserForm.roleIds,
      };

      const result = await api.post<any>('/api/users', payload);
      setIsAddUserOpen(false);

      // Show credentials dialog so admin can copy credentials
      const assignedRoleNames = roles
        .filter((r) => newUserForm.roleIds.includes(r.id))
        .map((r) => r.name);

      setCredentialsModal({
        name: newUserForm.fullName.trim(),
        email: newUserForm.email.trim().toLowerCase(),
        username: result.username,
        password: result.plaintext_password || newUserForm.password,
        roles: assignedRoleNames.length > 0 ? assignedRoleNames : ['employee'],
      });

      await fetchData();
    } catch (err: any) {
      setUserFormError(err.message || 'Failed to create employee account.');
    } finally {
      setUserFormSubmitting(false);
    }
  };

  // Open Edit Roles Modal for a specific user
  const openEditRoles = (user: UserItem) => {
    setEditingUser(user);
    setEditRoleIds(user.roles.map((r) => r.id));
    setEditRolesError(null);
  };

  // Toggle role in Edit Roles modal
  const toggleEditRole = (roleId: string) => {
    setEditRoleIds((prev) =>
      prev.includes(roleId) ? prev.filter((id) => id !== roleId) : [...prev, roleId]
    );
  };

  // Submit updated roles
  const handleSaveUserRoles = async () => {
    if (!editingUser) return;
    setEditRolesSubmitting(true);
    setEditRolesError(null);

    try {
      await api.put(`/api/users/${editingUser.id}/roles`, {
        role_ids: editRoleIds,
      });
      setEditingUser(null);
      await fetchData();
    } catch (err: any) {
      setEditRolesError(err.message || 'Failed to update user roles.');
    } finally {
      setEditRolesSubmitting(false);
    }
  };

  // Create New Role
  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newRoleName.trim().toLowerCase().replace(/\s+/g, '-');
    if (!cleanName) {
      setRoleFormError('Role name is required.');
      return;
    }

    setRoleFormSubmitting(true);
    setRoleFormError(null);
    try {
      await api.post('/api/roles', { name: cleanName });
      setNewRoleName('');
      setIsAddRoleOpen(false);
      await fetchData();
    } catch (err: any) {
      setRoleFormError(err.message || 'Failed to create role.');
    } finally {
      setRoleFormSubmitting(false);
    }
  };

  // Delete Role
  const handleDeleteRole = async (role: Role) => {
    if (['admin', 'employee'].includes(role.name.toLowerCase())) {
      alert(`Cannot delete system role "${role.name}".`);
      return;
    }

    const confirmDelete = window.confirm(
      `Are you sure you want to delete role "${role.name}"? It will be removed from all assigned users.`
    );
    if (!confirmDelete) return;

    try {
      await api.delete(`/api/roles/${role.id}`);
      await fetchData();
    } catch (err: any) {
      alert(err.message || 'Failed to delete role.');
    }
  };

  // Copy credentials helper
  const handleCopyCredentials = () => {
    if (!credentialsModal) return;
    const text = `SecureRAG Login Credentials\nEmail: ${credentialsModal.email}\nUsername: ${credentialsModal.username}\nPassword: ${credentialsModal.password}\nAssigned Roles: ${credentialsModal.roles.join(', ')}`;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Filtered users for table
  const filteredUsers = users.filter((u) => {
    const q = search.toLowerCase();
    return (
      (u.full_name ?? '').toLowerCase().includes(q) ||
      (u.email ?? '').toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      u.roles.some((r) => r.name.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <PageHeader
          title="Roles & Employee Provisioning"
          description="Assign roles, provision new employees directly with passwords, and manage access privileges."
        />
        <div className="flex items-center gap-2">
          <Button
            onClick={() => setIsAddRoleOpen(true)}
            variant="outline"
            className="flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            New Role
          </Button>
          <Button
            onClick={openAddEmployeeModal}
            className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white"
          >
            <UserPlus className="w-4 h-4" />
            Add Employee
          </Button>
        </div>
      </div>

      {error && <Alert>{error}</Alert>}

      {/* Roles Overview Cards */}
      <div>
        <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wider mb-3">
          Available Roles ({roles.length})
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
          {roles.map((role) => {
            const count = users.filter((u) => u.roles.some((r) => r.id === role.id)).length;
            const isProtected = ['admin', 'employee'].includes(role.name.toLowerCase());
            return (
              <Card key={role.id} className="relative group border-slate-200">
                <CardContent className="p-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-xs font-semibold border ${roleBadgeColor(
                          role.name
                        )}`}
                      >
                        {role.name}
                      </span>
                      <p className="mt-2 text-xl font-bold text-slate-800">{count}</p>
                      <p className="text-xs text-slate-400">
                        {count === 1 ? '1 assigned user' : `${count} assigned users`}
                      </p>
                    </div>
                    {!isProtected && (
                      <button
                        onClick={() => handleDeleteRole(role)}
                        title="Delete Role"
                        className="text-slate-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Users & Role Assignment Table */}
      <Card>
        <CardContent className="p-0">
          <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-100">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search user by name, email, or role…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-400"
              />
            </div>
            <button
              onClick={() => void fetchData()}
              disabled={loading}
              className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-40 transition-colors"
              title="Refresh"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {loading ? (
            <div className="p-8 text-center text-sm text-slate-400 animate-pulse">
              Loading users and roles…
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-slate-400 gap-2">
              <Users className="w-8 h-8" />
              <p className="text-sm">No users found.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Assigned Roles</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.map((user) => {
                    const initials = (user.full_name ?? user.username)
                      .split(' ')
                      .map((w) => w[0])
                      .join('')
                      .toUpperCase()
                      .slice(0, 2);

                    return (
                      <tr key={user.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-xs flex-shrink-0">
                              {initials}
                            </div>
                            <div>
                              <p className="font-medium text-slate-800">
                                {user.full_name ?? user.username}
                              </p>
                              <p className="text-xs text-slate-400">@{user.username}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{user.email ?? '—'}</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5 items-center">
                            {user.roles.length === 0 ? (
                              <span className="text-xs text-slate-400 italic">No roles</span>
                            ) : (
                              user.roles.map((r) => (
                                <span
                                  key={r.id}
                                  className={`px-2 py-0.5 rounded text-xs font-medium border ${roleBadgeColor(
                                    r.name
                                  )}`}
                                >
                                  {r.name}
                                </span>
                              ))
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => openEditRoles(user)}
                            className="text-xs font-medium text-indigo-600 border-indigo-200 hover:bg-indigo-50"
                          >
                            <Shield className="w-3.5 h-3.5 mr-1" />
                            Assign Roles
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ================= MODAL: ADD EMPLOYEE ================= */}
      {isAddUserOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-800">Add New Employee</h3>
                <p className="text-xs text-slate-500">
                  Provision an employee account directly with credentials and assigned roles.
                </p>
              </div>
              <button
                onClick={() => setIsAddUserOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {userFormError && <Alert>{userFormError}</Alert>}

            <form onSubmit={handleAddEmployeeSubmit} className="space-y-4 text-sm">
              <div className="space-y-1">
                <Label htmlFor="emp_name">Full Name</Label>
                <Input
                  id="emp_name"
                  placeholder="e.g. Sarah Jenkins"
                  value={newUserForm.fullName}
                  onChange={(e) => setNewUserForm({ ...newUserForm, fullName: e.target.value })}
                  disabled={userFormSubmitting}
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="emp_email">Email Address</Label>
                <Input
                  id="emp_email"
                  type="email"
                  placeholder="e.g. sarah.jenkins@company.com"
                  value={newUserForm.email}
                  onChange={(e) => setNewUserForm({ ...newUserForm, email: e.target.value })}
                  disabled={userFormSubmitting}
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="emp_username">Username (Optional)</Label>
                <Input
                  id="emp_username"
                  placeholder="Auto-derived from email if left blank"
                  value={newUserForm.username}
                  onChange={(e) => setNewUserForm({ ...newUserForm, username: e.target.value })}
                  disabled={userFormSubmitting}
                />
              </div>

              {/* Password field with generator */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <Label htmlFor="emp_pass">Assign Initial Password</Label>
                  <button
                    type="button"
                    onClick={() =>
                      setNewUserForm({ ...newUserForm, password: generateRandomPassword(10) })
                    }
                    className="text-xs text-indigo-600 hover:text-indigo-700 flex items-center gap-1 font-medium"
                  >
                    <Sparkles className="w-3 h-3" />
                    Regenerate
                  </button>
                </div>
                <div className="relative">
                  <Input
                    id="emp_pass"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Enter or generate password"
                    value={newUserForm.password}
                    onChange={(e) => setNewUserForm({ ...newUserForm, password: e.target.value })}
                    disabled={userFormSubmitting}
                    className="pr-10 font-mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Role Selection */}
              <div className="space-y-1.5 pt-1">
                <Label>Assign Roles</Label>
                <div className="grid grid-cols-2 gap-2 max-h-36 overflow-y-auto p-1 border border-slate-100 rounded-lg">
                  {roles.map((r) => {
                    const isChecked = newUserForm.roleIds.includes(r.id);
                    return (
                      <label
                        key={r.id}
                        className={`flex items-center gap-2 p-2 rounded border text-xs cursor-pointer transition-colors ${
                          isChecked
                            ? 'bg-indigo-50 border-indigo-300 text-indigo-800'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {
                            setNewUserForm((prev) => ({
                              ...prev,
                              roleIds: isChecked
                                ? prev.roleIds.filter((id) => id !== r.id)
                                : [...prev.roleIds, r.id],
                            }));
                          }}
                          className="rounded text-indigo-600 focus:ring-indigo-500"
                        />
                        <span className="font-medium">{r.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-lg bg-slate-50 p-2.5 text-xs text-slate-500 flex items-start gap-2 border border-slate-200">
                <Lock className="w-4 h-4 text-slate-400 flex-shrink-0 mt-0.5" />
                <span>
                  The employee can log in immediately with this email and password. Self-signup is
                  not required.
                </span>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsAddUserOpen(false)}
                  disabled={userFormSubmitting}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={userFormSubmitting}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white"
                >
                  {userFormSubmitting ? 'Provisioning…' : 'Create & Provision Employee'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: EDIT USER ROLES ================= */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-800">Assign Roles</h3>
                <p className="text-xs text-slate-500">
                  Managing roles for{' '}
                  <strong className="text-slate-800">
                    {editingUser.full_name ?? editingUser.username}
                  </strong>{' '}
                  ({editingUser.email})
                </p>
              </div>
              <button
                onClick={() => setEditingUser(null)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editRolesError && <Alert>{editRolesError}</Alert>}

            <div className="space-y-2 py-2">
              <Label>Select Roles for this User</Label>
              <div className="space-y-2 max-h-56 overflow-y-auto p-1">
                {roles.map((r) => {
                  const isChecked = editRoleIds.includes(r.id);
                  return (
                    <label
                      key={r.id}
                      onClick={() => toggleEditRole(r.id)}
                      className={`flex items-center justify-between p-3 rounded-lg border text-sm cursor-pointer transition-colors ${
                        isChecked
                          ? 'bg-indigo-50 border-indigo-300 text-indigo-900'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {}} // handled by label onClick
                          className="rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4"
                        />
                        <span className="font-semibold">{r.name}</span>
                      </div>
                      <span
                        className={`text-xs px-2 py-0.5 rounded border ${roleBadgeColor(r.name)}`}
                      >
                        {r.name}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingUser(null)}
                disabled={editRolesSubmitting}
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleSaveUserRoles}
                disabled={editRolesSubmitting}
                className="bg-indigo-600 hover:bg-indigo-700 text-white"
              >
                {editRolesSubmitting ? 'Saving Roles…' : 'Save Roles'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: CREATE ROLE ================= */}
      {isAddRoleOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-sm w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-800">Create New Role</h3>
              <button
                onClick={() => setIsAddRoleOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {roleFormError && <Alert>{roleFormError}</Alert>}

            <form onSubmit={handleCreateRole} className="space-y-4 text-sm">
              <div className="space-y-1">
                <Label htmlFor="role_name">Role Name</Label>
                <Input
                  id="role_name"
                  placeholder="e.g. hr, finance, engineering"
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value)}
                  disabled={roleFormSubmitting}
                  autoFocus
                />
                <p className="text-xs text-slate-400">
                  Role names will be formatted in lowercase (e.g., engineering).
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsAddRoleOpen(false)}
                  disabled={roleFormSubmitting}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={roleFormSubmitting}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white"
                >
                  {roleFormSubmitting ? 'Creating…' : 'Create Role'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: CREDENTIALS SUMMARY (COPY) ================= */}
      {credentialsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center gap-3 text-emerald-600">
              <CheckCircle2 className="w-6 h-6" />
              <h3 className="text-lg font-bold text-slate-800">Employee Account Provisioned!</h3>
            </div>

            <p className="text-xs text-slate-600">
              The employee account has been created with the initial credentials below. Copy and
              share these credentials with the employee.
            </p>

            <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 space-y-2 text-xs font-mono">
              <div>
                <span className="text-slate-400">Name:</span>{' '}
                <span className="text-slate-800 font-semibold">{credentialsModal.name}</span>
              </div>
              <div>
                <span className="text-slate-400">Email:</span>{' '}
                <span className="text-slate-800 font-semibold">{credentialsModal.email}</span>
              </div>
              <div>
                <span className="text-slate-400">Username:</span>{' '}
                <span className="text-slate-800">{credentialsModal.username}</span>
              </div>
              <div>
                <span className="text-slate-400">Password:</span>{' '}
                <span className="text-indigo-700 font-bold bg-indigo-50 px-1 py-0.5 rounded">
                  {credentialsModal.password}
                </span>
              </div>
              <div>
                <span className="text-slate-400">Roles:</span>{' '}
                <span className="text-slate-800 font-semibold">
                  {credentialsModal.roles.join(', ')}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleCopyCredentials}
                className="flex items-center gap-1.5 text-xs text-indigo-600 border-indigo-200 hover:bg-indigo-50"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied to Clipboard!' : 'Copy Credentials'}
              </Button>
              <Button
                size="sm"
                onClick={() => setCredentialsModal(null)}
                className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs"
              >
                Done
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
