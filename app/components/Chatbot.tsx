'use client';

import { Send, Bot, User, Sparkles, Clock, Trash2, Plus } from 'lucide-react';
import { useState, useRef, useEffect } from 'react';
import { Card } from './ui/card';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Badge } from './ui/badge';
import { chatWithBot, fetchChatHistory, fetchSessions, deleteSession } from '@/services/chatbot';

interface Message {
  id: number;
  text: string;
  sender: 'user' | 'bot';
  time: string;
}

interface SessionItem {
  session_id: number;
  created_at: string;
  title?: string;
  last_message?: string;
}

const BOT_GREETING =
  'Xin chào! Tôi là HR Assistant, trợ lý ảo của hệ thống HRM. Tôi có thể giúp gì cho bạn hôm nay? 😊';

const getCurrentTime = () =>
  new Date().toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  });

const makeId = () => Date.now() + Math.floor(Math.random() * 1000);

const createBotMessage = (text: string): Message => ({
  id: makeId(),
  text,
  sender: 'bot',
  time: getCurrentTime(),
});

export function Chatbot() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 1,
      text: BOT_GREETING,
      sender: 'bot',
      time: getCurrentTime(),
    },
  ]);

  const [inputMessage, setInputMessage] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const [sessionId, setSessionId] = useState<number | null>(null);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [creatingSession, setCreatingSession] = useState(false);

  const USER_ID = 3; // TODO: sau này lấy từ login/JWT
  const API_BASE = 'https://chatbotfastapi-production-650d.up.railway.app';

  const handleDeleteSession = async (sid: number) => {
    const ok = confirm(`Xóa Session #${sid}? (Sẽ mất toàn bộ lịch sử)`);
    if (!ok) return;

    try {
      await deleteSession(USER_ID, sid);
      const list = await loadSessions();

      if (sessionId === sid) {
        if (list.length > 0) {
          await selectSession(list[0].session_id);
        } else {
          setSessionId(null);
          setMessages([
            createBotMessage('Đã xóa. Bạn có thể bấm "Chat mới" để bắt đầu 😊'),
          ]);
        }
      }
    } catch (err) {
      console.error('Delete session lỗi:', err);
      alert('❌ Xóa thất bại. Kiểm tra backend/log.');
    }
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const createSession = async (): Promise<number> => {
    setCreatingSession(true);
    try {
      const res = await fetch(`${API_BASE}/chat/session?user_id=${USER_ID}`, {
        method: 'POST',
      });

      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`Create session failed: ${res.status} ${txt}`);
      }
const data = await res.json();

      if (!data?.session_id) {
        throw new Error(
          `Create session response missing session_id: ${JSON.stringify(data)}`
        );
      }

      const sid = Number(data.session_id);
      setSessionId(sid);
      return sid;
    } finally {
      setCreatingSession(false);
    }
  };

  const loadSessions = async (): Promise<SessionItem[]> => {
    try {
      const list = await fetchSessions(USER_ID);
      setSessions(list);
      return list;
    } catch (err) {
      console.error('Load sessions lỗi:', err);
      setSessions([]);
      return [];
    }
  };

  useEffect(() => {
    const init = async () => {
      const list = await loadSessions();

      if (list.length > 0) {
        await selectSession(list[0].session_id);
        return;
      }

      setSessionId(null);
      setMessages([createBotMessage(BOT_GREETING)]);
    };

    init();
  }, []);

  const selectSession = async (sid: number) => {
    try {
      setSessionId(sid);
      const history = await fetchChatHistory(sid);

      if (history && history.length > 0) {
        setMessages(history);
      } else {
        setMessages([
          createBotMessage('Session này chưa có tin nhắn. Bạn có thể bắt đầu chat 😊'),
        ]);
      }
    } catch (err) {
      console.error('Load history lỗi:', err);
    }
  };

  const createNewSession = async () => {
    try {
      await createSession();
      await loadSessions();

      setMessages([createBotMessage(BOT_GREETING)]);
    } catch (err) {
      console.error('Create new session lỗi:', err);
    }
  };

  const handleSendMessage = async () => {
    const userText = inputMessage.trim();
    if (!userText || isTyping) return;

    let sid = sessionId;
    if (!sid) {
      try {
        sid = await createSession();
        await loadSessions();
      } catch (err) {
        console.error('Không tạo được session khi gửi:', err);
        setMessages((prev) => [
          ...prev,
          createBotMessage(
            '❌ Không tạo được session. Kiểm tra backend đang chạy chưa (https://chatbotfastapi-production-650d.up.railway.app).'
          ),
        ]);
        return;
      }
    }

    const userMessage: Message = {
      id: makeId(),
      text: userText,
      sender: 'user',
      time: getCurrentTime(),
    };

    const loadingId = makeId();

    setMessages((prev) => [
      ...prev,
      userMessage,
      {
        id: loadingId,
        text: 'Đang xử lý...',
        sender: 'bot',
        time: '',
      },
    ]);

    setInputMessage('');
    setIsTyping(true);

    try {
      const data = await chatWithBot(userText, sid);

      setMessages((prev) =>
        prev.map((m) =>
          m.id === loadingId
            ? {
              ...m,
              text: data.reply,
              time: getCurrentTime(),
            }
            : m
        )
      );

      await loadSessions();
    } catch (err) {
setMessages((prev) =>
        prev.map((m) =>
          m.id === loadingId
            ? {
              ...m,
              text: '❌ Không kết nối được server hoặc server lỗi',
              time: getCurrentTime(),
            }
            : m
        )
      );
    } finally {
      setIsTyping(false);
    }
  };

  const quickActions = [
    { text: 'Xem ngày nghỉ phép còn lại', icon: '📅' },
    { text: 'Xem bảng lương', icon: '💰' },
    { text: 'Quên chấm công - Bổ sung', icon: '⚠️' },
    { text: 'Kiểm tra chấm công', icon: '⏰' },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <Card className="border-slate-200 shadow-none">
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex size-12 items-center justify-center rounded-2xl bg-slate-900 text-white">
              <Bot className="size-6" />
            </div>

            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                  HR Chatbot
                </h1>

                <Badge className="rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-50">
                  <Sparkles className="mr-1 size-3" />
                  AI Powered
                </Badge>

                <Badge
                  variant="outline"
                  className="rounded-full border-slate-200 text-slate-600"
                >
                  {sessionId
                    ? `Session #${sessionId}`
                    : creatingSession
                      ? 'Đang tạo session...'
                      : 'Chưa có session'}
                </Badge>
              </div>

              <p className="text-sm text-slate-500">
                Trợ lý ảo hỗ trợ nhân viên 24/7, giao diện gọn hơn và dễ dùng hơn.
              </p>
            </div>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[320px_minmax(0,1fr)]">
        {/* Sidebar session */}
        <Card className="h-[680px] overflow-hidden border-slate-200 shadow-none">
          <div className="flex h-full flex-col">
            <div className="border-b border-slate-200 p-4">
              <Button
                onClick={createNewSession}
                className="h-11 w-full rounded-xl bg-slate-900 text-white hover:bg-slate-800"
                disabled={creatingSession || isTyping}
              >
                <Plus className="mr-2 size-4" />
                Chat mới
              </Button>
            </div>

            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <div>
                <p className="text-sm font-medium text-slate-900">Cuộc trò chuyện</p>
<p className="text-xs text-slate-500">
                  Chọn session để xem lại lịch sử
                </p>
              </div>
              <Badge variant="outline" className="rounded-full">
                {sessions.length}
              </Badge>
            </div>

            <div className="flex-1 overflow-y-auto p-3">
              {sessions.length === 0 ? (
                <div className="flex h-full items-center justify-center px-4 text-center">
                  <div className="space-y-2">
                    <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-slate-100">
                      <Bot className="size-5 text-slate-500" />
                    </div>
                    <p className="text-sm font-medium text-slate-700">
                      Chưa có cuộc trò chuyện nào
                    </p>
                    <p className="text-xs text-slate-500">
                      Bấm “Chat mới” để bắt đầu.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  {sessions.map((s) => {
                    const isActive = sessionId === s.session_id;

                    return (
                      <div
                        key={s.session_id}
                        className={`group rounded-2xl border transition-all ${isActive
                            ? 'border-slate-300 bg-slate-100'
                            : 'border-transparent hover:border-slate-200 hover:bg-slate-50'
                          }`}
                      >
                        <div className="flex items-start gap-2 p-2">
                          <button
                            onClick={() => selectSession(s.session_id)}
                            className="min-w-0 flex-1 rounded-xl px-2 py-2 text-left"
                          >
                            <div className="truncate text-sm font-medium text-slate-900">
                              {s.title?.trim() ? s.title : `Session #${s.session_id}`}
                            </div>

                            <div className="mt-1 truncate text-xs text-slate-500">
                              {s.last_message?.trim() ? s.last_message : s.created_at}
                            </div>
                          </button>

                          <button
                            onClick={() => handleDeleteSession(s.session_id)}
                            className="rounded-xl p-2 text-slate-400 opacity-100 transition hover:bg-white hover:text-red-500 sm:opacity-0 sm:group-hover:opacity-100"
                            title="Xóa session"
                            disabled={creatingSession || isTyping}
                          >
                            <Trash2 className="size-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
</div>
              )}
            </div>
          </div>
        </Card>

        {/* Chat area */}
        <Card className="h-[680px] overflow-hidden border-slate-200 shadow-none">
          <div className="flex h-full flex-col">
            {/* Chat header */}
            <div className="border-b border-slate-200 bg-slate-50 px-5 py-4">
              <div className="flex items-center justify-between gap-4">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex size-10 items-center justify-center rounded-xl bg-blue-600 text-white">
                    <Bot className="size-5" />
                  </div>

                  <div className="min-w-0">
                    <h3 className="truncate font-semibold text-slate-900">
                      HR Assistant
                    </h3>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="size-2 rounded-full bg-emerald-500" />
                      Đang hoạt động
                    </div>
                  </div>
                </div>

                <Badge
                  variant="outline"
                  className="rounded-full border-slate-200 text-slate-600"
                >
                  {sessionId
                    ? `#${sessionId}`
                    : creatingSession
                      ? 'Đang tạo...'
                      : '...'}
                </Badge>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto bg-slate-50/70 px-4 py-5 sm:px-6">
              <div className="space-y-4">
                {messages.map((message) => {
                  const isUser = message.sender === 'user';
                  const isLoadingMessage =
                    message.sender === 'bot' && message.text === 'Đang xử lý...';

                  return (
                    <div
                      key={message.id}
                      className={`flex items-end gap-3 animate-fadeIn ${isUser ? 'justify-end' : 'justify-start'
                        }`}
                    >
                      {!isUser && (
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white text-slate-700 ring-1 ring-slate-200">
                          <Bot className="size-4" />
                        </div>
                      )}

                      <div
                        className={`max-w-[85%] rounded-2xl px-4 py-3 sm:max-w-[72%] ${isUser
                            ? 'bg-blue-600 text-white'
                            : 'bg-white text-slate-800 ring-1 ring-slate-200'
                          }`}
                      >
                        {isLoadingMessage ? (
                          <div className="flex items-center gap-1 py-1">
                            <span
className="size-2 rounded-full bg-slate-400 animate-bounce"
                              style={{ animationDelay: '0s' }}
                            />
                            <span
                              className="size-2 rounded-full bg-slate-400 animate-bounce"
                              style={{ animationDelay: '0.15s' }}
                            />
                            <span
                              className="size-2 rounded-full bg-slate-400 animate-bounce"
                              style={{ animationDelay: '0.3s' }}
                            />
                          </div>
                        ) : (
                          <p className="whitespace-pre-line text-sm leading-6">
                            {message.text}
                          </p>
                        )}

                        {message.time && (
                          <div
                            className={`mt-2 flex items-center gap-1 text-[11px] ${isUser ? 'text-blue-100' : 'text-slate-400'
                              }`}
                          >
                            <Clock className="size-3" />
                            <span>{message.time}</span>
                          </div>
                        )}
                      </div>

                      {isUser && (
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
                          <User className="size-4" />
                        </div>
                      )}
                    </div>
                  );
                })}

                <div ref={messagesEndRef} />
              </div>
            </div>

            {/* Input */}
            <div className="border-t border-slate-200 bg-white p-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
                <div className="flex items-center gap-2">
                  <Input
                    value={inputMessage}
                    onChange={(e) => setInputMessage(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                    placeholder="Nhập tin nhắn của bạn..."
                    className="h-11 flex-1 border-0 bg-transparent px-3 shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
                    disabled={isTyping || creatingSession}
                  />

                  <Button
                    onClick={handleSendMessage}
                    disabled={isTyping || creatingSession || !inputMessage.trim()}
                    size="icon"
                    className="h-11 w-11 rounded-xl bg-blue-600 text-white hover:bg-blue-700"
                  >
                    <Send className="size-4" />
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* Quick actions */}
<Card className="border-slate-200 p-5 shadow-none">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="flex size-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <Sparkles className="size-4" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-900">Thao tác nhanh</h3>
              <p className="text-xs text-slate-500">Bấm để điền sẵn nội dung chat</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {quickActions.map((action, index) => (
            <button
              key={index}
              type="button"
              onClick={() => setInputMessage(action.text)}
              className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-left transition hover:border-blue-200 hover:bg-blue-50"
            >
              <span className="text-lg">{action.icon}</span>
              <span className="text-sm font-medium text-slate-700">{action.text}</span>
            </button>
          ))}
        </div>
      </Card>

      <style>{`
        @keyframes fadeIn {
          from {
            opacity: 0;
            transform: translateY(8px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        .animate-fadeIn {
          animation: fadeIn 0.25s ease-out;
        }
      `}</style>
    </div>
  );
}
