import { Link } from 'react-router-dom';
import { ArrowLeft } from '@phosphor-icons/react';
import { Button } from '../components/ui/Button';

interface LegalPageProps {
  type: 'privacy' | 'terms';
}

export function LegalPage({ type }: LegalPageProps) {
  const isPrivacy = type === 'privacy';

  return (
    <div className="min-h-screen bg-[#000000] px-4 py-12 text-white md:px-8">
      <main className="mx-auto max-w-[680px] space-y-6">
        <Link to="/">
          <Button variant="secondary" size="sm">
            <ArrowLeft size={16} />
            <span>Back to home</span>
          </Button>
        </Link>

        <div className="rounded-2xl border border-[#272727] bg-[#181818] p-6 space-y-4">
          <h1 className="heading-5 text-white">
            {isPrivacy ? 'Privacy policy' : 'Terms of use'}
          </h1>
          <p className="body-6 text-[#9B9B9B]">
            {isPrivacy
              ? 'DevGuard AI stores project configurations, monitored endpoint URLs, probe check results, incidents, investigations, and remediation audit logs inside your configured PostgreSQL database. API keys remain on the backend server and are never exposed in frontend code.'
              : 'DevGuard AI executes only allowlisted safe service actions after explicit operator approval. Operators are responsible for configuring valid endpoint targets, securing API keys, and reviewing proposed remediation steps prior to approval.'}
          </p>
        </div>
      </main>
    </div>
  );
}
