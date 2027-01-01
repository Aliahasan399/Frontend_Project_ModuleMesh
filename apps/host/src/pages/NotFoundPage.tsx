import { Link, useLocation } from 'react-router';
import { Compass } from 'lucide-react';
import { Button, Card, EmptyState } from '../components/ui';
import shared from './pages.module.css';

export default function NotFoundPage() {
  const location = useLocation();
  return (
    <div className={shared.stack}>
      <Card>
        <EmptyState
          icon={<Compass size={18} />}
          title={`No route matches ${location.pathname}`}
          description="The address may belong to a remote route that is not mounted, or the page was renamed. Use the navigation or the command palette to continue."
          action={
            <Link to="/">
              <Button variant="primary">Back to overview</Button>
            </Link>
          }
        />
      </Card>
    </div>
  );
}
