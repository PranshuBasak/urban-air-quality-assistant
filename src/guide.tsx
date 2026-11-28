import { MessageCircle, Send } from 'lucide-react'
import { Fragment, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { Air, Profile } from './domain'
import { prompts, reply } from './routine'

type ChatTurn = { id: number; question: string; answer: string }

export function Guide({ air, profile }: { air: Air | null; profile: Profile }) {
  const [question, setQuestion] = useState('')
  const [turns, setTurns] = useState<ChatTurn[]>([])
  const nextTurnId = useRef(0)
  const conversation = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const log = conversation.current
    if (log) log.scrollTop = log.scrollHeight
  }, [turns])
  function ask(text: string) {
    const clean = text.trim()
    if (!clean) return
    const turn = { id: nextTurnId.current++, question: clean, answer: reply(clean, profile, air) }
    setTurns((current) => [...current.slice(-8), turn])
    setQuestion('')
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    ask(question)
  }
  return (
    <section id="guide" className="section guide-card" aria-labelledby="guide-title">
      <div className="section-heading"><div><h2 id="guide-title"><MessageCircle size={21} /> Ask ClearDay</h2><p>Get advice for school runs, outdoor activity, commuting, and indoor air based on your local air quality and household preferences.</p></div></div>
      <div className="guide-prompts" role="group" aria-label="Suggested questions">
        {prompts.map((prompt) => <button type="button" key={prompt} onClick={() => ask(prompt)}>{prompt}</button>)}
      </div>
      <div
        ref={conversation}
        className="chat-log"
        role="log"
        aria-label="ClearDay conversation"
        tabIndex={turns.length ? 0 : undefined}
      >
        {turns.map(({ id, question, answer }) => (
          <Fragment key={id}>
            <div className="message message-you"><strong>You </strong>{question}</div>
            <div className="message"><strong>ClearDay </strong>{answer}</div>
          </Fragment>
        ))}
      </div>
      <form onSubmit={submit} className="chat-form">
        <label className="sr-only" htmlFor="question">Ask about air quality and your routine</label>
        <input id="question" placeholder="Ask an air-quality question…" maxLength={300} value={question} onChange={(event) => setQuestion(event.target.value)} />
        <button type="submit" className="primary" aria-label="Send question" disabled={!question.trim()}><Send size={17} /></button>
      </form>
    </section>
  )
}
