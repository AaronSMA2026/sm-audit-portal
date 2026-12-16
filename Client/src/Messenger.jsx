
import { useCallback, useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import {
  MessageCircle,
  Send,
  Search,
  Users,
  Circle,
  RefreshCw,
  Paperclip,
  FileText,
  Download,
  X,
  AlertCircle,
} from "lucide-react";
import "./Messenger.css";

const API_BASE_URL = "http://localhost:5000/api";
const SOCKET_URL = "http://localhost:5000";
const MAX_FILE_SIZE = 10 * 1024 * 1024;

async function readResponse(response) {
  const text = await response.text();
  let data = {};

  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error("Invalid server response. Check your backend.");
    }
  }

  if (!response.ok) {
    throw new Error(
      data.message || data.error || `Request failed (${response.status}).`
    );
  }

  return data;
}

function getConversationId(conversation) {
  return String(
    conversation?._id ||
      conversation?.id ||
      conversation?.conversationId ||
      conversation?.conversation_id ||
      ""
  );
}

function getMessageId(message) {
  return String(message?._id || message?.id || "");
}

function getMessageConversationId(message) {
  const value =
    message?.conversationId?._id ||
    message?.conversationId ||
    message?.conversation_id?._id ||
    message?.conversation_id ||
    message?.conversation?._id ||
    message?.conversation ||
    "";

  return String(value);
}

function getMessageText(message) {
  return message?.text || message?.content || message?.message || "";
}

