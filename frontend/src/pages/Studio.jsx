import { useState } from 'react'
import { BookOpen, Copy, FileUp, Play, Square, WandSparkles } from 'lucide-react'
import toast from 'react-hot-toast'
import { TiltCard, RadialGauge } from '../components/ui3d'
import AgentFlow from '../components/AgentFlow'
import useStudio from '../hooks/useStudio'

const sample = `Orbit Bike Share • Member handbook

Membership costs $12 a month. Each member can take up to six rides per day. The first 45 minutes of every ride are included, then each additional minute costs $0.15.

Bikes must be returned to an Orbit docking station. A green light confirms the return. If the station is full, the rider can request 15 extra minutes at no charge using the app.

Members can pause their subscription for up to 60 days. Cancellation takes effect on the next billing date. Annual memberships are refundable within 14 days if no rides have been taken.`

function Workflow({ rag, data, replay }) {
  const { stage, running, count, method, answers, questions, results } = data
  const sequence = rag ? ['extract','questions','retrieve','evaluate','grade','complete'] : ['rewrite','compare','judge','complete']
  const node = (id, name, detail, done) => {
    const index = sequence.indexOf(id)
    const current = sequence.indexOf(stage)
    const state = done || current > index || stage === 'complete' ? 'done'
      : current !== index ? 'idle' : running ? 'live' : 'error'
    return { name, detail, state }
  }
  return <AgentFlow replay={replay} title={replay ? 'Recorded workflow' : 'Live workflow'} running={running} columns={rag ? [
    [node('extract', 'Parse', count ? count + ' passages extracted.' : 'Extract text and preserve page numbers.')],
    [node('questions', 'Questions', questions?.join(' · ') || 'Use your question or generate three from sampled passages.')],
    [node('retrieve', 'Retrieve', method || 'Rank passages locally and return the three closest matches.')],
    [node('evaluate', 'Answer', 'Answer using only the passages retrieved for each question.')],
    [node('grade', 'Score', results.length + ' answers reviewed. Check quotes against the original text.')],
  ] : [
    [node('rewrite', 'Rewrite', 'Refine constraints and output format while preserving your intent.')],
    [node('compare','Original','Run the original prompt on the example.',answers.original),
     node('compare','Revision','Run the rewritten prompt on the same example.',answers.revision)],
    [node('judge','Blind review','Shuffle both answers and score them against the original task.')],
  ]} />
}

function Evidence({ item }) {
  const { sources, citation, quote, answer, question, grade } = item
  return <article className="glass-panel rounded-2xl p-5 space-y-3">
    <h3 className="text-base font-bold">{question}</h3>
    <p className="text-sm text-slate-200">{answer}</p>
    <div className="flex flex-wrap gap-3 text-xs font-semibold text-cyan-300">
      <span>Faithfulness {grade.faithfulness}/10</span><span>Relevance {grade.relevance}/10</span>
      <span className={citation ? 'text-emerald-300' : 'text-amber-300'}>{citation ? 'Quote matched · p. ' + sources[citation-1].page : 'No verified quote'}</span>
    </div>
    <p className="text-xs text-slate-400">{grade.reason}</p>
    {sources.map((source, i) => {
      const match = citation === i + 1
      const at = match ? source.text.indexOf(quote) : -1
      return <details open={match} key={i} className="rounded-xl bg-slate-950/60 p-3 text-xs text-slate-300">
        <summary className="cursor-pointer font-semibold">Passage {i+1} · Page {source.page}{match && ' · Cited'}</summary>
        <p className="mt-2 leading-relaxed">{match ? <>{source.text.slice(0,at)}<mark className="bg-emerald-400/20 text-emerald-200">{quote}</mark>{source.text.slice(at+quote.length)}</> : source.text}</p>
      </details>
    })}
  </article>
}

