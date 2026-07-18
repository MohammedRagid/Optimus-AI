"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
    ArrowUpIcon, Paperclip, CreditCard, Wrench, Package, RotateCcw,
    ShoppingBag, BookOpen, KeyRound, UserCheck, Menu, MessageSquarePlus,
    LayoutDashboard, BookMarked, Settings, User, LogOut, Sparkles, X,
    Mail, Loader2, ArrowLeft, Bot, RefreshCw, Trash2, MessageSquare, ChevronLeft,
    Copy, Check, ThumbsUp, ThumbsDown, AlertTriangle,
} from "lucide-react";
import {
    sendLoginOtp, verifyLoginOtp, sendSignupOtp, verifySignupOtp, saveSession,
    sendChatMessage, ChatMessage, AgentLabel,
    listConversations, getConversation, deleteConversation,
    ConversationSummary, isAdmin, submitFeedback,
} from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useRouter } from "next/navigation";
import DashboardPanel from "@/components/panels/DashboardPanel";
import KBPanel from "@/components/panels/KBPanel";
import SettingsPanel from "@/components/panels/SettingsPanel";
import AccountPanel from "@/components/panels/AccountPanel";

interface AutoResizeProps { minHeight: number; maxHeight?: number; }

function useAutoResizeTextarea({ minHeight, maxHeight }: AutoResizeProps) {
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const adjustHeight = useCallback((reset?: boolean) => {
        const textarea = textareaRef.current;
        if (!textarea) return;
        if (reset) { textarea.style.height = `${minHeight}px`; return; }
        textarea.style.height = `${minHeight}px`;
        const newHeight = Math.max(minHeight, Math.min(textarea.scrollHeight, maxHeight ?? Infinity));
        textarea.style.height = `${newHeight}px`;
    }, [minHeight, maxHeight]);
    useEffect(() => { if (textareaRef.current) textareaRef.current.style.height = `${minHeight}px`; }, [minHeight]);
    return { textareaRef, adjustHeight };
}

const quickActions = [
    { icon: <CreditCard className="w-5 h-5" />, label: "Billing Issues", description: "Payment failures, invoices, subscriptions and more", color: "text-green-400", prompt: "I need help with a billing issue." },
    { icon: <Wrench className="w-5 h-5" />, label: "Technical Support", description: "Login issues, errors, installation help", color: "text-orange-400", prompt: "I need technical support." },
    { icon: <Package className="w-5 h-5" />, label: "Order Tracking", description: "Track orders, shipping status, delivery info", color: "text-orange-400", prompt: "I want to track my order." },
    { icon: <RotateCcw className="w-5 h-5" />, label: "Refund Request", description: "Request refunds, return policy, cancellations", color: "text-blue-400", prompt: "I'd like to request a refund." },
    { icon: <ShoppingBag className="w-5 h-5" />, label: "Product Information", description: "Features, pricing, plans, comparisons", color: "text-pink-400", prompt: "Can you tell me about your products and pricing?" },
    { icon: <BookOpen className="w-5 h-5" />, label: "General FAQ", description: "Policies, terms, shipping, warranty and more", color: "text-blue-300", prompt: "I have a general question about your policies." },
    { icon: <KeyRound className="w-5 h-5" />, label: "Account Access", description: "Password reset, account recovery, access issues", color: "text-blue-400", prompt: "I'm having trouble accessing my account." },
    { icon: <UserCheck className="w-5 h-5" />, label: "Contact Human Support", description: "Speak with a human agent for further assistance", color: "text-yellow-400", prompt: "I'd like to speak with a human support agent." },
];

function OptimusAILogo() {
    return (
        <svg width="32" height="32" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <polygon points="16,2 28,9 28,23 16,30 4,23 4,9" stroke="#a855f7" strokeWidth="2" fill="none" />
            <circle cx="16" cy="16" r="3" fill="#a855f7" />
            <line x1="16" y1="2" x2="16" y2="13" stroke="#a855f7" strokeWidth="1.5" />
            <line x1="16" y1="19" x2="16" y2="30" stroke="#a855f7" strokeWidth="1.5" />
            <line x1="4" y1="9" x2="13" y2="14" stroke="#a855f7" strokeWidth="1.5" />
            <line x1="19" y1="18" x2="28" y2="23" stroke="#a855f7" strokeWidth="1.5" />
            <line x1="28" y1="9" x2="19" y2="14" stroke="#a855f7" strokeWidth="1.5" />
            <line x1="13" y1="18" x2="4" y2="23" stroke="#a855f7" strokeWidth="1.5" />
        </svg>
    );
}

const OTP_LENGTH = 6;
const RESEND_COOLDOWN = 60;

interface AuthModalProps {
    mode: "login" | "signup";
    onClose: () => void;
    onSwitch: (mode: "login" | "signup") => void;
}

