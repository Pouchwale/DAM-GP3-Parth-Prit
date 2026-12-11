import { zodResolver } from '@hookform/resolvers/zod';
import {
  ROLES,
  ROLE_LABEL,
  formatDateTime,
  newUserInput,
  qk,
  updateUserInput,
  type AdminUser,
  type Role,
  type Session,
} from '@dam/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, MonitorSmartphone, Pencil, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { AdminBody, AdminHeader } from '@/components/layout/admin-layout';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/input';
import { Pill, type PillProps } from '@/components/ui/pill';
import { EmptyState, QueryBoundary, Spinner } from '@/components/ui/states';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { TableSkeleton, useNotify } from './admin-kit';

const ROLE_TONE: Record<Role, PillProps['tone']> = { superadmin: 'pink', accounts: 'blue', viewer: 'white' };

function isLocked(u: AdminUser) {
  return u.locked_until !== null && new Date(u.locked_until).getTime() > Date.now();
}

type DialogState =
  | { kind: 'add' }
  | { kind: 'edit'; user: AdminUser }
  | { kind: 'password'; user: AdminUser }
  | { kind: 'sessions'; user: AdminUser }
  | { kind: 'active'; user: AdminUser }
  | null;

export function UsersPage() {
  const users = useQuery({ queryKey: qk.admin.users, queryFn: () => api.admin.users.list() });
  const [dialog, setDialog] = useState<DialogState>(null);
  const close = () => setDialog(null);

  return (
    <AdminBody>
      <AdminHeader
        section="Users"
        title="Who can sign in"
        intro="One account per person, used on the web and the Android app. Sessions last 30 days unless you revoke them; five wrong passwords lock an account for 15 minutes."
        actions={
          <Button variant="primary" size="lg" onClick={() => setDialog({ kind: 'add' })}>
            <Plus className="size-4" aria-hidden />
            Add user
          </Button>
        }
      />
      <QueryBoundary query={users} loading={<TableSkeleton />}>
        {(data) => <UsersTable rows={data.items} onAction={setDialog} onAdd={() => setDialog({ kind: 'add' })} />}
      </QueryBoundary>

      <AddUserDialog open={dialog?.kind === 'add'} onClose={close} />
      {dialog?.kind === 'edit' ? <EditUserDialog user={dialog.user} onClose={close} /> : null}
      {dialog?.kind === 'password' ? <PasswordDialog user={dialog.user} onClose={close} /> : null}
      {dialog?.kind === 'sessions' ? <SessionsDialog user={dialog.user} onClose={close} /> : null}
      {dialog?.kind === 'active' ? <ActiveConfirm user={dialog.user} onClose={close} /> : null}
    </AdminBody>
  );
}

function UsersTable({ rows, onAction, onAdd }: { rows: AdminUser[]; onAction: (d: DialogState) => void; onAdd: () => void }) {
  const { user: me } = useAuth();
  const columns = useMemo<Column<AdminUser>[]>(
    () => [
      {
        id: 'name',
        header: 'Name · username',
        width: '22%',
        rowHeader: true,
        cell: (u) => (
          <span className="flex flex-col gap-0.5">
            <span>
              {u.display_name}
              {u.id === me?.id ? <span className="ml-2 text-xs font-extrabold caps text-fg2">(you)</span> : null}
            </span>
            <span className="font-mono text-xs font-semibold">{u.username}</span>
          </span>
        ),
      },
      { id: 'role', header: 'Role', width: '12%', cell: (u) => <Pill tone={ROLE_TONE[u.role]}>{ROLE_LABEL[u.role]}</Pill> },
      {
        id: 'active',
        header: 'Status',
        width: '17%',
        cell: (u) => (
          <span className="flex flex-col items-start gap-1">
            {u.is_active ? <Pill tone="white">Active</Pill> : <Pill tone="muted">Deactivated</Pill>}
            {isLocked(u) ? (
              <>
                <Pill tone="orange" size="sm">
                  Locked
                </Pill>
                <span className="text-xs font-bold">until {formatDateTime(u.locked_until)}</span>
              </>
            ) : null}
          </span>
        ),
      },
      { id: 'last', header: 'Last login', width: '11%', cell: (u) => formatDateTime(u.last_login_at) },
      { id: 'sessions', header: 'Sessions', width: '8%', align: 'right', cell: (u) => u.active_sessions },
      {
        id: 'actions',
        header: 'Actions',
        width: '30%',
        cell: (u) => (
          <div className="grid w-max grid-cols-2 gap-2">
            <Button size="sm" onClick={() => onAction({ kind: 'edit', user: u })} aria-label={`Edit ${u.display_name}`}>
              <Pencil className="size-3.5" aria-hidden />
              Edit
            </Button>
            <Button size="sm" onClick={() => onAction({ kind: 'password', user: u })} aria-label={`Reset password of ${u.display_name}`}>
              <KeyRound className="size-3.5" aria-hidden />
              Password
            </Button>
            <Button size="sm" onClick={() => onAction({ kind: 'sessions', user: u })} aria-label={`Sessions of ${u.display_name}`}>
              <MonitorSmartphone className="size-3.5" aria-hidden />
              Sessions
            </Button>
            <Button
              size="sm"
              variant={u.is_active ? 'ghost' : 'sun'}
              disabled={u.id === me?.id}
              title={u.id === me?.id ? 'You cannot deactivate your own account' : undefined}
              onClick={() => onAction({ kind: 'active', user: u })}
            >
              {u.is_active ? 'Deactivate' : 'Activate'}
            </Button>
          </div>
        ),
      },
    ],
    [me?.id, onAction],
  );

  return (
    <DataTable
      rows={rows}
      columns={columns}
      rowKey={(u) => u.id}
      caption="Users"
      minWidth={880}
      rowClassName={(u) => (u.is_active ? undefined : 'bg-yellow-tint/40')}
      empty={
        <EmptyState title="No users yet" action={<Button variant="primary" onClick={onAdd}>Add user</Button>}>
          Add the accounts team and viewers here.
        </EmptyState>
      }
    />
  );
}

