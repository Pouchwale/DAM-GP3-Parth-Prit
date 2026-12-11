import { createBrowserRouter, Navigate } from 'react-router';
import { AdminLayout } from '@/components/layout/admin-layout';
import { AppShell } from '@/components/layout/app-shell';
import { RequireAuth, RequireRole } from '@/components/layout/guards';
import { DocumentPage } from '@/pages/DocumentPage';
import { HomePage } from '@/pages/HomePage';
import { LoginPage } from '@/pages/LoginPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { ReviewPage } from '@/pages/ReviewPage';
import { ReviewQueuePage } from '@/pages/ReviewQueuePage';
import { SearchPage } from '@/pages/SearchPage';
import { UploadPage } from '@/pages/UploadPage';

// Admin screens load on first visit, so accounts and viewer users never download them.
export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  {
    element: (
      <RequireAuth>
        <AppShell />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <HomePage /> },
      { path: 'search', element: <SearchPage /> },
      { path: 'documents/:id', element: <DocumentPage /> },
      { path: 'upload', element: <RequireRole action="upload"><UploadPage /></RequireRole> },
      { path: 'review', element: <RequireRole action="review"><ReviewQueuePage /></RequireRole> },
      { path: 'review/:id', element: <RequireRole action="review"><ReviewPage /></RequireRole> },
      {
        path: 'admin',
        element: <RequireRole action="admin"><AdminLayout /></RequireRole>,
        children: [
          { index: true, element: <Navigate to="storage" replace /> },
          { path: 'users', lazy: () => import('@/pages/admin/UsersPage').then((m) => ({ Component: m.UsersPage })) },
          { path: 'storage', lazy: () => import('@/pages/admin/StoragePage').then((m) => ({ Component: m.StoragePage })) },
          { path: 'models', lazy: () => import('@/pages/admin/ModelsPage').then((m) => ({ Component: m.ModelsPage })) },
          { path: 'queue', lazy: () => import('@/pages/admin/QueuePage').then((m) => ({ Component: m.QueuePage })) },
          { path: 'templates', lazy: () => import('@/pages/admin/TemplatesPage').then((m) => ({ Component: m.TemplatesPage })) },
          { path: 'parties', lazy: () => import('@/pages/admin/PartiesPage').then((m) => ({ Component: m.PartiesPage })) },
          { path: 'accuracy', lazy: () => import('@/pages/admin/AccuracyPage').then((m) => ({ Component: m.AccuracyPage })) },
          { path: 'audit', lazy: () => import('@/pages/admin/AuditPage').then((m) => ({ Component: m.AuditPage })) },
          { path: 'backups', lazy: () => import('@/pages/admin/BackupsPage').then((m) => ({ Component: m.BackupsPage })) },
          { path: 'downloads', lazy: () => import('@/pages/admin/DownloadsPage').then((m) => ({ Component: m.DownloadsPage })) },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
