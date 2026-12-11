import { ApiError, loginRequest, type LoginRequest } from '@dam/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import logoPink from '@/assets/pouchwale-logo-pink.png';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/input';
import { errorMessage } from '@/components/ui/states';
import { useAuth } from '@/lib/auth';

/** Only same-app paths are allowed as the post-login target. */
/** A login can only fail for a reason the person can act on: wrong details, locked, or no server. */
function loginError(err: unknown): string {
  if (err instanceof ApiError) {
    const serverMissing = err.isNetwork || err.status === 404 || err.status >= 500 || err.code === 'bad_response';
    if (serverMissing) return 'The Invoice DAM server is not answering. Check that it is running, or ask the superadmin.';
  }
  return errorMessage(err);
}

function safeNext(next: string | null) {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/';
}

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm<LoginRequest>({ resolver: zodResolver(loginRequest), defaultValues: { username: '', password: '' } });

  if (user) return <Navigate to={safeNext(params.get('next'))} replace />;

  const onSubmit = form.handleSubmit(async (values) => {
    setServerError(null);
    try {
      await login(values);
      navigate(safeNext(params.get('next')), { replace: true });
    } catch (err) {
      setServerError(loginError(err));
    }
  });

  const { errors, isSubmitting } = form.formState;

  return (
    <div className="flex min-h-screen flex-col bg-yellow">
      <header className="flex items-center gap-4 border-b-3 border-ink px-4 py-5 sm:px-12">
        <img src={logoPink} alt="PouchWale" className="h-9 w-auto" />
        <span className="rounded-pill border-2 border-ink bg-white px-3 py-1.5 text-xs font-extrabold caps">Invoice DAM</span>
      </header>
      <main className="flex flex-1 flex-wrap items-center justify-center gap-10 px-4 py-10 sm:px-12">
        <div className="flex max-w-md flex-col gap-4">
          <p className="m-0 text-sm font-extrabold caps">Sales invoices · Purchase invoices · Delivery challans</p>
          <h1 className="text-5xl sm:text-[64px]">Find any invoice in one second</h1>
          <p className="m-0 text-lg leading-[1.45] font-bold">
            Sign in with the account the superadmin gave you. You stay signed in on this device for 30 days.
          </p>
        </div>
        <Card shadow="pink" className="w-full max-w-md">
          <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
            <h2 className="text-[32px]">Sign in</h2>
            <Field label="Username" error={errors.username?.message}>
              {(p) => <Input {...p} autoComplete="username" autoCapitalize="none" autoFocus {...form.register('username')} />}
            </Field>
            <Field label="Password" error={errors.password?.message}>
              {(p) => <Input {...p} type="password" autoComplete="current-password" {...form.register('password')} />}
            </Field>
            {serverError ? (
              <p role="alert" className="m-0 rounded-md border-2 border-ink bg-white p-3 text-sm font-bold shadow-pop-sm">
                {serverError}
              </p>
            ) : null}
            <Button type="submit" variant="primary" size="lg" loading={isSubmitting}>
              Sign in
            </Button>
            <p className="m-0 text-sm font-semibold text-fg2">Forgot your password? Ask the superadmin to reset it.</p>
          </form>
        </Card>
      </main>
    </div>
  );
}
