import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { CheckCircle2, KanbanSquare, Clock, Target, FileText } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { Button, Logo, inputCls, Spinner } from '../components/ui'

export default function Login() {
  const { session, loading } = useAuth()
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [name, setName] = useState(''); const [email, setEmail] = useState(''); const [pass, setPass] = useState('')
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ t: 'err' | 'ok'; m: string } | null>(null)

  if (loading) return <div className="h-full flex items-center justify-center"><Spinner size={28} /></div>
  if (session) return <Navigate to="/" replace />

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg(null)
    try {
      if (mode === 'in') {
        const { error } = await supabase.auth.signInWithPassword({ email, password: pass })
        if (error) throw error
      } else {
        const { data, error } = await supabase.auth.signUp({ email, password: pass, options: { data: { name }, emailRedirectTo: window.location.origin } })
        if (error) throw error
        if (!data.session) setMsg({ t: 'ok', m: 'Conta criada! Enviamos um e-mail de confirmação — confirme e depois entre.' })
      }
    } catch (err: any) {
      const m = String(err.message ?? err)
      setMsg({ t: 'err', m: /invalid login/i.test(m) ? 'E-mail ou senha incorretos.' : /not confirmed/i.test(m) ? 'Confirme seu e-mail antes de entrar (veja sua caixa de entrada).' : /already registered/i.test(m) ? 'Este e-mail já está cadastrado.' : m })
    } finally { setBusy(false) }
  }

  const feats = [[CheckCircle2, 'Tarefas, subtarefas e checklists'], [KanbanSquare, 'Lista, Quadro, Calendário, Gantt e Tabela'], [Clock, 'Controle de tempo e relatórios'], [Target, 'Metas, Docs e automações']] as const

  return (
    <div className="min-h-full grid lg:grid-cols-2">
      <div className="hidden lg:flex flex-col justify-between p-12 text-white" style={{ background: 'linear-gradient(135deg,#4f46e5,#7c3aed 55%,#0d9488)' }}>
        <div className="flex items-center gap-3"><Logo size={40} /><span className="text-2xl font-bold tracking-tight">FenglerUp</span></div>
        <div>
          <h1 className="text-4xl font-bold leading-tight">Toda a sua operação<br />em um só lugar.</h1>
          <ul className="mt-8 space-y-4 text-lg text-white/90">
            {feats.map(([I, t]) => <li key={t} className="flex items-center gap-3"><I size={22} />{t}</li>)}
          </ul>
        </div>
        <p className="text-sm text-white/70">© {new Date().getFullYear()} Fengler</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <form onSubmit={submit} className="w-full max-w-sm space-y-4">
          <div className="lg:hidden flex items-center gap-2 mb-6"><Logo size={36} /><span className="text-2xl font-bold">FenglerUp</span></div>
          <h2 className="text-2xl font-bold">{mode === 'in' ? 'Entrar' : 'Criar conta'}</h2>
          {mode === 'up' && <input className={inputCls} placeholder="Seu nome" value={name} onChange={(e) => setName(e.target.value)} required />}
          <input className={inputCls} type="email" placeholder="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          <input className={inputCls} type="password" placeholder="Senha (mín. 6 caracteres)" value={pass} onChange={(e) => setPass(e.target.value)} required minLength={6} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} />
          {msg && <p className={msg.t === 'err' ? 'text-sm text-red-500' : 'text-sm text-emerald-500'}>{msg.m}</p>}
          <Button type="submit" className="w-full" loading={busy}>{mode === 'in' ? 'Entrar' : 'Criar conta'}</Button>
          <p className="text-sm text-muted text-center">
            {mode === 'in' ? 'Ainda não tem conta?' : 'Já tem conta?'}{' '}
            <button type="button" className="text-brand font-medium" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setMsg(null) }}>{mode === 'in' ? 'Criar conta' : 'Entrar'}</button>
          </p>
        </form>
      </div>
    </div>
  )
}
