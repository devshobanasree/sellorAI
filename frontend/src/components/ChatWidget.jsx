import React, { useState, useEffect, useRef } from "react";
import axios from "axios";
import { MessageSquare, UserIcon, X, ChevronRight, Mic } from "lucide-react";
import Avatar from "./Avatar";
import "./ChatWidget.css";

const ChatBubble = ({ from, text }) => {
  const isUser = from === "user";
  return (
    <>
      <div className={`chat-bubble-container ${isUser ? "user" : "bot"}`}>
        {!isUser && <MessageSquare className="icon" />}
        <div className={`chat-bubble ${isUser ? "user-bubble" : "bot-bubble"}`}>
          {text}
        </div>
        {isUser && <UserIcon className="icon user-icon" />}
      </div>
    </>
  );
};

const SuggestedQuestions = ({ questions, onSelect }) => (
  <div className="suggested-questions">
    {questions.map((q, i) => (
      <button
        key={i}
        onClick={() => onSelect(q.id, q.answer, q.question)}
        className="suggested-button"
      >
        {q.question}
      </button>
    ))}
  </div>
);

export default function ChatWidget({ config }) {
  const recognitionRef = useRef(null);
  const [isRecording, setIsRecording] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);

  const backendUrl =
    process.env.REACT_APP_BACKEND_URL || "http://localhost:5000";
  const productId = config?.productId;

  const customerId = config?.customerId || null;

  console.log("Config:", config);
  console.log("Product ID:", productId);
  console.log("Customer ID:", customerId);

  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [suggestedQuestions, setSuggestedQuestions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [avatarVideoUrl, setAvatarVideoUrl] = useState(null);
  const [showAvatar, setShowAvatar] = useState(true);
  const chatCardRef = useRef(null);
  const bottomRef = useRef(null);

  useEffect(() => {
    const SpeechRecognition =
      typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SpeechRecognition) {
      console.warn("Speech Recognition API not supported in this browser");
      setSpeechSupported(false);
      return;
    }
    setSpeechSupported(true);

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.lang = "en-US";
    recognition.interimResults = false;

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      handleVoiceSubmit(transcript);
      setIsRecording(false);
    };

    recognition.onerror = (err) => {
      console.error("Speech recognition error:", err);
      setIsRecording(false);
    };

    recognitionRef.current = recognition;
  }, []);

  const handleVoiceSubmit = async (text) => {
    setMessages((prev) => [...prev, { from: "user", text }]);
    setLoading(true);

    try {
      const res = await axios.post(`${backendUrl}/api/chat/message`, {
        sessionId: localStorage.getItem("sessionId"),
        message: text,
      });

      if (res.data.success) {
        const reply = res.data.data.answer;
        setMessages((prev) => [...prev, { from: "bot", text: reply }]);
        speakText(reply);

        // Handle avatar video if available
        if (res.data.data.videoUrl) {
          setAvatarVideoUrl(res.data.data.videoUrl);
          setShowAvatar(true);
        }
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { from: "bot", text: "Sorry, something went wrong." },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const speakText = (text) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US";
    speechSynthesis.speak(utterance);
  };

  const handleAvatarVideoEnd = () => {
    setShowAvatar(false);
    setAvatarVideoUrl(null);
  };

  useEffect(() => {
    let session = localStorage.getItem("sessionId");
    if (!session) {
      const sessionData = `session_${Date.now()}_${Math.random()
        .toString(36)
        .substr(2, 9)}`;
      axios
        .post(`${backendUrl}/api/chat/session`, {
          productId: productId,
          customerId: customerId,
          session_data: sessionData,
        })
        .then((res) => {
          console.log("result:", res.data);
          if (res.data.success && res.data.data[0]?.id) {
            localStorage.setItem("sessionId", res.data.data[0].id);
          } else {
            console.error("Failed to create session");
          }
        })
        .catch((err) => {
          console.error("Error creating session: ", err);
        });
    }
    const userLang = navigator.language || navigator.userLanguage;
    console.log("Browser language:", userLang);
    axios
      .get(`${backendUrl}/api/faq/all`, {
        params: { product_id: productId, lang: userLang.slice(0, 2) },
      })
      .then((res) => {
        if (res.data.success) {
          setSuggestedQuestions(res.data.data);
        } else {
          console.error("Failed to fetch suggested questions");
        }
      })
      .catch((err) => {
        console.error("Error fetching suggested questions: ", err);
      });
  }, [productId]);

  useEffect(() => {
    if (!showChat) return;

    const handleClickOutside = (event) => {
      if (chatCardRef.current && !chatCardRef.current.contains(event.target)) {
        setShowChat(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showChat]);

  useEffect(() => {
    // Auto-scroll to the bottom on new messages
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, showChat]);

  const handleSend = async () => {
    if (!input.trim()) return;
    const outgoing = input;
    setMessages((prev) => [...prev, { from: "user", text: outgoing }]);
    setInput("");
    setLoading(true);

    try {
      const res = await axios.post(`${backendUrl}/api/chat/message`, {
        sessionId: localStorage.getItem("sessionId"),
        message: outgoing,
      });
      console.log("Response: ", res.data);
      if (res.data.success) {
        setMessages((prev) => [...prev, { from: "bot", text: res.data.data.answer }]);

        // Handle avatar video if available
        if (res.data.data.videoUrl) {
          setAvatarVideoUrl(res.data.data.videoUrl);
          setShowAvatar(true);
        }
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { from: "bot", text: "Sorry, something went wrong." },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSuggested = async (id, answer, question) => {
    try {
      const res = await axios.get(`${backendUrl}/api/faq/viewed/${id}`);
      if (res.data.success) {
        setMessages((prev) => [
          ...prev,
          { from: "user", text: question },
          { from: "bot", text: answer },
        ]);
        setInput("");
      }
    } catch (err) {
      // ignore analytics failure
    }
  };

  return (
    <>
      <div
        style={{
          position: "fixed",
          bottom: "100px",
          right: "20px",
          zIndex: "100",
        }}
      >
        {/* <Avatar
          videoUrl={avatarVideoUrl}
          onVideoEnd={handleAvatarVideoEnd}
        /> */}
        {!showChat && (
          <button
            type="button"
            className="chat-button"
            onClick={() => {
              setShowChat(true);
              setTimeout(() => {
                const inputEl = document.querySelector(".chat-input");
                inputEl?.focus();
              }, 0);
            }}
            aria-label="Open chat"
          >
            <MessageSquare className="chat-icon" color="white" />
            <span className="chat-text">Ask a Question</span>
          </button>
        )}
        {showChat && (
          <div className="chat-card" ref={chatCardRef}>
            <div className="chat-header" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <p style={{ fontSize: "16px", fontWeight: "bold", fontFamily: "Arial, sans-serif" }}>Welcome to our Sellor AI</p>
                <X
                  strokeWidth={3}
                  onClick={() => setShowChat(false)}
                  style={{ cursor: "pointer", color: "purple"}}
                  aria-label="Close chat"
                  role="button"
                />
              </div>
              <Avatar
                videoUrl={avatarVideoUrl}
                isVisible={showAvatar}
                onVideoEnd={handleAvatarVideoEnd}
                />
              <div style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <p></p>
                <img src="images/logo.png" alt="Sellor AI" style={{ width: "50px", height: "50px", borderRadius: "30%" }} />
              </div>
            </div>
            <div className="chat-content" aria-live="polite">
              {messages.map((msg, idx) => (
                <ChatBubble key={idx} from={msg.from} text={msg.text} />
              ))}
              {loading && (
                <div className="dot-loader">
                  <div className="dot"></div>
                  <div className="dot"></div>
                  <div className="dot"></div>
                </div>
              )}
              {messages.length === 0 && suggestedQuestions.length > 0 && (
                <>
                  <p className="suggested-title">Suggested Questions:</p>
                  <SuggestedQuestions
                    questions={suggestedQuestions}
                    onSelect={handleSuggested}
                  />
                </>
              )}
              <div ref={bottomRef} />
            </div>
            <div className="chat-input-container">
              <input
                className="chat-input"
                placeholder="Type your question..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSend()}
                aria-label="Message input"
              />

              {/* Record Button (Mic) */}
              {speechSupported && (
                <button
                  className={`send-button ${isRecording ? "recording" : ""}`}
                  onMouseDown={() => {
                    if (recognitionRef.current) {
                      recognitionRef.current.start();
                      setIsRecording(true);
                    }
                  }}
                  onMouseUp={() => {
                    if (recognitionRef.current && isRecording) {
                      recognitionRef.current.stop();
                      setIsRecording(false);
                    }
                  }}
                  onTouchStart={() => {
                    if (recognitionRef.current) {
                      recognitionRef.current.start();
                      setIsRecording(true);
                    }
                  }}
                  onTouchEnd={() => {
                    if (recognitionRef.current && isRecording) {
                      recognitionRef.current.stop();
                      setIsRecording(false);
                    }
                  }}
                  title="Hold to Record"
                  aria-label={isRecording ? "Recording, release to send" : "Hold to record"}
                >
                  <Mic strokeWidth={2.5} />
                </button>
              )}

              {/* Send Button */}
              <button
                className="send-button"
                onClick={handleSend}
                disabled={loading || !input.trim()}
                aria-label="Send message"
              >
                <ChevronRight strokeWidth={3} />
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
