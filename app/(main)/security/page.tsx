import type { Metadata } from 'next';
import Link from 'next/link';

import { Card } from '@neup/components/ui/card';
import { PageTitle } from '@/components/page-header';
import { LinkButton } from '@neup/components/ui/link-button';

export const metadata: Metadata = {
  title: 'Security, Neup.Cloud',
};

export default function SecurityPage() {
  return (
    <div className="space-y-6">
      <PageTitle
        title="Security"
        description="Manage security controls and protection settings"
      />

      <Card className="p-6">
        <h2 className="text-lg font-semibold">DDoS Protection</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Configure traffic filtering and protection policies.
        </p>
        <LinkButton className="mt-4" href="/security/ddos">
          Open DDoS Settings
        </LinkButton>
      </Card>
    </div>
  );
}
