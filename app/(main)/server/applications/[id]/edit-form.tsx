'use client';

import { Badge } from '@neup/components/ui/badge';
import { Button } from '@neup/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@neup/components/ui/card';
import { Checkbox } from '@neup/components/ui/checkbox';
import { Input } from '@neup/components/ui/input';
import { Label } from '@neup/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@neup/components/ui/select";
import { Separator } from '@neup/components/ui/separator';
import { Switch } from '@neup/components/ui/switch';
import { Textarea } from '@neup/components/ui/textarea';
import { useToast } from '@neup/core/hooks/useToast';
import { Plus, Trash, X, Upload, AppWindow, Github } from 'lucide-react';
import { useRouter } from 'next/navigation';
import React, { useRef, useState } from 'react';
import { updateApplication } from '@/services/server/applications/service';
import { normalizeApplicationNameInput } from '@/services/server/applications/name';
import { useSelectedServerId } from '@/hooks/use-selected-server';
import { withSelectedServerQuery } from '@/helpers/navigation';

type ApplicationLocationType = 'folder' | 'executable';

function trimTrailingSlashes(value: string) {
    if (value === '/') return value;
    return value.replace(/\/+$/, '');
}

function buildExecutablePath(directory: string, entryFile: string) {
    const normalizedDirectory = trimTrailingSlashes(directory.trim());
    const normalizedEntryFile = entryFile.trim().replace(/^\.\//, '');

    if (!normalizedDirectory) return normalizedEntryFile;
    if (!normalizedEntryFile) return normalizedDirectory;
    if (normalizedDirectory === '/') return `/${normalizedEntryFile}`;
    return `${normalizedDirectory}/${normalizedEntryFile}`;
}

function splitExecutablePath(value: string) {
    const normalizedPath = trimTrailingSlashes(value.trim());
    if (!normalizedPath || normalizedPath === '/') return null;

    const lastSlashIndex = normalizedPath.lastIndexOf('/');
    if (lastSlashIndex === -1) {
        return { location: '.', entryFile: normalizedPath };
    }

    const location = normalizedPath.slice(0, lastSlashIndex) || '/';
    const entryFile = normalizedPath.slice(lastSlashIndex + 1);
    if (!entryFile) return null;

    return { location, entryFile };
}

function getDefaultCommands(
    frameworkId: string,
    locationType: ApplicationLocationType,
    locationInput: string,
) {
    if (frameworkId === 'go' && locationType === 'executable') {
        const executablePath = trimTrailingSlashes(locationInput.trim());
        return executablePath
            ? [{ name: 'start', description: 'Start the executable', value: executablePath }]
            : [];
    }

    const framework = FRAMEWORKS.find((item) => item.id === frameworkId);
    return framework ? [...framework.defaultCommands] : [];
}

function areCommandsEqual(left: CommandItem[], right: CommandItem[]) {
    return left.length === right.length && left.every((command, index) => {
        const other = right[index];
        return other
            && command.name === other.name
            && command.description === other.description
            && command.value === other.value;
    });
}

const FRAMEWORKS = [
    {
        id: 'next', name: 'Next.js', defaultCommands: [
            { name: 'start', description: 'Start the application', value: 'npm start' },
            { name: 'build', description: 'Build the application', value: 'npm run build' }
        ]
    },
    {
        id: 'node', name: 'Node.js', defaultCommands: [
            { name: 'start', description: 'Start the application', value: 'node index.js' }
        ]
    },
    {
        id: 'python', name: 'Python', defaultCommands: [
            { name: 'start', description: 'Start the application', value: 'python main.py' }
        ]
    },
    {
        id: 'php', name: 'Core PHP', defaultCommands: [
            { name: 'build', description: 'Install PHP dependencies', value: 'composer install --no-interaction --prefer-dist --no-progress' },
            { name: 'start', description: 'Start the application', value: 'php -S 0.0.0.0:8000 -t public public/index.php' }
        ]
    },
    {
        id: 'laravel', name: 'Laravel', defaultCommands: [
            { name: 'build', description: 'Install Laravel dependencies', value: 'composer install --no-interaction --prefer-dist --no-progress' },
            { name: 'start', description: 'Start the application', value: 'php artisan serve --host=0.0.0.0 --port=8000' }
        ]
    },
    {
        id: 'go', name: 'Go', defaultCommands: [
            { name: 'build', description: 'Build the application', value: 'go build -o main .' },
            { name: 'start', description: 'Start the application', value: './main' }
        ]
    },
    { id: 'custom', name: 'Custom', defaultCommands: [] },
];

interface CommandItem {
    name: string;
    description: string;
    value: string;
}

interface EditApplicationFormProps {
    application: any;
    onCancel?: () => void;
    onSaved?: () => void;
}

export default function EditApplicationForm({ application, onCancel, onSaved }: EditApplicationFormProps) {
    const router = useRouter();
    const { toast } = useToast();
    const selectedServerId = useSelectedServerId();
    const [isLoading, setIsLoading] = useState(false);

    // Application Basics
    const storedLocationType = application.information?.locationType === 'executable' ? 'executable' : 'folder';
    const initialLocation = storedLocationType === 'executable' && application.information?.entryFile
        ? buildExecutablePath(application.location || '', application.information.entryFile)
        : application.location || '';
    const [appName, setAppName] = useState(application.name || '');
    const [appIcon, setAppIcon] = useState(application.appIcon || '');
    const [appLocation, setAppLocation] = useState(initialLocation);
    const [locationType, setLocationType] = useState<ApplicationLocationType>(storedLocationType);
    const [errorfile, setErrorfile] = useState(application.information?.errorfile || '');
    const appIconInputRef = useRef<HTMLInputElement | null>(null);

    // Repository Info
    const repoInfo = application.information?.repoInfo || {};
    const [repoLocation, setRepoLocation] = useState(application.repository || '');
    const [isPrivate, setIsPrivate] = useState(repoInfo.isPrivate || false);

    // Language/Framework
    const [selectedFramework, setSelectedFramework] = useState(application.language || '');

    // Network Info
    const existingPorts = application.networkAccess?.map((p: string) => parseInt(p)).filter((p: number) => !isNaN(p) && p > 0) || [];

    const [requiresNetwork, setRequiresNetwork] = useState(existingPorts.length > 0 || application.information?.networkInfo?.required === true);
    const [preferredPorts, setPreferredPorts] = useState<number[]>(existingPorts);
    const [portInput, setPortInput] = useState('');

    // Commands
    // Reconstruct commands from information.commandsList if available, else standard commands
    const initialCommands = application.information?.commandsList?.map((cmd: any) => ({
        name: cmd.name.replace('lifecycle.', ''), // Strip prefix for display if it exists, though logic below re-adds it based on framework
        description: cmd.description || '',
        value: isBase64(cmd.value) ? atob(cmd.value) : cmd.value // Handle potential base64
    })) || [];

    // Helper to check base64
    function isBase64(str: string) {
        try {
            return btoa(atob(str)) === str;
        } catch (err) {
            return false;
        }
    }

    // If no commandsList but commands exist (legacy or created differently), try to map them
    if (initialCommands.length === 0 && application.commands) {
        Object.entries(application.commands).forEach(([key, value]) => {
            initialCommands.push({
                name: key.replace('lifecycle.', ''),
                description: '',
                value: value as string
            });
        });
    }

    const initialDefaultCommands = getDefaultCommands(application.language || '', storedLocationType, initialLocation);
    const shouldAutoManageCommands = initialCommands.length === 0 || areCommandsEqual(initialCommands, initialDefaultCommands);
    const [commands, setCommands] = useState<CommandItem[]>(initialCommands);
    const [commandsTouched, setCommandsTouched] = useState(!shouldAutoManageCommands);

    // Custom Command Input State
    const [newCmdName, setNewCmdName] = useState('');
    const [newCmdDesc, setNewCmdDesc] = useState('');
    const [newCmdValue, setNewCmdValue] = useState('');

    const handleFrameworkChange = (val: string) => {
        // When changing framework, we might want to keep existing commands or reset.
        // For edit, let's warn or just append? 
        // Standard behavior: replace default commands if switching constructs, but user might lose work.
        // Let's just set the framework.
        setSelectedFramework(val);

        // Optional: Propose default commands if list is empty?
        if (!commandsTouched) {
            setCommands(getDefaultCommands(val, locationType, appLocation));
        }
    };

    const handleLocationTypeChange = (value: ApplicationLocationType) => {
        setLocationType(value);
        if (!commandsTouched) {
            setCommands(getDefaultCommands(selectedFramework, value, appLocation));
        }
    };

    const handlePortKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === ',' || e.key === 'Enter') {
            e.preventDefault();
            const port = parseInt(portInput.trim());
            if (!isNaN(port) && port > 0 && port < 65536) {
                if (!preferredPorts.includes(port)) {
                    setPreferredPorts([...preferredPorts, port]);
                }
            }
            setPortInput('');
        }
    };

    const removePort = (portToRemove: number) => {
        setPreferredPorts(preferredPorts.filter(p => p !== portToRemove));
    };

    const addCustomCommand = () => {
        if (!newCmdName.trim() || !newCmdValue.trim()) {
            toast({ convey: 'dangerous', title: "Validation Error", description: "Name and Command content are required.", variant: "destructive" });
            return;
        }
        setCommands([...commands, { name: newCmdName, description: newCmdDesc, value: newCmdValue }]);
        setCommandsTouched(true);
        setNewCmdName('');
        setNewCmdDesc('');
        setNewCmdValue('');
    };

    const removeCommand = (index: number) => {
        setCommandsTouched(true);
        setCommands(commands.filter((_, i) => i !== index));
    };

    const handleAppIconUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = () => {
            const result = typeof reader.result === 'string' ? reader.result : '';
            setAppIcon(result);
        };
        reader.readAsDataURL(file);
    };

    const onSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);

        if (!appName || !appLocation || !selectedFramework) {
            toast({ convey: 'dangerous', variant: "destructive", title: "Missing fields", description: "Name, Location and Framework are required." });
            setIsLoading(false);
            return;
        }

        const normalizedLocationInput = appLocation.trim();
        const locationDetails = locationType === 'executable'
            ? splitExecutablePath(normalizedLocationInput)
            : { location: normalizedLocationInput, entryFile: undefined };

        if (!locationDetails) {
            toast({
                convey: 'dangerous',
                variant: "destructive",
                title: "Invalid executable path",
                description: "Provide the full path to the executable file.",
            });
            setIsLoading(false);
            return;
        }

        const updatedRepoInfo = {
            location: repoLocation,
            isPrivate,
            provider: isPrivate ? 'github' as const : undefined,
            authMode: isPrivate ? 'linked_account' as const : undefined,
        };

        const networkInfo = {
            required: requiresNetwork,
            preferredPort: requiresNetwork ? preferredPorts : [],
        };

        const formattedCommands = commands.map(cmd => {
            let name = cmd.name;
            if (selectedFramework === 'custom') {
                if (['start', 'stop', 'restart', 'build'].includes(cmd.name.toLowerCase())) {
                    name = `lifecycle.${cmd.name.toLowerCase()}`;
                }
            }
            return {
                name: name,
                description: cmd.description,
                value: btoa(cmd.value),
            };
        });

        const simpleCommands: Record<string, string> = {};
        commands.forEach(cmd => {
            let key = cmd.name;
            if (selectedFramework === 'custom') {
                if (['start', 'stop', 'restart', 'build'].includes(cmd.name.toLowerCase())) {
                    key = `lifecycle.${cmd.name.toLowerCase()}`;
                }
            }
            simpleCommands[key] = cmd.value;
        });

        const updatedData = {
            name: appName.trim(),
            appIcon: appIcon || undefined,
            location: locationDetails.location,
            language: selectedFramework,
            repository: repoLocation,
            networkAccess: requiresNetwork ? preferredPorts.map(p => p.toString()) : undefined,
            commands: simpleCommands,
            information: {
                ...application.information,
                locationType,
                repoInfo: updatedRepoInfo,
                networkInfo,
                commandsList: formattedCommands,
                entryFile: locationDetails.entryFile,
                errorfile: errorfile.trim() || undefined,
            },
            updatedAt: new Date().toISOString(),
        };

        try {
            await updateApplication(application.id, updatedData);
            toast({ convey: 'success', title: "Application Updated", description: "Changes saved successfully." });
            router.refresh();
            onSaved?.();
        } catch (err) {
            console.error(err);
            toast({ convey: 'dangerous', variant: "destructive", title: "Error", description: "Could not update application." });
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="space-y-8 animate-in fade-in duration-500">
            <form onSubmit={onSubmit} className="space-y-8">

                {/* Application Basics */}
                <Card className="border-none shadow-md bg-card/50 backdrop-blur-sm">
                    <CardHeader>
                        <CardTitle>Application Basics</CardTitle>
                        <CardDescription>Essential details about your application.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="grid gap-2">
                            <Label htmlFor="appName">Application Name</Label>
                            <Input
                                id="appName"
                                placeholder="Application Name"
                                value={appName}
                                onChange={e => setAppName(normalizeApplicationNameInput(e.target.value))}
                                maxLength={64}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="appIcon">App Icon</Label>
                            <div className="flex items-center gap-3">
                                <div className="h-14 w-14 rounded-xl border bg-muted overflow-hidden flex items-center justify-center shrink-0">
                                    {appIcon ? (
                                        <img src={appIcon} alt="App icon preview" className="h-full w-full object-cover" />
                                    ) : (
                                        <AppWindow className="h-6 w-6 text-muted-foreground" />
                                    )}
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <Button htmlType="button" type="outlined" variant="primary" onClick={() => appIconInputRef.current?.click()}>
                                        <Upload className="mr-2 h-4 w-4" />
                                        Upload Icon
                                    </Button>
                                    {appIcon && (
                                        <Button htmlType="button" type="ghost" variant="primary" onClick={() => setAppIcon('')}>
                                            <X className="mr-2 h-4 w-4" />
                                            Remove
                                        </Button>
                                    )}
                                </div>
                            </div>
                            <input ref={appIconInputRef} id="appIcon" type="file" accept="image/*" className="hidden" onChange={handleAppIconUpload} />
                            <p className="text-xs text-muted-foreground">Optional. Upload a square image for the card view.</p>
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="appLocation">Location in Server</Label>
                            <Input
                                id="appLocation"
                                placeholder={locationType === 'executable' ? '/var/www/my-app/app-binary' : '/var/www/my-app'}
                                value={appLocation}
                                onChange={e => {
                                    const nextValue = e.target.value;
                                    setAppLocation(nextValue);
                                    if (!commandsTouched) {
                                        setCommands(getDefaultCommands(selectedFramework, locationType, nextValue));
                                    }
                                }}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="locationType">What is this path?</Label>
                            <Select value={locationType} onValueChange={value => handleLocationTypeChange(value as ApplicationLocationType)}>
                                <SelectTrigger id="locationType">
                                    <SelectValue placeholder="Select path type" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="folder">Folder</SelectItem>
                                    <SelectItem value="executable">Executable file</SelectItem>
                                </SelectContent>
                            </Select>
                            <p className="text-xs text-muted-foreground">
                                {locationType === 'executable'
                                    ? 'Use the full path to the binary. Go applications will run this executable directly.'
                                    : 'Use the application directory path. Runtime commands will execute from inside this folder.'}
                            </p>
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="errorfile">Error / Log File <span className="text-muted-foreground font-normal text-xs">(optional)</span></Label>
                            <Input id="errorfile" placeholder="terminal.error.log or /absolute/path/to/error.log" value={errorfile} onChange={e => setErrorfile(e.target.value)} />
                            <p className="text-xs text-muted-foreground">Absolute path or relative to application location. Defaults to <code className="font-mono">terminal.error.log</code>.</p>
                        </div>
                    </CardContent>
                </Card>

                {/* Repository Information */}
                <Card className="border-none shadow-md bg-card/50 backdrop-blur-sm">
                    <CardHeader>
                        <CardTitle>Repository Information</CardTitle>
                        <CardDescription>Connect to your source code.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="grid gap-2">
                            <Label htmlFor="repoLocation">Repository URL (Optional)</Label>
                            <Input id="repoLocation" placeholder="https://github.com/user/repo" value={repoLocation} onChange={e => setRepoLocation(e.target.value)} />
                        </div>

                        <div className="flex items-center space-x-2">
                            <Checkbox id="isPrivate" checked={isPrivate} onCheckedChange={(c) => setIsPrivate(!!c)} />
                            <Label htmlFor="isPrivate">Private Repository</Label>
                        </div>

                        {isPrivate && (
                            <div className="rounded-lg border bg-muted/40 p-4 text-sm animate-in slide-in-from-top-2">
                                <div className="flex items-start gap-3">
                                    <Github className="h-4 w-4 mt-0.5 text-muted-foreground" />
                                    <div className="space-y-1">
                                        <p className="font-medium">Linked GitHub account required</p>
                                        <p className="text-muted-foreground">
                                            Private repository clone, pull, and push operations use the current account&apos;s linked GitHub token.
                                            The token is resolved through <code className="font-mono">logica.account.linked.github.get()</code> and decrypted server-side with <code className="font-mono">keys/communication/github/private.pem</code>.
                                        </p>
                                        <p className="text-muted-foreground">
                                            Use a GitHub repository URL here. No deploy key is stored in this application anymore.
                                        </p>
                                    </div>
                                </div>
                            </div>
                        )}
                    </CardContent>
                </Card>

                {/* Language / Framework */}
                <Card className="border-none shadow-md bg-card/50 backdrop-blur-sm">
                    <CardHeader>
                        <CardTitle>Framework & Runtime</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <Select value={selectedFramework} onValueChange={handleFrameworkChange}>
                            <SelectTrigger>
                                <SelectValue placeholder="Select a framework" />
                            </SelectTrigger>
                            <SelectContent>
                                {FRAMEWORKS.map(fw => (
                                    <SelectItem key={fw.id} value={fw.id}>{fw.name}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </CardContent>
                </Card>

                {/* Network Information */}
                <Card className="border-none shadow-md bg-card/50 backdrop-blur-sm">
                    <CardHeader>
                        <CardTitle>Network Settings</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="flex items-center space-x-2">
                            <Switch id="requiresNetwork" checked={requiresNetwork} onCheckedChange={setRequiresNetwork} />
                            <Label htmlFor="requiresNetwork">Requires Network Access</Label>
                        </div>

                        {requiresNetwork && (
                            <div className="grid gap-2 animate-in slide-in-from-top-2">
                                <Label htmlFor="ports">Preferred Ports</Label>
                                <div className="flex flex-wrap gap-2 p-2 border rounded-md bg-background focus-within:ring-2 focus-within:ring-ring">
                                    {preferredPorts.map(port => (
                                        <Badge key={port} variant="secondary" className="gap-1 pr-1">
                                            {port}
                                            <X className="h-3 w-3 cursor-pointer hover:text-destructive" onClick={() => removePort(port)} />
                                        </Badge>
                                    ))}
                                    <input
                                        className="flex-1 bg-transparent border-none outline-none text-sm min-w-[50px]"
                                        placeholder={preferredPorts.length === 0 ? "Type port & press comma..." : ""}
                                        value={portInput}
                                        onChange={e => setPortInput(e.target.value)}
                                        onKeyDown={handlePortKeyDown}
                                    />
                                </div>
                                <p className="text-[0.8rem] text-muted-foreground">Press comma (,) or Enter to add a port.</p>
                            </div>
                        )}
                    </CardContent>
                </Card>

                {/* Commands */}
                <Card className="border-none shadow-md bg-card/50 backdrop-blur-sm">
                    <CardHeader>
                        <CardTitle>Commands</CardTitle>
                        <CardDescription>Configure existing or add custom commands.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        {/* Existing/Default Commands List */}
                        {commands.length > 0 && (
                            <div className="space-y-3">
                                {commands.map((cmd, idx) => (
                                    <div key={idx} className="flex flex-col gap-2 p-3 rounded-lg border bg-muted/30 relative group hover:bg-muted/50 transition-colors">
                                        <div className="flex items-start justify-between">
                                            <div className="space-y-1">
                                                <div className="font-semibold text-sm flex items-center gap-2">
                                                    {cmd.name}
                                                    {cmd.description && <span className="text-xs font-normal text-muted-foreground">- {cmd.description}</span>}
                                                </div>
                                                <div className="text-xs font-mono bg-background px-2 py-1 rounded border overflow-x-auto max-w-[300px] md:max-w-md lg:max-w-lg">
                                                    {cmd.value}
                                                </div>
                                            </div>
                                            <Button htmlType="button" type="ghost" variant="primary" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity" onClick={() => removeCommand(idx)}>
                                                <Trash className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}

                        <Separator />

                        {/* Add New Command */}
                        <div className="grid gap-4 p-4 border rounded-lg bg-background/50">
                            <h4 className="font-medium text-sm">Add Custom Command</h4>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="grid gap-2">
                                    <Label className="text-xs">Command Name</Label>
                                    <Input value={newCmdName} onChange={e => setNewCmdName(e.target.value.replace(/[^a-zA-Z0-9-]/g, '-'))} placeholder="e.g. migrate" className="h-9" />
                                </div>
                                <div className="grid gap-2">
                                    <Label className="text-xs">Description</Label>
                                    <Input value={newCmdDesc} onChange={e => setNewCmdDesc(e.target.value)} placeholder="Optional description" className="h-9" />
                                </div>
                            </div>
                            <div className="grid gap-2">
                                <Label className="text-xs">Command Script</Label>
                                <Textarea value={newCmdValue} onChange={e => setNewCmdValue(e.target.value)} placeholder="npm run migrate" className="font-mono text-sm min-h-[80px]" />
                            </div>
                            <Button htmlType="button" onClick={addCustomCommand} type="tinted" variant="primary" size="sm" className="w-full md:w-auto self-end">
                                <Plus className="h-4 w-4 mr-2" /> Add Command
                            </Button>
                        </div>
                    </CardContent>
                </Card>

                <div className="flex justify-end pt-4">
                    <Button
                        htmlType="button"
                        type="outlined" variant="primary"
                        className="mr-4"
                        onClick={() => {
                            if (onCancel) return onCancel();
                            router.push(withSelectedServerQuery(`/server/applications/${application.id}`, selectedServerId));
                        }}
                    >
                        Cancel
                    </Button>
                    <Button htmlType="submit" size="lg" disabled={isLoading} className="w-full md:w-auto min-w-[200px]">
                        {isLoading ? 'Saving...' : 'Save Changes'}
                    </Button>
                </div>

            </form>
        </div>
    );
}