function RoleSelect(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <Select {...props}>
      {ROLES.map((r) => (
        <option key={r} value={r}>
          {ROLE_LABEL[r]}
        </option>
      ))}
    </Select>
  );
}

function AddUserDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const notify = useNotify();
  const form = useForm({
    resolver: zodResolver(newUserInput),
    defaultValues: { username: '', display_name: '', role: 'accounts' as Role, password: '' },
  });
  const { errors } = form.formState;
  const create = useMutation({
    mutationFn: api.admin.users.create,
    onSuccess: (u) => {
      notify.ok(`${u.display_name} can now sign in as ${u.username}.`);
      void qc.invalidateQueries({ queryKey: qk.admin.users });
      form.reset();
      onClose();
    },
    onError: notify.fail,
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          form.reset();
          onClose();
        }
      }}
      title="Add user"
      description="Give the password to the person; they use it on the web and in the app."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="add-user" loading={create.isPending}>
            Add user
          </Button>
        </>
      }
    >
      <form id="add-user" className="flex flex-col gap-4" onSubmit={form.handleSubmit((v) => create.mutate(v))} noValidate>
        <Field label="Full name" error={errors.display_name?.message}>
          {(p) => <Input {...p} autoComplete="off" {...form.register('display_name')} />}
        </Field>
        <Field label="Username" hint="Lower-case letters, digits, dot, dash or underscore" error={errors.username?.message}>
          {(p) => <Input {...p} autoComplete="off" autoCapitalize="none" spellCheck={false} {...form.register('username')} />}
        </Field>
        <Field label="Role" error={errors.role?.message}>
          {(p) => <RoleSelect {...p} {...form.register('role')} />}
        </Field>
        <Field label="Password" hint="At least 10 characters" error={errors.password?.message}>
          {(p) => <Input {...p} type="password" autoComplete="new-password" {...form.register('password')} />}
        </Field>
      </form>
    </Dialog>
  );
}

function useUpdateUser(user: AdminUser, onDone: () => void, successText: string) {
  const qc = useQueryClient();
  const notify = useNotify();
  return useMutation({
    mutationFn: (body: Parameters<typeof api.admin.users.update>[1]) => api.admin.users.update(user.id, body),
    onSuccess: () => {
      notify.ok(successText);
      void qc.invalidateQueries({ queryKey: qk.admin.users });
      onDone();
    },
    onError: notify.fail,
  });
}

const editSchema = updateUserInput.pick({ display_name: true, role: true }).required();

function EditUserDialog({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const form = useForm({
    resolver: zodResolver(editSchema),
    defaultValues: { display_name: user.display_name, role: user.role },
  });
  const { errors } = form.formState;
  const update = useUpdateUser(user, onClose, `${user.username} saved.`);
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Edit user"
      description={`Username ${user.username} cannot change.`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="edit-user" loading={update.isPending}>
            Save
          </Button>
        </>
      }
    >
      <form id="edit-user" className="flex flex-col gap-4" onSubmit={form.handleSubmit((v) => update.mutate(v))} noValidate>
        <Field label="Full name" error={errors.display_name?.message}>
          {(p) => <Input {...p} {...form.register('display_name')} />}
        </Field>
        <Field label="Role" hint="A role change applies on the person's next request." error={errors.role?.message}>
          {(p) => <RoleSelect {...p} {...form.register('role')} />}
        </Field>
      </form>
    </Dialog>
  );
}

const passwordSchema = updateUserInput.pick({ password: true }).required();

