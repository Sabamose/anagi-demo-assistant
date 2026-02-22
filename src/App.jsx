import { useState, useCallback, useRef, useEffect, useMemo } from "react";
import "./App.css";

const AGENT_ID = "agent_4601khapdgmrfbnaqd6pem8vv4f8";
const WS_URL = `wss://api.elevenlabs.io/v1/convai/conversation?agent_id=${AGENT_ID}`;
const THINKING_MIN_MS = 1800;

const LANGUAGES = [
  { code: "ka", label: "ქართული", flag: "🇬🇪" },
  { code: "en", label: "English", flag: "🇬🇧" },
  { code: "ru", label: "Русский", flag: "🇷🇺" },
  { code: "ar", label: "العربية", flag: "🇸🇦" },
];

/* ── Time formatter ── */
function formatTime(ts) {
  if (!ts) return "";
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/* ── Markdown renderer ── */
function RichText({ text }) {
  const elements = useMemo(() => {
    if (!text) return null;
    const lines = text.split("\n");
    const result = [];
    let listItems = [];

    const flushList = () => {
      if (listItems.length > 0) {
        result.push(
          <ul key={`ul-${result.length}`} className="rich-list">
            {listItems.map((item, j) => (
              <li key={j}>{inlineFormat(item)}</li>
            ))}
          </ul>
        );
        listItems = [];
      }
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const bulletMatch = line.match(/^[\s]*[-•]\s+(.*)/);
      const numberMatch = line.match(/^[\s]*\d+[.)]\s+(.*)/);
      const headingMatch = line.match(/^#{1,3}\s+(.*)/);

      if (bulletMatch || numberMatch) {
        listItems.push(bulletMatch ? bulletMatch[1] : numberMatch[1]);
      } else {
        flushList();
        if (headingMatch) {
          result.push(
            <div key={`h-${i}`} className="rich-heading">
              {inlineFormat(headingMatch[1])}
            </div>
          );
        } else if (line.trim() === "---" || line.trim() === "***") {
          result.push(<hr key={`hr-${i}`} className="rich-divider" />);
        } else if (line.trim() === "") {
          result.push(<br key={`br-${i}`} />);
        } else {
          result.push(
            <p key={`p-${i}`} className="rich-paragraph">
              {inlineFormat(line)}
            </p>
          );
        }
      }
    }
    flushList();
    return result;
  }, [text]);

  return <>{elements}</>;
}

function inlineFormat(text) {
  const parts = [];
  // Bold, italic, links, prices, sizes, blocks, phone, email
  const regex =
    /(\*\*(.+?)\*\*)|(__(.+?)__)|(\*(.+?)\*)|(_(.+?)_)|\[([^\]]+)\]\((https?:\/\/[^)]+)\)|(\$[\d,]+(?:\/(?:m²|sqm|კვ\.მ))?)|(\d[\d.,]*\s*(?:m²|კვ\.მ[ა-ჰ\-]*|კვადრატულ[ა-ჰ]*\s+მეტრ[ა-ჰ]*))|((?:Block\s+)?[AB]\d{1,2}(?:\s*[-–]\s*[AB]?\d{1,2})?)|(\+995\s*\(?\d{2,3}\)?\s*\d{3}\s*\d{2}\s*\d{2})|(\*\d{4})|([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi;
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }

    if (match[2] || match[4]) {
      // **bold** or __bold__
      parts.push(<strong key={match.index}>{match[2] || match[4]}</strong>);
    } else if (match[6]) {
      // *italic* (single asterisk)
      parts.push(<em key={match.index}>{match[6]}</em>);
    } else if (match[8]) {
      // _italic_ (single underscore)
      parts.push(<em key={match.index}>{match[8]}</em>);
    } else if (match[9] && match[10]) {
      // [text](url)
      parts.push(
        <a key={match.index} href={match[10]} target="_blank" rel="noopener noreferrer" className="rich-link">
          {match[9]}
        </a>
      );
    } else if (match[11]) {
      // $price
      parts.push(<span key={match.index} className="hl-price">{match[11]}</span>);
    } else if (match[12]) {
      // size m²
      parts.push(<span key={match.index} className="hl-size">{match[12]}</span>);
    } else if (match[13]) {
      // Block reference
      parts.push(<span key={match.index} className="hl-block">{match[13]}</span>);
    } else if (match[14]) {
      // Phone number
      const digits = match[14].replace(/\D/g, "");
      parts.push(
        <a key={match.index} href={`tel:+${digits}`} className="hl-contact">{match[14]}</a>
      );
    } else if (match[15]) {
      // Short number *5005
      parts.push(
        <a key={match.index} href={`tel:${match[15]}`} className="hl-contact">{match[15]}</a>
      );
    } else if (match[16]) {
      // Email
      parts.push(
        <a key={match.index} href={`mailto:${match[16]}`} className="hl-contact">{match[16]}</a>
      );
    }

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts.length > 0 ? parts : text;
}