function getMessageDate(message) {
  const value =
    message?.createdAt ||
    message?.created_at ||
    message?.timestamp ||
    message?.sentAt;

  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getUserId(user) {
  return String(user?._id || user?.id || user?.userId || "");
}

function getUserName(user) {
  return (
    user?.name ||
    user?.fullName ||
    user?.email ||
    user?.username ||
    "Team member"
  );
}

function getConversationName(conversation, currentUserId) {
  const directName =
    conversation?.name ||
    conversation?.title ||
    conversation?.displayName;

  if (directName) return directName;

  const participants =
    conversation?.participants ||
    conversation?.members ||
    conversation?.users ||
    [];

  const otherUser = participants.find((participant) => {
    const id =
      typeof participant === "object"
        ? getUserId(participant)
        : String(participant);

    return id !== currentUserId;
  });

  if (otherUser && typeof otherUser === "object") {
    return getUserName(otherUser);
  }

  return conversation?.email || "Conversation";
}

function getAttachments(message) {
  if (Array.isArray(message?.attachments)) return message.attachments;
  if (message?.file) return [message.file];
  if (message?.attachment) return [message.attachment];
  return [];
}

function getAttachmentName(attachment) {
  if (typeof attachment === "string") return attachment;

  return (
    attachment?.originalName ||
    attachment?.originalname ||
    attachment?.filename ||
    attachment?.name ||
    "Attachment"
  );
}

function getAttachmentSize(attachment) {
  if (!attachment || typeof attachment !== "object") return "";

  const size = Number(attachment.size || attachment.fileSize || 0);

  if (!size) return "";
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;

  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function getArrayResponse(data, keys) {
  if (Array.isArray(data)) return data;

  for (const key of keys) {
    if (Array.isArray(data?.[key])) return data[key];
  }

  if (Array.isArray(data?.data)) return data.data;

  return [];
}

export default function Messenger({
  token,
  user,
  readOnly = false,
}) {
  const currentUserId = getUserId(user);
  const currentUserName = getUserName(user);

  const [conversations, setConversations] = useState([]);
  const [activeConversation, setActiveConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [searchText, setSearchText] = useState("");
  const [messageText, setMessageText] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);
  const [apiError, setApiError] = useState("");
  const [socketError, setSocketError] = useState("");

  const socketRef = useRef(null);
  const activeConversationRef = useRef("");
  const conversationRequestRef = useRef(0);
  const messageRequestRef = useRef(0);
  const fileInputRef = useRef(null);
  const messagesEndRef = useRef(null);

  const activeConversationId = getConversationId(activeConversation);

  const filteredConversations = conversations.filter((conversation) => {
    const name = getConversationName(conversation, currentUserId);
    const lastMessage =
      conversation?.lastMessage?.text ||
      conversation?.lastMessage?.content ||
      conversation?.lastMessage ||
      "";

    const query = searchText.trim().toLowerCase();

    return (
      !query ||
      String(name).toLowerCase().includes(query) ||
      String(lastMessage).toLowerCase().includes(query)
    );
  });

  // Load conversations.
  useEffect(() => {
    let cancelled = false;
    const requestId = ++conversationRequestRef.current;

    if (!token) {
      return () => {
        cancelled = true;
      };
    }

    async function loadConversations() {
      try {
        const response = await fetch(`${API_BASE_URL}/messenger`, {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
        });

        const data = await readResponse(response);

        if (cancelled || requestId !== conversationRequestRef.current) {
          return;
        }

        const list = getArrayResponse(data, [
          "conversations",
          "results",
        ]);

        setConversations(list);
        setApiError("");

        const previousId = activeConversationRef.current;

        const nextConversation =
          list.find(
            (item) => getConversationId(item) === previousId
          ) ||
          list[0] ||
          null;

        const nextId = getConversationId(nextConversation);

        if (nextId !== previousId) {
          messageRequestRef.current += 1;
          activeConversationRef.current = nextId;
          setMessages([]);
          setMessagesLoading(Boolean(nextId));
        }

        setActiveConversation(nextConversation);
      } catch (error) {
        if (!cancelled) {
          setApiError(
            error.message || "Unable to load conversations."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadConversations();

    return () => {
      cancelled = true;
      conversationRequestRef.current += 1;
    };
  }, [token]);

  // Keep active conversation ID available to asynchronous callbacks.
  useEffect(() => {
    activeConversationRef.current = activeConversationId;
  }, [activeConversationId]);

  // Load messages.
  useEffect(() => {
    let cancelled = false;
    const requestId = ++messageRequestRef.current;

    if (!token || !activeConversationId) {
      return () => {
        cancelled = true;
      };
    }

    async function loadMessages() {
      try {
        const response = await fetch(
          `${API_BASE_URL}/messenger/${encodeURIComponent(
            activeConversationId
          )}/messages`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: "application/json",
            },
          }
        );

        const data = await readResponse(response);

        if (
          cancelled ||
          requestId !== messageRequestRef.current ||
          activeConversationRef.current !== activeConversationId
        ) {
          return;
        }

        setMessages(
          getArrayResponse(data, ["messages", "results"])
        );

        setApiError("");
      } catch (error) {
        if (!cancelled && requestId === messageRequestRef.current) {
          setApiError(
            error.message || "Unable to load messages."
          );
        }
      } finally {
        if (!cancelled && requestId === messageRequestRef.current) {
          setMessagesLoading(false);
        }
      }
    }

    void loadMessages();

    return () => {
      cancelled = true;
      messageRequestRef.current += 1;
    };
  }, [token, activeConversationId]);

  // Socket.IO connection and incoming message subscriptions.
  useEffect(() => {
    if (!token) return undefined;

    const socket = io(SOCKET_URL, {
      transports: ["websocket", "polling"],
      auth: { token },
      reconnection: true,
    });

    socketRef.current = socket;

    const onConnect = () => {
      setSocketConnected(true);
      setSocketError("");
    };

    const onDisconnect = () => {
      setSocketConnected(false);
    };

    const onConnectError = (error) => {
      setSocketConnected(false);
      setSocketError(
        error?.message || "Messenger connection failed."
      );
    };

    const onIncomingMessage = (incomingMessage) => {
      if (!incomingMessage) return;

      const incomingConversationId =
        getMessageConversationId(incomingMessage);

      if (
        !incomingConversationId ||
        incomingConversationId !== activeConversationRef.current
      ) {
        return;
      }

      setMessages((previous) => {
        const incomingId = getMessageId(incomingMessage);

        if (
          incomingId &&
          previous.some(
            (item) => getMessageId(item) === incomingId
          )
        ) {
          return previous;
        }

        return [...previous, incomingMessage];
      });
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("connect_error", onConnectError);
    socket.on("new_message", onIncomingMessage);
    socket.on("receive_message", onIncomingMessage);

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("connect_error", onConnectError);
      socket.off("new_message", onIncomingMessage);
      socket.off("receive_message", onIncomingMessage);

      socket.disconnect();

      if (socketRef.current === socket) {
        socketRef.current = null;
      }
    };
  }, [token]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, [messages]);

  const selectConversation = useCallback((conversation) => {
    const nextId = getConversationId(conversation);

    if (!nextId) {
      setApiError("This conversation does not have a valid ID.");
      return;
    }

    if (nextId === activeConversationRef.current) return;

    messageRequestRef.current += 1;
    activeConversationRef.current = nextId;

    setMessages([]);
    setMessagesLoading(true);
    setApiError("");
    setActiveConversation(conversation);
  }, []);

  const refreshConversations = useCallback(async () => {
    if (!token) return;

    const requestId = ++conversationRequestRef.current;

    setLoading(true);
    setApiError("");

    try {
      const response = await fetch(`${API_BASE_URL}/messenger`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
      });

      const data = await readResponse(response);

      if (requestId !== conversationRequestRef.current) return;

      const list = getArrayResponse(data, [
        "conversations",
        "results",
      ]);

      setConversations(list);

      const currentId = activeConversationRef.current;

      const updatedActive = list.find(
        (item) => getConversationId(item) === currentId
      );

      if (updatedActive) {
        setActiveConversation(updatedActive);
      } else if (list.length > 0) {
        selectConversation(list[0]);
      } else {
        activeConversationRef.current = "";
        setActiveConversation(null);
        setMessages([]);
      }
    } catch (error) {
      setApiError(
        error.message || "Unable to refresh conversations."
      );
    } finally {
      if (requestId === conversationRequestRef.current) {
        setLoading(false);
      }
    }
  }, [token, selectConversation]);

  const handleFileChange = (event) => {
    if (readOnly) return;

    const file = event.target.files?.[0];

    if (!file) return;

    if (file.size > MAX_FILE_SIZE) {
      setApiError("Each file must be 10 MB or smaller.");
      event.target.value = "";
      return;
    }

    setSelectedFile(file);
    setApiError("");
  };

  const sendMessage = async (event) => {
    event?.preventDefault();

    // Team Leaders cannot send messages.
    if (readOnly) return;

    const conversationId = activeConversationRef.current;
    const text = messageText.trim();

    if (
      !token ||
      !conversationId ||
      (!text && !selectedFile) ||
      sending
    ) {
      return;
    }

    const fileToSend = selectedFile;

    setSending(true);
    setApiError("");

    try {
      let response;

      const url = `${API_BASE_URL}/messenger/${encodeURIComponent(
        conversationId
      )}/messages`;

      if (fileToSend) {
        const body = new FormData();

        body.append("text", text);
        body.append("attachments", fileToSend);

        response = await fetch(url, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
          body,
        });
      } else {
        response = await fetch(url, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ text }),
        });
      }

      const data = await readResponse(response);

      const sentMessage =
        data?.message && typeof data.message === "object"
          ? data.message
          : data?.data?.message || data?.data || data;

      if (
        activeConversationRef.current === conversationId &&
        sentMessage &&
        typeof sentMessage === "object"
      ) {
        const sentId = getMessageId(sentMessage);

        setMessages((previous) => {
          if (
            sentId &&
            previous.some(
              (item) => getMessageId(item) === sentId
            )
          ) {
            return previous;
          }

          return [...previous, sentMessage];
        });
      }

      setMessageText("");
      setSelectedFile(null);

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    } catch (error) {
      setApiError(
        error.message || "Unable to send the message."
      );
    } finally {
      setSending(false);
    }
  };

  const downloadAttachment = async (message, attachmentIndex) => {
    if (!token) {
      setApiError("Please log in again to download this file.");
      return;
    }

    const messageId = getMessageId(message);

    if (!messageId) {
      setApiError("This attachment has no valid message ID.");
      return;
    }

    let objectUrl;

    try {
      setApiError("");

      const response = await fetch(
        `${API_BASE_URL}/messenger/files/${encodeURIComponent(
          messageId
        )}/${attachmentIndex}`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "*/*",
          },
        }
      );

      if (!response.ok) {
        let errorMessage = `Download failed (${response.status}).`;

        try {
          const data = await response.json();
          errorMessage = data.message || errorMessage;
        } catch {
          // Keep fallback error.
        }

        throw new Error(errorMessage);
      }

      const blob = await response.blob();

      if (!blob.size) {
        throw new Error("The downloaded file is empty.");
      }

      const attachment =
        getAttachments(message)[attachmentIndex];

      const fileName =
        getAttachmentName(attachment) || "attachment";

      objectUrl = URL.createObjectURL(blob);

      const link = document.createElement("a");

      link.href = objectUrl;
      link.download = fileName;
      link.style.display = "none";

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.setTimeout(() => {
        URL.revokeObjectURL(objectUrl);
      }, 1500);
    } catch (error) {
      if (objectUrl) URL.revokeObjectURL(objectUrl);

      console.error("Messenger download error:", error);

      setApiError(
        error.message || "Unable to download the attachment."
      );
    }
  };

  const isOwnMessage = (message) => {
    const sender =
      message?.sender ||
      message?.senderId ||
      message?.sender_id ||
      message?.user ||
      message?.author;

    const senderId =
      typeof sender === "object"
        ? getUserId(sender)
        : String(sender || "");

    if (currentUserId && senderId) {
      return currentUserId === senderId;
    }

    const senderName =
      typeof sender === "object" ? getUserName(sender) : "";

    return Boolean(
      (message?.senderName ||
        message?.sender_name ||
        senderName) === currentUserName
    );
  };

  if (!token) {
    return (
      <section className="messenger-page">
        <div className="messenger-alert">
          <AlertCircle size={18} />
          Please log in again to use Messenger.
        </div>
      </section>
    );
  }

  return (
    <section className="messenger-page">
      <div className="messenger-heading">
        <div>
          <h2>
            <MessageCircle size={24} />
            Messenger
          </h2>

          <p>
            {readOnly
              ? "View conversations and download shared files."
              : "Chat and share files with your team."}
          </p>
        </div>

        <div className="messenger-connection">
          <Circle
            size={10}
            fill={socketConnected ? "#22c55e" : "#9ca3af"}
            color={socketConnected ? "#22c55e" : "#9ca3af"}
          />

          {socketConnected ? "Connected" : "Disconnected"}
        </div>
      </div>

      {apiError && (
        <div className="messenger-alert">
          <AlertCircle size={18} />
          <span>{apiError}</span>

          <button
            type="button"
            className="messenger-alert-close"
            onClick={() => setApiError("")}
            aria-label="Dismiss error"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {socketError && !socketConnected && (
        <div className="messenger-alert messenger-alert-muted">
          <AlertCircle size={18} />
          <span>{socketError}</span>
        </div>
      )}

      <div className="messenger">
        <aside className="messenger-list">
          <div className="messenger-list-header">
            <div>
              <h3>Conversations</h3>

              <span>
                {conversations.length} conversation
                {conversations.length === 1 ? "" : "s"}
              </span>
            </div>

            <button
              type="button"
              className="messenger-icon-button"
              onClick={refreshConversations}
              title="Refresh conversations"
              aria-label="Refresh conversations"
              disabled={loading}
            >
              <RefreshCw
                size={17}
                className={loading ? "messenger-spin" : ""}
              />
            </button>
          </div>

          <div className="messenger-search">
            <Search size={17} />

            <input
              type="search"
              placeholder="Search conversations..."
              value={searchText}
              onChange={(event) =>
                setSearchText(event.target.value)
              }
            />
          </div>

          <div className="messenger-conversations">
            {loading ? (
              <div className="messenger-empty">
                <RefreshCw
                  size={22}
                  className="messenger-spin"
                />
                <p>Loading conversations...</p>
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="messenger-empty">
                <Users size={25} />
                <p>No conversations found.</p>
              </div>
            ) : (
              filteredConversations.map((conversation) => {
                const id = getConversationId(conversation);

                const name = getConversationName(
                  conversation,
                  currentUserId
                );

                const lastMessage =
                  conversation?.lastMessage?.text ||
                  conversation?.lastMessage?.content ||
                  (typeof conversation?.lastMessage === "string"
                    ? conversation.lastMessage
                    : "Open conversation");

                const isActive = id === activeConversationId;

                return (
                  <button
                    type="button"
                    key={id || name}
                    className={
                      "messenger-conversation" +
                      (isActive ? " active" : "")
                    }
                    onClick={() =>
                      selectConversation(conversation)
                    }
                  >
                    <span className="messenger-avatar">
                      {String(name).charAt(0).toUpperCase()}
                    </span>

                    <span className="messenger-conversation-info">
                      <strong>{name}</strong>
                      <span>{lastMessage}</span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        <div className="messenger-chat">
          {!activeConversation ? (
            <div className="chat-empty">
              <MessageCircle size={42} />
              <h3>Your team messenger</h3>
              <p>Select a conversation to view messages.</p>
            </div>
          ) : (
            <>
              <header className="messenger-chat-header">
                <span className="messenger-avatar">
                  {getConversationName(
                    activeConversation,
                    currentUserId
                  )
                    .charAt(0)
                    .toUpperCase()}
                </span>

                <div>
                  <h3>
                    {getConversationName(
                      activeConversation,
                      currentUserId
                    )}
                  </h3>

                  <p>
                    {socketConnected
                      ? "Connected to Messenger"
                      : "Reconnecting..."}
                  </p>
                </div>
              </header>

              <div className="messenger-messages">
                {messagesLoading ? (
                  <div className="messenger-empty">
                    <RefreshCw
                      size={22}
                      className="messenger-spin"
                    />
                    <p>Loading messages...</p>
                  </div>
                ) : messages.length === 0 ? (
                  <div className="messenger-empty">
                    <MessageCircle size={28} />
                    <p>No messages yet.</p>
                  </div>
                ) : (
                  messages.map((message, index) => {
                    const own = isOwnMessage(message);
                    const attachments = getAttachments(message);

                    const messageId =
                      getMessageId(message) ||
                      `message-${index}`;

                    const sender =
                      message?.sender ||
                      message?.senderId ||
                      message?.sender_id ||
                      message?.user;

                    const senderName =
                      typeof sender === "object"
                        ? getUserName(sender)
                        : message?.senderName ||
                          message?.sender_name ||
                          (own
                            ? currentUserName
                            : "Team member");

                    return (
                      <div
                        className={
                          "messenger-message-row" +
                          (own ? " own" : "")
                        }
                        key={messageId}
                      >
                        <article
                          className={
                            "messenger-message" +
                            (own ? " own" : "")
                          }
                        >
                          <div className="messenger-sender">
                            {senderName}
                          </div>

                          {getMessageText(message) && (
                            <p className="messenger-message-text">
                              {getMessageText(message)}
                            </p>
                          )}

                          {attachments.map(
                            (attachment, attachmentIndex) => (
                              <div
                                className="messenger-attachment"
                                key={`${messageId}-attachment-${attachmentIndex}`}
                              >
                                <FileText size={21} />

                                <div className="messenger-attachment-info">
                                  <strong>
                                    {getAttachmentName(attachment)}
                                  </strong>

                                  {getAttachmentSize(attachment) && (
                                    <span>
                                      {getAttachmentSize(attachment)}
                                    </span>
                                  )}
                                </div>

                                <button
                                  type="button"
                                  className="messenger-download"
                                  onClick={() =>
                                    downloadAttachment(
                                      message,
                                      attachmentIndex
                                    )
                                  }
                                  title="Download attachment"
                                  aria-label="Download attachment"
                                >
                                  <Download size={17} />
                                </button>
                              </div>
                            )
                          )}

                          <time className="messenger-time">
                            {getMessageDate(message)}
                          </time>
                        </article>
                      </div>
                    );
                  })
                )}

                <div ref={messagesEndRef} />
              </div>

              {readOnly ? (
                <div className="messenger-composer-hint">
                  <AlertCircle size={16} />
                  You have read-only access. You can view messages
                  and download attachments.
                </div>
              ) : (
                <form
                  className="messenger-composer"
                  onSubmit={sendMessage}
                >
                  {selectedFile && (
                    <div className="messenger-selected-file">
                      <FileText size={17} />
                      <span>{selectedFile.name}</span>

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedFile(null);

                          if (fileInputRef.current) {
                            fileInputRef.current.value = "";
                          }
                        }}
                        aria-label="Remove selected file"
                      >
                        <X size={16} />
                      </button>
                    </div>
                  )}

                  <div className="messenger-composer-row">
                    <input
                      ref={fileInputRef}
                      type="file"
                      className="messenger-file-input"
                      accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.png,.jpg,.jpeg,.webp"
                      onChange={handleFileChange}
                    />

                    <button
                      type="button"
                      className="messenger-attach-button"
                      onClick={() =>
                        fileInputRef.current?.click()
                      }
                      title="Attach a file (maximum 10 MB)"
                      aria-label="Attach a file"
                      disabled={sending}
                    >
                      <Paperclip size={20} />
                    </button>

                    <textarea
                      value={messageText}
                      onChange={(event) =>
                        setMessageText(event.target.value)
                      }
                      placeholder="Write a message..."
                      rows={1}
                      onKeyDown={(event) => {
                        if (
                          event.key === "Enter" &&
                          !event.shiftKey
                        ) {
                          event.preventDefault();
                          sendMessage(event);
                        }
                      }}
                    />

                    <button
                      type="submit"
                      className="messenger-send-button"
                      disabled={
                        sending ||
                        (!messageText.trim() && !selectedFile)
                      }
                      aria-label="Send message"
                      title="Send message"
                    >
                      {sending ? (
                        <RefreshCw
                          size={18}
                          className="messenger-spin"
                        />
                      ) : (
                        <Send size={18} />
                      )}
                    </button>
                  </div>

                  <p className="messenger-composer-hint">
                    Enter to send · Shift + Enter for a new line ·
                    Files up to 10 MB
                  </p>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
