import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { useAuth } from '../../features/auth/auth-context';
import { ApiError } from '../../api/client';

export default function RegisterPage() {
  const navigate = useNavigate();
  const { register } = useAuth();
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    confirm_password: '',
    account_type: 'admin',
    admin_access_key: '',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleChange = (field: keyof typeof form, value: string) => {
    setForm((previous) => ({ ...previous, [field]: value }));
  };

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!form.name.trim() || !form.email.trim() || !form.password || !form.confirm_password) {
      setError('Full name, email, password, and confirmation are required.');
      return;
    }

    if (!form.admin_access_key.trim()) {
      setError('An Administrator Invitation Key is required to create an admin account.');
      return;
    }

    if (form.password !== form.confirm_password) {
      setError('Passwords do not match.');
      return;
    }

    if (form.password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    setIsSubmitting(true);

    try {
      await register({
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        password: form.password,
        confirm_password: form.confirm_password,
        account_type: 'admin',
        admin_access_key: form.admin_access_key.trim(),
      });
      navigate('/login', { replace: true });
    } catch (requestError) {
      const apiError = requestError as ApiError;
      setError(apiError.message || 'Unable to create your account.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle>Administrator Registration</CardTitle>
          <CardDescription>
            Register as an environment administrator using your organization's invite key.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {/* Employee notice */}
          <div className="mb-5 rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">
            <strong>Employee Notice:</strong> Self-registration is disabled for employees. Your account must be created directly by an administrator.
          </div>

          <form className="space-y-5" onSubmit={handleSubmit}>
            {error ? <Alert>{error}</Alert> : null}

            <div className="space-y-2">
              <Label htmlFor="name">Full name</Label>
              <Input
                id="name"
                value={form.name}
                onChange={(event) => handleChange('name', event.target.value)}
                placeholder="Alex Morgan"
                disabled={isSubmitting}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="email">Admin email</Label>
              <Input
                id="email"
                type="email"
                value={form.email}
                onChange={(event) => handleChange('email', event.target.value)}
                placeholder="admin@company.com"
                disabled={isSubmitting}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  value={form.password}
                  onChange={(event) => handleChange('password', event.target.value)}
                  placeholder="••••••••"
                  disabled={isSubmitting}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirm_password">Confirm password</Label>
                <Input
                  id="confirm_password"
                  type="password"
                  value={form.confirm_password}
                  onChange={(event) => handleChange('confirm_password', event.target.value)}
                  placeholder="••••••••"
                  disabled={isSubmitting}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="admin_access_key">Administrator Invitation Key</Label>
              <Input
                id="admin_access_key"
                value={form.admin_access_key}
                onChange={(event) => handleChange('admin_access_key', event.target.value)}
                placeholder="Enter admin invitation key"
                disabled={isSubmitting}
              />
              <p className="text-xs text-slate-500">
                Required to bootstrap administrator privileges.
              </p>
            </div>

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? 'Creating admin account…' : 'Create Admin Account'}
            </Button>
          </form>

          <p className="mt-5 text-center text-sm text-slate-600">
            Already have an account?{' '}
            <Link to="/login" className="font-medium text-blue-700 hover:text-blue-800">
              Sign in
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
