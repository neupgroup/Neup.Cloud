"use client";

import { useState, useEffect, useCallback, useMemo, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Card } from '@neup/components/ui/card';
import { Skeleton } from '@neup/components/ui/skeleton';
import { Button } from '@neup/components/ui/button';
import { Server, Loader2, Play, Search, ChevronRight, CheckCircle2, XCircle, Clock, SquareTerminal } from 'lucide-react';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@neup/components/ui/accordion';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@neup/components/ui/select';
import { getServers } from '@/services/server/server-service';
import { getSavedCommands } from '@/services/server/commands/saved/service';
import { executeSavedCommand } from '@/services/server/commands/run/service';
import { getServerLogs } from '@/services/server/commands/logs/service';
import { runCustomCommandOnServer } from '@/services/server/commands/run/custom';
import { Label } from '@neup/components/ui/label';
import { Textarea } from '@neup/components/ui/textarea';
import { useToast } from '@neup/core/hooks/useToast';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogClose,
} from '@neup/components/ui/dialog';
import { Input } from '@neup/components/ui/input';
import { type SavedCommand } from '@/services/saved-commands/types';
import { cn } from '@neup/core/utils';
import { CommandLogList, CommandLogListSkeleton } from './command-log-card';
import { differenceInDays, differenceInHours, format, formatDistanceToNow } from 'date-fns';
import { useSelectedServerId } from '@/hooks/use-selected-server';
import { resolveSelectedServerValue, withSelectedServerQuery } from '@/helpers/navigation';
import { PageTitle } from '@/components/page-header';
import { LinkButton } from '@neup/components/ui/link-button';

/*
::neup.documentation::server-commands-page
::private

The server commands page reads the active server from `selectedServer`, runs
saved or custom commands through server services, and consumes `pretypecommand`
once to prefill the custom command textarea for flows such as File Manager's
Open Terminal Here action.

::private end
::end
*/

type ServerType = {
  id: string;
  name: string;
  type: string;
};

type CommandHistoryItem = {
  id: string;
  command: string;
  commandName?: string;
  source?: string | null;
  output?: string;
  status: 'Success' | 'Error' | 'pending';
  runAt: string;
};

type MergedCommandItem = {
  id: string;
  name: string;
  description?: string;
  commandText?: string;
};

const PAGE_SIZE = 10;

type CommandsPageMode = 'dashboard' | 'saved' | 'history';

