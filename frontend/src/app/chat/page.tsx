'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import ChatInterface from '@/app/components/ChatInterface';

export default function ChatPage() {
  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace('/');
    }
  }, [isAuthenticated, isLoading, router]);

  if (isLoading) {
    return (
      <main className="min-h-screen w-full flex items-center justify-center" style={{ backgroundColor: 'rgb(238, 237, 228)' }}>
        <div className="text-gray-400 text-sm animate-pulse font-serif" style={{ fontStyle: 'italic' }}>Loading…</div>
      </main>
    );
  }

  if (!isAuthenticated) return null;

  return <ChatInterface onClose={() => router.push('/')} />;
}
