
'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
    Card,
    CardContent,
} from '@neup/components/ui/card';
import { Skeleton } from '@neup/components/ui/skeleton';
import { Button } from '@neup/components/ui/button';
import {
    Loader2,
    Trash2,
    Play,
} from 'lucide-react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogClose,
} from '@neup/components/ui/dialog';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@neup/components/ui/select';
import { Input } from '@neup/components/ui/input';
import { Label } from '@neup/components/ui/label';

import { getServers } from '@/services/server/server-service';
import { getSavedCommands, deleteSavedCommand } from '@/services/server/commands/saved/service';
import { executeSavedCommandDetailAction } from '../actions';
import type { SavedCommand } from '@/services/saved-commands/types';
import { useToast } from '@neup/core/hooks/useToast';
import { PageTitleBack } from '@/components/page-header';
import { useSelectedServerId } from '@/hooks/use-selected-server';
import { resolveSelectedServerValue, withSelectedServerQuery } from '@/helpers/navigation';
import { LinkButton } from '@neup/components/ui/link-button';

export default function CommandDetailPage({ params }: { params: { id: string } }) {
    const { id } = params;
    const router = useRouter();
    const { toast } = useToast();
    const selectedServerFromUrl = useSelectedServerId();

    // State
    const [command, setCommand] = useState<SavedCommand | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isDeleting, setIsDeleting] = useState(false);

    // Run State
    const [servers, setServers] = useState<{ id: string, name: string, type: string }[]>([]);
    const [isRunDialogOpen, setIsRunDialogOpen] = useState(false);
    const [isRunning, setIsRunning] = useState(false);
    const [selectedServer, setSelectedServer] = useState<string>('');
    const [runtimeVariableValues, setRuntimeVariableValues] = useState<Record<string, string>>({});
    const effectiveSelectedServer = useMemo(
        () => resolveSelectedServerValue(selectedServer || selectedServerFromUrl, servers) ?? '',
        [selectedServer, selectedServerFromUrl, servers]
    );

    // Fetch initial data
    useEffect(() => {
        async function fetchData() {
            setIsLoading(true);
            try {
                const [allCommandsData, serversData] = await Promise.all([
                    getSavedCommands(),
                    getServers()
                ]);

                const foundCommand = (allCommandsData as SavedCommand[]).find(c => c.id === id);
                if (foundCommand) {
                    setCommand(foundCommand);
                }
                setServers(serversData as { id: string, name: string, type: string }[]);

                if (selectedServerFromUrl) {
                    setSelectedServer(resolveSelectedServerValue(selectedServerFromUrl, serversData as { id: string, name: string, type: string }[]) ?? '');
                }

            } catch (error) {
                toast({ variant: 'destructive', title: 'Error', description: 'Failed to load command details.' });
            } finally {
                setIsLoading(false);
            }
        }
        fetchData();
    }, [id, toast, selectedServerFromUrl]);

    // Handle Delete
    const handleDelete = async () => {
        if (!confirm('Are you sure you want to delete this command? This action cannot be undone.')) return;

        setIsDeleting(true);
        try {
            await deleteSavedCommand(id);
            toast({ title: 'Command Deleted', description: 'The command has been permanently deleted.' });
            router.push(withSelectedServerQuery('/server/commands', selectedServerFromUrl), { scroll: false });
        } catch (error) {
            toast({ variant: 'destructive', title: 'Error', description: 'Failed to delete command.' });
            setIsDeleting(false);
        }
    };

    // Handle Open Run Dialog
    const openRunDialog = () => {
        if (!command) return;
        setRuntimeVariableValues({});

        if (command.variables && command.variables.length > 0) {
            setIsRunDialogOpen(true);
        } else if (!effectiveSelectedServer) {
            setIsRunDialogOpen(true);
        } else {
            handleRunCommandDirect();
        }
    };

    const handleRunCommandDirect = async () => {
        if (!command) return;
        setIsRunning(true);
        try {
            await executeSavedCommandDetailAction(effectiveSelectedServer, command.id, {});
            toast({ title: 'Execution Started', description: `Running "${command.name}" on the selected server. Check history for output.` });
            if (isRunDialogOpen) setIsRunDialogOpen(false);
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Execution Failed', description: e.message });
        } finally {
            setIsRunning(false);
        }
    }

    // Handle Run from Dialog
    const handleRunFromDialog = async () => {
        if (!command || !effectiveSelectedServer) return;
        setIsRunning(true);
        try {
            await executeSavedCommandDetailAction(effectiveSelectedServer, command.id, runtimeVariableValues);
            toast({ title: 'Execution Started', description: `Running "${command.name}" on the selected server. Check history for output.` });
            setIsRunDialogOpen(false);
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Execution Failed', description: e.message });
        } finally {
            setIsRunning(false);
        }
    }

    if (isLoading) {
        return (
            <div className="space-y-6">
                <Skeleton className="h-10 w-1/3" />
                <Skeleton className="h-40 w-full" />
            </div>
        );
    }

    if (!command) {
        return (
            <div className="flex flex-col items-center justify-center p-12 text-center">
                <h2 className="text-xl font-semibold mb-2">Command Not Found</h2>
                <p className="text-muted-foreground mb-4">The command you are looking for does not exist or has been deleted.</p>
                <LinkButton type="outlined" variant="primary" href={withSelectedServerQuery('/server/commands', selectedServerFromUrl)}>
                    Back to Commands
                </LinkButton>
            </div>
        )
    }

    return (
        <div className="space-y-6">
            {/* 1. Page Title with Back Button */}
            <PageTitleBack
                title={command.name}
                description={command.description || 'No description provided.'}
                backHref={withSelectedServerQuery('/server/commands', selectedServerFromUrl)}
            />

            {/* 2. Command Block (Card) */}
            <Card className="min-w-0 w-full overflow-hidden bg-card/60">
                <CardContent className="p-0">
                    <div className="font-mono text-sm p-4 whitespace-pre-wrap overflow-x-auto bg-muted/30">
                        {command.command}
                    </div>
                </CardContent>
            </Card>

            {/* Variables (Hidden unless needed, but kept for logic if we decide to show) */}
            {command.variables && command.variables.length > 0 && (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {command.variables.map((v, i) => (
                        <div key={i} className="text-sm">
                            <span className="font-mono bg-muted/50 px-1.5 py-0.5 rounded text-foreground font-medium">{v.name}</span>
                            <span className="text-muted-foreground ml-2">- {v.title}</span>
                        </div>
                    ))}
                </div>
            )}


            {/* 3. Run and Delete Buttons */}
            <div className="flex justify-start gap-4 pt-2">
                <Button onClick={openRunDialog} disabled={isRunning} className="min-w-[140px]">
                    {isRunning ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Play className="mr-2 h-4 w-4" />}
                    Run Command
                </Button>
                <Button type="ghost" variant="primary" className="text-destructive hover:text-destructive hover:bg-destructive/10" onClick={handleDelete} disabled={isDeleting}>
                    {isDeleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
                    Delete
                </Button>
            </div>

            {/* Run Dialog */}
            <Dialog open={isRunDialogOpen} onOpenChange={setIsRunDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Run Command: {command.name}</DialogTitle>
                        <DialogDescription>Select a server and provide values for any variables.</DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-6 py-4">
                        {command.variables && command.variables.length > 0 && (
                            <div className="space-y-4">
                                {command.variables.map(variable => (
                                    <div key={variable.name} className="grid gap-2">
                                        <Label htmlFor={`runtime-var-${variable.name}`}>{variable.title}</Label>
                                        {variable.description && <p className="text-xs text-muted-foreground">{variable.description}</p>}
                                        <Input
                                            id={`runtime-var-${variable.name}`}
                                            value={runtimeVariableValues[variable.name] || ''}
                                            onChange={e => setRuntimeVariableValues(prev => ({ ...prev, [variable.name]: e.target.value }))}
                                            placeholder={variable.hint}
                                        />
                                    </div>
                                ))}
                            </div>
                        )}

                        <div className="grid gap-2">
                            <Label htmlFor="server-select">Server</Label>
                            <Select onValueChange={setSelectedServer} value={effectiveSelectedServer}>
                                <SelectTrigger id="server-select">
                                    <SelectValue placeholder="Select a server" />
                                </SelectTrigger>
                                <SelectContent>
                                    {servers.map((server) => (
                                        <SelectItem key={server.id} value={server.id}>
                                            <div className="flex items-center gap-2">
                                                {/* We don't have Server icon import here, just text */}
                                                {server.name} ({server.type})
                                            </div>
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                    <DialogFooter>
                        <DialogClose asChild><Button htmlType="button" type="tinted" variant="primary">Cancel</Button></DialogClose>
                        <Button onClick={handleRunFromDialog} disabled={!effectiveSelectedServer || isRunning}>
                            {isRunning ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Executing...</> : 'Run on Server'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
