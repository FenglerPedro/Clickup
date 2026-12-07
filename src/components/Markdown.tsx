import { useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Bold, Italic, List, ListChecks, Code, Link as LinkI, Heading2, Eye, Pencil, Quote } from 'lucide-react'
import { cn } from '../lib/utils'
import { IconBtn } from './ui'

export const Md = ({ text, className }: { text: string; className?: string }) => (
  <div className={cn('md text-sm break-words', className)}>
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={{ a: (p) => <a {...p} target="_blank" rel="noreferrer" /> }}>{text}</ReactMarkdown>
  </div>
)

export function MdEditor({ value, onChange, onBlur, placeholder, minRows = 6, readOnly, big }: { value: string; onChange: (v: string) => void; onBlur?: () => void; placeholder?: string; minRows?: number; readOnly?: boolean; big?: boolean }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const [preview, setPreview] = useState(false)
  const wrap = (pre: string, post = pre, ph = 'texto') => {
    const el = ref.current; if (!el) return
    const { selectionStart: s, selectionEnd: e } = el
    const sel = value.slice(s, e) || ph
    onChange(value.slice(0, s) + pre + sel + post + value.slice(e))
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(s + pre.length, s + pre.length + sel.length) })
  }
  const line = (pre: string) => {
    const el = ref.current; if (!el) return
    const s = value.lastIndexOf('\n', el.selectionStart - 1) + 1
    onChange(value.slice(0, s) + pre + value.slice(s))
    requestAnimationFrame(() => el.focus())
  }
  if (readOnly) return value ? <Md text={value} /> : <p className="text-sm text-muted">Sem descrição.</p>
  return (
    <div className={cn('rounded-xl border border-line bg-surface2/50 focus-within:border-brand', big && 'flex flex-col h-full')}>
      <div className="flex items-center gap-0.5 px-1.5 py-1 border-b border-line overflow-x-auto">
        <IconBtn title="Negrito" onClick={() => wrap('**')}><Bold size={14} /></IconBtn>
        <IconBtn title="Itálico" onClick={() => wrap('*')}><Italic size={14} /></IconBtn>
        <IconBtn title="Título" onClick={() => line('## ')}><Heading2 size={14} /></IconBtn>
        <IconBtn title="Lista" onClick={() => line('- ')}><List size={14} /></IconBtn>
        <IconBtn title="Tarefas" onClick={() => line('- [ ] ')}><ListChecks size={14} /></IconBtn>
        <IconBtn title="Citação" onClick={() => line('> ')}><Quote size={14} /></IconBtn>
        <IconBtn title="Código" onClick={() => wrap('`')}><Code size={14} /></IconBtn>
        <IconBtn title="Link" onClick={() => wrap('[', '](https://)', 'texto')}><LinkI size={14} /></IconBtn>
        <span className="flex-1" />
        <IconBtn title={preview ? 'Editar' : 'Visualizar'} onClick={() => setPreview(!preview)}>{preview ? <Pencil size={14} /> : <Eye size={14} />}</IconBtn>
      </div>
      {preview
        ? <div className={cn('p-3', big && 'flex-1 overflow-auto')} style={{ minHeight: minRows * 22 }}>{value ? <Md text={value} /> : <p className="text-sm text-muted">Nada para visualizar.</p>}</div>
        : <textarea ref={ref} value={value} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} placeholder={placeholder} rows={minRows}
            className={cn('w-full resize-y bg-transparent p-3 text-sm outline-none', big && 'flex-1 resize-none')} />}
    </div>
  )
}
