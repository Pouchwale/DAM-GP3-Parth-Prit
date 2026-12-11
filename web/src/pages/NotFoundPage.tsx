import { Link } from 'react-router';
import { PageBody } from '@/components/layout/page-band';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/states';

export function NotFoundPage() {
  return (
    <PageBody>
      <EmptyState
        title="Page not found"
        action={
          <Button asChild variant="primary">
            <Link to="/">Go home</Link>
          </Button>
        }
      >
        This address does not match any screen.
      </EmptyState>
    </PageBody>
  );
}
