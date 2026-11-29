
'use client';

import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from "@neup/components/ui/alert-dialog";
import { Button } from "@neup/components/ui/button";
import { useToast } from '@neup/core/hooks/useToast';
import { useSelectedServerId } from '@/hooks/use-selected-server';
import { withSelectedServerQuery } from '@/helpers/navigation';
import { Edit, Trash, Key, UploadCloud, Loader2, FileText } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { deleteApplication, deployConfiguration } from "@/services/server/applications/service";

interface ApplicationActionsProps {
    applicationId: string;
}

export function ApplicationActions({ applicationId }: ApplicationActionsProps) {
    const { toast } = useToast();
    const router = useRouter();
    const selectedServerId = useSelectedServerId();
    const [isDeleting, setIsDeleting] = useState(false);
    const [isDeploying, setIsDeploying] = useState(false);

    const openInline = (view: 'edit' | 'environments' | 'files') => {
        try {
            sessionStorage.setItem(`neup:applications:view-intent:${applicationId}`, view);
        } catch {
            // ignore
        }
        router.push(withSelectedServerQuery(`/server/applications/${applicationId}`, selectedServerId));
    };

    const handleDeploy = async () => {
        setIsDeploying(true);
        try {
            await deployConfiguration(applicationId, selectedServerId);
            toast({
                actions: [
                    ['Open app', 'success', withSelectedServerQuery(`/server/applications/${applicationId}`, selectedServerId)],
                    ['Dismiss', 'none', 'dismiss'],
                ],
                dismissesOn: 10,
                title: "Deployed Configuration",
                description: "Environment variables and config files have been updated on the server.",
            });
        } catch (error) {
            console.error(error);
            toast({
                actions: [
                    ['Open app', 'danger', withSelectedServerQuery(`/server/applications/${applicationId}`, selectedServerId)],
                    ['Dismiss', 'none', 'dismiss'],
                ],
                dismissesOn: 10,
                variant: "destructive",
                title: "Couldn't Deploy",
                description: "Failed to deploy configuration.",
            });
        } finally {
            setIsDeploying(false);
        }
    };

    const handleDelete = async () => {
        setIsDeleting(true);
        try {
            await deleteApplication(applicationId);
            toast({
                title: "Application deleted",
                description: "The application has been stopped and removed.",
            });
            router.push(withSelectedServerQuery('/server/applications', selectedServerId));
        } catch (error) {
            console.error(error);
            toast({
                variant: "destructive",
                title: "Error",
                description: "Failed to delete application.",
            });
            setIsDeleting(false);
        }
    };

    return (
        <div className="flex items-center gap-2">
            <Button
                type="outlined" variant="primary"
                size="sm"
                className="h-8 gap-1.5"
                onClick={handleDeploy}
                disabled={isDeploying}
            >
                {isDeploying ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />}
                <span className="sr-only sm:not-sr-only sm:whitespace-nowrap">
                    Deploy
                </span>
            </Button>


            <Button type="outlined" variant="primary" size="sm" className="h-8 gap-1.5" onClick={() => openInline('environments')}>
                <Key className="h-4 w-4" />
                <span className="sr-only sm:not-sr-only sm:whitespace-nowrap">
                    Env
                </span>
            </Button>

            <Button type="outlined" variant="primary" size="sm" className="h-8 gap-1.5" onClick={() => openInline('files')}>
                <FileText className="h-4 w-4" />
                <span className="sr-only sm:not-sr-only sm:whitespace-nowrap">
                    Files
                </span>
            </Button>

            <Button
                type="outlined" variant="primary"
                size="sm"
                className="h-8 gap-1.5"
                onClick={() => {
                    openInline('edit');
                }}
            >
                <Edit className="h-4 w-4" />
                <span className="sr-only sm:not-sr-only sm:whitespace-nowrap">
                    Edit
                </span>
            </Button>

            <AlertDialog>
                <AlertDialogTrigger asChild>
                    <Button type="solid" variant="danger"  size="sm" className="h-8 gap-1.5">
                        <Trash className="h-4 w-4" />
                        <span className="sr-only sm:not-sr-only sm:whitespace-nowrap">
                            Delete
                        </span>
                    </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This action cannot be undone. The application will be <strong>closed/stopped</strong> immediately.
                            <br /><br />
                            Note: For security reasons, the underlying files <strong>will not be deleted</strong> from the server automatically. You must manually remove them if desired.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={isDeleting}>
                            {isDeleting ? "Deleting..." : "Delete Application"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