function RagResults({ data }) {
  const { results, method, count } = data
  const score = Math.round(results.reduce((sum, r) => sum + r.grade.faithfulness + r.grade.relevance, 0) * 5 / results.length)
  return <>
    <TiltCard maxTilt={2} innerClassName="leader flex flex-wrap items-center justify-between p-5 gap-4">
      <div className="space-y-1">
        <h2 className="font-bold text-lg">{results.length} of {data.questions.length} reviewed</h2>
        <p className="text-sm text-emerald-300">{results.filter(r => r.citation).length} exact quote matches</p>
        <p className="text-xs text-slate-400">{count} {count === 1 ? 'passage' : 'passages'} · {method} · Mean of model-rated faithfulness and relevance</p>
      </div>
      <RadialGauge score={score} size={84} label="Mean" decimals={0} suffix="%" />
    </TiltCard>
    {results.map((item,i) => <Evidence key={i} item={item} />)}
  </>
}

const total = r => Math.round((r.relevance + r.accuracy + r.clarity) * 10 / 3)

function Comparison({ data, prompt }) {
  const { revision, ratings, answers } = data
  const delta = ratings && total(ratings.revision) - total(ratings.original)
  async function copy() {
    try { await navigator.clipboard.writeText(revision.prompt); toast.success('Revision copied') }
    catch { toast.error('Select the revision and copy it manually.') }
  }
  return <>
    <div className="flex items-center justify-between flex-wrap gap-3">
      <h2 className="font-bold text-xl">Before & after</h2>
      {ratings && <span className={delta > 0 ? 'text-emerald-300' : 'text-amber-300'}>
        {delta === 0 ? 'Tie' : (delta > 0 ? '+' : '') + delta + ' points for the revision'}
      </span>}
      <button className="studio-secondary" onClick={copy}><Copy size={14}/> Copy revision</button>
    </div>
    <div className="grid md:grid-cols-2 gap-4">
      {['original','revision'].map(key => {
        const rating = ratings?.[key]
        return <TiltCard key={key} maxTilt={1} isThinking={data.running && !answers[key]} innerClassName="p-5 space-y-4">
          <div className="flex justify-between items-center gap-2">
            <h3 className="text-base font-bold capitalize">{key}</h3>
            {rating && <RadialGauge score={total(rating)} size={74} strokeWidth={5} decimals={0} label="Score" />}
          </div>
          <p className="studio-copy text-cyan-200">{key === 'original' ? prompt : revision.prompt}</p>
          <details open><summary className="text-xs cursor-pointer text-slate-400">Model response</summary>
            <p className="studio-copy mt-2">{answers[key] || (data.running ? 'Generating…' : 'No response')}</p>
          </details>
          {rating && <div className="space-y-2 border-t border-white/10 pt-4 text-xs">
            {['relevance','accuracy','clarity'].map(metric => <div key={metric} className="flex justify-between capitalize">
              <span>{metric}</span><strong className="text-cyan-300">{rating[metric]}/10</strong>
            </div>)}
            <p className="text-slate-400 leading-relaxed">{rating.reason}</p>
          </div>}
        </TiltCard>
      })}
    </div>
    <div className="glass-panel rounded-2xl p-5 text-sm space-y-2">
      <h3 className="font-bold">What changed</h3>
      <ul className="list-disc pl-5 space-y-1 text-slate-300">{revision.changes.map((change,i) => <li key={i}>{change}</li>)}</ul>
      <p className="text-xs text-slate-400">One blind comparison by the same model. Scores average the three ratings on a 100-point scale. Accuracy is a model estimate.</p>
    </div>
  </>
}