function AuthModal({ mode, onClose, onSwitch }: AuthModalProps) {
    const router = useRouter();
    const [step, setStep] = useState<"email" | "otp">("email");
    const [email, setEmail] = useState("");
    const [agreed, setAgreed] = useState(false);
    const [otpDigits, setOtpDigits] = useState<string[]>(Array(OTP_LENGTH).fill(""));
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [cooldown, setCooldown] = useState(0);
    const otpRefs = useRef<(HTMLInputElement | null)[]>([]);

    const isLogin = mode === "login";
    const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    const canSubmit = isValidEmail && (isLogin || agreed) && !isSubmitting;

    useEffect(() => {
        setStep("email"); setEmail(""); setAgreed(false);
        setOtpDigits(Array(OTP_LENGTH).fill("")); setError(null);
    }, [mode]);

    useEffect(() => {
        if (cooldown <= 0) return;
        const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
        return () => clearTimeout(t);
    }, [cooldown]);

    const handleSendOtp = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!canSubmit) return;
        setError(null); setIsSubmitting(true);
        try {
            isLogin ? await sendLoginOtp(email) : await sendSignupOtp(email);
            setStep("otp"); setCooldown(RESEND_COOLDOWN);
            setOtpDigits(Array(OTP_LENGTH).fill(""));
            setTimeout(() => otpRefs.current[0]?.focus(), 50);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Could not send code. Try again.");
        } finally { setIsSubmitting(false); }
    };

    const handleResend = async () => {
        if (cooldown > 0 || isSubmitting) return;
        setError(null); setIsSubmitting(true);
        try {
            isLogin ? await sendLoginOtp(email) : await sendSignupOtp(email);
            setCooldown(RESEND_COOLDOWN);
            setOtpDigits(Array(OTP_LENGTH).fill(""));
            otpRefs.current[0]?.focus();
        } catch (err) {
            setError(err instanceof Error ? err.message : "Could not resend code.");
        } finally { setIsSubmitting(false); }
    };

    const { refreshSession } = useAuth();

    const submitOtp = async (code: string) => {
        setError(null); setIsSubmitting(true);
        try {
            const result = isLogin
                ? await verifyLoginOtp(email, code)
                : await verifySignupOtp(email, code);
            saveSession(result); refreshSession(); onClose(); router.push("/chat");
        } catch (err) {
            setError(err instanceof Error ? err.message : "Code incorrect or expired.");
            setOtpDigits(Array(OTP_LENGTH).fill(""));
            setTimeout(() => otpRefs.current[0]?.focus(), 50);
        } finally { setIsSubmitting(false); }
    };

    const handleOtpChange = (index: number, value: string) => {
        const digit = value.replace(/\D/g, "").slice(-1);
        const next = [...otpDigits]; next[index] = digit; setOtpDigits(next);
        if (digit && index < OTP_LENGTH - 1) otpRefs.current[index + 1]?.focus();
        if (next.every((d) => d !== "")) void submitOtp(next.join(""));
    };

    const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "Backspace" && !otpDigits[index] && index > 0) otpRefs.current[index - 1]?.focus();
    };

    const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
        const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, OTP_LENGTH);
        if (!pasted) return;
        e.preventDefault();
        const next = Array(OTP_LENGTH).fill("");
        pasted.split("").forEach((d, i) => (next[i] = d));
        setOtpDigits(next);
        if (pasted.length === OTP_LENGTH) void submitOtp(pasted);
        else otpRefs.current[pasted.length]?.focus();
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
            <div className="relative z-10 w-full max-w-[860px] rounded-2xl overflow-hidden shadow-2xl flex" style={{ minHeight: "520px" }}>
                <div className="hidden sm:block w-[45%] flex-shrink-0 bg-cover bg-center relative" style={{ backgroundImage: "url('https://pub-940ccf6255b54fa799a9b01050e6c227.r2.dev/ruixen_moon_2.png')" }}>
                    <div className="absolute inset-0 bg-black/20" />
                </div>
                <div className="flex-1 bg-[#0d0d1f] flex flex-col px-10 py-10 relative">
                    <button onClick={onClose} className="absolute top-4 right-4 text-neutral-400 hover:text-white transition-colors"><X className="w-5 h-5" /></button>
                    <div className="flex items-center gap-2 mb-6"><OptimusAILogo /><span className="text-white font-semibold text-base">OptimusAI</span></div>
                    {step === "email" ? (
                        <>
                            <div className="mb-6">
                                {isLogin ? (
                                    <h2 className="text-3xl font-bold text-white leading-tight">Welcome <span className="text-purple-400">back</span></h2>
                                ) : (
                                    <h2 className="text-3xl font-bold text-white leading-tight">Create <span className="text-purple-400">your account</span></h2>
                                )}
                                <p className="mt-2 text-neutral-400 text-sm">{isLogin ? "Sign in to continue to your account" : "Let's get started with your account"}</p>
                            </div>
                            <form onSubmit={handleSendOtp} className="flex flex-col flex-1">
                                <div className="mb-4">
                                    <label className="block text-neutral-300 text-sm mb-2">Work or personal email</label>
                                    <div className="relative">
                                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                                        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Enter your email address"
                                            className="w-full bg-transparent border border-neutral-600 rounded-lg pl-10 pr-4 py-2.5 text-white text-sm placeholder:text-neutral-500 focus:outline-none focus:border-purple-500 transition-colors" />
                                    </div>
                                </div>
                                {!isLogin && (
                                    <div className="flex items-start gap-2 mb-4">
                                        <input type="checkbox" id="terms" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 w-4 h-4 accent-purple-500 cursor-pointer flex-shrink-0" />
                                        <label htmlFor="terms" className="text-neutral-400 text-sm cursor-pointer leading-snug">
                                            I agree to the <span className="text-purple-400 hover:underline cursor-pointer">Terms</span> and <span className="text-purple-400 hover:underline cursor-pointer">Privacy Policy</span>.
                                        </label>
                                    </div>
                                )}
                                {error && <p className="mb-3 text-red-400 text-sm">{error}</p>}
                                <button type="submit" disabled={!canSubmit}
                                    className={cn("w-full flex items-center justify-center gap-2 font-semibold rounded-lg px-5 py-3 transition-colors text-sm mt-auto",
                                        canSubmit ? "bg-purple-600 hover:bg-purple-700 text-white cursor-pointer" : "bg-purple-900/40 text-purple-400/60 cursor-not-allowed")}>
                                    {isSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" /> Sending code…</> : (isLogin ? "Continue" : "Create account")}
                                </button>
                            </form>
                            <p className="mt-5 text-center text-neutral-400 text-sm">
                                {isLogin ? (<>Don&apos;t have an account? <button onClick={() => onSwitch("signup")} className="text-purple-400 hover:underline">Sign up</button></>) : (<>Already have an account? <button onClick={() => onSwitch("login")} className="text-purple-400 hover:underline">Sign in</button></>)}
                            </p>
                        </>
                    ) : (
                        <>
                            <div className="mb-6">
                                <h2 className="text-3xl font-bold text-white leading-tight">Check your <span className="text-purple-400">email</span></h2>
                                <p className="mt-2 text-neutral-400 text-sm">We sent a 6-digit code to <span className="text-white font-medium">{email}</span></p>
                            </div>
                            <div className="flex gap-2 mb-4">
                                {otpDigits.map((digit, i) => (
                                    <input key={i} ref={(el) => { otpRefs.current[i] = el; }} type="text" inputMode="numeric" maxLength={1} value={digit} autoFocus={i === 0}
                                        onChange={(e) => handleOtpChange(i, e.target.value)} onKeyDown={(e) => handleOtpKeyDown(i, e)}
                                        onPaste={i === 0 ? handleOtpPaste : undefined} disabled={isSubmitting}
                                        className="w-12 h-14 text-center text-xl font-bold bg-transparent border border-neutral-600 rounded-lg text-white focus:outline-none focus:border-purple-500 transition-colors disabled:opacity-50" />
                                ))}
                            </div>
                            {error && <p className="mb-3 text-red-400 text-sm">{error}</p>}
                            {isSubmitting && (<div className="flex items-center gap-2 text-purple-400 text-sm mb-3"><Loader2 className="w-4 h-4 animate-spin" /> Verifying…</div>)}
                            <p className="text-neutral-400 text-sm">
                                {cooldown > 0 ? <span>Resend code in {cooldown}s</span> : (
                                    <button onClick={handleResend} disabled={isSubmitting} className="text-purple-400 hover:underline disabled:opacity-50">Resend code</button>
                                )}
                            </p>
                            <button onClick={() => { setStep("email"); setError(null); }} className="mt-3 flex items-center gap-1 text-neutral-500 hover:text-neutral-300 text-sm transition-colors">
                                <ArrowLeft className="w-3 h-3" /> Use a different email
                            </button>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}

// ─── Chat bubble components ───────────────────────────────────────────────────

function UserBubble({ content }: { content: string }) {
    return (
        <div className="flex justify-end mb-4">
            <div className="max-w-[75%] bg-purple-600 text-white rounded-2xl rounded-tr-sm px-4 py-3 text-sm leading-relaxed shadow-lg">
                {content}
            </div>
        </div>
    );
}

const AGENT_META: Record<AgentLabel, { label: string; color: string; bg: string }> = {
    billing:      { label: "Billing",           color: "text-green-400",  bg: "bg-green-900/30 border-green-800/50" },
    technical:    { label: "Technical Support", color: "text-orange-400", bg: "bg-orange-900/30 border-orange-800/50" },
    product:      { label: "Product Info",      color: "text-pink-400",   bg: "bg-pink-900/30 border-pink-800/50" },
    complaint:    { label: "Customer Care",     color: "text-yellow-400", bg: "bg-yellow-900/30 border-yellow-800/50" },
    escalation:   { label: "Escalation",        color: "text-red-400",    bg: "bg-red-900/30 border-red-800/50" },
    out_of_scope: { label: "Out of Scope",      color: "text-neutral-400",bg: "bg-neutral-900/30 border-neutral-700" },
};

function AgentBadge({ agent }: { agent: AgentLabel }) {
    const meta = AGENT_META[agent] ?? AGENT_META.technical;
    return (
        <span className={cn("inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border mb-1.5", meta.bg, meta.color)}>
            <Bot className="w-2.5 h-2.5" />
            {meta.label}
        </span>
    );
}

function AiBubble({ content, isLoading, agent, showActions, conversationId, token, onEscalate }: {
    content?: string;
    isLoading?: boolean;
    agent?: AgentLabel;
    showActions?: boolean;
    conversationId?: string | null;
    token?: string | null;
    onEscalate?: () => void;
}) {
    const [copied, setCopied] = useState(false);
    const [csatState, setCsatState] = useState<"idle" | "liked" | "disliked" | "escalation_prompt" | "escalated">("idle");

    const handleCopy = () => {
        if (!content) return;
        navigator.clipboard.writeText(content).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        });
    };

    const handleFeedback = async (type: "helpful" | "not_helpful") => {
        await submitFeedback(type, conversationId ?? null, token ?? null);
        if (type === "helpful") {
            setCsatState("liked");
        } else {
            setCsatState("escalation_prompt");
        }
    };

    const handleEscalateYes = () => {
        setCsatState("escalated");
        onEscalate?.();
    };

    return (
        <div className="flex items-start gap-3 mb-1 group/bubble">
            <div className="w-8 h-8 rounded-full bg-purple-900/60 border border-purple-700 flex items-center justify-center flex-shrink-0 mt-0.5">
                <Bot className="w-4 h-4 text-purple-400" />
            </div>
            <div className="max-w-[75%] flex flex-col">
                {agent && !isLoading && <AgentBadge agent={agent} />}
                <div className="bg-black/50 border border-neutral-700 text-neutral-100 rounded-2xl rounded-tl-sm px-4 py-3 text-sm leading-relaxed shadow-lg">
                    {isLoading ? (
                        <span className="flex items-center gap-2 text-neutral-400">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Thinking…
                        </span>
                    ) : (
                        <span className="whitespace-pre-wrap">{content}</span>
                    )}
                </div>

                {/* Inline action row — copy + feedback icons */}
                {!isLoading && content && (
                    <div className="flex items-center gap-1 mt-1 ml-1">
                        {/* Copy */}
                        <button
                            onClick={handleCopy}
                            title={copied ? "Copied!" : "Copy"}
                            className="flex items-center gap-1 px-1.5 py-0.5 rounded-md text-neutral-600 hover:text-neutral-300 hover:bg-white/[0.05] transition-all "
                        >
                            {copied
                                ? <><Check className="w-3.5 h-3.5 text-emerald-400" /><span className="text-[11px] text-emerald-400">Copied</span></>
                                : <Copy className="w-3.5 h-3.5" />}
                        </button>

                        {/* Feedback — only on the last AI message */}
                        {showActions && csatState === "idle" && (
                            <>
                                <span className="text-neutral-800 text-xs select-none transition-opacity">·</span>
                                <button
                                    onClick={() => handleFeedback("helpful")}
                                    title="Helpful"
                                    className="p-1 rounded-md text-neutral-600 hover:text-emerald-400 hover:bg-white/[0.05] transition-all "
                                >
                                    <ThumbsUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                    onClick={() => handleFeedback("not_helpful")}
                                    title="Not helpful"
                                    className="p-1 rounded-md text-neutral-600 hover:text-red-400 hover:bg-white/[0.05] transition-all "
                                >
                                    <ThumbsDown className="w-3.5 h-3.5" />
                                </button>
                            </>
                        )}

                        {/* Post-feedback confirmations */}
                        {showActions && csatState === "liked" && (
                            <span className="text-[11px] text-emerald-400 flex items-center gap-1 opacity-70 ml-1">
                                <Check className="w-3 h-3" /> Thanks!
                            </span>
                        )}
                        {showActions && csatState === "escalated" && (
                            <span className="text-[11px] text-purple-400 flex items-center gap-1 opacity-70 ml-1">
                                <Check className="w-3 h-3" /> Escalating…
                            </span>
                        )}
                    </div>
                )}

                {/* Escalation prompt — compact, sits just below action row */}
                {showActions && csatState === "escalation_prompt" && (
                    <div className="mt-2 ml-1 flex items-center gap-2 flex-wrap">
                        <span className="text-xs text-neutral-400 flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" />
                            Escalate to a human?
                        </span>
                        <button
                            onClick={handleEscalateYes}
                            className="text-xs px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-medium transition-colors"
                        >
                            Yes
                        </button>
                        <button
                            onClick={() => setCsatState("disliked")}
                            className="text-xs px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.10] text-neutral-400 transition-colors"
                        >
                            No
                        </button>
                    </div>
                )}
                {showActions && csatState === "disliked" && (
                    <span className="text-[11px] text-neutral-500 mt-1 ml-1">Feedback recorded.</span>
                )}
            </div>
        </div>
    );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function RuixenMoonChat() {
    const [message, setMessage] = useState("");
    const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
    // agentHistory[i] = agent label for the i-th AI turn (undefined for user turns)
    const [agentHistory, setAgentHistory] = useState<(AgentLabel | undefined)[]>([]);
    const [currentConversationId, setCurrentConversationId] = useState<string | undefined>(undefined);
    const [isLoading, setIsLoading] = useState(false);
    const [chatError, setChatError] = useState<string | null>(null);
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [activePanel, setActivePanel] = useState<"dashboard" | "kb" | "settings" | "account" | null>(null);
    const [authModal, setAuthModal] = useState<"login" | "signup" | null>(null);

    // Conversation list state
    const [conversations, setConversations] = useState<ConversationSummary[]>([]);
    const [convsLoading, setConvsLoading] = useState(false);
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [loadingConvId, setLoadingConvId] = useState<string | null>(null);

    const { textareaRef, adjustHeight } = useAutoResizeTextarea({ minHeight: 48, maxHeight: 150 });
    const { isAuthenticated, user, token, signOut } = useAuth();
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const hasChatStarted = chatHistory.length > 0;

    const userInitials = user?.email ? user.email.slice(0, 2).toUpperCase() : "RA";

    // Auto-scroll
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [chatHistory, isLoading]);

    // Load conversations when sidebar opens and user is authenticated
    const loadConversations = useCallback(async () => {
        if (!token) return;
        setConvsLoading(true);
        try {
            const list = await listConversations(token);
            setConversations(list);
        } catch {
            // silently fail — sidebar will just be empty
        } finally {
            setConvsLoading(false);
        }
    }, [token]);

    useEffect(() => {
        if (sidebarOpen && isAuthenticated) {
            void loadConversations();
        }
    }, [sidebarOpen, isAuthenticated, loadConversations]);

    const handleLoadConversation = async (convId: string) => {
        if (!token) return;
        setLoadingConvId(convId);
        try {
            const detail = await getConversation(token, convId);
            const msgs: ChatMessage[] = detail.messages.map((m) => ({
                role: m.role as "user" | "model",
                content: m.content,
            }));
            // Rebuild agent labels: stored on AI messages in MongoDB
            const agents: (AgentLabel | undefined)[] = detail.messages.map((m) =>
                m.role === "model" ? ((m as unknown as { agent?: AgentLabel }).agent ?? undefined) : undefined
            );
            setChatHistory(msgs);
            setAgentHistory(agents);
            setCurrentConversationId(convId);
            setChatError(null);
            setSidebarOpen(false);
        } catch {
            setChatError("Failed to load conversation.");
        } finally {
            setLoadingConvId(null);
        }
    };

    const handleDeleteConversation = async (e: React.MouseEvent, convId: string) => {
        e.stopPropagation();
        if (!token) return;
        setDeletingId(convId);
        try {
            await deleteConversation(token, convId);
            setConversations((prev) => prev.filter((c) => c.id !== convId));
            // If we're viewing the deleted conversation, clear it
            if (currentConversationId === convId) {
                setChatHistory([]);
                setAgentHistory([]);
                setCurrentConversationId(undefined);
            }
        } catch {
            // silently fail
        } finally {
            setDeletingId(null);
        }
    };

    const handleSend = useCallback(async (overrideMessage?: string) => {
        const text = (overrideMessage ?? message).trim();
        if (!text || isLoading) return;

        const userMsg: ChatMessage = { role: "user", content: text };
        const newHistory = [...chatHistory, userMsg];
        setChatHistory(newHistory);
        setMessage("");
        adjustHeight(true);
        setIsLoading(true);
        setChatError(null);

        try {
            const response = await sendChatMessage(newHistory, currentConversationId, token ?? undefined);
            const aiMsg: ChatMessage = { role: "model", content: response.reply };
            setChatHistory((prev) => [...prev, aiMsg]);
            // Store agent label at the same index as the new AI message
            setAgentHistory((prev) => {
                // pad with undefined for user message slot, then add agent
                const withUser = [...prev, undefined];  // user turn slot
                return [...withUser, response.agent as AgentLabel | undefined];
            });
            if (response.conversation_id && !currentConversationId) {
                setCurrentConversationId(response.conversation_id);
            }
            setChatError(null);
        } catch (err) {
            const isConnecting = err instanceof Error && err.message.startsWith('Connecting to services');
            if (isConnecting) {
                // Backend still starting — retry once after 2.5 s automatically
                setChatError('Connecting to services… retrying shortly.');
                await new Promise((r) => setTimeout(r, 2500));
                try {
                    const retryResponse = await sendChatMessage(newHistory, currentConversationId, token ?? undefined);
                    const aiMsg: ChatMessage = { role: 'model', content: retryResponse.reply };
                    setChatHistory((prev) => [...prev, aiMsg]);
                    setAgentHistory((prev) => [...prev, undefined, retryResponse.agent as AgentLabel | undefined]);
                    if (retryResponse.conversation_id && !currentConversationId) {
                        setCurrentConversationId(retryResponse.conversation_id);
                    }
                    setChatError(null);
                } catch (retryErr) {
                    const retryMsg = retryErr instanceof Error ? retryErr.message : 'Something went wrong. Please try again.';
                    setChatError(retryMsg);
                }
            } else {
                const errText = err instanceof Error ? err.message : 'Something went wrong. Please try again.';
                setChatError(errText);
            }
        } finally {
            setIsLoading(false);
        }
    }, [message, chatHistory, isLoading, adjustHeight, currentConversationId, token]);

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            void handleSend();
        }
    };

    const handleQuickAction = (prompt: string) => { void handleSend(prompt); };

    const handleNewChat = () => {
        setChatHistory([]);
        setAgentHistory([]);
        setCurrentConversationId(undefined);
        setChatError(null);
        setMessage("");
        setSidebarOpen(false);
    };

    const handleSignOut = () => { signOut(); setSidebarOpen(false); };

    return (
        <div
            className="relative w-full min-h-screen bg-cover bg-center flex flex-col items-center overflow-x-hidden"
            style={{ backgroundImage: "url('https://pub-940ccf6255b54fa799a9b01050e6c227.r2.dev/ruixen_moon_2.png')", backgroundAttachment: "fixed" }}
        >
            {authModal && <AuthModal mode={authModal} onClose={() => setAuthModal(null)} onSwitch={(m) => setAuthModal(m)} />}

            {sidebarOpen && <div className="fixed inset-0 z-30 bg-black/40" onClick={() => setSidebarOpen(false)} />}

            {/* Sidebar */}
            <aside className={cn("fixed top-0 left-0 h-full w-64 z-40 bg-[#0d0d1a] border-r border-neutral-800 flex flex-col transition-transform duration-300", sidebarOpen ? "translate-x-0" : "-translate-x-full")}>
                <div className="p-4 border-b border-neutral-800">
                    {isAuthenticated && user ? (
                        <>
                            <div className="flex items-center gap-3 mb-3">
                                <div className="w-10 h-10 rounded-full bg-purple-700 flex items-center justify-center text-white font-bold text-sm flex-shrink-0">{userInitials}</div>
                                <div className="min-w-0">
                                    <p className="text-white font-semibold text-sm truncate">{user.email.split("@")[0]}</p>
                                    <p className="text-neutral-400 text-xs truncate">{user.email}</p>
                                </div>
                            </div>
                            <div className="flex items-center justify-between">
                                <span className="text-xs bg-neutral-800 text-neutral-300 px-2 py-0.5 rounded-full">Free Plan</span>
                                <button className="text-xs text-purple-400 hover:text-purple-300 transition-colors">Upgrade</button>
                            </div>
                        </>
                    ) : (
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-neutral-700 flex items-center justify-center text-white font-bold text-sm flex-shrink-0">?</div>
                            <div className="min-w-0"><p className="text-neutral-400 text-sm">Not signed in</p></div>
                        </div>
                    )}
                </div>

                {/* New Chat button */}
                <div className="p-3 border-b border-neutral-800">
                    <button
                        onClick={handleNewChat}
                        className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-neutral-300 hover:text-white hover:bg-neutral-800 transition-colors text-sm">
                        <MessageSquarePlus className="w-4 h-4" /> New Chat
                    </button>
                </div>

                {/* Conversation history */}
                <div className="flex-1 overflow-y-auto p-3">
                    {isAuthenticated ? (
                        <>
                            <p className="text-neutral-500 text-xs font-semibold uppercase tracking-wider mb-2 px-1">Recent Chats</p>
                            {convsLoading ? (
                                <div className="flex items-center gap-2 text-neutral-500 text-sm px-2 py-3">
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading…
                                </div>
                            ) : conversations.length === 0 ? (
                                <p className="text-neutral-600 text-xs px-2 py-3">No conversations yet.</p>
                            ) : (
                                <div className="space-y-0.5">
                                    {conversations.map((conv) => (
                                        <div
                                            key={conv.id}
                                            onClick={() => void handleLoadConversation(conv.id)}
                                            className={cn(
                                                "group w-full flex items-center gap-2 px-3 py-2 rounded-lg transition-colors text-sm cursor-pointer",
                                                currentConversationId === conv.id
                                                    ? "bg-purple-900/40 text-white"
                                                    : "text-neutral-400 hover:text-white hover:bg-neutral-800"
                                            )}
                                        >
                                            {loadingConvId === conv.id ? (
                                                <Loader2 className="w-3.5 h-3.5 animate-spin flex-shrink-0 text-purple-400" />
                                            ) : (
                                                <MessageSquare className="w-3.5 h-3.5 flex-shrink-0" />
                                            )}
                                            <span className="flex-1 truncate text-xs">{conv.title}</span>
                                            <button
                                                onClick={(e) => void handleDeleteConversation(e, conv.id)}
                                                disabled={deletingId === conv.id}
                                                className="opacity-0 group-hover:opacity-100 transition-opacity text-neutral-600 hover:text-red-400 flex-shrink-0"
                                                title="Delete"
                                            >
                                                {deletingId === conv.id
                                                    ? <Loader2 className="w-3 h-3 animate-spin" />
                                                    : <Trash2 className="w-3 h-3" />}
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </>
                    ) : (
                        <div className="px-2 py-4 text-center">
                            <p className="text-neutral-500 text-xs mb-3">Sign in to save and view chat history.</p>
                            <button
                                onClick={() => { setAuthModal("login"); setSidebarOpen(false); }}
                                className="text-purple-400 hover:text-purple-300 text-sm underline transition-colors">
                                Sign in
                            </button>
                        </div>
                    )}
                </div>

                <div className="p-3 border-t border-neutral-800 space-y-1">
                    {[
                        { icon: <LayoutDashboard className="w-4 h-4" />, label: "Dashboard",      panel: "dashboard" as const },
                        { icon: <BookMarked className="w-4 h-4" />,      label: "Knowledge Base", panel: "kb" as const },
                        { icon: <Settings className="w-4 h-4" />,        label: "Settings",       panel: "settings" as const },
                        { icon: <User className="w-4 h-4" />,            label: "Account",        panel: "account" as const },
                    ].map((item) => (
                        <button key={item.label}
                            onClick={() => setActivePanel(item.panel)}
                            className={cn(
                                "w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-colors text-sm",
                                activePanel === item.panel
                                    ? "bg-purple-900/40 text-white"
                                    : "text-neutral-300 hover:text-white hover:bg-neutral-800"
                            )}>
                            {item.icon}{item.label}
                        </button>
                    ))}
                    {isAuthenticated ? (
                        <button onClick={handleSignOut} className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors text-sm">
                            <LogOut className="w-4 h-4" />Sign out
                        </button>
                    ) : (
                        <button onClick={() => { setAuthModal("login"); setSidebarOpen(false); }} className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-purple-400 hover:text-white hover:bg-neutral-800 transition-colors text-sm">
                            Log in
                        </button>
                    )}
                </div>
            </aside>

            {/* Panel drawer — slides in from the left, over the sidebar */}
            {activePanel && (
                <div
                    className="fixed top-0 left-64 h-full w-80 z-50 bg-[#0e0e1c] border-r border-neutral-800 flex flex-col shadow-2xl"
                    style={{ animation: "slideInPanel 0.2s ease" }}
                >
                    <style>{`@keyframes slideInPanel { from { transform: translateX(-100%); opacity: 0; } to { transform: translateX(0); opacity: 1; } }`}</style>
                    {/* Panel header */}
                    <div className="flex items-center gap-3 px-4 py-3.5 border-b border-neutral-800 shrink-0">
                        <button
                            onClick={() => setActivePanel(null)}
                            className="w-7 h-7 flex items-center justify-center rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors"
                        >
                            <ChevronLeft className="w-4 h-4" />
                        </button>
                        <span className="text-sm font-semibold text-white capitalize">
                            {activePanel === "kb" ? "Knowledge Base" : activePanel}
                        </span>
                    </div>
                    {/* Panel body */}
                    <div className="flex-1 overflow-y-auto p-4">
                        {activePanel === "dashboard" && <DashboardPanel />}
                        {activePanel === "kb"        && <KBPanel />}
                        {activePanel === "settings"  && <SettingsPanel />}
                        {activePanel === "account"   && <AccountPanel />}
                    </div>
                </div>
            )}

            {/* Backdrop for panel (click outside closes it) */}
            {activePanel && (
                <div className="fixed inset-0 z-45" onClick={() => setActivePanel(null)} />
            )}

            {/* Top Bar */}
            <div className="fixed top-0 left-0 right-0 z-20 flex items-center justify-between px-4 py-3 bg-black/20 backdrop-blur-sm border-b border-white/5">
                <button onClick={() => setSidebarOpen(!sidebarOpen)} className="w-9 h-9 flex items-center justify-center rounded-lg bg-black/50 border border-neutral-700 text-white hover:bg-neutral-800 transition-colors">
                    <Menu className="w-5 h-5" />
                </button>
                <div className="absolute left-1/2 -translate-x-1/2 flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-purple-400" />
                    <span className="text-white font-semibold text-base">OptimusAI</span>
                </div>
                <div className="flex items-center gap-2">
                    {hasChatStarted && (
                        <button onClick={handleNewChat} className="px-3 py-1.5 rounded-lg border border-neutral-700 text-neutral-300 text-sm hover:bg-white/10 transition-colors flex items-center gap-1.5">
                            <RefreshCw className="w-3.5 h-3.5" /> New Chat
                        </button>
                    )}
                    {!isAuthenticated && (
                        <>
                            <button onClick={() => setAuthModal("login")} className="px-4 py-1.5 rounded-lg border border-neutral-500 text-white text-sm hover:bg-white/10 transition-colors">Log in</button>
                            <button onClick={() => setAuthModal("signup")} className="px-4 py-1.5 rounded-lg bg-purple-600 text-white text-sm hover:bg-purple-700 transition-colors">Sign up</button>
                        </>
                    )}
                    {isAuthenticated && (
                        <button onClick={handleSignOut} className="px-4 py-1.5 rounded-lg border border-neutral-700 text-neutral-300 text-sm hover:bg-white/10 transition-colors flex items-center gap-1.5">
                            <LogOut className="w-3.5 h-3.5" />Sign out
                        </button>
                    )}
                </div>
            </div>

            {/* Main Content */}
            <div className="flex-1 w-full flex flex-col items-center pt-16 pb-0 px-4 min-h-screen">

                {/* Landing / Hero — shown only before first message */}
                {!hasChatStarted && (
                    <div className="flex flex-col items-center justify-center flex-1 w-full max-w-2xl py-12">
                        <div className="text-center mb-8">
                            <h1 className="text-6xl font-bold drop-shadow-sm leading-tight">
                                <span className="text-white">Resolve</span><span className="text-purple-400">AI</span>
                            </h1>
                            <p className="mt-3 text-neutral-200 text-lg font-medium">Intelligent Multi-Agent Customer Support</p>
                            <p className="mt-2 text-neutral-400 text-sm max-w-md mx-auto">Describe your issue below and OptimusAI will automatically route your request to the appropriate AI agent.</p>
                        </div>

                        {/* Quick action cards */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 w-full mb-6">
                            {quickActions.map((action) => (
                                <button key={action.label}
                                    onClick={() => handleQuickAction(action.prompt)}
                                    className="flex flex-col items-start gap-2 p-3 rounded-xl bg-black/50 border border-neutral-700 hover:border-purple-600 hover:bg-black/70 transition-all text-left group">
                                    <span className={action.color}>{action.icon}</span>
                                    <div>
                                        <p className="text-white text-xs font-semibold leading-tight">{action.label}</p>
                                        <p className="text-neutral-400 text-xs mt-0.5 leading-snug">{action.description}</p>
                                    </div>
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {/* Chat messages area */}
                {hasChatStarted && (
                    <div className="w-full max-w-2xl flex-1 overflow-y-auto pt-6 pb-2" style={{ minHeight: 0 }}>
                        {chatHistory.map((msg, idx) => {
                            const isLastAi = msg.role === "model" &&
                                !isLoading &&
                                idx === chatHistory.length - 1;
                            return msg.role === "user"
                                ? <UserBubble key={idx} content={msg.content} />
                                : <AiBubble
                                    key={idx}
                                    content={msg.content}
                                    agent={agentHistory[idx]}
                                    showActions={isLastAi}
                                    conversationId={currentConversationId ?? null}
                                    token={token ?? null}
                                    onEscalate={() => void handleSend("I would like to escalate this issue to a human representative.")}
                                />;
                        })}
                        {isLoading && <AiBubble isLoading />}
                        {chatError && (
                            <div className={`flex items-center gap-2 text-sm rounded-xl px-4 py-3 mb-4 ${
                                chatError.startsWith('Connecting')
                                    ? 'text-amber-300 bg-amber-950/30 border border-amber-800/40'
                                    : 'text-red-400 bg-red-950/30 border border-red-800/40'
                            }`}>
                                {chatError.startsWith('Connecting') && (
                                    <svg className="w-4 h-4 animate-spin shrink-0" viewBox="0 0 24 24" fill="none">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4l3-3-3-3v4a8 8 0 00-8 8h4z"/>
                                    </svg>
                                )}
                                {chatError}
                            </div>
                        )}
                        <div ref={messagesEndRef} />
                    </div>
                )}

                {/* Input bar — sticky at bottom */}
                <div className={cn("w-full max-w-2xl sticky bottom-0 pb-6 pt-3", hasChatStarted ? "bg-gradient-to-t from-black/60 via-black/30 to-transparent" : "")}>
                    <div className="relative bg-black/60 backdrop-blur-md rounded-xl border border-neutral-700 focus-within:border-purple-600 transition-colors">
                        <Textarea
                            ref={textareaRef}
                            value={message}
                            onChange={(e) => { setMessage(e.target.value); adjustHeight(); }}
                            onKeyDown={handleKeyDown}
                            placeholder={hasChatStarted ? "Reply to OptimusAI…" : "Describe your issue…"}
                            className={cn("w-full px-4 py-3 resize-none border-none", "bg-transparent text-white text-sm", "focus-visible:ring-0 focus-visible:ring-offset-0", "placeholder:text-neutral-400 min-h-[48px]")}
                            style={{ height: "48px" }}
                        />
                        <div className="flex items-center justify-between p-3">
                            <Button variant="ghost" size="icon" className="text-neutral-400 hover:text-white hover:bg-neutral-700">
                                <Paperclip className="w-4 h-4" />
                            </Button>
                            <Button
                                disabled={!message.trim() || isLoading}
                                onClick={() => void handleSend()}
                                className={cn("flex items-center gap-1 px-3 py-2 rounded-lg transition-colors",
                                    message.trim() && !isLoading ? "bg-purple-600 text-white hover:bg-purple-700" : "bg-neutral-700 text-neutral-400 cursor-not-allowed")}>
                                {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowUpIcon className="w-4 h-4" />}
                                <span className="sr-only">Send</span>
                            </Button>
                        </div>
                    </div>
                    {!hasChatStarted && (
                        <div className="mt-3 flex items-center justify-center gap-2 text-neutral-400 text-xs">
                            <Sparkles className="w-3 h-3 text-purple-400" />
                            <span>OptimusAI automatically detects your intent and routes your query to the right AI specialist.</span>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
