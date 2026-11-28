import { MessageCircle, Send } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { prompts, reply } from './domain'
import type { Air, Profile } from './domain'

type Message = { text: string; from: 'you' | 'guide' }

export function Guide({ air, profile }: { air: Air | null; profile: Profile }) {
  const [question, setQuestion] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const newestMessage = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (messages.length) {
      const log = newestMessage.current?.parentElement
      if (log) log.scrollTop = log.scrollHeight
    }
  }, [messages])
  function ask(text: string) {
    const clean = text.trim()
    if (!clean) return
    setMessages((current) => [...current.slice(-16), { text: clean, from: 'you' }, { text: reply(clean, profile, air), from: 'guide' }])
    setQuestion('')
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    ask(question)
  }
  return (
    <section id="guide" className="section guide-card" aria-labelledby="guide-title">
      <div className="section-heading"><div><h2 id="guide-title"><MessageCircle size={21} /> Ask ClearDay</h2><p>Get advice for school runs, outdoor activity, commuting, and indoor air based on your local air quality and household preferences.</p></div></div>
      <div className="guide-prompts" aria-label="Suggested questions">
        {prompts.map((prompt) => <button type="button" key={prompt} onClick={() => ask(prompt)}>{prompt}</button>)}
      </div>
      {messages.length > 0 && <div className="chat-log" role="log" aria-label="ClearDay conversation" aria-live="polite" tabIndex={0}>
        {messages.map((message, i) => <div key={i} ref={i === messages.length - 1 ? newestMessage : null} className={`message message-${message.from}`}><strong>{message.from === 'you' ? 'You' : 'ClearDay'} </strong>{message.text}</div>)}
      </div>}
      <form onSubmit={submit} className="chat-form">
        <label className="sr-only" htmlFor="question">Ask about air quality and your routine</label>
        <input id="question" placeholder="Ask an air-quality question…" maxLength={300} value={question} onChange={(event) => setQuestion(event.target.value)} />
        <button type="submit" className="primary" aria-label="Send question" disabled={!question.trim()}><Send size={17} /></button>
      </form>
    </section>
  )
}