const LogStatusBadge = ({ status }: { status: CommandHistoryItem['status'] }) => {
  if (status === 'Success') {
    return (
      <div className="flex items-center gap-1.5 text-white bg-green-600 px-2 py-0.5 rounded-full text-[10px] font-semibold w-fit border border-green-700 shadow-sm">
        <CheckCircle2 className="w-3 h-3" />
        Success
      </div>
    );
  }

  if (status === 'Error') {
    return (
      <div className="flex items-center gap-1.5 text-white bg-red-600 px-2 py-0.5 rounded-full text-[10px] font-semibold w-fit border border-red-700 shadow-sm">
        <XCircle className="w-3 h-3" />
        Failed
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1.5 text-white bg-blue-600 px-2 py-0.5 rounded-full text-[10px] font-semibold w-fit border border-blue-700 shadow-sm">
      <Clock className="w-3 h-3" />
      Running
    </div>
  );
};

function LoadingSkeleton({ rows = 9 }: { rows?: number }) {
  return (
    <Card className="min-w-0 w-full rounded-lg border bg-card text-card-foreground shadow-sm">
      {[...Array(rows)].map((_, i) => (
        <div
          key={i}
          className={cn('p-4 min-w-0 w-full', i !== 8 && 'border-b border-border')}
        >
          <div className="space-y-3">
            <Skeleton className="h-6 w-1/3" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        </div>
      ))}
    </Card>
  );
}

export function CommandsContent({ mode = 'dashboard' }: { mode?: CommandsPageMode }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const selectedServerFromUrl = useSelectedServerId();

  const [servers, setServers] = useState<ServerType[]>([]);
  const [savedCommands, setSavedCommands] = useState<SavedCommand[]>([]);
  const [historyLogs, setHistoryLogs] = useState<CommandHistoryItem[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [isHistoryLoading, setIsHistoryLoading] = useState(mode !== 'saved');
  const [isRunDialogOpen, setIsRunDialogOpen] = useState(false);
  const [isRunning, setIsRunning] = useState(false);

  const [selectedServer, setSelectedServer] = useState<string>('');
  const [commandToRun, setCommandToRun] = useState<SavedCommand | null>(null);
  const [searchQuery, setSearchQuery] = useState(searchParams.get('query') || '');
  const [runtimeVariableValues, setRuntimeVariableValues] = useState<Record<string, string>>({});
  const [customCommand, setCustomCommand] = useState<string>('');
  const [isRunningCustom, setIsRunningCustom] = useState(false);
  const consumedPretypeCommand = useRef<string | null>(null);
  const effectiveSelectedServer = useMemo(
    () => resolveSelectedServerValue(selectedServer || selectedServerFromUrl, servers) ?? '',
    [selectedServer, selectedServerFromUrl, servers]
  );

  useEffect(() => {
    if (selectedServerFromUrl && servers.length > 0) {
      setSelectedServer(resolveSelectedServerValue(selectedServerFromUrl, servers) ?? '');
    }
  }, [selectedServerFromUrl, servers]);

  useEffect(() => {
    const pretypeCommand = searchParams.get('pretypecommand');
    if (pretypeCommand === null || consumedPretypeCommand.current === pretypeCommand) {
      return;
    }

    consumedPretypeCommand.current = pretypeCommand;
    setCustomCommand(pretypeCommand);

    const params = new URLSearchParams(searchParams.toString());
    params.delete('pretypecommand');
    const queryString = params.toString();
    router.replace(queryString ? `?${queryString}` : window.location.pathname, { scroll: false });
  }, [router, searchParams]);

  useEffect(() => {
    const query = searchParams.get('query');
    if (query !== null && query !== searchQuery) {
      setSearchQuery(query);
    }
  }, [searchParams]); // eslint-disable-line react-hooks/exhaustive-deps

  const parsePage = (value: string | null) => {
    const parsed = Number.parseInt(value || '1', 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
  };

  const activePage = parsePage(
    searchParams.get('page') ??
      (mode === 'saved' ? searchParams.get('commandPage') : mode === 'history' ? searchParams.get('historyPage') : null)
  );

  const updateUrlParams = (
    updates: { query?: string; page?: number },
    mode: 'push' | 'replace' = 'replace'
  ) => {
    const params = new URLSearchParams(searchParams.toString());

    if (updates.query !== undefined) {
      if (updates.query) {
        params.set('query', updates.query);
      } else {
        params.delete('query');
      }
    }

    if (updates.page !== undefined) {
      if (updates.page > 1) {
        params.set('page', updates.page.toString());
      } else {
        params.delete('page');
      }
    }

    const queryString = params.toString();
    const nextUrl = queryString ? `?${queryString}` : '?';
    if (mode === 'push') {
      router.push(nextUrl, { scroll: false });
    } else {
      router.replace(nextUrl, { scroll: false });
    }
  };

  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    updateUrlParams({ query: val, page: 1 }, 'replace');
  };

  const handleSelectedServerChange = (nextServerId: string) => {
    setSelectedServer(nextServerId);

    const params = new URLSearchParams(searchParams.toString());
    params.set('selectedServer', nextServerId);

    const queryString = params.toString();
    router.replace(queryString ? `?${queryString}` : '?', { scroll: false });
  };

  const fetchAllData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [serverData, commandsData] = await Promise.all([
        getServers(),
        getSavedCommands(),
      ]);

      setServers(serverData as ServerType[]);
      setSavedCommands(commandsData as SavedCommand[]);
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'Failed to fetch commands data.' });
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchAllData();
  }, [fetchAllData]);

  const fetchHistoryLogs = useCallback(
    async ({ showLoader = false, showError = false }: { showLoader?: boolean; showError?: boolean } = {}) => {
      if (mode === 'saved') {
        setHistoryLogs([]);
        setIsHistoryLoading(false);
        return;
      }

      if (!effectiveSelectedServer) {
        setHistoryLogs([]);
        setIsHistoryLoading(false);
        return;
      }

      if (showLoader) {
        setIsHistoryLoading(true);
      }

      try {
        const logs = await getServerLogs(effectiveSelectedServer);
        setHistoryLogs(logs as CommandHistoryItem[]);
      } catch {
        if (showError) {
          toast({
            variant: 'destructive',
            title: 'Error',
            description: 'Failed to load command history preview.',
          });
        }
      } finally {
        if (showLoader) {
          setIsHistoryLoading(false);
        }
      }
    },
    [effectiveSelectedServer, mode, toast]
  );

  useEffect(() => {
    if (mode === 'saved') {
      setHistoryLogs([]);
      setIsHistoryLoading(false);
      return;
    }

    void fetchHistoryLogs({ showLoader: true, showError: true });

    if (!effectiveSelectedServer) {
      return;
    }

    const interval = setInterval(() => {
      void fetchHistoryLogs();
    }, 5000);

    return () => clearInterval(interval);
  }, [mode, effectiveSelectedServer, fetchHistoryLogs]);

  const openRunDialog = (e: React.MouseEvent, command: SavedCommand) => {
    e.stopPropagation();
    setCommandToRun(command);
    setRuntimeVariableValues({});

    if (command.variables && command.variables.length > 0) {
      setIsRunDialogOpen(true);
      return;
    }

    if (!effectiveSelectedServer) {
      setIsRunDialogOpen(true);
      return;
    }

    void handleRunCommandDirect(command, effectiveSelectedServer, {});
  };

  const handleRunCommandDirect = async (
    command: SavedCommand,
    serverId: string,
    variables: Record<string, string>
  ) => {
    setIsRunning(true);
    try {
      await executeSavedCommand(serverId, command.id, variables);
      toast({
        title: 'Execution Started',
        description: `Running "${command.name}" on the selected server. Check history for output.`,
      });
      void fetchHistoryLogs();
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Execution Failed', description: e.message });
    } finally {
      setIsRunning(false);
    }
  };

  const handleRunCommand = async () => {
    if (!commandToRun || !effectiveSelectedServer) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'You must select a command and a server.',
      });
      return;
    }

    setIsRunning(true);
    try {
      await executeSavedCommand(effectiveSelectedServer, commandToRun.id, runtimeVariableValues);
      toast({
        title: 'Execution Started',
        description: `Running "${commandToRun.name}" on the selected server. Check history for output.`,
      });
      setIsRunDialogOpen(false);
      void fetchHistoryLogs();
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Execution Failed', description: e.message });
    } finally {
      setIsRunning(false);
    }
  };

  const handleRunCustomCommand = async () => {
    if (!customCommand.trim()) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please enter a command.' });
      return;
    }

    if (!effectiveSelectedServer) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please select a server first.' });
      return;
    }

    setIsRunningCustom(true);
    try {
      await runCustomCommandOnServer(effectiveSelectedServer, customCommand);
      toast({ title: 'Command Executed', description: 'Custom command has been executed. Check history for output.' });
      setCustomCommand('');
      void fetchHistoryLogs();
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Execution Failed', description: e.message });
    } finally {
      setIsRunningCustom(false);
    }
  };

  const handleOpenContinuityTerminal = () => {
    if (!effectiveSelectedServer) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Please select a server first.',
      });
      return;
    }

    const continuityHref = withSelectedServerQuery(
      customCommand.trim()
        ? `/server/commands/continuity?pretypecommand=${encodeURIComponent(customCommand)}`
        : '/server/commands/continuity',
      effectiveSelectedServer
    );

    router.push(continuityHref);
  };

  const mergedCommands: MergedCommandItem[] = savedCommands.map((cmd) => ({
      id: cmd.id,
      name: cmd.name,
      description: cmd.description,
      commandText: cmd.command,
    }));

  const filteredCommands = mergedCommands.filter((item) => {
    const q = searchQuery.toLowerCase();
    return (
      item.name.toLowerCase().includes(q) ||
      (item.description || '').toLowerCase().includes(q) ||
      (item.commandText || '').toLowerCase().includes(q)
    );
  });

  const filteredHistory = historyLogs.filter((log) => {
    const q = searchQuery.toLowerCase();
    return (
      (log.commandName || '').toLowerCase().includes(q) ||
      log.command.toLowerCase().includes(q) ||
      (log.output || '').toLowerCase().includes(q)
    );
  });

  const commandTotalPages = Math.max(1, Math.ceil(filteredCommands.length / PAGE_SIZE));
  const historyTotalPages = Math.max(1, Math.ceil(filteredHistory.length / PAGE_SIZE));

  const currentCommandPage = Math.min(activePage, commandTotalPages);
  const currentHistoryPage = Math.min(activePage, historyTotalPages);

  const visibleCommands =
    mode === 'dashboard'
      ? filteredCommands.slice(0, 5)
      : filteredCommands.slice((currentCommandPage - 1) * PAGE_SIZE, currentCommandPage * PAGE_SIZE);

  const visibleHistory =
    mode === 'dashboard'
      ? filteredHistory.slice(0, 3)
      : filteredHistory.slice((currentHistoryPage - 1) * PAGE_SIZE, currentHistoryPage * PAGE_SIZE);

  const getCommandDisplayName = (script: string, commandName?: string) => {
    if (commandName) return commandName;

    const match = savedCommands.find((c) => c.command.trim() === script.trim());
    if (match) return match.name;

    const lines = script.trim().split('\n');
    if (lines.length > 1) return 'Custom Command';
    if ((lines[0] || '').length > 60) return 'Custom Command';

    return lines[0] || 'Custom Command';
  };

  const formatHistoryDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffHours = differenceInHours(now, date);
    const diffDays = differenceInDays(now, date);

    if (diffHours < 24) {
      return `${formatDistanceToNow(date, { addSuffix: true })} by User`;
    }

    if (diffDays < 7) {
      return `${diffDays} days ago by User`;
    }

    if (date.getFullYear() === now.getFullYear()) {
      return `on ${format(date, 'MMMM d')} by User`;
    }

    return `on ${format(date, 'yyyy MMMM')} by User`;
  };

  const selectedServerName = servers.find((s) => s.id === effectiveSelectedServer)?.name || 'Server';
  const showDashboard = mode === 'dashboard';
  const showSavedCommands = mode === 'dashboard' || mode === 'saved';
  const showHistory = mode === 'dashboard' || mode === 'history';
  const isHistoryPage = mode === 'history';
  const savedCommandsHref = `/server/commands/saved${searchQuery ? `?query=${encodeURIComponent(searchQuery)}` : ''}`;
  const historyHref = `/server/commands/history${searchQuery ? `?query=${encodeURIComponent(searchQuery)}` : ''}`;

  return (
    <div className="grid gap-6">
      {isHistoryPage ? (
        <PageTitle
          title="Command History"
          description="Your recent command executions."
          className="-mb-2"
        />
      ) : (
        <div
          className="cursor-pointer hover:opacity-80 transition-opacity"
          onClick={() => router.push('/servers')}
        >
          <h1 className="text-3xl font-bold font-headline tracking-tight">Commands</h1>
          <p className="text-muted-foreground">Create, run, and track commands for '<span className="font-semibold text-foreground">{selectedServerName}</span>'</p>
        </div>
      )}

      {showDashboard && effectiveSelectedServer && (
        <Card className="min-w-0 w-full rounded-lg border bg-card text-card-foreground shadow-sm">
          <div className="p-4 space-y-4">
            <Textarea
              placeholder="Enter your custom command."
              value={customCommand}
              onChange={(e) => setCustomCommand(e.target.value)}
              onKeyDown={(e) => {
                if (e.ctrlKey && e.key === 'Enter') {
                  void handleRunCustomCommand();
                }
              }}
              className="font-mono text-sm min-h-[100px]"
            />
            <div className="flex flex-wrap justify-start gap-3">
              <Button onClick={handleRunCustomCommand} disabled={isRunningCustom}>
                {isRunningCustom ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Executing...
                  </>
                ) : (
                  <>
                    <Play className="mr-2 h-4 w-4" />
                    Run Custom Command
                  </>
                )}
              </Button>
              <Button type="outlined" variant="primary" onClick={handleOpenContinuityTerminal}>
                <SquareTerminal className="mr-2 h-4 w-4" />
                Run in Continuous Mode
              </Button>
            </div>
          </div>
        </Card>
      )}

      {isLoading ? (
        <div className="grid gap-6">
          {showSavedCommands && (
            <>
              <div className="mt-6 -mb-2">
                <h2 className="text-2xl font-bold font-headline tracking-tight">
                  {showDashboard ? 'Run saved commands.' : 'Saved Commands'}
                </h2>
                <p className="text-muted-foreground">
                  {showDashboard ? 'Run saved commands and commands set.' : 'Browse and run saved commands.'}
                </p>
              </div>
              <LoadingSkeleton rows={3} />
            </>
          )}

          {showHistory && showDashboard && (
            <div className="mt-6 -mb-2">
              <h2 className="text-2xl font-bold font-headline tracking-tight">Command History</h2>
              <p className="text-muted-foreground">Your recent command executions.</p>
            </div>
          )}

          {showHistory && (
            <CommandLogListSkeleton rows={showDashboard ? 3 : 5} />
          )}
        </div>
      ) : (
        <div className="grid gap-6">
          {showSavedCommands && (
            <>
              <div className="mt-6 -mb-2">
                <h2 className="text-2xl font-bold font-headline tracking-tight">
                  {showDashboard ? 'Run saved commands.' : 'Saved Commands'}
                </h2>
                <p className="text-muted-foreground">
                  {showDashboard ? 'Run saved commands and commands set.' : 'Browse and run saved commands.'}
                </p>
              </div>

              {savedCommands.length >= 5 && (
                <div className="relative">
                  <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search commands..."
                    value={searchQuery}
                    onChange={(e) => {
                      handleSearchChange(e.target.value);
                    }}
                    className="pl-9"
                    autoFocus={!!searchQuery}
                  />
                </div>
              )}

              <Card className="min-w-0 w-full rounded-lg border bg-card text-card-foreground shadow-sm">
                <div
                  className={cn(
                    'p-4 min-w-0 w-full transition-colors hover:bg-muted/50 group flex items-start gap-4 cursor-pointer border-b border-border'
                  )}
                  onClick={() => router.push(withSelectedServerQuery('/server/commands/create?mode=command', effectiveSelectedServer))}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between mb-0 h-8">
                      <h3 className="font-semibold leading-none tracking-tight truncate pr-4 text-foreground group-hover:underline decoration-muted-foreground/30 underline-offset-4">
                        Save a command.
                      </h3>
                      <div className="h-8 w-8 flex items-center justify-center text-muted-foreground group-hover:text-foreground transition-colors">
                        <ChevronRight className="h-4 w-4" />
                      </div>
                    </div>
                    <p className="text-sm text-muted-foreground line-clamp-2">
                      Save your reusable command/s.
                    </p>
                  </div>
                </div>

                {visibleCommands.length === 0 ? (
                  <div className="text-center p-8 text-muted-foreground">
                    <p>No commands found matching &quot;{searchQuery}&quot;</p>
                  </div>
                ) : (
                  visibleCommands.map((item, index) => {
                    const sourceCommand = savedCommands.find((cmd) => cmd.id === item.id);
                    const isLastVisible = index === visibleCommands.length - 1;
                    const showRowBorder = mode === 'dashboard' ? !isLastVisible : !isLastVisible || currentCommandPage < commandTotalPages;

                    return (
                      <div
                        key={item.id}
                        className={cn(
                          'p-4 min-w-0 w-full transition-colors hover:bg-muted/50 group flex items-start gap-4 cursor-pointer',
                          showRowBorder && 'border-b border-border'
                        )}
                        onClick={() => router.push(withSelectedServerQuery(`/server/commands/${item.id}`, effectiveSelectedServer))}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between mb-1">
                            <h3 className="font-semibold leading-none tracking-tight truncate pr-4 text-foreground group-hover:underline decoration-muted-foreground/30 underline-offset-4">
                              {item.name}
                            </h3>
                            <Button
                              size="icon"
                              type="ghost" variant="primary"
                              className="h-8 w-8 text-muted-foreground hover:text-foreground hover:bg-background/80"
                              onClick={(e) => openRunDialog(e, sourceCommand || savedCommands[0])}
                              disabled={isRunning}
                              title="Run Command"
                            >
                              {isRunning ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Play className="h-4 w-4" />
                              )}
                            </Button>
                          </div>

                          <p className="text-sm text-muted-foreground line-clamp-2">
                            {item.description || <span className="italic">No description provided</span>}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}

                {!showDashboard && (
                  <div className="flex justify-start gap-2 p-4 pt-2">
                    {currentCommandPage > 1 && (
                      <Button type="outlined" variant="primary" onClick={() => updateUrlParams({ page: currentCommandPage - 1 }, 'push')}>
                        Previous
                      </Button>
                    )}
                    {commandTotalPages > currentCommandPage && (
                      <Button type="outlined" variant="primary" onClick={() => updateUrlParams({ page: currentCommandPage + 1 }, 'push')}>
                        Next
                      </Button>
                    )}
                  </div>
                )}
              </Card>

              {showDashboard && savedCommands.length >= 5 && (
                <div className="flex justify-start">
                    <LinkButton type="outlined" variant="primary" href={withSelectedServerQuery(savedCommandsHref, effectiveSelectedServer)}>
                      View more
                    </LinkButton>
                  </div>
                )}
            </>
          )}

          {showHistory && (
            <>
              {!isHistoryPage && (
                <div className="mt-6 -mb-2">
                  <h2 className="text-2xl font-bold font-headline tracking-tight">Command History</h2>
                  <p className="text-muted-foreground">Your recent command executions.</p>
                </div>
              )}

              {isHistoryPage && (
                <div className="relative">
                  <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search commands..."
                    value={searchQuery}
                    onChange={(e) => {
                      handleSearchChange(e.target.value);
                    }}
                    className="pl-9"
                    autoFocus={!!searchQuery}
                  />
                </div>
              )}

              {isHistoryLoading ? (
                <CommandLogListSkeleton rows={showDashboard ? 3 : 5} />
              ) : searchQuery && filteredHistory.length === 0 ? (
                <div className="text-center p-8 text-muted-foreground">
                  <p>No history found matching &quot;{searchQuery}&quot;</p>
                </div>
              ) : filteredHistory.length === 0 ? (
                <div className="p-12 text-center text-muted-foreground rounded-lg border bg-card">
                  <p className="mb-2 text-base font-medium text-foreground">No History Yet</p>
                  <p className="text-sm">Commands run on this server will appear here.</p>
                </div>
              ) : (
                <CommandLogList logs={visibleHistory} />
              )}

              {showDashboard ? (
                <div className="flex justify-start p-0">
                  <LinkButton type="outlined" variant="primary" href={withSelectedServerQuery(historyHref, effectiveSelectedServer)}>
                    View more
                  </LinkButton>
                </div>
              ) : (
                <div className="flex justify-start gap-2">
                  {currentHistoryPage > 1 && (
                    <Button type="outlined" variant="primary" onClick={() => updateUrlParams({ page: currentHistoryPage - 1 }, 'push')}>
                      Previous
                    </Button>
                  )}
                  {historyTotalPages > currentHistoryPage && (
                    <Button type="outlined" variant="primary" onClick={() => updateUrlParams({ page: currentHistoryPage + 1 }, 'push')}>
                      Next
                    </Button>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      <Dialog open={isRunDialogOpen} onOpenChange={setIsRunDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Run Command: {commandToRun?.name}</DialogTitle>
            <DialogDescription>
              Select a server and provide values for any variables to execute this command.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-6 py-4">
            <div className="text-sm font-mono bg-muted p-3 rounded-md border whitespace-pre-wrap">
              {commandToRun?.command}
            </div>

            {commandToRun?.variables && commandToRun.variables.length > 0 && (
              <div className="space-y-4">
                {commandToRun.variables.map((variable) => (
                  <div key={variable.name} className="grid gap-2">
                    <Label htmlFor={`runtime-var-${variable.name}`}>{variable.title}</Label>
                    {variable.description && (
                      <p className="text-xs text-muted-foreground">{variable.description}</p>
                    )}
                    <Input
                      id={`runtime-var-${variable.name}`}
                      value={runtimeVariableValues[variable.name] || ''}
                      onChange={(e) =>
                        setRuntimeVariableValues((prev) => ({
                          ...prev,
                          [variable.name]: e.target.value,
                        }))
                      }
                      placeholder={variable.hint}
                    />
                  </div>
                ))}
              </div>
            )}

            <div className="grid gap-2">
              <Label htmlFor="server-select">Server</Label>
              <Select onValueChange={handleSelectedServerChange} value={effectiveSelectedServer}>
                <SelectTrigger id="server-select">
                  <SelectValue placeholder="Select a server" />
                </SelectTrigger>
                <SelectContent>
                  {servers.map((server) => (
                    <SelectItem key={server.id} value={server.id}>
                      <div className="flex items-center gap-2">
                        <Server className="h-4 w-4" />
                        {server.name} ({server.type})
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button htmlType="button" type="tinted" variant="primary">
                Cancel
              </Button>
            </DialogClose>
            <Button onClick={handleRunCommand} disabled={!effectiveSelectedServer || isRunning}>
              {isRunning ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Executing...
                </>
              ) : (
                'Run on Server'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function CommandsPage() {
  return (
    <Suspense fallback={<LoadingSkeleton />}>
      <CommandsContent />
    </Suspense>
  );
}
