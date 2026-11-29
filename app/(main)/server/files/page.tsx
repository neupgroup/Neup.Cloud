'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import Link from 'next/link';
import { Button } from '@neup/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@neup/components/ui/card';
import { PageTitle } from '@/components/page-header';
import { useToast } from '@neup/core/hooks/useToast';
import {
  Folder as FolderIcon,
  File as FileIcon,
  FileSymlink,
  UploadCloud,
  FolderUp,
  Loader2,
  Copy,
  Trash,
  Move,
  Edit,
  Info,
  ClipboardPaste,
  X,
  FolderPlus,
  FilePlus,
  LayoutGrid,
  List,
  Shield,
  ShieldOff,
  Download,
  Server,
  Terminal,
} from 'lucide-react';
import {
  browseDirectory,
  uploadFile,
  renameFile,
  deleteFiles,
  moveFiles,
  copyFiles,
  createDirectory,
  createEmptyFile,
  isDirectory,
} from '@/services/server/server-file-service';
import type { FileOrFolder } from '@/services/server/server-file-types';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@neup/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@neup/components/ui/alert-dialog';
import { Input } from '@neup/components/ui/input';
import { Label } from '@neup/components/ui/label';
import { Progress } from '@neup/components/ui/progress';
import { Skeleton } from '@neup/components/ui/skeleton';
import { Icon } from '@neup/components/ui/icon';
import { useSelectedServerId } from '@/hooks/use-selected-server';
import { useServerName } from '@/hooks/use-server-name';
import { withSelectedServerQuery } from '@/helpers/navigation';
import { LinkButton } from '@neup/components/ui/link-button';

/*
::neup.documentation::server-files-page
::private

The server file manager browses the selected server from the `selectedServer`
URL parameter, manages directory actions, and can open the command terminal in
a new tab with the current file-manager path prefilled as a `cd <path> && `
command.

::private end
::end
*/

function formatBytes(bytes: number, decimals = 2) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

function makeCurrentBasePathUrl(pathname: string, path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;

  if (typeof window === 'undefined') {
    return normalizedPath;
  }

  const currentPath = window.location.pathname;
  if (currentPath !== '/' && pathname !== '/' && currentPath.endsWith(pathname)) {
    const basePath = currentPath.slice(0, Math.max(0, currentPath.length - pathname.length));
    return `${basePath}${normalizedPath}`;
  }

  return normalizedPath;
}