/* ── Contact card detection ── */
function ContactCard({ text }) {
  const phone = text.match(/\+995\s*\(?\d{2,3}\)?\s*\d{3}\s*\d{2}\s*\d{2}/);
  const shortNum = text.match(/\*\d{4}/);
  const email = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  if (!phone && !email) return null;

  const phoneDigits = phone ? phone[0].replace(/\D/g, "") : null;

  return (
    <div className="contact-card">
      <div className="contact-card-title">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72c.127.96.361 1.903.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0122 16.92z"/>
        </svg>
        Contact Us
      </div>
      <div className="contact-card-items">
        {phone && (
          <a href={`tel:+${phoneDigits}`} className="contact-card-item">
            <span className="contact-card-icon">📞</span>
            <span>{phone[0]}</span>
          </a>
        )}
        {shortNum && (
          <a href={`tel:${shortNum[0]}`} className="contact-card-item">
            <span className="contact-card-icon">📱</span>
            <span>{shortNum[0]}</span>
          </a>
        )}
        {email && (
          <a href={`mailto:${email[0]}`} className="contact-card-item">
            <span className="contact-card-icon">✉️</span>
            <span>{email[0]}</span>
          </a>
        )}
      </div>
    </div>
  );
}

/* ── App ── */
function App() {
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState("");
  const [status, setStatus] = useState("disconnected");
  const [isThinking, setIsThinking] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [selectedLang, setSelectedLang] = useState("ka");
  const [langMenuOpen, setLangMenuOpen] = useState(false);

  const wsRef = useRef(null);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const thinkingStartRef = useRef(null);
  const pendingChunksRef = useRef([]);
  const flushTimerRef = useRef(null);
  const isThinkingRef = useRef(false);

  useEffect(() => { isThinkingRef.current = isThinking; }, [isThinking]);

  /* ── Close lang menu on outside click ── */
  useEffect(() => {
    if (!langMenuOpen) return;
    const handleClick = () => setLangMenuOpen(false);
    document.addEventListener("click", handleClick);
    return () => document.removeEventListener("click", handleClick);
  }, [langMenuOpen]);

  /* ── Auto-scroll ── */
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isThinking]);

  useEffect(() => {
    if (isOpen && status === "connected") {
      setTimeout(() => inputRef.current?.focus(), 300);
    }
  }, [isOpen, status]);

  /* ── WebSocket ── */
  const flushPendingChunks = useCallback(() => {
    const chunks = pendingChunksRef.current;
    if (chunks.length === 0) return;
    const fullText = chunks.join("");
    pendingChunksRef.current = [];
    setIsThinking(false);
    setMessages((prev) => [...prev, { role: "ai-stream", text: fullText, ts: Date.now() }]);
  }, []);

  const scheduleFlush = useCallback(() => {
    if (flushTimerRef.current) return;
    const elapsed = Date.now() - (thinkingStartRef.current || Date.now());
    const remaining = Math.max(0, THINKING_MIN_MS - elapsed);
    flushTimerRef.current = setTimeout(() => {
      flushTimerRef.current = null;
      flushPendingChunks();
    }, remaining);
  }, [flushPendingChunks]);

  const connect = useCallback((lang) => {
    if (wsRef.current) return;
    setStatus("connecting");
    const langCode = lang || selectedLang;

    const ws = new WebSocket(WS_URL);
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          type: "conversation_initiation_client_data",
          conversation_config_override: {
            conversation: { text_only: true },
            agent: { language: langCode },
          },
        })
      );
      setStatus("connected");
      inputRef.current?.focus();
    };

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);

      switch (data.type) {
        case "agent_response":
          setIsThinking(false);
          pendingChunksRef.current = [];
          if (flushTimerRef.current) {
            clearTimeout(flushTimerRef.current);
            flushTimerRef.current = null;
          }
          setMessages((prev) => [
            ...prev,
            { role: "ai", text: data.agent_response_event.agent_response, ts: Date.now() },
          ]);
          break;

        case "agent_chat_response_part":
          if (data.text_response_part?.text && data.text_response_part.type === "delta") {
            const chunk = data.text_response_part.text;
            const elapsed =
              Date.now() - (thinkingStartRef.current || Date.now());

            if (elapsed < THINKING_MIN_MS && isThinkingRef.current) {
              pendingChunksRef.current.push(chunk);
              scheduleFlush();
            } else {
              setIsThinking(false);
              const buffered = pendingChunksRef.current.join("");
              pendingChunksRef.current = [];
              if (flushTimerRef.current) {
                clearTimeout(flushTimerRef.current);
                flushTimerRef.current = null;
              }

              setMessages((prev) => {
                const last = prev[prev.length - 1];
                const newText =
                  (last?.role === "ai-stream" ? last.text : buffered) + chunk;
                if (last?.role === "ai-stream") {
                  return [
                    ...prev.slice(0, -1),
                    { role: "ai-stream", text: newText, ts: last.ts },
                  ];
                }
                return [...prev, { role: "ai-stream", text: newText, ts: Date.now() }];
              });
            }
          }
          break;

        case "ping":
          setTimeout(() => {
            ws.send(
              JSON.stringify({
                type: "pong",
                event_id: data.ping_event.event_id,
              })
            );
          }, data.ping_event.ping_ms);
          break;
      }
    };

    ws.onclose = () => {
      wsRef.current = null;
      setStatus("disconnected");
      setIsThinking(false);
    };

    ws.onerror = () => {
      wsRef.current = null;
      setStatus("disconnected");
      setIsThinking(false);
    };
  }, [scheduleFlush, selectedLang]);

  const sendMessage = useCallback(() => {
    const text = inputText.trim();
    if (!text || !wsRef.current || status !== "connected") return;

    setMessages((prev) => {
      const last = prev[prev.length - 1];
      const now = Date.now();
      if (last?.role === "ai-stream") {
        return [
          ...prev.slice(0, -1),
          { ...last, role: "ai" },
          { role: "user", text, ts: now },
        ];
      }
      return [...prev, { role: "user", text, ts: now }];
    });

    setIsThinking(true);
    thinkingStartRef.current = Date.now();
    pendingChunksRef.current = [];

    wsRef.current.send(JSON.stringify({ type: "user_message", text }));
    setInputText("");
  }, [inputText, status]);

  const handleKeyDown = useCallback(
    (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    },
    [sendMessage]
  );

  /* ── Language change ── */
  const handleLangChange = (langCode) => {
    setSelectedLang(langCode);
    setLangMenuOpen(false);
    setMessages([]);
    setIsThinking(false);
    pendingChunksRef.current = [];
    if (flushTimerRef.current) {
      clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    wsRef.current?.close();
    wsRef.current = null;
    setStatus("disconnected");
    setTimeout(() => connect(langCode), 100);
  };

  const currentLang = LANGUAGES.find((l) => l.code === selectedLang) || LANGUAGES[0];

  /* ── Widget controls ── */
  const handleTriggerClick = () => {
    setIsOpen(true);
    if (status === "disconnected") connect();
  };

  const isConnected = status === "connected";
  const userHasSpoken = messages.some((m) => m.role === "user");
  const hasMessages = messages.length > 0 || isThinking;

  const statusLabel =
    status === "connecting"
      ? "Connecting..."
      : isConnected
        ? "Chat with Nini"
        : "Offline";

  return (
    <>
      {/* Landing Page */}
      <div className="landing">
        <nav className="landing-nav">
          <img src="/logo.svg" alt="Tbilisi Acres" className="landing-nav-logo" />
          <div className="landing-nav-links">
            <a href="https://tbilisiacres.ge/en/" target="_blank" rel="noopener noreferrer">
              tbilisiacres.ge
            </a>
            <a href="tel:+995322900505">+995 (32) 290 05 05</a>
          </div>
        </nav>

        <div className="landing-hero">
          <div className="landing-hero-content">
            <div className="landing-badge">Georgia's First Self-Sufficient Neighborhood</div>
            <h1 className="landing-title">
              Tbilisi<br />
              <span className="landing-title-accent">Acres</span>
            </h1>
            <p className="landing-subtitle">
              Premium living where nature meets urban convenience — 62 hectares
              of thoughtfully designed community between Vake and Saburtalo.
            </p>

            <div className="landing-stats">
              <div className="landing-stat">
                <span className="landing-stat-value">62</span>
                <span className="landing-stat-label">Hectares</span>
              </div>
              <div className="landing-stat-divider" />
              <div className="landing-stat">
                <span className="landing-stat-value">107</span>
                <span className="landing-stat-label">Available Units</span>
              </div>
              <div className="landing-stat-divider" />
              <div className="landing-stat">
                <span className="landing-stat-value">85%</span>
                <span className="landing-stat-label">Green Space</span>
              </div>
            </div>

            <div className="landing-features">
              <div className="landing-feature">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#83c0b8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M17 10c.7-.7 1.69 0 2.5 0a2.5 2.5 0 1 0 0-5 .5.5 0 0 1-.5-.5 2.5 2.5 0 1 0-5 0c0 .81.7 1.8 0 2.5C13.3 7.7 12.5 8 12 8s-1.3-.3-2-1c-.7-.7 0-1.69 0-2.5a2.5 2.5 0 1 0-5 0A.5.5 0 0 1 4.5 5a2.5 2.5 0 0 0 0 5c.81 0 1.8-.7 2.5 0 .7.7 1 1.5 1 2s-.3 1.3-1 2c-.7.7-1.69 0-2.5 0a2.5 2.5 0 0 0 0 5c.28 0 .5-.22.5-.5a2.5 2.5 0 0 0 5 0c0-.81-.7-1.8 0-2.5.7-.7 1.5-1 2-1s1.3.3 2 1c.7.7 0 1.69 0 2.5a2.5 2.5 0 1 0 5 0 .5.5 0 0 1 .5-.5 2.5 2.5 0 0 0 0-5c-.81 0-1.8.7-2.5 0-.7-.7-1-1.5-1-2s.3-1.3 1-2z" />
                </svg>
                <span>90,000 m² Forest & Parks</span>
              </div>
              <div className="landing-feature">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#83c0b8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
                  <polyline points="9 22 9 12 15 12 15 22" />
                </svg>
                <span>Phase 1 from $1,750/m²</span>
              </div>
              <div className="landing-feature">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#83c0b8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <path d="M2 12h20" />
                  <path d="M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z" />
                </svg>
                <span>Pool, Spa, Sports & Dining On-Site</span>
              </div>
            </div>
          </div>

          <div className="landing-hero-visual">
            <div className="landing-visual-ring" />
            <div className="landing-visual-ring landing-visual-ring-2" />
            <img src="/apple-touch-icon.png" alt="Tbilisi Acres" className="landing-hero-logo" />
          </div>
        </div>

        <div className="landing-footer">
          <span>Anagi Construction Company &middot; Est. 1989 &middot; 35+ Years of Excellence</span>
        </div>
      </div>

      {/* Chat Widget */}
      <div className="widget-host">
        {/* Chat Panel */}
        <div className={`panel ${isOpen ? "open" : ""}`}>
          {/* Header */}
          <div className="panel-header">
            <div className="panel-header-left">
              <img src="/apple-touch-icon.png" alt="TA" className="header-avatar" />
              <div className="header-info">
                <span className="header-name">Nini</span>
                <span className="header-status">{statusLabel}</span>
              </div>
            </div>
            <div className="header-actions">
              {/* Language Selector */}
              <div className="lang-selector">
                <button
                  className="lang-trigger-btn"
                  onClick={(e) => { e.stopPropagation(); setLangMenuOpen((v) => !v); }}
                  title="Change language"
                >
                  <span className="lang-flag">{currentLang.flag}</span>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </button>
                {langMenuOpen && (
                  <div className="lang-menu">
                    {LANGUAGES.map((lang) => (
                      <button
                        key={lang.code}
                        className={`lang-option ${lang.code === selectedLang ? "active" : ""}`}
                        onClick={() => handleLangChange(lang.code)}
                      >
                        <span className="lang-flag">{lang.flag}</span>
                        <span className="lang-label">{lang.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <button
                className="header-action-btn"
                onClick={() => setIsOpen(false)}
                title="Minimize"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="15 3 21 3 21 9" />
                  <polyline points="9 21 3 21 3 15" />
                  <line x1="21" y1="3" x2="14" y2="10" />
                  <line x1="3" y1="21" x2="10" y2="14" />
                </svg>
              </button>
            </div>
          </div>

          {/* Messages Area */}
          <div className="panel-messages">
            {messages.map((msg, i) => (
              <div
                key={i}
                className={`msg ${msg.role === "user" ? "msg-user" : "msg-agent"}`}
              >
                <div className="msg-content">
                  {msg.role === "user" ? (
                    msg.text
                  ) : (
                    <>
                      <RichText text={msg.text} />
                      {msg.role === "ai-stream" && (
                        <span className="stream-cursor" />
                      )}
                      {msg.role === "ai" && <ContactCard text={msg.text} />}
                    </>
                  )}
                </div>
                {msg.role !== "ai-stream" && msg.ts && (
                  <span className={`msg-time ${msg.role === "user" ? "msg-time-right" : ""}`}>
                    {formatTime(msg.ts)}
                  </span>
                )}
              </div>
            ))}

            {isThinking && (
              <div className="thinking-indicator">
                <img src="/apple-touch-icon.png" alt="" className="thinking-avatar" />
                <div className="thinking-dots">
                  <span /><span /><span />
                </div>
              </div>
            )}

            {/* Welcome quick actions — visible until user sends first message */}
            {!userHasSpoken && !isThinking && (
              <div className="welcome-cards">
                <div className="welcome-actions">
                  {[
                    { icon: "🏠", label: "Browse Apartments", msg: "Show me available apartments" },
                    { icon: "🌿", label: "Project Amenities", msg: "What amenities does Tbilisi Acres offer?" },
                    { icon: "💰", label: "Pricing Info", msg: "Tell me about pricing and payment options" },
                    { icon: "📅", label: "Schedule a Visit", msg: "I'd like to schedule a visit to the sales office" },
                  ].map((action) => (
                    <button
                      key={action.label}
                      className="welcome-action-btn"
                      disabled={!isConnected}
                      onClick={() => {
                        setMessages((prev) => [...prev, { role: "user", text: action.msg, ts: Date.now() }]);
                        setIsThinking(true);
                        thinkingStartRef.current = Date.now();
                        pendingChunksRef.current = [];
                        wsRef.current?.send(JSON.stringify({ type: "user_message", text: action.msg }));
                      }}
                    >
                      <span className="welcome-action-icon">{action.icon}</span>
                      <span className="welcome-action-label">{action.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input Area */}
          <div className="panel-input-wrap">
            <div className="panel-input-box">
              <textarea
                ref={inputRef}
                className="panel-textarea"
                placeholder="Type your message..."
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={!isConnected}
                rows={1}
              />
              <div className="panel-input-actions">
                <button
                  className="send-btn"
                  onClick={sendMessage}
                  disabled={!inputText.trim() || !isConnected}
                  aria-label="Send"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
                  </svg>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Collapse Button */}
        <button
          className={`collapse-btn ${isOpen ? "visible" : ""}`}
          onClick={() => setIsOpen(false)}
          aria-label="Collapse"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>

        {/* Trigger Button */}
        <button
          className={`trigger ${isOpen ? "hidden" : ""}`}
          onClick={handleTriggerClick}
        >
          <div className="trigger-avatar-wrap">
            <img src="/apple-touch-icon.png" alt="TA" className="trigger-avatar" />
          </div>
          <div className="trigger-cta">
            <svg className="trigger-chat-icon" width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
              <path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H5.17L4 17.17V4h16v12zM7 9h2v2H7zm4 0h2v2h-2zm4 0h2v2h-2z" />
            </svg>
            <span>Chat with Nini</span>
          </div>
        </button>
      </div>
    </>
  );
}

export default App;
