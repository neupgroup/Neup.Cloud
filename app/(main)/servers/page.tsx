'use client';

/*
::neup.documentation::servers-page
::title Servers Page

::public

Renders the `/servers` page with server quick actions and a server switcher.

::public end

::end
*/

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowRight, Loader2, ServerIcon } from 'lucide-react';
import { Button } from '@neup/components/ui/button';
import { Card, CardContent } from '@neup/components/ui/card';
import { useToast } from '@neup/core/hooks/useToast';
import { getServers, selectServer as saveSelectedServer } from '@/services/server/server-service';
import type { Server } from '@/services/server/types';
import { selectServer } from '@/helpers/selection';
import { useSelectedServerId } from '@/hooks/use-selected-server';

const APP_BASEPATH = process.env.NEXT_PUBLIC_APP_BASEPATH ?? '';

type ConnectivityResponse = { result?: { id: string; online: boolean } };

export default function ServersPage() {
  const router = useRouter();
  const selectedServerId = useSelectedServerId();
  const { toast } = useToast();
  const [servers, setServers] = useState<Server[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [connectivity, setConnectivity] = useState<Record<string, boolean>>({});
  const [checkingConnectivity, setCheckingConnectivity] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let isMounted = true;

    async function loadServers() {
      setIsLoading(true);
      try {
        const data = await getServers();
        if (isMounted) {
          setServers(data);
          setCheckingConnectivity(Object.fromEntries(data.map((server) => [server.id, true])));
        }
        void Promise.all(data.map(async (server) => {
          try {
            const response = await fetch(`${APP_BASEPATH}/bridge/api.v1/servers/${encodeURIComponent(server.id)}/connectivity`, { cache: 'no-store' });
            if (!response.ok) throw new Error('Unable to check server connectivity.');
            const payload = await response.json() as ConnectivityResponse;
            if (isMounted && payload.result) {
              setConnectivity((current) => ({ ...current, [server.id]: payload.result?.online === true }));
            }
          } catch {
            if (isMounted) setConnectivity((current) => ({ ...current, [server.id]: false }));
          } finally {
            if (isMounted) setCheckingConnectivity((current) => ({ ...current, [server.id]: false }));
          }
        }));
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    loadServers();

    return () => {
      isMounted = false;
    };
  }, []);

  const handleSwitch = async (id: string) => {
    setSwitchingId(id);
    try {
      const server = servers.find((item) => item.id === id);
      if (server) await saveSelectedServer(server.id, server.name);
      toast({
        name: 'cloud.server.selected',
        title: 'Server selected',
        description: server ? `You are now managing ${server.name}.` : 'The selected server is now active.',
        state: 'info',
        dismissesOn: 10,
      });
      router.push(selectServer('/server/home', id));
    } finally {
      setSwitchingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-8 py-12">
      <style jsx global>{`@keyframes serverStatusPulse { from { background-color: #8b9099; } to { background-color: #ffffff; } }`}</style>
      <div className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">Server Dashboard</h1>
        <p className="text-sm text-muted-foreground">
          Add, purchase, or switch into a server workspace.
        </p>
      </div>

      <Card>
        <CardContent className="space-y-4 p-6">
          <h2 className="text-xl font-semibold">Quick Actions</h2>
          <div className="flex flex-col gap-4">
            <Button type="outlined" variant="primary" onClick={() => router.push('/servers/add')}>
              Add New Server
            </Button>
            <Button type="outlined" variant="primary" onClick={() => router.push('/servers/purchase')}>
              Purchase Managed Server
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 p-6">
          <h2 className="text-xl font-semibold">Switch Server</h2>
          {isLoading ? (
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          ) : servers.length === 0 ? (
            <div className="text-sm text-muted-foreground">No servers found.</div>
          ) : (
            <div className="flex flex-col gap-2">
              {servers.map((server) => (
                <Button
                  key={server.id}
                  type="ghost" variant="primary"
                  className={`flex items-center justify-between ${selectedServerId === server.id ? 'border border-primary' : 'border border-transparent'}`}
                  disabled={Boolean(switchingId)}
                  onClick={() => handleSwitch(server.id)}
                >
                  <span className="flex items-center gap-2">
                    <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-sm font-semibold text-foreground">
                      {server.name.trim().charAt(0).toUpperCase() || <ServerIcon className="h-4 w-4" />}
                    </span>
                    <span className="flex items-center gap-2">
                      <span
                        aria-label={checkingConnectivity[server.id] ? 'Checking server status' : connectivity[server.id] ? 'Server reachable' : 'Server status unknown or unreachable'}
                        className={`h-2 w-2 rounded-full ${connectivity[server.id] ? 'bg-emerald-500' : 'bg-gray-400'}`}
                        style={checkingConnectivity[server.id] ? { animation: 'serverStatusPulse 900ms ease-in-out infinite alternate' } : undefined}
                      />
                      {server.name}
                    </span>
                  </span>
                  {switchingId === server.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ArrowRight className="h-4 w-4" />
                  )}
                </Button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
