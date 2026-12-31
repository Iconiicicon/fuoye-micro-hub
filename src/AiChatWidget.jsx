import React, { useState } from 'react';

const suggestions = [
  'Explain Gram staining',
  'Help me find my timetable',
  'What is aseptic technique?',
  'How do I use the CBT centre?'
];

export default function AiChatWidget() {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);

  const sendMessage = async (value = draft) => {
    const text = value.trim();
    if (!text || loading) return;

    const nextMessages = [...messages, { role: 'user', text }];
    setMessages(nextMessages);
    setDraft('');
    setLoading(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextMessages.slice(-10).map(message => ({
            role: message.role,
            content: message.text
          }))
        })
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'FUOYE AI could not answer just now.');
      }
      setMessages(current => [...current, { role: 'assistant', text: data.response }]);
    } catch (error) {
      setMessages(current => [...current, {
        role: 'assistant',
        text: error.message || 'Connection problem. Please try again.'
      }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fuoye-ai-widget">
      {open && (
        <section className="fuoye-ai-panel" role="dialog" aria-label="FUOYE AI chat">
          <header className="fuoye-ai-header">
            <div className="fuoye-ai-avatar">✳</div>
            <div className="fuoye-ai-heading">
              <strong>FUOYE AI</strong>
              <span><i /> Your learning assistant</span>
            </div>
            <button type="button" className="fuoye-ai-close" onClick={() => setOpen(false)} aria-label="Close chat">×</button>
          </header>
          <div className="fuoye-ai-messages" aria-live="polite">
            {!messages.length && (
              <>
                <div className="fuoye-ai-welcome">
                  <span className="fuoye-ai-welcome-icon">✳</span>
                  <h3>Hello! How can I help?</h3>
                  <p>Ask about microbiology, learning resources or how to use FUOYE MICRO HUB.</p>
                </div>
                <div className="fuoye-ai-suggestions">
                  <small>TRY ASKING</small>
                  {suggestions.map(item => (
                    <button type="button" key={item} disabled={loading} onClick={() => sendMessage(item)}>{item}<span>↗</span></button>
                  ))}
                </div>
              </>
            )}
            {messages.map((message, index) => (
              <div className={`fuoye-ai-message ${message.role}`} key={index}>{message.text}</div>
            ))}
            {loading && <div className="fuoye-ai-message assistant">FUOYE AI is thinking…</div>}
          </div>
          <form className="fuoye-ai-compose" onSubmit={event => { event.preventDefault(); sendMessage(); }}>
            <input value={draft} onChange={event => setDraft(event.target.value)} placeholder="Ask FUOYE AI anything..." aria-label="Your message" disabled={loading} />
            <button type="submit" disabled={!draft.trim() || loading} aria-label="Send message">➤</button>
          </form>
          <p className="fuoye-ai-footnote">AI can make mistakes. Verify important academic information.</p>
        </section>
      )}
      <button type="button" className={`fuoye-ai-launcher ${open ? 'is-open' : ''}`} onClick={() => setOpen(value => !value)} aria-label={open ? 'Close FUOYE AI' : 'Open FUOYE AI'}>
        {open ? '×' : <><span>✳</span><b>Ask FUOYE AI</b></>}
      </button>
    </div>
  );
}
