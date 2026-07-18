'use client';

import { useState } from 'react';
import OceanBackground from './OceanBackground';
import HeroNav from './HeroNav';
import HeroCenterContent from './HeroCenterContent';

import AuthModal from './AuthModal';
import ChatInterface from './ChatInterface';
import Dashboard from './Dashboard';
import { useAuth } from '@/context/AuthContext';

export default function HeroSection() {
  const { isAuthenticated, signOut } = useAuth();
  const [authModal, setAuthModal] = useState<'login' | 'signup' | null>(null);
  const [showChat, setShowChat] = useState(false);
  const [showDashboard, setShowDashboard] = useState(false);
  const [chatInitialMessage, setChatInitialMessage] = useState<string | undefined>();
  const [chatInitialConversationId, setChatInitialConversationId] = useState<string | undefined>();
  // Message to send once user logs in from the prompt gate
  const [pendingMessage, setPendingMessage] = useState<string | undefined>();

  const handleOpenChat = (initialMessage?: string) => {
    if (!isAuthenticated) {
      // Gate: save message, open login
      if (initialMessage) setPendingMessage(initialMessage);
      setAuthModal('login');
      return;
    }
    setChatInitialMessage(initialMessage);
    setShowChat(true);
  };

  const handleAuthClose = () => {
    setAuthModal(null);
    // If user just logged in and had a pending message, open chat
    // (isAuthenticated updates after close via context, so we handle in AuthModal's onSuccess)
  };

  const handleAuthSuccess = () => {
    setAuthModal(null);
    if (pendingMessage) {
      setChatInitialMessage(pendingMessage);
      setPendingMessage(undefined);
    }
    setShowChat(true);
  };

  const handleCloseChat = () => {
    setShowChat(false);
    setChatInitialMessage(undefined);
    setChatInitialConversationId(undefined);
  };

  const handleOpenConversationFromHistory = (conversationId: string) => {
    setChatInitialConversationId(conversationId);
    setChatInitialMessage(undefined);
    setShowDashboard(false);
    setShowChat(true);
  };

  return (
    <>
      <OceanBackground />

      <section className="relative h-screen overflow-hidden text-sea-dark" style={{ zIndex: 1 }}>
        <HeroNav
          onLogin={() => setAuthModal('login')}
          onSignup={() => setAuthModal('signup')}
          onSignOut={isAuthenticated ? () => { signOut(); } : undefined}
          onDashboard={isAuthenticated ? () => setShowDashboard(true) : undefined}
          isAuthenticated={isAuthenticated}
        />

        <div className="relative z-10 flex-1 flex items-center justify-center px-4 h-[calc(100%-120px)]">
          <HeroCenterContent onOpenChat={handleOpenChat} />
        </div>


      </section>

      {authModal && (
        <AuthModal
          mode={authModal}
          onClose={handleAuthClose}
          onSuccess={handleAuthSuccess}
        />
      )}

      {showChat && (
        <ChatInterface
          onClose={handleCloseChat}
          initialMessage={chatInitialMessage}
          initialConversationId={chatInitialConversationId}
        />
      )}

      {showDashboard && (
        <Dashboard
          onClose={() => setShowDashboard(false)}
          onOpenConversation={handleOpenConversationFromHistory}
        />
      )}
    </>
  );
}