function appendQueryParameter(url: string, key: string, value: string): string {
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}${encodeURIComponent(key)}=${encodeURIComponent(value)}`;
}

function ServerFilesBrowser({ serverId }: { serverId: string }) {
  const { toast } = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const selectedServerId = useSelectedServerId();

  // State
  const [files, setFiles] = useState<FileOrFolder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  const [uploadType, setUploadType] = useState<'file' | 'folder' | null>(null);

  const [uploadQueue, setUploadQueue] = useState<{ name: string, size: number, progress: number }[]>([]);
  const [deletingFiles, setDeletingFiles] = useState<Set<string>>(new Set());
  const [newItemState, setNewItemState] = useState<{ type: 'file' | 'folder', isCreating: boolean } | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const rootMode = searchParams.get('rootMode') === 'true';

  // Selection & Clipboard
  const [selectedFiles, setSelectedFiles] = useState<Set<string>>(new Set());
  const [clipboard, setClipboard] = useState<{ op: 'copy' | 'move', files: string[], sourcePath: string } | null>(null);

  // Context Menu
  const [contextMenu, setContextMenu] = useState<{ x: number, y: number, type: 'item' | 'bg' } | null>(null);

  // Dialog States
  const [renameState, setRenameState] = useState<{ isOpen: boolean, oldName: string, newName: string } | null>(null);
  const [deleteState, setDeleteState] = useState<{ isOpen: boolean, files: string[] } | null>(null);
  const [detailsState, setDetailsState] = useState<FileOrFolder | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const currentPath = searchParams.get('path') || '/';

  const createQueryString = useCallback(
    (name: string, value: string) => {
      const params = new URLSearchParams(searchParams.toString())
      params.set(name, value)
      return params.toString()
    },
    [searchParams]
  )

  const fetchFiles = useCallback(async (path: string) => {
    setIsLoading(true);
    try {
      const { files: fetchedFiles, error } = await browseDirectory(serverId, path, rootMode);
      if (error) {
        toast({ variant: "destructive", title: "Failed to browse directory", description: error });
        setFiles([]);
      } else {
        const sortedFiles = fetchedFiles.sort((a, b) => {
          if (a.type === 'directory' && b.type !== 'directory') return -1;
          if (a.type !== 'directory' && b.type === 'directory') return 1;
          return a.name.localeCompare(b.name);
        });
        setFiles(sortedFiles);
      }
    } catch (e: any) {
      toast({ variant: "destructive", title: "Error", description: e.message });
    } finally {
      setIsLoading(false);
      setSelectedFiles(new Set());
    }
  }, [serverId, toast, rootMode]);

  useEffect(() => {
    fetchFiles(currentPath);
  }, [currentPath, fetchFiles]);

  useEffect(() => {
    const handleClick = () => setContextMenu(null);
    document.addEventListener('click', handleClick);
    return () => document.removeEventListener('click', handleClick);
  }, []);

  useEffect(() => {
    const handleScroll = () => setContextMenu(null);
    window.addEventListener('scroll', handleScroll, true);
    return () => window.removeEventListener('scroll', handleScroll, true);
  }, []);

  useEffect(() => {
    const savedViewMode = localStorage.getItem('fileViewMode');
    if (savedViewMode === 'list' || savedViewMode === 'grid') {
      setViewMode(savedViewMode);
    }
  }, []);

  useEffect(() => {
    if (!uploadDialogOpen) {
      const t = setTimeout(() => setUploadType(null), 300);
      return () => clearTimeout(t);
    }
  }, [uploadDialogOpen]);

  const handleCreateSelection = (item: FileOrFolder, multi: boolean) => {
    const newSet = new Set(multi ? selectedFiles : []);
    if (newSet.has(item.name)) {
      if (multi) newSet.delete(item.name);
    } else {
      newSet.add(item.name);
    }
    setSelectedFiles(newSet);
  };

  const onContextMenu = (e: React.MouseEvent, item?: FileOrFolder) => {
    e.preventDefault();
    e.stopPropagation();

    if (item) {
      if (!selectedFiles.has(item.name)) {
        setSelectedFiles(new Set([item.name]));
      }
      setContextMenu({ x: e.clientX, y: e.clientY, type: 'item' });
    } else {
      setContextMenu({ x: e.clientX, y: e.clientY, type: 'bg' });
    }
  };

  const handleItemClick = async (e: React.MouseEvent, item: FileOrFolder) => {
    e.stopPropagation();
    if (e.metaKey || e.ctrlKey) {
      handleCreateSelection(item, true);
      return;
    }

    const fullPath = `${currentPath.endsWith('/') ? currentPath : currentPath + '/'}${item.name}`;

    const openUrlInNewTab = (url: string) => {
      const absoluteUrl = new URL(url, window.location.href).toString();
      const newTab = window.open(absoluteUrl, '_blank');
      if (newTab) {
        // Prevent the newly opened tab from controlling the opener.
        newTab.opener = null;
      } else {
        toast({
          variant: 'destructive',
          title: 'Popup blocked',
          description: 'Your browser blocked opening a new tab. Please allow popups for this site.',
        });
      }
    };

    const viewerUrl = () => {
      const ext = item.name.split('.').pop()?.toLowerCase() || '';
      let type = 'text';

      const imageExts = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'];
      const videoExts = ['mp4', 'webm', 'mov'];
      const codeExts = ['js', 'ts', 'tsx', 'jsx', 'css', 'html', 'json', 'py', 'java', 'c', 'cpp', 'h', 'go', 'rs', 'sh', 'yaml', 'yml', 'toml', 'xml', 'md', 'env', 'gitignore', 'conf', 'ini'];

      if (imageExts.includes(ext)) type = 'image';
      else if (videoExts.includes(ext)) type = 'video';
      else if (codeExts.includes(ext)) type = 'code';

      // Relative URL so it respects Next.js `basePath` (e.g. /cloud).
      return withSelectedServerQuery(
        `viewer?path=${encodeURIComponent(fullPath)}&type=${type}${rootMode ? '&rootMode=true' : ''}`,
        selectedServerId
      );
    };

    if (item.type === 'directory') {
      router.push(pathname + '?' + createQueryString('path', fullPath));
    } else if (item.type === 'symlink') {
      setIsProcessing(true);
      // Open a placeholder tab synchronously (preserves user gesture) so we can safely
      // navigate it after the async symlink check.
      const pendingTab = window.open('', '_blank');
      if (pendingTab) pendingTab.opener = null;
      try {
        const isDir = await isDirectory(serverId, fullPath, rootMode);
        if (isDir) {
          pendingTab?.close();
          router.push(pathname + '?' + createQueryString('path', fullPath));
        } else {
          const url = viewerUrl();
          if (pendingTab) pendingTab.location.href = new URL(url, window.location.href).toString();
          else openUrlInNewTab(url);
        }
      } catch (e) {
        const url = viewerUrl();
        if (pendingTab) pendingTab.location.href = new URL(url, window.location.href).toString();
        else openUrlInNewTab(url);
      } finally {
        setIsProcessing(false);
      }
    } else {
      openUrlInNewTab(viewerUrl());
    }
  };

  const handleCopy = () => {
    if (selectedFiles.size === 0) return;
    const filesToCopy = Array.from(selectedFiles).map(name =>
      currentPath.endsWith('/') ? currentPath + name : currentPath + '/' + name
    );
    setClipboard({ op: 'copy', files: filesToCopy, sourcePath: currentPath });
    toast({ title: 'Copied', description: `${selectedFiles.size} items to clipboard.` });
    setContextMenu(null);
  };

  const handleCut = () => {
    if (selectedFiles.size === 0) return;
    const filesToMove = Array.from(selectedFiles).map(name =>
      currentPath.endsWith('/') ? currentPath + name : currentPath + '/' + name
    );
    setClipboard({ op: 'move', files: filesToMove, sourcePath: currentPath });
    toast({ title: 'Cut', description: `${selectedFiles.size} items to clipboard.` });
    setContextMenu(null);
  };

  const handlePaste = async () => {
    if (!clipboard) return;
    setIsProcessing(true);

    const { op, files: sourcePaths } = clipboard;
    const destPath = currentPath;

    const operation = op === 'copy' ? 'Copy' : 'Move';
    const operationToast = toast({
      name: `server-files-${serverId}`,
      convey: 'info',
      title: `${operation} in progress`,
      description: `${operation}ing ${sourcePaths.length} item${sourcePaths.length === 1 ? '' : 's'}...`,
      dismissesOn: null,
    });

    try {
      const result = op === 'copy'
        ? await copyFiles(serverId, sourcePaths, destPath, rootMode)
        : await moveFiles(serverId, sourcePaths, destPath, rootMode);

      if (result.error) {
        operationToast.update({
          convey: 'dangerous',
          title: `${operation} failed`,
          description: result.error,
          dismissesOn: 6,
        });
      } else {
        operationToast.update({
          convey: 'success',
          title: `${operation} complete`,
          description: `${sourcePaths.length} item${sourcePaths.length === 1 ? '' : 's'} ${op === 'copy' ? 'copied' : 'moved'} successfully.`,
          dismissesOn: 4,
        });
        if (op === 'move') setClipboard(null);
        await fetchFiles(currentPath);
      }
    } catch (error: any) {
      operationToast.update({
        convey: 'dangerous',
        title: `${operation} failed`,
        description: error.message || `Unable to ${op} the selected items.`,
        dismissesOn: 6,
      });
    } finally {
      setIsProcessing(false);
      setContextMenu(null);
    }
  };

  const handleRename = () => {
    if (selectedFiles.size !== 1) return;
    const name = Array.from(selectedFiles)[0];
    setRenameState({ isOpen: true, oldName: name, newName: name });
    setContextMenu(null);
  };

  const confirmRename = async () => {
    if (!renameState) return;
    const oldFiles = [...files];
    const { oldName, newName } = renameState;

    if (oldName === newName) {
      setRenameState(null);
      return;
    }

    const updatedFiles = files.map(f => f.name === oldName ? { ...f, name: newName } : f).sort((a, b) => {
      if (a.type === 'directory' && b.type !== 'directory') return -1;
      if (a.type !== 'directory' && b.type === 'directory') return 1;
      return a.name.localeCompare(b.name);
    });
    setFiles(updatedFiles);
    setRenameState(null);

    const currentFilePath = currentPath.endsWith('/') ? currentPath + oldName : currentPath + '/' + oldName;
    const result = await renameFile(serverId, currentFilePath, newName, rootMode);

    if (result.error) {
      toast({ variant: 'destructive', title: 'Rename Failed', description: result.error });
      setFiles(oldFiles);
    } else {
      toast({ title: 'Renamed', description: `Successfully renamed to ${newName}` });
    }
  };

  const handleDelete = () => {
    if (selectedFiles.size === 0) return;
    setDeleteState({ isOpen: true, files: Array.from(selectedFiles) });
    setContextMenu(null);
  };

  const confirmDelete = async () => {
    if (!deleteState) return;

    const deleteSet = new Set(deleteState.files);
    setDeleteState(null);

    const oldFiles = [...files];
    const filesToDelete = deleteState.files;

    const newFiles = files.filter(f => !deleteSet.has(f.name));
    setFiles(newFiles);

    const pathsToDelete = filesToDelete.map(name =>
      currentPath.endsWith('/') ? currentPath + name : currentPath + '/' + name
    );

    const deleteToast = toast({
      name: `server-files-${serverId}`,
      convey: 'dangerous',
      icon: <Icon type="animated" from="Trash" size={24} />,
      title: 'Deleting items',
      description: `Deleting ${filesToDelete.length} item${filesToDelete.length === 1 ? '' : 's'}...`,
      dismissesOn: null,
    });

    try {
      const result = await deleteFiles(serverId, pathsToDelete, rootMode);

      if (result.error) {
        deleteToast.update({
          convey: 'dangerous',
          title: 'Delete failed',
          description: result.error,
          dismissesOn: 6,
        });
        setFiles(oldFiles);
      } else {
        try {
          const audio = new Audio('/sounds/recycle.mp3');
          audio.play().catch(e => console.error("Audio play failed", e));
        } catch (e) {
          console.error("Audio init failed", e);
        }
        deleteToast.update({
          convey: 'dangerous',
          icon: (
            <Icon
              type="animated"
              from="Trash"
              to="Deleted"
              position={0}
              size={24}
              onComplete={() => deleteToast.update({
                icon: <Icon type="animated" from="Trash" to="Deleted" position={2} size={24} />,
              })}
            />
          ),
          title: 'Deleted',
          description: `Successfully deleted ${filesToDelete.length} item${filesToDelete.length === 1 ? '' : 's'}.`,
          dismissesOn: 4,
        });
      }
    } catch (error: any) {
      setFiles(oldFiles);
      deleteToast.update({
        convey: 'dangerous',
        title: 'Delete failed',
        description: error.message || 'Unable to delete the selected items.',
        dismissesOn: 6,
      });
    }
  }

  const handleDetails = () => {
    if (selectedFiles.size !== 1) return;
    const uniqueName = Array.from(selectedFiles)[0];
    const item = files.find(f => f.name === uniqueName);
    if (item) setDetailsState(item);
    setContextMenu(null);
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = event.target.files;
    if (!selectedFiles || selectedFiles.length === 0) return;

    setUploadDialogOpen(false);

    const newQueueItems = Array.from(selectedFiles).map(file => ({ name: file.name, size: file.size, progress: 0 }));
    setUploadQueue(prev => [...prev, ...newQueueItems]);

    let successCount = 0;

    for (const file of Array.from(selectedFiles)) {
      const interval = setInterval(() => {
        setUploadQueue(prev => prev.map(item =>
          item.name === file.name ? { ...item, progress: Math.min(item.progress + 10, 90) } : item
        ));
      }, 300);

      const formData = new FormData();
      formData.append('file', file);

      try {
        const result = await uploadFile(serverId, currentPath, formData);
        clearInterval(interval);

        if (result.error) {
          toast({ variant: 'destructive', title: 'Upload Failed', description: `${file.name}: ${result.error}` });
          setUploadQueue(prev => prev.filter(item => item.name !== file.name));
        } else {
          successCount++;
          setUploadQueue(prev => prev.map(item => item.name === file.name ? { ...item, progress: 100 } : item));

          setTimeout(() => {
            setUploadQueue(prev => prev.filter(item => item.name !== file.name));
          }, 1000);
        }
      } catch (e: any) {
        clearInterval(interval);
        setUploadQueue(prev => prev.filter(item => item.name !== file.name));
        toast({ variant: 'destructive', title: 'Upload Error', description: `${file.name}: ${e.message}` });
      }
    }

    if (successCount > 0) {
      toast({ title: 'Upload Complete', description: `${successCount} files uploaded successfully.` });

      const newFiles: FileOrFolder[] = Array.from(selectedFiles).map(file => ({
        name: file.name,
        type: 'file',
        size: file.size,
        permissions: 'rw-r--r--',
        lastModified: new Date().toISOString()
      }));

      const mergedFiles = [...files];
      newFiles.forEach(nf => {
        const idx = mergedFiles.findIndex(f => f.name === nf.name);
        if (idx >= 0) mergedFiles[idx] = nf;
        else mergedFiles.push(nf);
      });

      const sortedFiles = mergedFiles.sort((a, b) => {
        if (a.type === 'directory' && b.type !== 'directory') return -1;
        if (a.type !== 'directory' && b.type === 'directory') return 1;
        return a.name.localeCompare(b.name);
      });

      setFiles(sortedFiles);
    }

    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  const handleFolderUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = event.target.files;
    if (!selectedFiles || selectedFiles.length === 0) return;

    setUploadDialogOpen(false);

    const newQueueItems = Array.from(selectedFiles).map(f => ({ name: f.name, size: f.size, progress: 0 }));
    setUploadQueue(prev => [...prev, ...newQueueItems]);

    toast({ title: 'Folder Upload Started', description: `Starting to upload ${selectedFiles.length} files.` });

    let successCount = 0;

    for (const file of Array.from(selectedFiles)) {
      const interval = setInterval(() => {
        setUploadQueue(prev => prev.map(item =>
          item.name === file.name ? { ...item, progress: Math.min(item.progress + 10, 90) } : item
        ));
      }, 200);

      const formData = new FormData();
      const remoteFilePath = file.webkitRelativePath ? currentPath + '/' + file.webkitRelativePath.substring(0, file.webkitRelativePath.lastIndexOf('/')) : currentPath;
      formData.append('file', file);

      try {
        const result = await uploadFile(serverId, remoteFilePath, formData);
        clearInterval(interval);
        if (result.error) {
          setUploadQueue(prev => prev.filter(item => item.name !== file.name));
        } else {
          successCount++;
          setUploadQueue(prev => prev.map(item => item.name === file.name ? { ...item, progress: 100 } : item));
          setTimeout(() => {
            setUploadQueue(prev => prev.filter(item => item.name !== file.name));
          }, 1000);
        }
      } catch (e) {
        clearInterval(interval);
        setUploadQueue(prev => prev.filter(item => item.name !== file.name));
      }
    }

    toast({ title: 'Folder Upload Complete', description: `${successCount} files uploaded successfully.` });

    const mergedFiles = [...files];
    let hasChanges = false;

    Array.from(selectedFiles).forEach(file => {
      if (file.webkitRelativePath) {
        const parts = file.webkitRelativePath.split('/');
        if (parts.length > 0) {
          const topLevelName = parts[0];
          const conflict = mergedFiles.find(f => f.name === topLevelName);

          if (!conflict) {
            mergedFiles.push({
              name: topLevelName,
              type: 'directory',
              size: 0,
              permissions: 'drwxr-xr-x',
              lastModified: new Date().toISOString()
            });
            hasChanges = true;
          }
        }
      }
    });

    if (hasChanges) {
      const sortedFiles = mergedFiles.sort((a, b) => {
        if (a.type === 'directory' && b.type !== 'directory') return -1;
        if (a.type !== 'directory' && b.type === 'directory') return 1;
        return a.name.localeCompare(b.name);
      });
      setFiles(sortedFiles);
    }

    if (folderInputRef.current) folderInputRef.current.value = '';
  }

  const handleCreateNew = (type: 'file' | 'folder') => {
    setNewItemState({ type, isCreating: false });
  }

  const handleCreateSubmit = async (e: React.FocusEvent<HTMLInputElement> | React.KeyboardEvent<HTMLInputElement>) => {
    if ('key' in e && e.key !== 'Enter') return;

    if (e.type === 'blur') {
      setNewItemState(null);
      return;
    }

    const val = e.currentTarget.value.trim();
    if (!val) {
      setNewItemState(null);
      return;
    }

    if (newItemState?.isCreating) return;

    const type = newItemState?.type || 'file';
    const oldFiles = [...files];

    const newFileObj: FileOrFolder = {
      name: val,
      type: type === 'folder' ? 'directory' : 'file',
      size: 0,
      permissions: 'drwxr-xr-x',
      lastModified: new Date().toISOString()
    };

    const updatedFiles = [...files, newFileObj].sort((a, b) => {
      if (a.type === 'directory' && b.type !== 'directory') return -1;
      if (a.type !== 'directory' && b.type === 'directory') return 1;
      return a.name.localeCompare(b.name);
    });

    setFiles(updatedFiles);
    setNewItemState(null);

    const newPath = currentPath.endsWith('/') ? currentPath + val : currentPath + '/' + val;
    let res;

    const itemLabel = type === 'folder' ? 'Folder' : 'File';
    const creationToast = toast({
      name: `server-files-${serverId}`,
      convey: 'info',
      icon: <Icon type="animated" from="CreateFile" size={24} />,
      title: `Creating ${itemLabel.toLowerCase()}`,
      description: `Creating ${val}...`,
      dismissesOn: null,
    });

    try {
      if (type === 'folder') {
        res = await createDirectory(serverId, newPath, rootMode);
      } else {
        res = await createEmptyFile(serverId, newPath, rootMode);
      }

      if (res.error) {
        creationToast.update({
          convey: 'dangerous',
          title: `${itemLabel} creation failed`,
          description: res.error,
          dismissesOn: 6,
        });
        setFiles(oldFiles);
      } else {
        creationToast.update({
          convey: 'success',
          icon: (
            <Icon
              type="animated"
              from="CreateFile"
              to="TickMark"
              position={0}
              size={24}
              onComplete={() => creationToast.update({
                icon: <Icon type="animated" from="CreateFile" to="TickMark" position={2} size={24} />,
              })}
            />
          ),
          title: `${itemLabel} created`,
          description: `${val} was created successfully.`,
          dismissesOn: 4,
        });
      }
    } catch (error: any) {
      setFiles(oldFiles);
      creationToast.update({
        convey: 'dangerous',
        title: `${itemLabel} creation failed`,
        description: error.message || `Unable to create ${itemLabel.toLowerCase()}.`,
        dismissesOn: 6,
      });
    }
  }

  const handleViewModeChange = () => {
    const newMode = viewMode === 'grid' ? 'list' : 'grid';
    setViewMode(newMode);
    localStorage.setItem('fileViewMode', newMode);
    setContextMenu(null);
  }

  const handleRootModeToggle = () => {
    const newRootMode = !rootMode;
    const params = new URLSearchParams(searchParams.toString());
    params.set('rootMode', newRootMode.toString());
    router.push(pathname + '?' + params.toString());

    toast({
      title: newRootMode ? 'Root Mode Enabled' : 'Root Mode Disabled',
      description: newRootMode ? 'All file operations will now use sudo.' : 'File operations will run with normal permissions.',
    });
    setContextMenu(null);
  }

  const handleDownload = async () => {
    if (selectedFiles.size === 0) return;
    setContextMenu(null);

    const downloadToast = toast({
      title: 'Starting Download',
      description: "Please wait, preparing download...",
      duration: Infinity,
    });

    try {
      const filesToDownload = Array.from(selectedFiles).map(name =>
        currentPath.endsWith('/') ? currentPath + name : currentPath + '/' + name
      );

      const downloadUrl = appendQueryParameter(
        makeCurrentBasePathUrl(pathname, '/bridge/api.v1/download'),
        'server',
        serverId
      );

      const response = await fetch(downloadUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          paths: filesToDownload,
          rootMode,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        downloadToast.update({
          variant: 'destructive',
          title: 'Download Failed',
          description: error.error || 'Failed to download files.',
          duration: 5000,
        });
        return;
      }

      const contentDisposition = response.headers.get('Content-Disposition');
      let filename = 'download';
      if (contentDisposition) {
        const filenameMatch = contentDisposition.match(/filename="(.+)"/);
        if (filenameMatch) {
          filename = filenameMatch[1];
        }
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      downloadToast.update({
        title: 'Download Started',
        description: `Downloading ${selectedFiles.size} item(s).`,
        duration: 3000,
      });

      setTimeout(() => {
        downloadToast.dismiss();
      }, 3000);
    } catch (e: any) {
      downloadToast.update({
        variant: 'destructive',
        title: 'Download Error',
        description: e.message,
        duration: 5000,
      });
    }
  }

  const handleBreadcrumbClick = (index: number) => {
    const pathSegments = currentPath.split('/').filter(Boolean);
    const newPath = '/' + pathSegments.slice(0, index + 1).join('/');
    router.push(pathname + '?' + createQueryString('path', newPath));
  }

  const terminalHereParams = new URLSearchParams();
  terminalHereParams.set('selectedServer', selectedServerId || serverId);
  terminalHereParams.set('pretypecommand', `cd ${currentPath} && `);
  const terminalHereHref = `/server/commands?${terminalHereParams.toString()}`;
  const breadcrumbSegments = currentPath.split('/').filter(Boolean);

  return (
    <div className="min-h-[600px] flex flex-col relative" onContextMenu={(e) => onContextMenu(e)} ref={containerRef}>
      {isProcessing && <div className="absolute inset-0 bg-background/50 z-50 flex items-center justify-center"><Loader2 className="animate-spin" /></div>}

      {contextMenu && (
        <div
          className="fixed z-50 w-56 rounded-md border bg-popover p-1 text-popover-foreground shadow-md outline-none animate-in fade-in-0 zoom-in-95"
          style={{ top: contextMenu.y, left: contextMenu.x }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex flex-col text-sm">
            {contextMenu.type === 'item' ? (
              <>
                <Button onClick={handleCopy} className="relative flex cursor-default select-none items-center rounded-sm px-2 py-1.5 outline-none hover:bg-accent hover:text-accent-foreground">
                  <Copy className="mr-2 h-4 w-4" /> Copy
                </Button>
                <Button onClick={handleCut} className="relative flex cursor-default select-none items-center rounded-sm px-2 py-1.5 outline-none hover:bg-accent hover:text-accent-foreground">
                  <Move className="mr-2 h-4 w-4" /> Move (Cut)
                </Button>
                {selectedFiles.size === 1 && (
                  <Button onClick={handleRename} className="relative flex cursor-default select-none items-center rounded-sm px-2 py-1.5 outline-none hover:bg-accent hover:text-accent-foreground">
                    <Edit className="mr-2 h-4 w-4" /> Rename
                  </Button>
                )}
                <Button onClick={handleDownload} className="relative flex cursor-default select-none items-center rounded-sm px-2 py-1.5 outline-none hover:bg-accent hover:text-accent-foreground">
                  <Download className="mr-2 h-4 w-4" /> Download
                </Button>
                <Button onClick={handleDelete} className="relative flex cursor-default select-none items-center rounded-sm px-2 py-1.5 outline-none hover:bg-accent hover:text-accent-foreground text-red-600">
                  <Trash className="mr-2 h-4 w-4" /> Delete
                </Button>
                {selectedFiles.size === 1 && (
                  <>
                    <div className="h-px bg-border my-1" />
                    <Button onClick={handleDetails} className="relative flex cursor-default select-none items-center rounded-sm px-2 py-1.5 outline-none hover:bg-accent hover:text-accent-foreground">
                      <Info className="mr-2 h-4 w-4" /> Details
                    </Button>
                  </>
                )}
              </>
            ) : null}

            {clipboard && (
              <>
                {contextMenu.type === 'item' && <div className="h-px bg-border my-1" />}
                <Button onClick={handlePaste} className="relative flex cursor-default select-none items-center rounded-sm px-2 py-1.5 outline-none hover:bg-accent hover:text-accent-foreground">
                  <ClipboardPaste className="mr-2 h-4 w-4" /> Paste ({clipboard.op})
                </Button>
                <Button onClick={() => { setClipboard(null); setContextMenu(null); }} className="relative flex cursor-default select-none items-center rounded-sm px-2 py-1.5 outline-none hover:bg-accent hover:text-accent-foreground text-xs text-muted-foreground">
                  <X className="mr-2 h-3 w-3" /> Clear Clipboard
                </Button>
              </>
            )}

            {(contextMenu.type === 'item' || clipboard) && <div className="h-px bg-border my-1" />}

            <Button onClick={() => { setUploadDialogOpen(true); setContextMenu(null); }} className="relative flex cursor-default select-none items-center rounded-sm px-2 py-1.5 outline-none hover:bg-accent hover:text-accent-foreground">
              <UploadCloud className="mr-2 h-4 w-4" /> Upload
            </Button>
            <Button onClick={() => { handleCreateNew('folder'); setContextMenu(null); }} className="relative flex cursor-default select-none items-center rounded-sm px-2 py-1.5 outline-none hover:bg-accent hover:text-accent-foreground">
              <FolderPlus className="mr-2 h-4 w-4" /> New Folder
            </Button>
            <Button onClick={() => { handleCreateNew('file'); setContextMenu(null); }} className="relative flex cursor-default select-none items-center rounded-sm px-2 py-1.5 outline-none hover:bg-accent hover:text-accent-foreground">
              <FilePlus className="mr-2 h-4 w-4" /> New File
            </Button>

            <div className="h-px bg-border my-1" />

            <Link href={terminalHereHref} target="_blank" rel="noopener noreferrer" className="relative flex cursor-default select-none items-center rounded-sm px-2 py-1.5 outline-none hover:bg-accent hover:text-accent-foreground">
              <Terminal className="mr-2 h-4 w-4" /> Open Terminal Here
            </Link>

            <Button onClick={handleViewModeChange} className="relative flex cursor-default select-none items-center rounded-sm px-2 py-1.5 outline-none hover:bg-accent hover:text-accent-foreground">
              {viewMode === 'grid' ? (
                <><List className="mr-2 h-4 w-4" /> View as List</>
              ) : (
                <><LayoutGrid className="mr-2 h-4 w-4" /> View as Grid</>
              )}
            </Button>

            <Button onClick={handleRootModeToggle} className="relative flex cursor-default select-none items-center rounded-sm px-2 py-1.5 outline-none hover:bg-accent hover:text-accent-foreground">
              {rootMode ? (
                <><ShieldOff className="mr-2 h-4 w-4" /> Turn Root Off</>
              ) : (
                <><Shield className="mr-2 h-4 w-4" /> Turn Root On</>
              )}
            </Button>
          </div>
        </div>
      )}

      <Dialog open={!!renameState} onOpenChange={(o) => !o && setRenameState(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename Item</DialogTitle>
            <DialogDescription>
              Enter a new name for the item.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="name" className="text-right">Name</Label>
              <Input
                id="name"
                value={renameState?.newName || ''}
                onChange={(e) => setRenameState(prev => prev ? ({ ...prev, newName: e.target.value }) : null)}
                onKeyDown={(e) => e.key === 'Enter' && confirmRename()}
                className="col-span-3"
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="outlined" variant="primary" onClick={() => setRenameState(null)}>Cancel</Button>
            <Button onClick={confirmRename}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleteState} onOpenChange={(o) => !o && setDeleteState(null)}>
        <DialogContent onKeyDown={(e) => e.key === 'Enter' && confirmDelete()}>
          <DialogHeader>
            <DialogTitle>Are you sure?</DialogTitle>
            <DialogDescription>
              This will permanently delete {deleteState?.files.length} items. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="outlined" variant="primary" onClick={() => setDeleteState(null)}>Cancel</Button>
            <Button onClick={confirmDelete} className="bg-red-600 hover:bg-red-700">Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!detailsState} onOpenChange={(o) => !o && setDetailsState(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Item Details</DialogTitle></DialogHeader>
          {detailsState && (
            <div className="grid gap-2 text-sm">
              <div className="grid grid-cols-3"><span className="font-semibold text-muted-foreground">Name:</span> <span className="col-span-2 break-all font-medium">{detailsState.name}</span></div>
              <div className="grid grid-cols-3"><span className="font-semibold text-muted-foreground">Type:</span> <span className="col-span-2 capitalize">{detailsState.type}</span></div>
              <div className="grid grid-cols-3"><span className="font-semibold text-muted-foreground">Size:</span> <span className="col-span-2">{formatBytes(detailsState.size)}</span></div>
              <div className="grid grid-cols-3"><span className="font-semibold text-muted-foreground">Permissions:</span> <span className="col-span-2 font-mono">{detailsState.permissions}</span></div>
              <div className="grid grid-cols-3"><span className="font-semibold text-muted-foreground">Modified:</span> <span className="col-span-2">{detailsState.lastModified}</span></div>
              {detailsState.linkTarget && <div className="grid grid-cols-3"><span className="font-semibold text-muted-foreground">Symlink Target:</span> <span className="col-span-2 break-all">{detailsState.linkTarget}</span></div>}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {rootMode && (
        <div className="mb-4 p-3 bg-amber-500/10 border border-amber-500/20 rounded-lg flex items-center gap-2 text-sm">
          <Shield className="h-4 w-4 text-amber-500" />
          <span className="font-medium text-amber-600 dark:text-amber-400">Root Mode Active</span>
          <span className="text-muted-foreground">- All file operations will use sudo</span>
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground p-1">
        <span className="font-semibold text-foreground">Path:</span>
        <Button
          onClick={() => router.push(pathname + '?' + createQueryString('path', '/'))}
          className="hover:underline hover:text-primary transition-colors"
        >
          root
        </Button>
        {breadcrumbSegments.map((segment, index) => (
          <React.Fragment key={segment}>
            <span className="text-muted-foreground/40">&gt;</span>
            <Button
              onClick={() => handleBreadcrumbClick(index)}
              className="hover:underline hover:text-primary transition-colors"
            >
              {segment}
            </Button>
          </React.Fragment>
        ))}
      </div>

      <div className="flex-1" onClick={() => setSelectedFiles(new Set())}>
        {isLoading ? (
          <div className={viewMode === 'grid' ? 'grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-4 pb-20' : 'grid grid-cols-1 gap-4 pb-20'}>
            {Array.from({ length: 10 }).map((_, i) => (
              <Card key={i} className={viewMode === 'grid' ? 'min-h-[120px]' : ''}>
                <CardContent className={viewMode === 'grid' ? 'p-4 flex flex-col items-start gap-3' : 'p-3 flex flex-row items-center gap-3'}>
                  {viewMode === 'grid' ? (
                    <>
                      <Skeleton className="h-10 w-10 rounded-md" />
                      <div className="w-full space-y-2">
                        <Skeleton className="h-4 w-3/4" />
                        <Skeleton className="h-3 w-1/2" />
                      </div>
                    </>
                  ) : (
                    <>
                      <Skeleton className="h-5 w-5 rounded-md flex-shrink-0" />
                      <div className="flex-1 min-w-0 space-y-2">
                        <Skeleton className="h-4 w-3/4" />
                        <Skeleton className="h-3 w-1/2" />
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <div className={viewMode === 'grid' ? 'grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-4 pb-20' : 'grid grid-cols-1 gap-4 pb-20'}>
            {newItemState && (
              <Card className="cursor-pointer transition-all hover:border-primary-900 group relative border-primary-950/20 bg-accent/20">
                <CardContent className={viewMode === 'grid' ? 'p-4 flex flex-col items-start gap-3' : 'p-3 flex flex-row items-center gap-3'}>
                  {viewMode === 'grid' ? (
                    <>
                      <div className="p-2 bg-background rounded-md border shadow-sm">
                        {newItemState.type === 'folder' ? (
                          <FolderIcon className="h-6 w-6 text-primary" />
                        ) : (
                          <FileIcon className="h-6 w-6 text-muted-foreground" />
                        )}
                      </div>
                      <div className="w-full space-y-1">
                        {newItemState.isCreating ? (
                          <>
                            <p className="font-medium text-sm truncate w-full">New {newItemState.type}</p>
                            <div className="flex justify-between items-center text-xs text-muted-foreground">
                              <span className="text-primary flex items-center gap-1.5 font-medium animate-pulse">
                                <Loader2 className="h-3 w-3 animate-spin" /> Creating...
                              </span>
                            </div>
                          </>
                        ) : (
                          <>
                            <Input
                              autoFocus
                              placeholder=""
                              onKeyDown={handleCreateSubmit}
                              onBlur={handleCreateSubmit}
                              className="font-medium text-sm h-auto p-0 border-0 shadow-none focus-visible:ring-0 bg-transparent"
                            />
                            <div className="flex justify-between items-center text-xs text-muted-foreground">
                              <span>{newItemState.type === 'folder' ? 'Folder' : 'File'}</span>
                            </div>
                          </>
                        )}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex-shrink-0">
                        {newItemState.type === 'folder' ? (
                          <FolderIcon className="h-5 w-5 text-primary" />
                        ) : (
                          <FileIcon className="h-5 w-5 text-muted-foreground" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        {newItemState.isCreating ? (
                          <>
                            <p className="font-medium text-sm truncate">New {newItemState.type}</p>
                            <div className="text-xs text-muted-foreground">
                              <span className="text-primary flex items-center gap-1.5 font-medium animate-pulse">
                                <Loader2 className="h-3 w-3 animate-spin" /> Creating...
                              </span>
                            </div>
                          </>
                        ) : (
                          <>
                            <Input
                              autoFocus
                              placeholder=""
                              onKeyDown={handleCreateSubmit}
                              onBlur={handleCreateSubmit}
                              className="font-medium text-sm h-auto p-0 border-0 shadow-none focus-visible:ring-0 bg-transparent mb-1"
                            />
                            <div className="text-xs text-muted-foreground">
                              <span>{newItemState.type === 'folder' ? 'Folder' : 'File'}</span>
                            </div>
                          </>
                        )}
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            )}

            {uploadQueue.map((item, index) => (
              <Card key={`upload-${index}`} className="relative overflow-hidden border-primary-950/20 bg-accent/20">
                <CardContent className="p-4 flex flex-col gap-3">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-background rounded-md border shadow-sm">
                      <Loader2 className="h-6 w-6 text-primary animate-spin" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm truncate" title={item.name}>{item.name}</p>
                      <p className="text-xs text-muted-foreground">Uploading...</p>
                    </div>
                  </div>
                  <Progress value={item.progress} className="h-2" />
                </CardContent>
              </Card>
            ))}

            {files.map((item, index) => {
              const isSelected = selectedFiles.has(item.name);
              const isDeleting = deletingFiles.has(item.name);

              return (
                <Card
                  key={index}
                  onClick={(e) => !isDeleting && handleItemClick(e, item)}
                  onContextMenu={(e) => !isDeleting && onContextMenu(e, item)}
                  className={`cursor-pointer transition-all hover:border-primary-900 group relative
                            ${item.type === 'directory' ? 'border-primary-950/20' : ''}
                            ${isSelected ? 'ring-2 ring-primary-950 border-transparent' : ''}
                            ${isDeleting ? 'opacity-60 bg-muted/20' : ''}
                        `}
                >
                  <CardContent className={viewMode === 'grid' ? 'p-4 flex flex-col items-start gap-3' : 'p-3 flex flex-row items-center gap-3'}>
                    {viewMode === 'grid' ? (
                      <>
                        <div className="p-2 bg-background rounded-md border shadow-sm">
                          {item.type === 'directory' && <FolderIcon className="h-6 w-6 text-primary" />}
                          {item.type === 'file' && <FileIcon className="h-6 w-6 text-muted-foreground" />}
                          {item.type === 'symlink' && <FileSymlink className="h-6 w-6 text-accent" />}
                        </div>
                        <div className="w-full space-y-1">
                          <p className="font-medium text-sm truncate w-full" title={item.name}>
                            {item.name}
                          </p>
                          <div className="flex justify-between items-center text-xs text-muted-foreground">
                            {isDeleting ? (
                              <span className="text-destructive flex items-center gap-1.5 font-medium animate-pulse">
                                <Loader2 className="h-3 w-3 animate-spin" /> Deleting...
                              </span>
                            ) : (
                              <span>{item.type === 'file' ? formatBytes(item.size) : 'Folder'}</span>
                            )}
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="flex-shrink-0">
                          {item.type === 'directory' && <FolderIcon className="h-5 w-5 text-primary" />}
                          {item.type === 'file' && <FileIcon className="h-5 w-5 text-muted-foreground" />}
                          {item.type === 'symlink' && <FileSymlink className="h-5 w-5 text-accent" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm truncate" title={item.name}>
                            {item.name}
                          </p>
                          <div className="text-xs text-muted-foreground">
                            {isDeleting ? (
                              <span className="text-destructive flex items-center gap-1.5 font-medium animate-pulse">
                                <Loader2 className="h-3 w-3 animate-spin" /> Deleting...
                              </span>
                            ) : (
                              <span>{item.type === 'file' ? formatBytes(item.size) : 'Folder'}</span>
                            )}
                          </div>
                        </div>
                      </>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={uploadDialogOpen} onOpenChange={setUploadDialogOpen}>
        <DialogContent className="sm:max-w-4xl h-[60vh] flex flex-col gap-0 p-0 overflow-hidden">
          <div className="px-6 py-4 border-b">
            <DialogTitle className="break-all">
              {uploadType ? `Upload ${uploadType === 'file' ? 'Files' : 'Folder'}` : `Upload to ${currentPath === '/' ? 'Root' : currentPath}`}
            </DialogTitle>
            <DialogDescription>
              {uploadType ? "Drag and drop or click to select." : "Choose upload type."}
            </DialogDescription>
          </div>

          <div className="flex-1 flex flex-col items-center justify-center p-8 bg-muted/5">
            {!uploadType ? (
              <div className="flex flex-col sm:flex-row gap-6 w-full max-w-2xl justify-center items-center h-full">
                <Button
                  type="outlined" variant="primary"
                  className="h-40 w-40 flex flex-col gap-4 border-2 hover:border-primary-900/50 hover:bg-accent transition-all rounded-xl"
                  onClick={() => setUploadType('file')}
                >
                  <FileIcon className="h-10 w-10 text-muted-foreground" />
                  <span className="text-lg font-medium">Upload Files</span>
                </Button>
                <div className="text-muted-foreground font-medium">- OR -</div>
                <Button
                  type="outlined" variant="primary"
                  className="h-40 w-40 flex flex-col gap-4 border-2 hover:border-primary-900/50 hover:bg-accent transition-all rounded-xl"
                  onClick={() => setUploadType('folder')}
                >
                  <FolderUp className="h-10 w-10 text-muted-foreground" />
                  <span className="text-lg font-medium">Upload Folder</span>
                </Button>
              </div>
            ) : (
              <div
                className="w-full h-full border-2 border-dashed rounded-xl flex flex-col items-center justify-center gap-6 p-8 transition-all hover:bg-muted/10 cursor-pointer animate-in fade-in-50 zoom-in-95"
                onClick={() => {
                  if (uploadType === 'file') fileInputRef.current?.click();
                  else folderInputRef.current?.click();
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                    const fileIO = { target: { files: e.dataTransfer.files } } as any;
                    if (uploadType === 'file') handleFileUpload(fileIO);
                    else handleFolderUpload(fileIO);
                  }
                }}
              >
                <div className="bg-primary/10 p-6 rounded-full shadow-sm animate-bounce">
                  <UploadCloud className="h-12 w-12 text-primary" />
                </div>
                <div className="text-center space-y-2">
                  <h3 className="text-2xl font-semibold">Drop {uploadType === 'file' ? 'files' : 'folder'} here</h3>
                  <p className="text-muted-foreground text-base">or click to open explorer</p>
                </div>
                <Button type="ghost" variant="primary" size="sm" onClick={(e) => { e.stopPropagation(); setUploadType(null); }}>Back to selection</Button>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <input type="file" ref={fileInputRef} onChange={(e) => { handleFileUpload(e); setUploadDialogOpen(false); }} className="hidden" multiple={true} />
      {/* @ts-ignore */}
      <input type="file" ref={folderInputRef} onChange={(e) => { handleFolderUpload(e); setUploadDialogOpen(false); }} className="hidden" multiple={true} webkitdirectory="" />
    </div>
  );
}

export default function FilesPage() {
  const selectedServerId = useSelectedServerId();
  const serverName = useServerName();
  const [serverId, setServerId] = useState<string | null>(null);
  const [serverReady, setServerReady] = useState(false);

  useEffect(() => {
    document.title = 'File Manager, Neup.Cloud';
  }, []);

  useEffect(() => {
    setServerId(selectedServerId);
    setServerReady(true);
  }, [selectedServerId]);

  if (!serverReady) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        <span className="ml-2 text-muted-foreground">Loading server selection...</span>
      </div>
    );
  }

  return (
    <div className="grid gap-6">
      <PageTitle
        title="File Manager"
        description="Browse and manage system files"
        serverName={serverName}
      />

      {!serverId ? (
        <Card className="text-center p-8">
          <Server className="mx-auto h-12 w-12 text-muted-foreground" />
          <h3 className="mt-4 text-lg font-medium">No Server Selected</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Please go to the servers page and select a server to manage.
          </p>
          <LinkButton className="mt-4" href="/servers">
            Go to Servers
          </LinkButton>
        </Card>
      ) : (
        <ServerFilesBrowser serverId={serverId} />
      )}
    </div>
  );
}