export default function Studio({ rag = false, recording }) {
  const [file, setFile] = useState(null)
  const [prompt, setPrompt] = useState('')
  const [example, setExample] = useState('')
  const { data, start, stop, reset } = useStudio(recording)
  const Icon = rag ? BookOpen : WandSparkles
  const ready = rag ? file : prompt.trim()
  function loadExample() {
    reset()
    if (rag) {
      setFile(new File([sample], 'Orbit-handbook.txt', {type:'text/plain'}))
      setPrompt('')
    } else {
      setPrompt('Summarize this meeting for my team.')
      setExample('Asha will share the pricing draft by Friday. We agreed to move the launch to May 12. The design review still needs an owner. Sam will confirm the venue tomorrow.')
    }
  }
  function submit(e) {
    e.preventDefault()
    if (!ready || data.running) return
    if (!rag) return start('optimize', JSON.stringify({ prompt, example }))
    const body = new FormData()
    body.append('document', file)
    body.append('question', prompt)
    start('rag', body)
  }
  return <div className="studio p-6 max-w-6xl mx-auto space-y-5">
    <header>
      <h1 className="text-2xl flex gap-3 items-center"><Icon className="text-cyan-300 shrink-0"/>{rag ? 'RAG Evaluation Studio' : 'Automatic Prompt Optimizer'}</h1>
      <p className="text-slate-400">{rag ? 'Test answers against your document and inspect the passages behind each score.' : 'Rewrite a prompt, run both versions on the same input and compare the answers.'}</p>
    </header>
    {recording ? (
      <details className="glass-panel rounded-2xl p-4 text-sm" open={!rag}>
        <summary className="cursor-pointer font-semibold text-cyan-300">
          {rag ? 'Source document · ' + recording.inputs.filename : recording.inputs.prompt}
        </summary>
        <p className="mt-3 text-slate-300 leading-relaxed whitespace-pre-wrap">{recording.inputs.document || recording.inputs.example}</p>
      </details>
    ) : <form className="glass-panel rounded-2xl p-5 space-y-4" onSubmit={submit}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-violet-300 font-semibold">Groq · GPT-OSS 20B</span>
        <button type="button" disabled={data.running} className="studio-secondary" onClick={loadExample}>Load example</button>
      </div>
      <fieldset disabled={data.running} className="space-y-4">
        {rag && <label className="relative flex items-center gap-4 p-5 border border-dashed rounded-xl border-violet-400/50 bg-indigo-400/5 focus-within:ring-2 hover:bg-indigo-400/10">
          <FileUp className="text-violet-300 shrink-0"/>
          <span className="text-sm font-semibold">{file?.name || 'Drop a document here or browse'}<small className="block text-slate-400 mt-1">Text PDF, TXT or Markdown · 5 MB · 60 pages</small></span>
          <input type="file" accept=".pdf,.txt,.md" className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            onChange={e => {
              const next = e.target.files[0]
              if (!next) return
              e.target.value = ''
              if (next.size > 5242880 || !/\.(pdf|txt|md)$/i.test(next.name)) return toast.error('Choose a PDF, TXT or Markdown file up to 5 MB.')
              reset(); setFile(next)
            }} />
        </label>}
        <label className="block text-xs font-semibold">{rag ? 'Question (optional)' : 'Original prompt'}
          <textarea className="studio-input" rows={rag ? 2 : 3} value={prompt} maxLength={rag ? 1000 : 3000}
            placeholder={rag ? 'Leave blank to generate three questions from the document.' : 'Enter a prompt to improve…'}
            onChange={e => { reset(); setPrompt(e.target.value) }} />
        </label>
        {!rag && <label className="block text-xs font-semibold">Example input (optional)
          <textarea className="studio-input" rows={3} value={example} maxLength={2000} placeholder="Give both versions the same text or scenario…"
            onChange={e => { reset(); setExample(e.target.value) }} />
        </label>}
      </fieldset>
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <span className="text-xs text-slate-400">{rag ? 'Retrieval runs locally. Sampled and retrieved text and questions go to Groq.' : 'Your prompt, example and generated answers go to Groq.'}</span>
        {data.running ? <button key="cancel" type="button" className="studio-secondary" onClick={stop}><Square size={13}/> Stop</button> :
          <button key="submit" type="submit" disabled={!ready} className="studio-primary"><Play size={14}/>{rag ? 'Evaluate document' : 'Optimize prompt'}</button>}
      </div>
    </form>}
    <Workflow rag={rag} data={data} replay={!!recording} />
    {recording && <div id="demo-results" />}
    {data.error && <p role="alert" className="text-sm text-rose-300 bg-rose-500/10 rounded-xl p-4">{data.error}</p>}
    {rag && data.results.length > 0 && <RagResults data={data} />}
    {!rag && data.revision && <Comparison data={data} prompt={recording?.inputs.prompt ?? prompt} />}
  </div>
}
