'use client';

import { useEffect, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useWebRTC } from '@/hooks/useWebRTC';
import { useStore } from '@/store/store';
import { extractRoomId, isValidUUID } from '@/lib/utils';
import { RoomView } from '@/components/views/RoomView';

export default function RoomPage() {
  const params = useParams();
  const router = useRouter();
  const roomId = params.id as string;
  const normalizedRoomId = extractRoomId(roomId) || roomId.toUpperCase();
  const hasConnectedRef = useRef(false);
  
  const { shareFile, requestFile, cancelFileDownload, sendChat, cleanup, connect, retryConnection, copyTextFile } = useWebRTC();
  const currentRoom = useStore((s) => s.currentRoom);
  const status = useStore((s) => s.status);
  
  // Join room when component mounts or roomId changes
  useEffect(() => {
    // Validate room code
    if (!/^[A-Z0-9]{6}$/.test(normalizedRoomId) && !isValidUUID(normalizedRoomId)) {
      console.error('Invalid room code:', normalizedRoomId);
      router.push('/app');
      return;
    }
    
    // Prevent duplicate connections - only connect once per room
    if (hasConnectedRef.current && currentRoom?.id === normalizedRoomId) {
      return;
    }
    
    // If we're already connecting to this room, don't start another connection
    if (status === 'connecting' && currentRoom?.id === normalizedRoomId) {
      return;
    }
    
    // If we're in a different room, clean up first
    if (currentRoom && currentRoom.id !== normalizedRoomId) {
      cleanup();
    }
    
    // Check if this is a create request
    const searchParams = new URLSearchParams(window.location.search);
    const isCreate = searchParams.get('create') === 'true';
    
    console.log('Joining room from URL:', normalizedRoomId, isCreate ? '(creating)' : '(joining)');
    
    // Clean URL after reading the create flag
    if (isCreate) {
      const basePath = process.env.NEXT_PUBLIC_BASE_PATH || '';
      window.history.replaceState({}, '', `${basePath}/room/${normalizedRoomId}`);
    }
    
    hasConnectedRef.current = true;
    connect(normalizedRoomId, isCreate);
    
    // Cleanup on unmount or room change
    return () => {
      if (currentRoom?.id !== normalizedRoomId) {
        cleanup();
        hasConnectedRef.current = false;
      }
    };
  }, [normalizedRoomId]); // Only depend on roomId, not currentRoom or status

  // Inject pending share files (from PWA share_target) into Outbox when room is ready
  useEffect(() => {
    if (!currentRoom || currentRoom.id !== normalizedRoomId) return;
    const store = useStore.getState();
    const pending = store.pendingShareFiles;
    if (pending.length === 0) return;
    pending.forEach((file) => shareFile(file));
    store.clearPendingShareFiles();
  }, [currentRoom?.id, normalizedRoomId, shareFile]);

  // Leave room
  const leaveRoom = () => {
    cleanup();
    hasConnectedRef.current = false;
    useStore.getState().leaveRoom();
    router.push('/app');
  };

  // Show connecting state
  const isConnecting = !currentRoom || currentRoom.id !== normalizedRoomId || status === 'connecting';
  const hasError = status === 'error';
  const errorMessage = useStore((s) => s.error);

  if (isConnecting) {
    return (
      <div className="page-shell flex items-center justify-center">
        <div className="text-center">
          {hasError ? (
            <>
              <div className="w-12 h-12 rounded-full bg-red-500/10 flex items-center justify-center mx-auto mb-4">
                <svg className="w-6 h-6 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <p className="text-red-400 mb-2">{errorMessage || 'Connection failed'}</p>
              <button 
                onClick={() => connect(normalizedRoomId, false)}
                className="text-teal-400 hover:text-teal-300 text-sm underline"
              >
                Retry Connection
              </button>
            </>
          ) : (
            <>
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-teal-400 mx-auto mb-4"></div>
              <p className="text-slate-400">Connecting to room...</p>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <main className="page-shell overflow-hidden w-full max-w-2xl mx-auto min-h-dvh">
      <div className="page-glow" />

      <div className="relative z-10">
        <RoomView
          onLeaveRoom={leaveRoom}
          onShareFile={shareFile}
          onRequestFile={requestFile}
          onCancelDownload={cancelFileDownload}
          onSendChat={sendChat}
          onRetryConnection={retryConnection}
          onCopyTextFile={copyTextFile}
        />
      </div>
    </main>
  );
}