function PasswordDialog({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const form = useForm({ resolver: zodResolver(passwordSchema), defaultValues: { password: '' } });
  const { errors } = form.formState;
  const update = useUpdateUser(user, onClose, `New password set for ${user.username}.`);
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Reset password"
      description={`Sets a new password for ${user.display_name}. Tell them in person.`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="reset-password" loading={update.isPending}>
            Set password
          </Button>
        </>
      }
    >
      <form id="reset-password" className="flex flex-col gap-4" onSubmit={form.handleSubmit((v) => update.mutate(v))} noValidate>
        <Field label="New password" hint="At least 10 characters" error={errors.password?.message}>
          {(p) => <Input {...p} type="password" autoComplete="new-password" {...form.register('password')} />}
        </Field>
      </form>
    </Dialog>
  );
}

function ActiveConfirm({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const deactivate = user.is_active;
  const update = useUpdateUser(
    user,
    onClose,
    deactivate ? `${user.username} deactivated.` : `${user.username} can sign in again.`,
  );
  return (
    <ConfirmDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={deactivate ? 'Deactivate user?' : 'Activate user?'}
      body={
        deactivate
          ? `${user.display_name} will be signed out on every device and cannot sign in until you activate the account again. Their uploads and corrections stay.`
          : `${user.display_name} will be able to sign in again with their current password.`
      }
      confirmLabel={deactivate ? 'Deactivate' : 'Activate'}
      danger={deactivate}
      loading={update.isPending}
      onConfirm={() => update.mutate({ is_active: !deactivate })}
    />
  );
}

function SessionsDialog({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const qc = useQueryClient();
  const notify = useNotify();
  const sessions = useQuery({ queryKey: qk.admin.sessions(user.id), queryFn: () => api.admin.users.sessions(user.id) });
  /** null = nothing to confirm, 'all' = every session, a number = one session. */
  const [confirm, setConfirm] = useState<number | 'all' | null>(null);
  const revoke = useMutation({
    mutationFn: (target: number | 'all') => api.admin.users.revokeSessions(user.id, target === 'all' ? undefined : target),
    onSuccess: (_, target) => {
      notify.ok(target === 'all' ? `All sessions of ${user.username} revoked.` : 'Session revoked.');
      void qc.invalidateQueries({ queryKey: qk.admin.sessions(user.id) });
      void qc.invalidateQueries({ queryKey: qk.admin.users });
      setConfirm(null);
    },
    onError: notify.fail,
  });

  const live = sessions.data?.items.filter((s) => !s.revoked) ?? [];

  return (
    <>
      <Dialog
        open={confirm === null}
        onOpenChange={(o) => !o && onClose()}
        title="Sessions"
        description={`Devices where ${user.display_name} is signed in.`}
        className="max-w-3xl"
        footer={
          <>
            <Button onClick={onClose}>Close</Button>
            <Button variant="danger" disabled={live.length === 0} onClick={() => setConfirm('all')}>
              Revoke all
            </Button>
          </>
        }
      >
        <QueryBoundary query={sessions} loading={<Spinner label="Loading sessions" />}>
          {(data) =>
            data.items.length === 0 ? (
              <EmptyState title="No sessions">This person has not signed in on any device.</EmptyState>
            ) : (
              <ul className="m-0 flex list-none flex-col gap-3 p-0">
                {data.items.map((s) => (
                  <SessionRow key={s.id} s={s} onRevoke={() => setConfirm(s.id)} />
                ))}
              </ul>
            )
          }
        </QueryBoundary>
      </Dialog>
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm === 'all' ? 'Revoke all sessions?' : 'Revoke this session?'}
        body={
          confirm === 'all'
            ? `${user.display_name} will be signed out on every device (web and app) and must sign in again.`
            : 'That device is signed out at once and must sign in again.'
        }
        confirmLabel={confirm === 'all' ? 'Revoke all' : 'Revoke'}
        danger
        loading={revoke.isPending}
        onConfirm={() => confirm !== null && revoke.mutate(confirm)}
      />
    </>
  );
}

function SessionRow({ s, onRevoke }: { s: Session; onRevoke: () => void }) {
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-md border-2 border-ink p-3.5">
      <div className="flex min-w-0 flex-[1_1_260px] flex-col gap-1">
        <span className="font-bold">{s.device ?? 'Unknown device'}</span>
        <span className="text-sm font-semibold text-fg2">
          Signed in {formatDateTime(s.created_at)} · last seen {formatDateTime(s.last_seen_at)} · expires {formatDateTime(s.expires_at)}
        </span>
      </div>
      {s.revoked ? (
        <Pill tone="muted">Revoked</Pill>
      ) : (
        <Button size="sm" variant="danger" onClick={onRevoke} aria-label={`Revoke session on ${s.device ?? 'unknown device'}`}>
          Revoke
        </Button>
      )}
    </li>
  );
}
